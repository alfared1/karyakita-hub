import { z } from "zod";
import { FinanceType } from "@prisma/client";
import { PAYMENT_METHODS_ACTIVE, REPORT_YEAR } from "@/lib/finance-ledger";
import { isValidProofUrl, proofRequiredFor, PROOF_REQUIRED_MESSAGE, PROOF_URL_MESSAGE } from "@/lib/finance-proof-shared";

/** Skema pengajuan Maker-Checker (dipakai server & form klien). */

const CATEGORIES = ["WEBTECH", "DESIGN", "ASSIST_DATA", "MEDIA_AFFILIATE", "AI_ACADEMY", "OPERASIONAL"] as const;
const PAYMENTS = PAYMENT_METHODS_ACTIVE;

const reportDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal harus YYYY-MM-DD.")
  .refine((v) => {
    const [y, m, d] = v.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
  }, "Tanggal tidak valid.")
  .refine((v) => Number(v.slice(0, 4)) === REPORT_YEAR, `Tanggal harus berada di tahun buku ${REPORT_YEAR}.`);

export const proofUrlSchema = z
  .string()
  .trim()
  .max(500)
  .refine(isValidProofUrl, PROOF_URL_MESSAGE)
  .optional()
  .nullable();

const submissionBase = z.object({
  type: z.nativeEnum(FinanceType, { errorMap: () => ({ message: "Pilih jenis transaksi." }) }),
  amount: z.coerce
    .number({ invalid_type_error: "Nominal harus berupa angka." })
    .int("Nominal harus bilangan bulat Rupiah.")
    .positive("Nominal harus lebih dari Rp0.")
    .max(500_000_000, "Nominal melebihi batas transaksi tunggal."),
  date: reportDate,
  category: z.enum(CATEGORIES, { errorMap: () => ({ message: "Pilih kategori transaksi." }) }),
  paymentMethod: z.enum(PAYMENTS).default("KAS_TUNAI"),
  description: z.string().trim().min(3, "Keterangan minimal 3 karakter.").max(300, "Keterangan maksimal 300 karakter."),
  proofUrl: proofUrlSchema,
  /** Khusus CEO & Founder: catat & langsung verifikasi mutasi BSI/QRIS yang sudah terkonfirmasi. */
  verifyNow: z.boolean().optional().default(false),
});

export const submissionCreateSchema = submissionBase.superRefine((v, ctx) => {
  if (proofRequiredFor(v.type) && !v.proofUrl) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["proofUrl"], message: PROOF_REQUIRED_MESSAGE });
});

/** Pembuat pengajuan PENDING melengkapi / mengganti bukti. */
export const submissionProofSchema = z.object({
  proofUrl: z.string().trim().max(500).refine((v) => v !== "" && isValidProofUrl(v), PROOF_URL_MESSAGE),
});

export const reviewSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("APPROVE") }),
  z.object({
    action: z.literal("REJECT"),
    reviewNote: z.string({ required_error: "Alasan penolakan wajib diisi." }).trim().min(10, "Alasan penolakan minimal 10 karakter.").max(500, "Alasan penolakan maksimal 500 karakter."),
  }),
]);
