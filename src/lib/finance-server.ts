import { NextResponse } from "next/server";
import { Prisma, Role, type FinanceTransaction, type ManagedLeaseContract } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { applyNoStore } from "@/lib/auth-session";
import { isValidProofUrl, proofRequiredFor, PROOF_REQUIRED_MESSAGE, PROOF_URL_MESSAGE } from "@/lib/finance-proof-shared";
import { forbiddenResponse, getActiveSession, unauthorizedResponse } from "@/lib/rbac";
import {
  CASH_RESERVE_TARGET_IDR,
  PAYMENT_METHODS_ACTIVE,
  REPORT_MONTHS,
  aggregateLeases,
  compareProjection,
  computeSyirkah,
  summarize,
  type LeaseAggregate,
  type LedgerSummary,
  type ProjectionComparison,
  type SyirkahResult,
} from "@/lib/finance-ledger";

/* ── RBAC 2-tingkat ── */

/** Tingkat 1: workspace /spreadsheets + API transaksi & sewa (baca-tulis). */
export const LEDGER_WRITER_ROLES: Role[] = [Role.SUPER_ADMIN, Role.FINANCE_ADMIN];
/**
 * Tingkat 2: /laporan-keuangan + ringkasan agregat (baca saja) untuk seluruh 7 Co-Founder.
 * Hub tidak memiliki peran UNIT_LEAD; padanannya adalah TECH_CRM dan MEMBER.
 */
export const LEDGER_REPORT_ROLES: Role[] = [Role.SUPER_ADMIN, Role.FINANCE_ADMIN, Role.OPS_ADMIN, Role.TECH_CRM, Role.MEMBER];

export const canWriteLedger = (role: Role | string) => LEDGER_WRITER_ROLES.includes(role as Role);

/** Hapus permanen dari Sampah: eksklusif SUPER_ADMIN (CEO & CTO). */
export const LEDGER_PURGE_ROLES: Role[] = [Role.SUPER_ADMIN];
export const canPurgeLedger = (role: Role | string) => LEDGER_PURGE_ROLES.includes(role as Role);

type Guarded = { ok: true; user: { id: string; name: string; fullName: string; role: Role } } | { ok: false; response: NextResponse };

export async function guardLedger(roles: Role[], deniedMessage?: string): Promise<Guarded> {
  const session = await getActiveSession();
  if (!session) return { ok: false, response: unauthorizedResponse() };
  const role = session.user.role as Role;
  if (!roles.includes(role)) {
    return { ok: false, response: forbiddenResponse(deniedMessage ?? "Akses Spreadsheets Keuangan khusus CEO & CFO (Super Admin dan Admin Keuangan).") };
  }
  return { ok: true, user: { id: session.user.id, name: session.user.name ?? "", fullName: session.user.fullName ?? session.user.name ?? "", role } };
}

export const json = (body: unknown, status = 200) => applyNoStore(NextResponse.json(body, { status }));

export function isMissingLedgerTable(err: unknown) {
  return err instanceof Prisma.PrismaClientKnownRequestError && (err.code === "P2021" || err.code === "P2022");
}

/* ── Validasi ── */

const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal harus YYYY-MM-DD.");
const optionalUrl = z
  .string()
  .trim()
  .max(500)
  .refine(isValidProofUrl, PROOF_URL_MESSAGE)
  .optional()
  .nullable();

const transactionBase = z.object({
  date: ymd,
  type: z.enum(["PEMASUKAN", "PENGELUARAN"]),
  category: z.enum(["WEBTECH", "DESIGN", "ASSIST_DATA", "MEDIA_AFFILIATE", "AI_ACADEMY", "OPERASIONAL"]),
  description: z.string().trim().min(3, "Keterangan minimal 3 karakter.").max(300),
  counterparty: z.string().trim().min(2, "Isi nama klien atau vendor.").max(160),
  paymentMethod: z.enum(PAYMENT_METHODS_ACTIVE, { message: "Pilih metode pembayaran yang tersedia." }),
  amountIdr: z.coerce.number().int("Nominal harus bilangan bulat.").positive("Nominal harus lebih dari 0.").max(2_000_000_000),
  status: z.enum(["SELESAI", "DP_50"]).default("SELESAI"),
  proofUrl: optionalUrl,
});

/** Baris baru: Pengeluaran wajib berbukti (nota / bukti transfer). Edit baris historis tidak dipaksa. */
export const transactionCreateSchema = transactionBase.superRefine((v, ctx) => {
  if (proofRequiredFor(v.type) && !v.proofUrl) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["proofUrl"], message: PROOF_REQUIRED_MESSAGE });
});

