import { z } from "zod";
import { SLUG_PATTERN } from "@/lib/articles";

/** https wajib; http://localhost hanya diterima saat pengembangan (aset media lokal). */
const isAllowedUrl = (v: string) =>
  /^https:\/\/[^\s]+\.[^\s]+/.test(v) ||
  (process.env.NODE_ENV !== "production" && /^http:\/\/localhost(:\d+)?\//.test(v));

const optionalHttpsUrl = z
  .string()
  .trim()
  .max(500, "Tautan terlalu panjang.")
  .refine((v) => v === "" || isAllowedUrl(v), "Tautan harus diawali https://")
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

const CATEGORY_VALUES = [
  "PRESS_RELEASE",
  "LIPUTAN_MEDIA",
  "PANDUAN_BISNIS",
  "STUDI_KASUS",
  "INSIGHT_AI",
  "KARYAKITA_UPDATE",
] as const;

const metaFields = {
  category: z.enum(CATEGORY_VALUES, { errorMap: () => ({ message: "Pilih kategori artikel." }) }),
  coverImageUrl: optionalHttpsUrl,
  coverAlt: optionalText(200),
  coverPosition: z.enum(["top", "center", "bottom"]).optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(10, "Maksimal 10 tag.").optional(),
  softCta: z.enum(["STUDIO", "WHATSAPP", "ACADEMY"]).nullable().optional(),
  scheduledAt: z
    .string()
    .datetime({ offset: true, message: "Jadwal tayang tidak valid." })
    .transform((v) => new Date(v))
    .nullable()
    .optional(),
  externalMediaName: optionalText(80),
  isFeatured: z.boolean(),
};

export const articleSchema = z.object({
  ...metaFields,
  title: z.string().trim().min(5, "Judul minimal 5 karakter.").max(160, "Judul maksimal 160 karakter."),
  slug: z
    .string()
    .trim()
    .min(3, "Slug minimal 3 karakter.")
    .max(100, "Slug maksimal 100 karakter.")
    .regex(SLUG_PATTERN, "Slug hanya huruf kecil, angka, dan tanda hubung (mis. rilis-karyakita-2026)."),
  excerpt: z.string().trim().min(20, "Ringkasan minimal 20 karakter.").max(320, "Ringkasan maksimal 320 karakter."),
  contentMarkdown: z.string().trim().min(50, "Isi artikel minimal 50 karakter.").max(60000, "Isi artikel terlalu panjang."),
  authorName: z.string().trim().min(2, "Nama penulis wajib diisi.").max(80),
  authorRole: z.string().trim().min(2, "Jabatan penulis wajib diisi.").max(80),
  externalMediaUrl: optionalHttpsUrl,
  status: z.enum(["DRAFT", "READY", "SCHEDULED", "PUBLISHED"]),
});

/**
 * Simpan otomatis draf: tulisan setengah jadi harus tetap tersimpan, jadi hanya batas maksimum yang berlaku.
 * Aturan lengkap (articleSchema) diperiksa saat artikel dijadwalkan atau ditayangkan.
 */
export const articleDraftSchema = z
  .object({
    ...metaFields,
    title: z.string().trim().max(160, "Judul maksimal 160 karakter."),
    slug: z.string().trim().max(100, "Slug maksimal 100 karakter."),
    excerpt: z.string().trim().max(320, "Ringkasan maksimal 320 karakter."),
    contentMarkdown: z.string().trim().max(60000, "Isi artikel terlalu panjang."),
    authorName: z.string().trim().max(80),
    authorRole: z.string().trim().max(80),
    externalMediaUrl: optionalText(500),
    status: z.enum(["DRAFT", "READY"]),
  })
  .partial();

export const articleCommentSchema = z.object({
  body: z.string().trim().min(1, "Tulis catatannya dulu.").max(2000, "Catatan maksimal 2000 karakter."),
});

/** PATCH parsial: semua field opsional (dipakai juga untuk aksi cepat Tayang/Tarik & Featured). */
export const articlePatchSchema = articleSchema.partial();

export type ArticleInput = z.infer<typeof articleSchema>;

export const publicArticleQuerySchema = z.object({
  category: z.enum(CATEGORY_VALUES).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  search: z.string().trim().max(80).optional(),
});
