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

/**
 * Kelola Arsip & Sampah laporan: SUPER_ADMIN & OPS_ADMIN untuk semua laporan, pembuat untuk laporannya.
 * Laporan yang memakai data Keuangan hanya dapat dikelola SUPER_ADMIN atau pembuatnya sendiri.
 */
export function canManageStudioReport(
  user: ({ id: string; role: Role | string }) | null | undefined,
  report: { authorId: string; financeBound?: boolean }
): boolean {
  if (!user) return false;
  if (user.role === Role.SUPER_ADMIN || report.authorId === user.id) return true;
  return user.role === Role.OPS_ADMIN && !report.financeBound;
}
