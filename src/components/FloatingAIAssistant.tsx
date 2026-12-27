"use client";

import React, { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { KaryaKitaAIIcon } from "@/components/KaryaKitaAIIcon";
import { AI_PROMPT_EVENT, type AIPromptRequest } from "@/components/ai/ai-bridge";
import type { CommandViewer } from "@/config/command-registry";

// Panel (beserta Markdown & gaya obrolan) baru dimuat saat tombol pertama kali diklik.
const FloatingAIPanel = dynamic(() => import("@/components/floating-ai-panel").then((m) => m.FloatingAIPanel), {
  ssr: false,
});

const PAGE_LABELS: Array<[string, string]> = [
  ["/tugas", "Papan Tugas"],
  ["/tim", "Program Kerja Tim"],
  ["/klien", "Prospek Klien"],
  ["/spreadsheets", "Pembukuan"],
  ["/laporan-keuangan", "Laporan Keuangan"],
  ["/pengaturan-pembayaran", "Pengaturan Pembayaran"],
  ["/monev", "Media & Monev"],
  ["/ai-academy-cms", "AI Academy CMS"],
  ["/articles", "Artikel & Rilis"],
  ["/sampah", "Sampah & Arsip"],
  ["/bagi-hasil", "Bagi Hasil Syirkah"],
  ["/studio-data", "Studio Data"],
  ["/lembar-kerja", "Lembar Kerja"],
];

/** Dipancarkan tombol AI di Mobile Top App Bar untuk membuka/menutup panel yang sama. */
export const AI_TOGGLE_EVENT = "karyakita:toggle-ai";

export function toggleAIAssistant() {
  window.dispatchEvent(new CustomEvent(AI_TOGGLE_EVENT));
}

export function pageLabelFor(pathname: string) {
  if (pathname === "/") return "Beranda";
  return PAGE_LABELS.find(([href]) => pathname.startsWith(href))?.[1] ?? "KaryaKita Hub";
}

/** true selama ada dialog/bottom sheet Radix yang terbuka (Tambah Tugas, detail, konfirmasi, dsb.). */
function useAnyDialogOpen() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const check = () => setOpen(Boolean(document.querySelector('[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]')));
    check();
    // Portal Radix menempel langsung di <body>, jadi cukup memantau anak langsung body.
    const mo = new MutationObserver(check);
    mo.observe(document.body, { childList: true });
    return () => mo.disconnect();
  }, []);
  return open;
}

/**
 * Tombol melayang KaryaKita AI Asisten di setiap halaman dashboard.
 * Desktop (>= 768px): tombol melayang kanan bawah 56px dengan tooltip.
 * HP (< 768px): tidak ada tombol melayang (agar tidak menumpuk dengan FAB `+`); panel dibuka dari
 * tombol AI di Mobile Top App Bar lewat event `karyakita:toggle-ai` dan tampil sebagai bottom sheet.
 */
export function FloatingAIAssistant({ fabVisible, viewer }: { fabVisible: boolean; viewer: CommandViewer }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [pendingPrompt, setPendingPrompt] = useState<{ id: number; text: string } | null>(null);
  const dialogOpen = useAnyDialogOpen();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onToggle = () => {
      setMounted(true);
      setOpen((v) => !v);
    };
    // Command Bar Beranda / ⌘K: buka panel yang sama lalu kirim prompt tanpa mengetik ulang.
    const onPrompt = (e: Event) => {
      const detail = (e as CustomEvent<AIPromptRequest>).detail;
      if (!detail?.prompt) return;
      setMounted(true);
      setOpen(true);
      setPendingPrompt({ id: Date.now(), text: detail.prompt });
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener(AI_TOGGLE_EVENT, onToggle);
    window.addEventListener(AI_PROMPT_EVENT, onPrompt);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(AI_TOGGLE_EVENT, onToggle);
      window.removeEventListener(AI_PROMPT_EVENT, onPrompt);
    };
  }, []);

  const clearPrompt = useCallback(() => setPendingPrompt(null), []);

  // Halaman Asisten AI sudah menampilkan ruang obrolan penuh.
  if (pathname.startsWith("/asisten")) return null;

  const hidden = open || dialogOpen;
  const withStatusBar = pathname.startsWith("/spreadsheets");

  return (
    <>
      {!hidden && (
      <button
        type="button"
        aria-label="Buka KaryaKita AI Asisten"
        aria-haspopup="dialog"
        aria-expanded={open}
        data-floating-ai=""
        data-fab-offset={fabVisible ? "true" : "false"}
        onClick={() => {
          setMounted(true);
          setOpen(true);
        }}
        className={cn(
          "group fixed right-4 z-40 hidden h-[50px] w-[50px] items-center justify-center rounded-[16px] transition-transform duration-200 ease-out md:flex",
          "drop-shadow-[0_10px_20px_rgba(15,76,58,0.28)] hover:-translate-y-1 hover:scale-[1.03] active:scale-95",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/40 focus-visible:ring-offset-2",
          "md:right-6 md:z-50 md:h-14 md:w-14 print:hidden",
          // Mode Gelap: K-bubble putih di wadah kaca berasap agar menonjol ala Apple.
          "dark:border dark:border-white/15 dark:bg-[#142620]/90 dark:p-2.5 dark:backdrop-blur-xl dark:drop-shadow-[0_12px_24px_rgba(0,0,0,0.45)] dark:focus-visible:ring-white/40 dark:focus-visible:ring-offset-[#08110E]",
          // Pembukuan punya status bar menempel di bawah layar desktop; tombol naik agar teksnya tidak tertutup.
          withStatusBar ? "md:bottom-32 lg:bottom-[72px]" : "md:bottom-24 lg:bottom-6",
          fabVisible ? "bottom-[calc(148px+env(safe-area-inset-bottom))]" : "bottom-[calc(84px+env(safe-area-inset-bottom))]"
        )}
      >
        <KaryaKitaAIIcon size={56} className="h-full w-full" />
        <span
          role="tooltip"
          className="pointer-events-none absolute right-full top-1/2 mr-3 hidden -translate-y-1/2 whitespace-nowrap rounded-full bg-[#0F172A] px-3 py-1.5 text-[12.5px] font-semibold text-white opacity-0 shadow-lg transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100 md:block"
        >
          AI Asisten
        </span>
      </button>
      )}

      {mounted && (
        <FloatingAIPanel
          open={open}
          onClose={() => setOpen(false)}
          pageLabel={pageLabelFor(pathname)}
          viewer={viewer}
          pendingPrompt={pendingPrompt}
          onPromptHandled={clearPrompt}
        />
      )}
    </>
  );
}
