"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { Check, Copy, Download, History, ImageUp, Loader2, MessageCircle, PowerOff, QrCode, ShieldCheck, Upload } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { MobilePrimaryButton, MobileSheet, useIsMobile } from "@/components/shared/mobile-sheet";
import { CARD } from "@/components/finance-report/report-ui";
import { wibStamp } from "@/lib/finance-ledger";
import {
  OFFICIAL_BANK,
  OFFICIAL_WHATSAPP,
  QRIS_ACCEPT,
  QRIS_MAX_BYTES,
  QRIS_MIME_TYPES,
  qrisDeactivateSchema,
  qrisFileName,
  qrisMetaSchema,
  type QrisAuditDTO,
  type QrisDTO,
} from "@/lib/payment-qris-shared";
import { cn } from "@/lib/utils";

const NO_AUDIT: QrisAuditDTO[] = [];

const FIELD =
  "w-full rounded-[12px] border border-[rgba(15,76,58,0.16)] bg-white px-3 py-2.5 text-base text-[#18221F] outline-none placeholder:text-[#94A3B8] focus:border-[#0F4C3A] focus:ring-2 focus:ring-[#0F4C3A]/15 md:text-[14px]";
const LABEL = "mb-1.5 block text-[12.5px] font-semibold text-[#334155]";
const BTN_PRIMARY =
  "inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[12px] bg-[#0F4C3A] px-4 text-[14px] font-semibold text-white transition-colors hover:bg-[#0B3B2D] active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-[#0F4C3A]/30";
const BTN_OUTLINE =
  "inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[12px] border border-[rgba(15,76,58,0.18)] bg-white px-4 text-[14px] font-semibold text-[#0F4C3A] transition-colors hover:bg-[#F3F8F6] active:scale-[0.98]";

