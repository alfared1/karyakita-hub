"use client";

import React, { useEffect, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, ImagePlus, Images, LayoutTemplate, Loader2, Palette, X } from "lucide-react";
import type { CalloutTone } from "@/lib/article-markdown";
import { articleCategoryLabel } from "@/lib/articles";
import { cn } from "@/lib/utils";
import { articleRequest, type ArticleAssetItem } from "@/components/articles/types";
import { ARTICLE_TEMPLATES, type ArticleTemplate } from "@/components/articles/editor/templates";
import { uploadArticleImage } from "@/components/articles/editor/upload";

export type PanelTab = "template" | "media" | "brand";

const TABS: { id: PanelTab; label: string; icon: React.ElementType }[] = [
  { id: "template", label: "Template", icon: LayoutTemplate },
  { id: "media", label: "Media", icon: Images },
  { id: "brand", label: "Brand Kit", icon: Palette },
];

const PALETTE = [
  { name: "Deep Emerald", hex: "#0F4C3A" },
  { name: "Warm Amber", hex: "#B45309" },
  { name: "Mint Tint", hex: "#EEF5F2" },
  { name: "Soft Mint White", hex: "#F8FAF9" },
];

interface Props {
  tab: PanelTab | null;
  onTab: (tab: PanelTab | null) => void;
  warnings: string[];
  usedMarkdown: string;
  assetVersion: number;
  onTemplate: (t: ArticleTemplate) => void;
  onInsertAsset: (a: ArticleAssetItem) => void;
  onInsertCallout: (tone: CalloutTone) => void;
}

export function LeftPanel(props: Props) {
  const { tab, onTab, warnings } = props;
  return (
    <>
      {/* Bilah ikon ramping; di ponsel pembukanya ada di top bar. */}
      <nav
        aria-label="Panel editor"
        className="sticky top-14 hidden h-[calc(100dvh-56px)] w-[60px] shrink-0 flex-col items-center gap-1.5 border-r border-[var(--ke-line)] py-3 lg:flex"
      >
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            title={t.label}
            aria-label={t.label}
            aria-pressed={tab === t.id}
            onClick={() => onTab(tab === t.id ? null : t.id)}
            className={cn(
              "relative flex h-10 w-10 items-center justify-center rounded-[11px] text-[var(--ke-muted)] hover:bg-[var(--ke-tint)] hover:text-[var(--ke-accent)]",
              tab === t.id && "bg-[var(--ke-tint)] text-[var(--ke-accent)]"
            )}
          >
            <t.icon className="h-[19px] w-[19px]" strokeWidth={1.8} />
            {t.id === "brand" && warnings.length > 0 && (
              <span data-brand-badge="" className="absolute -right-0.5 -top-0.5 flex h-[17px] min-w-[17px] items-center justify-center rounded-full bg-[#B45309] px-1 text-[10px] font-bold text-white">
                {warnings.length}
              </span>
            )}
          </button>
        ))}
      </nav>

      {tab && (
        <>
          <button type="button" aria-label="Tutup panel" onClick={() => onTab(null)} className="fixed inset-0 top-14 z-20 bg-black/25 lg:hidden" />
          <aside
            data-left-panel=""
            data-onboarding-target={tab === "template" ? "templates-sidebar" : undefined}
            className="fixed left-0 top-14 z-30 flex h-[calc(100dvh-56px)] w-[300px] shrink-0 flex-col border-r border-[var(--ke-line)] bg-[var(--ke-sheet)] lg:sticky lg:z-10"
          >
            <div className="flex items-center gap-1 border-b border-[var(--ke-line)] p-2">
              <div role="tablist" className="flex flex-1 gap-0.5">
                {TABS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={tab === t.id}
                    onClick={() => onTab(t.id)}
                    className={cn(
                      "flex-1 rounded-[9px] px-1 py-1.5 text-[12.5px] font-semibold text-[var(--ke-muted)]",
                      tab === t.id && "bg-[var(--ke-tint)] text-[var(--ke-accent)]"
                    )}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <button type="button" aria-label="Tutup panel" onClick={() => onTab(null)} className="flex h-8 w-8 items-center justify-center rounded-[9px] text-[var(--ke-muted)] hover:bg-[var(--ke-tint)]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div role="tabpanel" className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3.5">
              {tab === "template" && <TemplateTab {...props} />}
              {tab === "media" && <MediaTab {...props} />}
              {tab === "brand" && <BrandTab {...props} />}
            </div>
          </aside>
        </>
      )}
    </>
  );
}

