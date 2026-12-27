"use client";

import React, { useEffect, useState } from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Archive, BarChart3, FileStack, LayoutTemplate, Loader2, MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { BTN_PRIMARY, BTN_SECONDARY } from "@/components/studio-data/studio-ui";
import { runStudioLifecycle } from "@/components/studio-data/studio-lifecycle-ui";
import { TRASH_RETENTION_DAYS } from "@/lib/trash-retention-shared";

export interface ReportCard {
  id: string;
  title: string;
  description: string | null;
  updatedAt: string;
  authorName: string;
  pageCount: number;
  /** Boleh Arsipkan / Pindahkan ke Sampah (Super Admin, Admin Operasional, atau pembuat). */
  canManage: boolean;
}

type ListToast = { msg: string; tone: "ok" | "error"; undo?: { report: ReportCard; index: number; action: "archive" | "trash" } };

const fmt = (iso: string) => new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" }).format(new Date(iso));

export function ReportListClient({ initialReports, canEdit }: { initialReports: ReportCard[]; canEdit: boolean }) {
  const router = useRouter();
  const [reports, setReports] = useState(initialReports);
  const [busy, setBusy] = useState<"blank" | "cbdo" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<ListToast | null>(null);
  const [pending, setPending] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), toast.undo ? 7000 : 4000);
    return () => window.clearTimeout(t);
  }, [toast]);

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

  async function moveOut(report: ReportCard, action: "archive" | "trash") {
    const index = reports.findIndex((r) => r.id === report.id);
    setPending(report.id);
    const err = await runStudioLifecycle(report.id, action);
    setPending(null);
    if (err) {
      setToast({ msg: err, tone: "error" });
      return;
    }
    setReports((list) => list.filter((r) => r.id !== report.id));
    setToast({
      msg: action === "trash" ? `Dipindahkan ke Sampah (terhapus otomatis dalam ${TRASH_RETENTION_DAYS} hari)` : "Diarsipkan · aman permanen di Sampah & Arsip",
      tone: "ok",
      undo: { report, index, action },
    });
    router.refresh();
  }

  async function undo() {
    const u = toast?.undo;
    if (!u) return;
    setToast(null);
    const err = await runStudioLifecycle(u.report.id, u.action === "trash" ? "restore" : "unarchive");
    if (err) {
      setToast({ msg: err, tone: "error" });
      return;
    }
    setReports((list) => {
      if (list.some((r) => r.id === u.report.id)) return list;
      const next = [...list];
      next.splice(Math.min(u.index, next.length), 0, u.report);
      return next;
    });
    setToast({ msg: `"${u.report.title}" dikembalikan ke daftar aktif.`, tone: "ok" });
    router.refresh();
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
        <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-3" data-tour="studio-list">
          {reports.map((r) => (
            <article key={r.id} className="relative flex flex-col rounded-2xl border border-[#E2EAE6] bg-white p-5 shadow-[0_1px_2px_rgba(15,76,58,0.04)] hover:border-[#0F4C3A]/30 dark:border-[#1E332B] dark:bg-[#0F1D19]" data-studio-report-card={r.id} data-tour="studio-card">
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
                  <Link href={`/studio-data/${r.id}?mode=edit`} className={cn(BTN_SECONDARY, "h-11 w-11 px-0")} aria-label={`Edit ${r.title}`} data-studio-edit="">
                    <Pencil className="h-4 w-4" />
                  </Link>
                )}
                {r.canManage && <CardMenu report={r} busy={pending === r.id} onAction={(a) => moveOut(r, a)} />}
              </div>
            </article>
          ))}
        </div>
      )}

      {toast && (
        <div
          role="status"
          aria-live="polite"
          data-studio-list-toast={toast.tone}
          className={cn(
            "fixed inset-x-4 bottom-[calc(6.5rem+env(safe-area-inset-bottom))] z-[70] mx-auto flex max-w-md items-center gap-3 rounded-2xl px-4 py-3 text-[13.5px] font-medium shadow-xl md:bottom-8",
            toast.tone === "ok" ? "bg-[#111C18] text-white dark:bg-[#E6EEEA] dark:text-[#0B1714]" : "bg-rose-700 text-white"
          )}
        >
          <span className="min-w-0 flex-1">{toast.msg}</span>
          {toast.undo && (
            <button
              type="button"
              onClick={undo}
              className="-my-1 inline-flex min-h-[40px] shrink-0 items-center rounded-full px-3 text-[13.5px] font-semibold text-[#6EE7B7] hover:bg-white/10 dark:text-[#0F4C3A] dark:hover:bg-black/5"
              data-studio-undo=""
            >
              Urungkan
            </button>
          )}
        </div>
      )}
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
    <div className={cn("flex shrink-0 flex-col items-stretch gap-2.5 sm:flex-row sm:items-center", empty && "sm:justify-center")} data-studio-create-actions={variant} data-tour="studio-create">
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

/** Menu ⋯ kartu laporan: Arsipkan / Pindahkan ke Sampah. */
function CardMenu({ report, busy, onAction }: { report: ReportCard; busy: boolean; onAction: (a: "archive" | "trash") => void }) {
  const item =
    "flex min-h-[44px] cursor-pointer select-none items-center gap-2.5 rounded-xl px-3 text-[14px] font-medium outline-none transition-colors";
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button type="button" className={cn(BTN_SECONDARY, "h-11 w-11 min-w-[44px] px-0")} aria-label={`Aksi lain untuk ${report.title}`} disabled={busy} data-studio-card-menu="">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <MoreHorizontal className="h-4 w-4" />}
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={8}
          className="z-[60] min-w-[220px] rounded-2xl border border-[#E2EAE6] bg-white p-1.5 shadow-xl dark:border-[#1E332B] dark:bg-[#0F1D19]"
          data-studio-card-menu-content=""
        >
          <DropdownMenu.Item
            onSelect={() => onAction("archive")}
            className={cn(item, "text-[#111C18] data-[highlighted]:bg-[#EEF5F2] data-[highlighted]:text-[#0F4C3A] dark:text-[#E6EEEA] dark:data-[highlighted]:bg-[#13241E]")}
            data-studio-archive=""
          >
            <Archive className="h-4 w-4" strokeWidth={1.75} aria-hidden /> Arsipkan
          </DropdownMenu.Item>
          <DropdownMenu.Separator className="my-1 h-px bg-[#EDF2EF] dark:bg-[#1B2E27]" />
          <DropdownMenu.Item
            onSelect={() => onAction("trash")}
            className={cn(item, "text-[#B91C1C] data-[highlighted]:bg-rose-50 dark:text-rose-300 dark:data-[highlighted]:bg-rose-500/10")}
            data-studio-trash=""
          >
            <Trash2 className="h-4 w-4" strokeWidth={1.75} aria-hidden /> Pindahkan ke Sampah
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
