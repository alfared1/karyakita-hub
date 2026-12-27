"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { ArrowRight, BookOpen, ChevronDown, Lightbulb, ListChecks, PlayCircle, RotateCcw, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { canSeeGuide, PAGE_GUIDES, type PageGuide } from "@/config/page-guides";
import { useIsMobile } from "@/components/shared/mobile-sheet";
import { useOnboarding } from "./OnboardingProvider";

type Tab = "page" | "all";

function GuideBody({ guide }: { guide: PageGuide }) {
  return (
    <div className="space-y-4">
      <section>
        <h3 className="flex items-center gap-1.5 text-[12.5px] font-semibold uppercase tracking-[0.04em] text-[#475569]">
          <ListChecks className="h-4 w-4 text-[#0F4C3A]" aria-hidden /> Alur kerja cepat
        </h3>
        <ol className="mt-2 space-y-2" data-guide-workflow="">
          {guide.workflow.map((w, i) => (
            <li key={i} className="flex gap-2.5 text-[13.5px] leading-relaxed text-[#1E293B]">
              <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#EEF5F2] text-[11.5px] font-bold text-[#0F4C3A]">{i + 1}</span>
              <span className="min-w-0">{w}</span>
            </li>
          ))}
        </ol>
      </section>
      {guide.tips.length > 0 && (
        <section>
          <h3 className="flex items-center gap-1.5 text-[12.5px] font-semibold uppercase tracking-[0.04em] text-[#475569]">
            <Lightbulb className="h-4 w-4 text-[#B45309]" aria-hidden /> Aturan penting & tips
          </h3>
          <ul className="mt-2 space-y-1.5" data-guide-tips="">
            {guide.tips.map((t, i) => (
              <li key={i} className="flex gap-2 text-[13px] leading-relaxed text-[#334155]">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#B45309]" aria-hidden />
                <span className="min-w-0">{t}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/**
 * Pusat Panduan Kontekstual: panel kanan (desktop) / bottom sheet (ponsel) yang otomatis
 * menampilkan panduan halaman aktif, katalog semua halaman + pencarian, serta preferensi panduan.
 */
export function PageHelpDrawer() {
  const ctx = useOnboarding();
  const mobile = useIsMobile();
  const [tab, setTab] = useState<Tab>("page");
  const [q, setQ] = useState("");
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const open = !!ctx?.drawerOpen;

  useEffect(() => {
    if (open) {
      setTab(ctx?.guide ? "page" : "all");
      setQ("");
      setOpenKey(null);
      setNotice(null);
    }
    // Reset hanya saat panel dibuka.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const catalog = useMemo(() => {
    if (!ctx) return [];
    const visible = PAGE_GUIDES.filter((g) => canSeeGuide(g, { role: ctx.role, isCoFounder: ctx.isCoFounder }));
    const term = q.trim().toLowerCase();
    if (!term) return visible;
    return visible.filter((g) =>
      [g.title, g.summary, ...g.workflow, ...g.tips, ...(g.keywords ?? [])].some((t) => t.toLowerCase().includes(term))
    );
  }, [ctx, q]);

  if (!ctx) return null;
  const { guide, steps, state } = ctx;
  const canTour = !!guide && guide.inShell !== false && steps.length > 0;

  return (
    <DialogPrimitive.Root open={open} onOpenChange={ctx.setDrawerOpen}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-[60] bg-slate-950/30 data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none" />
        <DialogPrimitive.Content
          aria-describedby="kk-guide-summary"
          data-help-drawer={mobile ? "sheet" : "panel"}
          className={cn(
            "fixed z-[61] flex flex-col bg-[#F8FAF9] shadow-2xl outline-none data-[state=open]:animate-in motion-reduce:animate-none",
            mobile
              ? "inset-x-0 bottom-0 max-h-[85vh] rounded-t-3xl pb-[env(safe-area-inset-bottom)] data-[state=open]:slide-in-from-bottom-6"
              : "inset-y-0 right-0 w-[420px] max-w-[100vw] rounded-l-3xl data-[state=open]:slide-in-from-right-6"
          )}
        >
          {mobile && <span aria-hidden className="mx-auto mt-2 h-1.5 w-10 shrink-0 rounded-full bg-[#CBD5E1]" />}
          <div className="flex items-start gap-2 border-b border-[#E2E8F0] bg-white px-5 pb-3 pt-4 md:rounded-tl-3xl">
            <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EEF5F2] text-[#0F4C3A]">
              <BookOpen className="h-[18px] w-[18px]" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <DialogPrimitive.Title className="font-heading text-[17px] font-bold leading-snug text-[#0F172A]">
                {tab === "page" && guide ? guide.title : "Panduan KaryaKita Hub"}
              </DialogPrimitive.Title>
              <p id="kk-guide-summary" className="mt-0.5 text-[13px] leading-relaxed text-[#475569]">
                {tab === "page" && guide ? guide.summary : "Cari cara pakai fitur di halaman mana pun tanpa berpindah rute."}
              </p>
            </div>
            <DialogPrimitive.Close
              className="-mr-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#334155] hover:bg-black/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/40"
              aria-label="Tutup panduan"
            >
              <X className="h-5 w-5" aria-hidden />
            </DialogPrimitive.Close>
          </div>

          <div className="bg-white px-5 pb-3">
            <div className="grid grid-cols-2 gap-1 rounded-2xl bg-[#767680]/[0.12] p-1" role="tablist" aria-label="Bagian panduan">
              {(["page", "all"] as Tab[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  role="tab"
                  aria-selected={tab === t}
                  disabled={t === "page" && !guide}
                  onClick={() => setTab(t)}
                  data-guide-tab={t}
                  className={cn(
                    "min-h-[44px] whitespace-nowrap rounded-xl px-3 text-[13.5px] font-semibold transition-colors disabled:opacity-40 md:min-h-[36px]",
                    tab === t ? "bg-white text-[#0F4C3A] shadow-sm" : "text-[#475569]"
                  )}
                >
                  {t === "page" ? "Halaman Ini" : "Semua Halaman"}
                </button>
              ))}
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4" data-guide-scroll="">
            {tab === "page" && guide ? (
              <div className="space-y-4" data-guide-page={guide.key}>
                {canTour && (
                  <button
                    type="button"
                    onClick={ctx.startTour}
                    data-guide-start-tour=""
                    className="flex min-h-[48px] w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#0F4C3A] px-4 text-[14px] font-semibold text-white hover:bg-[#15634D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/40 focus-visible:ring-offset-2"
                  >
                    <PlayCircle className="h-[18px] w-[18px]" aria-hidden /> Mulai Tur Interaktif Halaman Ini
                  </button>
                )}
                <GuideBody guide={guide} />
                {guide.key === "beranda" && ctx.onReplayWelcome && (
                  <button
                    type="button"
                    onClick={() => {
                      ctx.setDrawerOpen(false);
                      ctx.onReplayWelcome?.();
                    }}
                    className="inline-flex min-h-[44px] items-center gap-1.5 text-[13.5px] font-semibold text-[#0F4C3A] hover:underline"
                  >
                    Putar ulang sambutan awal KaryaKita Hub <ArrowRight className="h-4 w-4" aria-hidden />
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-3" data-guide-catalog="">
                <label className="relative block">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" aria-hidden />
                  <input
                    type="search"
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    placeholder="Cari fitur, mis. bukti tugas, QRIS, zakat…"
                    aria-label="Cari panduan"
                    data-guide-search=""
                    className="h-11 w-full rounded-xl border border-[#E2E8F0] bg-white pl-10 pr-3 text-[16px] text-[#0F172A] outline-none placeholder:text-[#94A3B8] focus:border-[#0F4C3A]/40 focus:ring-2 focus:ring-[#0F4C3A]/15 md:text-[14px]"
                  />
                </label>
                {catalog.length === 0 && <p className="py-6 text-center text-[13.5px] text-[#64748B]" data-guide-empty="">Tidak ada panduan yang cocok. Coba kata lain.</p>}
                <ul className="space-y-2">
                  {catalog.map((g) => {
                    const expanded = openKey === g.key || (q.trim() !== "" && catalog.length <= 2);
                    return (
                      <li key={g.key} className="rounded-2xl border border-[#E2E8F0] bg-white" data-guide-item={g.key}>
                        <button
                          type="button"
                          aria-expanded={expanded}
                          onClick={() => setOpenKey(expanded ? null : g.key)}
                          className="flex min-h-[52px] w-full items-center gap-2 px-4 py-2.5 text-left"
                        >
                          <span className="min-w-0 flex-1">
                            <span className="block font-semibold text-[#0F172A]">{g.title}</span>
                            <span className="block truncate text-[12.5px] text-[#64748B]">{g.summary}</span>
                          </span>
                          <ChevronDown className={cn("h-4 w-4 shrink-0 text-[#64748B] transition-transform", expanded && "rotate-180")} aria-hidden />
                        </button>
                        {expanded && (
                          <div className="space-y-3 border-t border-[#EEF2F0] px-4 pb-4 pt-3">
                            <p className="text-[13px] leading-relaxed text-[#334155]">{g.summary}</p>
                            <GuideBody guide={g} />
                            {guide?.key !== g.key && (
                              <Link
                                href={g.href}
                                onClick={() => ctx.setDrawerOpen(false)}
                                className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-[#0F4C3A]/20 px-4 text-[13.5px] font-semibold text-[#0F4C3A] hover:bg-[#EEF5F2]"
                                data-guide-open={g.key}
                              >
                                Buka {g.title} <ArrowRight className="h-4 w-4" aria-hidden />
                              </Link>
                            )}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>

          <div className="space-y-2.5 border-t border-[#E2E8F0] bg-white px-5 py-3.5 md:rounded-bl-3xl" data-guide-prefs="">
            <label className="flex min-h-[44px] cursor-pointer items-center gap-3">
              <span className="min-w-0 flex-1">
                <span className="block text-[14px] font-semibold text-[#0F172A]">Mode Tenang</span>
                <span className="block text-[12px] leading-snug text-[#64748B]">Sembunyikan strip sambutan di semua halaman.</span>
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={state.quietMode}
                aria-label="Mode Tenang"
                data-guide-quiet={state.quietMode ? "on" : "off"}
                onClick={() => ctx.setQuietMode(!state.quietMode)}
                className={cn(
                  "relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/40 focus-visible:ring-offset-2",
                  state.quietMode ? "bg-[#0F4C3A]" : "bg-[#CBD5E1]"
                )}
              >
                <span className={cn("inline-block h-6 w-6 rounded-full bg-white shadow transition-transform motion-reduce:transition-none", state.quietMode ? "translate-x-[22px]" : "translate-x-0.5")} />
              </button>
            </label>
            <button
              type="button"
              data-guide-reset=""
              onClick={async () => {
                const ok = await ctx.resetGuides();
                setNotice(ok ? "Panduan direset — strip sambutan akan tampil lagi di tiap halaman." : "Gagal menyimpan ke server; perubahan tersimpan di perangkat ini.");
              }}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-[#E2E8F0] px-4 text-[13.5px] font-semibold text-[#334155] hover:bg-[#F8FAF9]"
            >
              <RotateCcw className="h-4 w-4" aria-hidden /> Reset Panduan
            </button>
            {notice && (
              <p role="status" className="text-[12.5px] text-[#0F4C3A]" data-guide-notice="">
                {notice}
              </p>
            )}
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
