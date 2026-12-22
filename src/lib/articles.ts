import { Role, type ArticleCategory, type ArticleStatus } from "@prisma/client";

/**
 * CMS Artikel & Press Release — aturan hak akses & utilitas bersama (aman untuk klien & server).
 *
 * Peta peran (enum Role di Hub tidak punya UNIT_LEAD; ketujuh Co-Founder memimpin unit masing-masing):
 * - Semua Co-Founder aktif  → tulis, edit, ubah status (Draf / Siap Terbit / Tayang).
 * - SUPER_ADMIN, OPS_ADMIN  → + hapus artikel.
 * - SUPER_ADMIN, OPS_ADMIN, CMO (divisi "Media Sosial") → + jadikan Berita Utama (Featured).
 */
export interface ArticleActor {
  role: Role;
  division?: string | null;
}

const FEATURE_DIVISIONS = ["media sosial"];

function inDivision(actor: ArticleActor, list: string[]): boolean {
  return list.includes((actor.division ?? "").trim().toLowerCase());
}

/** Setiap Co-Founder yang sudah login & klaim profil adalah pimpinan unit. */
export function canManageArticles(actor: ArticleActor | null | undefined): boolean {
  return Boolean(actor?.role);
}

export function canDeleteArticles(actor: ArticleActor): boolean {
  return actor.role === Role.SUPER_ADMIN || actor.role === Role.OPS_ADMIN;
}

export function canFeatureArticles(actor: ArticleActor): boolean {
  return actor.role === Role.SUPER_ADMIN || actor.role === Role.OPS_ADMIN || inDivision(actor, FEATURE_DIVISIONS);
}

export const ARTICLE_CATEGORIES: { value: ArticleCategory; label: string }[] = [
  { value: "PRESS_RELEASE", label: "Press Release" },
  { value: "INSIGHT_AI", label: "Insight AI" },
  { value: "PANDUAN_BISNIS", label: "Bisnis & Digital" },
  { value: "KARYAKITA_UPDATE", label: "KaryaKita Update" },
  { value: "LIPUTAN_MEDIA", label: "Liputan Media" },
  { value: "STUDI_KASUS", label: "Studi Kasus" },
];

/**
 * `category` di API publik dibatasi empat nilai awal karena konsumen lama membuang kategori yang tidak dikenal.
 * Kategori baru dikirim sebagai padanannya; website membaca nilai asli dari `categoryKey`.
 */
export type PublicArticleCategory = "PRESS_RELEASE" | "LIPUTAN_MEDIA" | "PANDUAN_BISNIS" | "STUDI_KASUS";

export function publicCategory(c: ArticleCategory): PublicArticleCategory {
  if (c === "INSIGHT_AI") return "PANDUAN_BISNIS";
  if (c === "KARYAKITA_UPDATE") return "PRESS_RELEASE";
  return c;
}

export const COVER_POSITIONS = [
  { value: "top", label: "Atas" },
  { value: "center", label: "Tengah" },
  { value: "bottom", label: "Bawah" },
] as const;
export type CoverPosition = (typeof COVER_POSITIONS)[number]["value"];

export const SOFT_CTAS = [
  {
    value: "STUDIO",
    label: "Studio Konsep Web",
    button: "Coba Simulasi Konsep Web",
    href: "/konsep-web",
    title: "Ingin melihat gambaran website bisnis Anda?",
    body: "Susun konsepnya sendiri di Studio Konsep Web, lalu lanjutkan bersama tim KaryaKita bila sudah cocok.",
  },
  {
    value: "WHATSAPP",
    label: "WhatsApp Bisnis",
    button: "Konsultasi via WhatsApp",
    href: "https://wa.me/6285659506628",
    title: "Ada kebutuhan digital yang ingin dibahas?",
    body: "Ceritakan kebutuhan Anda langsung ke tim KaryaKita lewat WhatsApp Bisnis.",
  },
  {
    value: "ACADEMY",
    label: "KaryaKita AI Academy",
    button: "Lihat KaryaKita AI Academy",
    href: "/ai-academy",
    title: "Ingin belajar memakai AI untuk kerja dan usaha?",
    body: "Lihat materi dan cara bergabung di KaryaKita AI Academy.",
  },
] as const;
export const DEFAULT_CTA_COPY = {
  title: "Ingin merapikan website atau sistem digital bisnis Anda?",
  body: "Lihat gambaran website Anda lebih dulu di Studio Konsep Web, atau ceritakan kebutuhan Anda langsung ke tim KaryaKita.",
};
export type SoftCta = (typeof SOFT_CTAS)[number]["value"];

