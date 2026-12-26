import "server-only";
import { Prisma, Role } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getActiveSession, unauthorizedResponse } from "@/lib/rbac";
import { json } from "@/lib/finance-server";
import { canManageWorkbook, getWorkbookPermission, SHEET_ACCESS_KEYS, SHEET_DIVISION_KEYS, SHEET_ROLE_KEYS, type SheetPermission } from "@/lib/sheet-access";
import {
  CELL_FORMATS,
  CELL_HIGHLIGHTS,
  importKey,
  parseCellKey,
  parseRangeRef,
  SheetEvaluator,
  SHEET_MAX_COLS,
  SHEET_MAX_RAW,
  SHEET_MAX_ROWS,
  SHEET_MAX_TABS,
  type SheetCell,
  type SheetCells,
  type SheetError,
  type SheetTabLike,
  type SheetValue,
} from "@/lib/sheet-formula";
import { TAB_ACCENTS, type SheetTabDraft } from "@/lib/sheet-templates";

export { json };

export type SheetUser = { id: string; name: string; role: Role };
type Guard = { ok: true; user: SheetUser } | { ok: false; response: Response };

/** Semua anggota tim yang login boleh memakai Lembar Kerja; izin per workbook dicek terpisah. */
export async function guardSheet(): Promise<Guard> {
  const session = await getActiveSession();
  if (!session) return { ok: false, response: unauthorizedResponse() };
  return { ok: true, user: { id: session.user.id, name: session.user.name ?? "", role: session.user.role as Role } };
}

/** Workbook yang boleh terlihat oleh viewer (ROLE_RESTRICTED disembunyikan dari role lain). */
export function sheetVisibleWhere(viewer: { id: string; role: Role | string }): Prisma.SheetWorkbookWhereInput {
  if (viewer.role === Role.SUPER_ADMIN) return {};
  return {
    OR: [{ ownerId: viewer.id }, { accessMode: { in: ["TEAM_VIEW", "TEAM_EDIT"] } }, { accessMode: "ROLE_RESTRICTED", allowedRoles: { has: String(viewer.role) } }],
  };
}

/** Workbook yang boleh dikelola viewer di Sampah & Arsip (selaras canManageWorkbook). */
export function sheetManageableWhere(viewer: { id: string; role: Role | string }): Prisma.SheetWorkbookWhereInput {
  if (viewer.role === Role.SUPER_ADMIN) return {};
  if (viewer.role === Role.OPS_ADMIN) return { AND: [sheetVisibleWhere(viewer), { OR: [{ ownerId: viewer.id }, { division: { not: "KEUANGAN" } }] }] };
  return { ownerId: viewer.id };
}

/* ───────────────────────── Sanitasi sel ───────────────────────── */

const STYLE_KEYS = new Set(["bold", "italic", "align", "bg"]);

/** Bersihkan peta sel dari klien: kunci A1 valid & dalam batas grid, nilai dibatasi, properti asing dibuang. */
export function sanitizeCells(raw: unknown, rowCount: number, colCount: number): SheetCells {
  const out: SheetCells = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  let n = 0;
  for (const [key, v] of Object.entries(raw as Record<string, unknown>)) {
    const p = parseCellKey(key);
    if (!p || p.r >= rowCount || p.c >= colCount || key !== key.toUpperCase() || key.includes("$")) continue;
    if (!v || typeof v !== "object") continue;
    const src = v as Record<string, unknown>;
    const cell: SheetCell = { raw: typeof src.raw === "string" ? src.raw.slice(0, SHEET_MAX_RAW) : "" };
    if (typeof src.format === "string" && (CELL_FORMATS as readonly string[]).includes(src.format) && src.format !== "text") cell.format = src.format as SheetCell["format"];
    if (cell.format === "dropdown" && Array.isArray(src.options)) {
      const opts = [...new Set(src.options.filter((o): o is string => typeof o === "string").map((o) => o.trim().slice(0, 80)).filter(Boolean))].slice(0, 50);
      if (opts.length) cell.options = opts;
    }
    if (src.style && typeof src.style === "object") {
      const st = src.style as Record<string, unknown>;
      const style: NonNullable<SheetCell["style"]> = {};
      if (st.bold === true) style.bold = true;
      if (st.italic === true) style.italic = true;
      if (st.align === "left" || st.align === "center" || st.align === "right") style.align = st.align;
      if (typeof st.bg === "string" && (CELL_HIGHLIGHTS as readonly string[]).includes(st.bg)) style.bg = st.bg as NonNullable<SheetCell["style"]>["bg"];
      if (Object.keys(style).some((k) => STYLE_KEYS.has(k))) cell.style = style;
    }
    if (cell.raw === "" && !cell.format && !cell.style) continue;
    out[key] = cell;
    if (++n >= 40_000) break;
  }
  return out;
}

