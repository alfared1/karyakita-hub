import NextAuth from "next-auth";
import { cookies, headers } from "next/headers";
import { authConfig } from "@/auth.config";
import { prisma } from "@/lib/prisma";
import {
  countConsecutiveLoginFailures,
  isLoginBlocked,
  REMEMBER_ME_MAX_AGE_SECONDS,
  SHORT_SESSION_MAX_AGE_SECONDS,
  writeAuthAudit,
} from "@/lib/auth-session";

const REMEMBER_COOKIE = "karyakita-remember";

function normalizeEmail(email: string | null | undefined): string {
  return (email ?? "").trim().toLowerCase();
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  callbacks: {
    ...authConfig.callbacks,
    async signIn({ user }) {
      const email = normalizeEmail(user.email);
      if (!email) {
        return "/login?error=AccessDenied";
      }

      const hdrs = await headers();
      const userAgent = hdrs.get("user-agent");

      // Rate-limit login gagal: 5x gagal berturut-turut -> jeda sementara 15 menit.
      const failures = await countConsecutiveLoginFailures(email);
      if (isLoginBlocked(failures)) {
        await writeAuthAudit({ email, event: "LOGIN_FAILED", userAgent });
        return "/login?error=TooManyAttempts";
      }

      const existing = await prisma.user.findFirst({
        where: { email: { equals: email, mode: "insensitive" } },
        select: { id: true, isActive: true },
      });

      // Terdaftar tapi dinonaktifkan oleh admin -> tolak
      if (existing && !existing.isActive) {
        await writeAuthAudit({ userId: existing.id, email, event: "LOGIN_FAILED", userAgent });
        return "/login?error=AccessDenied";
      }

      // Strict allowlist: email tak terdaftar hanya boleh lanjut ke /onboarding
      // bila masih ada slot Co-Founder yang belum diklaim. Setelah semua slot
      // terklaim, email asing ditolak total.
      if (!existing) {
        const unclaimedCount = await prisma.user.count({
          where: { email: null, isActive: true },
        });
        if (unclaimedCount === 0) {
          await writeAuthAudit({ email, event: "LOGIN_FAILED", userAgent });
          return "/login?error=NotRegistered";
        }
      }

      return true;
    },
    async jwt({ token, user, trigger }) {
      const isFreshSignIn = Boolean(user);
      const email = normalizeEmail(user?.email ?? (token.email as string | undefined));
      if (!email) return token;

      if (isFreshSignIn) {
        token.sid = crypto.randomUUID();
        token.sessionVersion = null;

        // Pilihan "Ingat saya di perangkat ini (7 hari)" disimpan di cookie
        // berumur pendek oleh halaman login sebelum redirect ke Google.
        let rememberMe = false;
        try {
          const cookieStore = await cookies();
          rememberMe = cookieStore.get(REMEMBER_COOKIE)?.value === "1";
        } catch {
          rememberMe = false;
        }
        const maxAgeSeconds = rememberMe
          ? REMEMBER_ME_MAX_AGE_SECONDS
          : SHORT_SESSION_MAX_AGE_SECONDS;
        token.rememberMe = rememberMe;
        token.sessionExpiresAt = Date.now() + maxAgeSeconds * 1000;
      } else {
        // Validasi sesi berjalan: habis waktu absolut -> tidak valid.
        const expiresAt = Number(token.sessionExpiresAt ?? 0);
        if (!expiresAt || Date.now() > expiresAt) {
          return null;
        }

        // Token yang sudah di-logout (revoked) tidak boleh dipakai lagi.
        const sid = typeof token.sid === "string" ? token.sid : null;
        if (sid) {
          try {
            const revoked = await prisma.revokedAuthSession.findUnique({
              where: { sid },
              select: { sid: true },
            });
            if (revoked) return null;
          } catch {
            // Tabel revocation opsional saat migrasi; jangan blokir sesi valid.
          }
        }
      }

      const shouldRefreshUser =
        isFreshSignIn || !token.claimed || trigger === "update";

      const dbUser = await prisma.user.findFirst({
        where: {
          email: { equals: email, mode: "insensitive" },
          isActive: true,
        },
        select: {
          id: true,
          name: true,
          fullName: true,
          role: true,
          division: true,
          avatarColor: true,
          hasCompletedOnboarding: true,
          sessionVersion: true,
        },
      });

      if (dbUser) {
        // Session revocation: versi sesi di token harus sama dengan versi di DB.
        // Naiknya sessionVersion (paksa logout / reset) langsung membatalkan
        // seluruh token lama milik user ini.
        if (
          token.sessionVersion !== null &&
          token.sessionVersion !== undefined &&
          token.sessionVersion !== dbUser.sessionVersion
        ) {
          // Fresh sign-in selalu mengambil versi terbaru; sesi berjalan ditendang.
          if (!isFreshSignIn) return null;
        }

        token.sessionVersion = dbUser.sessionVersion;
        token.userId = dbUser.id;
        token.claimed = true;
        token.hasCompletedOnboarding = dbUser.hasCompletedOnboarding;
        token.shortName = dbUser.name;
        token.fullName = dbUser.fullName;
        token.role = dbUser.role;
        token.division = dbUser.division;
        token.avatarColor = dbUser.avatarColor;

        if (isFreshSignIn) {
          let userAgent: string | null = null;
          try {
            userAgent = (await headers()).get("user-agent");
          } catch {
            userAgent = null;
          }
          await writeAuthAudit({
            userId: dbUser.id,
            email,
            event: "LOGIN_SUCCESS",
            userAgent,
          });
        }
      } else if (token.claimed) {
        // User terdaftar sebelumnya tapi kini nonaktif / tidak ada -> sesi batal.
        // (Kecuali fresh sign-in yang memang baru mau klaim slot.)
        if (!isFreshSignIn) return null;

        token.sessionVersion = null;
        token.userId = "";
        token.claimed = false;
        token.hasCompletedOnboarding = false;
        token.shortName = (user?.name as string | undefined) ?? "Co-Founder";
        token.fullName = (user?.name as string | undefined) ?? "Co-Founder";
        token.role = "MEMBER";
        token.division = "Belum Diklaim";
        token.avatarColor = "#0F4C3A";
      } else if (shouldRefreshUser) {
        // Belum klaim slot Co-Founder -> tetap di /onboarding.
        token.userId = "";
        token.claimed = false;
        token.sessionVersion = null;
        token.hasCompletedOnboarding = false;
        token.shortName =
          (user?.name as string | undefined) ??
          (token.shortName as string | undefined) ??
          "Co-Founder";
        token.fullName =
          (user?.name as string | undefined) ??
          (token.fullName as string | undefined) ??
          "Co-Founder";
        token.role = "MEMBER";
        token.division = "Belum Diklaim";
        token.avatarColor = "#0F4C3A";
      }

      return token;
    },
  },
});
