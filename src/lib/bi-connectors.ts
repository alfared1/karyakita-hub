import "server-only";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { CATEGORY_LABEL, PAYMENT_LABEL, STATUS_LABEL, TYPE_LABEL } from "@/lib/finance-ledger";
import { LEAD_STAGE_META, TASK_STATUS_META } from "@/lib/constants";
import { isTaskLate } from "@/lib/task-deadline";
import { canAccessFinanceSource } from "@/lib/studio-access";
import {
  BI_SOURCE_LABEL,
  compileCalculatedField,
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

type Viewer = { role: string };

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
  return [...live, ...csv];
}

export type SourceDataResult =
  | { ok: true; source: BiSourceMeta; rows: BiRow[] }
  | { ok: false; status: 403 | 404; error: string; locked?: boolean };

/** Ambil skema + baris satu sumber data (live ditarik langsung dari database, selalu terbaru). */
export async function loadSourceData(key: string, viewer: Viewer): Promise<SourceDataResult> {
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
