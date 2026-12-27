"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight, CalendarClock, CheckCircle2, ChevronRight, ClipboardCopy, Database, FileSpreadsheet, HandCoins, KeyRound, Printer, ReceiptText, Tags, TriangleAlert } from "lucide-react";
import type { FinanceCategory, FinanceTxnType } from "@prisma/client";
import { MobileSheet } from "@/components/shared/mobile-sheet";
import { cn } from "@/lib/utils";
import { aggregateLeases, computeSyirkah, defaultFounderWeights, rp, summarize, wibStamp, type SyirkahMode } from "@/lib/finance-ledger";
import { buildXlsx, toTsv } from "@/lib/xlsx-writer";
import { PrintLetterhead, UnderlineTabs } from "@/components/finance-report/report-ui";
import { SHEETS, type BinTarget, type LeaseItem, type SheetId, type TxnItem } from "@/components/spreadsheets/types";
import { SheetTrash } from "@/components/spreadsheets/sheet-trash";
import { BinDeleteDialog, binCode, runBinAction } from "@/components/spreadsheets/bin-shared";
import { SheetTransactions, EMPTY_FILTERS, filterTxns, type TxnFilters } from "@/components/spreadsheets/sheet-transactions";
import { SheetCashflow, SheetSyirkah, modeLabel } from "@/components/spreadsheets/sheet-analysis";
import { SheetLeases } from "@/components/spreadsheets/sheet-leases";
import { SheetCatalog } from "@/components/spreadsheets/sheet-catalog";
import { SheetApprovals } from "@/components/spreadsheets/sheet-approvals";
import type { SubmissionDTO } from "@/components/finance-submissions/submission-ui";
import type { CatalogCost } from "@/lib/finance-catalog";
import { SHEET_TITLE, cashflowSheet, catalogSheet, leasesSheet, syirkahSheet, transactionsSheet } from "@/components/spreadsheets/sheet-data";

const WEIGHTS_KEY = "kk_syirkah_weights_v1";
const NO_SUBMISSIONS: SubmissionDTO[] = [];
const NO_COSTS: CatalogCost[] = [];
const QUICK: { id: SheetId; label: string; icon: React.ElementType }[] = [
  { id: "transaksi", label: "Transaksi", icon: ReceiptText },
  { id: "syirkah", label: "Bagi Hasil", icon: HandCoins },
  { id: "sewa", label: "Sewa", icon: CalendarClock },
  { id: "harga", label: "Harga", icon: Tags },
];
const ACTION = "inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-[11px] px-3 text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/40";
/** Mobile: tombol ekspor simetris penuh (h-11, rounded-2xl); desktop kembali ke ukuran ACTION. */
const EXPORT_BTN = "max-md:h-11 max-md:w-full max-md:justify-center max-md:rounded-2xl max-md:text-sm";

function upsert<T extends { id: string }>(list: T[], item: T, sort: (a: T, b: T) => number) {
  const next = list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item];
  return next.sort(sort);
}
const byTxn = (a: TxnItem, b: TxnItem) => a.date.localeCompare(b.date) || a.transactionCode.localeCompare(b.transactionCode);
const byLease = (a: LeaseItem, b: LeaseItem) => a.contractCode.localeCompare(b.contractCode);

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  }
}

