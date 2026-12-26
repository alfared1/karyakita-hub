"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BarChart3, FileStack, LayoutTemplate, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { BTN_PRIMARY, BTN_SECONDARY } from "@/components/studio-data/studio-ui";

export interface ReportCard {
  id: string;
  title: string;
  description: string | null;
  updatedAt: string;
  authorName: string;
  pageCount: number;
}

const fmt = (iso: string) => new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" }).format(new Date(iso));

export function ReportListClient({ initialReports, canEdit }: { initialReports: ReportCard[]; canEdit: boolean }) {
  const router = useRouter();
  const [reports, setReports] = useState(initialReports);
  const [busy, setBusy] = useState<"blank" | "cbdo" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<ReportCard | null>(null);
  const [deleting, setDeleting] = useState(false);

  async function create(template: "blank" | "cbdo") {
    setBusy(template);
    setError(null);
    try {
      const res = await fetch("/api/studio-data/reports", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ template }) });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body.error ?? "Laporan gagal dibuat.");
        setBusy(null);
        return;
      }
      router.push(`/studio-data/${body.id}?mode=${template === "blank" ? "edit" : "view"}`);
    } catch {
      setError("Koneksi bermasalah. Coba lagi.");
      setBusy(null);
    }
  }

  async function confirmDelete() {
    if (!toDelete) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/studio-data/reports/${toDelete.id}`, { method: "DELETE" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) setError(body.error ?? "Laporan gagal dihapus.");
      else setReports((r) => r.filter((x) => x.id !== toDelete.id));
      setToDelete(null);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-5" data-studio-list="">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="min-w-0 max-w-xl">
          <h2 className="font-heading text-[22px] font-bold tracking-[-0.02em] text-[#111C18] dark:text-[#F1F5F3]">Studio Data</h2>
          <p className="mt-1 text-[14px] text-[#4A5D56] dark:text-[#9DB0A8]">
            Susun laporan analitik dari Prospek Klien, Papan Tugas, Keuangan, atau CSV, lalu jelajahi bersama tim dengan filter interaktif.
          </p>
        </div>
        {canEdit && (
          // Saat belum ada laporan, tombol yang sama sudah ada di empty state; di mobile cukup satu pasang.
          <div className={cn(reports.length === 0 && "hidden sm:block")}>
            <CreateActions busy={busy} onCreate={create} />
          </div>
        )}
      </div>

      {error && (
        <p className="rounded-2xl bg-rose-50 px-4 py-3 text-[13.5px] text-rose-700 dark:bg-rose-500/10 dark:text-rose-300" role="alert">
          {error}
        </p>
      )}

      {reports.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-[#B9CCC3] bg-white px-6 py-12 text-center dark:border-[#2A4238] dark:bg-[#0F1D19]" data-studio-list-empty="">
          <BarChart3 className="h-6 w-6 text-[#0F4C3A] dark:text-[#6EE7B7]" strokeWidth={1.75} aria-hidden />
          <p className="text-[15px] font-semibold text-[#111C18] dark:text-[#F1F5F3]">Belum ada laporan</p>
          <p className="max-w-md text-[13.5px] text-[#4A5D56] dark:text-[#9DB0A8]">
            {canEdit ? "Mulai dari Template Pipeline CBDO untuk laporan siap pakai, atau buat laporan kosong." : "Laporan dari CBDO dan admin akan muncul di sini."}
          </p>
          {canEdit && (
            <div className="mt-1 w-full sm:w-auto">
              <CreateActions busy={busy} onCreate={create} variant="empty" />
            </div>
          )}
        </div>
      ) : (
        <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
          {reports.map((r) => (
            <article key={r.id} className="relative flex flex-col rounded-2xl border border-[#E2EAE6] bg-white p-5 shadow-[0_1px_2px_rgba(15,76,58,0.04)] hover:border-[#0F4C3A]/30 dark:border-[#1E332B] dark:bg-[#0F1D19]" data-studio-report-card={r.id}>
              <h3 className="font-heading text-[16px] font-semibold text-[#111C18] dark:text-[#F1F5F3]">{r.title}</h3>
              {r.description && <p className="mt-1 line-clamp-2 text-[13px] text-[#4A5D56] dark:text-[#9DB0A8]">{r.description}</p>}
              <dl className="mt-3 grid grid-cols-2 gap-y-1 text-[12.5px] text-[#4A5D56] dark:text-[#9DB0A8]">
                <dt>Pembuat</dt>
                <dd className="text-right font-medium text-[#111C18] dark:text-[#E6EEEA]">{r.authorName}</dd>
                <dt>Halaman</dt>
                <dd className="text-right font-medium tabular-nums text-[#111C18] dark:text-[#E6EEEA]">
                  <FileStack className="mr-1 inline h-3.5 w-3.5" aria-hidden />
                  {r.pageCount}
                </dd>
                <dt>Diperbarui</dt>
                <dd className="text-right tabular-nums">{fmt(r.updatedAt)}</dd>
              </dl>
              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#EDF2EF] pt-3 dark:border-[#1B2E27]">
                <Link href={`/studio-data/${r.id}`} className={cn(BTN_PRIMARY, "flex-1")} data-studio-open="">
                  Buka
                </Link>
                {canEdit && (
                  <>
                    <Link href={`/studio-data/${r.id}?mode=edit`} className={cn(BTN_SECONDARY, "h-11 w-11 px-0")} aria-label={`Edit ${r.title}`} data-studio-edit="">
                      <Pencil className="h-4 w-4" />
                    </Link>
                    <button type="button" className={cn(BTN_SECONDARY, "h-11 w-11 px-0 text-[#B91C1C] dark:text-rose-300")} aria-label={`Hapus ${r.title}`} onClick={() => setToDelete(r)} data-studio-delete="">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      <Dialog open={toDelete !== null} onOpenChange={(o) => !o && !deleting && setToDelete(null)}>
        <DialogContent className="max-w-md" data-studio-delete-dialog="">
          <DialogHeader>
            <DialogTitle>Hapus laporan?</DialogTitle>
            <DialogDescription>
              Laporan &ldquo;{toDelete?.title}&rdquo; akan dihapus dari Studio Data. Sumber data dan data asli di Hub tidak terpengaruh.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" className={BTN_SECONDARY} onClick={() => setToDelete(null)} disabled={deleting}>
              Batal
            </button>
            <button type="button" className={cn(BTN_PRIMARY, "bg-[#B91C1C] hover:bg-[#991B1B] dark:bg-rose-500 dark:text-white dark:hover:bg-rose-600")} onClick={confirmDelete} disabled={deleting} data-studio-delete-confirm="">
              Hapus Laporan
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

const CREATE_SECONDARY =
  "inline-flex h-11 w-full items-center justify-center gap-2 whitespace-nowrap rounded-full border border-[#E2EAE6] bg-white px-4 text-[14px] font-medium text-[#1F2A27] shadow-[0_1px_2px_rgba(15,76,58,0.05)] transition-colors hover:bg-[#F8FAF9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/30 disabled:opacity-50 sm:w-auto dark:border-[#1E332B] dark:bg-[#0F1D19] dark:text-[#E6EEEA] dark:hover:bg-[#13241E]";
const CREATE_PRIMARY =
  "inline-flex h-11 w-full items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[#0F4C3A] px-5 text-[14px] font-semibold text-white shadow-sm transition-colors hover:bg-[#15634D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/40 disabled:opacity-50 sm:w-auto dark:bg-[#10B981] dark:text-[#04140E] dark:hover:bg-[#34D399]";

/** Pasangan tombol buat laporan (header & empty state). Label ringkas, selalu 1 baris. */
function CreateActions({ busy, onCreate, variant = "header" }: { busy: "blank" | "cbdo" | null; onCreate: (t: "blank" | "cbdo") => void; variant?: "header" | "empty" }) {
  const empty = variant === "empty";
  return (
    <div className={cn("flex shrink-0 flex-col items-stretch gap-2.5 sm:flex-row sm:items-center", empty && "sm:justify-center")} data-studio-create-actions={variant}>
      <button
        type="button"
        className={CREATE_SECONDARY}
        onClick={() => onCreate("blank")}
        disabled={busy !== null}
        {...(empty ? { "data-studio-empty-create-blank": "" } : { "data-studio-create-blank": "" })}
      >
        {busy === "blank" ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden /> : <Plus className="h-4 w-4 shrink-0" aria-hidden />}
        Laporan Kosong
      </button>
      <button
        type="button"
        className={cn(CREATE_PRIMARY, "order-first sm:order-none")}
        onClick={() => onCreate("cbdo")}
        disabled={busy !== null}
        {...(empty ? { "data-studio-empty-create-cbdo": "" } : { "data-studio-create-cbdo": "" })}
      >
        {busy === "cbdo" ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden /> : <LayoutTemplate className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden />}
        Template Pipeline CBDO
      </button>
    </div>
  );
}