export function sanitizeColumns(raw: unknown, colCount: number): Record<string, { width?: number }> {
  const out: Record<string, { width?: number }> = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const p = parseCellKey(`${k}1`);
    if (!p || p.c >= colCount || !v || typeof v !== "object") continue;
    const w = (v as { width?: unknown }).width;
    if (typeof w === "number" && Number.isFinite(w)) out[k] = { width: Math.round(Math.min(600, Math.max(48, w))) };
  }
  return out;
}

export const tabInputSchema = z.object({
  id: z.string().trim().regex(/^[A-Za-z0-9_-]{6,40}$/).optional(),
  name: z.string().trim().min(1, "Nama tab wajib diisi.").max(40, "Nama tab maksimal 40 karakter."),
  accentColor: z.enum(TAB_ACCENTS).nullable().optional(),
  freezeHeader: z.boolean().default(true),
  rowCount: z.number().int().min(1).max(SHEET_MAX_ROWS, `Maksimal ${SHEET_MAX_ROWS.toLocaleString("id-ID")} baris per tab.`),
  colCount: z.number().int().min(1).max(SHEET_MAX_COLS, `Maksimal ${SHEET_MAX_COLS} kolom per tab.`),
  columns: z.unknown().optional(),
  cells: z.unknown(),
});

export const saveWorkbookSchema = z.object({
  baseVersion: z.number().int().min(1),
  title: z.string().trim().min(1, "Judul wajib diisi.").max(120),
  description: z.string().trim().max(500).nullable().optional(),
  tabs: z.array(tabInputSchema).min(1, "Minimal 1 tab.").max(SHEET_MAX_TABS, `Maksimal ${SHEET_MAX_TABS} tab.`),
});
export type SaveWorkbookInput = z.infer<typeof saveWorkbookSchema>;

export const accessSchema = z.object({
  accessMode: z.enum(SHEET_ACCESS_KEYS as [string, ...string[]]),
  allowedRoles: z.array(z.enum(SHEET_ROLE_KEYS as [string, ...string[]])).max(10).default([]),
  division: z.enum(SHEET_DIVISION_KEYS as [string, ...string[]]).optional(),
});

/* ───────────────────────── Bentuk data klien ───────────────────────── */

export interface SheetTabDto {
  id: string;
  name: string;
  accentColor: string | null;
  order: number;
  freezeHeader: boolean;
  rowCount: number;
  colCount: number;
  columns: Record<string, { width?: number }>;
  cells: SheetCells;
}

export interface SheetWorkbookDto {
  id: string;
  title: string;
  description: string | null;
  division: string;
  accessMode: string;
  allowedRoles: string[];
  ownerId: string;
  ownerName: string;
  version: number;
  updatedAt: string;
  archivedAt: string | null;
  tabs: SheetTabDto[];
  permission: SheetPermission;
  canManage: boolean;
}

const WB_INCLUDE = { owner: { select: { name: true } }, tabs: { orderBy: { order: "asc" as const } } };
type WbWithTabs = Prisma.SheetWorkbookGetPayload<{ include: typeof WB_INCLUDE }>;

export function tabToDto(t: WbWithTabs["tabs"][number]): SheetTabDto {
  return {
    id: t.id,
    name: t.name,
    accentColor: t.accentColor,
    order: t.order,
    freezeHeader: t.freezeHeader,
    rowCount: t.rowCount,
    colCount: t.colCount,
    columns: (t.columnsJson && typeof t.columnsJson === "object" ? t.columnsJson : {}) as SheetTabDto["columns"],
    cells: (t.cellsJson && typeof t.cellsJson === "object" && !Array.isArray(t.cellsJson) ? t.cellsJson : {}) as unknown as SheetCells,
  };
}

