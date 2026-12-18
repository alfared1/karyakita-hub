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
  },
  pages: {
    signIn: "/login",
    error: "/login",
  },
  providers: [
    Google({
      clientId: googleClientId || "missing-google-client-id",
      clientSecret: googleClientSecret || "missing-google-client-secret",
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
      }
      return session;
    },
  },
} satisfies NextAuthConfig;
