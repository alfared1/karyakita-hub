"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Archive, Ban, Loader2, Plus, Trash2, X } from "lucide-react";
import type { FinanceCategory, FinanceTxnStatus, FinanceTxnType } from "@prisma/client";
import { cn } from "@/lib/utils";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  CATEGORY_LABEL,
  CATEGORY_ORDER,
  PAYMENT_LABEL,
  paymentChoices,
  REPORT_MONTHS,
  STATUS_LABEL,
  TYPE_LABEL,
  rp,
  toYmd,
  wibStamp,
} from "@/lib/finance-ledger";
import { apiJson, type TxnItem } from "@/components/spreadsheets/types";
import { TXN_COLUMNS } from "@/components/spreadsheets/sheet-data";
import { MasterPicker, emptyDraft, type Draft } from "@/components/spreadsheets/txn-shared";
import { TxnFormSheet, TxnMobileList, type TxnSheetMode } from "@/components/spreadsheets/sheet-mobile";
import { ROW_ACTION } from "@/components/spreadsheets/bin-shared";
import { ProofButton, ProofLightbox, ProofUploader } from "@/components/finance-proof/proof-ui";
import { txnVerification } from "@/components/finance-proof/verified-ledger-list";
import { CHANNEL_SHORT, proofRequiredFor } from "@/lib/finance-proof-shared";

export { MasterPicker, emptyDraft, type Draft };

export interface TxnFilters {
  q: string;
  month: string;
  type: "" | FinanceTxnType;
  category: "" | FinanceCategory;
  status: "" | FinanceTxnStatus;
}
export const EMPTY_FILTERS: TxnFilters = { q: "", month: "", type: "", category: "", status: "" };

export function filterTxns(rows: TxnItem[], f: TxnFilters) {
  const q = f.q.trim().toLowerCase();
  return rows.filter(
    (t) =>
      (!f.month || t.month === f.month) &&
      (!f.type || t.type === f.type) &&
      (!f.category || t.category === f.category) &&
      (!f.status || t.status === f.status) &&
      (!q || `${t.transactionCode} ${t.description} ${t.counterparty} ${t.recordedByName}`.toLowerCase().includes(q))
  );
}

type EditKey = "date" | "type" | "category" | "description" | "counterparty" | "paymentMethod" | "amountIdr" | "status" | "proofUrl";
// Kolom Bukti (indeks 10) memakai tombol Lihat/Unggah, bukan editor teks.
const COL_KEYS: (EditKey | null)[] = [null, "date", null, "type", "category", "description", "counterparty", "paymentMethod", "amountIdr", "status", null, null, null];
const WRAP_COLS = new Set([5, 6, 10]);
const COL_WIDTH = ["w-[118px]", "w-[124px]", "w-[84px]", "w-[118px]", "w-[150px]", "min-w-[280px]", "min-w-[180px]", "w-[150px]", "w-[136px]", "w-[112px]", "min-w-[170px]", "w-[150px]", "w-[150px]"];

export const FIELD = "h-8 w-full rounded-[8px] border border-[#0F4C3A]/35 bg-white px-2 text-[13px] text-[#18221F] outline-none ring-2 ring-[#0F4C3A]/15";
const FILTER = "h-9 rounded-[10px] border border-[rgba(15,76,58,0.14)] bg-white px-2.5 text-[13px] text-[#18221F] outline-none focus:ring-2 focus:ring-[#0F4C3A]/20";

const rawValue = (t: TxnItem, key: EditKey): string => (key === "date" ? toYmd(t.date) : key === "amountIdr" ? String(t.amountIdr) : key === "proofUrl" ? t.proofUrl ?? "" : String(t[key]));

