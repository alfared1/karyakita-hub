import type { z } from "zod";
import { FinanceStatus, FinanceType, Prisma, Role, type FinanceCategory, type FinancePaymentMethod } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { dateFromInput, toYmd } from "@/lib/finance-ledger";
import { reviewSchema, submissionCreateSchema } from "@/lib/finance-submission-schema";

export { reviewSchema, submissionCreateSchema };
import { nextCode, serializeTransaction, withCodeRetry } from "@/lib/finance-server";

/**
 * Maker-Checker → Pembukuan (Single Source of Truth).
 * Semua anggota boleh mengajukan; hanya CEO (SUPER_ADMIN) & CFO (FINANCE_ADMIN) yang memverifikasi.
 * Pengajuan tidak pernah dihitung ke laporan: angka hanya berubah setelah disetujui dan diposting
 * ke FinanceTransaction dalam satu transaksi database.
 */

export const REVIEWER_ROLES: Role[] = [Role.SUPER_ADMIN, Role.FINANCE_ADMIN];
export const canReviewSubmissions = (role: Role | string) => REVIEWER_ROLES.includes(role as Role);

export const REVIEW_FORBIDDEN = "Hanya CFO atau CEO yang dapat memverifikasi pengajuan kas.";
export const SELF_REVIEW_FORBIDDEN = "Prinsip Maker-Checker: pengaju tidak dapat memverifikasi pengajuannya sendiri.";
export const ALREADY_REVIEWED = "Pengajuan ini sudah diverifikasi sebelumnya.";

export const SUBMISSION_TAG = "Maker-Checker";

const PERSON = { select: { id: true, name: true, fullName: true } } as const;
export const SUBMISSION_INCLUDE = { createdBy: PERSON, approvedBy: PERSON } as const;

type SubmissionRow = Prisma.FinanceRecordGetPayload<{ include: typeof SUBMISSION_INCLUDE }>;

/** Zakat/Infaq selalu dicatat sebagai pengeluaran Operasional di Pembukuan. */
export const ledgerCategoryFor = (type: FinanceType, category: FinanceCategory | null): FinanceCategory =>
  type === FinanceType.ZAKAT_INFAQ ? "OPERASIONAL" : category ?? (type === FinanceType.INCOME ? "WEBTECH" : "OPERASIONAL");

export function serializeSubmission(r: SubmissionRow, postedCode: string | null = null) {
  return {
    id: r.id,
    type: r.type,
    amount: r.amount,
    date: toYmd(r.date ?? r.createdAt),
    category: ledgerCategoryFor(r.type, r.category),
    paymentMethod: (r.paymentMethod ?? "KAS_TUNAI") as FinancePaymentMethod,
    description: r.description,
    proofUrl: r.proofUrl || null,
    status: r.status,
    reviewNote: r.reviewNote,
    reviewedAt: r.reviewedAt ? r.reviewedAt.toISOString() : null,
    postedLedgerId: r.postedLedgerId,
    postedCode,
    createdAt: r.createdAt.toISOString(),
    submittedBy: { id: r.createdBy.id, name: r.createdBy.fullName || r.createdBy.name },
    reviewedBy: r.approvedBy ? { id: r.approvedBy.id, name: r.approvedBy.fullName || r.approvedBy.name } : null,
  };
}
export type SubmissionDTO = ReturnType<typeof serializeSubmission>;

async function withPostedCodes(rows: SubmissionRow[]) {
  const ids = rows.map((r) => r.postedLedgerId).filter((x): x is string => !!x);
  const codes = ids.length
    ? new Map((await prisma.financeTransaction.findMany({ where: { id: { in: ids } }, select: { id: true, transactionCode: true } })).map((t) => [t.id, t.transactionCode]))
    : new Map<string, string>();
  return rows.map((r) => serializeSubmission(r, r.postedLedgerId ? codes.get(r.postedLedgerId) ?? null : null));
}

const statusRank = (s: FinanceStatus) => (s === FinanceStatus.PENDING ? 0 : 1);

/**
 * Daftar pengajuan sesuai RBAC: CEO/CFO melihat semua (PENDING di atas), peran lain HANYA miliknya sendiri.
 */
export async function listSubmissions(user: { id: string; role: Role | string }, status?: FinanceStatus | null, opts: { mine?: boolean } = {}) {
  // "Pengajuan Saya" selalu hanya milik sendiri, termasuk untuk CEO/CFO.
  const reviewer = canReviewSubmissions(user.role) && !opts.mine;
  const where: Prisma.FinanceRecordWhereInput = {
    ...(reviewer ? {} : { createdById: user.id }),
    ...(status ? { status } : {}),
  };
  const [rows, pendingCount] = await Promise.all([
    prisma.financeRecord.findMany({ where, include: SUBMISSION_INCLUDE, orderBy: { createdAt: "desc" }, take: 500 }),
    prisma.financeRecord.count({ where: { status: FinanceStatus.PENDING, ...(reviewer ? {} : { createdById: user.id }) } }),
  ]);
  const sorted = [...rows].sort((a, b) => statusRank(a.status) - statusRank(b.status));
  return { submissions: await withPostedCodes(sorted), pendingCount };
}

