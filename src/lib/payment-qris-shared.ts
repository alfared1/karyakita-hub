import { z } from "zod";

/** Data pembayaran resmi KaryaKita — juga dipakai sebagai cadangan bila QRIS belum diunggah atau gagal dimuat. */
export const OFFICIAL_BANK = {
  bankName: "Bank Syariah Indonesia (BSI)",
  method: "Transfer BSI",
  accountNumber: "7350300672",
  accountHolder: "Syauqi Muhammad Al Fatih",
} as const;
export const OFFICIAL_WHATSAPP = {
  display: "+62 856-5950-6628",
  e164: "+6285659506628",
  link: "https://wa.me/6285659506628",
} as const;

export const QRIS_MAX_BYTES = 2 * 1024 * 1024;
export const QRIS_MIME_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;
export const QRIS_ACCEPT = ".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp";

const note = z.string().trim().min(5, "Catatan perubahan minimal 5 karakter.").max(300, "Catatan maksimal 300 karakter.");

export const qrisMetaSchema = z.object({
  merchantName: z.string().trim().min(3, "Nama merchant minimal 3 karakter.").max(100, "Nama merchant maksimal 100 karakter."),
  nmid: z
    .string()
    .trim()
    .toUpperCase()
    .max(20)
    .refine((v) => v === "" || /^ID\d{10,15}$/.test(v), "NMID diawali ID lalu 10–15 angka, mis. ID1023456789012.")
    .optional()
    .transform((v) => v || null),
  note,
  confirmed: z.literal(true, { errorMap: () => ({ message: "Centang konfirmasi bahwa QRIS sudah dipindai dan nama merchant sesuai." }) }),
});

export const qrisDeactivateSchema = z.object({ note });

export interface QrisDTO {
  id: string;
  merchantName: string;
  nmid: string | null;
  mimeType: string;
  size: number;
  width: number | null;
  height: number | null;
  /** Path gambar publik (berubah setiap kali QRIS diganti). */
  imageUrl: string;
  updatedAt: string;
  uploadedBy: { name: string };
}

export interface QrisAuditDTO {
  id: string;
  action: "ACTIVATE" | "DEACTIVATE";
  merchantName: string;
  nmid: string | null;
  note: string;
  createdAt: string;
  actor: { name: string };
  /** Gambar versi ini (khusus CEO/CFO). */
  imageUrl: string;
}

export const qrisFileName = (mime: string) => `QRIS-KaryaKita.${mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : "jpg"}`;
