import "server-only";
import { Prisma, Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { canManageStudioReport } from "@/lib/studio-access";

/**
 * Siklus hidup laporan Studio Data: Aktif ⇄ Arsip (aman permanen) dan Aktif/Arsip → Sampah
 * (dihapus otomatis 30 hari) → Pulihkan / Hapus Permanen. Halaman & komponen ikut terhapus (Cascade).
 */

export type StudioLifecycleAction = "archive" | "unarchive" | "trash" | "restore" | "purge";
export const STUDIO_LIFECYCLE_ACTIONS: StudioLifecycleAction[] = ["archive", "unarchive", "trash", "restore", "purge"];

type Viewer = { id: string; role: Role | string };

/** Laporan yang memakai sumber Keuangan di salah satu komponennya. */
export const FINANCE_BOUND_WHERE: Prisma.BiReportWhereInput = {
  pages: { some: { widgets: { some: { configJson: { path: ["dataSourceKey"], equals: "LIVE_FINANCE" } } } } },
};

/** Laporan yang boleh dilihat & dikelola viewer di Sampah & Arsip (selaras canManageStudioReport). */
export function studioManageableWhere(viewer: Viewer): Prisma.BiReportWhereInput {
  if (viewer.role === Role.SUPER_ADMIN) return {};
  if (viewer.role === Role.OPS_ADMIN) return { OR: [{ authorId: viewer.id }, { NOT: FINANCE_BOUND_WHERE }] };
  return { authorId: viewer.id };
}

export async function financeBoundIds(ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const rows = await prisma.biReport.findMany({ where: { id: { in: ids }, ...FINANCE_BOUND_WHERE }, select: { id: true } });
  return new Set(rows.map((r) => r.id));
}

export interface StudioBinItem {
  id: string;
  title: string;
  authorName: string;
  authorDivision: string | null;
  pageCount: number;
  financeBound: boolean;
  /** ISO: waktu masuk Sampah / Arsip. */
  at: string;
  byName: string | null;
}

export async function listStudioBin(viewer: Viewer, state: "trash" | "archive"): Promise<StudioBinItem[]> {
  const where: Prisma.BiReportWhereInput =
    state === "trash" ? { deletedAt: { not: null } } : { deletedAt: null, archivedAt: { not: null } };
  const rows = await prisma.biReport.findMany({
    where: { AND: [where, studioManageableWhere(viewer)] },
    orderBy: state === "trash" ? { deletedAt: "desc" } : { archivedAt: "desc" },
    select: {
      id: true,
      title: true,
      deletedAt: true,
      deletedById: true,
      archivedAt: true,
      archivedById: true,
      author: { select: { name: true, division: true } },
      _count: { select: { pages: true } },
    },
    take: 300,
  });
  const actorIds = [...new Set(rows.map((r) => (state === "trash" ? r.deletedById : r.archivedById)).filter((v): v is string => !!v))];
  const [actors, fin] = await Promise.all([
    actorIds.length ? prisma.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, name: true } }) : Promise.resolve([]),
    financeBoundIds(rows.map((r) => r.id)),
  ]);
  const nameOf = new Map(actors.map((a) => [a.id, a.name]));
  return rows.map((r) => {
    const by = state === "trash" ? r.deletedById : r.archivedById;
    return {
      id: r.id,
      title: r.title,
      authorName: r.author.name,
      authorDivision: r.author.division ?? null,
      pageCount: r._count.pages,
      financeBound: fin.has(r.id),
      at: ((state === "trash" ? r.deletedAt : r.archivedAt) ?? new Date()).toISOString(),
      byName: by ? nameOf.get(by) ?? null : null,
    };
  });
}

/** Jumlah laporan di Sampah yang terlihat oleh viewer (badge sidebar Sampah & Arsip). */
export function countStudioTrash(viewer: Viewer): Promise<number> {
  return prisma.biReport.count({ where: { AND: [{ deletedAt: { not: null } }, studioManageableWhere(viewer)] } });
}

export type LifecycleResult = { ok: true; action: StudioLifecycleAction } | { ok: false; status: number; error: string };

const STATE_ERROR: Record<StudioLifecycleAction, string> = {
  archive: "Laporan sudah diarsipkan atau berada di Sampah.",
  unarchive: "Laporan tidak sedang diarsipkan.",
  trash: "Laporan sudah berada di Sampah.",
  restore: "Laporan tidak berada di Sampah.",
  purge: "Hanya laporan di Sampah yang dapat dihapus permanen.",
};

export async function applyStudioLifecycle(viewer: Viewer, id: string, action: StudioLifecycleAction): Promise<LifecycleResult> {
  const report = await prisma.biReport.findUnique({ where: { id }, select: { id: true, authorId: true, deletedAt: true, archivedAt: true } });
  if (!report) return { ok: false, status: 404, error: "Laporan tidak ditemukan." };
  const financeBound = (await financeBoundIds([id])).has(id);
  if (!canManageStudioReport(viewer, { authorId: report.authorId, financeBound })) {
    return {
      ok: false,
      status: 403,
      error: financeBound
        ? "Laporan berisi data Keuangan hanya dapat dikelola Super Admin atau pembuatnya."
        : "Arsip & Sampah laporan hanya dapat dikelola Super Admin, Admin Operasional, atau pembuat laporan.",
    };
  }

  const now = new Date();
  // Prasyarat status ditulis di WHERE agar dua aksi bersamaan tidak saling menimpa.
  let count = 0;
  switch (action) {
    case "archive":
      count = (await prisma.biReport.updateMany({ where: { id, deletedAt: null, archivedAt: null }, data: { archivedAt: now, archivedById: viewer.id } })).count;
      break;
    case "unarchive":
      count = (await prisma.biReport.updateMany({ where: { id, deletedAt: null, archivedAt: { not: null } }, data: { archivedAt: null, archivedById: null } })).count;
      break;
    case "trash":
      count = (
        await prisma.biReport.updateMany({
          where: { id, deletedAt: null },
          data: { deletedAt: now, deletedById: viewer.id, archivedAt: null, archivedById: null },
        })
      ).count;
      break;
    case "restore":
      count = (await prisma.biReport.updateMany({ where: { id, deletedAt: { not: null } }, data: { deletedAt: null, deletedById: null } })).count;
      break;
    case "purge":
      count = (await prisma.biReport.deleteMany({ where: { id, deletedAt: { not: null } } })).count;
      break;
  }
  if (count !== 1) return { ok: false, status: 409, error: STATE_ERROR[action] };
  return { ok: true, action };
}
