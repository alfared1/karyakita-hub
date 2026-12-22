import { NextRequest, NextResponse } from "next/server";
import {
  clearAuthCookiesOnResponse,
  computeSessionExpiry,
  readSessionTokenFromCookieHeader,
  revokeSessionToken,
  writeAuthAudit,
} from "@/lib/auth-session";
import { decode } from "next-auth/jwt";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

/**
 * Endpoint logout yang dipanggil client SEBELUM signOut Auth.js.
 * - Mencabut token sesi di server (RevokedAuthSession) agar token lama mati.
 * - Menghapus seluruh auth cookie (Max-Age=0, path "/").
 * - Mencatat LOGOUT ke AuthAuditLog.
 * - Mengembalikan "logged out" dengan header Cache-Control no-store.
 */
export async function POST(req: NextRequest) {
  const isSecure = req.nextUrl.protocol === "https:";
  const cookieToken = readSessionTokenFromCookieHeader(req.headers.get("cookie"));

  let email: string | null = null;
  let userId: string | null = null;
  let expiresAt = computeSessionExpiry(true);

  if (cookieToken) {
    try {
      const secret = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET ?? "";
      for (const salt of ["__Secure-authjs.session-token", "authjs.session-token"]) {
        try {
          const payload = await decode({ token: cookieToken, secret, salt });
          if (payload) {
            email = typeof payload.email === "string" ? payload.email : null;
            userId = typeof payload.userId === "string" && payload.userId ? payload.userId : null;
            const exp = typeof payload.sessionExpiresAt === "number" ? payload.sessionExpiresAt : 0;
            if (exp > Date.now()) expiresAt = new Date(exp);
            break;
          }
        } catch {
          // coba salt berikutnya
        }
      }
    } catch {
      // Token tidak terbaca -> tetap lanjut bersihkan cookie.
    }

    await revokeSessionToken(cookieToken, expiresAt);
  }

  if (email || userId) {
    await writeAuthAudit({
      userId,
      email,
      event: "LOGOUT",
      userAgent: req.headers.get("user-agent"),
    });
  } else if (userId) {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true } });
    if (user?.email) {
      await writeAuthAudit({ userId, email: user.email, event: "LOGOUT", userAgent: req.headers.get("user-agent") });
    }
  }

  const res = NextResponse.json({ ok: true }, { status: 200 });
  res.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
  res.headers.set("Pragma", "no-cache");
  res.headers.set("Expires", "0");
  return clearAuthCookiesOnResponse(res, isSecure);
}
