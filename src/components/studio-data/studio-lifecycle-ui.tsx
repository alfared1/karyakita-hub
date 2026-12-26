"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Archive, ArchiveRestore, ArrowLeft, Loader2, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";

export type StudioLifecycleAction = "archive" | "unarchive" | "trash" | "restore" | "purge";

/** Panggil aksi siklus hidup laporan. Mengembalikan pesan galat atau null bila berhasil. */
export async function runStudioLifecycle(id: string, action: StudioLifecycleAction, apiBase = "/api/studio-data/reports"): Promise<string | null> {
  try {
    const res = await fetch(`${apiBase}/${encodeURIComponent(id)}/lifecycle`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    if (res.ok) return null;
    const body = await res.json().catch(() => ({}));
    return typeof body.error === "string" ? body.error : "Aksi gagal dijalankan. Coba lagi.";
  } catch {
    return "Koneksi bermasalah. Coba lagi.";
  }
}

const PRIMARY =
  "inline-flex min-h-[44px] items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[#0F4C3A] px-5 text-[14px] font-semibold text-white transition-colors hover:bg-[#15634D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/40 disabled:opacity-60 dark:bg-[#10B981] dark:text-[#04140E] dark:hover:bg-[#34D399]";
const SECONDARY =
  "inline-flex min-h-[44px] items-center justify-center gap-2 whitespace-nowrap rounded-full border border-[#E2EAE6] bg-white px-4 text-[14px] font-medium text-[#1F2A27] transition-colors hover:border-[#0F4C3A]/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/30 dark:border-[#1E332B] dark:bg-[#0F1D19] dark:text-[#E6EEEA]";

/** Dokumen (laporan Studio Data / Lembar Kerja) dibuka lewat URL langsung saat berada di Sampah. */
export function StudioTrashedState({ id, title, daysLeft, canRestore, apiBase }: { id: string; title: string; daysLeft: number; canRestore: boolean; apiBase?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function restore() {
    setBusy(true);
    setError(null);
    const err = await runStudioLifecycle(id, "restore", apiBase);
    if (err) {
      setError(err);
      setBusy(false);
      return;
    }
    router.refresh();
  }
  return (
    <div className="mx-auto max-w-xl rounded-2xl border border-[#E2EAE6] bg-white p-6 text-center sm:p-8 dark:border-[#1E332B] dark:bg-[#0F1D19]" data-studio-trashed="" role="status">
      <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#FEF3C7] text-[#B45309] dark:bg-[#3A270B] dark:text-[#FBBF24]">
        <Trash2 className="h-5 w-5" strokeWidth={1.75} aria-hidden />
      </span>
      <h2 className="mt-4 font-heading text-[18px] font-semibold text-[#111C18] dark:text-[#F1F5F3]">{title}</h2>
      <p className="mt-2 text-[14px] leading-relaxed text-[#4A5D56] dark:text-[#9DB0A8]" data-studio-trashed-days={daysLeft}>
        Dokumen ini berada di Sampah dan akan terhapus otomatis{" "}
        <span className="font-semibold text-[#92400E] dark:text-[#FBBF24]">{daysLeft === 0 ? "hari ini" : `dalam ${daysLeft} hari`}</span>. Pengeditan dikunci sampai
        dokumen dipulihkan.
      </p>
      {error && (
        <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-[13px] text-rose-700 dark:bg-rose-500/10 dark:text-rose-300" role="alert">
          {error}
        </p>
      )}
      <div className="mt-5 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-center">
        <Link href="/sampah" className={SECONDARY} data-studio-trashed-back="">
          <ArrowLeft className="h-4 w-4" aria-hidden /> Kembali ke Sampah &amp; Arsip
        </Link>
        {canRestore && (
          <button type="button" className={PRIMARY} onClick={restore} disabled={busy} data-studio-trashed-restore="">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <ArchiveRestore className="h-4 w-4" aria-hidden />} Pulihkan Dokumen
          </button>
        )}
      </div>
    </div>
  );
}

/** Banner halus di atas laporan yang sedang diarsipkan (mode baca saja). */
export function StudioArchivedBanner({ id, canUnarchive, apiBase }: { id: string; canUnarchive: boolean; apiBase?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function unarchive() {
    setBusy(true);
    setError(null);
    const err = await runStudioLifecycle(id, "unarchive", apiBase);
    if (err) {
      setError(err);
      setBusy(false);
      return;
    }
    router.refresh();
  }
  return (
    <div
      className="mb-4 flex flex-col gap-3 rounded-2xl border border-[#0F4C3A]/15 bg-[#EEF5F2] px-4 py-3 sm:flex-row sm:items-center sm:justify-between print:hidden dark:border-[#1E332B] dark:bg-[#0F1D19]"
      data-studio-archived-banner=""
      role="status"
    >
      <p className="flex items-start gap-2.5 text-[13.5px] leading-relaxed text-[#0F4C3A] dark:text-[#A7D7C5]">
        <Archive className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden />
        <span>
          Dokumen ini sedang diarsipkan — mode baca saja.
          {error && <span className="block text-rose-700 dark:text-rose-300">{error}</span>}
        </span>
      </p>
      {canUnarchive && (
        <button type="button" className={cn(SECONDARY, "shrink-0")} onClick={unarchive} disabled={busy} data-studio-unarchive="">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <ArchiveRestore className="h-4 w-4" aria-hidden />} Keluarkan dari Arsip
        </button>
      )}
    </div>
  );
}
