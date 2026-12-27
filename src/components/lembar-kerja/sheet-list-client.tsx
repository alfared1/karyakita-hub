"use client";

import React, { useEffect, useMemo, useState } from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Archive, Eye, Layers, LayoutTemplate, Loader2, Lock, MoreHorizontal, Plus, Table2, Trash2, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { runStudioLifecycle } from "@/components/studio-data/studio-lifecycle-ui";
import { SHEET_DIVISIONS, sheetAccessLabel, sheetDivisionLabel } from "@/lib/sheet-access";
import { SHEET_TEMPLATE_CARDS } from "@/lib/sheet-templates";
import { TRASH_RETENTION_DAYS } from "@/lib/trash-retention-shared";

export interface SheetCardData {
  id: string;
  title: string;
  description: string | null;
  division: string;
  accessMode: string;
  ownerName: string;
  updatedAt: string;
  tabCount: number;
  permission: "NONE" | "VIEW" | "EDIT";
  canManage: boolean;
}

type ListToast = { msg: string; tone: "ok" | "error"; undo?: { sheet: SheetCardData; index: number; action: "archive" | "trash" } };
type Busy = "blank" | "cmo" | "cbdo" | "cfo" | null;

const API = "/api/lembar-kerja";
const fmt = (iso: string) => new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" }).format(new Date(iso));

const PRIMARY =
  "inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[#0F4C3A] px-5 text-[14px] font-semibold text-white shadow-sm transition-colors hover:bg-[#15634D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/40 disabled:opacity-60 dark:bg-[#10B981] dark:text-[#04140E] dark:hover:bg-[#34D399]";
const SECONDARY =
  "inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-full border border-[#E2EAE6] bg-white px-4 text-[14px] font-medium text-[#1F2A27] transition-colors hover:border-[#0F4C3A]/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/30 disabled:opacity-60 dark:border-[#1E332B] dark:bg-[#0F1D19] dark:text-[#E6EEEA]";

export function DivisionBadge({ division }: { division: string }) {
  return (
    <span className="inline-flex items-center rounded-full bg-[#EEF5F2] px-2.5 py-1 text-[11.5px] font-semibold text-[#0F4C3A] dark:bg-[#13241E] dark:text-[#A7D7C5]" data-sheet-division-badge={division}>
      {sheetDivisionLabel(division)}
    </span>
  );
}

export function AccessBadge({ mode }: { mode: string }) {
  const Icon = mode === "ROLE_RESTRICTED" ? Lock : mode === "TEAM_EDIT" ? Users : Eye;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] font-semibold",
        mode === "ROLE_RESTRICTED" ? "bg-[#FEF3C7] text-[#92400E] dark:bg-[#3A270B] dark:text-[#FBBF24]" : "bg-[#F1F5F3] text-[#2D3B36] dark:bg-[#16241F] dark:text-[#C9D6D0]"
      )}
      data-sheet-access-badge={mode}
    >
      <Icon className="h-3 w-3" strokeWidth={2} aria-hidden />
      {sheetAccessLabel(mode)}
    </span>
  );
}

