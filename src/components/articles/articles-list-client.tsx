"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ExternalLink, FileText, Pencil, Plus, Search, Pin, Trash2, Upload, Undo2 } from "lucide-react";
import type { ArticleCategory, ArticleStatus } from "@prisma/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PopUpSelect } from "@/components/ui/popup-select";
import { notifyWorkspaceMutation } from "@/components/shared/auto-live-sync";
import {
  ARTICLE_CATEGORIES,
  ARTICLE_STATUSES,
  articleCategoryLabel,
  articleStatusLabel,
  formatArticleDate,
  publicArticleUrl,
} from "@/lib/articles";
import { cn } from "@/lib/utils";
import { articleRequest, type ArticleItem, type ArticlePermissions } from "@/components/articles/types";

const STATUS_STYLE: Record<ArticleStatus, string> = {
  DRAFT: "bg-[#767680]/[0.12] text-[#3A3A3C]",
  READY: "bg-[#F59E0B]/[0.15] text-[#B45309]",
  SCHEDULED: "bg-[#EEF5F2] text-[#0F4C3A]",
  PUBLISHED: "bg-[#0F4C3A]/[0.11] text-[#0F4C3A]",
};

export function ArticlesListClient({
  articles,
  permissions,
}: {
  articles: ArticleItem[];
  permissions: ArticlePermissions;
}) {
  const router = useRouter();
  const [category, setCategory] = useState<"ALL" | ArticleCategory>("ALL");
  const [status, setStatus] = useState<"ALL" | ArticleStatus>("ALL");
  const [query, setQuery] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const stats = useMemo(
    () => ({
      total: articles.length,
      live: articles.filter((a) => a.status === "PUBLISHED").length,
      draft: articles.filter((a) => a.status !== "PUBLISHED").length,
      featured: articles.filter((a) => a.isFeatured).length,
    }),
    [articles]
  );

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return articles.filter(
      (a) =>
        (category === "ALL" || a.category === category) &&
        (status === "ALL" || a.status === status) &&
        (!q || a.title.toLowerCase().includes(q) || a.slug.includes(q))
    );
  }, [articles, category, status, query]);

  async function run(id: string, method: "PATCH" | "DELETE", body?: unknown) {
    setBusyId(id);
    setError(null);
    const res = await articleRequest(`/api/articles/${id}`, method, body);
    setBusyId(null);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    notifyWorkspaceMutation();
    router.refresh();
  }

  function togglePublish(a: ArticleItem) {
    const live = a.status === "PUBLISHED";
    if (live && !window.confirm(`Tarik "${a.title}" dari website publik? Status kembali ke Draf.`)) return;
    void run(a.id, "PATCH", { status: live ? "DRAFT" : "PUBLISHED" });
  }

  function remove(a: ArticleItem) {
    const note = a.status === "PUBLISHED" ? " Artikel ini sedang tayang dan langsung hilang dari website." : "";
    if (!window.confirm(`Hapus artikel "${a.title}" secara permanen?${note}`)) return;
    void run(a.id, "DELETE");
  }

  const statCards = [
    { label: "Total Artikel", value: stats.total },
    { label: "Tayang", value: stats.live },
    { label: "Draf & Siap Terbit", value: stats.draft },
    { label: "Berita Utama", value: stats.featured },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {statCards.map((s) => (
          <div key={s.label} className="apple-card p-4" data-article-stat={s.label}>
            <p className="text-[12px] font-medium text-[#6E6E73]">{s.label}</p>
            <p className="mt-1 font-heading text-[26px] font-bold tabular-nums tracking-[-0.02em] text-[#1D1D1F]">
              {s.value}
            </p>
          </div>
        ))}
      </div>

      <div className="apple-card flex flex-col gap-3 p-4 sm:p-5 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E6E73]" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari judul atau slug…"
            aria-label="Cari artikel"
            className="pl-9"
          />
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex">
          <PopUpSelect
            value={category}
            onValueChange={(v) => setCategory(v as typeof category)}
            ariaLabel="Filter kategori"
            options={[{ value: "ALL", label: "Semua Kategori" }, ...ARTICLE_CATEGORIES]}
          />
          <PopUpSelect
            value={status}
            onValueChange={(v) => setStatus(v as typeof status)}
            ariaLabel="Filter status"
            options={[{ value: "ALL", label: "Semua Status" }, ...ARTICLE_STATUSES]}
          />
        </div>
        {permissions.manage && (
          <Button asChild>
            <Link href="/articles/baru">
              <Plus className="h-4 w-4" /> Tulis Artikel
            </Link>
          </Button>
        )}
      </div>

      {error && (
        <p role="alert" className="rounded-[12px] bg-rose-500/[0.08] px-4 py-3 text-[13px] font-medium text-rose-700">
          {error}
        </p>
      )}

      {visible.length === 0 ? (
        <div className="apple-card px-5 py-12 text-center">
          <FileText className="mx-auto h-8 w-8 text-[#0F4C3A]/60" strokeWidth={1.6} />
          <p className="mt-3 text-[14px] font-semibold text-[#1D1D1F]">
            {articles.length === 0 ? "Belum ada artikel" : "Tidak ada artikel yang cocok"}
          </p>
          <p className="mt-1 text-[13px] text-[#6E6E73]">
            {articles.length === 0
              ? "Tulis press release atau liputan media pertama KaryaKita."
              : "Ubah filter atau kata kunci pencarian."}
          </p>
        </div>
      ) : (
        <ul className="space-y-2.5">
          {visible.map((a) => {
            const live = a.status === "PUBLISHED";
            const busy = busyId === a.id;
            return (
              <li key={a.id} className="apple-card p-4 sm:p-5" data-article-row={a.slug}>
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge className={STATUS_STYLE[a.status]}>{articleStatusLabel(a.status)}</Badge>
                      <Badge className="bg-[#F5F5F7] text-[#3A3A3C]">{articleCategoryLabel(a.category)}</Badge>
                      {a.isFeatured && (
                        <Badge className="bg-[#B45309] text-white" data-article-featured="">
                          <Pin className="h-3 w-3" /> Berita Utama
                        </Badge>
                      )}
                    </div>
                    <Link
                      href={`/articles/${a.id}`}
                      className="mt-2 block font-heading text-[16px] font-bold leading-snug text-[#1D1D1F] hover:text-[#0F4C3A]"
                    >
                      {a.title || "Tanpa judul"}
                    </Link>
                    <p className="mt-0.5 truncate font-mono text-[12px] text-[#6E6E73]">/artikel/{a.slug}</p>
                    <p className="mt-1.5 text-[12.5px] text-[#6E6E73]">
                      {a.authorName} · {a.authorRole} ·{" "}
                      <span className="tabular-nums">
                        {a.status === "SCHEDULED" && a.scheduledAt
                          ? `Tayang ${formatArticleDate(a.scheduledAt)}`
                          : a.publishedAt ? `Terbit ${formatArticleDate(a.publishedAt)}` : `Diubah ${formatArticleDate(a.updatedAt)}`}
                      </span>
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {permissions.manage && (
                      <Button asChild size="sm" shape="square" variant="gray" className="h-8 px-3 text-[12px]">
                        <Link href={`/articles/${a.id}`}>
                          <Pencil className="h-3.5 w-3.5" /> Edit
                        </Link>
                      </Button>
                    )}
                    {live && (
                      <Button asChild size="sm" shape="square" variant="tinted" className="h-8 px-3 text-[12px]">
                        <a href={publicArticleUrl(a.slug)} target="_blank" rel="noopener noreferrer">
                          Lihat di Web Publik <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      </Button>
                    )}
                    {permissions.manage && (
                      <Button
                        type="button"
                        size="sm"
                        shape="square"
                        variant={live ? "amber" : "filled"}
                        className="h-8 px-3 text-[12px]"
                        disabled={busy}
                        onClick={() => togglePublish(a)}
                      >
                        {live ? <Undo2 className="h-3.5 w-3.5" /> : <Upload className="h-3.5 w-3.5" />}
                        {live ? "Tarik dari Web" : "Tayangkan"}
                      </Button>
                    )}
                    {permissions.feature && (
                      <Button
                        type="button"
                        size="sm"
                        shape="square"
                        variant="gray"
                        className={cn("h-8 px-3 text-[12px]", a.isFeatured && "text-[#B45309]")}
                        disabled={busy}
                        aria-pressed={a.isFeatured}
                        onClick={() => void run(a.id, "PATCH", { isFeatured: !a.isFeatured })}
                      >
                        <Pin className="h-3.5 w-3.5" />
                        {a.isFeatured ? "Lepas Utama" : "Jadikan Utama"}
                      </Button>
                    )}
                    {permissions.remove && (
                      <Button
                        type="button"
                        size="sm"
                        shape="square"
                        variant="destructive"
                        className="h-8 px-3 text-[12px]"
                        disabled={busy}
                        onClick={() => remove(a)}
                        aria-label={`Hapus artikel ${a.title}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
