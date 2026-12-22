import { after, NextResponse, type NextRequest } from "next/server";
import { Prisma, type Article, type ArticleCategory } from "@prisma/client";
import { randomBytes } from "node:crypto";
import { ARTICLE_CATEGORIES, DRAFT_SLUG_PREFIX, SLUG_PATTERN, articleCategoryLabel, publicCategory } from "@/lib/articles";
import { articleSchema } from "@/lib/article-validators";
import { prisma } from "@/lib/prisma";

/** Kolom artikel yang aman dibagikan ke website publik (tanpa isi lengkap untuk daftar). */
export const publicArticleListSelect = {
  id: true,
  title: true,
  slug: true,
  category: true,
  excerpt: true,
  coverImageUrl: true,
  coverAlt: true,
  coverPosition: true,
  tags: true,
  softCta: true,
  authorName: true,
  authorRole: true,
  externalMediaName: true,
  externalMediaUrl: true,
  readTimeMinutes: true,
  isFeatured: true,
  publishedAt: true,
  updatedAt: true,
} satisfies Prisma.ArticleSelect;

export const publicArticleDetailSelect = {
  ...publicArticleListSelect,
  contentMarkdown: true,
} satisfies Prisma.ArticleSelect;

/** Bentuk respons publik: kategori baru dikirim sebagai padanan yang dikenal website. */
export function toPublicArticle<T extends { category: ArticleCategory }>(a: T) {
  return {
    ...a,
    category: publicCategory(a.category),
    categoryKey: a.category,
    categoryLabel: articleCategoryLabel(a.category),
  };
}

/** Filter ?category= publik ikut mencakup kategori baru yang dipetakan ke sana. */
export function categoriesForPublicFilter(category: ArticleCategory): ArticleCategory[] {
  return ARTICLE_CATEGORIES.map((c) => c.value).filter((c) => c === category || publicCategory(c) === category);
}

/** Syarat lengkap sebelum artikel dijadwalkan/ditayangkan; kembalikan pesan kesalahan pertama. */
export function publishBlocker(a: Omit<Article, "id" | "createdAt" | "updatedAt" | "publishedAt" | "readTimeMinutes">): string | null {
  if (a.status !== "PUBLISHED" && a.status !== "SCHEDULED") return null;
  const parsed = articleSchema.safeParse({ ...a, scheduledAt: a.scheduledAt?.toISOString() ?? null });
  if (!parsed.success) return parsed.error.issues[0]?.message ?? "Data artikel belum lengkap.";
  if (a.status === "SCHEDULED" && !a.scheduledAt) return "Tentukan tanggal dan jam tayang terlebih dahulu.";
  return null;
}

/**
 * Tayangkan artikel terjadwal yang waktunya sudah tiba. Dipanggil saat API publik atau daftar artikel dibuka,
 * sehingga tidak perlu cron: website publik mengambil ulang data tiap ±1 menit saat dikunjungi.
 */
export async function publishDueArticles(): Promise<void> {
  const due = await prisma.article.findMany({
    where: { status: "SCHEDULED", scheduledAt: { lte: new Date() } },
    select: { id: true, slug: true, scheduledAt: true, publishedAt: true },
  });
  for (const a of due) {
    const { count } = await prisma.article.updateMany({
      where: { id: a.id, status: "SCHEDULED" },
      data: { status: "PUBLISHED", publishedAt: a.publishedAt ?? a.scheduledAt },
    });
    if (count > 0) triggerPublicRevalidate(null, { slug: a.slug, status: "PUBLISHED" });
  }
}

/** Slug untuk draf: pakai yang diminta bila sah & kosong, selain itu beri akhiran acak agar simpan otomatis tidak gagal. */
export async function availableDraftSlug(wanted: string, current?: Pick<Article, "id" | "slug">): Promise<string> {
  const suffix = randomBytes(3).toString("hex");
  if (wanted.length < 3 || !SLUG_PATTERN.test(wanted)) return current?.slug ?? `${DRAFT_SLUG_PREFIX}${suffix}`;
  if (wanted === current?.slug) return wanted;
  const taken = await prisma.article.findFirst({
    where: { slug: wanted, ...(current ? { id: { not: current.id } } : {}) },
    select: { id: true },
  });
  return taken ? `${wanted.slice(0, 90)}-${suffix}` : wanted;
}

export function isUniqueViolation(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";
}

/** P2021: tabel belum ada — skema belum di-push ke database. */
export function isMissingTable(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2021";
}

/* ───────────── API publik: cache & CORS ───────────── */

const ALLOWED_ORIGINS = ["https://karyakita-ai.vercel.app"];

function allowedOrigin(req: NextRequest): string | null {
  const origin = req.headers.get("origin");
  if (!origin) return null;
  const extra = process.env.PUBLIC_WEB_ORIGIN?.trim();
  return ALLOWED_ORIGINS.includes(origin) || (extra && origin === extra) ? origin : null;
}

function corsHeaders(req: NextRequest): Record<string, string> {
  const origin = allowedOrigin(req);
  return {
    Vary: "Origin",
    ...(origin
      ? {
          "Access-Control-Allow-Origin": origin,
          "Access-Control-Allow-Methods": "GET, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type",
          "Access-Control-Max-Age": "86400",
        }
      : {}),
  };
}

const PUBLIC_CACHE = "public, s-maxage=60, stale-while-revalidate=300";

export function publicArticleJson(req: NextRequest, body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { ...corsHeaders(req), "Cache-Control": status === 200 ? PUBLIC_CACHE : "no-store" },
  });
}

export function publicArticleOptions(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: corsHeaders(req) });
}

/* ───────────── Revalidasi instan website publik ───────────── */

type RevalidateTarget = Pick<Article, "slug" | "status">;

/**
 * Bila artikel yang (pernah) tayang berubah, minta website publik menyegarkan /artikel.
 * Aktif hanya bila PUBLIC_WEB_REVALIDATE_URL & REVALIDATE_SECRET terpasang. Dijalankan
 * setelah respons terkirim (after) sehingga tidak memperlambat editor; kegagalan diabaikan.
 */
export function triggerPublicRevalidate(before: RevalidateTarget | null, afterState: RevalidateTarget | null) {
  const wasLive = before?.status === "PUBLISHED";
  const isLive = afterState?.status === "PUBLISHED";
  if (!wasLive && !isLive) return;

  const url = process.env.PUBLIC_WEB_REVALIDATE_URL?.trim();
  const secret = process.env.REVALIDATE_SECRET?.trim();
  if (!url || !secret) return;

  const slugs = Array.from(new Set([before?.slug, afterState?.slug].filter((s): s is string => Boolean(s))));
  after(async () => {
    try {
      await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-revalidate-secret": secret },
        body: JSON.stringify({ slugs }),
        signal: AbortSignal.timeout(5000),
      });
    } catch (err) {
      console.warn("[artikel] revalidasi website publik gagal:", (err as Error).message);
    }
  });
}
