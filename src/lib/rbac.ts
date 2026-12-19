import { Role } from "@prisma/client";
import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

export async function getActiveSession() {
  const session = await auth();
  if (!session?.user?.email) {
    return null;
  }

  const dbUser = await prisma.user.findFirst({
    where: {
      isActive: true,
      OR: [
        ...(session.user.id ? [{ id: session.user.id }] : []),
        { email: { equals: session.user.email.trim(), mode: "insensitive" } },
      ],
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

  if (!dbUser) {
    return null;
  }

  session.user.id = dbUser.id;
  session.user.claimed = true;
  session.user.name = dbUser.name;
  session.user.fullName = dbUser.fullName;
  session.user.role = dbUser.role;
  session.user.division = dbUser.division;
  session.user.avatarColor = dbUser.avatarColor;
  session.user.hasCompletedOnboarding = dbUser.hasCompletedOnboarding;
  return session;
}

export function unauthorizedResponse() {
  return NextResponse.json(
    { error: "Akses ditolak. Silakan masuk dengan akun Google Co-Founder." },
    { status: 401 }
  );
}

export function forbiddenResponse(message = "Peran Anda tidak memiliki izin untuk aksi ini.") {
  return NextResponse.json({ error: message }, { status: 403 });
}

export function hasRole(role: Role, allowed: Role[]): boolean {
  return allowed.includes(role);
}

export function canReviewTasks(role: Role): boolean {
  return role === Role.SUPER_ADMIN || role === Role.OPS_ADMIN;
}

export function canToggleAcademicFreeze(role: Role): boolean {
  return role === Role.SUPER_ADMIN || role === Role.OPS_ADMIN;
}

export function canApproveFinance(role: Role): boolean {
  return role === Role.SUPER_ADMIN || role === Role.FINANCE_ADMIN;
}

export function canDeleteLead(role: Role): boolean {
  return role === Role.SUPER_ADMIN || role === Role.OPS_ADMIN || role === Role.TECH_CRM;
}

export function canManageUsers(role: Role): boolean {
  return role === Role.SUPER_ADMIN;
}
