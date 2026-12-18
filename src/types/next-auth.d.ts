import type { Role } from "@prisma/client";
import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      claimed: boolean;
      hasCompletedOnboarding: boolean;
      name: string;
      fullName: string;
      email: string;
      role: Role;
      division: string;
      avatarColor: string;
      image?: string | null;
    } & DefaultSession["user"];
  }
}
