"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Ban, ChevronDown, ChevronRight, Loader2, Paperclip, ReceiptText, Search } from "lucide-react";
import type { FinanceCategory, FinancePaymentMethod, FinanceTxnType, IjarahBillingCycle, IjarahPackage, IjarahStatus } from "@prisma/client";
import { cn } from "@/lib/utils";
import {
  CATEGORY_LABEL,
  CATEGORY_ORDER,
  CYCLE_LABEL,
  IJARAH_ORDER,
  IJARAH_PACKAGES,
  LEASE_STATUS_LABEL,
  PAYMENT_LABEL,
  paymentChoices,
  REPORT_MONTHS,
  STATUS_LABEL,
  advanceDueDate,
  dateFromInput,
  monthShort,
  recurringFee,
  rp,
  toYmd,
  wibStamp,
} from "@/lib/finance-ledger";
import { Chip, ChipRow, M_INPUT, M_ROW, MBadge, MField, MobilePrimaryButton, MobileSheet, RoundAction } from "@/components/shared/mobile-sheet";
import { apiJson, type LeaseItem, type TxnItem } from "@/components/spreadsheets/types";
import { MasterPicker, emptyDraft, type Draft } from "@/components/spreadsheets/txn-shared";
import { BinSheetActions } from "@/components/spreadsheets/bin-shared";
import { ProofButton, ProofLightbox, ProofUploader } from "@/components/finance-proof/proof-ui";
import { txnVerification } from "@/components/finance-proof/verified-ledger-list";
import { CHANNEL_SHORT, proofRequiredFor } from "@/lib/finance-proof-shared";
import { ExpandableTextarea } from "@/components/ui/expandable-textarea";

type Filters = { q: string; month: string; type: "" | FinanceTxnType; category: "" | FinanceCategory; status: "" | TxnItem["status"] };

const statusTone = (s: TxnItem["status"]) => (s === "SELESAI" ? "emerald" : s === "DP_50" ? "amber" : "slate");
const leaseTone = (s: IjarahStatus) => (s === "AKTIF" ? "emerald" : s === "JATUH_TEMPO" ? "amber" : "slate");
const fmtDate = (d: string) => new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" }).format(new Date(d));

/* ───────────── Catat Transaksi: daftar kartu mobile ───────────── */

