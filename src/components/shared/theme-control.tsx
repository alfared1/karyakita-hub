"use client";

import React, { useSyncExternalStore } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { THEME_PREFS, readThemePref, resolveTheme, setThemePref, subscribeTheme, type ThemePref } from "@/lib/theme";
import { cn } from "@/lib/utils";

const META: Record<ThemePref, { label: string; icon: React.ElementType }> = {
  light: { label: "Terang", icon: Sun },
  dark: { label: "Gelap", icon: Moon },
  system: { label: "Otomatis", icon: Monitor },
};

/** Pilihan tema tersimpan. Server & render pertama = "light"; nilai asli terbaca setelah hidrasi. */
export function useThemePref(): [ThemePref, (p: ThemePref) => void] {
  const pref = useSyncExternalStore(subscribeTheme, readThemePref, () => "light" as ThemePref);
  return [pref, setThemePref];
}

/** Tema yang sedang berlaku ("Otomatis" sudah diterjemahkan ke terang/gelap sesuai sistem). */
export function useResolvedTheme(): "light" | "dark" {
  return useSyncExternalStore(subscribeTheme, () => resolveTheme(readThemePref()), () => "light");
}

/**
 * Segmented control tema ala iOS/macOS: Terang | Gelap | Otomatis dengan indikator yang meluncur.
 * `size="sm"` untuk sidebar desktop (w-60) & menu avatar; `size="md"` lebar penuh di halaman Akun.
 */
export function ThemeSegmentedControl({ size = "md", className }: { size?: "sm" | "md"; className?: string }) {
  const [pref, setPref] = useThemePref();
  const index = THEME_PREFS.indexOf(pref);

  const onKey = (e: React.KeyboardEvent) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const group = e.currentTarget as HTMLElement; // currentTarget kosong setelah event selesai
    const next = THEME_PREFS[(index + step + THEME_PREFS.length) % THEME_PREFS.length];
    setPref(next);
    requestAnimationFrame(() => group.querySelector<HTMLElement>(`[data-theme-option="${next}"]`)?.focus());
  };

  return (
    <div
      role="radiogroup"
      aria-label="Tema tampilan"
      onKeyDown={onKey}
      data-theme-control={pref}
      className={cn(
        "relative grid w-full grid-cols-3 rounded-full bg-[#767680]/[0.12] p-1 dark:bg-white/[0.07]",
        className
      )}
    >
      {/* Indikator aktif: satu kapsul yang meluncur ke segmen terpilih. */}
      <span
        aria-hidden
        className="pointer-events-none absolute bottom-1 left-1 top-1 rounded-full bg-white shadow-[0_1px_4px_rgba(0,0,0,0.12)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none dark:bg-[#1E3A31] dark:shadow-[0_1px_4px_rgba(0,0,0,0.5)]"
        style={{ width: "calc((100% - 0.5rem) / 3)", transform: `translateX(${index * 100}%)` }}
        data-theme-indicator=""
      />
      {THEME_PREFS.map((p) => {
        const { label, icon: Icon } = META[p];
        const on = p === pref;
        return (
          <button
            key={p}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            onClick={() => setPref(p)}
            data-theme-option={p}
            className={cn(
              "relative z-[1] inline-flex min-w-0 items-center justify-center gap-1 rounded-full font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/40 dark:focus-visible:ring-[#34D399]/50",
              size === "sm" ? "h-8 gap-[3px] px-0.5 text-[11px]" : "h-10 px-2 text-[13px]",
              on ? "text-[#0F4C3A] dark:text-[#F1F5F9]" : "text-[#6E6E73] hover:text-[#1D1D1F] dark:text-[#94A3B8] dark:hover:text-[#F1F5F9]"
            )}
          >
            <Icon className={cn("shrink-0", size === "sm" ? "h-3 w-3" : "h-4 w-4")} strokeWidth={1.9} aria-hidden />
            <span className="truncate">{label}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Pratinjau warna mini untuk kartu "Tampilan & Tema". */
export function ThemePreviewSwatches() {
  const [pref] = useThemePref();
  const swatch = (mode: "light" | "dark") => {
    const dark = mode === "dark";
    return (
      <span
        className={cn(
          "flex h-14 min-w-0 flex-1 flex-col justify-between rounded-2xl p-2 ring-1",
          dark ? "kk-keep-light bg-[#08110E] ring-white/10" : "kk-keep-light bg-[#F8FAF9] ring-black/[0.08]"
        )}
        data-theme-swatch={mode}
      >
        <span className={cn("h-2 w-10 rounded-full", dark ? "bg-[#0F1D19]" : "bg-white")} />
        <span className="flex items-center gap-1">
          <span className={cn("h-3 w-3 rounded-full", dark ? "bg-[#34D399]" : "bg-[#0F4C3A]")} />
          <span className={cn("h-3 w-3 rounded-full", dark ? "bg-[#F59E0B]" : "bg-[#B45309]")} />
          <span className={cn("h-3 w-3 rounded-full", dark ? "bg-[#38BDF8]" : "bg-[#0284C7]")} />
        </span>
      </span>
    );
  };
  return (
    <div className="flex gap-2" aria-hidden data-theme-preview={pref}>
      <span className={cn("flex flex-1 rounded-[18px] p-0.5", pref === "light" && "ring-2 ring-[#0F4C3A] dark:ring-[#34D399]")}>{swatch("light")}</span>
      <span className={cn("flex flex-1 rounded-[18px] p-0.5", pref === "dark" && "ring-2 ring-[#0F4C3A] dark:ring-[#34D399]")}>{swatch("dark")}</span>
    </div>
  );
}
