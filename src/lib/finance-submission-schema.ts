import { z } from "zod";
import { FinanceType } from "@prisma/client";
import { REPORT_YEAR } from "@/lib/finance-ledger";

/** Skema pengajuan Maker-Checker (dipakai server & form klien). */

const CATEGORIES = ["WEBTECH", "DESIGN", "ASSIST_DATA", "MEDIA_AFFILIATE", "AI_ACADEMY", "OPERASIONAL"] as const;
const PAYMENTS = ["BSI_7350300672", "MAYAR", "KAS_TUNAI"] as const;

const reportDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal harus YYYY-MM-DD.")
  .refine((v) => {
    const [y, m, d] = v.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
  }, "Tanggal tidak valid.")
  .refine((v) => Number(v.slice(0, 4)) === REPORT_YEAR, `Tanggal harus berada di tahun buku ${REPORT_YEAR}.`);

export const submissionCreateSchema = z.object({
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
  proofUrl: z
    .string()
    .trim()
    .max(500)
    .refine((v) => v === "" || /^https?:\/\/\S+$/i.test(v), "Link bukti harus diawali http:// atau https://.")
    .optional()
    .nullable(),
});

export const reviewSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("APPROVE") }),
  z.object({
    action: z.literal("REJECT"),
    reviewNote: z.string({ required_error: "Alasan penolakan wajib diisi." }).trim().min(10, "Alasan penolakan minimal 10 karakter.").max(500, "Alasan penolakan maksimal 500 karakter."),
  }),
]);