export function TxnMobileList({
  rows,
  visible,
  filters,
  onFilters,
  onOpen,
}: {
  rows: TxnItem[];
  visible: TxnItem[];
  filters: Filters;
  onFilters: (f: Filters) => void;
  onOpen: (t: TxnItem) => void;
}) {
  const set = (patch: Partial<Filters>) => onFilters({ ...filters, ...patch });
  const toggleType = (t: FinanceTxnType) => set({ type: filters.type === t ? "" : t });
  const toggleStatus = (s: TxnItem["status"]) => set({ status: filters.status === s ? "" : s });

  return (
    <div className="space-y-3 md:hidden print:hidden" data-txn-mobile="">
      <label className="relative block">
        <span className="sr-only">Cari transaksi</span>
        <Search aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
        <input
          type="search"
          value={filters.q}
          onChange={(e) => set({ q: e.target.value })}
          placeholder="Cari ID, keterangan, klien…"
          className={cn(M_INPUT, "rounded-xl pl-10")}
          data-txn-search=""
        />
      </label>

      <ChipRow label="Filter transaksi">
        <span className="relative inline-flex shrink-0">
          <select
            aria-label="Filter bulan"
            value={filters.month}
            onChange={(e) => set({ month: e.target.value })}
            className={cn(
              "h-8 appearance-none rounded-full border pl-3 pr-7 text-[12.5px] font-semibold outline-none",
              filters.month ? "border-[#0F4C3A] bg-[#0F4C3A] text-white" : "border-[#0F4C3A]/15 bg-[#F8FAF9] text-[#0F4C3A]"
            )}
          >
            <option value="">Semua Bulan</option>
            {REPORT_MONTHS.map((m) => <option key={m} value={m}>{monthShort(m)}</option>)}
          </select>
          <ChevronDown aria-hidden className={cn("pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2", filters.month ? "text-white" : "text-[#0F4C3A]")} />
        </span>
        <Chip active={!filters.type && !filters.status && !filters.category} onClick={() => set({ type: "", status: "", category: "" })}>Semua</Chip>
        <Chip active={filters.type === "PEMASUKAN"} onClick={() => toggleType("PEMASUKAN")}>Uang Masuk</Chip>
        <Chip active={filters.type === "PENGELUARAN"} onClick={() => toggleType("PENGELUARAN")}>Uang Keluar</Chip>
        <Chip active={filters.status === "DP_50"} onClick={() => toggleStatus("DP_50")}>DP 50%</Chip>
        <Chip active={filters.status === "DIBATALKAN"} onClick={() => toggleStatus("DIBATALKAN")}>Dibatalkan</Chip>
        <span aria-hidden className="my-1.5 w-px shrink-0 bg-[#0F4C3A]/15" />
        {CATEGORY_ORDER.map((c) => (
          <Chip key={c} active={filters.category === c} onClick={() => set({ category: filters.category === c ? "" : c })}>{CATEGORY_LABEL[c]}</Chip>
        ))}
      </ChipRow>

      {visible.length === 0 ? (
        <div className="rounded-2xl border border-[#0F4C3A]/10 bg-white px-4 py-10 text-center text-[13px] text-[#64748B]">
          {rows.length === 0 ? "Belum ada transaksi. Tekan tombol + untuk mencatat yang pertama." : "Tidak ada transaksi yang cocok dengan filter."}
        </div>
      ) : (
        <ul className="divide-y divide-[#0F4C3A]/[0.06] overflow-hidden rounded-2xl border border-[#0F4C3A]/10 bg-white">
          {visible.map((t) => {
            const cancelled = t.status === "DIBATALKAN";
            return (
              <li key={t.id}>
                <button type="button" className={M_ROW} onClick={() => onOpen(t)} data-txn-card={t.transactionCode}>
                  <span className="min-w-0 flex-1">
                    <span className={cn("block truncate text-[14px] font-semibold", cancelled ? "text-[#64748B] line-through" : "text-[#0F172A]")}>{t.description}</span>
                    <span className="mt-0.5 flex min-w-0 items-center gap-1 text-xs tabular-nums text-[#64748B]">
                      {t.proofUrl && <Paperclip aria-label="Ada bukti" className="h-3 w-3 shrink-0 text-[#0F4C3A]" data-row-proof="" />}
                      <span className="truncate">{fmtDate(t.date)} · {CATEGORY_LABEL[t.category]} · {t.counterparty}</span>
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1">
                    <span
                      className={cn(
                        "text-[14px] font-bold tabular-nums",
                        cancelled ? "text-[#94A3B8] line-through" : t.type === "PEMASUKAN" ? "text-[#0F4C3A]" : "text-[#B45309]"
                      )}
                    >
                      {t.type === "PEMASUKAN" ? "+" : "−"}
                      {rp(t.amountIdr)}
                    </span>
                    <MBadge tone={statusTone(t.status)}>{STATUS_LABEL[t.status]}</MBadge>
                  </span>
                  <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-slate-400" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/* ───────────── Form transaksi (tambah / ubah) dalam bottom sheet ───────────── */

export type TxnSheetMode = null | { kind: "create"; seed?: Partial<Draft> } | { kind: "edit"; id: string };

const draftOf = (t: TxnItem): Draft => ({
  date: toYmd(t.date),
  type: t.type,
  category: t.category,
  description: t.description,
  counterparty: t.counterparty,
  paymentMethod: t.paymentMethod,
  amountIdr: String(t.amountIdr),
  status: t.status === "DP_50" ? "DP_50" : "SELESAI",
  proofUrl: t.proofUrl ?? "",
});

export function TxnFormSheet({
  mode,
  rows,
  onClose,
  onSaved,
  notify,
  onCancelRequest,
  onArchive,
  onDeleteRequest,
}: {
  mode: TxnSheetMode;
  rows: TxnItem[];
  onClose: () => void;
  onSaved: (t: TxnItem) => void;
  notify: (msg: string, tone?: "ok" | "error") => void;
  onCancelRequest: (t: TxnItem) => void;
  onArchive: (t: TxnItem) => void;
  onDeleteRequest: (t: TxnItem) => void;
}) {
  const txn = mode?.kind === "edit" ? rows.find((r) => r.id === mode.id) ?? null : null;
  const [form, setForm] = useState<Draft>(emptyDraft);
  const [error, setError] = useState<string | null>(null);
  const [proofError, setProofError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);

  useEffect(() => {
    if (!mode) return;
    setError(null);
    setProofError(null);
    if (mode.kind === "create") setForm({ ...emptyDraft(), ...mode.seed });
    else {
      const t = rows.find((r) => r.id === mode.id);
      if (t) setForm(draftOf(t));
    }
    // Hanya saat sheet dibuka; perubahan `rows` sesudahnya tidak menimpa isian.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  const locked = txn?.status === "DIBATALKAN";
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setForm((f) => ({ ...f, [k]: v }));

  async function save() {
    if (!txn && proofRequiredFor(form.type) && !form.proofUrl) {
      setProofError("Pengeluaran wajib disertai bukti (nota / bukti transfer).");
      setError("Unggah bukti pengeluaran dulu sebelum menyimpan.");
      return;
    }
    setSaving(true);
    setError(null);
    const amount = Number(form.amountIdr.replace(/[^\d]/g, ""));
    let res;
    if (!txn) {
      res = await apiJson<{ transaction: TxnItem }>("/api/finance/transactions", {
        method: "POST",
        body: JSON.stringify({ ...form, amountIdr: amount, proofUrl: form.proofUrl || null }),
      });
    } else {
      const base = draftOf(txn);
      const diff: Record<string, unknown> = {};
      (Object.keys(form) as (keyof Draft)[]).forEach((k) => {
        if (form[k] !== base[k]) diff[k] = k === "amountIdr" ? amount : k === "proofUrl" ? form.proofUrl || null : form[k];
      });
      if (Object.keys(diff).length === 0) {
        setSaving(false);
        onClose();
        return;
      }
      res = await apiJson<{ transaction: TxnItem }>(`/api/finance/transactions/${txn.id}`, { method: "PATCH", body: JSON.stringify(diff) });
    }
    setSaving(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    onSaved(res.data.transaction);
    notify(txn ? `${res.data.transaction.transactionCode} diperbarui.` : `${res.data.transaction.transactionCode} tersimpan.`);
    onClose();
  }

  const title = !mode ? "" : txn ? txn.transactionCode : form.type === "PEMASUKAN" ? "Catat Uang Masuk" : "Catat Uang Keluar";

  return (
    <MobileSheet
      open={mode !== null && (mode.kind === "create" || txn !== null)}
      onOpenChange={(o) => !o && !saving && onClose()}
      title={title}
      description={txn ? `Dicatat ${txn.recordedByName} · sinkron ${wibStamp(txn.updatedAt)}` : "Tersimpan langsung ke Neon PostgreSQL"}
      dataSheet="txn-form"
      floating={
        txn && !locked ? (
          <>
            <RoundAction label="Batalkan transaksi" tone="amber" data-sheet-cancel="" onClick={() => onCancelRequest(txn)}>
              <Ban className="h-[18px] w-[18px]" />
            </RoundAction>
          </>
        ) : undefined
      }
      footer={
        locked ? undefined : (
          <MobilePrimaryButton onClick={() => void save()} disabled={saving} data-sheet-save="">
            {saving && <Loader2 className="h-4 w-4 animate-spin" />} {txn ? "Simpan Perubahan" : "Simpan Transaksi"}
          </MobilePrimaryButton>
        )
      }
    >
      {locked && txn ? (
        <div className="space-y-3">
          <p className="rounded-2xl bg-[#F1F5F9] px-3.5 py-3 text-[13px] text-[#475569]">
            Transaksi ini dibatalkan dan terkunci. Alasan: <span className="font-semibold text-[#0F172A]">{txn.cancelReason}</span>
          </p>
          <dl className="divide-y divide-[#0F4C3A]/[0.06] rounded-2xl border border-[#0F4C3A]/10 text-[13.5px]">
            {[
              ["Tanggal", fmtDate(txn.date)],
              ["Keterangan", txn.description],
              ["Klien / Vendor", txn.counterparty],
              ["Kategori", CATEGORY_LABEL[txn.category]],
              ["Metode", PAYMENT_LABEL[txn.paymentMethod]],
              ["Nominal", rp(txn.amountIdr)],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3 px-3.5 py-2.5">
                <dt className="text-[#64748B]">{k}</dt>
                <dd className="text-right font-medium tabular-nums text-[#0F172A]">{v}</dd>
              </div>
            ))}
          </dl>
          <ProofButton url={txn.proofUrl} onOpen={setPreview} size="lg" className="w-full" />
          <BinSheetActions onArchive={() => onArchive(txn)} onDelete={() => onDeleteRequest(txn)} />
        </div>
      ) : (
        <div className="space-y-3.5">
          <div role="radiogroup" aria-label="Jenis transaksi" className="grid grid-cols-2 gap-1 rounded-2xl bg-[#F8FAF9] p-1">
            {(["PEMASUKAN", "PENGELUARAN"] as const).map((t) => (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={form.type === t}
                onClick={() => set("type", t)}
                className={cn(
                  "h-10 rounded-xl text-[13.5px] font-semibold transition-colors",
                  form.type === t ? (t === "PEMASUKAN" ? "bg-[#0F4C3A] text-white shadow-sm" : "bg-[#B45309] text-white shadow-sm") : "text-[#475569]"
                )}
              >
                {t === "PEMASUKAN" ? "Uang Masuk" : "Uang Keluar"}
              </button>
            ))}
          </div>

          {form.type === "PEMASUKAN" && (
            <MasterPicker
              className="h-11 w-full rounded-xl px-3 text-[14px]"
              onPick={(p) => setForm((f) => ({ ...f, description: p.description, category: p.category, amountIdr: String(p.amountIdr) }))}
            />
          )}

          <MField label="Nominal (IDR)">
            <input
              inputMode="numeric"
              value={form.amountIdr ? new Intl.NumberFormat("id-ID").format(Number(form.amountIdr)) : ""}
              onChange={(e) => set("amountIdr", e.target.value.replace(/[^\d]/g, ""))}
              placeholder="0"
              className={cn(M_INPUT, "text-right font-heading text-[18px] font-bold tabular-nums")}
              data-sheet-field="amountIdr"
            />
          </MField>
          <ExpandableTextarea
            id="sheet-mobile-desc"
            label="Catatan / Keterangan Transaksi"
            maxLength={300}
            minHeightClassName="min-h-[88px]"
            value={form.description}
            onValueChange={(v) => set("description", v)}
            placeholder="Keterangan transaksi"
            data-sheet-field="description"
          />
          <MField label="Klien / Vendor">
            <input value={form.counterparty} onChange={(e) => set("counterparty", e.target.value)} placeholder="Nama klien atau vendor" className={M_INPUT} data-sheet-field="counterparty" />
          </MField>
          <div className="grid grid-cols-2 gap-3">
            <MField label="Tanggal">
              <input type="date" value={form.date} onChange={(e) => set("date", e.target.value)} className={M_INPUT} />
            </MField>
            <MField label="Status">
              <select value={form.status} onChange={(e) => set("status", e.target.value as Draft["status"])} className={M_INPUT}>
                <option value="SELESAI">Selesai</option>
                <option value="DP_50">DP 50%</option>
              </select>
            </MField>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <MField label="Kategori">
              <select value={form.category} onChange={(e) => set("category", e.target.value as FinanceCategory)} className={M_INPUT}>
                {CATEGORY_ORDER.map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}
              </select>
            </MField>
            <MField label="Metode">
              <select value={form.paymentMethod} onChange={(e) => set("paymentMethod", e.target.value as FinancePaymentMethod)} className={M_INPUT}>
                {paymentChoices(form.paymentMethod).map((o) => <option key={o.value} value={o.value} disabled={o.legacy}>{o.label}</option>)}
              </select>
            </MField>
          </div>
          <ProofUploader
            value={form.proofUrl}
            onChange={(url) => {
              set("proofUrl", url);
              setProofError(null);
            }}
            required={!txn && proofRequiredFor(form.type)}
            error={proofError}
            onPreview={setPreview}
          />
          {txn && (
            <p className="rounded-xl bg-[#EEF5F2]/70 px-3 py-2 text-[12.5px] leading-snug text-[#0F4C3A]" data-txn-verification="">
              {txnVerification(txn)}
            </p>
          )}
          {error && <p role="alert" className="rounded-xl bg-[#FEF6E7] px-3 py-2 text-[13px] font-medium text-[#92400E]">{error}</p>}
          {txn && <BinSheetActions onArchive={() => onArchive(txn)} onDelete={() => onDeleteRequest(txn)} />}
        </div>
      )}
      <ProofLightbox
        url={preview}
        open={!!preview}
        onOpenChange={(o) => !o && setPreview(null)}
        title={txn ? `${txn.transactionCode} · ${txn.description}` : "Pratinjau bukti"}
        meta={txn ? [`${rp(txn.amountIdr)} · Kanal ${CHANNEL_SHORT[txn.paymentMethod]}`, txnVerification(txn)] : []}
      />
    </MobileSheet>
  );
}

/* ───────────── Langganan Sewa: daftar kartu + sheet ───────────── */

export function LeaseMobileList({ leases, onOpen }: { leases: LeaseItem[]; onOpen: (l: LeaseItem) => void }) {
  const now = Date.now();
  if (leases.length === 0) {
    return (
      <div className="rounded-2xl border border-[#0F4C3A]/10 bg-white px-4 py-10 text-center text-[13px] text-[#64748B] md:hidden">
        Belum ada kontrak sewa terkelola. Tekan tombol + lalu pilih Tambah Klien Sewa.
      </div>
    );
  }
  return (
    <ul className="divide-y divide-[#0F4C3A]/[0.06] overflow-hidden rounded-2xl border border-[#0F4C3A]/10 bg-white md:hidden print:hidden" data-lease-mobile="">
      {leases.map((l) => {
        const soon = l.status !== "BERHENTI" && new Date(l.nextDueDate).getTime() <= now + 7 * 86_400_000;
        return (
          <li key={l.id}>
            <button type="button" className={M_ROW} onClick={() => onOpen(l)} data-lease-card={l.contractCode}>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-semibold text-[#0F172A]">{l.clientName}</span>
                <span className="mt-0.5 block truncate text-xs tabular-nums text-[#64748B]">
                  {IJARAH_PACKAGES[l.packageType].code} · {CYCLE_LABEL[l.billingCycle]} ·{" "}
                  <span className={cn(soon && "font-semibold text-[#B45309]")}>jatuh tempo {fmtDate(l.nextDueDate)}</span>
                </span>
              </span>
              <span className="flex shrink-0 flex-col items-end gap-1">
                <span className="text-[14px] font-bold tabular-nums text-[#0F172A]">{rp(l.recurringFeeIdr)}</span>
                <MBadge tone={leaseTone(l.status)}>{LEASE_STATUS_LABEL[l.status]}</MBadge>
              </span>
              <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-slate-400" />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

type LeasePatch = Partial<Record<"clientName" | "packageType" | "billingCycle" | "setupFeeIdr" | "recurringFeeIdr" | "nextDueDate" | "status", string | number>>;

export function LeaseDetailSheet({
  lease,
  busy,
  onClose,
  onPatch,
  onPay,
  onArchive,
  onDeleteRequest,
}: {
  lease: LeaseItem | null;
  busy: boolean;
  onClose: () => void;
  onPatch: (l: LeaseItem, data: LeasePatch) => void;
  onPay: (l: LeaseItem) => void;
  onArchive: (l: LeaseItem) => void;
  onDeleteRequest: (l: LeaseItem) => void;
}) {
  const [name, setName] = useState("");
  useEffect(() => setName(lease?.clientName ?? ""), [lease?.id, lease?.clientName]);
  if (!lease) return <MobileSheet open={false} onOpenChange={onClose} title="">{null}</MobileSheet>;
  const l = lease;
  return (
    <MobileSheet
      open
      onOpenChange={(o) => !o && onClose()}
      title={l.contractCode}
      description={`${IJARAH_PACKAGES[l.packageType].name} · mulai ${fmtDate(l.startDate)}`}
      dataSheet="lease-detail"
      footer={
        <MobilePrimaryButton disabled={l.status === "BERHENTI"} onClick={() => onPay(l)} data-sheet-pay="">
          <ReceiptText className="h-4 w-4" /> Catat Bayar → Transaksi
        </MobilePrimaryButton>
      }
    >
      <div className="space-y-3.5">
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-2xl border border-[#0F4C3A]/10 bg-[#F8FAF9] p-3">
            <p className="text-xs text-[#64748B]">Tagihan berkala</p>
            <p className="mt-1 text-base font-bold tabular-nums text-[#0F172A]">{rp(l.recurringFeeIdr)}</p>
          </div>
          <div className="rounded-2xl border border-[#0F4C3A]/10 bg-[#F8FAF9] p-3">
            <p className="text-xs text-[#64748B]">Setup awal</p>
            <p className="mt-1 text-base font-bold tabular-nums text-[#0F172A]">{rp(l.setupFeeIdr)}</p>
          </div>
        </div>
        <MField label="Nama klien">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => name.trim() && name.trim() !== l.clientName && onPatch(l, { clientName: name.trim() })}
            className={M_INPUT}
          />
        </MField>
        <MField label="Paket Ijarah" hint="Tarif setup & tagihan berkala ikut tarif resmi paket.">
          <select
            value={l.packageType}
            onChange={(e) => {
              const pkg = e.target.value as IjarahPackage;
              onPatch(l, { packageType: pkg, setupFeeIdr: IJARAH_PACKAGES[pkg].setupIdr, recurringFeeIdr: recurringFee(pkg, l.billingCycle) });
            }}
            className={M_INPUT}
          >
            {IJARAH_ORDER.map((k) => <option key={k} value={k}>{IJARAH_PACKAGES[k].name}</option>)}
          </select>
        </MField>
        <div className="grid grid-cols-2 gap-3">
          <MField label="Siklus">
            <select
              value={l.billingCycle}
              onChange={(e) => {
                const cycle = e.target.value as IjarahBillingCycle;
                onPatch(l, { billingCycle: cycle, recurringFeeIdr: recurringFee(l.packageType, cycle) });
              }}
              className={M_INPUT}
            >
              {(["BULANAN", "TAHUNAN"] as const).map((c) => <option key={c} value={c}>{CYCLE_LABEL[c]}</option>)}
            </select>
          </MField>
          <MField label="Status">
            <select value={l.status} onChange={(e) => onPatch(l, { status: e.target.value as IjarahStatus })} className={M_INPUT}>
              {(["AKTIF", "JATUH_TEMPO", "BERHENTI"] as const).map((s) => <option key={s} value={s}>{LEASE_STATUS_LABEL[s]}</option>)}
            </select>
          </MField>
        </div>
        <MField label="Jatuh tempo berikutnya">
          <input type="date" value={toYmd(l.nextDueDate)} onChange={(e) => e.target.value && onPatch(l, { nextDueDate: e.target.value })} className={M_INPUT} />
        </MField>
        <p className="flex items-center gap-1.5 text-[12px] text-[#64748B]" aria-live="polite">
          {busy ? <><Loader2 className="h-3.5 w-3.5 animate-spin text-[#0F4C3A]" /> Menyimpan…</> : "Perubahan tersimpan otomatis."}
        </p>
        <BinSheetActions onArchive={() => onArchive(l)} onDelete={() => onDeleteRequest(l)} />
      </div>
    </MobileSheet>
  );
}

export function LeaseCreateSheet({ open, onClose, onCreated, notify }: { open: boolean; onClose: () => void; onCreated: (l: LeaseItem) => void; notify: (msg: string, tone?: "ok" | "error") => void }) {
  const blank = () => ({ clientName: "", packageType: "S1_LANDING_PAGE_TERKELOLA" as IjarahPackage, billingCycle: "BULANAN" as IjarahBillingCycle, startDate: toYmd(new Date()) });
  const [draft, setDraft] = useState(blank);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (open) {
      setDraft(blank());
      setError(null);
    }
  }, [open]);
  const due = useMemo(() => (draft.startDate ? toYmd(advanceDueDate(dateFromInput(draft.startDate), draft.billingCycle)) : "—"), [draft.startDate, draft.billingCycle]);

  async function create() {
    setSaving(true);
    setError(null);
    const res = await apiJson<{ lease: LeaseItem }>("/api/finance/leases", { method: "POST", body: JSON.stringify(draft) });
    setSaving(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    onCreated(res.data.lease);
    notify(`${res.data.lease.contractCode} tersimpan dengan tarif resmi ${IJARAH_PACKAGES[draft.packageType].code}.`);
    onClose();
  }

  return (
    <MobileSheet
      open={open}
      onOpenChange={(o) => !o && !saving && onClose()}
      title="Tambah Klien Sewa"
      description="Akad Ijarah WebTech · tarif resmi S1–S3"
      dataSheet="lease-create"
      footer={
        <MobilePrimaryButton onClick={() => void create()} disabled={saving} data-sheet-save="">
          {saving && <Loader2 className="h-4 w-4 animate-spin" />} Simpan Kontrak
        </MobilePrimaryButton>
      }
    >
      <div className="space-y-3.5">
        <MField label="Nama klien">
          <input value={draft.clientName} onChange={(e) => setDraft({ ...draft, clientName: e.target.value })} placeholder="Nama usaha klien" className={M_INPUT} data-sheet-field="clientName" />
        </MField>
        <MField label="Paket Ijarah">
          <select value={draft.packageType} onChange={(e) => setDraft({ ...draft, packageType: e.target.value as IjarahPackage })} className={M_INPUT}>
            {IJARAH_ORDER.map((k) => <option key={k} value={k}>{IJARAH_PACKAGES[k].name}</option>)}
          </select>
        </MField>
        <div className="grid grid-cols-2 gap-3">
          <MField label="Siklus">
            <select value={draft.billingCycle} onChange={(e) => setDraft({ ...draft, billingCycle: e.target.value as IjarahBillingCycle })} className={M_INPUT}>
              {(["BULANAN", "TAHUNAN"] as const).map((c) => <option key={c} value={c}>{CYCLE_LABEL[c]}</option>)}
            </select>
          </MField>
          <MField label="Tanggal mulai">
            <input type="date" value={draft.startDate} onChange={(e) => setDraft({ ...draft, startDate: e.target.value })} className={M_INPUT} />
          </MField>
        </div>
        <dl className="divide-y divide-[#0F4C3A]/[0.06] rounded-2xl border border-[#0F4C3A]/10 bg-[#F8FAF9] text-[13.5px]">
          {[
            ["Setup awal", rp(IJARAH_PACKAGES[draft.packageType].setupIdr)],
            ["Tagihan berkala", rp(recurringFee(draft.packageType, draft.billingCycle))],
            ["Jatuh tempo pertama", due],
          ].map(([k, v]) => (
            <div key={k} className="flex justify-between gap-3 px-3.5 py-2.5">
              <dt className="text-[#64748B]">{k}</dt>
              <dd className="font-semibold tabular-nums text-[#0F172A]">{v}</dd>
            </div>
          ))}
        </dl>
        {error && <p role="alert" className="rounded-xl bg-[#FEF6E7] px-3 py-2 text-[13px] font-medium text-[#92400E]">{error}</p>}
      </div>
    </MobileSheet>
  );
}