const kb = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1).replace(".", ",")} MB` : `${Math.round(n / 1024)} KB`);

export function PaymentSettingsClient({
  initialActive,
  initialAudit = NO_AUDIT,
  canManage,
}: {
  initialActive: QrisDTO | null;
  initialAudit?: QrisAuditDTO[];
  canManage: boolean;
}) {
  const [active, setActive] = useState(initialActive);
  const [audit, setAudit] = useState(initialAudit);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [deactivateOpen, setDeactivateOpen] = useState(false);
  const [toast, setToast] = useState<{ msg: string; tone: "ok" | "error" } | null>(null);

  useEffect(() => setActive(initialActive), [initialActive]);
  useEffect(() => setAudit(initialAudit), [initialAudit]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  const notify = (msg: string, tone: "ok" | "error" = "ok") => setToast({ msg, tone });

  async function reload() {
    const res = await fetch("/api/payment-settings/qris", { cache: "no-store" });
    if (!res.ok) return;
    const j = (await res.json()) as { active: QrisDTO | null; audit?: QrisAuditDTO[] };
    setActive(j.active);
    if (j.audit) setAudit(j.audit);
  }

  async function copy(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      notify(`${label} disalin.`);
    } catch {
      notify("Gagal menyalin. Salin manual dari layar.", "error");
    }
  }

  return (
    <div className="space-y-4 pb-6 md:space-y-5 md:pb-12" data-payment-settings="">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-heading text-[22px] font-bold tracking-tight text-[#18221F] md:text-[26px]">Pengaturan Pembayaran</h1>
          <p className="mt-1 max-w-2xl text-[13.5px] text-[#5F6B66]">
            QRIS resmi KaryaKita yang tampil di website dan dikirim ke klien. {canManage ? "Hanya CEO & CFO yang dapat mengganti atau menonaktifkan." : "Anda dapat melihat dan mengunduh QRIS aktif."}
          </p>
        </div>
        {canManage && (
          <button type="button" className={cn(BTN_PRIMARY, "max-md:hidden")} onClick={() => setUploadOpen(true)} data-qris-upload="" data-tour="pembayaran-upload" data-fab-action="" data-fab-label={active ? "Ganti QRIS" : "Unggah QRIS"}>
            <Upload className="h-4 w-4" /> {active ? "Ganti QRIS" : "Unggah QRIS"}
          </button>
        )}
      </header>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_360px] md:gap-5">
        <section className={cn(CARD, "p-4 md:p-6")} aria-labelledby="qris-aktif" data-qris-card="" data-tour="pembayaran-qris">
          <div className="flex items-center justify-between gap-3">
            <h2 id="qris-aktif" className="flex items-center gap-2 font-heading text-[16px] font-bold text-[#18221F]">
              <QrCode className="h-5 w-5 text-[#0F4C3A]" /> QRIS Aktif
            </h2>
            {active ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#EEF5F2] px-2.5 py-1 text-[11.5px] font-semibold text-[#0F4C3A]" data-qris-status="active">
                <ShieldCheck className="h-3.5 w-3.5" /> Aktif di website
              </span>
            ) : (
              <span className="inline-flex rounded-full bg-[#FEF6E7] px-2.5 py-1 text-[11.5px] font-semibold text-[#B45309]" data-qris-status="none">
                Belum ada QRIS
              </span>
            )}
          </div>

          {active ? (
            <div className="mt-4 grid grid-cols-1 gap-5 md:grid-cols-[minmax(0,280px)_1fr] md:items-start">
              {/* kk-keep-light: QRIS tetap berlatar putih di Mode Gelap agar mudah dipindai. */}
              <div className="kk-keep-light mx-auto w-full max-w-[280px] rounded-[18px] border border-[rgba(15,76,58,0.10)] bg-white p-3 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
                {/* eslint-disable-next-line @next/next/no-img-element -- gambar dari API sendiri, ukuran asli dipertahankan agar mudah dipindai */}
                <img src={active.imageUrl} alt={`QRIS ${active.merchantName}`} className="aspect-square w-full object-contain" data-qris-image="" />
              </div>
              <div className="min-w-0 space-y-4">
                <dl className="grid grid-cols-1 gap-3 text-[13.5px] sm:grid-cols-2">
                  <div className="min-w-0">
                    <dt className="text-[12px] text-[#8A9792]">Nama Merchant</dt>
                    <dd className="break-words font-semibold text-[#18221F]" data-qris-merchant-name="">{active.merchantName}</dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-[12px] text-[#8A9792]">NMID</dt>
                    <dd className="break-all font-medium tabular-nums text-[#18221F]" data-qris-nmid-value="">{active.nmid ?? "–"}</dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-[12px] text-[#8A9792]">Terakhir diperbarui</dt>
                    <dd className="font-medium text-[#18221F]" data-qris-updated="">{wibStamp(active.updatedAt)}</dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-[12px] text-[#8A9792]">Diunggah oleh</dt>
                    <dd className="break-words font-medium text-[#18221F]">{active.uploadedBy.name}</dd>
                  </div>
                </dl>
                <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                  <a href={active.imageUrl} download={qrisFileName(active.mimeType)} className={BTN_OUTLINE} data-qris-download="">
                    <Download className="h-4 w-4" /> Unduh QRIS
                  </a>
                  {canManage && (
                    <>
                      <button type="button" className={cn(BTN_PRIMARY, "md:hidden")} onClick={() => setUploadOpen(true)} data-qris-upload-mobile="" data-tour="pembayaran-upload">
                        <Upload className="h-4 w-4" /> Ganti QRIS
                      </button>
                      <button
                        type="button"
                        className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[12px] px-4 text-[14px] font-semibold text-[#B45309] transition-colors hover:bg-[#FEF6E7]"
                        onClick={() => setDeactivateOpen(true)}
                        data-qris-deactivate=""
                      >
                        <PowerOff className="h-4 w-4" /> Nonaktifkan
                      </button>
                    </>
                  )}
                </div>
                <p className="rounded-[12px] bg-[#F8FAF9] px-3 py-2.5 text-[12.5px] leading-relaxed text-[#5F6B66]">
                  Sebelum membayar, pastikan nama merchant yang muncul di aplikasi pembayaran adalah <span className="font-semibold text-[#18221F]">{active.merchantName}</span>.
                </p>
              </div>
            </div>
          ) : (
            <div className="mt-4 rounded-[16px] border border-dashed border-[rgba(15,76,58,0.20)] bg-[#F8FAF9] px-4 py-8 text-center" data-qris-empty="">
              <QrCode className="mx-auto h-10 w-10 text-[#0F4C3A]/40" strokeWidth={1.5} />
              <p className="mt-2 font-semibold text-[#18221F]">QRIS belum diunggah</p>
              <p className="mx-auto mt-1 max-w-sm text-[13px] text-[#5F6B66]">Sementara ini website dan klien diarahkan ke Transfer BSI dan WhatsApp Bisnis.</p>
              {canManage && (
                <button type="button" className={cn(BTN_PRIMARY, "mt-4 h-11 w-full justify-center rounded-2xl md:hidden")} onClick={() => setUploadOpen(true)} data-qris-upload-mobile="">
                  <ImageUp className="h-4 w-4" /> Unggah QRIS
                </button>
              )}
            </div>
          )}
        </section>

        <aside className={cn(CARD, "p-4 md:p-6")} aria-labelledby="pembayaran-cadangan" data-payment-fallback="">
          <h2 id="pembayaran-cadangan" className="font-heading text-[16px] font-bold text-[#18221F]">Transfer BSI & WhatsApp</h2>
          <p className="mt-1 text-[12.5px] text-[#5F6B66]">Tampil di website bila QRIS belum tersedia atau gagal dimuat.</p>
          <div className="mt-4 space-y-3">
            <div className="rounded-[14px] border border-[rgba(15,76,58,0.10)] p-3.5">
              <p className="text-[12px] text-[#8A9792]">{OFFICIAL_BANK.method} · {OFFICIAL_BANK.bankName}</p>
              <div className="mt-1 flex items-center justify-between gap-2">
                <p className="font-heading text-[18px] font-bold tabular-nums tracking-wide text-[#0F4C3A]" data-bank-number="" data-tour="pembayaran-bank">{OFFICIAL_BANK.accountNumber}</p>
                <button type="button" onClick={() => void copy(OFFICIAL_BANK.accountNumber, "Nomor rekening")} className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#0F4C3A] hover:bg-[#EEF5F2]" aria-label="Salin nomor rekening BSI">
                  <Copy className="h-4 w-4" />
                </button>
              </div>
              <p className="text-[13px] text-[#334155]">a.n. {OFFICIAL_BANK.accountHolder}</p>
            </div>
            <div className="rounded-[14px] border border-[rgba(15,76,58,0.10)] p-3.5">
              <p className="text-[12px] text-[#8A9792]">WhatsApp Bisnis (konfirmasi pembayaran)</p>
              <div className="mt-1 flex items-center justify-between gap-2">
                <p className="text-[15px] font-semibold tabular-nums text-[#18221F]" data-wa-number="">{OFFICIAL_WHATSAPP.display}</p>
                <a href={OFFICIAL_WHATSAPP.link} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#0F4C3A] hover:bg-[#EEF5F2]" aria-label="Buka WhatsApp Bisnis">
                  <MessageCircle className="h-4 w-4" />
                </a>
              </div>
            </div>
          </div>
        </aside>
      </div>

      {canManage && (
        <section className={cn(CARD, "p-4 md:p-6")} aria-labelledby="riwayat-qris" data-qris-audit="" data-tour="pembayaran-audit">
          <h2 id="riwayat-qris" className="flex items-center gap-2 font-heading text-[16px] font-bold text-[#18221F]">
            <History className="h-5 w-5 text-[#0F4C3A]" /> Riwayat Perubahan QRIS
          </h2>
          <p className="mt-1 text-[12.5px] text-[#5F6B66]">Tercatat permanen dan tidak dapat diubah atau dihapus.</p>
          {audit.length === 0 ? (
            <p className="mt-4 rounded-[12px] bg-[#F8FAF9] px-3 py-6 text-center text-[13px] text-[#5F6B66]">Belum ada perubahan.</p>
          ) : (
            <ol className="mt-4 divide-y divide-[rgba(15,76,58,0.06)]">
              {audit.map((a) => (
                <li key={a.id} className="flex gap-3 py-3 first:pt-0" data-audit-entry={a.id} data-audit-action={a.action}>
                  <a href={a.imageUrl} target="_blank" rel="noopener noreferrer" className="h-14 w-14 shrink-0 overflow-hidden rounded-[10px] border border-[rgba(15,76,58,0.10)] bg-white p-1" aria-label={`Lihat QRIS ${a.merchantName}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- pratinjau kecil dari API terautentikasi */}
                    <img src={a.imageUrl} alt="" className="h-full w-full object-contain" loading="lazy" />
                  </a>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", a.action === "ACTIVATE" ? "bg-[#EEF5F2] text-[#0F4C3A]" : "bg-[#FEF6E7] text-[#B45309]")}>
                        {a.action === "ACTIVATE" ? "Diaktifkan" : "Dinonaktifkan"}
                      </span>
                      <span className="break-words text-[13.5px] font-semibold text-[#18221F]">{a.merchantName}</span>
                      {a.nmid && <span className="text-[12px] tabular-nums text-[#8A9792]">{a.nmid}</span>}
                    </div>
                    <p className="mt-0.5 break-words text-[13px] text-[#334155]">{a.note}</p>
                    <p className="mt-0.5 text-[12px] text-[#8A9792]">
                      {a.actor.name} · {wibStamp(a.createdAt)}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
      )}

      {canManage && (
        <>
          <UploadQrisDialog
            open={uploadOpen}
            onOpenChange={setUploadOpen}
            replacing={Boolean(active)}
            onDone={async (msg) => {
              setUploadOpen(false);
              await reload();
              notify(msg);
            }}
          />
          <DeactivateQrisDialog
            open={deactivateOpen}
            onOpenChange={setDeactivateOpen}
            merchantName={active?.merchantName ?? ""}
            onDone={async (msg) => {
              setDeactivateOpen(false);
              await reload();
              notify(msg);
            }}
          />
        </>
      )}

      {toast && (
        <div
          role="status"
          data-qris-toast=""
          className={cn(
            "fixed inset-x-4 bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-[60] mx-auto max-w-md rounded-[14px] px-4 py-3 text-[13.5px] font-medium text-white shadow-lg md:bottom-6 md:left-auto md:right-24 md:mx-0",
            toast.tone === "ok" ? "bg-[#0F4C3A]" : "bg-[#9F1239]",
          )}
        >
          {toast.msg}
        </div>
      )}
    </div>
  );
}

