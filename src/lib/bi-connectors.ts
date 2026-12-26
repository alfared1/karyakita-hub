import "server-only";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { CATEGORY_LABEL, PAYMENT_LABEL, STATUS_LABEL, TYPE_LABEL } from "@/lib/finance-ledger";
import { LEAD_STAGE_META, TASK_STATUS_META } from "@/lib/constants";
import { isTaskLate } from "@/lib/task-deadline";
import { canAccessFinanceSource } from "@/lib/studio-access";
import { getWorkbookPermission } from "@/lib/sheet-access";
import { evaluatorWithImports, sheetVisibleWhere, tabToDto } from "@/lib/sheet-server";
import { SheetEvaluator, evaluateSheetToTable, isNumericFormat, isSheetError, type SheetTabLike, type SheetValue } from "@/lib/sheet-formula";
import {
  BI_SOURCE_LABEL,
  compileCalculatedField,
  makeFieldKey,
  parseLooseDate,
  type BiCalculatedField,
  type BiField,
  type BiNumberFormat,
  type BiRow,
  type BiSourceType,
} from "@/lib/bi-engine";

export const LIVE_TYPES = ["LIVE_PROSPECTS", "LIVE_TASKS", "LIVE_FINANCE"] as const;
export type LiveType = (typeof LIVE_TYPES)[number];
export const isLiveType = (v: string): v is LiveType => (LIVE_TYPES as readonly string[]).includes(v);

export interface BiSourceMeta {
  key: string;
  name: string;
  type: BiSourceType;
  fields: BiField[];
  calculatedFields: BiCalculatedField[];
  /** Kolom tanggal utama untuk Date Range Control. */
  dateField: string | null;
  rowCount: number;
  locked: boolean;
  /** Judul workbook (khusus sumber Lembar Kerja). */
  group?: string;
}

const WIB = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" });
const ymd = (d: Date | null | undefined) => (d ? WIB.format(d) : null);

export const LIVE_SCHEMA: Record<LiveType, { fields: BiField[]; dateField: string }> = {
  LIVE_PROSPECTS: {
    dateField: "tanggalDibuat",
    fields: [
      { key: "namaUsaha", label: "Nama Usaha", dataType: "string" },
      { key: "kategori", label: "Kategori Usaha", dataType: "string" },
      { key: "status", label: "Status / Tahap", dataType: "string" },
      { key: "sumber", label: "Sumber Prospek", dataType: "string" },
      { key: "kontak", label: "Nama Kontak", dataType: "string" },
      { key: "pic", label: "PIC", dataType: "string" },
      { key: "divisiPic", label: "Divisi PIC", dataType: "string" },
      { key: "tindakLanjut", label: "Jadwal Tindak Lanjut", dataType: "date" },
      { key: "tanggalDibuat", label: "Tanggal Dibuat", dataType: "date" },
    ],
  },
  LIVE_TASKS: {
    dateField: "tanggalTenggat",
    fields: [
      { key: "judul", label: "Judul Tugas", dataType: "string" },
      { key: "status", label: "Status", dataType: "string" },
      { key: "divisi", label: "Divisi", dataType: "string" },
      { key: "pic", label: "PIC", dataType: "string" },
      { key: "cakupan", label: "Cakupan", dataType: "string" },
      { key: "pekan", label: "Pekan", dataType: "string" },
      { key: "terlambat", label: "Terlambat", dataType: "string" },
      { key: "terkendala", label: "Terkendala", dataType: "string" },
      { key: "tanggalTenggat", label: "Tanggal Tenggat", dataType: "date" },
      { key: "tanggalDibuat", label: "Tanggal Dibuat", dataType: "date" },
      { key: "tanggalDikumpulkan", label: "Tanggal Dikumpulkan", dataType: "date" },
    ],
  },
  LIVE_FINANCE: {
    dateField: "tanggal",
    fields: [
      { key: "tanggal", label: "Tanggal", dataType: "date" },
      { key: "kode", label: "Kode Transaksi", dataType: "string" },
      { key: "jenis", label: "Jenis", dataType: "string" },
      { key: "kategori", label: "Kategori / Layanan", dataType: "string" },
      { key: "keterangan", label: "Keterangan", dataType: "string" },
      { key: "pihak", label: "Pihak", dataType: "string" },
      { key: "metodePembayaran", label: "Metode Pembayaran", dataType: "string" },
      { key: "statusBayar", label: "Status", dataType: "string" },
      { key: "nominal", label: "Nominal (Rp)", dataType: "number" },
      { key: "pemasukan", label: "Pemasukan (Rp)", dataType: "number" },
      { key: "pengeluaran", label: "Pengeluaran (Rp)", dataType: "number" },
    ],
  },
};

