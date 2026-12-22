"use client";

import React, { memo } from "react";
import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { Clock, ExternalLink } from "lucide-react";
import type { ArticleCategory } from "@prisma/client";
import { articleCategoryLabel, formatArticleDate } from "@/lib/articles";

/** Markdown artikel: tanpa HTML mentah (react-markdown mengabaikannya), tautan dibuka di tab baru. */
const components: Components = {
  a: ({ href, children }) =>
    !href ? (
      <span>{children}</span>
    ) : (
      <a href={href} target="_blank" rel="noopener noreferrer">
        {children}
      </a>
    ),
  table: ({ children }) => (
    <div
      className="kk-article-table"
      tabIndex={0}
      role="region"
      aria-label="Tabel"
    >
      <table>{children}</table>
    </div>
  ),
  img: ({ src, alt }) =>
    typeof src === "string" ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={src} alt={alt ?? ""} loading="lazy" />
    ) : null,
};

export const ArticleMarkdown = memo(function ArticleMarkdown({
  markdown,
}: {
  markdown: string;
}) {
  return (
    <div className="kk-article-prose">
      <Markdown remarkPlugins={[remarkGfm]} components={components} skipHtml>
        {markdown}
      </Markdown>
    </div>
  );
});

export interface ArticlePreviewData {
  title: string;
  category: ArticleCategory;
  excerpt: string;
  contentMarkdown: string;
  coverImageUrl: string | null;
  authorName: string;
  authorRole: string;
  externalMediaName: string | null;
  externalMediaUrl: string | null;
  readTimeMinutes: number;
  publishedAt: string | null;
}

/** Pratinjau langsung bergaya Apple Newsroom — meniru tampilan karyakita-ai.vercel.app/artikel/[slug]. */
export function ArticlePreview({ data }: { data: ArticlePreviewData }) {
  const date = formatArticleDate(data.publishedAt ?? new Date());
  return (
    <article
      className="mx-auto max-w-[680px] px-5 py-7 sm:px-8 sm:py-9"
      data-article-preview=""
    >
      <p className="text-[11.5px] font-medium text-[#6E6E73]">
        Beranda / Artikel / {articleCategoryLabel(data.category)}
      </p>
      <span className="mt-4 inline-flex rounded-full bg-[#B45309]/[0.1] px-3 py-1 text-[11px] font-bold uppercase tracking-[0.06em] text-[#B45309]">
        {articleCategoryLabel(data.category)}
      </span>
      <h1 className="mt-3 font-heading text-[26px] font-bold leading-[1.18] tracking-[-0.02em] text-[#18221F] sm:text-[30px]">
        {data.title || "Judul artikel tampil di sini"}
      </h1>
      {data.excerpt && (
        <p className="mt-3 text-[16px] leading-[1.6] text-[#4A5D57]">
          {data.excerpt}
        </p>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 border-y border-[#E2EAE6] py-3 text-[12.5px] text-[#4A5D57]">
        <span className="font-semibold text-[#18221F]">
          {data.authorName || "Nama Penulis"}
        </span>
        <span>· {data.authorRole || "Jabatan"}</span>
        <span aria-hidden="true">·</span>
        <span className="tabular-nums">{date}</span>
        <span aria-hidden="true">·</span>
        <span className="inline-flex items-center gap-1 tabular-nums">
          <Clock className="h-3.5 w-3.5" strokeWidth={1.8} />
          {data.readTimeMinutes} menit baca
        </span>
      </div>
      {data.coverImageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={data.coverImageUrl}
          alt=""
          className="mt-5 aspect-[16/9] w-full rounded-2xl border border-[#E2EAE6] bg-[#F8FAF9] object-cover"
        />
      ) : (
        <div className="mt-5 flex aspect-[16/9] w-full items-end rounded-2xl bg-[#0F4C3A] p-5">
          <p className="font-heading text-[18px] font-bold leading-snug text-white/90 line-clamp-3">
            {data.title || "KaryaKita AI & Venture Studio"}
          </p>
        </div>
      )}
      <div className="mt-6">
        {data.contentMarkdown.trim() ? (
          <ArticleMarkdown markdown={data.contentMarkdown} />
        ) : (
          <p className="text-[14px] text-[#6E6E73]">
            Isi artikel tampil di sini saat Anda mulai menulis.
          </p>
        )}
      </div>
      {data.externalMediaUrl && (
        <div className="mt-6 flex items-center justify-between gap-3 rounded-2xl border border-[#E2EAE6] bg-white px-4 py-3 text-[13px]">
          <span className="text-[#4A5D57]">
            Dipublikasikan juga di{" "}
            <strong className="text-[#18221F]">
              {data.externalMediaName || "media lain"}
            </strong>
          </span>
          <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-[#0F4C3A]">
            Baca Berita Asli <ExternalLink className="h-3.5 w-3.5" />
          </span>
        </div>
      )}
    </article>
  );
}
