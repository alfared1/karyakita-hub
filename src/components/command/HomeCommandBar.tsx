"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { CornerDownLeft, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { CommandViewer } from "@/config/command-registry";
import {
  COMMAND_PLACEHOLDER,
  CommandChips,
  CommandResults,
  CommandSheet,
  chipsFor,
  useCommandKeys,
  useCommandSearch,
  useRunCommand,
  type CommandRun,
} from "./command-core";

/**
 * Hero AI Smart Search & Command Bar di Beranda (gaya Spotlight).
 * Desktop: input permanen + dropdown hasil di bawahnya. Ponsel: ketuk membuka Full-Screen Search Sheet.
 */
export function HomeCommandBar({ viewer }: { viewer: CommandViewer }) {
  const listId = useId().replace(/:/g, "");
  const search = useCommandSearch(viewer);
  const runCommand = useRunCommand("dashboard-search");
  const chipRun = useRunCommand("quick-chip");
  const chips = useMemo(() => chipsFor(viewer), [viewer]);
  const [focused, setFocused] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [shortcut, setShortcut] = useState("Ctrl K");
  const wrapRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const open = focused && search.query.trim().length > 0;

  useEffect(() => {
    if (/Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent)) setShortcut("\u2318K");
  }, []);

  // Klik di luar kartu menutup dropdown.
  useEffect(() => {
    if (!focused) return;
    const onDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setFocused(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [focused]);

  const run = (r: CommandRun) => {
    setFocused(false);
    inputRef.current?.blur();
    search.setQuery("");
    runCommand(r);
  };
  const onKeyDown = useCommandKeys({
    items: search.items,
    active: search.active,
    setActive: search.setActive,
    onRun: (i) => run(i.run),
    onEscape: () => {
      setFocused(false);
      inputRef.current?.blur();
    },
  });

  return (
    <section aria-label="Pencarian & AI Assistant" data-tour="dashboard-ai-search" data-home-command="" className="space-y-2.5 print:hidden">
      <div ref={wrapRef} className="relative">
        {/* Desktop: input sebenarnya */}
        <div className="relative hidden md:block">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-[#64748B]" strokeWidth={1.9} aria-hidden />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded={open}
            aria-controls={listId}
            aria-activedescendant={open && search.items.length ? `${listId}-opt-${search.active}` : undefined}
            aria-autocomplete="list"
            aria-label="Cari atau tanyakan ke AI Assistant"
            autoComplete="off"
            value={search.query}
            onChange={(e) => {
              search.setQuery(e.target.value);
              setFocused(true);
            }}
            onFocus={() => setFocused(true)}
            onKeyDown={onKeyDown}
            placeholder={COMMAND_PLACEHOLDER}
            data-home-command-input=""
            className="h-14 w-full rounded-2xl border border-slate-200/90 bg-white pl-12 pr-36 text-[15px] text-[#0F172A] shadow-sm outline-none transition-[border-color,box-shadow] duration-200 ease-out placeholder:text-[#94A3B8] focus:border-[#0F4C3A] focus:ring-4 focus:ring-[#0F4C3A]/10"
          />
          <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-1.5">
            {search.query ? (
              <>
                <button
                  type="button"
                  aria-label="Bersihkan teks"
                  onClick={() => {
                    search.setQuery("");
                    inputRef.current?.focus();
                  }}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
                >
                  <X className="h-4 w-4" aria-hidden />
                </button>
                <button
                  type="button"
                  aria-label="Jalankan"
                  data-home-command-submit=""
                  onClick={() => {
                    const item = search.items[search.active];
                    if (item) run(item.run);
                  }}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#0F4C3A] px-3.5 text-[13px] font-semibold text-white transition-colors hover:bg-[#15634D]"
                >
                  <CornerDownLeft className="h-4 w-4" aria-hidden /> Jalankan
                </button>
              </>
            ) : (
              <kbd className="rounded-lg border border-slate-200 bg-[#F8FAF9] px-2 py-1 text-[12px] font-medium text-[#64748B]" data-home-command-kbd="">
                {shortcut}
              </kbd>
            )}
          </div>
          {open && (
            <div className="absolute inset-x-0 top-[calc(100%+8px)] z-30 overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-[0_18px_48px_-18px_rgba(15,23,42,0.28)] motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-top-1 motion-safe:duration-150" data-home-command-dropdown="">
              <div className="kk-thin-scroll max-h-[min(440px,60vh)] overflow-y-auto p-2">
                <CommandResults listId={listId} items={search.items} active={search.active} setActive={search.setActive} onRun={(i) => run(i.run)} loading={search.loading} />
              </div>
              <p className="hidden border-t border-slate-100 px-4 py-2 text-[11.5px] text-[#64748B] md:block">
                <span className="font-semibold text-[#334155]">↑ ↓</span> pilih · <span className="font-semibold text-[#334155]">Enter</span> jalankan · <span className="font-semibold text-[#334155]">Esc</span> tutup
              </p>
            </div>
          )}
        </div>

        {/* Ponsel: pemicu Search Sheet layar penuh */}
        <button
          type="button"
          onClick={() => setSheetOpen(true)}
          data-home-command-mobile=""
          className={cn(
            "flex h-12 w-full items-center gap-3 rounded-2xl border border-slate-200/90 bg-white px-4 text-left text-base text-[#94A3B8] shadow-sm md:hidden",
            "focus-visible:border-[#0F4C3A] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0F4C3A]/10"
          )}
        >
          <Search className="h-[18px] w-[18px] shrink-0 text-[#64748B]" strokeWidth={1.9} aria-hidden />
          <span className="min-w-0 flex-1 truncate">Cari halaman atau tanya AI…</span>
          <span className="shrink-0 rounded-md bg-[#0F4C3A]/10 px-1.5 py-px text-[11px] font-bold tracking-wide text-[#0F4C3A]">AI</span>
        </button>
      </div>

      <CommandChips chips={chips} onRun={(c) => chipRun(c.run)} />
      <CommandSheet open={sheetOpen} onClose={() => setSheetOpen(false)} viewer={viewer} source="dashboard-search" />
    </section>
  );
}
