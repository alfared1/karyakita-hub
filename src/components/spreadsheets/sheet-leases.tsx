"use client";

import React, { useEffect, useState } from "react";
import { Archive, CalendarClock, CalendarRange, Loader2, Plus, ReceiptText, Repeat, Trash2, Users } from "lucide-react";
import type { FinancePaymentMethod, IjarahBillingCycle, IjarahPackage, IjarahStatus } from "@prisma/client";
import { cn } from "@/lib/utils";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  CYCLE_LABEL,
  IJARAH_ORDER,
  IJARAH_PACKAGES,
  LEASE_STATUS_LABEL,
  PAYMENT_LABEL,
  paymentChoices,
  advanceDueDate,
  aggregateLeases,
  dateFromInput,
  recurringFee,
  rp,
  toYmd,
} from "@/lib/finance-ledger";
import { KpiCard } from "@/components/finance-report/report-ui";
import { apiJson, type LeaseItem, type TxnItem } from "@/components/spreadsheets/types";
import { FIELD } from "@/components/spreadsheets/sheet-transactions";
import { LeaseCreateSheet, LeaseDetailSheet, LeaseMobileList } from "@/components/spreadsheets/sheet-mobile";
import { ROW_ACTION } from "@/components/spreadsheets/bin-shared";

const COLS = ["ID_Kontrak", "Nama_Klien", "Paket_Ijarah", "Siklus", "Setup_Awal_IDR", "Tagihan_Berkala_IDR", "Tgl_Mulai", "Jatuh_Tempo_Berikutnya", "Status"];
const CELL = "whitespace-nowrap border-b border-r border-[rgba(15,76,58,0.06)] px-2.5 py-2";
const COL_MIN = ["", "min-w-[190px]", "min-w-[250px]", "min-w-[124px]", "", "", "", "min-w-[170px]", "min-w-[140px]"];
const INPUT = cn(FIELD, "ring-0 border-[rgba(15,76,58,0.18)] focus:ring-2");

type LeaseKey = "clientName" | "packageType" | "billingCycle" | "setupFeeIdr" | "recurringFeeIdr" | "startDate" | "nextDueDate" | "status";