function toDto(wb: WbWithTabs, viewer: { id: string; role: Role | string }): SheetWorkbookDto {
  return {
    id: wb.id,
    title: wb.title,
    description: wb.description,
    division: wb.division,
    accessMode: wb.accessMode,
    allowedRoles: wb.allowedRoles,
    ownerId: wb.ownerId,
    ownerName: wb.owner.name,
    version: wb.version,
    updatedAt: wb.updatedAt.toISOString(),
    archivedAt: wb.archivedAt?.toISOString() ?? null,
    tabs: wb.tabs.map(tabToDto),
    permission: getWorkbookPermission(viewer, wb),
    canManage: canManageWorkbook(viewer, wb),
  };
}

export type LoadResult =
  | { ok: true; workbook: SheetWorkbookDto }
  | { ok: false; status: 403 | 404 | 410; error: string; trashed?: boolean };

/** Muat workbook aktif/arsip untuk viewer. Sampah → 410, tanpa izin → 403. */
export async function loadWorkbookFor(viewer: { id: string; role: Role | string }, id: string): Promise<LoadResult> {
  const wb = await prisma.sheetWorkbook.findUnique({ where: { id }, include: WB_INCLUDE });
  if (!wb) return { ok: false, status: 404, error: "Lembar Kerja tidak ditemukan." };
  if (getWorkbookPermission(viewer, wb) === "NONE") return { ok: false, status: 403, error: "Lembar Kerja ini terbatas untuk role tertentu." };
  if (wb.deletedAt) return { ok: false, status: 410, error: "Lembar Kerja ini berada di Sampah.", trashed: true };
  return { ok: true, workbook: toDto(wb, viewer) };
}

/* ───────────────────────── Snapshot & simpan ───────────────────────── */

export interface SheetSnapshot {
  title: string;
  tabs: Array<Omit<SheetTabDto, "id" | "order"> & { id?: string }>;
}

export function snapshotFromTabs(title: string, tabs: SheetTabDto[]): SheetSnapshot {
  return {
    title,
    tabs: tabs.map((t) => ({ id: t.id, name: t.name, accentColor: t.accentColor, freezeHeader: t.freezeHeader, rowCount: t.rowCount, colCount: t.colCount, columns: t.columns, cells: t.cells })),
  };
}

const AUTO_REVISION_GAP_MS = 10 * 60 * 1000;
const MAX_REVISIONS = 60;

async function pruneRevisions(tx: Prisma.TransactionClient, workbookId: string) {
  const old = await tx.sheetRevision.findMany({ where: { workbookId }, orderBy: { createdAt: "desc" }, skip: MAX_REVISIONS, select: { id: true } });
  if (old.length) await tx.sheetRevision.deleteMany({ where: { id: { in: old.map((o) => o.id) } } });
}

/** Snapshot otomatis paling sering tiap 10 menit, jadi riwayat tetap ringkas. */
async function autoRevision(tx: Prisma.TransactionClient, workbookId: string, version: number, title: string, dtos: SheetTabDto[], userId: string): Promise<boolean> {
  const last = await tx.sheetRevision.findFirst({ where: { workbookId }, orderBy: { createdAt: "desc" }, select: { createdAt: true } });
  if (last && Date.now() - last.createdAt.getTime() <= AUTO_REVISION_GAP_MS) return false;
  await tx.sheetRevision.create({
    data: { workbookId, version, summary: "Simpan otomatis", snapshotJson: snapshotFromTabs(title, dtos) as unknown as Prisma.InputJsonValue, createdById: userId },
  });
  await pruneRevisions(tx, workbookId);
  return true;
}

