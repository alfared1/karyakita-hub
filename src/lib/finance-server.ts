import { NextResponse } from "next/server";
import { Prisma, Role, type FinanceTransaction, type ManagedLeaseContract } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { applyNoStore } from "@/lib/auth-session";
import { forbiddenResponse, getActiveSession, unauthorizedResponse } from "@/lib/rbac";
import {
  CASH_RESERVE_TARGET_IDR,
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

type Guarded = { ok: true; user: { id: string; name: string; fullName: string; role: Role } } | { ok: false; response: NextResponse };

export async function guardLedger(roles: Role[]): Promise<Guarded> {
  const session = await getActiveSession();
  if (!session) return { ok: false, response: unauthorizedResponse() };
  const role = session.user.role as Role;
  if (!roles.includes(role)) {
    return { ok: false, response: forbiddenResponse("Akses Spreadsheets Keuangan khusus CEO & CFO (Super Admin dan Admin Keuangan).") };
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
  .refine((v) => v === "" || /^https?:\/\/\S+$/i.test(v), "Link bukti harus diawali http:// atau https://.")
  .optional()
  .nullable();

export const transactionCreateSchema = z.object({
  date: ymd,
  type: z.enum(["PEMASUKAN", "PENGELUARAN"]),
  category: z.enum(["WEBTECH", "DESIGN", "ASSIST_DATA", "MEDIA_AFFILIATE", "AI_ACADEMY", "OPERASIONAL"]),
  description: z.string().trim().min(3, "Keterangan minimal 3 karakter.").max(300),
  counterparty: z.string().trim().min(2, "Isi nama klien atau vendor.").max(160),
  paymentMethod: z.enum(["BSI_7350300672", "MAYAR", "KAS_TUNAI"]),
  amountIdr: z.coerce.number().int("Nominal harus bilangan bulat.").positive("Nominal harus lebih dari 0.").max(2_000_000_000),
  status: z.enum(["SELESAI", "DP_50"]).default("SELESAI"),
  proofUrl: optionalUrl,
});

export const transactionPatchSchema = transactionCreateSchema
  .partial()
  .extend({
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
  paymentMethod: z.enum(["BSI_7350300672", "MAYAR", "KAS_TUNAI"]),
  includeSetup: z.boolean().default(false),
  proofUrl: optionalUrl,
});

export const firstIssue = (err: z.ZodError) => err.issues[0]?.message ?? "Data tidak valid.";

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

export const serializeTransaction = (t: FinanceTransaction) => ({
  ...t,
  date: t.date.toISOString(),
  createdAt: t.createdAt.toISOString(),
  updatedAt: t.updatedAt.toISOString(),
});
export type TransactionDTO = ReturnType<typeof serializeTransaction>;

export const serializeLease = (l: ManagedLeaseContract) => ({
  ...l,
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
  summary: LedgerSummary;
  syirkah: SyirkahResult;
  reserveTarget: number;
  leases: LeaseAggregate;
  projection: ProjectionComparison;
}

export async function buildExecutiveSummary(month: string | null): Promise<ExecutiveSummary> {
  const scoped = month && REPORT_MONTHS.includes(month) ? month : null;
  const [rows, leases] = await Promise.all([
    prisma.financeTransaction.findMany({
      where: { status: { not: "DIBATALKAN" } },
      select: { month: true, type: true, category: true, amountIdr: true, status: true },
    }),
    prisma.managedLeaseContract.findMany({
      select: { billingCycle: true, recurringFeeIdr: true, status: true, nextDueDate: true },
    }),
  ]);
  const summary = summarize(rows, scoped);
  return {
    month: scoped,
    generatedAt: new Date().toISOString(),
    summary,
    syirkah: computeSyirkah(summary.kpi.profit, summary.cash, "auto"),
    reserveTarget: CASH_RESERVE_TARGET_IDR,
    leases: aggregateLeases(leases),
    projection: compareProjection(rows),
  };
}
