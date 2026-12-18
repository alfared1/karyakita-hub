import NextAuth from "next-auth";
import { authConfig } from "@/auth.config";
import { prisma } from "@/lib/prisma";

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  callbacks: {
    ...authConfig.callbacks,
    async signIn({ user }) {
      if (!user.email) {
        return "/login?error=AccessDenied";
      }

      const existing = await prisma.user.findFirst({
        where: {
          email: { equals: user.email.trim(), mode: "insensitive" },
        },
        select: { id: true, isActive: true },
      });

      // Jika sudah terdaftar tapi dinonaktifkan oleh admin, tolak login
      if (existing && !existing.isActive) {
        return "/login?error=AccessDenied";
      }

      // Email terikat (aktif) -> langsung masuk ke /
      // Email belum terikat -> diizinkan masuk untuk melanjutkan ke /onboarding
      return true;
    },
    async jwt({ token, user, trigger }) {
      const email = user?.email ?? token.email;
      if (email && (user || !token.claimed || trigger === "update")) {
        const dbUser = await prisma.user.findFirst({
          where: {
            email: { equals: email.trim(), mode: "insensitive" },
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
          },
        });

        if (dbUser) {
          token.userId = dbUser.id;
          token.claimed = true;
          token.hasCompletedOnboarding = dbUser.hasCompletedOnboarding;
          token.shortName = dbUser.name;
          token.fullName = dbUser.fullName;
          token.role = dbUser.role;
          token.division = dbUser.division;
          token.avatarColor = dbUser.avatarColor;
        } else {
          token.userId = "";
          token.claimed = false;
          token.hasCompletedOnboarding = false;
          token.shortName = user?.name ?? (token.shortName as string) ?? "Co-Founder";
          token.fullName = user?.name ?? (token.fullName as string) ?? "Co-Founder";
          token.role = "MEMBER";
          token.division = "Belum Diklaim";
          token.avatarColor = "#0F4C3A";
        }
      }
      return token;
    },
  },
});
