"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronRight, Loader2, RotateCcw, Search, ShieldAlert, Trash2, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import { rp, wibStamp } from "@/lib/finance-ledger";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { UnderlineTabs } from "@/components/finance-report/report-ui";
import { Chip, ChipRow, M_INPUT, M_ROW, MBadge, MobilePrimaryButton, MobileSheet } from "@/components/shared/mobile-sheet";
import { runBinAction } from "@/components/spreadsheets/bin-shared";
import { apiJson, type LeaseItem, type TrashArchiveItem, type TxnItem } from "@/components/spreadsheets/types";

type View = "trash" | "archive";
type Kind = "all" | "txn" | "lease";

const KIND_LABEL: Record<TrashArchiveItem["kind"], string> = { txn: "Transaksi", lease: "Langganan Sewa" };
const FILTER = "h-9 rounded-[10px] border border-[rgba(15,76,58,0.14)] bg-white px-2.5 text-[13px] text-[#18221F] outline-none focus:ring-2 focus:ring-[#0F4C3A]/20";

function amountText(i: TrashArchiveItem) {
  if (i.flow === "lease") return `${rp(i.amountIdr)}/tagihan`;
  return `${i.flow === "in" ? "+" : "−"}${rp(i.amountIdr)}`;
}
const amountTone = (i: TrashArchiveItem) => (i.flow === "out" ? "text-[#B45309]" : "text-[#0F4C3A]");
const actorLine = (i: TrashArchiveItem) => `${i.state === "trash" ? "Dihapus" : "Diarsipkan"} ${i.actorName ?? "—"} · ${wibStamp(i.at)}`;

/**
 * Tab ke-6 "Sampah & Arsip": transaksi & kontrak sewa yang dihapus (Sampah) atau diarsipkan (Arsip).
 * Pulihkan untuk SUPER_ADMIN & FINANCE_ADMIN; Hapus Permanen hanya dirender untuk SUPER_ADMIN.
 */
