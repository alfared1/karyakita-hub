"use client";

import React, { useEffect, useId, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, ExternalLink, HandHeart, Loader2, ShieldCheck } from "lucide-react";
import type { FinanceStatus, FinanceType } from "@prisma/client";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { MobilePrimaryButton, MobileSheet, useIsMobile } from "@/components/shared/mobile-sheet";
import { CATEGORY_LABEL, CATEGORY_ORDER, PAYMENT_ORDER, REPORT_YEAR, rp } from "@/lib/finance-ledger";
import { CHANNEL_LABEL, isOfficialChannel, proofRequiredFor, PROOF_REQUIRED_MESSAGE } from "@/lib/finance-proof-shared";
import { ProofLightbox, ProofUploader } from "@/components/finance-proof/proof-ui";
import { submissionCreateSchema } from "@/lib/finance-submission-schema";
import { todayWib } from "@/components/spreadsheets/txn-shared";
import { cn } from "@/lib/utils";
import type { SubmissionDTO } from "@/lib/finance-submissions";

export type { SubmissionDTO };

export const SUBMISSION_TYPE_LABEL: Record<FinanceType, string> = {
  INCOME: "Pemasukan",
  EXPENSE: "Pengeluaran",
  ZAKAT_INFAQ: "Zakat/Infaq",
};

const TYPE_ICON: Record<FinanceType, React.ElementType> = { INCOME: ArrowDownLeft, EXPENSE: ArrowUpRight, ZAKAT_INFAQ: HandHeart };
const TYPE_TONE: Record<FinanceType, string> = {
  INCOME: "bg-[#EEF5F2] text-[#0F4C3A]",
  EXPENSE: "bg-[#FEF6E7] text-[#B45309]",
  ZAKAT_INFAQ: "bg-[#FEF6E7] text-[#B45309]",
};

/** Label status sudut pandang pengaju (Pengajuan Saya) dan pemeriksa (Persetujuan Kas). */
export const STATUS_LABEL_MAKER: Record<FinanceStatus, string> = {
  PENDING: "Menunggu Verifikasi",
  APPROVED: "Disetujui & Tercatat",
  REJECTED: "Ditolak",
};
export const STATUS_LABEL_CHECKER: Record<FinanceStatus, string> = {
  PENDING: "Menunggu",
  APPROVED: "Disetujui",
  REJECTED: "Ditolak",
};
const STATUS_TONE: Record<FinanceStatus, string> = {
  PENDING: "bg-[#FEF6E7] text-[#B45309]",
  APPROVED: "bg-[#EEF5F2] text-[#0F4C3A]",
  REJECTED: "bg-[#FEF2F2] text-[#B91C1C]",
};

export function StatusBadge({ status, view = "maker" }: { status: FinanceStatus; view?: "maker" | "checker" }) {
  return (
    <span data-submission-status={status} className={cn("inline-flex shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold", STATUS_TONE[status])}>
      {(view === "maker" ? STATUS_LABEL_MAKER : STATUS_LABEL_CHECKER)[status]}
    </span>
  );
}

export function TypeIcon({ type }: { type: FinanceType }) {
  const Icon = TYPE_ICON[type];
  return (
    <span aria-hidden className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-full", TYPE_TONE[type])}>
      <Icon className="h-5 w-5" strokeWidth={1.9} />
    </span>
  );
}

export const signedAmount = (s: Pick<SubmissionDTO, "type" | "amount">) => `${s.type === "INCOME" ? "+" : "−"} ${rp(s.amount)}`;

