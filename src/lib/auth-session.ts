import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import type { AuthAuditEvent } from "@prisma/client";

/**
 * Durasi sesi (detik) sesuai pilihan "Ingat saya di perangkat ini (7 hari)".
 * - Dicentang  : 7 hari (nyaman untuk laptop pribadi).
 * - Tidak      : 8 jam (default aman untuk laptop pinjaman / bersama).
 */
export const REMEMBER_ME_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;
export const SHORT_SESSION_MAX_AGE_SECONDS = 8 * 60 * 60;

export const SESSION_COOKIE_NAME = "authjs.session-token";
export const SESSION_COOKIE_NAME_SECURE = "__Secure-authjs.session-token";

/** Menit blokir sementara setelah 5 kali login gagal berturut-turut. */
export const LOGIN_FAILURE_WINDOW_MS = 15 * 60 * 1000;

export const AUTH_AUDIT_EVENT_LABEL: Record<AuthAuditEvent, string> = {
  LOGIN_SUCCESS: "Masuk berhasil",
  LOGIN_FAILED: "Gagal masuk",
  LOGOUT: "Keluar",
  FORCE_LOGOUT: "Dipaksa keluar",
  PASSWORD_CHANGED: "Kredensial direset",
};

/** Ambil token sesi mentah dari header Cookie. */
export function readSessionTokenFromCookieHeader(cookieHeader: string | null | undefined): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const name = part.slice(0, idx).trim();
    if (name === SESSION_COOKIE_NAME || name === SESSION_COOKIE_NAME_SECURE) {
      const value = decodeURIComponent(part.slice(idx + 1).trim());
      if (!value) return null;
      return value.split(".")[0] ? value : null;
    }
  }
  return null;
}

/** Header anti-cache untuk semua route terproteksi & API internal. */
export const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, private",
  Pragma: "no-cache",
  Expires: "0",
} as const;

export function applyNoStore<T extends NextResponse>(res: T): T {
  for (const [key, value] of Object.entries(NO_STORE_HEADERS)) {
    res.headers.set(key, value);
  }
  return res;
}

/** Bersihkan cookie sesi Auth.js (termasuk varian chunk `.0`, `.1` bila token panjang). */
export function clearAuthCookiesOnResponse(res: NextResponse, isSecure: boolean): NextResponse {
  const baseName = isSecure ? SESSION_COOKIE_NAME_SECURE : SESSION_COOKIE_NAME;
  const expired = { maxAge: 0, expires: new Date(0), path: "/" };
  res.cookies.set(baseName, "", { ...expired, httpOnly: true, sameSite: "lax", secure: isSecure });
  for (let i = 0; i < 4; i += 1) {
    res.cookies.set(`${baseName}.${i}`, "", {
      ...expired,
      httpOnly: true,
      sameSite: "lax",
      secure: isSecure,
    });
  }
  // Cookie status sesi yang tidak HttpOnly (petunjuk UI "ingat saya"), ikut dibersihkan.
  res.cookies.set("karyakita-auth-status", "", { ...expired, httpOnly: false, sameSite: "lax", secure: isSecure });
  return res;
}

/** Tulis log audit autentikasi secara ringan; kegagalan log tidak boleh memblokir alur utama. */
export async function writeAuthAudit(input: {
  userId?: string | null;
  email?: string | null;
  event: AuthAuditEvent;
  userAgent?: string | null;
}): Promise<void> {
  try {
    await prisma.authAuditLog.create({
      data: {
        userId: input.userId ?? null,
        email: input.email ? input.email.trim().toLowerCase() : null,
        event: input.event,
        userAgent: input.userAgent ? input.userAgent.slice(0, 400) : null,
      },
    });
  } catch {
    // Tabel audit opsional; jangan ubah hasil login/logout hanya karena log gagal.
  }
}

/**
 * Batas login gagal per email (5x gagal berturut-turut -> blokir sementara 15 menit).
 * Memakai AuthAuditLog: hitung LOGIN_FAILED setelah LOGIN_SUCCESS/LOGOUT terakhir.
 */
export async function countConsecutiveLoginFailures(email: string): Promise<number> {
  const normalized = email.trim().toLowerCase();
  try {
    const lastSuccess = await prisma.authAuditLog.findFirst({
      where: {
        email: normalized,
        event: { in: ["LOGIN_SUCCESS", "LOGOUT"] },
      },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true },
    });
    const since = new Date(
      Math.max(
        Date.now() - LOGIN_FAILURE_WINDOW_MS,
        lastSuccess ? lastSuccess.createdAt.getTime() : 0
      )
    );
    return await prisma.authAuditLog.count({
      where: {
        email: normalized,
        event: "LOGIN_FAILED",
        createdAt: { gte: since },
      },
    });
  } catch {
    return 0;
  }
}

export function isLoginBlocked(failureCount: number): boolean {
  return failureCount >= 5;
}

/** Cabut token sesi (dipakai saat logout / paksa logout) agar tidak bisa dipakai ulang. */
export async function revokeSessionToken(token: string | null | undefined, expiresAt: Date): Promise<void> {
  const sid = await extractSidFromToken(token);
  if (!sid) return;
  try {
    await prisma.revokedAuthSession.upsert({
      where: { sid },
      create: { sid, expiresAt },
      update: { expiresAt },
    });
    // Bersihkan entri yang sudah kedaluwarsa secara berkala (murah).
    await prisma.revokedAuthSession
      .deleteMany({ where: { expiresAt: { lt: new Date(Date.now() - 24 * 60 * 60 * 1000) } } })
      .catch(() => null);
  } catch {
    // Abaikan bila tabel belum tersedia; cookie tetap dihapus.
  }
}

/** Ambil `sid` (session id) dari JWT Auth.js terenkripsi memakai secret. */
async function extractSidFromToken(token: string | null | undefined): Promise<string | null> {
  if (!token) return null;
  try {
    const { decode } = await import("next-auth/jwt");
    const secret = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET ?? "";
    // Salt Auth.js = nama cookie yang dipakai saat encode; coba kedua varian.
    for (const salt of [SESSION_COOKIE_NAME, SESSION_COOKIE_NAME_SECURE]) {
      try {
        const payload = await decode({ token, secret, salt });
        const sidFromPayload =
          payload && typeof payload === "object" && "sid" in payload ? payload.sid : null;
        if (typeof sidFromPayload === "string" && sidFromPayload) return sidFromPayload;
      } catch {
        // lanjut ke salt berikutnya
      }
    }
    return null;
  } catch {
    return null;
  }
}

/** Terapkan batas masa berlaku sesi (untuk menghitung expiresAt cookie saat revoke). */
export function computeSessionExpiry(isRememberMe: boolean): Date {
  const maxAge = isRememberMe ? REMEMBER_ME_MAX_AGE_SECONDS : SHORT_SESSION_MAX_AGE_SECONDS;
  return new Date(Date.now() + maxAge * 1000);
}