export function SheetListClient({ initialSheets, canUseFinance }: { initialSheets: SheetCardData[]; canUseFinance: boolean }) {
  const router = useRouter();
  const [sheets, setSheets] = useState(initialSheets);
  const [division, setDivision] = useState<string>("ALL");
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<ListToast | null>(null);
  const [pending, setPending] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), toast.undo ? 7000 : 4000);
    return () => window.clearTimeout(t);
  }, [toast]);

  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of sheets) m.set(s.division, (m.get(s.division) ?? 0) + 1);
    return m;
  }, [sheets]);
  const shown = division === "ALL" ? sheets : sheets.filter((s) => s.division === division);
  const templates = SHEET_TEMPLATE_CARDS.filter((t) => t.kind !== "cfo" || canUseFinance);

  async function create(template: Exclude<Busy, null>) {
    setBusy(template);
    setError(null);
    try {
      const div = template === "blank" && division !== "ALL" && (division !== "KEUANGAN" || canUseFinance) ? division : undefined;
      const res = await fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ template, ...(div ? { division: div } : {}) }) });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body.error ?? "Lembar Kerja gagal dibuat.");
        setBusy(null);
        return;
      }
      router.push(`/lembar-kerja/${body.id}`);
    } catch {
      setError("Koneksi bermasalah. Coba lagi.");
      setBusy(null);
    }
  }

  async function moveOut(sheet: SheetCardData, action: "archive" | "trash") {
    const index = sheets.findIndex((s) => s.id === sheet.id);
    setPending(sheet.id);
    const err = await runStudioLifecycle(sheet.id, action, API);
    setPending(null);
    if (err) {
      setToast({ msg: err, tone: "error" });
      return;
    }
    setSheets((list) => list.filter((s) => s.id !== sheet.id));
    setToast({
      msg: action === "trash" ? `Dipindahkan ke Sampah (terhapus otomatis dalam ${TRASH_RETENTION_DAYS} hari)` : "Diarsipkan · aman permanen di Sampah & Arsip",
      tone: "ok",
      undo: { sheet, index, action },
    });
    router.refresh();
  }

  async function undo() {
    const u = toast?.undo;
    if (!u) return;
    setToast(null);
    const err = await runStudioLifecycle(u.sheet.id, u.action === "trash" ? "restore" : "unarchive", API);
    if (err) {
      setToast({ msg: err, tone: "error" });
      return;
    }
    setSheets((list) => {
      if (list.some((s) => s.id === u.sheet.id)) return list;
      const next = [...list];
      next.splice(Math.min(u.index, next.length), 0, u.sheet);
      return next;
    });
    setToast({ msg: `"${u.sheet.title}" dikembalikan ke daftar aktif.`, tone: "ok" });
    router.refresh();
  }

  return (
    <div className="space-y-6" data-sheet-list="">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="min-w-0 max-w-xl">
          <h2 className="font-heading text-[22px] font-bold tracking-[-0.02em] text-[#111C18] dark:text-[#F1F5F3]">Lembar Kerja</h2>
          <p className="mt-1 text-[14px] text-[#4A5D56] dark:text-[#9DB0A8]">
            Spreadsheet kolaboratif tim dengan rumus, checkbox, dropdown, dan Smart Chip anggota. Setiap tab bisa langsung dipakai sebagai sumber data di Studio Data.
          </p>
        </div>
        <button type="button" className={cn(PRIMARY, "w-full md:w-auto")} onClick={() => create("blank")} disabled={busy !== null} data-sheet-create-blank="" data-tour="lembar-create">
          {busy === "blank" ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Plus className="h-4 w-4" aria-hidden />}
          Lembar Kerja Kosong
        </button>
      </div>

      {error && (
        <p className="rounded-2xl bg-rose-50 px-4 py-3 text-[13.5px] text-rose-700 dark:bg-rose-500/10 dark:text-rose-300" role="alert" data-sheet-list-error="">
          {error}
        </p>
      )}

      <section aria-labelledby="sheet-templates-title" className="space-y-3" data-sheet-templates="" data-tour="lembar-templates">
        <h3 id="sheet-templates-title" className="flex items-center gap-2 text-[13px] font-semibold uppercase tracking-wide text-[#4A5D56] dark:text-[#9DB0A8]">
          <LayoutTemplate className="h-4 w-4" strokeWidth={1.75} aria-hidden /> Template Siap Pakai (1-Klik)
        </h3>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {templates.map((t) => (
            <article key={t.kind} className="flex flex-col rounded-2xl border border-[#E2EAE6] bg-white p-4 dark:border-[#1E332B] dark:bg-[#0F1D19]" data-sheet-template={t.kind}>
              <div className="flex flex-wrap items-center gap-1.5">
                <DivisionBadge division={t.division} />
                <AccessBadge mode={t.access} />
              </div>
              <h4 className="mt-2.5 font-heading text-[15.5px] font-semibold text-[#111C18] dark:text-[#F1F5F3]">{t.title}</h4>
              <p className="mt-1 flex-1 text-[13px] leading-relaxed text-[#4A5D56] dark:text-[#9DB0A8]">{t.description}</p>
              <button type="button" className={cn(SECONDARY, "mt-3 w-full")} onClick={() => create(t.kind)} disabled={busy !== null} data-sheet-template-use={t.kind}>
                {busy === t.kind ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Table2 className="h-4 w-4" strokeWidth={1.75} aria-hidden />}
                Gunakan Template
              </button>
            </article>
          ))}
        </div>
      </section>

      <section aria-labelledby="sheet-list-title" className="space-y-3">
        <h3 id="sheet-list-title" className="sr-only">
          Daftar Lembar Kerja
        </h3>
        <div className="no-scrollbar -mx-1 flex items-center gap-2 overflow-x-auto whitespace-nowrap px-1 pb-1" role="tablist" aria-label="Filter divisi" data-sheet-division-filters="" data-tour="lembar-filters">
          {[{ key: "ALL", label: "Semua" }, ...SHEET_DIVISIONS].map((d) => {
            const n = d.key === "ALL" ? sheets.length : counts.get(d.key) ?? 0;
            const active = division === d.key;
            return (
              <button
                key={d.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setDivision(d.key)}
                className={cn(
                  "inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border px-4 text-[13.5px] font-medium transition-colors",
                  active ? "border-[#0F4C3A] bg-[#0F4C3A] text-white dark:border-[#10B981] dark:bg-[#10B981] dark:text-[#04140E]" : "border-[#E2EAE6] bg-white text-[#2D3B36] hover:border-[#0F4C3A]/40 dark:border-[#1E332B] dark:bg-[#0F1D19] dark:text-[#C9D6D0]"
                )}
                data-sheet-division-filter={d.key}
              >
                {d.label}
                <span className={cn("tabular-nums", active ? "opacity-90" : "text-[#4A5D56] dark:text-[#9DB0A8]")}>({n})</span>
              </button>
            );
          })}
        </div>

        {shown.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-[#B9CCC3] bg-white px-6 py-10 text-center dark:border-[#2A4238] dark:bg-[#0F1D19]" data-sheet-list-empty="">
            <Table2 className="h-6 w-6 text-[#0F4C3A] dark:text-[#6EE7B7]" strokeWidth={1.75} aria-hidden />
            <p className="text-[15px] font-semibold text-[#111C18] dark:text-[#F1F5F3]">{sheets.length === 0 ? "Belum ada Lembar Kerja" : "Belum ada Lembar Kerja di divisi ini"}</p>
            <p className="max-w-md text-[13.5px] text-[#4A5D56] dark:text-[#9DB0A8]">Mulai dari template di atas atau buat Lembar Kerja kosong.</p>
          </div>
        ) : (
          <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-3" data-tour="lembar-list">
            {shown.map((s) => (
              <article key={s.id} className="flex flex-col rounded-2xl border border-[#E2EAE6] bg-white p-5 shadow-[0_1px_2px_rgba(15,76,58,0.04)] hover:border-[#0F4C3A]/30 dark:border-[#1E332B] dark:bg-[#0F1D19]" data-sheet-card={s.id}>
                <div className="flex flex-wrap items-center gap-1.5">
                  <DivisionBadge division={s.division} />
                  <AccessBadge mode={s.accessMode} />
                  {s.permission === "VIEW" && (
                    <span className="inline-flex items-center rounded-full border border-[#E2EAE6] px-2.5 py-1 text-[11.5px] font-medium text-[#4A5D56] dark:border-[#1E332B] dark:text-[#9DB0A8]" data-sheet-view-only="">
                      Lihat Saja
                    </span>
                  )}
                </div>
                <h3 className="mt-2.5 font-heading text-[16px] font-semibold text-[#111C18] dark:text-[#F1F5F3]">{s.title}</h3>
                {s.description && <p className="mt-1 line-clamp-2 text-[13px] text-[#4A5D56] dark:text-[#9DB0A8]">{s.description}</p>}
                <dl className="mt-3 grid grid-cols-2 gap-y-1 text-[12.5px] text-[#4A5D56] dark:text-[#9DB0A8]">
                  <dt>Pembuat</dt>
                  <dd className="text-right font-medium text-[#111C18] dark:text-[#E6EEEA]">{s.ownerName}</dd>
                  <dt>Tab</dt>
                  <dd className="text-right font-medium tabular-nums text-[#111C18] dark:text-[#E6EEEA]">
                    <Layers className="mr-1 inline h-3.5 w-3.5" aria-hidden />
                    {s.tabCount}
                  </dd>
                  <dt>Diperbarui</dt>
                  <dd className="text-right tabular-nums">{fmt(s.updatedAt)}</dd>
                </dl>
                <div className="mt-4 flex items-center gap-2 border-t border-[#EDF2EF] pt-3 dark:border-[#1B2E27]">
                  <Link href={`/lembar-kerja/${s.id}`} className={cn(PRIMARY, "flex-1")} data-sheet-open="">
                    Buka
                  </Link>
                  {s.canManage && <CardMenu sheet={s} busy={pending === s.id} onAction={(a) => moveOut(s, a)} />}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {toast && (
        <div
          role="status"
          aria-live="polite"
          data-sheet-list-toast={toast.tone}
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
              data-sheet-undo=""
            >
              Urungkan
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function CardMenu({ sheet, busy, onAction }: { sheet: SheetCardData; busy: boolean; onAction: (a: "archive" | "trash") => void }) {
  const item = "flex min-h-[44px] cursor-pointer select-none items-center gap-2.5 rounded-xl px-3 text-[14px] font-medium outline-none transition-colors";
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button type="button" className={cn(SECONDARY, "w-11 min-w-[44px] px-0")} aria-label={`Aksi lain untuk ${sheet.title}`} disabled={busy} data-sheet-card-menu="">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <MoreHorizontal className="h-4 w-4" />}
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={8} className="z-[60] min-w-[220px] rounded-2xl border border-[#E2EAE6] bg-white p-1.5 shadow-xl dark:border-[#1E332B] dark:bg-[#0F1D19]" data-sheet-card-menu-content="">
          <DropdownMenu.Item
            onSelect={() => onAction("archive")}
            className={cn(item, "text-[#111C18] data-[highlighted]:bg-[#EEF5F2] data-[highlighted]:text-[#0F4C3A] dark:text-[#E6EEEA] dark:data-[highlighted]:bg-[#13241E]")}
            data-sheet-archive=""
          >
            <Archive className="h-4 w-4" strokeWidth={1.75} aria-hidden /> Arsipkan
          </DropdownMenu.Item>
          <DropdownMenu.Separator className="my-1 h-px bg-[#EDF2EF] dark:bg-[#1B2E27]" />
          <DropdownMenu.Item onSelect={() => onAction("trash")} className={cn(item, "text-[#B91C1C] data-[highlighted]:bg-rose-50 dark:text-rose-300 dark:data-[highlighted]:bg-rose-500/10")} data-sheet-trash="">
            <Trash2 className="h-4 w-4" strokeWidth={1.75} aria-hidden /> Pindahkan ke Sampah
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
