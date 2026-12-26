import { Role } from "@prisma/client";

/**
 * Hak akses Studio Data (terpusat).
 * - Mode Edit: SUPER_ADMIN, CBDO/CDO (role TECH_CRM), FINANCE_ADMIN, OPS_ADMIN.
 * - Mode Lihat: seluruh anggota tim yang login.
 * - Sumber data Keuangan: hanya SUPER_ADMIN & FINANCE_ADMIN.
 */
export const STUDIO_EDITOR_ROLES: Role[] = [Role.SUPER_ADMIN, Role.TECH_CRM, Role.FINANCE_ADMIN, Role.OPS_ADMIN];
export const STUDIO_FINANCE_ROLES: Role[] = [Role.SUPER_ADMIN, Role.FINANCE_ADMIN];

type WithRole = { role: Role | string } | null | undefined;

export function canEditStudioData(user: WithRole): boolean {
  return !!user && STUDIO_EDITOR_ROLES.includes(user.role as Role);
}

export function canAccessFinanceSource(user: WithRole): boolean {
  return !!user && STUDIO_FINANCE_ROLES.includes(user.role as Role);
}

export const FINANCE_LOCKED_MESSAGE = "Data terbatas untuk Finance & Admin";
