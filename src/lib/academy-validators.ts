import { z } from "zod";
import { ACADEMY_PROMPT_CATEGORIES } from "@/lib/academy";

const httpsUrl = z
  .string()
  .trim()
  .max(500, "Tautan terlalu panjang.")
  .refine((v) => /^https:\/\/[^\s]+\.[^\s]+/.test(v), "Tautan harus diawali https://");

const optionalHttpsUrl = z
  .string()
  .trim()
  .max(500, "Tautan terlalu panjang.")
  .refine((v) => v === "" || /^https:\/\/[^\s]+\.[^\s]+/.test(v), "Tautan harus diawali https://")
  .optional()
  .nullable()
  .transform((v) => (v ? v : null));

export const academyParticipantSchema = z.object({
  fullName: z.string().trim().min(2, "Nama lengkap minimal 2 karakter.").max(80),
  email: z.string().trim().email("Email peserta tidak valid.").max(160),
  whatsapp: z.string().trim().regex(/^[+0-9\s-]{8,20}$/, "Nomor WhatsApp tidak valid."),
  programName: z.string().trim().min(3, "Nama program minimal 3 karakter.").max(80),
  amountPaid: z.coerce.number().int().min(0, "Nominal tidak boleh negatif.").max(100_000_000),
});

export const academyParticipantActionSchema = z.object({
  action: z.enum(["verify", "revoke", "reactivate", "regenerate"]),
});

export const academyPromptSchema = z.object({
  title: z.string().trim().min(3, "Judul minimal 3 karakter.").max(120),
  category: z.enum(ACADEMY_PROMPT_CATEGORIES, { errorMap: () => ({ message: "Pilih kategori prompt." }) }),
  summary: z.string().trim().min(10, "Deskripsi singkat minimal 10 karakter.").max(300),
  promptText: z.string().trim().min(20, "Isi prompt minimal 20 karakter.").max(12000),
  accessLevel: z.enum(["FREE", "LOCKED"]),
  isPublished: z.boolean(),
  sortOrder: z.coerce.number().int().min(0).max(9999),
});

export const academyVideoSchema = z.object({
  title: z.string().trim().min(3, "Judul modul minimal 3 karakter.").max(140),
  description: z.string().trim().min(10, "Deskripsi singkat minimal 10 karakter.").max(400),
  durationLabel: z.string().trim().min(2, "Isi durasi, misal 35 Menit.").max(40),
  videoUrl: z.union([z.literal(""), httpsUrl]),
  pdfModuleUrl: optionalHttpsUrl,
  accessLevel: z.enum(["FREE", "LOCKED"]),
  isPublished: z.boolean(),
  sortOrder: z.coerce.number().int().min(0).max(9999),
});

/** PATCH parsial: semua field opsional (dipakai juga untuk switch Tayang/Draft). */
export const academyPromptPatchSchema = academyPromptSchema.partial();
export const academyVideoPatchSchema = academyVideoSchema.partial();

export const publicRegisterSchema = z.object({
  fullName: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(160),
  whatsapp: z.string().trim().regex(/^[+0-9\s-]{8,20}$/),
  programName: z.string().trim().min(3).max(80).optional(),
});

export const publicVerifySchema = z.object({
  email: z.string().trim().email().max(160),
  accessCode: z.string().trim().min(4).max(24),
});
