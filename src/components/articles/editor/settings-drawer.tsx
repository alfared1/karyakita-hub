"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Check, RotateCcw, X } from "lucide-react";
import type { ArticleCategory, ArticleStatus } from "@prisma/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PopUpSelect } from "@/components/ui/popup-select";
import { Textarea } from "@/components/ui/textarea";
import { ARTICLE_CATEGORIES, ARTICLE_STATUSES, SOFT_CTAS, publicArticleUrl } from "@/lib/articles";
import { cn } from "@/lib/utils";
import { articleRequest, type ArticleCommentItem } from "@/components/articles/types";
import type { ArticleForm } from "@/components/articles/editor/form";

export type DrawerTab = "pengaturan" | "review";
export interface AuthorOption {
  name: string;
  role: string;
}

interface Props {
  tab: DrawerTab;
  onTab: (t: DrawerTab) => void;
  onClose: () => void;
  form: ArticleForm;
  update: (patch: Partial<ArticleForm>) => void;
  onSlug: (slug: string) => void;
  authors: AuthorOption[];
  canFeature: boolean;
  articleId: string | null;
}

export function SettingsDrawer(props: Props) {
  const { tab, onTab, onClose } = props;
  return (
    <>
      <button type="button" aria-label="Tutup pengaturan" onClick={onClose} className="fixed inset-0 top-14 z-20 bg-black/25 xl:hidden" />
      <aside
        data-settings-drawer=""
        aria-label="Pengaturan artikel"
        className="fixed right-0 top-14 z-30 flex h-[calc(100dvh-56px)] w-[360px] max-w-full shrink-0 flex-col border-l border-[var(--ke-line)] bg-[var(--ke-sheet)] xl:sticky xl:z-10"
      >
        <div className="flex items-center gap-1 border-b border-[var(--ke-line)] p-2">
          <div role="tablist" className="flex flex-1 gap-0.5">
            {(
              [
                ["pengaturan", "Metadata & SEO"],
                ["review", "Catatan Review"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                onClick={() => onTab(id)}
                className={cn(
                  "flex-1 rounded-[9px] px-2 py-1.5 text-[13px] font-semibold text-[var(--ke-muted)]",
                  tab === id && "bg-[var(--ke-tint)] text-[var(--ke-accent)]"
                )}
              >
                {label}
              </button>
            ))}
          </div>
          <button type="button" aria-label="Tutup pengaturan" onClick={onClose} className="flex h-8 w-8 items-center justify-center rounded-[9px] text-[var(--ke-muted)] hover:bg-[var(--ke-tint)]">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div role="tabpanel" className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">
          {tab === "pengaturan" ? <SettingsTab {...props} /> : <ReviewTab articleId={props.articleId} />}
        </div>
      </aside>
    </>
  );
}

function Field({ label, htmlFor, hint, children }: { label: string; htmlFor?: string; hint?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="block text-[12.5px] font-semibold text-[var(--ke-ink)]">{label}</label>
      {children}
      {hint && <p className="text-[12px] leading-relaxed text-[var(--ke-muted)]">{hint}</p>}
    </div>
  );
}

/** ISO UTC ↔ nilai <input type="datetime-local"> pada zona waktu perangkat. */
function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function SettingsTab({ form, update, onSlug, authors, canFeature }: Props) {
  const [tagDraft, setTagDraft] = useState("");
  const length = form.excerpt.trim().length;
  const ideal = length >= 120 && length <= 160;
  const authorKey = authors.some((a) => a.name === form.authorName) ? form.authorName : "LAIN";

  function addTag() {
    const tag = tagDraft.trim().replace(/^#/, "").slice(0, 40);
    setTagDraft("");
    if (tag && form.tags.length < 10 && !form.tags.some((t) => t.toLowerCase() === tag.toLowerCase())) {
      update({ tags: [...form.tags, tag] });
    }
  }

  return (
    <div className="space-y-5">
      <Field label="Status">
        <PopUpSelect
          value={form.status}
          onValueChange={(v) => update({ status: v as ArticleStatus })}
          ariaLabel="Status artikel"
          variant="field"
          shape="roundedRect"
          options={ARTICLE_STATUSES}
        />
      </Field>
      {form.status === "SCHEDULED" && (
        <Field label="Jadwal tayang" htmlFor="arSchedule" hint="Pakai jam perangkat Anda. Tekan tombol Jadwalkan di atas untuk mengaktifkan.">
          <Input
            id="arSchedule"
            type="datetime-local"
            value={toLocalInput(form.scheduledAt)}
            onChange={(e) => update({ scheduledAt: e.target.value ? new Date(e.target.value).toISOString() : null })}
          />
        </Field>
      )}
      <Field label="Slug URL" htmlFor="arSlug" hint={<span className="break-all">karyakita-ai.vercel.app/artikel/{form.slug || "…"}</span>}>
        <Input
          id="arSlug"
          value={form.slug}
          onChange={(e) => onSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, "-"))}
          className="font-mono text-[13px]"
          placeholder="otomatis dari judul"
          maxLength={100}
        />
      </Field>
      <Field label="Kategori">
        <PopUpSelect
          value={form.category}
          onValueChange={(v) => update({ category: v as ArticleCategory })}
          ariaLabel="Kategori artikel"
          variant="field"
          shape="roundedRect"
          options={ARTICLE_CATEGORIES}
        />
      </Field>
      <Field label="Tag" htmlFor="arTag">
        {form.tags.length > 0 && (
          <ul className="flex flex-wrap gap-1.5">
            {form.tags.map((t) => (
              <li key={t} className="inline-flex items-center gap-1 rounded-full bg-[var(--ke-tint)] py-1 pl-2.5 pr-1 text-[12px] font-medium text-[var(--ke-accent)]">
                {t}
                <button type="button" aria-label={`Hapus tag ${t}`} onClick={() => update({ tags: form.tags.filter((x) => x !== t) })} className="rounded-full p-0.5 hover:bg-black/10">
                  <X className="h-3 w-3" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <Input
          id="arTag"
          value={tagDraft}
          onChange={(e) => setTagDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === ",") {
              e.preventDefault();
              addTag();
            }
          }}
          onBlur={addTag}
          placeholder={form.tags.length >= 10 ? "Maksimal 10 tag" : "Ketik lalu tekan Enter"}
          disabled={form.tags.length >= 10}
        />
      </Field>
      <Field label="Penulis">
        <PopUpSelect
          value={authorKey}
          onValueChange={(v) => {
            const a = authors.find((x) => x.name === v);
            update(a ? { authorName: a.name, authorRole: a.role } : { authorName: "", authorRole: "" });
          }}
          ariaLabel="Penulis artikel"
          variant="field"
          shape="roundedRect"
          options={[...authors.map((a) => ({ value: a.name, label: a.name })), { value: "LAIN", label: "Penulis lain" }]}
        />
        {authorKey === "LAIN" && (
          <Input value={form.authorName} onChange={(e) => update({ authorName: e.target.value })} placeholder="Nama penulis" aria-label="Nama penulis" maxLength={80} />
        )}
        <Input value={form.authorRole} onChange={(e) => update({ authorRole: e.target.value })} placeholder="Jabatan penulis" aria-label="Jabatan penulis" maxLength={80} />
      </Field>
      <Field label="Ringkasan / meta description" htmlFor="arExcerpt">
        <Textarea
          id="arExcerpt"
          value={form.excerpt}
          onChange={(e) => update({ excerpt: e.target.value })}
          className="min-h-[96px]"
          maxLength={320}
          placeholder="Tampil di bawah judul, kartu artikel, dan hasil pencarian."
        />
        <p data-excerpt-count="" className={cn("text-[12px] tabular-nums", ideal ? "font-semibold text-emerald-700 dark:text-emerald-400" : "text-[var(--ke-muted)]")}>
          {length} karakter{ideal ? ", panjang ideal" : " (ideal 120 sampai 160)"}
        </p>
      </Field>
      <Field label="Ajakan di bawah artikel">
        <PopUpSelect
          value={form.softCta ?? "NONE"}
          onValueChange={(v) => update({ softCta: v === "NONE" ? null : v })}
          ariaLabel="Ajakan di bawah artikel"
          variant="field"
          shape="roundedRect"
          options={[{ value: "NONE", label: "Bawaan website" }, ...SOFT_CTAS.map(({ value, label }) => ({ value, label }))]}
        />
      </Field>
      <Field label="Media eksternal (opsional)">
        <Input value={form.externalMediaName} onChange={(e) => update({ externalMediaName: e.target.value })} placeholder="Nama media, contoh: DetikZone" aria-label="Nama media eksternal" maxLength={80} />
        <Input value={form.externalMediaUrl} onChange={(e) => update({ externalMediaUrl: e.target.value })} placeholder="https://… berita asli" aria-label="URL berita asli" />
      </Field>
      <label className={cn("flex items-center justify-between gap-3 text-[13px] font-semibold text-[var(--ke-ink)]", !canFeature && "opacity-60")}>
        <span>
          Jadikan Berita Utama
          {!canFeature && <span className="block text-[12px] font-normal text-[var(--ke-muted)]">Hanya Super Admin, Admin Operasional, atau CMO.</span>}
        </span>
        <input type="checkbox" checked={form.isFeatured} disabled={!canFeature} onChange={(e) => update({ isFeatured: e.target.checked })} className="h-5 w-5 accent-[#0F4C3A]" />
      </label>
      <SearchPreviews form={form} />
    </div>
  );
}

function SearchPreviews({ form }: { form: ArticleForm }) {
  const title = `${form.title.trim() || "Judul artikel"} | KaryaKita`;
  const excerpt = form.excerpt.trim() || "Ringkasan artikel tampil di sini.";
  const url = publicArticleUrl(form.slug || "slug-artikel");
  return (
    <div className="space-y-4 border-t border-[var(--ke-line)] pt-5">
      <div data-google-preview="">
        <p className="mb-2 text-[12.5px] font-semibold text-[var(--ke-ink)]">Hasil pencarian Google</p>
        <div className="rounded-[14px] border border-[var(--ke-line)] bg-white p-3.5 font-[arial,sans-serif]">
          <p className="truncate text-[12px] text-[#4d5156]">{url.replace("https://", "").replace(/\//g, " › ")}</p>
          <p className="mt-1 line-clamp-2 text-[17px] leading-snug text-[#1a0dab]">{title}</p>
          <p className="mt-1 text-[13px] leading-normal text-[#4d5156]">{excerpt.length > 160 ? `${excerpt.slice(0, 157).trimEnd()}…` : excerpt}</p>
        </div>
      </div>
      <div data-og-preview="">
        <p className="mb-2 text-[12.5px] font-semibold text-[var(--ke-ink)]">Kartu media sosial</p>
        <div className="overflow-hidden rounded-[14px] border border-[var(--ke-line)] bg-white">
          {form.coverImageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={form.coverImageUrl} alt="" className="aspect-[1.91/1] w-full object-cover" />
          ) : (
            <div className="flex aspect-[1.91/1] items-center justify-center bg-[#0F4C3A] font-heading text-[15px] font-bold text-white">KaryaKita AI &amp; Venture Studio</div>
          )}
          <div className="p-3">
            <p className="text-[11.5px] text-[#6E6E73]">karyakita-ai.vercel.app</p>
            <p className="mt-0.5 line-clamp-2 text-[14px] font-semibold leading-snug text-[#1D1D1F]">{form.title.trim() || "Judul artikel"}</p>
            <p className="mt-0.5 line-clamp-1 text-[12.5px] text-[#6E6E73]">{excerpt}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

const timeFormat = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

function ReviewTab({ articleId }: { articleId: string | null }) {
  const [comments, setComments] = useState<ArticleCommentItem[] | null>(null);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!articleId) return;
    const res = await articleRequest<{ comments: ArticleCommentItem[] }>(`/api/articles/${articleId}/comments`, "GET");
    if (res.ok) setComments(res.data.comments);
    else setError(res.error);
  }, [articleId]);
  useEffect(() => void load(), [load]);

  if (!articleId) {
    return <p className="text-[13px] leading-relaxed text-[var(--ke-muted)]">Tulis judul atau isi artikel dulu. Catatan review tersedia setelah draf tersimpan.</p>;
  }

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!body.trim()) return;
    setBusy(true);
    setError(null);
    const res = await articleRequest<{ comment: ArticleCommentItem }>(`/api/articles/${articleId}/comments`, "POST", { body });
    setBusy(false);
    if (!res.ok) return setError(res.error);
    setBody("");
    setComments((c) => [res.data.comment, ...(c ?? [])]);
  }

  async function toggle(c: ArticleCommentItem) {
    setError(null);
    const res = await articleRequest<{ comment: ArticleCommentItem }>(`/api/articles/${articleId}/comments/${c.id}`, "PATCH", { resolved: !c.resolved });
    if (!res.ok) return setError(res.error);
    setComments((list) => (list ?? []).map((x) => (x.id === c.id ? res.data.comment : x)));
  }

  const sorted = [...(comments ?? [])].sort((a, b) => Number(a.resolved) - Number(b.resolved));
  return (
    <div className="space-y-5">
      <form onSubmit={send} className="space-y-2">
        <Textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder="Tulis catatan untuk penulis…" aria-label="Catatan review" className="min-h-[84px]" maxLength={2000} />
        <Button type="submit" size="sm" shape="roundedRect" disabled={busy || !body.trim()}>{busy ? "Mengirim…" : "Kirim Catatan"}</Button>
      </form>
      {error && <p role="alert" className="text-[12.5px] text-rose-700">{error}</p>}
      {comments?.length === 0 && <p className="text-[13px] text-[var(--ke-muted)]">Belum ada catatan pada artikel ini.</p>}
      <ul className="divide-y divide-[var(--ke-line)]">
        {sorted.map((c) => (
          <li key={c.id} data-comment="" data-resolved={c.resolved} className={cn("py-3.5 first:pt-0", c.resolved && "opacity-65")}>
            <p className="text-[13px] font-semibold text-[var(--ke-ink)]">
              {c.authorName}
              {c.authorRole && <span className="font-normal text-[var(--ke-muted)]"> · {c.authorRole}</span>}
            </p>
            <time dateTime={c.createdAt} className="text-[12px] text-[var(--ke-muted)]">{timeFormat.format(new Date(c.createdAt))}</time>
            <p className="mt-1.5 whitespace-pre-wrap break-words text-[13.5px] leading-relaxed text-[var(--ke-ink)]">{c.body}</p>
            {c.resolved && c.resolvedByName && <p className="mt-1.5 text-[12px] text-[var(--ke-accent)]">Diselesaikan oleh {c.resolvedByName}</p>}
            <button type="button" onClick={() => void toggle(c)} className="mt-2 inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[var(--ke-accent)] hover:underline">
              {c.resolved ? <RotateCcw className="h-3.5 w-3.5" /> : <Check className="h-3.5 w-3.5" />}
              {c.resolved ? "Buka Lagi" : "Tandai Selesai"}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