/** Slug sementara untuk draf yang belum berjudul. */
export const DRAFT_SLUG_PREFIX = "draf-";

export const ARTICLE_STATUSES: { value: ArticleStatus; label: string }[] = [
  { value: "DRAFT", label: "Draf" },
  { value: "READY", label: "Siap Terbit" },
  { value: "SCHEDULED", label: "Terjadwal" },
  { value: "PUBLISHED", label: "Tayang" },
];

export const articleCategoryLabel = (c: ArticleCategory) =>
  ARTICLE_CATEGORIES.find((x) => x.value === c)?.label ?? c;
export const articleStatusLabel = (s: ArticleStatus) => ARTICLE_STATUSES.find((x) => x.value === s)?.label ?? s;

export const PUBLIC_WEB_URL = "https://karyakita-ai.vercel.app";
export const publicArticleUrl = (slug: string) => `${PUBLIC_WEB_URL}/artikel/${slug}`;

export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** "Rilis: KaryaKita & Mitra UMKM!" → "rilis-karyakita-mitra-umkm" (maks. 90 karakter). */
export function slugifyTitle(title: string): string {
  return title
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " dan ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 90)
    .replace(/-+$/g, "");
}

/** Hitung kata dari Markdown (tanpa sintaks tautan/gambar/penanda). */
export function countWords(markdown: string): number {
  const plain = markdown
    .replace(/<!--[\s\S]*?-->|<\/?(?:u|mark)\b[^>]*>/g, "")
    .replace(/\\(?=[\p{P}\p{S}])/gu, "")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[#>*_`~|-]/g, " ");
  return plain.split(/\s+/).filter(Boolean).length;
}

export function estimateReadTime(markdown: string): number {
  return Math.max(1, Math.ceil(countWords(markdown) / 200));
}

/**
 * Penjaga kualitas brand: kata/nomor yang tidak boleh tampil di website publik.
 * Hanya peringatan lembut — tidak memblokir penyimpanan.
 */
const BRAND_RULES: { pattern: RegExp; message: string }[] = [
  { pattern: /\blini\b/i, message: "Mengandung kata \u201cLini\u201d \u2014 ganti dengan nama layanan (mis. KaryaKita WebTech)." },
  { pattern: /\bsemeja\b/i, message: "Menyebut \u201cSemeja\u201d \u2014 prospek internal tidak boleh tampil di publik." },
  {
    pattern: /(?:\+?62|0)?\s*8?52[\s.-]?1564[\s.-]?5719/,
    message: "Memuat nomor WhatsApp lama (852-1564-5719) \u2014 pakai WhatsApp Bisnis resmi +62 856-5950-6628.",
  },
];

export function checkBrandCopy(...texts: Array<string | null | undefined>): string[] {
  const joined = texts.filter(Boolean).join("\n");
  return BRAND_RULES.filter((r) => r.pattern.test(joined)).map((r) => r.message);
}

// Zona waktu dikunci agar hasil render server (UTC) sama dengan browser dan website publik.
const dateFormatter = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Asia/Jakarta",
});
export const formatArticleDate = (iso: string | Date) => dateFormatter.format(new Date(iso));
