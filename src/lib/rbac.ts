import { Role } from "@prisma/client";
import { NextResponse } from "next/server";
import { auth } from "@/auth";

export async function getActiveSession() {
  const session = await auth();
  if (!session?.user?.claimed || !session?.user?.id) {
    return null;
  }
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
