"use client";

import React, { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Bold,
  ExternalLink,
  Heading2,
  ImageOff,
  Italic,
  Link2,
  List,
  Quote,
} from "lucide-react";
import type { ArticleCategory, ArticleStatus } from "@prisma/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PopUpSelect } from "@/components/ui/popup-select";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Textarea } from "@/components/ui/textarea";
import { notifyWorkspaceMutation } from "@/components/shared/auto-live-sync";
import {
  ARTICLE_CATEGORIES,
  ARTICLE_STATUSES,
  checkBrandCopy,
  countWords,
  estimateReadTime,
  publicArticleUrl,
  slugifyTitle,
} from "@/lib/articles";
import { cn } from "@/lib/utils";
import { ArticlePreview } from "@/components/articles/article-preview";
import { articleRequest, type ArticleItem, type ArticlePermissions } from "@/components/articles/types";

interface FormState {
  title: string;
  slug: string;
  category: ArticleCategory;
  excerpt: string;
  contentMarkdown: string;
  coverImageUrl: string;
  authorName: string;
  authorRole: string;
  externalMediaName: string;
  externalMediaUrl: string;
  isFeatured: boolean;
  status: ArticleStatus;
}

type Wrap = { before: string; after?: string; placeholder: string; line?: boolean };

const TOOLBAR: { label: string; icon: React.ElementType; wrap: Wrap }[] = [
  { label: "Subjudul", icon: Heading2, wrap: { before: "## ", placeholder: "Subjudul", line: true } },
  { label: "Tebal", icon: Bold, wrap: { before: "**", after: "**", placeholder: "teks tebal" } },
  { label: "Miring", icon: Italic, wrap: { before: "_", after: "_", placeholder: "teks miring" } },
  { label: "Daftar berpoin", icon: List, wrap: { before: "- ", placeholder: "Poin", line: true } },
  { label: "Kutipan", icon: Quote, wrap: { before: "> ", placeholder: "Kutipan", line: true } },
  { label: "Tautan", icon: Link2, wrap: { before: "[", after: "](https://)", placeholder: "teks tautan" } },
];