async function liveRows(type: LiveType): Promise<BiRow[]> {
  if (type === "LIVE_PROSPECTS") {
    const leads = await prisma.clientLead.findMany({
      where: { deletedAt: null },
      orderBy: { createdAt: "desc" },
      take: 5000,
      include: { pic: { select: { name: true, division: true } } },
    });
    return leads.map((l) => ({
      namaUsaha: l.businessName,
      kategori: l.category,
      status: LEAD_STAGE_META[l.stage]?.label ?? l.stage,
      sumber: l.leadSource?.trim() || null,
      kontak: l.contactName?.trim() || null,
      pic: l.pic.name,
      divisiPic: l.pic.division,
      tindakLanjut: ymd(l.nextFollowUp),
      tanggalDibuat: ymd(l.createdAt),
    }));
  }
  if (type === "LIVE_TASKS") {
    const tasks = await prisma.task.findMany({
      where: { deletedAt: null },
      orderBy: { dueDate: "desc" },
      take: 5000,
      include: { assignee: { select: { name: true, division: true } }, sprint: { select: { title: true } } },
    });
    return tasks.map((t) => {
      const team = t.assignScope === "ALL_TEAM" || !t.assignee;
      return {
        judul: t.title,
        status: TASK_STATUS_META[t.status]?.label ?? t.status,
        divisi: team ? "Seluruh Tim" : t.assignee!.division,
        pic: team ? "Seluruh Tim" : t.assignee!.name,
        cakupan: team ? "Seluruh Tim" : "Individu",
        pekan: t.sprint.title,
        terlambat: isTaskLate(t.dueDate, t.status) ? "Ya" : "Tidak",
        terkendala: t.isBlocked ? "Ya" : "Tidak",
        tanggalTenggat: ymd(t.dueDate),
        tanggalDibuat: ymd(t.createdAt),
        tanggalDikumpulkan: ymd(t.submittedAt),
      };
    });
  }
  // Keuangan: hanya transaksi aktif (bukan Sampah/Arsip) dan bukan DIBATALKAN, selaras rumus Pembukuan.
  try {
    const txns = await prisma.financeTransaction.findMany({
      where: { deletedAt: null, archivedAt: null, status: { not: "DIBATALKAN" } },
      orderBy: { date: "desc" },
      take: 5000,
    });
    return txns.map((t) => {
      const income = t.type === "PEMASUKAN";
      return {
        tanggal: ymd(t.date),
        kode: t.transactionCode,
        jenis: TYPE_LABEL[t.type],
        kategori: CATEGORY_LABEL[t.category],
        keterangan: t.description,
        pihak: t.counterparty,
        metodePembayaran: PAYMENT_LABEL[t.paymentMethod] ?? t.paymentMethod,
        statusBayar: STATUS_LABEL[t.status],
        nominal: t.amountIdr,
        pemasukan: income ? t.amountIdr : 0,
        pengeluaran: income ? 0 : t.amountIdr,
      };
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && (err.code === "P2021" || err.code === "P2022")) return [];
    throw err;
  }
}

const FORMATS: BiNumberFormat[] = ["number", "currency", "percent"];

export function readCalculatedFields(raw: unknown): BiCalculatedField[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((c): c is BiCalculatedField => !!c && typeof c === "object" && typeof (c as BiCalculatedField).key === "string" && typeof (c as BiCalculatedField).expression === "string")
    .map((c) => ({
      id: String(c.id ?? c.key),
      key: c.key,
      label: String(c.label ?? c.key).slice(0, 80),
      expression: c.expression.slice(0, 500),
      format: FORMATS.includes(c.format) ? c.format : "number",
    }))
    .slice(0, 30);
}

export function readFields(raw: unknown): BiField[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((f): f is BiField => !!f && typeof f.key === "string" && typeof f.label === "string" && ["string", "number", "date"].includes(f.dataType));
}

/** Validasi Metrik Rumus terhadap kolom sumber; lempar Error berpesan Indonesia bila salah. */
export function validateCalculatedFields(fields: BiField[], calcs: BiCalculatedField[]): BiCalculatedField[] {
  const known = new Set(fields.map((f) => f.key));
  const seen = new Set<string>();
  for (const c of calcs) {
    if (!/^[A-Za-z_][A-Za-z0-9_]{0,39}$/.test(c.key)) throw new Error(`Kunci metrik "${c.key}" tidak valid.`);
    if (known.has(c.key) || seen.has(c.key)) throw new Error(`Nama metrik "${c.label}" bentrok dengan kolom lain.`);
    if (!c.label.trim()) throw new Error("Nama metrik wajib diisi.");
    try {
      compileCalculatedField(c.expression, [...known, ...seen]);
    } catch (e) {
      throw new Error(`Rumus "${c.label}": ${e instanceof Error ? e.message : "tidak valid"}`);
    }
    seen.add(c.key);
  }
  return calcs;
}

type Viewer = { id: string; role: string };

/* ───────────────────────── Lembar Kerja (LIVE_SHEET) ───────────────────────── */

export const SHEET_SOURCE_PREFIX = "SHEET:";
export const isSheetKey = (key: string) => key.startsWith(SHEET_SOURCE_PREFIX) && /^[A-Za-z0-9_-]{6,40}$/.test(key.slice(SHEET_SOURCE_PREFIX.length));
export const SHEET_TRASHED_MESSAGE = "Sumber Lembar Kerja sedang berada di Sampah — pulihkan untuk menyinkronkan data kembali.";

/** Hasil rumus tab (baris 1 = judul, baris 2 sampai baris kosong pertama = data) → skema & baris Studio Data. */
function sheetTableToBi(tabs: SheetTabLike[], idx: number, ev: SheetEvaluator): { fields: BiField[]; rows: BiRow[] } {
  const table = evaluateSheetToTable(tabs, idx, "data", ev);
  const taken: string[] = [];
  const fields: BiField[] = table.headers.map((label, c) => {
    const key = makeFieldKey(label, taken);
    taken.push(key);
    const values = table.rows.map((r) => r[c]).filter((v) => v !== null && v !== "" && !isSheetError(v));
    const fmt = table.formats[c];
    let dataType: BiField["dataType"] = "string";
    if (values.length && (isNumericFormat(fmt) || values.every((v) => typeof v === "number")) && values.every((v) => typeof v === "number")) dataType = "number";
    else if (values.length && values.every((v) => typeof v === "string" && parseLooseDate(v) !== null)) dataType = "date";
    return { key, label: label.slice(0, 80), dataType };
  });
  const cell = (v: SheetValue, type: BiField["dataType"]): BiRow[string] => {
    if (v === null || v === "" || isSheetError(v)) return null;
    if (typeof v === "boolean") return v ? "Ya" : "Tidak";
    if (type === "number") return typeof v === "number" ? v : null;
    if (type === "date") return typeof v === "string" ? parseLooseDate(v) : null;
    return typeof v === "number" ? String(v) : String(v).slice(0, 500);
  };
  const rows = table.rows.map((r) => {
    const out: BiRow = {};
    fields.forEach((f, c) => (out[f.key] = cell(r[c], f.dataType)));
    return out;
  });
  return { fields, rows };
}

const toTabLike = (t: ReturnType<typeof tabToDto>): SheetTabLike => ({ name: t.name, rowCount: t.rowCount, colCount: t.colCount, cells: t.cells });

async function sheetCalcMap(keys: string[]): Promise<Map<string, BiCalculatedField[]>> {
  if (!keys.length) return new Map();
  const rows = await prisma.biDataSource.findMany({ where: { type: "LIVE_SHEET", name: { in: keys } }, select: { name: true, calculatedFieldsJson: true } });
  return new Map(rows.map((r) => [r.name, readCalculatedFields(r.calculatedFieldsJson)]));
}

/** Tab Lembar Kerja aktif yang boleh diakses viewer (mengikuti RBAC getWorkbookPermission). */
async function listSheetSources(viewer: Viewer): Promise<BiSourceMeta[]> {
  const books = await prisma.sheetWorkbook.findMany({
    where: { AND: [{ deletedAt: null, archivedAt: null }, sheetVisibleWhere(viewer)] },
    orderBy: { updatedAt: "desc" },
    take: 60,
    include: { tabs: { orderBy: { order: "asc" } } },
  });
  const out: BiSourceMeta[] = [];
  for (const wb of books) {
    if (getWorkbookPermission(viewer, wb) === "NONE") continue;
    const tabs = wb.tabs.map((t) => toTabLike(tabToDto(t)));
    const ev = new SheetEvaluator(tabs);
    wb.tabs.forEach((t, i) => {
      const { fields, rows } = sheetTableToBi(tabs, i, ev);
      out.push({
        key: `${SHEET_SOURCE_PREFIX}${t.id}`,
        name: `${wb.title} › ${t.name}`,
        type: "LIVE_SHEET",
        fields,
        calculatedFields: [],
        dateField: fields.find((f) => f.dataType === "date")?.key ?? null,
        rowCount: rows.length,
        locked: false,
        group: wb.title,
      });
    });
  }
  const calc = await sheetCalcMap(out.map((s) => s.key));
  for (const s of out) s.calculatedFields = calc.get(s.key) ?? [];
  return out;
}

async function loadSheetSource(key: string, viewer: Viewer): Promise<SourceDataResult> {
  const tabId = key.slice(SHEET_SOURCE_PREFIX.length);
  const tab = await prisma.sheetTab.findUnique({
    where: { id: tabId },
    include: { workbook: { include: { tabs: { orderBy: { order: "asc" } } } } },
  });
  if (!tab) return { ok: false, status: 404, error: "Sumber Lembar Kerja tidak ditemukan — tab mungkin sudah dihapus." };
  const wb = tab.workbook;
  if (getWorkbookPermission(viewer, wb) === "NONE") return { ok: false, status: 403, error: "Lembar Kerja ini terbatas untuk role tertentu.", locked: true };
  if (wb.deletedAt) return { ok: false, status: 410, error: SHEET_TRASHED_MESSAGE, trashed: true };
  const tabs = wb.tabs.map((t) => toTabLike(tabToDto(t)));
  const idx = wb.tabs.findIndex((t) => t.id === tabId);
  // IMPORTRANGE di dalam tab ikut dihitung dengan izin viewer (sumber terlarang → kosong).
  const { fields, rows } = sheetTableToBi(tabs, idx, await evaluatorWithImports(viewer, tabs, idx));
  const calc = await sheetCalcMap([key]);
  return {
    ok: true,
    rows,
    source: {
      key,
      name: `${wb.title} › ${tab.name}`,
      type: "LIVE_SHEET",
      fields,
      calculatedFields: calc.get(key) ?? [],
      dateField: fields.find((f) => f.dataType === "date")?.key ?? null,
      rowCount: rows.length,
      locked: false,
      group: wb.title,
    },
  };
}

/** Daftar seluruh sumber data yang tersedia (Keuangan ditandai terkunci untuk role tanpa izin). */
export async function listSources(viewer: Viewer): Promise<BiSourceMeta[]> {
  const rows = await prisma.biDataSource.findMany({ orderBy: { createdAt: "asc" }, select: { id: true, name: true, type: true, schemaJson: true, calculatedFieldsJson: true, rowsJson: true } });
  const liveCalc = new Map(rows.filter((r) => isLiveType(r.type)).map((r) => [r.type, readCalculatedFields(r.calculatedFieldsJson)]));
  const financeOk = canAccessFinanceSource(viewer);
  const live: BiSourceMeta[] = LIVE_TYPES.map((t) => ({
    key: t,
    name: BI_SOURCE_LABEL[t],
    type: t,
    fields: t === "LIVE_FINANCE" && !financeOk ? [] : LIVE_SCHEMA[t].fields,
    calculatedFields: t === "LIVE_FINANCE" && !financeOk ? [] : liveCalc.get(t) ?? [],
    dateField: LIVE_SCHEMA[t].dateField,
    rowCount: 0,
    locked: t === "LIVE_FINANCE" && !financeOk,
  }));
  const csv: BiSourceMeta[] = rows
    .filter((r) => r.type === "CSV_UPLOAD")
    .map((r) => {
      const fields = readFields(r.schemaJson);
      return {
        key: r.id,
        name: r.name,
        type: "CSV_UPLOAD" as const,
        fields,
        calculatedFields: readCalculatedFields(r.calculatedFieldsJson),
        dateField: fields.find((f) => f.dataType === "date")?.key ?? null,
        rowCount: Array.isArray(r.rowsJson) ? r.rowsJson.length : 0,
        locked: false,
      };
    });
  return [...live, ...csv, ...(await listSheetSources(viewer))];
}

export type SourceDataResult =
  | { ok: true; source: BiSourceMeta; rows: BiRow[] }
  | { ok: false; status: 403 | 404 | 410; error: string; locked?: boolean; trashed?: boolean };

/** Ambil skema + baris satu sumber data (live ditarik langsung dari database, selalu terbaru). */
export async function loadSourceData(key: string, viewer: Viewer): Promise<SourceDataResult> {
  if (isSheetKey(key)) return loadSheetSource(key, viewer);
  if (isLiveType(key)) {
    if (key === "LIVE_FINANCE" && !canAccessFinanceSource(viewer)) {
      return { ok: false, status: 403, error: "Data terbatas untuk Finance & Admin", locked: true };
    }
    const [rows, stored] = await Promise.all([liveRows(key), prisma.biDataSource.findFirst({ where: { type: key }, select: { calculatedFieldsJson: true } })]);
    return {
      ok: true,
      rows,
      source: {
        key,
        name: BI_SOURCE_LABEL[key],
        type: key,
        fields: LIVE_SCHEMA[key].fields,
        calculatedFields: readCalculatedFields(stored?.calculatedFieldsJson),
        dateField: LIVE_SCHEMA[key].dateField,
        rowCount: rows.length,
        locked: false,
      },
    };
  }
  const src = await prisma.biDataSource.findUnique({ where: { id: key } });
  if (!src || src.type !== "CSV_UPLOAD") return { ok: false, status: 404, error: "Sumber data tidak ditemukan." };
  const fields = readFields(src.schemaJson);
  const rows = (Array.isArray(src.rowsJson) ? src.rowsJson : []) as BiRow[];
  return {
    ok: true,
    rows,
    source: {
      key: src.id,
      name: src.name,
      type: "CSV_UPLOAD",
      fields,
      calculatedFields: readCalculatedFields(src.calculatedFieldsJson),
      dateField: fields.find((f) => f.dataType === "date")?.key ?? null,
      rowCount: rows.length,
      locked: false,
    },
  };
}