export function SheetTrash({
  canPurge,
  notify,
  onRestored,
  onCount,
}: {
  canPurge: boolean;
  notify: (msg: string, tone?: "ok" | "error") => void;
  onRestored: (r: { kind: "txn"; item: TxnItem } | { kind: "lease"; item: LeaseItem }) => void;
  /** Sinkronkan badge jumlah item Sampah di bar tab. */
  onCount: (trash: number) => void;
}) {
  const [items, setItems] = useState<TrashArchiveItem[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [view, setView] = useState<View>("trash");
  const [kind, setKind] = useState<Kind>("all");
  const [q, setQ] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [detail, setDetail] = useState<TrashArchiveItem | null>(null);
  const [purge, setPurge] = useState<TrashArchiveItem | null>(null);

  const load = useCallback(async () => {
    setLoadError(null);
    const res = await apiJson<{ items: TrashArchiveItem[]; counts: { trash: number; archive: number } }>("/api/finance/trash-archive");
    if (!res.ok) {
      setLoadError(res.error);
      return;
    }
    setItems(res.data.items);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const counts = useMemo(() => {
    const list = items ?? [];
    const trash = list.filter((i) => i.state === "trash").length;
    return { trash, archive: list.length - trash };
  }, [items]);

  useEffect(() => {
    if (items !== null) onCount(counts.trash);
  }, [items, counts.trash, onCount]);

  const visible = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (items ?? []).filter(
      (i) =>
        i.state === view &&
        (kind === "all" || i.kind === kind) &&
        (!needle || `${i.code} ${i.title} ${i.subtitle} ${i.actorName ?? ""} ${i.reason ?? ""}`.toLowerCase().includes(needle))
    );
  }, [items, view, kind, q]);

  function drop(id: string) {
    setItems((list) => (list ?? []).filter((i) => i.id !== id));
  }

  async function restore(i: TrashArchiveItem) {
    setBusyId(i.id);
    const r = await runBinAction(i.kind, i.id, i.state === "trash" ? "RESTORE" : "UNARCHIVE");
    setBusyId(null);
    if (!r.ok) {
      notify(r.error, "error");
      return;
    }
    drop(i.id);
    setDetail(null);
    onRestored(r.kind === "txn" ? { kind: "txn", item: r.item } : { kind: "lease", item: r.item });
    notify(`${r.message} Item kembali ke daftar aktif.`);
  }

  function purged(i: TrashArchiveItem, message: string) {
    drop(i.id);
    setPurge(null);
    setDetail(null);
    notify(message);
  }

  const restoreLabel = view === "trash" ? "Pulihkan" : "Keluarkan dari Arsip";

  return (
    <div className="space-y-4" data-sheet-trash="">
      <p className="flex items-start gap-2 rounded-2xl border border-[#0F4C3A]/10 bg-[#F8FAF9] px-3.5 py-2.5 text-[12.5px] leading-relaxed text-[#475569]">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#0F4C3A]" />
        Item di Sampah dan Arsip tidak dihitung dalam KPI, Ringkasan Keuangan, Bagi Hasil Tim, MRR/ARR, ekspor, maupun Laporan Keuangan. Pulihkan untuk mengembalikannya.
        {canPurge ? " Hapus permanen hanya bisa dari Sampah." : ""}
      </p>

      {/* Desktop: sub-tab + filter tipe + cari */}
      <div className="hidden space-y-3 md:block print:block">
        <UnderlineTabs
          ariaLabel="Sampah atau Arsip"
          tabs={[
            { id: "trash" as View, label: "Sampah", badge: counts.trash },
            { id: "archive" as View, label: `Arsip${counts.archive ? ` (${counts.archive})` : ""}` },
          ]}
          value={view}
          onChange={setView}
        />
        <div className="flex flex-wrap items-center gap-2 print:hidden" data-trash-filters="">
          <div role="radiogroup" aria-label="Filter tipe" className="inline-flex rounded-[11px] bg-[#F1F5F9] p-0.5">
            {(
              [
                ["all", "Semua"],
                ["txn", "Transaksi"],
                ["lease", "Langganan Sewa"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={kind === id}
                onClick={() => setKind(id)}
                data-trash-kind={id}
                className={cn("h-8 rounded-[9px] px-3 text-[12.5px] font-semibold transition-colors", kind === id ? "bg-white text-[#0F4C3A] shadow-sm" : "text-[#475569] hover:text-[#0F172A]")}
              >
                {label}
              </button>
            ))}
          </div>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari kode, ringkasan, pelaku, alasan…" aria-label="Cari di Sampah & Arsip" className={cn(FILTER, "w-full sm:w-72")} />
        </div>
      </div>

      {/* Mobile: cari lebar penuh + chip horizontal */}
      <div className="space-y-3 md:hidden print:hidden" data-trash-mobile="">
        <label className="relative block">
          <span className="sr-only">Cari di Sampah & Arsip</span>
          <Search aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari kode, klien, alasan…" className={cn(M_INPUT, "rounded-xl pl-10")} data-trash-search="" />
        </label>
        <ChipRow label="Filter Sampah & Arsip">
          <Chip active={view === "trash"} onClick={() => setView("trash")}>
            Sampah{counts.trash ? ` (${counts.trash})` : ""}
          </Chip>
          <Chip active={view === "archive"} onClick={() => setView("archive")}>
            Arsip{counts.archive ? ` (${counts.archive})` : ""}
          </Chip>
          <span aria-hidden className="my-1.5 w-px shrink-0 bg-[#0F4C3A]/15" />
          <Chip active={kind === "txn"} onClick={() => setKind(kind === "txn" ? "all" : "txn")}>
            Transaksi
          </Chip>
          <Chip active={kind === "lease"} onClick={() => setKind(kind === "lease" ? "all" : "lease")}>
            Sewa
          </Chip>
        </ChipRow>
      </div>

      {loadError ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#B45309]/20 bg-[#FEF6E7] px-4 py-3 text-[13px] text-[#92400E]">
          <span className="inline-flex items-center gap-2">
            <TriangleAlert className="h-4 w-4" /> {loadError}
          </span>
          <button type="button" onClick={() => void load()} className="h-8 rounded-[9px] bg-white px-3 text-[12.5px] font-semibold text-[#0F4C3A]">
            Coba lagi
          </button>
        </div>
      ) : items === null ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-[#0F4C3A]/10 bg-white px-4 py-10 text-[13px] text-[#64748B]" aria-live="polite">
          <Loader2 className="h-4 w-4 animate-spin text-[#0F4C3A]" /> Memuat Sampah & Arsip…
        </div>
      ) : visible.length === 0 ? (
        <div className="rounded-2xl border border-[#0F4C3A]/10 bg-white px-4 py-10 text-center text-[13px] text-[#64748B]" data-trash-empty="">
          {(view === "trash" ? counts.trash : counts.archive) === 0
            ? view === "trash"
              ? "Sampah kosong. Item yang dihapus dari Catat Transaksi atau Langganan Sewa muncul di sini."
              : "Arsip kosong. Arsipkan transaksi atau kontrak lama agar daftar harian tetap ringkas."
            : "Tidak ada item yang cocok dengan filter."}
        </div>
      ) : (
        <>
          {/* Desktop: tabel bersih */}
          <div className="hidden overflow-x-auto rounded-[14px] border border-[rgba(15,76,58,0.10)] bg-white md:block print:block">
            <table className="w-full min-w-[960px] border-collapse text-[13px]" data-trash-grid="">
              <thead className="bg-[#EEF5F2]">
                <tr>
                  {["Tipe", "Kode", "Ringkasan & Nominal", "Oleh & Waktu", ...(view === "trash" ? ["Alasan"] : []), "Aksi"].map((h) => (
                    <th key={h} scope="col" className={cn("border-b border-[rgba(15,76,58,0.10)] px-3 py-2 text-left font-heading text-[11.5px] font-bold text-[#0F4C3A]", h === "Aksi" && "print:hidden")}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visible.map((i) => (
                  <tr key={i.id} data-trash-row={i.code} data-state={i.state} className="align-top hover:bg-[#F8FAF9]">
                    <td className="whitespace-nowrap border-b border-[rgba(15,76,58,0.06)] px-3 py-2.5 text-[#475569]">{KIND_LABEL[i.kind]}</td>
                    <td className="whitespace-nowrap border-b border-[rgba(15,76,58,0.06)] px-3 py-2.5 font-semibold tabular-nums text-[#0F4C3A]">{i.code}</td>
                    <td className="border-b border-[rgba(15,76,58,0.06)] px-3 py-2.5">
                      <span className="block font-medium text-[#0F172A]">
                        {i.title}
                        {i.cancelled && <span className="ml-1.5 rounded-full bg-[#F1F5F9] px-1.5 py-px text-[11px] font-semibold text-[#475569]">Dibatalkan</span>}
                      </span>
                      <span className="mt-0.5 block text-[12px] text-[#64748B]">
                        {i.subtitle} · <span className={cn("font-semibold tabular-nums", amountTone(i))}>{amountText(i)}</span>
                      </span>
                    </td>
                    <td className="whitespace-nowrap border-b border-[rgba(15,76,58,0.06)] px-3 py-2.5 text-[12.5px] tabular-nums text-[#475569]">
                      <span className="block font-medium text-[#0F172A]">{i.actorName ?? "—"}</span>
                      {wibStamp(i.at)}
                    </td>
                    {view === "trash" && <td className="max-w-[260px] border-b border-[rgba(15,76,58,0.06)] px-3 py-2.5 text-[12.5px] text-[#475569]">{i.reason ?? "—"}</td>}
                    <td className="whitespace-nowrap border-b border-[rgba(15,76,58,0.06)] px-3 py-2 print:hidden">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void restore(i)}
                          disabled={busyId === i.id}
                          data-restore={i.code}
                          className="inline-flex h-8 items-center gap-1 rounded-[9px] bg-[#0F4C3A] px-2.5 text-[12px] font-semibold text-white hover:bg-[#0B3B2D] disabled:opacity-60"
                        >
                          {busyId === i.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="h-3.5 w-3.5" />} {restoreLabel}
                        </button>
                        {canPurge && view === "trash" && (
                          <button
                            type="button"
                            onClick={() => setPurge(i)}
                            data-purge={i.code}
                            className="inline-flex h-8 items-center gap-1 rounded-[9px] px-2.5 text-[12px] font-semibold text-[#B91C1C] hover:bg-[#FEF2F2]"
                          >
                            <Trash2 className="h-3.5 w-3.5" /> Hapus Permanen
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile: kartu list ala Kledo */}
          <ul className="divide-y divide-[#0F4C3A]/[0.06] overflow-hidden rounded-2xl border border-[#0F4C3A]/10 bg-white md:hidden print:hidden" data-trash-list="">
            {visible.map((i) => (
              <li key={i.id}>
                <button type="button" className={M_ROW} onClick={() => setDetail(i)} data-trash-card={i.code}>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-semibold text-[#0F172A]">
                      <span className="tabular-nums text-[#0F4C3A]">{i.code}</span> · {i.title}
                    </span>
                    <span className="mt-0.5 block truncate text-xs tabular-nums text-[#64748B]">{actorLine(i)}</span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1">
                    <span className={cn("text-[14px] font-bold tabular-nums", amountTone(i))}>{amountText(i)}</span>
                    <MBadge tone={i.state === "trash" ? "rose" : "slate"}>{i.state === "trash" ? "Sampah" : "Arsip"}</MBadge>
                  </span>
                  <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-slate-400" />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      <MobileSheet
        open={detail !== null}
        onOpenChange={(o) => !o && busyId === null && setDetail(null)}
        title={detail?.code ?? ""}
        description={detail ? `${KIND_LABEL[detail.kind]} · ${detail.state === "trash" ? "di Sampah" : "di Arsip"}` : undefined}
        dataSheet="trash-detail"
        footer={
          detail ? (
            <MobilePrimaryButton onClick={() => void restore(detail)} disabled={busyId === detail.id} data-sheet-restore="">
              {busyId === detail.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCcw className="h-4 w-4" />} Pulihkan Data
            </MobilePrimaryButton>
          ) : undefined
        }
      >
        {detail && (
          <div className="space-y-3.5">
            <dl className="divide-y divide-[#0F4C3A]/[0.06] rounded-2xl border border-[#0F4C3A]/10 text-[13.5px]">
              {[
                ["Ringkasan", detail.title],
                ["Rincian", detail.subtitle],
                ["Nominal", amountText(detail)],
                [detail.state === "trash" ? "Dihapus oleh" : "Diarsipkan oleh", detail.actorName ?? "—"],
                ["Waktu", wibStamp(detail.at)],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3 px-3.5 py-2.5">
                  <dt className="shrink-0 text-[#64748B]">{k}</dt>
                  <dd className="text-right font-medium tabular-nums text-[#0F172A]">{v}</dd>
                </div>
              ))}
            </dl>
            {detail.state === "trash" && (
              <div className="rounded-2xl bg-[#FEF2F2] px-3.5 py-3 text-[13px] text-[#7F1D1D]" data-trash-reason="">
                <p className="text-[12px] font-semibold uppercase tracking-wide text-[#B91C1C]">Alasan penghapusan</p>
                <p className="mt-1 leading-relaxed">{detail.reason ?? "—"}</p>
              </div>
            )}
            {canPurge && detail.state === "trash" && (
              <button
                type="button"
                onClick={() => setPurge(detail)}
                data-sheet-purge=""
                className="inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-[#B91C1C]/20 bg-white text-[13.5px] font-semibold text-[#B91C1C] active:bg-[#FEF2F2]"
              >
                <Trash2 className="h-4 w-4" /> Hapus Permanen
              </button>
            )}
          </div>
        )}
      </MobileSheet>

      {canPurge && <PurgeDialog item={purge} onClose={() => setPurge(null)} onDone={purged} />}
    </div>
  );
}

/** Konfirmasi hapus permanen: tombol aktif hanya bila kode diketik persis sama. */
function PurgeDialog({ item, onClose, onDone }: { item: TrashArchiveItem | null; onClose: () => void; onDone: (i: TrashArchiveItem, message: string) => void }) {
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setTyped("");
    setError(null);
  }, [item]);

  const match = item !== null && typed === item.code;

  async function submit() {
    if (!item || !match) return;
    setBusy(true);
    setError(null);
    const url = item.kind === "txn" ? `/api/finance/transactions/${item.id}` : `/api/finance/leases/${item.id}`;
    const res = await apiJson<{ ok: true; message: string }>(url, { method: "DELETE", body: JSON.stringify({ confirmCode: typed }) });
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    onDone(item, res.data.message);
  }

  return (
    <Dialog open={item !== null} onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="max-w-md" data-purge-dialog="">
        <DialogHeader>
          <DialogTitle className="pr-8">Hapus permanen {item?.code}?</DialogTitle>
          <DialogDescription>Tindakan ini tidak bisa dibatalkan.</DialogDescription>
        </DialogHeader>
        {item && (
          <div className="space-y-3">
            <p className="flex items-start gap-2 rounded-2xl border border-[#B91C1C]/20 bg-[#FEF2F2] px-3.5 py-3 text-[13px] leading-relaxed text-[#7F1D1D]">
              <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#B91C1C]" />
              <span>
                <span className="font-semibold">{item.title}</span> ({amountText(item)}) akan dihapus dari database selamanya dan tidak dapat dikembalikan dari Sampah.
              </span>
            </p>
            <label className="block space-y-1.5">
              <span className="text-[12.5px] font-semibold text-[#475569]">
                Ketik <span className="font-bold tabular-nums text-[#0F172A]">{item.code}</span> untuk konfirmasi
              </span>
              <input
                value={typed}
                onChange={(e) => {
                  setTyped(e.target.value);
                  setError(null);
                }}
                autoComplete="off"
                spellCheck={false}
                placeholder={item.code}
                aria-label={`Ketik ${item.code} untuk konfirmasi`}
                className={cn(M_INPUT, "font-semibold tabular-nums md:text-[14px]")}
                data-purge-input=""
              />
            </label>
            {error && (
              <p role="alert" className="rounded-xl bg-[#FEF6E7] px-3 py-2 text-[13px] font-medium text-[#92400E]">
                {error}
              </p>
            )}
          </div>
        )}
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" onClick={onClose} disabled={busy} className="h-10 rounded-[12px] px-4 text-[13.5px] font-semibold text-[#475569] hover:bg-[#F1F5F9]">
            Batal
          </button>
          <button
            type="button"
            onClick={() => void submit()}
            disabled={!match || busy}
            data-purge-confirm=""
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-[12px] bg-[#B91C1C] px-4 text-[13.5px] font-semibold text-white hover:bg-[#991B1B] disabled:cursor-not-allowed disabled:opacity-40"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />} Hapus Permanen
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
