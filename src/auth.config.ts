import type { NextAuthConfig } from "next-auth";
import Google from "next-auth/providers/google";
import type { Role } from "@prisma/client";

const googleClientId = process.env.GOOGLE_CLIENT_ID || process.env.AUTH_GOOGLE_ID || "";
const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET || process.env.AUTH_GOOGLE_SECRET || "";

if (process.env.NODE_ENV === "development" && (!googleClientId || !googleClientSecret)) {
  console.warn(
    "[KaryaKita Auth] GOOGLE_CLIENT_ID atau GOOGLE_CLIENT_SECRET belum diisi di .env. " +
      "Lengkapi kredensial Google OAuth 2.0 di .env agar tombol Masuk dengan Google dapat digunakan."
  );
}

export const authConfig = {
  trustHost: true,
  session: {
    strategy: "jwt",
    // Batas atas absolut 7 hari (mode "Ingat saya"). Mode 8 jam ditegakkan lewat
    // `sessionExpiresAt` di token (dicek di middleware + jwt callback).
    maxAge: 7 * 24 * 60 * 60,
  },
  pages: {
    signIn: "/login",
    error: "/login",
  },
  providers: [
    Google({
      clientId: googleClientId || "missing-google-client-id",
      clientSecret: googleClientSecret || "missing-google-client-secret",
      // Wajib: paksa layar pilih akun Google muncul setiap login agar Chrome
      // tidak otomatis memakai akun Google terakhir di browser.
      authorization: {
        params: {
          prompt: "select_account",
        },
      },
    }),
  ],
  callbacks: {
    async session({ session, token }) {
      if (session.user) {
        const userId = (token.userId as string) ?? "";
        const claimed = Boolean(token.claimed && userId);
        session.user.id = userId;
        session.user.claimed = claimed;
        session.user.hasCompletedOnboarding = Boolean(token.hasCompletedOnboarding);
        session.user.name = (token.shortName as string) ?? session.user.name ?? "";
        session.user.fullName = (token.fullName as string) ?? session.user.name ?? "";
        session.user.role = (token.role as Role) ?? "MEMBER";
        session.user.division = (token.division as string) ?? "Belum Diklaim";
        session.user.avatarColor = (token.avatarColor as string) ?? "#0F4C3A";
        session.user.sessionExpiresAt = Number(token.sessionExpiresAt ?? 0);
        session.user.sessionVersion =
          typeof token.sessionVersion === "number" ? token.sessionVersion : null;
      }
      return session;
    },
  },
} satisfies NextAuthConfig;