function TemplateTab({ onTemplate }: Props) {
  return (
    <ul className="space-y-1">
      {ARTICLE_TEMPLATES.map((t) => (
        <li key={t.id}>
          <button
            type="button"
            data-template={t.id}
            onClick={() => onTemplate(t)}
            className="w-full rounded-[12px] px-3 py-3 text-left hover:bg-[var(--ke-tint)]"
          >
            <span className="block font-heading text-[14px] font-bold leading-snug text-[var(--ke-ink)]">{t.name}</span>
            <span className="mt-1 block text-[12.5px] leading-relaxed text-[var(--ke-muted)]">{t.description}</span>
            <span className="mt-1.5 block text-[11.5px] font-semibold text-[var(--ke-amber)]">{articleCategoryLabel(t.category)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function MediaTab({ usedMarkdown, assetVersion, onInsertAsset }: Props) {
  const [assets, setAssets] = useState<ArticleAssetItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let alive = true;
    void articleRequest<{ assets: ArticleAssetItem[] }>("/api/articles/media", "GET").then((res) => {
      if (!alive) return;
      if (res.ok) setAssets(res.data.assets);
      else setError(res.error);
    });
    return () => {
      alive = false;
    };
  }, [assetVersion]);

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    setError(null);
    for (const file of Array.from(files)) {
      const res = await uploadArticleImage(file);
      if (res.ok) setAssets((a) => [res.asset, ...(a ?? [])]);
      else setError(res.error);
    }
    setBusy(false);
  }

  return (
    <div className="space-y-3">
      <button
        type="button"
        disabled={busy}
        onClick={() => fileRef.current?.click()}
        className="flex w-full items-center justify-center gap-2 rounded-[12px] bg-[#0F4C3A] px-3 py-2.5 text-[13px] font-semibold text-white hover:bg-[#0B3B2D] disabled:opacity-60"
      >
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
        {busy ? "Mengunggah…" : "Unggah Gambar"}
      </button>
      <input
        ref={fileRef}
        type="file"
        multiple
        hidden
        accept="image/jpeg,image/png,image/webp,image/gif"
        onChange={(e) => {
          void upload(e.target.files);
          e.target.value = "";
        }}
      />
      {error && <p role="alert" className="text-[12.5px] text-rose-700">{error}</p>}
      {assets === null && !error && <p className="text-[12.5px] text-[var(--ke-muted)]">Memuat pustaka…</p>}
      {assets?.length === 0 && (
        <p className="text-[12.5px] leading-relaxed text-[var(--ke-muted)]">Belum ada gambar. Unggah satu untuk mulai mengisi pustaka.</p>
      )}
      <div className="grid grid-cols-2 gap-2">
        {assets?.map((a) => (
          <button
            key={a.id}
            type="button"
            title={`Sisipkan ${a.name}`}
            onClick={() => onInsertAsset(a)}
            className="group overflow-hidden rounded-[11px] border border-[var(--ke-line)] text-left"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={a.url} alt="" loading="lazy" className="aspect-[4/3] w-full object-cover" />
            <span className="block truncate px-2 py-1.5 text-[11.5px] text-[var(--ke-muted)] group-hover:text-[var(--ke-accent)]">
              {usedMarkdown.includes(a.url) ? "Dipakai di sini" : a.name}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

function BrandTab({ warnings, onInsertCallout }: Props) {
  return (
    <div className="space-y-6">
      <section data-brand-guard="" data-onboarding-target="brand-guard" role="status" className="rounded-[12px]">
        <h3 className="text-[13px] font-bold text-[var(--ke-ink)]">Brand Copy Guard</h3>
        {warnings.length === 0 ? (
          <p className="mt-2 flex items-start gap-2 text-[12.5px] leading-relaxed text-[var(--ke-accent)]">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> Tidak ada kata atau nomor yang perlu diganti.
          </p>
        ) : (
          <ul className="mt-2 space-y-2">
            {warnings.map((w) => (
              <li key={w} className="flex items-start gap-2 text-[12.5px] leading-relaxed text-[var(--ke-amber)]">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {w}
              </li>
            ))}
          </ul>
        )}
      </section>
      <section>
        <h3 className="text-[13px] font-bold text-[var(--ke-ink)]">Sisipkan callout</h3>
        <div className="mt-2 space-y-2">
          <button type="button" onClick={() => onInsertCallout("mint")} className="w-full rounded-[11px] bg-[#EEF5F2] px-3 py-2.5 text-left text-[12.5px] font-semibold text-[#0F4C3A]">
            Mint Emerald untuk info penting
          </button>
          <button type="button" onClick={() => onInsertCallout("amber")} className="w-full rounded-[11px] bg-[#FEF6E7] px-3 py-2.5 text-left text-[12.5px] font-semibold text-[#B45309]">
            Warm Amber untuk peringatan
          </button>
        </div>
      </section>
      <section>
        <h3 className="text-[13px] font-bold text-[var(--ke-ink)]">Warna resmi</h3>
        <ul className="mt-2 space-y-1.5">
          {PALETTE.map((c) => (
            <li key={c.hex} className="flex items-center gap-2.5 text-[12.5px] text-[var(--ke-ink)]">
              <span className="h-7 w-7 rounded-[8px] border border-black/10" style={{ background: c.hex }} />
              <span className="flex-1">{c.name}</span>
              <span className="font-mono text-[11.5px] text-[var(--ke-muted)]">{c.hex}</span>
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h3 className="text-[13px] font-bold text-[var(--ke-ink)]">Tipografi</h3>
        <p className="mt-2 font-heading text-[19px] font-bold tracking-[-0.02em] text-[var(--ke-ink)]">Plus Jakarta Sans</p>
        <p className="text-[12.5px] text-[var(--ke-muted)]">Judul dan H1 sampai H3</p>
        <p className="mt-2 text-[17px] text-[var(--ke-ink)]">Inter</p>
        <p className="text-[12.5px] text-[var(--ke-muted)]">Paragraf 17px, jarak baris 1,75</p>
      </section>
    </div>
  );
}