export function SpreadsheetsClient({
  initialTransactions,
  initialLeases,
  initialBinCount = 0,
  canPurge = false,
  initialSubmissions = NO_SUBMISSIONS,
  currentUserId = "",
  currentUserRole,
  initialSheet = "transaksi",
  catalogCosts = NO_COSTS,
}: {
  initialTransactions: TxnItem[];
  initialLeases: LeaseItem[];
  /** Jumlah item di Sampah untuk badge tab. */
  initialBinCount?: number;
  /** Hapus Permanen hanya dirender untuk SUPER_ADMIN. */
  canPurge?: boolean;
  /** Antrean Maker-Checker (tab Persetujuan Kas). */
  initialSubmissions?: SubmissionDTO[];
  currentUserId?: string;
  /** Peran pengguna (SUPER_ADMIN boleh memverifikasi pengajuan sendiri). */
  currentUserRole?: string;
  /** Tab awal dari ?tab= (mis. redirect /keuangan → persetujuan). */
  initialSheet?: SheetId;
  /** HPP & margin internal per paket (dari server; khusus CEO/CFO). */
  catalogCosts?: CatalogCost[];
}) {
  // Berisi baris aktif + Arsip (Sampah tidak pernah dikirim). Rumus & daftar harian memakai baris aktif saja.
  const [allTxns, setTxns] = useState(initialTransactions);
  const [allLeases, setLeases] = useState(initialLeases);
  const txns = useMemo(() => allTxns.filter((t) => !t.archivedAt && !t.deletedAt), [allTxns]);
  const leases = useMemo(() => allLeases.filter((l) => !l.archivedAt && !l.deletedAt), [allLeases]);
  const archivedTxnCount = allTxns.length - txns.length;
  const [includeArchived, setIncludeArchived] = useState(false);
  const [binCount, setBinCount] = useState(initialBinCount);
  const [binTarget, setBinTarget] = useState<BinTarget | null>(null);
  const [archivingId, setArchivingId] = useState<string | null>(null);
  const [sheet, setSheet] = useState<SheetId>(initialSheet);
  const [submissions, setSubmissions] = useState<SubmissionDTO[]>(initialSubmissions);
  const pendingSubmissions = submissions.filter((s) => s.status === "PENDING").length;
  useEffect(() => setSubmissions(initialSubmissions), [initialSubmissions]);
  const [filters, setFilters] = useState<TxnFilters>(EMPTY_FILTERS);
  const [toast, setToast] = useState<{ msg: string; tone: "ok" | "error" } | null>(null);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [mode, setMode] = useState<SyirkahMode>("auto");
  const [weights, setWeights] = useState<number[]>(defaultFounderWeights);
  const [draftSeed, setDraftSeed] = useState<null | { description: string; category: FinanceCategory; amountIdr: string; type: "PEMASUKAN" }>(null);

  useEffect(() => {
    try {
      const raw = JSON.parse(localStorage.getItem(WEIGHTS_KEY) ?? "null");
      if (Array.isArray(raw) && raw.length === 7 && raw.every((n) => Number.isFinite(n) && n >= 0)) setWeights(raw);
    } catch {
      /* bobot tersimpan rusak: pakai 1/7 */
    }
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), toast.tone === "error" ? 5000 : 3200);
    return () => window.clearTimeout(id);
  }, [toast]);

  const notify = useCallback((msg: string, tone: "ok" | "error" = "ok") => setToast({ msg, tone }), []);
  const clearSeed = useCallback(() => setDraftSeed(null), []);
  const [quickOpen, setQuickOpen] = useState(false);
  const [txnRequest, setTxnRequest] = useState<null | { type: FinanceTxnType }>(null);
  const [leaseRequest, setLeaseRequest] = useState(false);
  const clearTxnRequest = useCallback(() => setTxnRequest(null), []);
  const clearLeaseRequest = useCallback(() => setLeaseRequest(false), []);

  function quick(action: "in" | "out" | "lease") {
    setQuickOpen(false);
    if (action === "lease") {
      setSheet("sewa");
      setLeaseRequest(true);
    } else {
      setSheet("transaksi");
      setTxnRequest({ type: action === "in" ? "PEMASUKAN" : "PENGELUARAN" });
    }
  }

  const onTxn = useCallback((t: TxnItem) => {
    setTxns((list) => upsert(list, t, byTxn));
    setSavedAt(t.updatedAt);
  }, []);
  const onLease = useCallback((l: LeaseItem) => {
    setLeases((list) => upsert(list, l, byLease));
    setSavedAt(l.updatedAt);
  }, []);

  /* ── Sampah & Arsip ── */
  const onBinned = useCallback((t: BinTarget) => {
    if (t.kind === "txn") setTxns((list) => list.filter((x) => x.id !== t.item.id));
    else setLeases((list) => list.filter((x) => x.id !== t.item.id));
    setBinCount((n) => n + 1);
  }, []);

  async function archive(t: BinTarget) {
    setArchivingId(t.item.id);
    const r = await runBinAction(t.kind, t.item.id, "ARCHIVE");
    setArchivingId(null);
    if (!r.ok) {
      notify(r.error, "error");
      return;
    }
    if (r.kind === "txn") onTxn(r.item);
    else onLease(r.item);
    notify(`${r.message} Buka tab Sampah & Arsip untuk mengembalikannya.`);
  }

  const onRestored = useCallback(
    (r: BinTarget) => {
      if (r.kind === "txn") onTxn(r.item);
      else onLease(r.item);
    },
    [onTxn, onLease]
  );

  function setWeight(i: number, bp: number) {
    setWeights((w) => {
      const next = w.map((v, j) => (j === i ? Math.max(0, Math.min(10_000, bp)) : v));
      localStorage.setItem(WEIGHTS_KEY, JSON.stringify(next));
      return next;
    });
  }
  function resetWeights() {
    localStorage.removeItem(WEIGHTS_KEY);
    setWeights(defaultFounderWeights());
  }

  const summary = useMemo(() => summarize(txns), [txns]);
  const weightTotal = weights.reduce((a, b) => a + b, 0);
  // Bobot yang belum genap 100% tidak dipakai: hasil tetap memakai porsi dasar 1/7 sampai valid.
  const syirkah = useMemo(
    () => computeSyirkah(summary.kpi.profit, summary.cash, mode, weightTotal === 10_000 ? weights : defaultFounderWeights()),
    [summary, mode, weights, weightTotal]
  );
  const displayed = useMemo(
    () => (weightTotal === 10_000 ? syirkah : { ...syirkah, founders: syirkah.founders.map((f, i) => ({ ...f, weight: weights[i] ?? 0 })) }),
    [syirkah, weights, weightTotal]
  );

  const cashflowRows = includeArchived ? allTxns : txns;
  const buildSheet = (id: SheetId) =>
    id === "transaksi" ? transactionsSheet(txns) : id === "aruskas" ? cashflowSheet(cashflowRows) : id === "syirkah" ? syirkahSheet(syirkah, modeLabel(mode)) : id === "sewa" ? leasesSheet(leases) : catalogSheet(catalogCosts);

  const noCopy = sheet === "sampah" || sheet === "persetujuan";
  async function copyActive() {
    if (noCopy) return;
    const ok = await copyText(toTsv(buildSheet(sheet)));
    notify(ok ? "Tab tersalin! Tekan Ctrl+V langsung di Google Sheets." : "Clipboard tidak diizinkan browser. Coba lagi dari tombol yang sama.", ok ? "ok" : "error");
  }

  function downloadXlsx() {
    const blob = buildXlsx([transactionsSheet(txns), cashflowSheet(txns), syirkahSheet(syirkah, modeLabel(mode)), leasesSheet(leases), catalogSheet(catalogCosts)]);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Pembukuan-Resmi-KaryaKita-2026-${new Date().toISOString().slice(0, 10)}.xlsx`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    notify("Workbook 5 sheet berhasil diunduh.");
  }

  // Status bar ala spreadsheet: mengikuti sheet & filter yang aktif.
  const status = (() => {
    if (sheet === "sewa") {
      const a = aggregateLeases(leases);
      return { rows: `${leases.length} kontrak`, sum: `MRR ${rp(a.mrr)}` };
    }
    if (sheet === "sampah") return { rows: `${binCount} item di Sampah`, sum: "Sampah & Arsip tidak dihitung dalam rumus" };
    if (sheet === "persetujuan") return { rows: `${pendingSubmissions} pengajuan menunggu`, sum: "Pengajuan baru dihitung setelah disetujui & tercatat" };
    const scoped = sheet === "transaksi" ? filterTxns(txns, filters) : sheet === "aruskas" ? cashflowRows : txns;
    const active = scoped.filter((t) => t.status !== "DIBATALKAN");
    const sum = active.reduce((s, t) => s + t.amountIdr, 0);
    const net = active.reduce((s, t) => s + (t.type === "PEMASUKAN" ? t.amountIdr : -t.amountIdr), 0);
    return { rows: `${active.length} baris aktif${scoped.length !== active.length ? ` · ${scoped.length - active.length} dibatalkan` : ""}`, sum: `SUM ${rp(sum)} · Neto ${rp(net)}` };
  })();

  return (
    <div className="space-y-4 pb-12 md:pb-40" data-spreadsheets="">
      <style>{`@media print { @page { size: A4 landscape; margin: 10mm; } body { background: #fff !important; } }`}</style>
      <PrintLetterhead title={`Spreadsheets Keuangan & Operasional 2026 · ${SHEET_TITLE[sheet]}`} subtitle={`Dicetak ${wibStamp(new Date())} · Dokumen internal CEO & CFO`} />

      {/* Mobile: Quick Action Grid 4 kolom (kanvas mengalir di bawah Top Bar kaca) */}
      <div className="md:hidden print:hidden" data-quick-grid="" data-tour="pembukuan-quick">
        <nav aria-label="Pintasan pembukuan" className="grid grid-cols-4 gap-2 rounded-2xl border border-[#0F4C3A]/10 bg-white p-3 shadow-sm">
          {QUICK.map((q) => {
            const Icon = q.icon;
            const on = sheet === q.id;
            return (
              <button key={q.id} type="button" onClick={() => setSheet(q.id)} aria-current={on ? "true" : undefined} data-quick={q.id} className="flex flex-col items-center gap-1.5 rounded-xl py-1 transition active:scale-95">
                <span className={cn("flex h-11 w-11 items-center justify-center rounded-2xl transition-colors", on ? "bg-[#0F4C3A] text-white" : "bg-[#EEF5F2] text-[#0F4C3A]")}>
                  <Icon className="h-5 w-5" strokeWidth={1.9} />
                </span>
                <span className={cn("text-[11.5px] leading-none", on ? "font-semibold text-[#0F4C3A]" : "font-medium text-[#0F172A]")}>{q.label}</span>
              </button>
            );
          })}
        </nav>
      </div>
      {/* Proxy FAB: tombol + di bottom bar mobile membuka pilihan catat cepat (disembunyikan di tab Sampah & Arsip) */}
      {sheet !== "sampah" && <button type="button" className="hidden" data-fab-action="" data-fab-label="Catat cepat" onClick={() => setQuickOpen(true)} tabIndex={-1} aria-hidden />}
      <MobileSheet open={quickOpen} onOpenChange={setQuickOpen} title="Catat Cepat" description="Pilih jenis catatan pembukuan" dataSheet="quick">
        <ul className="divide-y divide-[#0F4C3A]/[0.06] overflow-hidden rounded-2xl border border-[#0F4C3A]/10">
          {([
            { id: "in", label: "Catat Uang Masuk", sub: "Pemasukan klien, DP, atau pelunasan", icon: ArrowDownLeft, tone: "bg-[#EEF5F2] text-[#0F4C3A]" },
            { id: "out", label: "Catat Uang Keluar", sub: "Biaya operasional & proyek", icon: ArrowUpRight, tone: "bg-[#FEF6E7] text-[#B45309]" },
            { id: "lease", label: "Tambah Klien Sewa", sub: "Kontrak Sewa Terkelola S1–S3", icon: KeyRound, tone: "bg-[#EEF5F2] text-[#0F4C3A]" },
          ] as const).map((a) => {
            const Icon = a.icon;
            return (
              <li key={a.id}>
                <button type="button" onClick={() => quick(a.id)} data-quick-action={a.id} className="flex min-h-[64px] w-full items-center gap-3 px-3.5 py-3 text-left active:bg-[#F8FAF9]">
                  <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-full", a.tone)}><Icon className="h-5 w-5" strokeWidth={1.9} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14.5px] font-semibold text-[#0F172A]">{a.label}</span>
                    <span className="block text-xs text-[#64748B]">{a.sub}</span>
                  </span>
                  <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-slate-400" />
                </button>
              </li>
            );
          })}
        </ul>
      </MobileSheet>

      <header className="z-10 space-y-3 rounded-[18px] border border-[rgba(15,76,58,0.08)] bg-white/90 px-4 pb-0 pt-4 shadow-[0_8px_24px_-18px_rgba(15,31,26,0.25)] backdrop-blur-md sm:px-5 lg:sticky lg:top-[68px] print:hidden">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-heading text-[20px] font-bold tracking-[-0.02em] text-[#1D1D1F] sm:text-[22px]">Spreadsheets Keuangan &amp; Operasional 2026</h2>
              <span className="rounded-full bg-[#EEF5F2] px-2.5 py-0.5 text-[12px] font-semibold text-[#0F4C3A]" data-exclusive-badge="">Khusus CEO &amp; CFO</span>
            </div>
            <p className="mt-1 text-[12.5px] tabular-nums text-[#5F6B66]">
              Rekening: BSI 7350300672 (a.n. Syauqi Muhammad Al Fatih) · QRIS Resmi KaryaKita (0% Admin) · WA Bisnis: +62 856-5950-6628
            </p>
            <Link href="/laporan-keuangan" className="mt-0.5 inline-block text-[12.5px] font-semibold text-[#0F4C3A] hover:underline">Lihat Laporan Keuangan Eksekutif →</Link>
          </div>
          <div className="grid w-full grid-cols-2 gap-2.5 md:flex md:w-auto md:flex-wrap md:items-center md:gap-1.5" data-export-actions="" data-tour="pembukuan-export">
            <button type="button" data-export="tsv" onClick={() => void copyActive()} disabled={noCopy} title={noCopy ? "Tab ini tidak disalin ke Google Sheets" : undefined} className={cn(ACTION, EXPORT_BTN, "col-span-2 border border-[rgba(15,76,58,0.14)] bg-white text-[#0F4C3A] hover:bg-[#EEF5F2] disabled:cursor-not-allowed disabled:opacity-50 max-md:bg-[#F8FAF9] max-md:font-medium")}>
              <ClipboardCopy className="h-4 w-4" /> Salin Tab Aktif (Google Sheets)
            </button>
            <button type="button" data-export="xlsx" onClick={downloadXlsx} className={cn(ACTION, EXPORT_BTN, "border border-[rgba(15,76,58,0.14)] bg-white text-[#0F4C3A] hover:bg-[#EEF5F2] max-md:font-medium")}>
              <FileSpreadsheet className="h-4 w-4 shrink-0" /> <span className="md:hidden">Unduh Excel</span><span className="hidden md:inline">Unduh Excel (.xlsx)</span>
            </button>
            <button type="button" data-export="pdf" onClick={() => window.print()} className={cn(ACTION, EXPORT_BTN, "bg-[#0F4C3A] text-white hover:bg-[#15634D]")}>
              <Printer className="h-4 w-4" /> Cetak PDF
            </button>
          </div>
        </div>
        <UnderlineTabs tourKey="pembukuan-tabs" ariaLabel="Sheet pembukuan" tabs={SHEETS.map((s) => ({ id: s.id, label: s.label, badge: s.id === "sampah" ? binCount : s.id === "persetujuan" ? pendingSubmissions : undefined, badgeTone: s.id === "persetujuan" ? ("amber" as const) : undefined }))} value={sheet} onChange={setSheet} />
      </header>

      <div role="tabpanel" aria-label={SHEET_TITLE[sheet]} data-active-sheet={sheet}>
        {sheet === "transaksi" && (
          <SheetTransactions
            rows={txns}
            filters={filters}
            onFilters={setFilters}
            onSaved={onTxn}
            notify={notify}
            draftSeed={draftSeed}
            onDraftSeedUsed={clearSeed}
            createRequest={txnRequest}
            onCreateRequestUsed={clearTxnRequest}
            onArchive={(t) => void archive({ kind: "txn", item: t })}
            onDelete={(t) => setBinTarget({ kind: "txn", item: t })}
            archivingId={archivingId}
          />
        )}
        {sheet === "aruskas" && (
          <div className="space-y-3">
            <label className="flex items-center justify-between gap-3 rounded-2xl border border-[#0F4C3A]/10 bg-white px-4 py-3 print:hidden" data-include-archived="">
              <span className="min-w-0">
                <span className="block text-[13.5px] font-semibold text-[#0F172A]">Sertakan Data Arsip</span>
                <span className="block text-[12px] text-[#64748B]">
                  {archivedTxnCount ? `${archivedTxnCount} transaksi di Arsip ikut dihitung saat aktif.` : "Belum ada transaksi di Arsip."} Item di Sampah tidak pernah dihitung.
                </span>
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={includeArchived}
                aria-label="Sertakan Data Arsip"
                onClick={() => setIncludeArchived((v) => !v)}
                data-include-archived-switch=""
                className={cn("relative h-7 w-12 shrink-0 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/40", includeArchived ? "bg-[#0F4C3A]" : "bg-[#CBD5E1]")}
              >
                <span aria-hidden className={cn("absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-[left]", includeArchived ? "left-[22px]" : "left-0.5")} />
              </button>
            </label>
            {includeArchived && <p className="hidden text-[11px] text-[#475569] print:block">Termasuk data Arsip.</p>}
            <SheetCashflow rows={cashflowRows} />
          </div>
        )}
        {sheet === "syirkah" && (
          <SheetSyirkah result={displayed} mode={mode} onMode={setMode} onWeight={setWeight} onResetWeights={resetWeights} weightTotal={weightTotal} />
        )}
        {sheet === "sewa" && (
          <SheetLeases
            leases={leases}
            onLease={onLease}
            onTransaction={onTxn}
            notify={notify}
            createRequest={leaseRequest}
            onCreateRequestUsed={clearLeaseRequest}
            onArchive={(l) => void archive({ kind: "lease", item: l })}
            onDelete={(l) => setBinTarget({ kind: "lease", item: l })}
            archivingId={archivingId}
          />
        )}
        {sheet === "persetujuan" && (
          <SheetApprovals items={submissions} onItems={setSubmissions} currentUserId={currentUserId} currentUserRole={currentUserRole} onPosted={onTxn} notify={notify} />
        )}
        {sheet === "sampah" && <SheetTrash canPurge={canPurge} notify={notify} onRestored={onRestored} onCount={setBinCount} />}
        {sheet === "harga" && (
          <SheetCatalog
            costs={catalogCosts}
            onRecordBundle={(d) => {
              setDraftSeed({ ...d, type: "PEMASUKAN" });
              setSheet("transaksi");
            }}
          />
        )}
      </div>

      <BinDeleteDialog
        target={binTarget}
        onClose={() => setBinTarget(null)}
        onDone={(r) => {
          const t: BinTarget = r.kind === "txn" ? { kind: "txn", item: r.item } : { kind: "lease", item: r.item };
          onBinned(t);
          setBinTarget(null);
          notify(`${binCode(t)} dipindahkan ke Sampah. Pulihkan kapan saja dari tab Sampah & Arsip.`);
        }}
      />

      <footer
        data-status-bar="" data-tour="pembukuan-status"
        className="flex flex-wrap items-center gap-x-4 gap-y-0.5 rounded-2xl border border-[rgba(15,76,58,0.10)] bg-white px-3.5 py-2 text-[12px] tabular-nums text-[#5F6B66] md:fixed md:inset-x-0 md:bottom-[60px] md:z-10 md:rounded-none md:border-x-0 md:border-b-0 md:border-t md:bg-white/95 md:px-4 md:py-1.5 md:backdrop-blur lg:bottom-0 lg:left-60 lg:px-8 print:hidden"
      >
        <span data-status-rows="">{status.rows}</span>
        <span data-status-sum="" className="font-semibold text-[#18221F]">{status.sum}</span>
        <span className="ml-auto inline-flex items-center gap-1 text-[#0F4C3A]">
          <Database className="h-3.5 w-3.5" /> Auto-Saved to Neon PostgreSQL{savedAt ? ` · ${wibStamp(savedAt)}` : ""}
        </span>
      </footer>

      {toast && (
        <div
          role={toast.tone === "error" ? "alert" : "status"}
          data-sheet-toast=""
          className={cn(
            "fixed bottom-28 left-1/2 z-50 flex max-md:bottom-[calc(9.5rem+env(safe-area-inset-bottom))] max-w-[calc(100vw-24px)] -translate-x-1/2 items-center gap-2 rounded-[14px] border bg-white px-4 py-3 text-[13px] font-semibold shadow-[0_12px_32px_-12px_rgba(15,31,26,0.3)] lg:bottom-14 print:hidden",
            toast.tone === "error" ? "border-[#B45309]/25 text-[#92400E]" : "border-[rgba(15,76,58,0.10)] text-[#0F4C3A]"
          )}
        >
          {toast.tone === "error" ? <TriangleAlert className="h-4 w-4 shrink-0" /> : <CheckCircle2 className="h-4 w-4 shrink-0" />}
          {toast.msg}
        </div>
      )}
    </div>
  );
}
