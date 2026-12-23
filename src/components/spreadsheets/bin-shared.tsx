"use client";

import React, { useEffect, useState } from "react";
import { Archive, Loader2, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { MField, M_INPUT, MobilePrimaryButton, MobileSheet, useIsMobile } from "@/components/shared/mobile-sheet";
import { cn } from "@/lib/utils";
import { rp } from "@/lib/finance-ledger";
import { apiJson, type BinTarget, type LeaseItem, type TxnItem } from "@/components/spreadsheets/types";

export type BinAction = "SOFT_DELETE" | "ARCHIVE" | "UNARCHIVE" | "RESTORE";
type BinResult = { ok: true; kind: "txn"; item: TxnItem; message: string } | { ok: true; kind: "lease"; item: LeaseItem; message: string } | { ok: false; error: string };

/** Jalankan aksi Sampah & Arsip lewat PATCH { action } pada transaksi atau kontrak sewa. */
export async function runBinAction(kind: "txn" | "lease", id: string, action: BinAction, deleteReason?: string): Promise<BinResult> {
  const url = kind === "txn" ? `/api/finance/transactions/${id}` : `/api/finance/leases/${id}`;
  const res = await apiJson<{ transaction?: TxnItem; lease?: LeaseItem; message: string }>(url, {
    method: "PATCH",
    body: JSON.stringify(deleteReason !== undefined ? { action, deleteReason } : { action }),
  });
  if (!res.ok) return res;
  return kind === "txn" ? { ok: true, kind, item: res.data.transaction!, message: res.data.message } : { ok: true, kind, item: res.data.lease!, message: res.data.message };
}

export const binCode = (t: BinTarget) => (t.kind === "txn" ? t.item.transactionCode : t.item.contractCode);
const binSummary = (t: BinTarget) =>
  t.kind === "txn" ? `${t.item.description} · ${rp(t.item.amountIdr)}` : `${t.item.clientName} · ${rp(t.item.recurringFeeIdr)} per tagihan`;

export const BIN_HINT = "Data akan dipindahkan ke Sampah dan dapat dipulihkan kapan saja.";

/** Tombol aksi kecil di kolom Aksi tabel desktop. */
export const ROW_ACTION = "inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-[8px] px-2 text-[12px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/30";

/**
 * Modal "Hapus ke Sampah" dengan alasan wajib (min. 5 karakter).
 * Desktop: dialog tengah. HP: bottom sheet dengan tombol "Pindahkan ke Sampah" lebar penuh di kaki.
 */
export function BinDeleteDialog({
  target,
  onClose,
  onDone,
}: {
  target: BinTarget | null;
  onClose: () => void;
  onDone: (r: Extract<BinResult, { ok: true }>) => void;
}) {
  const mobile = useIsMobile();
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!target) return;
    setReason("");
    setError(null);
  }, [target]);

  const valid = reason.trim().length >= 5;

  async function submit() {
    if (!target) return;
    if (!valid) {
      setError("Tulis alasan penghapusan minimal 5 karakter.");
      return;
    }
    setBusy(true);
    setError(null);
    const r = await runBinAction(target.kind, target.item.id, "SOFT_DELETE", reason.trim());
    setBusy(false);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    onDone(r);
  }

  const close = (open: boolean) => !open && !busy && onClose();
  const code = target ? binCode(target) : "";
  const field = (
    <MField label="Alasan Penghapusan (wajib, min. 5 karakter)" hint={BIN_HINT}>
      <textarea
        rows={3}
        value={reason}
        onChange={(e) => {
          setReason(e.target.value);
          setError(null);
        }}
        placeholder="Mis. salah input nominal, transaksi ganda…"
        className={cn(M_INPUT, "h-auto resize-none py-2.5 md:text-[13.5px]")}
        data-bin-reason=""
        maxLength={300}
      />
    </MField>
  );
  const summary = target && (
    <p className="rounded-2xl bg-[#F8FAF9] px-3.5 py-2.5 text-[13px] tabular-nums text-[#0F172A]">{binSummary(target)}</p>
  );
  const err = error && (
    <p role="alert" className="rounded-xl bg-[#FEF6E7] px-3 py-2 text-[13px] font-medium text-[#92400E]">
      {error}
    </p>
  );

  if (mobile) {
    return (
      <MobileSheet
        open={target !== null}
        onOpenChange={close}
        title={`Hapus ${code}?`}
        description="Pindahkan ke Sampah"
        dataSheet="bin-delete"
        footer={
          <MobilePrimaryButton onClick={() => void submit()} disabled={busy || !valid} data-bin-confirm="" className="bg-[#B91C1C] active:bg-[#991B1B] disabled:bg-[#B91C1C]/40">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />} Pindahkan ke Sampah
          </MobilePrimaryButton>
        }
      >
        <div className="space-y-3.5">
          {summary}
          {field}
          {err}
        </div>
      </MobileSheet>
    );
  }

  return (
    <Dialog open={target !== null} onOpenChange={close}>
      <DialogContent className="max-w-md" data-bin-dialog="">
        <DialogHeader>
          <DialogTitle className="pr-8">Hapus {code} ke Sampah?</DialogTitle>
          <DialogDescription>Item hilang dari daftar aktif, KPI, dan laporan sampai dipulihkan.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          {summary}
          {field}
          {err}
        </div>
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" onClick={onClose} disabled={busy} className="h-10 rounded-[12px] px-4 text-[13.5px] font-semibold text-[#475569] hover:bg-[#F1F5F9]">
            Batal
          </button>
          <button
            type="button"
            onClick={() => void submit()}
            disabled={busy || !valid}
            data-bin-confirm=""
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-[12px] bg-[#B91C1C] px-4 text-[13.5px] font-semibold text-white hover:bg-[#991B1B] disabled:opacity-50"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />} Pindahkan ke Sampah
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Deret "Tindakan lain" di bottom sheet detail mobile: Arsipkan + Hapus. */
export function BinSheetActions({ onArchive, onDelete, archiving }: { onArchive: () => void; onDelete: () => void; archiving?: boolean }) {
  return (
    <div className="space-y-2 border-t border-[#0F4C3A]/[0.08] pt-3.5" data-bin-actions="">
      <p className="text-[12px] font-semibold uppercase tracking-wide text-[#64748B]">Tindakan lain</p>
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={onArchive}
          disabled={archiving}
          data-bin-archive=""
          className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border border-[#475569]/20 bg-[#F8FAF9] text-[13.5px] font-semibold text-[#475569] active:scale-[0.99] disabled:opacity-60"
        >
          {archiving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Archive className="h-4 w-4" />} Arsipkan
        </button>
        <button
          type="button"
          onClick={onDelete}
          data-bin-delete=""
          className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border border-[#B91C1C]/20 bg-[#FEF2F2] text-[13.5px] font-semibold text-[#B91C1C] active:scale-[0.99]"
        >
          <Trash2 className="h-4 w-4" /> Hapus
        </button>
      </div>
    </div>
  );
}