export function ArticleEditor({
  article,
  defaults,
  permissions,
}: {
  article: ArticleItem | null;
  defaults: { authorName: string; authorRole: string };
  permissions: ArticlePermissions;
}) {
  const router = useRouter();
  const contentRef = useRef<HTMLTextAreaElement>(null);
  const [form, setForm] = useState<FormState>(() => ({
    title: article?.title ?? "",
    slug: article?.slug ?? "",
    category: article?.category ?? "PRESS_RELEASE",
    excerpt: article?.excerpt ?? "",
    contentMarkdown: article?.contentMarkdown ?? "",
    coverImageUrl: article?.coverImageUrl ?? "",
    authorName: article?.authorName ?? defaults.authorName,
    authorRole: article?.authorRole ?? defaults.authorRole,
    externalMediaName: article?.externalMediaName ?? "",
    externalMediaUrl: article?.externalMediaUrl ?? "",
    isFeatured: article?.isFeatured ?? false,
    status: article?.status ?? "DRAFT",
  }));
  // Slug mengikuti judul sampai diedit manual (artikel lama: slug tidak diubah otomatis).
  const [slugTouched, setSlugTouched] = useState(Boolean(article));
  const [pane, setPane] = useState<"tulis" | "pratinjau">("tulis");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNote, setSavedNote] = useState<string | null>(null);
  const [coverFailed, setCoverFailed] = useState(false);

  const words = useMemo(() => countWords(form.contentMarkdown), [form.contentMarkdown]);
  const readTime = estimateReadTime(form.contentMarkdown);
  const warnings = useMemo(
    () =>
      checkBrandCopy(
        form.title,
        form.excerpt,
        form.contentMarkdown,
        form.authorName,
        form.authorRole,
        form.externalMediaName
      ),
    [form.title, form.excerpt, form.contentMarkdown, form.authorName, form.authorRole, form.externalMediaName]
  );

  const update = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  function setTitle(title: string) {
    setForm((f) => ({ ...f, title, slug: slugTouched ? f.slug : slugifyTitle(title) }));
  }

  /** Bungkus teks terpilih dengan sintaks Markdown dari toolbar. */
  function applyWrap(w: Wrap) {
    const el = contentRef.current;
    if (!el) return;
    const { value } = el;
    let { selectionStart: start, selectionEnd: end } = el;
    // Spasi di tepi pilihan diletakkan di luar penanda (**teks** bukan **teks **).
    while (start < end && /\s/.test(value[start])) start++;
    while (end > start && /\s/.test(value[end - 1])) end--;
    const selected = value.slice(start, end) || w.placeholder;
    let before = w.before;
    if (w.line && start > 0 && value[start - 1] !== "\n") before = `\n${before}`;
    const insert = `${before}${selected}${w.after ?? ""}`;
    const next = value.slice(0, start) + insert + value.slice(end);
    update("contentMarkdown", next);
    requestAnimationFrame(() => {
      el.focus();
      const selStart = start + before.length;
      el.setSelectionRange(selStart, selStart + selected.length);
    });
  }

  async function save(statusOverride?: ArticleStatus) {
    setSaving(true);
    setError(null);
    setSavedNote(null);
    const payload = { ...form, status: statusOverride ?? form.status };
    const res = article
      ? await articleRequest<{ item: ArticleItem }>(`/api/articles/${article.id}`, "PATCH", payload)
      : await articleRequest<{ item: ArticleItem }>("/api/articles", "POST", payload);
    setSaving(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    notifyWorkspaceMutation();
    const item = res.data.item;
    setForm((f) => ({ ...f, status: item.status }));
    if (!article) {
      router.replace(`/articles/${item.id}?tersimpan=1`);
      return;
    }
    setSavedNote(item.status === "PUBLISHED" ? "Tersimpan & tayang di website publik." : "Perubahan tersimpan.");
    router.refresh();
  }

  const isLive = article?.status === "PUBLISHED";
  const previewData = {
    ...form,
    coverImageUrl: form.coverImageUrl.trim() && !coverFailed ? form.coverImageUrl.trim() : null,
    externalMediaName: form.externalMediaName.trim() || null,
    externalMediaUrl: form.externalMediaUrl.trim() || null,
    readTimeMinutes: readTime,
    publishedAt: article?.publishedAt ?? null,
  };

  const formPane = (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <div className="space-y-1.5">
        <Label htmlFor="arTitle">Judul</Label>
        <Input
          id="arTitle"
          required
          value={form.title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Contoh: KaryaKita Luncurkan Studio Konsep Web untuk UMKM"
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-[1fr_200px]">
        <div className="space-y-1.5">
          <Label htmlFor="arSlug">Slug (alamat halaman)</Label>
          <Input
            id="arSlug"
            required
            value={form.slug}
            onChange={(e) => {
              setSlugTouched(true);
              update("slug", e.target.value.toLowerCase().replace(/\s+/g, "-"));
            }}
            className="font-mono text-[13px]"
            placeholder="karyakita-luncurkan-studio-konsep-web"
          />
          <p className="truncate text-[11.5px] text-[#6E6E73]">karyakita-ai.vercel.app/artikel/{form.slug || "…"}</p>
        </div>
        <div className="space-y-1.5">
          <Label>Kategori</Label>
          <PopUpSelect
            value={form.category}
            onValueChange={(v) => update("category", v as ArticleCategory)}
            ariaLabel="Kategori artikel"
            variant="field"
            shape="roundedRect"
            options={ARTICLE_CATEGORIES}
          />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="arExcerpt">Ringkasan singkat</Label>
        <Textarea
          id="arExcerpt"
          required
          value={form.excerpt}
          onChange={(e) => update("excerpt", e.target.value)}
          className="min-h-[76px]"
          maxLength={320}
          placeholder="Tampil di kartu artikel, paragraf pembuka, dan deskripsi pratinjau tautan (SEO)."
        />
        <p className="text-right text-[11.5px] tabular-nums text-[#6E6E73]">{form.excerpt.length}/320</p>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="arCover">URL gambar sampul (opsional)</Label>
        <Input
          id="arCover"
          value={form.coverImageUrl}
          onChange={(e) => {
            setCoverFailed(false);
            update("coverImageUrl", e.target.value);
          }}
          placeholder="https://… (rasio 16:9 disarankan)"
        />
        {form.coverImageUrl.trim().startsWith("https://") && (
          <div className="overflow-hidden rounded-[12px] border border-black/[0.06] bg-[#F5F5F7]">
            {coverFailed ? (
              <p className="flex items-center gap-2 px-3 py-3 text-[12.5px] text-[#B45309]">
                <ImageOff className="h-4 w-4" /> Gambar tidak bisa dimuat. Periksa tautannya.
              </p>
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={form.coverImageUrl.trim()}
                alt="Pratinjau gambar sampul"
                className="aspect-[16/9] w-full object-cover"
                onError={() => setCoverFailed(true)}
              />
            )}
          </div>
        )}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="arAuthor">Nama penulis</Label>
          <Input id="arAuthor" required value={form.authorName} onChange={(e) => update("authorName", e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="arRole">Jabatan penulis</Label>
          <Input id="arRole" required value={form.authorRole} onChange={(e) => update("authorRole", e.target.value)} />
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="arMedia">Nama media eksternal (opsional)</Label>
          <Input
            id="arMedia"
            value={form.externalMediaName}
            onChange={(e) => update("externalMediaName", e.target.value)}
            placeholder="Contoh: DetikZone"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="arMediaUrl">URL berita asli (opsional)</Label>
          <Input
            id="arMediaUrl"
            value={form.externalMediaUrl}
            onChange={(e) => update("externalMediaUrl", e.target.value)}
            placeholder="https://…"
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <Label htmlFor="arContent">Isi artikel (Markdown)</Label>
          <p className="text-[11.5px] tabular-nums text-[#6E6E73]" data-article-readtime="">
            {words} kata · ±{readTime} menit baca
          </p>
        </div>
        <div className="overflow-hidden rounded-[12px] border border-black/[0.08] bg-white focus-within:border-[#0F4C3A]/40">
          <div className="flex flex-wrap gap-0.5 border-b border-black/[0.06] bg-[#F8FAF9] p-1" role="toolbar" aria-label="Format Markdown">
            {TOOLBAR.map(({ label, icon: Icon, wrap }) => (
              <button
                key={label}
                type="button"
                title={label}
                aria-label={label}
                onClick={() => applyWrap(wrap)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-[#3A3A3C] transition-colors hover:bg-[#0F4C3A]/[0.08] hover:text-[#0F4C3A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/30"
              >
                <Icon className="h-4 w-4" strokeWidth={1.9} />
              </button>
            ))}
          </div>
          <textarea
            id="arContent"
            ref={contentRef}
            required
            value={form.contentMarkdown}
            onChange={(e) => update("contentMarkdown", e.target.value)}
            placeholder={"Paragraf pembuka…\n\n## Subjudul\n\nIsi bagian…\n\n> Kutipan narasumber"}
            className="block min-h-[340px] w-full resize-y bg-white px-3.5 py-3 font-mono text-[13px] leading-[1.7] text-[#1D1D1F] outline-none"
          />
        </div>
      </div>

      <div className="apple-card space-y-4 p-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>Status</Label>
            <PopUpSelect
              value={form.status}
              onValueChange={(v) => update("status", v as ArticleStatus)}
              ariaLabel="Status artikel"
              variant="field"
              shape="roundedRect"
              options={ARTICLE_STATUSES}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Berita Utama</Label>
            <button
              type="button"
              role="switch"
              aria-checked={form.isFeatured}
              disabled={!permissions.feature}
              onClick={() => update("isFeatured", !form.isFeatured)}
              className="flex min-h-[44px] w-full items-center justify-between gap-3 rounded-[12px] bg-[#767680]/[0.08] px-3.5 text-left text-[13px] font-medium text-[#1D1D1F] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <span>Jadikan Berita Utama (Featured)</span>
              <span className={cn("relative inline-block h-[22px] w-[38px] shrink-0 rounded-full transition-colors", form.isFeatured ? "bg-[#0F4C3A]" : "bg-[#767680]/[0.28]")}>
                <span className={cn("absolute top-[2px] block h-[18px] w-[18px] rounded-full bg-white shadow transition-transform", form.isFeatured ? "translate-x-[18px]" : "translate-x-[2px]")} />
              </span>
            </button>
            {!permissions.feature && (
              <p className="text-[11.5px] text-[#6E6E73]">Hanya Super Admin, Admin Operasional, atau CMO.</p>
            )}
          </div>
        </div>

        {warnings.length > 0 && (
          <div role="status" data-brand-guard="" className="rounded-[12px] border border-[#F59E0B]/30 bg-[#FEF3C7]/70 px-3.5 py-3">
            <p className="flex items-center gap-2 text-[13px] font-semibold text-[#B45309]">
              <AlertTriangle className="h-4 w-4" /> Penjaga Kualitas Brand
            </p>
            <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[12.5px] text-[#92400E]">
              {warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          </div>
        )}

        {error && (
          <p role="alert" className="rounded-[12px] bg-rose-500/[0.08] px-3.5 py-2.5 text-[13px] font-medium text-rose-700">
            {error}
          </p>
        )}
        {savedNote && (
          <p role="status" className="rounded-[12px] bg-[#0F4C3A]/[0.08] px-3.5 py-2.5 text-[13px] font-medium text-[#0F4C3A]">
            {savedNote}
          </p>
        )}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="submit" variant="gray" shape="roundedRect" disabled={saving}>
            {saving ? "Menyimpan…" : "Simpan"}
          </Button>
          {form.status !== "PUBLISHED" && (
            <Button type="button" shape="roundedRect" disabled={saving} onClick={() => void save("PUBLISHED")}>
              Simpan & Tayangkan
            </Button>
          )}
        </div>
      </div>
    </form>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button asChild variant="plain" shape="roundedRect" className="-ml-2 px-2">
          <Link href="/articles">
            <ArrowLeft className="h-4 w-4" /> Semua artikel
          </Link>
        </Button>
        <div className="flex items-center gap-2">
          {isLive && article && (
            <Button asChild size="sm" variant="tinted" shape="roundedRect">
              <a href={publicArticleUrl(article.slug)} target="_blank" rel="noopener noreferrer">
                Lihat di Web Publik <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </Button>
          )}
          <SegmentedControl
            className="lg:hidden"
            value={pane}
            onChange={setPane}
            options={[
              { value: "tulis", label: "Tulis" },
              { value: "pratinjau", label: "Pratinjau" },
            ]}
          />
        </div>
      </div>

      {/* Desktop: dua kolom setinggi layar yang digulir terpisah (form kiri, pratinjau kanan). */}
      <div className="grid gap-5 lg:h-[calc(100dvh-190px)] lg:min-h-[560px] lg:grid-cols-2">
        <div
          data-editor-pane="form"
          className={cn("lg:-mr-2 lg:overflow-y-auto lg:overscroll-contain lg:pb-2 lg:pr-2", pane === "pratinjau" && "hidden lg:block")}
        >
          {formPane}
        </div>
        <div data-editor-pane="preview" className={cn("lg:h-full lg:min-h-0", pane === "tulis" && "hidden lg:block")}>
          <div className="apple-card flex flex-col overflow-hidden lg:h-full">
            <div className="flex shrink-0 items-center justify-between border-b border-black/[0.06] bg-[#F8FAF9] px-4 py-2.5">
              <p className="text-[12px] font-semibold text-[#3A3A3C]">Pratinjau Langsung · Gaya Newsroom</p>
              <span className="text-[11px] text-[#6E6E73]">karyakita-ai.vercel.app</span>
            </div>
            <div className="bg-white lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain">
              <ArticlePreview data={previewData} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