export async function pendingSubmissionCount() {
  return prisma.financeRecord.count({ where: { status: FinanceStatus.PENDING } });
}

export async function createSubmission(user: { id: string }, data: z.infer<typeof submissionCreateSchema>) {
  const row = await prisma.financeRecord.create({
    data: {
      type: data.type,
      amount: data.amount,
      date: dateFromInput(data.date),
      category: ledgerCategoryFor(data.type, data.category),
      paymentMethod: data.paymentMethod,
      description: data.description,
      proofUrl: data.proofUrl || null,
      createdById: user.id,
      status: FinanceStatus.PENDING,
    },
    include: SUBMISSION_INCLUDE,
  });
  return serializeSubmission(row);
}

export class ReviewError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

type Reviewer = { id: string; name: string; fullName: string; role: Role | string };

/**
 * APPROVE: klaim status PENDING secara kondisional → buat 1 baris Pembukuan → simpan postedLedgerId,
 * semuanya dalam satu $transaction. Klik ganda/permintaan bersamaan: klaim kedua menemukan 0 baris → 409.
 * REJECT: wajib alasan, tidak menyentuh Pembukuan.
 */
export async function reviewSubmission(id: string, reviewer: Reviewer, input: z.infer<typeof reviewSchema>) {
  if (!canReviewSubmissions(reviewer.role)) throw new ReviewError(403, REVIEW_FORBIDDEN);
  const existing = await prisma.financeRecord.findUnique({ where: { id }, select: { id: true, status: true, createdById: true, postedLedgerId: true } });
  if (!existing) throw new ReviewError(404, "Pengajuan tidak ditemukan.");
  if (existing.status !== FinanceStatus.PENDING || existing.postedLedgerId) throw new ReviewError(409, ALREADY_REVIEWED);
  if (existing.createdById === reviewer.id) throw new ReviewError(403, SELF_REVIEW_FORBIDDEN);

  const now = new Date();
  if (input.action === "REJECT") {
    const claimed = await prisma.financeRecord.updateMany({
      where: { id, status: FinanceStatus.PENDING, postedLedgerId: null },
      data: { status: FinanceStatus.REJECTED, approvedById: reviewer.id, reviewedAt: now, reviewNote: input.reviewNote },
    });
    if (claimed.count === 0) throw new ReviewError(409, ALREADY_REVIEWED);
    const row = await prisma.financeRecord.findUniqueOrThrow({ where: { id }, include: SUBMISSION_INCLUDE });
    return { submission: serializeSubmission(row), transaction: null };
  }

  const { row, txn } = await withCodeRetry(() =>
    prisma.$transaction(async (tx) => {
      const claimed = await tx.financeRecord.updateMany({
        where: { id, status: FinanceStatus.PENDING, postedLedgerId: null },
        data: { status: FinanceStatus.APPROVED, approvedById: reviewer.id, reviewedAt: now, reviewNote: null },
      });
      if (claimed.count === 0) throw new ReviewError(409, ALREADY_REVIEWED);
      const rec = await tx.financeRecord.findUniqueOrThrow({ where: { id }, include: SUBMISSION_INCLUDE });
      const ymd = toYmd(rec.date ?? rec.createdAt);
      const zakat = rec.type === FinanceType.ZAKAT_INFAQ;
      const created = await tx.financeTransaction.create({
        data: {
          transactionCode: await nextCode(tx, "txn", Number(ymd.slice(0, 4))),
          date: dateFromInput(ymd),
          month: ymd.slice(0, 7),
          type: rec.type === FinanceType.INCOME ? "PEMASUKAN" : "PENGELUARAN",
          category: ledgerCategoryFor(rec.type, rec.category),
          description: (zakat ? `Zakat/Infaq · ${rec.description}` : rec.description).slice(0, 300),
          counterparty: `${SUBMISSION_TAG} · ${rec.createdBy.fullName || rec.createdBy.name}`.slice(0, 160),
          paymentMethod: rec.paymentMethod ?? "KAS_TUNAI",
          amountIdr: rec.amount,
          status: "SELESAI",
          proofUrl: rec.proofUrl || null,
          recordedById: reviewer.id,
          recordedByName: reviewer.fullName || reviewer.name,
        },
      });
      const updated = await tx.financeRecord.update({ where: { id }, data: { postedLedgerId: created.id }, include: SUBMISSION_INCLUDE });
      return { row: updated, txn: created };
    })
  );
  return { submission: serializeSubmission(row, txn.transactionCode), transaction: serializeTransaction(txn) };
}
