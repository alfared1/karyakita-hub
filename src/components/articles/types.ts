import type { ArticleCategory, ArticleStatus } from "@prisma/client";

export interface ArticleItem {
  id: string;
  title: string;
  slug: string;
  category: ArticleCategory;
  excerpt: string;
  contentMarkdown: string;
  coverImageUrl: string | null;
  authorName: string;
  authorRole: string;
  externalMediaName: string | null;
  externalMediaUrl: string | null;
  readTimeMinutes: number;
  isFeatured: boolean;
  status: ArticleStatus;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ArticlePermissions {
  manage: boolean;
  remove: boolean;
  feature: boolean;
}

/** Kirim permintaan JSON ke API artikel; kembalikan data atau pesan error berbahasa Indonesia. */
export async function articleRequest<T>(
  url: string,
  method: "POST" | "PATCH" | "DELETE",
  body?: unknown
): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  try {
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: data.error ?? "Permintaan gagal diproses." };
    return { ok: true, data: data as T };
  } catch {
    return { ok: false, error: "Gangguan koneksi ke server." };
  }
}

/** Ubah baris Prisma (Date) menjadi objek siap kirim ke komponen klien. */
export function serializeArticle(a: {
  publishedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
} & Omit<ArticleItem, "publishedAt" | "createdAt" | "updatedAt">): ArticleItem {
  return {
    ...a,
    publishedAt: a.publishedAt ? a.publishedAt.toISOString() : null,
    createdAt: a.createdAt.toISOString(),
    updatedAt: a.updatedAt.toISOString(),
  };
}