/** Ganti seluruh tab workbook dalam transaksi yang sama (tab lama yang tidak dikirim ikut dihapus). */
async function replaceTabs(tx: Prisma.TransactionClient, workbookId: string, tabs: Array<{ id?: string; name: string; accentColor?: string | null; freezeHeader: boolean; rowCount: number; colCount: number; columns: object; cells: object }>) {
  const existing = await tx.sheetTab.findMany({ where: { workbookId }, select: { id: true } });
  const existingIds = new Set(existing.map((t) => t.id));
  const keep = new Set(tabs.map((t) => t.id).filter((id): id is string => !!id && existingIds.has(id)));
  await tx.sheetTab.deleteMany({ where: { workbookId, id: { notIn: [...keep] } } });
  for (const [order, t] of tabs.entries()) {
    const data = {
      name: t.name,
      accentColor: t.accentColor ?? null,
      order,
      freezeHeader: t.freezeHeader,
      rowCount: t.rowCount,
      colCount: t.colCount,
      columnsJson: t.columns as Prisma.InputJsonValue,
      cellsJson: t.cells as Prisma.InputJsonValue,
    };
    if (t.id && keep.has(t.id)) await tx.sheetTab.update({ where: { id: t.id }, data });
    else await tx.sheetTab.create({ data: { ...data, workbookId } });
  }
}

export type SaveResult =
  | { ok: true; version: number; tabs: SheetTabDto[]; revisionCreated: boolean }
  | { ok: false; status: number; error: string; conflict?: boolean; version?: number };

/** Simpan workbook dengan optimistic locking (baseVersion harus sama dengan versi di database). */
export async function saveWorkbook(viewer: SheetUser, id: string, input: SaveWorkbookInput): Promise<SaveResult> {
  const wb = await prisma.sheetWorkbook.findUnique({ where: { id }, select: { ownerId: true, accessMode: true, allowedRoles: true, deletedAt: true, archivedAt: true, version: true } });
  if (!wb) return { ok: false, status: 404, error: "Lembar Kerja tidak ditemukan." };
  const perm = getWorkbookPermission(viewer, wb);
  if (perm === "NONE") return { ok: false, status: 403, error: "Lembar Kerja ini terbatas untuk role tertentu." };
  if (perm !== "EDIT") return { ok: false, status: 403, error: "Anda hanya memiliki akses lihat pada Lembar Kerja ini." };
  if (wb.deletedAt) return { ok: false, status: 410, error: "Lembar Kerja ini berada di Sampah." };
  if (wb.archivedAt) return { ok: false, status: 409, error: "Lembar Kerja sedang diarsipkan — keluarkan dari Arsip untuk mengedit." };

  const tabs = input.tabs.map((t) => ({
    id: t.id,
    name: t.name,
    accentColor: t.accentColor ?? null,
    freezeHeader: t.freezeHeader,
    rowCount: t.rowCount,
    colCount: t.colCount,
    columns: sanitizeColumns(t.columns, t.colCount),
    cells: sanitizeCells(t.cells, t.rowCount, t.colCount),
  }));
  const names = new Set<string>();
  for (const t of tabs) {
    const k = t.name.toLowerCase();
    if (names.has(k)) return { ok: false, status: 400, error: `Nama tab "${t.name}" dipakai lebih dari sekali.` };
    names.add(k);
  }

  try {
    return await prisma.$transaction(async (tx) => {
      const bumped = await tx.sheetWorkbook.updateMany({
        where: { id, version: input.baseVersion, deletedAt: null, archivedAt: null },
        data: { version: { increment: 1 }, title: input.title, ...(input.description !== undefined ? { description: input.description } : {}) },
      });
      if (bumped.count !== 1) {
        const cur = await tx.sheetWorkbook.findUnique({ where: { id }, select: { version: true } });
        return { ok: false as const, status: 409, conflict: true, version: cur?.version, error: "Ada perubahan dari anggota tim lain. Muat versi terbaru sebelum melanjutkan." };
      }
      await replaceTabs(tx, id, tabs);
      const version = input.baseVersion + 1;
      const fresh = await tx.sheetTab.findMany({ where: { workbookId: id }, orderBy: { order: "asc" } });
      const dtos = fresh.map(tabToDto);
      const revisionCreated = await autoRevision(tx, id, version, input.title, dtos, viewer.id);
      return { ok: true as const, version, tabs: dtos, revisionCreated };
    });
  } catch (err) {
    console.error("[lembar-kerja] gagal menyimpan", err instanceof Error ? err.message : err);
    return { ok: false, status: 500, error: "Lembar Kerja gagal disimpan. Coba lagi." };
  }
}

