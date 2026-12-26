import { Role } from "@prisma/client";

/**
 * Hak akses Lembar Kerja (murni, aman untuk klien & server).
 * - SUPER_ADMIN & pemilik: selalu EDIT.
 * - TEAM_EDIT: semua anggota login EDIT. TEAM_VIEW: semua anggota login VIEW.
 * - ROLE_RESTRICTED: hanya role di allowedRoles (EDIT); selain itu NONE (disembunyikan & 403).
 */

export const SHEET_DIVISIONS = [
  { key: "UMUM", label: "Umum" },
  { key: "OPERASIONAL", label: "Operasional" },
  { key: "KEUANGAN", label: "Keuangan" },
  { key: "PEMASARAN", label: "Pemasaran" },
  { key: "RISET_B2B", label: "Riset & B2B" },
  { key: "KREATIF", label: "Kreatif" },
  { key: "AI_ACADEMY", label: "AI Academy" },
] as const;
export type SheetDivision = (typeof SHEET_DIVISIONS)[number]["key"];
export const SHEET_DIVISION_KEYS = SHEET_DIVISIONS.map((d) => d.key) as SheetDivision[];
export const sheetDivisionLabel = (key: string) => SHEET_DIVISIONS.find((d) => d.key === key)?.label ?? "Umum";

export const SHEET_ACCESS_MODES = [
  { key: "TEAM_VIEW", label: "Semua Bisa Lihat", hint: "Seluruh tim dapat membuka dalam Mode Lihat Saja; hanya pemilik & Super Admin yang mengedit." },
  { key: "TEAM_EDIT", label: "Kolaborasi Tim", hint: "Seluruh anggota tim yang login dapat melihat dan mengedit." },
  { key: "ROLE_RESTRICTED", label: "Terbatas", hint: "Hanya role terpilih yang dapat membuka & mengedit; role lain tidak melihatnya sama sekali." },
] as const;
export type SheetAccessMode = (typeof SHEET_ACCESS_MODES)[number]["key"];
export const SHEET_ACCESS_KEYS = SHEET_ACCESS_MODES.map((m) => m.key) as SheetAccessMode[];
export const sheetAccessLabel = (key: string) => SHEET_ACCESS_MODES.find((m) => m.key === key)?.label ?? "Semua Bisa Lihat";

export const SHEET_ROLE_KEYS: Role[] = [Role.SUPER_ADMIN, Role.OPS_ADMIN, Role.FINANCE_ADMIN, Role.TECH_CRM, Role.MEMBER];

export type SheetPermission = "NONE" | "VIEW" | "EDIT";
type Viewer = { id: string; role: Role | string } | null | undefined;
type WorkbookAccess = { ownerId: string; accessMode: string; allowedRoles: string[] };

export function getWorkbookPermission(user: Viewer, wb: WorkbookAccess): SheetPermission {
  if (!user) return "NONE";
  if (user.role === Role.SUPER_ADMIN || wb.ownerId === user.id) return "EDIT";
  if (wb.accessMode === "TEAM_EDIT") return "EDIT";
  if (wb.accessMode === "TEAM_VIEW") return "VIEW";
  if (wb.accessMode === "ROLE_RESTRICTED") return wb.allowedRoles.includes(String(user.role)) ? "EDIT" : "NONE";
  return "NONE";
}

/** Workbook divisi Keuangan diperlakukan sebagai data sensitif di Sampah & Arsip. */
export const isFinanceBoundWorkbook = (wb: { division: string }) => wb.division === "KEUANGAN";

/**
 * Kelola Arsip & Sampah serta pengaturan akses: SUPER_ADMIN, pemilik, atau OPS_ADMIN
 * (selama workbook bukan Keuangan dan OPS memang berhak membukanya).
 */
export function canManageWorkbook(user: Viewer, wb: WorkbookAccess & { division: string }): boolean {
  if (!user) return false;
  if (user.role === Role.SUPER_ADMIN || wb.ownerId === user.id) return true;
  return user.role === Role.OPS_ADMIN && !isFinanceBoundWorkbook(wb) && getWorkbookPermission(user, wb) !== "NONE";
}

/** Template Anggaran Proyek CFO hanya untuk Super Admin & Admin Keuangan. */
export const canUseFinanceSheetTemplate = (user: Viewer) => !!user && (user.role === Role.SUPER_ADMIN || user.role === Role.FINANCE_ADMIN);