export const transactionPatchSchema = transactionBase
  .partial()
  .extend({
    // Edit boleh mengirim ulang metode lama milik baris historis; rute menolak bila metode lama dipilih baru.
    paymentMethod: z.enum(PAYMENT_METHODS_ACTIVE, { message: "Pilih metode pembayaran yang tersedia." }).optional(),
    status: z.enum(["SELESAI", "DP_50", "DIBATALKAN"]).optional(),
    cancelReason: z.string().trim().max(300).optional(),
  })
  .refine((v) => v.status !== "DIBATALKAN" || (v.cancelReason?.length ?? 0) >= 5, {
    message: "Alasan pembatalan wajib diisi minimal 5 karakter.",
    path: ["cancelReason"],
  });

export const leaseCreateSchema = z.object({
  clientName: z.string().trim().min(2, "Isi nama klien.").max(160),
  packageType: z.enum(["S1_LANDING_PAGE_TERKELOLA", "S2_CORPORATE_WEB_TERKELOLA", "S3_KATALOG_WEBAPP_TERKELOLA"]),
  billingCycle: z.enum(["BULANAN", "TAHUNAN"]),
  startDate: ymd,
  nextDueDate: ymd.optional(),
  setupFeeIdr: z.coerce.number().int().min(0).max(1_000_000_000).optional(),
  recurringFeeIdr: z.coerce.number().int().min(0).max(1_000_000_000).optional(),
  notes: z.string().trim().max(300).optional().nullable(),
});

export const leasePatchSchema = leaseCreateSchema.partial().extend({
  status: z.enum(["AKTIF", "JATUH_TEMPO", "BERHENTI"]).optional(),
});

export const recordPaymentSchema = z.object({
  date: ymd,
  paymentMethod: z.enum(PAYMENT_METHODS_ACTIVE, { message: "Pilih metode pembayaran yang tersedia." }),
  includeSetup: z.boolean().default(false),
  proofUrl: optionalUrl,
});

export const firstIssue = (err: z.ZodError) => err.issues[0]?.message ?? "Data tidak valid.";

/* ── Sampah & Arsip ── */

/** Baris aktif harian: bukan di Sampah dan bukan di Arsip. */
export const ACTIVE_ONLY = { deletedAt: null, archivedAt: null } as const;
/** Semua baris yang belum dibuang ke Sampah (aktif + arsip). */
export const NOT_DELETED = { deletedAt: null } as const;

export const ledgerActionSchema = z
  .object({
    action: z.enum(["SOFT_DELETE", "ARCHIVE", "UNARCHIVE", "RESTORE"]),
    deleteReason: z.string().trim().max(300, "Alasan maksimal 300 karakter.").optional(),
  })
  .strict()
  .refine((v) => v.action !== "SOFT_DELETE" || (v.deleteReason?.length ?? 0) >= 5, {
    message: "Alasan penghapusan wajib diisi minimal 5 karakter.",
    path: ["deleteReason"],
  });
export type LedgerAction = z.infer<typeof ledgerActionSchema>;

export const purgeSchema = z.object({ confirmCode: z.string().trim().min(1, "Ketik kode item untuk konfirmasi.").max(40) });

type TrashState = { archivedAt: Date | null; deletedAt: Date | null };

/** Validasi transisi status Sampah/Arsip; null = boleh. */
export function actionConflict(row: TrashState, action: LedgerAction["action"]): string | null {
  if (action === "SOFT_DELETE" && row.deletedAt) return "Item ini sudah berada di Sampah.";
  if (action === "ARCHIVE" && row.deletedAt) return "Item di Sampah tidak bisa diarsipkan. Pulihkan dulu.";
  if (action === "ARCHIVE" && row.archivedAt) return "Item ini sudah berada di Arsip.";
  if (action === "UNARCHIVE" && (!row.archivedAt || row.deletedAt)) return "Item ini tidak berada di Arsip.";
  if (action === "RESTORE" && !row.deletedAt) return "Item ini tidak berada di Sampah.";
  return null;
}

/** Data audit untuk aksi Sampah/Arsip; pelaku selalu dari sesi login, bukan dari body. */
export function actionData(a: LedgerAction, user: { id: string; name: string; fullName: string }) {
  const by = user.fullName || user.name;
  const now = new Date();
  switch (a.action) {
    case "SOFT_DELETE":
      return { deletedAt: now, deletedById: user.id, deletedByName: by, deleteReason: a.deleteReason ?? null, updatedById: user.id };
    case "ARCHIVE":
      return { archivedAt: now, archivedById: user.id, archivedByName: by, updatedById: user.id };
    case "UNARCHIVE":
      return { archivedAt: null, archivedById: null, archivedByName: null, updatedById: user.id };
    case "RESTORE":
      return {
        deletedAt: null,
        deletedById: null,
        deletedByName: null,
        deleteReason: null,
        archivedAt: null,
        archivedById: null,
        archivedByName: null,
        updatedById: user.id,
      };
  }
}