export async function createRevision(viewer: SheetUser, id: string, summary: string | null): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const r = await loadWorkbookFor(viewer, id);
  if (!r.ok) return r;
  if (r.workbook.permission !== "EDIT") return { ok: false, status: 403, error: "Anda hanya memiliki akses lihat pada Lembar Kerja ini." };
  await prisma.$transaction(async (tx) => {
    await tx.sheetRevision.create({
      data: {
        workbookId: id,
        version: r.workbook.version,
        summary: summary?.trim().slice(0, 120) || "Snapshot manual",
        snapshotJson: snapshotFromTabs(r.workbook.title, r.workbook.tabs) as unknown as Prisma.InputJsonValue,
        createdById: viewer.id,
      },
    });
    await pruneRevisions(tx, id);
  });
  return { ok: true };
}

/** Pulihkan snapshot: keadaan saat ini disimpan dulu sebagai revisi agar pemulihan bisa dibatalkan. */
export async function restoreRevision(viewer: SheetUser, id: string, revisionId: string): Promise<SaveResult> {
  const r = await loadWorkbookFor(viewer, id);
  if (!r.ok) return r;
  if (r.workbook.permission !== "EDIT") return { ok: false, status: 403, error: "Anda hanya memiliki akses lihat pada Lembar Kerja ini." };
  if (r.workbook.archivedAt) return { ok: false, status: 409, error: "Lembar Kerja sedang diarsipkan — keluarkan dari Arsip untuk mengedit." };
  const rev = await prisma.sheetRevision.findFirst({ where: { id: revisionId, workbookId: id } });
  if (!rev) return { ok: false, status: 404, error: "Riwayat versi tidak ditemukan." };
  const snap = rev.snapshotJson as unknown as SheetSnapshot;
  const tabs = (Array.isArray(snap?.tabs) ? snap.tabs : []).slice(0, SHEET_MAX_TABS).map((t) => {
    const rowCount = Math.min(SHEET_MAX_ROWS, Math.max(1, Number(t.rowCount) || 30));
    const colCount = Math.min(SHEET_MAX_COLS, Math.max(1, Number(t.colCount) || 12));
    return {
      id: typeof t.id === "string" ? t.id : undefined,
      name: String(t.name ?? "Sheet").slice(0, 40) || "Sheet",
      accentColor: (TAB_ACCENTS as readonly string[]).includes(String(t.accentColor)) ? String(t.accentColor) : null,
      freezeHeader: t.freezeHeader !== false,
      rowCount,
      colCount,
      columns: sanitizeColumns(t.columns, colCount),
      cells: sanitizeCells(t.cells, rowCount, colCount),
    };
  });
  if (!tabs.length) return { ok: false, status: 400, error: "Snapshot kosong dan tidak dapat dipulihkan." };
  try {
    return await prisma.$transaction(async (tx) => {
      await tx.sheetRevision.create({
        data: {
          workbookId: id,
          version: r.workbook.version,
          summary: "Sebelum pemulihan versi",
          snapshotJson: snapshotFromTabs(r.workbook.title, r.workbook.tabs) as unknown as Prisma.InputJsonValue,
          createdById: viewer.id,
        },
      });
      const bumped = await tx.sheetWorkbook.updateMany({ where: { id, version: r.workbook.version, deletedAt: null, archivedAt: null }, data: { version: { increment: 1 } } });
      if (bumped.count !== 1) throw new Error("conflict");
      await replaceTabs(tx, id, tabs);
      await pruneRevisions(tx, id);
      const fresh = await tx.sheetTab.findMany({ where: { workbookId: id }, orderBy: { order: "asc" } });
      return { ok: true as const, version: r.workbook.version + 1, tabs: fresh.map(tabToDto), revisionCreated: true };
    });
  } catch (err) {
    if (err instanceof Error && err.message === "conflict") return { ok: false, status: 409, conflict: true, error: "Ada perubahan dari anggota tim lain. Muat versi terbaru lalu coba lagi." };
    console.error("[lembar-kerja] gagal memulihkan", err instanceof Error ? err.message : err);
    return { ok: false, status: 500, error: "Versi gagal dipulihkan. Coba lagi." };
  }
}

