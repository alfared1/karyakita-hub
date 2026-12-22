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
      /** Epoch ms batas absolut sesi (8 jam atau 7 hari sesuai pilihan "Ingat saya"). */
      sessionExpiresAt: number;
      /** Versi sesi user saat login; pembanding untuk revocation di server. */
      sessionVersion: number | null;
    } & DefaultSession["user"];
  }
}
