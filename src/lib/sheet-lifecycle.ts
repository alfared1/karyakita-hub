import "server-only";
import { Prisma, Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { canManageWorkbook, isFinanceBoundWorkbook, sheetDivisionLabel } from "@/lib/sheet-access";
import { sheetManageableWhere } from "@/lib/sheet-server";

/**
 * Siklus hidup Lembar Kerja: Aktif ⇄ Arsip (aman permanen), Aktif/Arsip → Sampah (dihapus otomatis 30 hari)
 * → Pulihkan / Hapus Permanen. Tab, riwayat versi, dan kehadiran ikut terhapus (Cascade).
 */

export type SheetLifecycleAction = "archive" | "unarchive" | "trash" | "restore" | "purge";
export const SHEET_LIFECYCLE_ACTIONS: SheetLifecycleAction[] = ["archive", "unarchive", "trash", "restore", "purge"];

type Viewer = { id: string; role: Role | string };

export interface SheetBinItem {
  id: string;
  title: string;
  authorName: string;
  authorDivision: string | null;
  divisionLabel: string;
  tabCount: number;
  financeBound: boolean;
  at: string;
  byName: string | null;
}

export async function listSheetBin(viewer: Viewer, state: "trash" | "archive"): Promise<SheetBinItem[]> {
  const where: Prisma.SheetWorkbookWhereInput = state === "trash" ? { deletedAt: { not: null } } : { deletedAt: null, archivedAt: { not: null } };
  const rows = await prisma.sheetWorkbook.findMany({
    where: { AND: [where, sheetManageableWhere(viewer)] },
    orderBy: state === "trash" ? { deletedAt: "desc" } : { archivedAt: "desc" },
    select: {
      id: true,
      title: true,
      division: true,
      deletedAt: true,
      deletedById: true,
      archivedAt: true,
      archivedById: true,
      owner: { select: { name: true, division: true } },
      _count: { select: { tabs: true } },
    },
    take: 300,
  });
  const actorIds = [...new Set(rows.map((r) => (state === "trash" ? r.deletedById : r.archivedById)).filter((v): v is string => !!v))];
  const actors = actorIds.length ? await prisma.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, name: true } }) : [];
  const nameOf = new Map(actors.map((a) => [a.id, a.name]));
  return rows.map((r) => {
    const by = state === "trash" ? r.deletedById : r.archivedById;
    return {
      id: r.id,
      title: r.title,
      authorName: r.owner.name,
      authorDivision: r.owner.division ?? null,
      divisionLabel: sheetDivisionLabel(r.division),
      tabCount: r._count.tabs,
      financeBound: isFinanceBoundWorkbook(r),
      at: ((state === "trash" ? r.deletedAt : r.archivedAt) ?? new Date()).toISOString(),
      byName: by ? nameOf.get(by) ?? null : null,
    };
  });
}

export function countSheetTrash(viewer: Viewer): Promise<number> {
  return prisma.sheetWorkbook.count({ where: { AND: [{ deletedAt: { not: null } }, sheetManageableWhere(viewer)] } });
}

export type SheetLifecycleResult = { ok: true; action: SheetLifecycleAction } | { ok: false; status: number; error: string };

const STATE_ERROR: Record<SheetLifecycleAction, string> = {
  archive: "Lembar Kerja sudah diarsipkan atau berada di Sampah.",
  unarchive: "Lembar Kerja tidak sedang diarsipkan.",
  trash: "Lembar Kerja sudah berada di Sampah.",
  restore: "Lembar Kerja tidak berada di Sampah.",
  purge: "Hanya Lembar Kerja di Sampah yang dapat dihapus permanen.",
};

export async function applySheetLifecycle(viewer: Viewer, id: string, action: SheetLifecycleAction): Promise<SheetLifecycleResult> {
  const wb = await prisma.sheetWorkbook.findUnique({ where: { id }, select: { id: true, ownerId: true, division: true, accessMode: true, allowedRoles: true } });
  if (!wb) return { ok: false, status: 404, error: "Lembar Kerja tidak ditemukan." };
  if (!canManageWorkbook(viewer, wb)) {
    return {
      ok: false,
      status: 403,
      error: isFinanceBoundWorkbook(wb)
        ? "Lembar Kerja Keuangan hanya dapat dikelola Super Admin atau pemiliknya."
        : "Arsip & Sampah Lembar Kerja hanya dapat dikelola Super Admin, Admin Operasional, atau pemiliknya.",
    };
  }
  const now = new Date();
  let count = 0;
  switch (action) {
    case "archive":
      count = (await prisma.sheetWorkbook.updateMany({ where: { id, deletedAt: null, archivedAt: null }, data: { archivedAt: now, archivedById: viewer.id } })).count;
      break;
    case "unarchive":
      count = (await prisma.sheetWorkbook.updateMany({ where: { id, deletedAt: null, archivedAt: { not: null } }, data: { archivedAt: null, archivedById: null } })).count;
      break;
    case "trash":
      count = (await prisma.sheetWorkbook.updateMany({ where: { id, deletedAt: null }, data: { deletedAt: now, deletedById: viewer.id, archivedAt: null, archivedById: null } })).count;
      break;
    case "restore":
      count = (await prisma.sheetWorkbook.updateMany({ where: { id, deletedAt: { not: null } }, data: { deletedAt: null, deletedById: null } })).count;
      break;
    case "purge":
      count = (await prisma.sheetWorkbook.deleteMany({ where: { id, deletedAt: { not: null } } })).count;
      break;
  }
  if (count !== 1) return { ok: false, status: 409, error: STATE_ERROR[action] };
  return { ok: true, action };
}