export const shortDate = (ymd: string) =>
  new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${ymd}T00:00:00Z`));

export function ProofLink({ url }: { url: string | null }) {
  if (!url || !/^https?:\/\//i.test(url)) return null;
  return (
    <a href={url} target="_blank" rel="noopener noreferrer nofollow" data-proof-link="" className="inline-flex items-center gap-1 font-semibold text-[#0F4C3A] hover:underline">
      Lihat Bukti <ExternalLink className="h-3.5 w-3.5" />
    </a>
  );
}

/* ── Form + Ajukan Transaksi ── */

const FIELD = "h-11 w-full rounded-xl border border-[#0F4C3A]/15 bg-white px-3 text-base text-[#0F172A] outline-none transition-colors placeholder:text-[#94A3B8] focus:border-[#0F4C3A]/40 focus:ring-2 focus:ring-[#0F4C3A]/15 md:h-10 md:text-[14px]";
const LABEL = "mb-1.5 block text-[12.5px] font-semibold text-[#475569]";
const TYPES: FinanceType[] = ["EXPENSE", "INCOME", "ZAKAT_INFAQ"];

type FormState = {
  type: FinanceType;
  amount: string;
  date: string;
  category: (typeof CATEGORY_ORDER)[number];
  paymentMethod: (typeof PAYMENT_ORDER)[number];
  description: string;
  proofUrl: string;
};

const emptyForm = (): FormState => ({
  type: "EXPENSE",
  amount: "",
  date: todayWib().startsWith(String(REPORT_YEAR)) ? todayWib() : `${REPORT_YEAR}-12-31`,
  category: "OPERASIONAL",
  paymentMethod: "KAS_TUNAI",
  description: "",
  proofUrl: "",
});

/**
 * Form pengajuan Maker-Checker. Desktop: dialog tengah. HP (< 768px): bottom sheet dengan tombol
 * Kirim menempel di bawah (aman dari safe-area) dan seluruh input 16px agar iOS tidak zoom.
 */
export type SubmissionSeed = Partial<Pick<FormState, "type" | "amount" | "date" | "category" | "paymentMethod" | "description">>;

export function SubmissionFormDialog({
  open,
  onOpenChange,
  onCreated,
  role,
  seed,
  title = "Ajukan Transaksi",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (s: SubmissionDTO) => void;
  /** Peran pengguna: CEO & Founder mendapat opsi Catat & Langsung Verifikasi (BSI/QRIS). */
  role?: string;
  /** Isi awal (mis. Ajukan Ulang dari pengajuan yang ditolak). */
  seed?: SubmissionSeed | null;
  title?: string;
}) {
  const mobile = useIsMobile();
  const uid = useId();
  const formId = `submission-${uid}`;
  const [f, setF] = useState<FormState>(emptyForm);
  const [error, setError] = useState<string | null>(null);
  const [proofError, setProofError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [verifyNow, setVerifyNow] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const ceo = role === "SUPER_ADMIN";

  useEffect(() => {
    if (!open) return;
    setError(null);
    setProofError(null);
    setVerifyNow(false);
    if (seed) setF({ ...emptyForm(), ...seed, proofUrl: "" });
  }, [open, seed]);

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setF((x) => ({ ...x, [k]: v }));
  const zakat = f.type === "ZAKAT_INFAQ";
  const proofRequired = proofRequiredFor(f.type);
  const canVerifyNow = ceo && isOfficialChannel(f.paymentMethod);
  const amountNum = Number(f.amount.replace(/\D/g, "")) || 0;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    const payload = {
      type: f.type,
      amount: amountNum,
      date: f.date,
      category: zakat ? "OPERASIONAL" : f.category,
      paymentMethod: f.paymentMethod,
      description: f.description,
      proofUrl: f.proofUrl.trim() || null,
      verifyNow: canVerifyNow && verifyNow,
    };
    const parsed = submissionCreateSchema.safeParse(payload);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      if (issue?.message === PROOF_REQUIRED_MESSAGE) setProofError(issue.message);
      setError(issue?.message ?? "Data pengajuan belum lengkap.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/finance/submissions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(data?.error ?? "Pengajuan gagal dikirim.");
        return;
      }
      setF(emptyForm());
      onCreated(data.submission as SubmissionDTO);
    } catch {
      setError("Koneksi terputus saat mengirim pengajuan. Coba lagi.");
    } finally {
      setSaving(false);
    }
  }

  const fields = (
    <form id={formId} onSubmit={submit} className="space-y-4" data-submission-form="" noValidate>
      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[13px] text-rose-700">
          {error}
        </div>
      )}

      <div>
        <span className={LABEL} id={`${formId}-type`}>Jenis Transaksi</span>
        <div role="radiogroup" aria-labelledby={`${formId}-type`} className="grid grid-cols-3 gap-1 rounded-2xl bg-[#F1F5F3] p-1">
          {TYPES.map((t) => (
            <button
              key={t}
              type="button"
              role="radio"
              aria-checked={f.type === t}
              data-submission-type={t}
              onClick={() => set("type", t)}
              className={cn(
                "min-h-[44px] rounded-xl px-2 text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/40 md:min-h-[38px]",
                f.type === t ? "bg-[#0F4C3A] text-white shadow-sm" : "text-[#475569] hover:text-[#0F172A]"
              )}
            >
              {SUBMISSION_TYPE_LABEL[t]}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className={LABEL} htmlFor={`${formId}-amount`}>Nominal (Rp)</label>
          <input
            id={`${formId}-amount`}
            inputMode="numeric"
            autoComplete="off"
            value={f.amount}
            onChange={(e) => set("amount", e.target.value.replace(/[^\d.]/g, ""))}
            placeholder="Contoh: 150000"
            className={cn(FIELD, "tabular-nums")}
            data-submission-amount=""
          />
          {amountNum > 0 && <span className="mt-1 block text-[12px] tabular-nums text-[#64748B]">{rp(amountNum)}</span>}
        </div>
        <div>
          <label className={LABEL} htmlFor={`${formId}-date`}>Tanggal</label>
          <input
            id={`${formId}-date`}
            type="date"
            min={`${REPORT_YEAR}-01-01`}
            max={`${REPORT_YEAR}-12-31`}
            value={f.date}
            onChange={(e) => set("date", e.target.value)}
            className={FIELD}
            data-submission-date=""
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className={LABEL} htmlFor={`${formId}-category`}>Kategori</label>
          {zakat ? (
            <p id={`${formId}-category`} className="flex min-h-[44px] items-center rounded-xl bg-[#F8FAF9] px-3 text-[13px] text-[#475569] md:min-h-[40px]" data-zakat-category="">
              Operasional · dicatat sebagai pengeluaran zakat/infaq
            </p>
          ) : (
            <select id={`${formId}-category`} value={f.category} onChange={(e) => set("category", e.target.value as FormState["category"])} className={FIELD} data-submission-category="">
              {CATEGORY_ORDER.map((c) => (
                <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>
              ))}
            </select>
          )}
        </div>
        <div>
          <label className={LABEL} htmlFor={`${formId}-pay`}>Kanal Pembayaran</label>
          <select id={`${formId}-pay`} value={f.paymentMethod} onChange={(e) => set("paymentMethod", e.target.value as FormState["paymentMethod"])} className={FIELD} data-submission-channel="">
            {PAYMENT_ORDER.map((p) => (
              <option key={p} value={p}>{CHANNEL_LABEL[p]}</option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label className={LABEL} htmlFor={`${formId}-desc`}>Keterangan</label>
        <textarea
          id={`${formId}-desc`}
          rows={3}
          maxLength={300}
          value={f.description}
          onChange={(e) => set("description", e.target.value)}
          placeholder="Contoh: Beli domain .com untuk demo klien"
          className={cn(FIELD, "h-auto min-h-[88px] py-2.5 leading-snug")}
          data-submission-desc=""
        />
      </div>

      <ProofUploader
        value={f.proofUrl}
        onChange={(url) => {
          set("proofUrl", url);
          setProofError(null);
          if (url && error === PROOF_REQUIRED_MESSAGE) setError(null);
        }}
        required={proofRequired}
        error={proofError}
        onPreview={setPreview}
      />

      {canVerifyNow && (
        <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-[#0F4C3A]/15 bg-[#EEF5F2]/60 p-3" data-verify-now-option="">
          <input
            type="checkbox"
            checked={verifyNow}
            onChange={(e) => setVerifyNow(e.target.checked)}
            className="mt-0.5 h-5 w-5 shrink-0 accent-[#0F4C3A]"
            data-verify-now=""
          />
          <span className="min-w-0">
            <span className="flex items-center gap-1.5 text-[13.5px] font-semibold text-[#0F4C3A]">
              <ShieldCheck className="h-4 w-4" /> Catat &amp; Langsung Verifikasi
            </span>
            <span className="mt-0.5 block text-[12.5px] leading-snug text-[#475569]">
              Mutasi BSI/QRIS sudah terkonfirmasi di m-Banking. Langsung masuk Pembukuan dengan jejak audit CEO &amp; Founder.
            </span>
          </span>
        </label>
      )}

      <p className="rounded-xl bg-[#F8FAF9] px-3 py-2.5 text-[12.5px] leading-snug text-[#475569]">
        {canVerifyNow && verifyNow
          ? "Transaksi langsung tercatat di Pembukuan sebagai terverifikasi oleh Anda (CEO & Founder)."
          : "Pengajuan baru masuk ke Pembukuan setelah disetujui CFO atau CEO. Sampai saat itu, angka di Laporan Keuangan belum berubah."}
      </p>

      {!mobile && (
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={() => onOpenChange(false)} className="inline-flex h-10 items-center rounded-[12px] border border-[#0F4C3A]/15 px-4 text-[13.5px] font-semibold text-[#0F4C3A] hover:bg-[#EEF5F2]">
            Batal
          </button>
          <button type="submit" disabled={saving} data-submission-submit="" className="inline-flex h-10 items-center gap-1.5 rounded-[12px] bg-[#0F4C3A] px-4 text-[13.5px] font-semibold text-white hover:bg-[#0B3B2D] disabled:opacity-60">
            {saving && <Loader2 className="h-4 w-4 animate-spin" />} {canVerifyNow && verifyNow ? "Catat & Verifikasi" : "Kirim Pengajuan"}
          </button>
        </div>
      )}
    </form>
  );

  if (mobile) {
    return (
      <MobileSheet
        open={open}
        onOpenChange={onOpenChange}
        title={title}
        description="Diverifikasi CFO/CEO sebelum masuk Pembukuan"
        dataSheet="submission-create"
        footerClassName="pb-[calc(1rem+env(safe-area-inset-bottom))]"
        footer={
          <MobilePrimaryButton type="submit" form={formId} disabled={saving} className="min-h-[48px]" data-submission-submit="">
            {saving && <Loader2 className="h-4 w-4 animate-spin" />} {canVerifyNow && verifyNow ? "Catat & Verifikasi" : "Kirim Pengajuan"}
          </MobilePrimaryButton>
        }
      >
        {fields}
        <ProofLightbox url={preview} open={!!preview} onOpenChange={(o) => !o && setPreview(null)} title="Pratinjau bukti" />
      </MobileSheet>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[560px]" data-submission-dialog="">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>Catat pemasukan, pengeluaran operasional, atau zakat untuk diverifikasi CFO/CEO.</DialogDescription>
        </DialogHeader>
        {fields}
        <ProofLightbox url={preview} open={!!preview} onOpenChange={(o) => !o && setPreview(null)} title="Pratinjau bukti" />
      </DialogContent>
    </Dialog>
  );
}