export function SheetLeases({
  leases,
  onLease,
  onTransaction,
  notify,
  createRequest,
  onCreateRequestUsed,
  onArchive,
  onDelete,
  archivingId,
}: {
  leases: LeaseItem[];
  onLease: (l: LeaseItem) => void;
  onTransaction: (t: TxnItem) => void;
  notify: (msg: string, tone?: "ok" | "error") => void;
  /** Permintaan dari FAB mobile: buka form Tambah Klien Sewa. */
  createRequest: boolean;
  onCreateRequestUsed: () => void;
  /** Sampah & Arsip: arsipkan 1 klik, atau buka modal hapus ke Sampah. */
  onArchive: (l: LeaseItem) => void;
  onDelete: (l: LeaseItem) => void;
  archivingId: string | null;
}) {
  const [detailId, setDetailId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  useEffect(() => {
    if (!createRequest) return;
    setCreateOpen(true);
    onCreateRequestUsed();
  }, [createRequest, onCreateRequestUsed]);
  const agg = aggregateLeases(leases);
  const [saving, setSaving] = useState<string | null>(null);
  const [draft, setDraft] = useState<null | { clientName: string; packageType: IjarahPackage; billingCycle: IjarahBillingCycle; startDate: string }>(null);
  const [draftError, setDraftError] = useState<string | null>(null);
  const [pay, setPay] = useState<LeaseItem | null>(null);
  const [payForm, setPayForm] = useState<{ date: string; paymentMethod: FinancePaymentMethod; includeSetup: boolean }>({ date: toYmd(new Date()), paymentMethod: "BSI_7350300672", includeSetup: false });
  const [payError, setPayError] = useState<string | null>(null);
  const [paying, setPaying] = useState(false);

  async function patch(l: LeaseItem, data: Partial<Record<LeaseKey, string | number>>) {
    setSaving(l.id);
    const res = await apiJson<{ lease: LeaseItem }>(`/api/finance/leases/${l.id}`, { method: "PATCH", body: JSON.stringify(data) });
    setSaving(null);
    if (!res.ok) notify(res.error, "error");
    else onLease(res.data.lease);
  }

  async function create() {
    if (!draft) return;
    setSaving("draft");
    setDraftError(null);
    const res = await apiJson<{ lease: LeaseItem }>("/api/finance/leases", { method: "POST", body: JSON.stringify(draft) });
    setSaving(null);
    if (!res.ok) {
      setDraftError(res.error);
      return;
    }
    onLease(res.data.lease);
    notify(`${res.data.lease.contractCode} tersimpan dengan tarif resmi ${IJARAH_PACKAGES[draft.packageType].code}.`);
    setDraft(null);
  }

  async function recordPayment() {
    if (!pay) return;
    setPaying(true);
    setPayError(null);
    const res = await apiJson<{ lease: LeaseItem; transaction: TxnItem }>(`/api/finance/leases/${pay.id}/record-payment`, { method: "POST", body: JSON.stringify(payForm) });
    setPaying(false);
    if (!res.ok) {
      setPayError(res.error);
      return;
    }
    onLease(res.data.lease);
    onTransaction(res.data.transaction);
    notify(`${res.data.transaction.transactionCode} tercatat · jatuh tempo maju ke ${toYmd(res.data.lease.nextDueDate)}.`);
    setPay(null);
  }

  const now = Date.now();
  const payAmount = pay ? pay.recurringFeeIdr + (payForm.includeSetup ? pay.setupFeeIdr : 0) : 0;

  return (
    <div className="space-y-4" data-sheet-leases="">
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <KpiCard label="Klien Sewa Aktif" icon={Users} value={String(agg.activeClients)} hint="Status Aktif & Jatuh Tempo" />
        <KpiCard label="Estimasi MRR (Bulanan)" icon={Repeat} value={rp(agg.mrr)} tone="emerald" hint="Kontrak tahunan dihitung ÷ 12" />
        <KpiCard label="Estimasi ARR (Tahunan)" icon={CalendarRange} value={rp(agg.arr)} tone="emerald" hint="MRR × 12" />
        <KpiCard label="Tagihan Jatuh Tempo ≤ 7 Hari" icon={CalendarClock} value={String(agg.dueSoon)} tone={agg.dueSoon ? "amber" : "ink"} hint="Termasuk yang sudah lewat" />
      </div>

      <LeaseMobileList leases={leases} onOpen={(l) => setDetailId(l.id)} />
      <LeaseDetailSheet
        lease={leases.find((l) => l.id === detailId) ?? null}
        busy={saving === detailId}
        onClose={() => setDetailId(null)}
        onPatch={(l, data) => void patch(l, data)}
        onPay={(l) => {
          setDetailId(null);
          setPay(l);
          setPayError(null);
          setPayForm({ date: toYmd(new Date()), paymentMethod: "BSI_7350300672", includeSetup: false });
        }}
        onArchive={(l) => {
          setDetailId(null);
          onArchive(l);
        }}
        onDeleteRequest={(l) => {
          setDetailId(null);
          onDelete(l);
        }}
      />
      <LeaseCreateSheet open={createOpen} onClose={() => setCreateOpen(false)} onCreated={onLease} notify={notify} />

      <div className="hidden overflow-x-auto rounded-[14px] border border-[rgba(15,76,58,0.10)] bg-white md:block print:block print:overflow-visible">
        <table className="w-full min-w-[1760px] border-collapse text-[13px] print:min-w-0 print:text-[9.5px]" data-lease-grid="">
          <thead className="bg-[#EEF5F2]">
            <tr>
              {COLS.map((c, i) => (
                <th key={c} className={cn("whitespace-nowrap border-b border-r border-[rgba(15,76,58,0.10)] px-2.5 py-2 text-left font-heading text-[11.5px] font-bold text-[#0F4C3A]", COL_MIN[i], (i === 4 || i === 5) && "text-right")}>{c}</th>
              ))}
              <th className="border-b border-[rgba(15,76,58,0.10)] px-2.5 py-2 text-left font-heading text-[11.5px] font-bold text-[#0F4C3A] print:hidden">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {leases.length === 0 && (
              <tr><td colSpan={10} className="px-4 py-10 text-center text-[13px] text-[#5F6B66]">Belum ada kontrak sewa terkelola.</td></tr>
            )}
            {leases.map((l) => {
              const due = new Date(l.nextDueDate).getTime();
              const soon = l.status !== "BERHENTI" && due <= now + 7 * 86_400_000;
              const busy = saving === l.id;
              return (
                <tr key={l.id} data-lease-row={l.contractCode} className={cn("align-middle", l.status === "BERHENTI" ? "bg-[#FAFAFA] text-[#8A9792]" : "hover:bg-[#F8FAF9]")}>
                  <td className={cn(CELL, "font-semibold tabular-nums text-[#0F4C3A]")}>{l.contractCode}</td>
                  <td className={cn(CELL, "p-1")}>
                    <input aria-label={`Nama klien ${l.contractCode}`} defaultValue={l.clientName} onBlur={(e) => e.target.value.trim() && e.target.value !== l.clientName && void patch(l, { clientName: e.target.value.trim() })} onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()} className={INPUT} />
                  </td>
                  <td className={cn(CELL, "p-1")}>
                    <select
                      aria-label={`Paket ${l.contractCode}`}
                      data-lease-package={l.contractCode}
                      value={l.packageType}
                      onChange={(e) => {
                        const pkg = e.target.value as IjarahPackage;
                        void patch(l, { packageType: pkg, setupFeeIdr: IJARAH_PACKAGES[pkg].setupIdr, recurringFeeIdr: recurringFee(pkg, l.billingCycle) });
                      }}
                      className={INPUT}
                    >
                      {IJARAH_ORDER.map((k) => <option key={k} value={k}>{IJARAH_PACKAGES[k].name}</option>)}
                    </select>
                  </td>
                  <td className={cn(CELL, "p-1")}>
                    <select
                      aria-label={`Siklus ${l.contractCode}`}
                      value={l.billingCycle}
                      onChange={(e) => {
                        const cycle = e.target.value as IjarahBillingCycle;
                        void patch(l, { billingCycle: cycle, recurringFeeIdr: recurringFee(l.packageType, cycle) });
                      }}
                      className={INPUT}
                    >
                      {(["BULANAN", "TAHUNAN"] as const).map((c) => <option key={c} value={c}>{CYCLE_LABEL[c]}</option>)}
                    </select>
                  </td>
                  <td className={cn(CELL, "text-right tabular-nums")}>{rp(l.setupFeeIdr)}</td>
                  <td className={cn(CELL, "text-right font-semibold tabular-nums")}>{rp(l.recurringFeeIdr)}</td>
                  <td className={cn(CELL, "tabular-nums")}>{toYmd(l.startDate)}</td>
                  <td className={cn(CELL, "p-1")}>
                    <input type="date" aria-label={`Jatuh tempo ${l.contractCode}`} value={toYmd(l.nextDueDate)} onChange={(e) => e.target.value && void patch(l, { nextDueDate: e.target.value })} className={cn(INPUT, soon && "border-[#B45309]/50 text-[#B45309]")} />
                  </td>
                  <td className={cn(CELL, "p-1")}>
                    <select aria-label={`Status ${l.contractCode}`} value={l.status} onChange={(e) => void patch(l, { status: e.target.value as IjarahStatus })} className={INPUT}>
                      {(["AKTIF", "JATUH_TEMPO", "BERHENTI"] as const).map((s) => <option key={s} value={s}>{LEASE_STATUS_LABEL[s]}</option>)}
                    </select>
                  </td>
                  <td className="border-b border-[rgba(15,76,58,0.06)] px-2 py-1 print:hidden">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        data-record-payment={l.contractCode}
                        disabled={l.status === "BERHENTI"}
                        onClick={() => { setPay(l); setPayError(null); setPayForm({ date: toYmd(new Date()), paymentMethod: "BSI_7350300672", includeSetup: false }); }}
                        className="inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-[8px] bg-[#0F4C3A] px-2.5 text-[12px] font-semibold text-white hover:bg-[#0B3B2D] disabled:bg-[#0F4C3A]/30"
                      >
                        <ReceiptText className="h-3.5 w-3.5" /> Catat Bayar → Transaksi
                      </button>
                      <button type="button" data-archive-lease={l.contractCode} disabled={archivingId === l.id} onClick={() => onArchive(l)} className={cn(ROW_ACTION, "h-8 text-[#475569] hover:bg-[#F1F5F9] disabled:opacity-60")}>
                        {archivingId === l.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Archive className="h-3.5 w-3.5" />} Arsipkan
                      </button>
                      <button type="button" data-delete-lease={l.contractCode} onClick={() => onDelete(l)} className={cn(ROW_ACTION, "h-8 text-[#B91C1C] hover:bg-[#FEF2F2]")}>
                        <Trash2 className="h-3.5 w-3.5" /> Hapus
                      </button>
                      {busy && <Loader2 className="h-4 w-4 animate-spin text-[#0F4C3A]" />}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot className="print:hidden">
            {draft && (
              <tr className="bg-[#F8FAF9]" data-lease-draft="">
                <td className={cn(CELL, "text-[12px] text-[#8A9792]")}>Otomatis</td>
                <td className={cn(CELL, "p-1")}><input autoFocus aria-label="Nama klien baru" placeholder="Nama klien" value={draft.clientName} onChange={(e) => setDraft({ ...draft, clientName: e.target.value })} onKeyDown={(e) => e.key === "Enter" && void create()} className={INPUT} /></td>
                <td className={cn(CELL, "p-1")}>
                  <select aria-label="Paket baru" value={draft.packageType} onChange={(e) => setDraft({ ...draft, packageType: e.target.value as IjarahPackage })} className={INPUT}>
                    {IJARAH_ORDER.map((k) => <option key={k} value={k}>{IJARAH_PACKAGES[k].name}</option>)}
                  </select>
                </td>
                <td className={cn(CELL, "p-1")}>
                  <select aria-label="Siklus baru" value={draft.billingCycle} onChange={(e) => setDraft({ ...draft, billingCycle: e.target.value as IjarahBillingCycle })} className={INPUT}>
                    {(["BULANAN", "TAHUNAN"] as const).map((c) => <option key={c} value={c}>{CYCLE_LABEL[c]}</option>)}
                  </select>
                </td>
                <td className={cn(CELL, "text-right tabular-nums text-[#5F6B66]")}>{rp(IJARAH_PACKAGES[draft.packageType].setupIdr)}</td>
                <td className={cn(CELL, "text-right tabular-nums text-[#5F6B66]")}>{rp(recurringFee(draft.packageType, draft.billingCycle))}</td>
                <td className={cn(CELL, "p-1")}><input type="date" aria-label="Tanggal mulai" value={draft.startDate} onChange={(e) => setDraft({ ...draft, startDate: e.target.value })} className={INPUT} /></td>
                <td className={cn(CELL, "tabular-nums text-[12px] text-[#8A9792]")}>{draft.startDate ? toYmd(advanceDueDate(dateFromInput(draft.startDate), draft.billingCycle)) : "—"}</td>
                <td className={cn(CELL, "text-[12px] text-[#8A9792]")}>Aktif</td>
                <td className="px-2 py-1">
                  <div className="flex gap-1">
                    <button type="button" data-lease-save="" disabled={saving === "draft"} onClick={() => void create()} className="inline-flex h-8 items-center gap-1 rounded-[8px] bg-[#0F4C3A] px-2.5 text-[12px] font-semibold text-white disabled:opacity-60">
                      {saving === "draft" && <Loader2 className="h-3.5 w-3.5 animate-spin" />} Simpan
                    </button>
                    <button type="button" onClick={() => setDraft(null)} className="h-8 rounded-[8px] px-2 text-[12px] font-semibold text-[#5F6B66] hover:bg-[#EEF5F2]">Tutup</button>
                  </div>
                </td>
              </tr>
            )}
            <tr>
              <td colSpan={10} className="px-2 py-1.5">
                {draftError && <p role="alert" className="mb-1 px-1 text-[12.5px] font-medium text-[#B45309]">{draftError}</p>}
                {!draft && (
                  <button type="button" data-add-lease="" onClick={() => setDraft({ clientName: "", packageType: "S1_LANDING_PAGE_TERKELOLA", billingCycle: "BULANAN", startDate: toYmd(new Date()) })} className="inline-flex h-8 items-center gap-1.5 rounded-[9px] px-2.5 text-[13px] font-semibold text-[#0F4C3A] hover:bg-[#EEF5F2]">
                    <Plus className="h-4 w-4" /> Tambah Kontrak Sewa
                  </button>
                )}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="hidden text-[12px] text-[#8A9792] md:block print:hidden">Tarif setup & tagihan berkala terisi otomatis sesuai tarif resmi S1–S3 saat paket atau siklus diganti.</p>

      <Dialog open={pay !== null} onOpenChange={(open) => !open && !paying && setPay(null)}>
        <DialogContent data-payment-dialog="">
          <DialogHeader>
            <DialogTitle>Catat Bayar · {pay?.contractCode}</DialogTitle>
            <DialogDescription>
              Membuat baris Pemasukan (WebTech) di Data_Transaksi dan memajukan jatuh tempo {pay ? (pay.billingCycle === "BULANAN" ? "+1 bulan" : "+1 tahun") : ""} dalam satu proses.
            </DialogDescription>
          </DialogHeader>
          {pay && (
            <div className="space-y-3">
              <p className="rounded-[12px] bg-[#F8FAF9] px-3 py-2 text-[13px] text-[#18221F]">{pay.clientName} · {IJARAH_PACKAGES[pay.packageType].name} · {CYCLE_LABEL[pay.billingCycle]}</p>
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-[12.5px] font-semibold text-[#5F6B66]">Tanggal bayar</span>
                  <input type="date" value={payForm.date} onChange={(e) => setPayForm({ ...payForm, date: e.target.value })} className={INPUT} />
                </label>
                <label className="space-y-1">
                  <span className="text-[12.5px] font-semibold text-[#5F6B66]">Metode rekening</span>
                  <select value={payForm.paymentMethod} onChange={(e) => setPayForm({ ...payForm, paymentMethod: e.target.value as FinancePaymentMethod })} className={INPUT}>
                    {paymentChoices().map((o) => <option key={o.value} value={o.value} disabled={o.legacy}>{o.label}</option>)}
                  </select>
                </label>
              </div>
              <label className="flex items-center gap-2 text-[13px] text-[#18221F]">
                <input type="checkbox" data-include-setup="" checked={payForm.includeSetup} onChange={(e) => setPayForm({ ...payForm, includeSetup: e.target.checked })} className="h-4 w-4 accent-[#0F4C3A]" />
                Sertakan biaya setup awal ({rp(pay.setupFeeIdr)})
              </label>
              <p className="flex items-baseline justify-between rounded-[12px] bg-[#EEF5F2] px-3 py-2 text-[13px] text-[#0F4C3A]">
                <span className="font-semibold">Nominal transaksi</span>
                <span className="font-heading text-[16px] font-bold tabular-nums" data-payment-amount="">{rp(payAmount)}</span>
              </p>
            </div>
          )}
          {payError && <p role="alert" className="mt-2 text-[12.5px] font-medium text-[#B45309]">{payError}</p>}
          <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" onClick={() => setPay(null)} disabled={paying} className="h-10 rounded-[12px] px-4 text-[13.5px] font-semibold text-[#5F6B66] hover:bg-[#EEF5F2]">Batal</button>
            <button type="button" data-payment-confirm="" onClick={() => void recordPayment()} disabled={paying} className="inline-flex h-10 items-center justify-center gap-1.5 rounded-[12px] bg-[#0F4C3A] px-4 text-[13.5px] font-semibold text-white hover:bg-[#0B3B2D] disabled:opacity-60">
              {paying && <Loader2 className="h-4 w-4 animate-spin" />} Catat Pembayaran
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