/* ───────────── Unggah / Ganti QRIS ───────────── */

function UploadQrisDialog({
  open,
  onOpenChange,
  replacing,
  onDone,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  replacing: boolean;
  onDone: (msg: string) => void | Promise<void>;
}) {
  const mobile = useIsMobile();
  const formId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [dims, setDims] = useState<{ w: number; h: number } | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [merchantName, setMerchantName] = useState("");
  const [nmid, setNmid] = useState("");
  const [note, setNote] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) return;
    setFile(null);
    setPreview(null);
    setDims(null);
    setFileError(null);
    setMerchantName("");
    setNmid("");
    setNote("");
    setConfirmed(false);
    setError(null);
  }, [open]);
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);
  // Data merchant berubah → konfirmasi harus diulang.
  useEffect(() => setConfirmed(false), [file, merchantName, nmid]);

  function pick(f: File | null) {
    setError(null);
    if (!f) return;
    if (!(QRIS_MIME_TYPES as readonly string[]).includes(f.type)) {
      setFileError("Format harus PNG, JPG, atau WEBP.");
      return;
    }
    if (f.size > QRIS_MAX_BYTES) {
      setFileError(`Ukuran ${kb(f.size)} melebihi batas 2 MB.`);
      return;
    }
    setFileError(null);
    const url = URL.createObjectURL(f);
    const img = new Image();
    img.onload = () => setDims({ w: img.naturalWidth, h: img.naturalHeight });
    img.onerror = () => {
      setFileError("Gambar tidak dapat dibaca. Coba berkas lain.");
      setFile(null);
      setPreview(null);
    };
    img.src = url;
    setFile(f);
    setPreview(url);
  }

  const meta = qrisMetaSchema.safeParse({ merchantName, nmid, note, confirmed });
  const metaNoConfirm = qrisMetaSchema.safeParse({ merchantName, nmid, note, confirmed: true });
  const canConfirm = Boolean(file && !fileError && dims && metaNoConfirm.success);
  const canSave = canConfirm && meta.success && !saving;
  const fieldError = !metaNoConfirm.success && (merchantName || nmid || note) ? metaNoConfirm.error.issues[0]?.message : null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSave || !file || !meta.success) return;
    setSaving(true);
    setError(null);
    const fd = new FormData();
    fd.append("file", file);
    fd.append("merchantName", meta.data.merchantName);
    fd.append("nmid", meta.data.nmid ?? "");
    fd.append("note", meta.data.note);
    fd.append("confirmed", "true");
    if (dims) {
      fd.append("width", String(dims.w));
      fd.append("height", String(dims.h));
    }
    try {
      const res = await fetch("/api/payment-settings/qris", { method: "POST", body: fd });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(j.error ?? "Gagal menyimpan QRIS.");
        return;
      }
      await onDone(j.message ?? "QRIS baru aktif.");
    } catch {
      setError("Koneksi terputus. Coba lagi.");
    } finally {
      setSaving(false);
    }
  }

  const body = (
    <form id={formId} onSubmit={submit} className="space-y-4" data-qris-form="">
      <div>
        <span className={LABEL}>Gambar QRIS</span>
        <input ref={inputRef} type="file" accept={QRIS_ACCEPT} className="sr-only" onChange={(e) => pick(e.target.files?.[0] ?? null)} data-qris-file="" aria-label="Pilih gambar QRIS" />
        {preview ? (
          <div className="kk-keep-light rounded-[16px] border border-[rgba(15,76,58,0.12)] bg-white p-3">
            {/* eslint-disable-next-line @next/next/no-img-element -- pratinjau lokal (blob) sebelum diunggah */}
            <img src={preview} alt="Pratinjau QRIS" className="mx-auto aspect-square w-full max-w-[240px] object-contain" data-qris-preview="" />
            <div className="mt-2 flex items-center justify-between gap-2 text-[12px] text-[#5F6B66]">
              <span className="min-w-0 truncate">
                {file?.name} · {file ? kb(file.size) : ""}
                {dims ? ` · ${dims.w}×${dims.h}px` : ""}
              </span>
              <button type="button" onClick={() => inputRef.current?.click()} className="shrink-0 font-semibold text-[#0F4C3A] hover:underline">
                Ganti berkas
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="flex w-full flex-col items-center justify-center gap-1.5 rounded-[16px] border border-dashed border-[rgba(15,76,58,0.25)] bg-[#F8FAF9] px-4 py-7 text-center transition-colors hover:bg-[#F3F8F6]"
            data-qris-pick=""
          >
            <ImageUp className="h-7 w-7 text-[#0F4C3A]" strokeWidth={1.6} />
            <span className="text-[14px] font-semibold text-[#18221F]">Pilih gambar QRIS</span>
            <span className="text-[12px] text-[#5F6B66]">PNG, JPG, atau WEBP · maks. 2 MB</span>
          </button>
        )}
        {fileError && <p className="mt-1.5 text-[12.5px] font-medium text-[#9F1239]" data-qris-file-error="">{fileError}</p>}
      </div>

      <div>
        <label className={LABEL} htmlFor={`${formId}-merchant`}>Nama Merchant <span className="text-[#9F1239]">*</span></label>
        <input id={`${formId}-merchant`} value={merchantName} onChange={(e) => setMerchantName(e.target.value)} className={FIELD} placeholder="Sesuai yang tertera di QRIS" maxLength={100} data-qris-merchant="" autoComplete="off" />
      </div>
      <div>
        <label className={LABEL} htmlFor={`${formId}-nmid`}>NMID <span className="font-normal text-[#8A9792]">(opsional)</span></label>
        <input id={`${formId}-nmid`} value={nmid} onChange={(e) => setNmid(e.target.value.toUpperCase())} className={cn(FIELD, "tabular-nums")} placeholder="ID1023456789012" maxLength={20} inputMode="text" data-qris-nmid="" autoComplete="off" />
      </div>
      <div>
        <label className={LABEL} htmlFor={`${formId}-note`}>Catatan perubahan <span className="text-[#9F1239]">*</span></label>
        <textarea id={`${formId}-note`} value={note} onChange={(e) => setNote(e.target.value)} rows={2} className={cn(FIELD, "resize-none")} placeholder={replacing ? "Mis. ganti QRIS karena pindah rekening merchant" : "Mis. QRIS resmi pertama dari bank"} maxLength={300} data-qris-note="" />
      </div>
      {fieldError && <p className="text-[12.5px] font-medium text-[#9F1239]" data-qris-field-error="">{fieldError}</p>}

      <label
        className={cn(
          "flex items-start gap-3 rounded-[14px] border p-3.5 text-[13px] leading-snug transition-colors",
          canConfirm ? "cursor-pointer border-[#0F4C3A]/25 bg-[#F3F8F6] text-[#18221F]" : "cursor-not-allowed border-[rgba(15,76,58,0.10)] bg-[#F8FAF9] text-[#8A9792]",
        )}
      >
        <input type="checkbox" checked={confirmed} disabled={!canConfirm} onChange={(e) => setConfirmed(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[#0F4C3A]" data-qris-confirm="" />
        <span>
          Saya sudah memindai QRIS ini dengan aplikasi pembayaran dan nama merchant yang muncul sama dengan{" "}
          <span className="font-semibold">{merchantName.trim() || "nama di atas"}</span>.
        </span>
      </label>

      {error && (
        <p role="alert" className="rounded-[12px] bg-[#FFF1F2] px-3 py-2 text-[13px] font-medium text-[#9F1239]" data-qris-error="">
          {error}
        </p>
      )}
    </form>
  );

  const submitLabel = saving ? "Menyimpan…" : replacing ? "Simpan & Ganti QRIS" : "Simpan & Aktifkan QRIS";

  if (mobile) {
    return (
      <MobileSheet
        open={open}
        onOpenChange={onOpenChange}
        title={replacing ? "Ganti QRIS" : "Unggah QRIS"}
        dataSheet="qris-upload"
        footerClassName="pb-[calc(1rem+env(safe-area-inset-bottom))]"
        footer={
          <MobilePrimaryButton type="submit" form={formId} disabled={!canSave} className="min-h-[48px]" data-qris-save="">
            {saving && <Loader2 className="h-4 w-4 animate-spin" />} {submitLabel}
          </MobilePrimaryButton>
        }
      >
        {body}
      </MobileSheet>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[520px]" data-qris-dialog="">
        <DialogHeader>
          <DialogTitle>{replacing ? "Ganti QRIS" : "Unggah QRIS"}</DialogTitle>
          <DialogDescription>QRIS baru langsung tampil di website dan menggantikan versi sebelumnya. Setiap perubahan tercatat di riwayat.</DialogDescription>
        </DialogHeader>
        {body}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className={BTN_OUTLINE} onClick={() => onOpenChange(false)}>Batal</button>
          <button type="submit" form={formId} className={BTN_PRIMARY} disabled={!canSave} data-qris-save="">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} {submitLabel}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/* ───────────── Nonaktifkan QRIS ───────────── */

function DeactivateQrisDialog({
  open,
  onOpenChange,
  merchantName,
  onDone,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  merchantName: string;
  onDone: (msg: string) => void | Promise<void>;
}) {
  const mobile = useIsMobile();
  const formId = useId();
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setNote("");
      setError(null);
    }
  }, [open]);

  const ok = qrisDeactivateSchema.safeParse({ note }).success;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!ok || saving) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/payment-settings/qris/deactivate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ note }) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(j.error ?? "Gagal menonaktifkan QRIS.");
        return;
      }
      await onDone(j.message ?? "QRIS dinonaktifkan.");
    } catch {
      setError("Koneksi terputus. Coba lagi.");
    } finally {
      setSaving(false);
    }
  }

  const body = (
    <form id={formId} onSubmit={submit} className="space-y-3">
      <p className="rounded-[12px] bg-[#FEF6E7] px-3 py-2.5 text-[13px] text-[#7C2D12]">
        QRIS <span className="font-semibold">{merchantName}</span> berhenti tampil di website. Pengunjung akan diarahkan ke Transfer BSI dan WhatsApp sampai QRIS baru diunggah.
      </p>
      <div>
        <label className={LABEL} htmlFor={`${formId}-note`}>Alasan / catatan <span className="text-[#9F1239]">*</span></label>
        <textarea id={`${formId}-note`} value={note} onChange={(e) => setNote(e.target.value)} rows={3} className={cn(FIELD, "resize-none")} placeholder="Mis. QRIS lama tidak berlaku lagi" maxLength={300} data-qris-deactivate-note="" />
        <p className="mt-1 text-[12px] text-[#8A9792]">Minimal 5 karakter. Tercatat permanen di riwayat.</p>
      </div>
      {error && (
        <p role="alert" className="rounded-[12px] bg-[#FFF1F2] px-3 py-2 text-[13px] font-medium text-[#9F1239]">
          {error}
        </p>
      )}
    </form>
  );

  const action = (
    <button
      type="submit"
      form={formId}
      disabled={!ok || saving}
      className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[12px] bg-[#B45309] px-4 text-[14px] font-semibold text-white transition-colors hover:bg-[#92400E] disabled:bg-[#B45309]/30 md:min-h-[44px] md:w-auto"
      data-qris-deactivate-confirm=""
    >
      {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <PowerOff className="h-4 w-4" />} Nonaktifkan QRIS
    </button>
  );

  if (mobile) {
    return (
      <MobileSheet open={open} onOpenChange={onOpenChange} title="Nonaktifkan QRIS" dataSheet="qris-deactivate" footerClassName="pb-[calc(1rem+env(safe-area-inset-bottom))]" footer={action}>
        {body}
      </MobileSheet>
    );
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[460px]" data-qris-deactivate-dialog="">
        <DialogHeader>
          <DialogTitle>Nonaktifkan QRIS?</DialogTitle>
          <DialogDescription>Tindakan ini tercatat di riwayat perubahan.</DialogDescription>
        </DialogHeader>
        {body}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className={BTN_OUTLINE} onClick={() => onOpenChange(false)}>Batal</button>
          {action}
        </div>
      </DialogContent>
    </Dialog>
  );
}
