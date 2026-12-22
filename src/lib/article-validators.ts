import { z } from "zod";
import { SLUG_PATTERN } from "@/lib/articles";

const optionalHttpsUrl = z
  .string()
  .trim()
  .max(500, "Tautan terlalu panjang.")
  .refine((v) => v === "" || /^https:\/\/[^\s]+\.[^\s]+/.test(v), "Tautan harus diawali https://")
  .optional()
  .nullable()
  .transform((v) => (v ? v : null));

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (v ? v : null));

export const articleSchema = z.object({
  title: z.string().trim().min(5, "Judul minimal 5 karakter.").max(160, "Judul maksimal 160 karakter."),
  slug: z
    .string()
    .trim()
    .min(3, "Slug minimal 3 karakter.")
    .max(100, "Slug maksimal 100 karakter.")
    .regex(SLUG_PATTERN, "Slug hanya huruf kecil, angka, dan tanda hubung (mis. rilis-karyakita-2026)."),
  category: z.enum(["PRESS_RELEASE", "LIPUTAN_MEDIA", "PANDUAN_BISNIS", "STUDI_KASUS"], {
    errorMap: () => ({ message: "Pilih kategori artikel." }),
  }),
  excerpt: z.string().trim().min(20, "Ringkasan minimal 20 karakter.").max(320, "Ringkasan maksimal 320 karakter."),
  contentMarkdown: z.string().trim().min(50, "Isi artikel minimal 50 karakter.").max(60000, "Isi artikel terlalu panjang."),
  coverImageUrl: optionalHttpsUrl,
  authorName: z.string().trim().min(2, "Nama penulis wajib diisi.").max(80),
  authorRole: z.string().trim().min(2, "Jabatan penulis wajib diisi.").max(80),
  externalMediaName: optionalText(80),
  externalMediaUrl: optionalHttpsUrl,
  isFeatured: z.boolean(),
  status: z.enum(["DRAFT", "READY", "PUBLISHED"]),
});

/** PATCH parsial: semua field opsional (dipakai juga untuk aksi cepat Tayang/Tarik & Featured). */
export const articlePatchSchema = articleSchema.partial();

export type ArticleInput = z.infer<typeof articleSchema>;

export const publicArticleQuerySchema = z.object({
  category: z.enum(["PRESS_RELEASE", "LIPUTAN_MEDIA", "PANDUAN_BISNIS", "STUDI_KASUS"]).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  search: z.string().trim().max(80).optional(),
});
