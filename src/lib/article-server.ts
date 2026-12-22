import { after, NextResponse, type NextRequest } from "next/server";
import { Prisma, type Article } from "@prisma/client";

/** Kolom artikel yang aman dibagikan ke website publik (tanpa isi lengkap untuk daftar). */
export const publicArticleListSelect = {
  id: true,
  title: true,
  slug: true,
  category: true,
  excerpt: true,
  coverImageUrl: true,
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
