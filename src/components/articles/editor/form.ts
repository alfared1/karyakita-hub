import type { ArticleCategory, ArticleStatus } from "@prisma/client";
import { DRAFT_SLUG_PREFIX, slugifyTitle } from "@/lib/articles";
import type { ArticleItem } from "@/components/articles/types";

/** Isi formulir editor. `status` adalah status tujuan; status di server berubah hanya lewat tombol utama. */
export interface ArticleForm {
  title: string;
  slug: string;
  category: ArticleCategory;
  excerpt: string;
  contentMarkdown: string;
  coverImageUrl: string;
  coverAlt: string;
  coverPosition: string;
  tags: string[];
  softCta: string | null;
  authorName: string;
  authorRole: string;
  externalMediaName: string;
  externalMediaUrl: string;
  isFeatured: boolean;
  status: ArticleStatus;
  scheduledAt: string | null;
}

export function toForm(a: ArticleItem | null, defaults: { authorName: string; authorRole: string }): ArticleForm {
  return {
    title: a?.title ?? "",
    slug: a?.slug.startsWith(DRAFT_SLUG_PREFIX) ? "" : (a?.slug ?? ""),
    category: a?.category ?? "PRESS_RELEASE",
    excerpt: a?.excerpt ?? "",
    contentMarkdown: a?.contentMarkdown ?? "",
    coverImageUrl: a?.coverImageUrl ?? "",
    coverAlt: a?.coverAlt ?? "",
    coverPosition: a?.coverPosition ?? "center",
    tags: a?.tags ?? [],
    softCta: a?.softCta ?? null,
    authorName: a?.authorName || defaults.authorName,
    authorRole: a?.authorRole || defaults.authorRole,
    externalMediaName: a?.externalMediaName ?? "",
    externalMediaUrl: a?.externalMediaUrl ?? "",
    isFeatured: a?.isFeatured ?? false,
    status: a?.status ?? "DRAFT",
    scheduledAt: a?.scheduledAt ?? null,
  };
}

/** Slug mengikuti judul selama artikel belum pernah tayang dan slug-nya belum diubah manual. */
export function slugFollowsTitle(a: ArticleItem | null): boolean {
  if (!a) return true;
  if (a.publishedAt || a.status === "SCHEDULED") return false;
  return a.slug.startsWith(DRAFT_SLUG_PREFIX) || a.slug === slugifyTitle(a.title);
}

export const isLiveStatus = (s: ArticleStatus) => s === "PUBLISHED" || s === "SCHEDULED";
