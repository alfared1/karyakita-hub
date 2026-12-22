"use client";

import React, { memo } from "react";
import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { remarkArticleBlocks } from "@/lib/article-remark";
import { Clock, ExternalLink } from "lucide-react";
import type { ArticleCategory } from "@prisma/client";
import { DEFAULT_CTA_COPY, SOFT_CTAS, articleCategoryLabel, formatArticleDate } from "@/lib/articles";
import { cn } from "@/lib/utils";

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
  div: ({ node, children, ...props }) => {
    const video = node?.properties?.["data-video"];
    if (typeof video !== "string") return <div {...props}>{children}</div>;
    return (
      <div data-video={video}>
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${video}`}
          title="Video YouTube"
          loading="lazy"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
        />
      </div>
    );
  },
  // Judul utama ada di header artikel; website publik menurunkan H1 di isi menjadi H2.
  h1: ({ children }) => <h2>{children}</h2>,
};

export const ArticleMarkdown = memo(function ArticleMarkdown({
  markdown,
  mobile,
}: {
  markdown: string;
  mobile: boolean;
}) {
  return (
    <div className={cn("kk-article-prose", !mobile && "kk-article-prose-desktop")}>
      <Markdown remarkPlugins={[remarkGfm, remarkArticleBlocks]} components={components} skipHtml>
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
  coverAlt: string;
  coverPosition: string;
  softCta: string | null;
  tags: string[];
  authorName: string;
  authorRole: string;
  externalMediaName: string | null;
  externalMediaUrl: string | null;
  readTimeMinutes: number;
  publishedAt: string | null;
}

/**
 * Pratinjau halaman karyakita-ai.vercel.app/artikel/[slug]. Ukuran huruf dan jarak disalin dari website publik;
 * `mobile` memakai nilai layar ponsel tanpa bergantung pada lebar jendela Hub.
 */
export function ArticlePreview({ data, mobile = false }: { data: ArticlePreviewData; mobile?: boolean }) {
  const date = formatArticleDate(data.publishedAt ?? new Date());
  const label = articleCategoryLabel(data.category);
  const cta = SOFT_CTAS.find((c) => c.value === data.softCta);
  const buttons = cta ? [cta] : SOFT_CTAS.filter((c) => c.value !== "ACADEMY");
  const copy = cta ?? DEFAULT_CTA_COPY;
  return (
    <article className={cn("pb-16", mobile ? "px-4 pt-5" : "px-4 pt-9 sm:px-6")} data-article-preview="">
      <div className="mx-auto max-w-[740px]">
        <p className="text-[12.5px] text-[#5F6662]">
          Beranda › Artikel › <span className="text-[#18221F]">{label}</span>
        </p>
        <span className="mt-6 inline-flex rounded-full bg-[#B45309]/[0.09] px-2.5 py-1 text-[10.5px] font-bold uppercase tracking-[0.07em] text-[#B45309]">
          {label}
        </span>
        <h1 className={cn("mt-3 font-heading font-bold leading-[1.15] tracking-tight text-[#18221F]", mobile ? "text-[30px]" : "text-[30px] sm:text-[42px]")}>
          {data.title || "Judul artikel tampil di sini"}
        </h1>
        {data.excerpt && (
          <p className={cn("mt-4 break-words leading-[1.65] text-[#4A5D57]", mobile ? "text-[17px]" : "text-[17px] sm:text-[19px]")}>{data.excerpt}</p>
        )}
        <div className="mt-6 border-y border-[#E2EAE6] py-4 text-[13px] leading-snug">
          <p className="font-semibold text-[#18221F]">{data.authorName || "Nama Penulis"}</p>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 tabular-nums text-[#5F6662]">
            <span>{data.authorRole || "Jabatan"}</span>
            <span aria-hidden="true">·</span>
            <span>{date}</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" strokeWidth={2} />
              {data.readTimeMinutes} menit baca
            </span>
          </p>
        </div>
      </div>

      <div className="mx-auto mt-7 max-w-[880px]">
        {data.coverImageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={data.coverImageUrl}
            alt={data.coverAlt}
            style={{ objectPosition: `center ${data.coverPosition}` }}
            className="aspect-[16/9] w-full rounded-2xl border border-[#E2EAE6] bg-[#EEF5F2] object-cover"
          />
        ) : (
          <div className="flex aspect-[16/9] w-full items-end rounded-2xl bg-[#0F4C3A] p-6">
            <p className="line-clamp-3 font-heading text-[19px] font-bold leading-snug text-white">
              {data.title || "KaryaKita AI & Venture Studio"}
            </p>
          </div>
        )}
      </div>

      <div className={cn("mx-auto max-w-[740px]", mobile ? "mt-8" : "mt-10")}>
        {data.contentMarkdown.trim() ? (
          <ArticleMarkdown markdown={data.contentMarkdown} mobile={mobile} />
        ) : (
          <p className="text-[14px] text-[#6E6E73]">Isi artikel tampil di sini saat Anda mulai menulis.</p>
        )}
        {data.tags.length > 0 && (
          <ul className="mt-9 flex flex-wrap gap-2">
            {data.tags.map((t) => (
              <li key={t} className="rounded-full bg-[#EEF5F2] px-3 py-1 text-[12.5px] font-medium text-[#0F4C3A]">{t}</li>
            ))}
          </ul>
        )}
        {data.externalMediaUrl && (
          <div className="mt-9 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E2EAE6] bg-white px-5 py-4 text-[14px]">
            <span className="text-[#4A5D57]">
              Dipublikasikan juga di <strong className="text-[#18221F]">{data.externalMediaName || "media lain"}</strong>
            </span>
            <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-[#0F4C3A]">
              Baca Berita Asli <ExternalLink className="h-3.5 w-3.5" />
            </span>
          </div>
        )}
        <section className="mt-10 rounded-3xl border border-[#D8E6E0] bg-[#EEF5F2] p-6" data-preview-cta="">
          <h2 className="font-heading text-[20px] font-bold leading-snug tracking-tight text-[#18221F]">
            {copy.title}
          </h2>
          <p className="mt-2 text-[14.5px] leading-relaxed text-[#4A5D57]">{copy.body}</p>
          <div className={cn("mt-5 flex gap-2.5", mobile ? "flex-col" : "flex-wrap")}>
            {buttons.map((b, i) => (
              <span
                key={b.value}
                className={cn(
                  "inline-flex min-h-[46px] items-center justify-center rounded-full px-6 text-[14px] font-semibold",
                  i === 0 ? "bg-[#0F4C3A] text-white" : "border border-[#0F4C3A]/20 bg-white text-[#0F4C3A]"
                )}
              >
                {b.button}
              </span>
            ))}
          </div>
        </section>
      </div>
    </article>
  );
}