export function SheetTransactions({
  rows,
  filters,
  onFilters,
  onSaved,
  notify,
  draftSeed,
  onDraftSeedUsed,
  createRequest,
  onCreateRequestUsed,
  onArchive,
  onDelete,
  archivingId,
}: {
  rows: TxnItem[];
  filters: TxnFilters;
  onFilters: (f: TxnFilters) => void;
  onSaved: (t: TxnItem) => void;
  notify: (msg: string, tone?: "ok" | "error") => void;
  /** Draf dari Kalkulator Bundling / Tracker Sewa yang dibuka di baris tambah. */
  draftSeed: Partial<Draft> | null;
  onDraftSeedUsed: () => void;
  /** Permintaan dari FAB mobile: buka form Catat Uang Masuk / Keluar. */
  createRequest: null | { type: FinanceTxnType };
  onCreateRequestUsed: () => void;
  /** Sampah & Arsip: arsipkan 1 klik, atau buka modal hapus ke Sampah. */
  onArchive: (t: TxnItem) => void;
  onDelete: (t: TxnItem) => void;
  archivingId: string | null;
}) {
  const visible = useMemo(() => filterTxns(rows, filters), [rows, filters]);
  const [edit, setEdit] = useState<{ id: string; key: EditKey; value: string } | null>(null);
  const [savingCell, setSavingCell] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [draftError, setDraftError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [cancelTarget, setCancelTarget] = useState<TxnItem | null>(null);
  const [reason, setReason] = useState("");
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const committing = useRef(false);
  const [sheetMode, setSheetMode] = useState<TxnSheetMode>(null);
  const [preview, setPreview] = useState<TxnItem | null>(null);
  const [draftPreview, setDraftPreview] = useState<string | null>(null);

  useEffect(() => {
    if (!createRequest) return;
    setSheetMode({ kind: "create", seed: { type: createRequest.type } });
    onCreateRequestUsed();
  }, [createRequest, onCreateRequestUsed]);

  useEffect(() => {
    if (!draftSeed) return;
    if (window.matchMedia("(max-width: 767px)").matches) {
      // Di HP baris tambah tabel tersembunyi: draf bundling dibuka di form sheet.
      setSheetMode({ kind: "create", seed: draftSeed });
      onDraftSeedUsed();
      return;
    }
    setDraft({ ...emptyDraft(), ...draftSeed });
    setDraftError(null);
    onDraftSeedUsed();
    requestAnimationFrame(() => document.querySelector<HTMLElement>("[data-draft-row]")?.scrollIntoView({ block: "center", behavior: "smooth" }));
  }, [draftSeed, onDraftSeedUsed]);

  async function commit(t: TxnItem, key: EditKey, value: string) {
    if (committing.current) return;
    if (value === rawValue(t, key)) {
      setEdit(null);
      return;
    }
    if (key === "status" && value === "DIBATALKAN") {
      setEdit(null);
      openCancel(t);
      return;
    }
    committing.current = true;
    setSavingCell(`${t.id}:${key}`);
    const body = key === "amountIdr" ? { amountIdr: Number(value.replace(/[^\d]/g, "")) } : { [key]: value };
    const res = await apiJson<{ transaction: TxnItem }>(`/api/finance/transactions/${t.id}`, { method: "PATCH", body: JSON.stringify(body) });
    committing.current = false;
    setSavingCell(null);
    if (!res.ok) {
      notify(res.error, "error");
      return;
    }
    setEdit(null);
    onSaved(res.data.transaction);
  }

  function openCancel(t: TxnItem) {
    setCancelTarget(t);
    setReason("");
    setCancelError(null);
  }

  async function confirmCancel() {
    if (!cancelTarget) return;
    if (reason.trim().length < 5) {
      setCancelError("Tulis alasan pembatalan minimal 5 karakter.");
      return;
    }
    setCancelling(true);
    const res = await apiJson<{ transaction: TxnItem }>(`/api/finance/transactions/${cancelTarget.id}`, {
      method: "PATCH",
      body: JSON.stringify({ status: "DIBATALKAN", cancelReason: reason.trim() }),
    });
    setCancelling(false);
    if (!res.ok) {
      setCancelError(res.error);
      return;
    }
    onSaved(res.data.transaction);
    notify(`${cancelTarget.transactionCode} dibatalkan dan dikecualikan dari seluruh rumus.`);
    setCancelTarget(null);
  }

  async function createRow() {
    if (!draft) return;
    if (proofRequiredFor(draft.type) && !draft.proofUrl) {
      setDraftError("Pengeluaran wajib disertai bukti (nota / bukti transfer). Unggah di kolom Bukti.");
      return;
    }
    setCreating(true);
    setDraftError(null);
    const res = await apiJson<{ transaction: TxnItem }>("/api/finance/transactions", {
      method: "POST",
      body: JSON.stringify({ ...draft, amountIdr: Number(draft.amountIdr.replace(/[^\d]/g, "")), proofUrl: draft.proofUrl || null }),
    });
    setCreating(false);
    if (!res.ok) {
      setDraftError(res.error);
      return;
    }
    onSaved(res.data.transaction);
    notify(`${res.data.transaction.transactionCode} tersimpan.`);
    setDraft({ ...emptyDraft(), date: draft.date, paymentMethod: draft.paymentMethod });
  }

  function editor(t: TxnItem, key: EditKey) {
    const value = edit?.value ?? "";
    const set = (v: string) => setEdit((e) => (e ? { ...e, value: v } : e));
    const keys = (e: React.KeyboardEvent) => {
      if (e.key === "Enter") {
        e.preventDefault();
        void commit(t, key, value);
      } else if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setEdit(null);
      }
    };
    const common = { autoFocus: true, onKeyDown: keys, onBlur: () => void commit(t, key, value), className: FIELD, "data-cell-editor": key };
    const pick = (v: string) => void commit(t, key, v);
    switch (key) {
      case "date":
        return <input type="date" value={value} onChange={(e) => set(e.target.value)} {...common} />;
      case "amountIdr":
        return <input inputMode="numeric" value={value} onChange={(e) => set(e.target.value.replace(/[^\d]/g, ""))} {...common} className={cn(FIELD, "text-right tabular-nums")} />;
      case "type":
        return (
          <select value={value} onChange={(e) => pick(e.target.value)} {...common}>
            {(["PEMASUKAN", "PENGELUARAN"] as const).map((v) => <option key={v} value={v}>{TYPE_LABEL[v]}</option>)}
          </select>
        );
      case "category":
        return (
          <select value={value} onChange={(e) => pick(e.target.value)} {...common}>
            {CATEGORY_ORDER.map((v) => <option key={v} value={v}>{CATEGORY_LABEL[v]}</option>)}
          </select>
        );
      case "paymentMethod":
        return (
          <select value={value} onChange={(e) => pick(e.target.value)} {...common}>
            {paymentChoices(value).map((o) => <option key={o.value} value={o.value} disabled={o.legacy}>{o.label}</option>)}
          </select>
        );
      case "status":
        return (
          <select value={value} onChange={(e) => pick(e.target.value)} {...common}>
            {(["SELESAI", "DP_50", "DIBATALKAN"] as const).map((v) => <option key={v} value={v}>{STATUS_LABEL[v]}</option>)}
          </select>
        );
      default:
        return <input value={value} onChange={(e) => set(e.target.value)} {...common} />;
    }
  }

  function display(t: TxnItem, i: number) {
    switch (i) {
      case 0: return <span className="font-semibold tabular-nums text-[#0F4C3A]">{t.transactionCode}</span>;
      case 1: return <span className="tabular-nums">{toYmd(t.date)}</span>;
      case 2: return <span className="tabular-nums">{t.month}</span>;
      case 3: return <span className={t.type === "PEMASUKAN" ? "text-[#0F4C3A]" : "text-[#B45309]"}>{TYPE_LABEL[t.type]}</span>;
      case 4: return CATEGORY_LABEL[t.category];
      case 5:
        return (
          <span>
            {t.description}
            {t.status === "DIBATALKAN" && t.cancelReason && <span className="mt-0.5 block text-[11.5px] text-[#B45309]">Alasan batal: {t.cancelReason}</span>}
          </span>
        );
      case 6: return t.counterparty;
      case 7: return <span className="tabular-nums">{PAYMENT_LABEL[t.paymentMethod]}</span>;
      case 8: return <span className={cn("block text-right tabular-nums font-medium", t.status === "DIBATALKAN" && "line-through")}>{rp(t.amountIdr)}</span>;
      case 9:
        return (
          <span className={cn("inline-flex rounded-full px-2 py-0.5 text-[11.5px] font-semibold", t.status === "SELESAI" ? "bg-[#EEF5F2] text-[#0F4C3A]" : t.status === "DP_50" ? "bg-[#FEF6E7] text-[#B45309]" : "bg-[#F1F1F1] text-[#6E6E73]")}>
            {STATUS_LABEL[t.status]}
          </span>
        );
      case 10:
        return (
          <div className="flex items-center gap-1" data-proof-cell="" onClick={(e) => e.stopPropagation()}>
            {t.proofUrl ? <ProofButton url={t.proofUrl} onOpen={() => setPreview(t)} /> : <span className="px-1 text-[#B8C2BE]">—</span>}
            {t.status !== "DIBATALKAN" && (
              <ProofUploader compact value="" onChange={(url) => url && void commit(t, "proofUrl", url)} disabled={savingCell === `${t.id}:proofUrl`} />
            )}
          </div>
        );
      case 11: return t.recordedByName;
      default: return <span className="tabular-nums text-[#5F6B66]">{wibStamp(t.updatedAt)}</span>;
    }
  }

  const draftField = (key: keyof Draft) => ({
    value: draft?.[key] ?? "",
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setDraft((d) => (d ? { ...d, [key]: key === "amountIdr" ? e.target.value.replace(/[^\d]/g, "") : e.target.value } : d)),
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === "Enter") {
        e.preventDefault();
        void createRow();
      } else if (e.key === "Escape") {
        e.preventDefault();
        setDraft(null);
      }
    },
    className: cn(FIELD, "ring-0 border-[rgba(15,76,58,0.18)] focus:ring-2"),
    "data-draft": key,
  });

  return (
    <div className="space-y-3">
      <TxnMobileList rows={rows} visible={visible} filters={filters} onFilters={onFilters} onOpen={(t) => setSheetMode({ kind: "edit", id: t.id })} />
      <TxnFormSheet
        mode={sheetMode}
        rows={rows}
        onClose={() => setSheetMode(null)}
        onSaved={onSaved}
        notify={notify}
        onCancelRequest={(t) => {
          setSheetMode(null);
          openCancel(t);
        }}
        onArchive={(t) => {
          setSheetMode(null);
          onArchive(t);
        }}
        onDeleteRequest={(t) => {
          setSheetMode(null);
          onDelete(t);
        }}
      />

      <div className="hidden flex-wrap items-center gap-2 md:flex print:hidden" data-txn-filters="">
        <input value={filters.q} onChange={(e) => onFilters({ ...filters, q: e.target.value })} placeholder="Cari ID, keterangan, klien…" aria-label="Cari transaksi" className={cn(FILTER, "w-full sm:w-60")} />
        <select aria-label="Filter bulan" value={filters.month} onChange={(e) => onFilters({ ...filters, month: e.target.value })} className={FILTER}>
          <option value="">Semua bulan</option>
          {REPORT_MONTHS.map((m) => <option key={m} value={m}>{m}</option>)}
        </select>
        <select aria-label="Filter jenis" value={filters.type} onChange={(e) => onFilters({ ...filters, type: e.target.value as TxnFilters["type"] })} className={FILTER}>
          <option value="">Semua jenis</option>
          <option value="PEMASUKAN">Pemasukan</option>
          <option value="PENGELUARAN">Pengeluaran</option>
        </select>
        <select aria-label="Filter kategori" value={filters.category} onChange={(e) => onFilters({ ...filters, category: e.target.value as TxnFilters["category"] })} className={FILTER}>
          <option value="">Semua kategori</option>
          {CATEGORY_ORDER.map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}
        </select>
        <select aria-label="Filter status" value={filters.status} onChange={(e) => onFilters({ ...filters, status: e.target.value as TxnFilters["status"] })} className={FILTER}>
          <option value="">Semua status</option>
          {(["SELESAI", "DP_50", "DIBATALKAN"] as const).map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </select>
        {JSON.stringify(filters) !== JSON.stringify(EMPTY_FILTERS) && (
          <button type="button" onClick={() => onFilters(EMPTY_FILTERS)} className="inline-flex h-9 items-center gap-1 rounded-[10px] px-2.5 text-[13px] font-semibold text-[#5F6B66] hover:bg-[#EEF5F2]">
            <X className="h-3.5 w-3.5" /> Reset filter
          </button>
        )}
      </div>

      <div className="hidden overflow-x-auto rounded-[14px] border border-[rgba(15,76,58,0.10)] bg-white md:block print:block print:overflow-visible print:border-0">
        <table className="w-full min-w-[2080px] border-collapse text-[13px] print:min-w-0 print:text-[9px]" data-txn-grid="">
          <thead className="sticky top-0 z-[1] bg-[#EEF5F2]">
            <tr>
              <th className="w-10 border-b border-r border-[rgba(15,76,58,0.10)] px-2 py-2 text-center text-[11px] font-semibold text-[#5F6B66] print:hidden">#</th>
              {TXN_COLUMNS.map((c, i) => (
                <th key={c} scope="col" className={cn("border-b border-r border-[rgba(15,76,58,0.10)] px-2.5 py-2 text-left font-heading text-[11.5px] font-bold text-[#0F4C3A]", COL_WIDTH[i], i === 8 && "text-right")}>
                  {c}
                </th>
              ))}
              <th className="w-[300px] border-b border-[rgba(15,76,58,0.10)] px-2.5 py-2 text-left font-heading text-[11.5px] font-bold text-[#0F4C3A] print:hidden">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {visible.length === 0 && (
              <tr>
                <td colSpan={15} className="px-4 py-10 text-center text-[13px] text-[#5F6B66]">
                  {rows.length === 0 ? "Belum ada transaksi. Tambahkan baris pertama di bawah." : "Tidak ada baris yang cocok dengan filter."}
                </td>
              </tr>
            )}
            {visible.map((t, ri) => {
              const locked = t.status === "DIBATALKAN";
              return (
                <tr key={t.id} data-txn-row={t.transactionCode} data-status={t.status} className={cn("group align-top", locked ? "bg-[#FAFAFA] text-[#8A9792]" : "hover:bg-[#F8FAF9]")}>
                  <td className="border-b border-r border-[rgba(15,76,58,0.06)] px-2 py-2 text-center text-[11px] tabular-nums text-[#8A9792] print:hidden">{ri + 1}</td>
                  {TXN_COLUMNS.map((c, i) => {
                    const key = COL_KEYS[i];
                    const editing = edit && edit.id === t.id && key && edit.key === key;
                    const editable = Boolean(key) && !locked;
                    return (
                      <td
                        key={c}
                        data-col={c}
                        tabIndex={editable ? 0 : undefined}
                        onClick={() => editable && !editing && setEdit({ id: t.id, key: key!, value: rawValue(t, key!) })}
                        onKeyDown={(e) => {
                          if (!editable || editing) return;
                          if (e.key === "Enter" || e.key === "F2") {
                            e.preventDefault();
                            setEdit({ id: t.id, key: key!, value: rawValue(t, key!) });
                          }
                        }}
                        className={cn(
                          "border-b border-r border-[rgba(15,76,58,0.06)] px-2.5 py-2 outline-none",
                          !WRAP_COLS.has(i) && "whitespace-nowrap",
                          editable && "cursor-cell focus-visible:bg-[#EEF5F2] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0F4C3A]/40",
                          editing && "bg-[#EEF5F2] p-1"
                        )}
                      >
                        {editing ? (
                          <div className="relative">
                            {editor(t, key!)}
                            {savingCell === `${t.id}:${key}` && <Loader2 className="absolute right-1.5 top-2 h-4 w-4 animate-spin text-[#0F4C3A]" />}
                          </div>
                        ) : (
                          display(t, i)
                        )}
                      </td>
                    );
                  })}
                  <td className="border-b border-[rgba(15,76,58,0.06)] px-2 py-1.5 print:hidden">
                    <div className="flex items-center gap-0.5">
                      {!locked && (
                        <button
                          type="button"
                          data-cancel-row={t.transactionCode}
                          onClick={() => openCancel(t)}
                          className="inline-flex h-7 items-center gap-1 rounded-[8px] px-2 text-[12px] font-semibold text-[#B45309] hover:bg-[#FEF6E7]"
                        >
                          <Ban className="h-3.5 w-3.5" /> Batalkan
                        </button>
                      )}
                      <button type="button" data-archive-row={t.transactionCode} disabled={archivingId === t.id} onClick={() => onArchive(t)} className={cn(ROW_ACTION, "text-[#475569] hover:bg-[#F1F5F9] disabled:opacity-60")}>
                        {archivingId === t.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Archive className="h-3.5 w-3.5" />} Arsipkan
                      </button>
                      <button type="button" data-delete-row={t.transactionCode} onClick={() => onDelete(t)} className={cn(ROW_ACTION, "text-[#B91C1C] hover:bg-[#FEF2F2]")}>
                        <Trash2 className="h-3.5 w-3.5" /> Hapus
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot className="print:hidden">
            {draft ? (
              <tr className="bg-[#F8FAF9] align-top" data-draft-row="">
                <td className="border-r border-[rgba(15,76,58,0.06)] px-2 py-2 text-center text-[#0F4C3A]"><Plus className="mx-auto h-4 w-4" /></td>
                <td className="border-r border-[rgba(15,76,58,0.06)] px-2.5 py-2 text-[12px] text-[#8A9792]">Otomatis</td>
                <td className="border-r border-[rgba(15,76,58,0.06)] p-1"><input type="date" aria-label="Tanggal" {...draftField("date")} /></td>
                <td className="border-r border-[rgba(15,76,58,0.06)] px-2.5 py-2 tabular-nums text-[12px] text-[#8A9792]">{draft.date.slice(0, 7)}</td>
                <td className="border-r border-[rgba(15,76,58,0.06)] p-1">
                  <select aria-label="Jenis" {...draftField("type")}>
                    <option value="PEMASUKAN">Pemasukan</option>
                    <option value="PENGELUARAN">Pengeluaran</option>
                  </select>
                </td>
                <td className="border-r border-[rgba(15,76,58,0.06)] p-1">
                  <select aria-label="Kategori layanan" {...draftField("category")}>
                    {CATEGORY_ORDER.map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}
                  </select>
                </td>
                <td className="border-r border-[rgba(15,76,58,0.06)] p-1">
                  <div className="space-y-1">
                    <input aria-label="Keterangan" placeholder="Keterangan transaksi" {...draftField("description")} />
                    <MasterPicker className="w-full" onPick={(p) => setDraft((d) => (d ? { ...d, type: "PEMASUKAN", description: p.description, category: p.category, amountIdr: String(p.amountIdr) } : d))} />
                  </div>
                </td>
                <td className="border-r border-[rgba(15,76,58,0.06)] p-1"><input aria-label="Klien atau vendor" placeholder="Nama klien / vendor" {...draftField("counterparty")} /></td>
                <td className="border-r border-[rgba(15,76,58,0.06)] p-1">
                  <select aria-label="Metode rekening" {...draftField("paymentMethod")}>
                    {paymentChoices().map((o) => <option key={o.value} value={o.value} disabled={o.legacy}>{o.label}</option>)}
                  </select>
                </td>
                <td className="border-r border-[rgba(15,76,58,0.06)] p-1"><input aria-label="Nominal IDR" inputMode="numeric" placeholder="0" {...draftField("amountIdr")} className={cn(FIELD, "ring-0 border-[rgba(15,76,58,0.18)] text-right tabular-nums focus:ring-2")} /></td>
                <td className="border-r border-[rgba(15,76,58,0.06)] p-1">
                  <select aria-label="Status" {...draftField("status")}>
                    <option value="SELESAI">Selesai</option>
                    <option value="DP_50">DP 50%</option>
                  </select>
                </td>
                <td className="border-r border-[rgba(15,76,58,0.06)] p-1" data-draft-proof="">
                  <ProofUploader
                    compact
                    value={draft.proofUrl}
                    onChange={(url) => setDraft((d) => (d ? { ...d, proofUrl: url } : d))}
                    required={proofRequiredFor(draft.type)}
                    onPreview={setDraftPreview}
                  />
                </td>
                <td className="border-r border-[rgba(15,76,58,0.06)] px-2.5 py-2 text-[12px] text-[#8A9792]">Dari sesi login</td>
                <td className="border-r border-[rgba(15,76,58,0.06)] px-2.5 py-2 text-[12px] text-[#8A9792]">Otomatis</td>
                <td className="p-1">
                  <div className="flex flex-col gap-1">
                    <button type="button" data-draft-save="" disabled={creating} onClick={() => void createRow()} className="inline-flex h-8 items-center justify-center gap-1 rounded-[8px] bg-[#0F4C3A] px-2 text-[12px] font-semibold text-white hover:bg-[#0B3B2D] disabled:opacity-60">
                      {creating && <Loader2 className="h-3.5 w-3.5 animate-spin" />} Simpan
                    </button>
                    <button type="button" onClick={() => setDraft(null)} className="h-7 rounded-[8px] text-[12px] font-semibold text-[#5F6B66] hover:bg-[#EEF5F2]">Tutup</button>
                  </div>
                </td>
              </tr>
            ) : null}
            <tr>
              <td colSpan={15} className="border-t border-[rgba(15,76,58,0.08)] px-2 py-1.5">
                {draftError && <p role="alert" className="mb-1 px-1 text-[12.5px] font-medium text-[#B45309]">{draftError}</p>}
                {!draft && (
                  <button type="button" data-add-row="" onClick={() => { setDraft(emptyDraft()); setDraftError(null); }} className="inline-flex h-8 items-center gap-1.5 rounded-[9px] px-2.5 text-[13px] font-semibold text-[#0F4C3A] hover:bg-[#EEF5F2]">
                    <Plus className="h-4 w-4" /> Tambah Baris Transaksi
                  </button>
                )}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="hidden text-[12px] text-[#8A9792] md:block print:hidden">Klik sel untuk mengubah · Enter simpan · Esc batal · Baris Dibatalkan terkunci dan tidak dihitung dalam rumus.</p>

      <Dialog open={cancelTarget !== null} onOpenChange={(open) => !open && !cancelling && setCancelTarget(null)}>
        <DialogContent data-cancel-dialog="">
          <DialogHeader>
            <DialogTitle>Batalkan {cancelTarget?.transactionCode}?</DialogTitle>
            <DialogDescription>
              Baris tidak dihapus permanen. Statusnya menjadi Dibatalkan dan otomatis dikecualikan dari KPI, Arus Kas, serta Bagi Hasil Syirkah.
            </DialogDescription>
          </DialogHeader>
          {cancelTarget && (
            <p className="mb-3 rounded-[12px] bg-[#F8FAF9] px-3 py-2 text-[13px] tabular-nums text-[#18221F]">
              {cancelTarget.description} · {rp(cancelTarget.amountIdr)}
            </p>
          )}
          <label className="block space-y-1.5">
            <span className="text-[12.5px] font-semibold text-[#5F6B66]">Alasan pembatalan (wajib, min. 5 karakter)</span>
            <textarea
              autoFocus
              rows={3}
              value={reason}
              data-cancel-reason=""
              onChange={(e) => { setReason(e.target.value); setCancelError(null); }}
              className="w-full resize-none rounded-[12px] border border-[rgba(15,76,58,0.14)] px-3 py-2 text-[13.5px] outline-none focus:border-[#0F4C3A]/40 focus:ring-2 focus:ring-[#0F4C3A]/15"
            />
          </label>
          {cancelError && <p role="alert" className="mt-2 text-[12.5px] font-medium text-[#B45309]">{cancelError}</p>}
          <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" onClick={() => setCancelTarget(null)} disabled={cancelling} className="h-10 rounded-[12px] px-4 text-[13.5px] font-semibold text-[#5F6B66] hover:bg-[#EEF5F2]">Kembali</button>
            <button type="button" data-cancel-confirm="" onClick={() => void confirmCancel()} disabled={cancelling} className="inline-flex h-10 items-center justify-center gap-1.5 rounded-[12px] bg-[#B45309] px-4 text-[13.5px] font-semibold text-white hover:bg-[#92400E] disabled:opacity-60">
              {cancelling && <Loader2 className="h-4 w-4 animate-spin" />} Batalkan Transaksi
            </button>
          </div>
        </DialogContent>
      </Dialog>

      <ProofLightbox
        url={preview?.proofUrl ?? null}
        open={!!preview}
        onOpenChange={(o) => !o && setPreview(null)}
        title={preview ? `${preview.transactionCode} · ${preview.description}` : ""}
        meta={preview ? [`${preview.type === "PEMASUKAN" ? "+" : "−"} ${rp(preview.amountIdr)} · ${preview.counterparty} · Kanal ${CHANNEL_SHORT[preview.paymentMethod]}`, txnVerification(preview)] : []}
      />
      <ProofLightbox url={draftPreview} open={!!draftPreview} onOpenChange={(o) => !o && setDraftPreview(null)} title="Pratinjau bukti" />
    </div>
  );
}