/** Buat workbook baru dari template (blank / cmo / cbdo / cfo). */
export async function createWorkbookFromDraft(ownerId: string, draft: { title: string; description: string | null; division: string; accessMode: string; allowedRoles: string[]; tabs: SheetTabDraft[] }): Promise<string> {
  const wb = await prisma.sheetWorkbook.create({
    data: {
      title: draft.title,
      description: draft.description,
      division: draft.division,
      accessMode: draft.accessMode,
      allowedRoles: draft.allowedRoles,
      ownerId,
      tabs: {
        create: draft.tabs.map((t, order) => ({
          name: t.name,
          accentColor: t.accentColor,
          order,
          freezeHeader: t.freezeHeader,
          rowCount: t.rowCount,
          colCount: t.colCount,
          columnsJson: t.columns as unknown as Prisma.InputJsonValue,
          cellsJson: sanitizeCells(t.cells, t.rowCount, t.colCount) as unknown as Prisma.InputJsonValue,
        })),
      },
    },
    select: { id: true },
  });
  return wb.id;
}

/* ───────────────────────── Simpan per sel (anti-timpa) ───────────────────────── */

const cellChangeSchema = z.object({ base: z.unknown().optional(), next: z.unknown().optional() });
export const patchCellsSchema = z.object({
  baseVersion: z.number().int().min(1),
  title: z.string().trim().min(1, "Judul wajib diisi.").max(120).optional(),
  patches: z
    .array(z.object({ tabId: z.string().trim().regex(/^[A-Za-z0-9_-]{6,40}$/), changes: z.record(z.string().max(8), cellChangeSchema) }))
    .max(SHEET_MAX_TABS),
});
export type PatchCellsInput = z.infer<typeof patchCellsSchema>;

const MAX_PATCH_CELLS = 20_000;

/** Bentuk kanonik sel untuk perbandingan (null = kosong). */
function canonCell(key: string, raw: unknown, rows: number, cols: number): SheetCell | null {
  if (raw === null || raw === undefined) return null;
  return sanitizeCells({ [key]: raw }, rows, cols)[key] ?? null;
}
const sameCell = (a: SheetCell | null, b: SheetCell | null) => JSON.stringify(a) === JSON.stringify(b);
function stableCell(c: SheetCell | undefined | null): SheetCell | null {
  if (!c) return null;
  const out: SheetCell = { raw: c.raw };
  if (c.format) out.format = c.format;
  if (c.options) out.options = c.options;
  if (c.style) {
    const st: NonNullable<SheetCell["style"]> = {};
    if (c.style.bold) st.bold = true;
    if (c.style.italic) st.italic = true;
    if (c.style.align) st.align = c.style.align;
    if (c.style.bg) st.bg = c.style.bg;
    if (Object.keys(st).length) out.style = st;
  }
  return out;
}

export type PatchResult =
  | { ok: true; version: number; tabs: SheetTabDto[]; conflicts: Array<{ tabId: string; key: string }>; applied: number; revisionCreated: boolean }
  | { ok: false; status: number; error: string; conflict?: boolean; version?: number };

/**
 * Gabungkan perubahan per sel ke data terbaru di database (3-arah: base klien vs isi server).
 * Sel yang tidak disentuh orang lain selalu tersimpan; konflik hanya bila sel yang sama sudah
 * diubah anggota lain ke nilai berbeda — nilai server dipertahankan dan sel dilaporkan.
 */