export const ACTION_DONE: Record<LedgerAction["action"], string> = {
  SOFT_DELETE: "dipindahkan ke Sampah",
  ARCHIVE: "dipindahkan ke Arsip",
  UNARCHIVE: "dikembalikan dari Arsip",
  RESTORE: "dipulihkan dari Sampah",
};

/* ── Kode otomatis KK-2026-NNN / IJR-2026-NNN ── */

export async function nextCode(tx: Prisma.TransactionClient, kind: "txn" | "lease", year: number) {
  const prefix = `${kind === "txn" ? "KK" : "IJR"}-${year}-`;
  const last =
    kind === "txn"
      ? await tx.financeTransaction.findFirst({ where: { transactionCode: { startsWith: prefix } }, orderBy: { transactionCode: "desc" }, select: { transactionCode: true } })
      : await tx.managedLeaseContract.findFirst({ where: { contractCode: { startsWith: prefix } }, orderBy: { contractCode: "desc" }, select: { contractCode: true } });
  const code = last ? ("transactionCode" in last ? last.transactionCode : last.contractCode) : null;
  const n = code ? Number(code.slice(prefix.length)) || 0 : 0;
  return `${prefix}${String(n + 1).padStart(3, "0")}`;
}

/** Ulangi bila dua pencatatan bersamaan berebut nomor urut yang sama. */
export async function withCodeRetry<T>(run: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await run();
    } catch (err) {
      const clash = err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";
      if (!clash || attempt >= 4) throw err;
    }
  }
}

/* ── Serialisasi untuk klien workspace ── */

const iso = (d: Date | null) => (d ? d.toISOString() : null);

export const serializeTransaction = (t: FinanceTransaction) => ({
  ...t,
  archivedAt: iso(t.archivedAt),
  deletedAt: iso(t.deletedAt),
  verifiedAt: iso(t.verifiedAt),
  date: t.date.toISOString(),
  createdAt: t.createdAt.toISOString(),
  updatedAt: t.updatedAt.toISOString(),
});
export type TransactionDTO = ReturnType<typeof serializeTransaction>;

export const serializeLease = (l: ManagedLeaseContract) => ({
  ...l,
  archivedAt: iso(l.archivedAt),
  deletedAt: iso(l.deletedAt),
  startDate: l.startDate.toISOString(),
  nextDueDate: l.nextDueDate.toISOString(),
  createdAt: l.createdAt.toISOString(),
  updatedAt: l.updatedAt.toISOString(),
});
export type LeaseDTO = ReturnType<typeof serializeLease>;

/* ── Ringkasan eksekutif (hanya agregat; tanpa baris mentah, bukti, atau nama klien) ── */

export interface ExecutiveSummary {
  month: string | null;
  generatedAt: string;
  /** Waktu perubahan terakhir pada baris Pembukuan aktif (stempel verifikasi CFO/CEO). */
  lastLedgerUpdate: string | null;
  summary: LedgerSummary;
  syirkah: SyirkahResult;
  reserveTarget: number;
  leases: LeaseAggregate;
  projection: ProjectionComparison;
}

export async function buildExecutiveSummary(month: string | null): Promise<ExecutiveSummary> {
  const scoped = month && REPORT_MONTHS.includes(month) ? month : null;
  const [rows, leases, last] = await Promise.all([
    prisma.financeTransaction.findMany({
      where: { status: { not: "DIBATALKAN" }, ...ACTIVE_ONLY },
      select: { month: true, type: true, category: true, amountIdr: true, status: true },
    }),
    prisma.managedLeaseContract.findMany({
      where: ACTIVE_ONLY,
      select: { billingCycle: true, recurringFeeIdr: true, status: true, nextDueDate: true },
    }),
    prisma.financeTransaction.aggregate({ where: ACTIVE_ONLY, _max: { updatedAt: true } }),
  ]);
  const summary = summarize(rows, scoped);
  return {
    month: scoped,
    generatedAt: new Date().toISOString(),
    lastLedgerUpdate: last._max.updatedAt ? last._max.updatedAt.toISOString() : null,
    summary,
    syirkah: computeSyirkah(summary.kpi.profit, summary.cash, "auto"),
    reserveTarget: CASH_RESERVE_TARGET_IDR,
    leases: aggregateLeases(leases),
    projection: compareProjection(rows),
  };
}