export async function patchCells(viewer: SheetUser, id: string, input: PatchCellsInput): Promise<PatchResult> {
  const wb = await prisma.sheetWorkbook.findUnique({ where: { id }, select: { ownerId: true, accessMode: true, allowedRoles: true, deletedAt: true, archivedAt: true } });
  if (!wb) return { ok: false, status: 404, error: "Lembar Kerja tidak ditemukan." };
  const perm = getWorkbookPermission(viewer, wb);
  if (perm === "NONE") return { ok: false, status: 403, error: "Lembar Kerja ini terbatas untuk role tertentu." };
  if (perm !== "EDIT") return { ok: false, status: 403, error: "Anda hanya memiliki akses lihat pada Lembar Kerja ini." };
  if (wb.deletedAt) return { ok: false, status: 410, error: "Lembar Kerja ini berada di Sampah." };
  if (wb.archivedAt) return { ok: false, status: 409, error: "Lembar Kerja sedang diarsipkan — keluarkan dari Arsip untuk mengedit." };
  const total = input.patches.reduce((s, p) => s + Object.keys(p.changes).length, 0);
  if (total > MAX_PATCH_CELLS) return { ok: false, status: 400, error: "Terlalu banyak sel dalam satu penyimpanan." };

  for (let attempt = 0; attempt < 4; attempt++) {
    const cur = await prisma.sheetWorkbook.findUnique({ where: { id }, select: { version: true, title: true, tabs: { orderBy: { order: "asc" } } } });
    if (!cur) return { ok: false, status: 404, error: "Lembar Kerja tidak ditemukan." };
    const byId = new Map(cur.tabs.map((t) => [t.id, t]));
    const conflicts: Array<{ tabId: string; key: string }> = [];
    const updates: Array<{ id: string; cells: SheetCells }> = [];
    let applied = 0;
    for (const p of input.patches) {
      const t = byId.get(p.tabId);
      if (!t) {
        for (const key of Object.keys(p.changes)) conflicts.push({ tabId: p.tabId, key });
        continue;
      }
      const cells: SheetCells = { ...(tabToDto(t).cells as SheetCells) };
      let touched = false;
      for (const [key, ch] of Object.entries(p.changes)) {
        const pos = parseCellKey(key);
        if (!pos || key !== key.toUpperCase() || key.includes("$") || pos.r >= t.rowCount || pos.c >= t.colCount) continue;
        const current = stableCell(cells[key]);
        const base = canonCell(key, ch.base, t.rowCount, t.colCount);
        const next = canonCell(key, ch.next, t.rowCount, t.colCount);
        if (sameCell(current, next)) continue;
        if (!sameCell(current, base)) {
          conflicts.push({ tabId: t.id, key });
          continue;
        }
        if (next) cells[key] = next;
        else delete cells[key];
        touched = true;
        applied++;
      }
      if (touched) updates.push({ id: t.id, cells });
    }
    const title = input.title && input.title !== cur.title ? input.title : undefined;
    if (!updates.length && !title) {
      return { ok: true, version: cur.version, tabs: cur.tabs.map(tabToDto), conflicts, applied: 0, revisionCreated: false };
    }
    try {
      const res = await prisma.$transaction(async (tx) => {
        const bumped = await tx.sheetWorkbook.updateMany({ where: { id, version: cur.version, deletedAt: null, archivedAt: null }, data: { version: { increment: 1 }, ...(title ? { title } : {}) } });
        if (bumped.count !== 1) return null;
        for (const u of updates) await tx.sheetTab.update({ where: { id: u.id }, data: { cellsJson: u.cells as unknown as Prisma.InputJsonValue } });
        const version = cur.version + 1;
        const fresh = await tx.sheetTab.findMany({ where: { workbookId: id }, orderBy: { order: "asc" } });
        const dtos = fresh.map(tabToDto);
        const revisionCreated = await autoRevision(tx, id, version, title ?? cur.title, dtos, viewer.id);
        return { version, dtos, revisionCreated };
      });
      if (!res) continue; // ada simpanan lain di sela-sela: baca ulang lalu gabungkan lagi
      return { ok: true, version: res.version, tabs: res.dtos, conflicts, applied, revisionCreated: res.revisionCreated };
    } catch (err) {
      console.error("[lembar-kerja] gagal menyimpan sel", err instanceof Error ? err.message : err);
      return { ok: false, status: 500, error: "Lembar Kerja gagal disimpan. Coba lagi." };
    }
  }
  return { ok: false, status: 409, conflict: true, error: "Lembar Kerja sedang ramai disunting. Coba lagi sebentar." };
}

/* ───────────────────────── IMPORTRANGE internal ───────────────────────── */

export const IMPORT_DENIED: SheetError = { error: "#REF!", detail: "Akses Ditolak" };
const MAX_IMPORT_REQUESTS = 20;

export const importRangeSchema = z.object({
  requests: z
    .array(z.object({ workbookId: z.string().trim().regex(/^[A-Za-z0-9_-]{6,40}$/), range: z.string().trim().min(1).max(200) }))
    .min(1)
    .max(MAX_IMPORT_REQUESTS),
});

/**
 * Nilai terhitung rentang dari workbook lain. Setiap sumber dicek dengan getWorkbookPermission:
 * tanpa izin minimal VIEW → #REF! Akses Ditolak (workbook ROLE_RESTRICTED tidak bisa ditembus).
 * IMPORTRANGE di dalam workbook sumber tidak diteruskan (mencegah rantai & lingkaran antar-workbook).
 */
export async function resolveImports(viewer: { id: string; role: Role | string }, requests: Array<{ workbookId: string; range: string }>): Promise<Map<string, SheetValue[][] | SheetError>> {
  const out = new Map<string, SheetValue[][] | SheetError>();
  const list = requests.slice(0, MAX_IMPORT_REQUESTS);
  if (!list.length) return out;
  const ids = [...new Set(list.map((r) => r.workbookId))];
  const wbs = await prisma.sheetWorkbook.findMany({ where: { id: { in: ids } }, include: { tabs: { orderBy: { order: "asc" } } } });
  const byId = new Map(wbs.map((w) => [w.id, w]));
  const evals = new Map<string, { tabs: SheetTabLike[]; ev: SheetEvaluator }>();
  for (const req of list) {
    const key = importKey(req.workbookId, req.range);
    if (out.has(key)) continue;
    const wb = byId.get(req.workbookId);
    if (!wb || wb.deletedAt) {
      out.set(key, { error: "#REF!", detail: "Sumber tidak ditemukan" });
      continue;
    }
    if (getWorkbookPermission(viewer, wb) === "NONE") {
      out.set(key, IMPORT_DENIED);
      continue;
    }
    const ref = parseRangeRef(req.range);
    if (!ref) {
      out.set(key, { error: "#REF!", detail: "Rentang tidak valid" });
      continue;
    }
    let ctx = evals.get(wb.id);
    if (!ctx) {
      const tabs = wb.tabs.map((t) => {
        const d = tabToDto(t);
        return { name: d.name, rowCount: d.rowCount, colCount: d.colCount, cells: d.cells };
      });
      ctx = { tabs, ev: new SheetEvaluator(tabs, { imports: () => ({ error: "#REF!", detail: "IMPORTRANGE bertingkat tidak didukung" }) }) };
      evals.set(wb.id, ctx);
    }
    const ti = ref.sheet === undefined ? 0 : ctx.tabs.findIndex((t) => t.name.trim().toLowerCase() === ref.sheet!.trim().toLowerCase());
    const tab = ctx.tabs[ti];
    if (!tab) {
      out.set(key, { error: "#REF!", detail: "Tab tidak ditemukan" });
      continue;
    }
    const rows: SheetValue[][] = [];
    for (let r = ref.r1; r <= ref.r2; r++) {
      const row: SheetValue[] = [];
      for (let c = ref.c1; c <= ref.c2; c++) row.push(r < tab.rowCount && c < tab.colCount ? ctx.ev.value(ti, c, r) : null);
      rows.push(row);
    }
    out.set(key, rows);
  }
  return out;
}

/** Evaluator lengkap (termasuk IMPORTRANGE ber-RBAC) untuk pembacaan sisi server, mis. Studio Data. */
export async function evaluatorWithImports(viewer: { id: string; role: Role | string }, tabs: SheetTabLike[], tabIdx: number): Promise<SheetEvaluator> {
  const probe = new SheetEvaluator(tabs, { imports: () => undefined });
  probe.evaluateTab(tabIdx);
  if (!probe.pendingImports.size) return probe;
  const resolved = await resolveImports(viewer, [...probe.pendingImports.values()]);
  return new SheetEvaluator(tabs, { imports: (wid, range) => resolved.get(importKey(wid, range)) ?? { error: "#REF!", detail: "Rentang tidak valid" } });
}

export const sheetError = (r: { status: number; error: string; conflict?: boolean; version?: number; trashed?: boolean }) =>
  json({ error: r.error, ...(r.conflict ? { conflict: true, version: r.version } : {}), ...(r.trashed ? { trashed: true } : {}) }, r.status);
