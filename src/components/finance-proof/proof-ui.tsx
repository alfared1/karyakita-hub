"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Camera, CheckCircle2, Download, ExternalLink, FileText, ImageUp, Loader2, Paperclip, RefreshCw, Trash2, X, XCircle, ZoomIn, ZoomOut } from "lucide-react";
import type { FinancePaymentMethod } from "@prisma/client";
import { cn } from "@/lib/utils";
import { shrinkImage } from "@/lib/client-image";
import {
  CHANNEL_SHORT,
  isInternalProof,
  isOfficialChannel,
  PROOF_ACCEPT,
  PROOF_MAX_ORIGINAL,
  PROOF_MAX_UPLOAD,
  proofHref,
} from "@/lib/finance-proof-shared";

/* ── Unggah ── */

type Uploaded = { url: string; mimeType: string };

/** Kompres gambar di browser (maks. 1600px WebP) lalu unggah ke /api/finance/proofs. PDF dikirim apa adanya. */
export async function uploadProofFile(file: File): Promise<{ ok: true; proof: Uploaded } | { ok: false; error: string }> {
  const isPdf = file.type === "application/pdf";
  if (!isPdf && !/^image\/(jpeg|png|webp|heic|heif)$/.test(file.type)) return { ok: false, error: "Format bukti harus JPG, PNG, WebP, atau PDF." };
  if (file.size > PROOF_MAX_ORIGINAL) return { ok: false, error: "Ukuran berkas maksimal 5 MB." };
  try {
    let blob: Blob = file;
    let width: number | null = null;
    let height: number | null = null;
    if (!isPdf) {
      const shrunk = await shrinkImage(file, { maxWidth: 1600, quality: 0.82, skipBelow: 250 * 1024 });
      blob = shrunk.blob;
      width = shrunk.width;
      height = shrunk.height;
    }
    if (blob.size > PROOF_MAX_UPLOAD) return { ok: false, error: isPdf ? "PDF maksimal 4 MB. Perkecil dulu atau unggah tangkapan layarnya." : "Gambar masih terlalu besar setelah dikompresi." };
    const form = new FormData();
    form.set("file", blob, file.name.replace(/\.(heic|heif)$/i, ".webp"));
    if (width) form.set("width", String(width));
    if (height) form.set("height", String(height));
    const res = await fetch("/api/finance/proofs", { method: "POST", body: form });
    const data = await res.json().catch(() => null);
    if (!res.ok) return { ok: false, error: data?.error ?? "Bukti gagal diunggah." };
    return { ok: true, proof: { url: data.proof.url, mimeType: data.proof.mimeType } };
  } catch {
    return { ok: false, error: "Berkas tidak bisa dibaca atau koneksi terputus. Coba lagi." };
  }
}

const isPdfUrl = (url: string, mime?: string | null) => mime === "application/pdf" || /\.pdf($|\?)/i.test(url);

function Thumb({ url, mimeType, className }: { url: string; mimeType?: string | null; className?: string }) {
  const [failed, setFailed] = useState(false);
  const internal = isInternalProof(url);
  if (!internal || isPdfUrl(url, mimeType) || failed) {
    const Icon = internal && !failed ? FileText : ExternalLink;
    return (
      <span className={cn("flex items-center justify-center bg-[#EEF5F2] text-[#0F4C3A]", className)} aria-hidden>
        <Icon className="h-5 w-5" strokeWidth={1.8} />
      </span>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt="" loading="lazy" onError={() => setFailed(true)} className={cn("object-cover", className)} />;
}

/**
 * Area unggah bukti: dua tombol berdampingan (Ambil Foto → kamera belakang, Pilih Galeri/File),
 * pratinjau thumbnail instan dengan Ganti & Hapus. Selebar kartu form, tinggi sentuh ≥ 44px.
 */
export function ProofUploader({
  value,
  onChange,
  required = false,
  label = "Bukti Transaksi",
  hint,
  error,
  compact = false,
  disabled = false,
  onPreview,
}: {
  value: string;
  onChange: (url: string) => void;
  required?: boolean;
  label?: string;
  hint?: string;
  error?: string | null;
  /** Versi ringkas untuk sel tabel desktop. */
  compact?: boolean;
  disabled?: boolean;
  onPreview?: (url: string) => void;
}) {
  const uid = useId();
  const cameraRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [mime, setMime] = useState<string | null>(null);
  const shown = error ?? localError;

  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    setLocalError(null);
    const r = await uploadProofFile(file);
    setBusy(false);
    if (!r.ok) {
      setLocalError(r.error);
      return;
    }
    setMime(r.proof.mimeType);
    onChange(r.proof.url);
  }

  const inputs = (
    <>
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} onChange={pick} data-proof-camera="" aria-hidden />
      <input ref={fileRef} type="file" accept={PROOF_ACCEPT} className="sr-only" tabIndex={-1} onChange={pick} data-proof-file="" aria-hidden />
    </>
  );

  if (compact) {
    return (
      <div className="flex items-center gap-1.5" data-proof-uploader="compact">
        {inputs}
        {value ? (
          <>
            <button type="button" onClick={() => onPreview?.(value)} className="inline-flex h-8 items-center gap-1 rounded-[8px] px-1.5 text-[12px] font-semibold text-[#0F4C3A] hover:bg-[#EEF5F2]" data-proof-preview="">
              <Paperclip className="h-3.5 w-3.5" /> Bukti
            </button>
            <button type="button" disabled={busy || disabled} onClick={() => fileRef.current?.click()} className="inline-flex h-8 items-center rounded-[8px] px-1.5 text-[12px] font-semibold text-[#5F6B66] hover:bg-[#EEF5F2]">
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Ganti"}
            </button>
          </>
        ) : (
          <button type="button" disabled={busy || disabled} onClick={() => fileRef.current?.click()} data-proof-pick="" className={cn("inline-flex h-8 items-center gap-1 rounded-[8px] border border-dashed px-2 text-[12px] font-semibold", required ? "border-[#B45309]/40 text-[#B45309]" : "border-[#0F4C3A]/25 text-[#0F4C3A]", "hover:bg-[#F8FAF9]")}>
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ImageUp className="h-3.5 w-3.5" />} {required ? "Unggah (wajib)" : "Unggah"}
          </button>
        )}
        {shown && <span role="alert" className="text-[11px] font-semibold text-[#B91C1C]">{shown}</span>}
      </div>
    );
  }

  return (
    <div className="w-full" data-proof-uploader="">
      {inputs}
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <span className="block text-[12.5px] font-semibold text-[#475569]" id={`${uid}-label`}>
          {label} {required ? <span className="text-[#B45309]">(wajib)</span> : <span className="font-medium text-[#94A3B8]">(dianjurkan)</span>}
        </span>
      </div>
      {value ? (
        <div className="flex items-center gap-3 rounded-2xl border border-[#0F4C3A]/15 bg-[#F8FAF9] p-2.5" data-proof-attached="">
          <button type="button" onClick={() => onPreview?.(value)} aria-label="Pratinjau bukti" className="shrink-0 overflow-hidden rounded-xl ring-1 ring-black/5">
            <Thumb url={value} mimeType={mime} className="h-14 w-14" />
          </button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-semibold text-[#0F172A]">{isInternalProof(value) ? (isPdfUrl(value, mime) ? "Dokumen PDF terlampir" : "Foto bukti terlampir") : "Link bukti terlampir"}</p>
            <p className="truncate text-[12px] text-[#64748B]">{isInternalProof(value) ? "Tersimpan aman di Hub" : value.replace(/^https?:\/\//, "")}</p>
          </div>
          <div className="flex shrink-0 gap-1.5">
            <button type="button" disabled={busy || disabled} onClick={() => fileRef.current?.click()} data-proof-replace="" className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-[#0F4C3A]/15 bg-white px-3 text-[13px] font-semibold text-[#0F4C3A] hover:bg-[#EEF5F2] md:min-h-[36px]">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />} Ganti
            </button>
            <button type="button" disabled={busy || disabled} onClick={() => { onChange(""); setMime(null); }} data-proof-remove="" aria-label="Hapus bukti" className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-[#B91C1C]/20 bg-white px-3 text-[13px] font-semibold text-[#B91C1C] hover:bg-[#FEF2F2] md:min-h-[36px]">
              <Trash2 className="h-3.5 w-3.5" /> <span className="max-sm:sr-only">Hapus</span>
            </button>
          </div>
        </div>
      ) : (
        <div className={cn("rounded-2xl border border-dashed p-2.5", shown ? "border-[#B91C1C]/40 bg-[#FEF2F2]/40" : required ? "border-[#B45309]/35 bg-[#FFFBF3]" : "border-[#0F4C3A]/20 bg-[#F8FAF9]")}>
          <div className="grid grid-cols-2 gap-2.5 md:grid-cols-1">
            <button type="button" disabled={busy || disabled} onClick={() => cameraRef.current?.click()} data-proof-take="" className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#0F4C3A] px-3 text-[13.5px] font-semibold text-white hover:bg-[#15634D] disabled:opacity-60 md:hidden">
              <Camera className="h-4 w-4" /> Ambil Foto
            </button>
            <button type="button" disabled={busy || disabled} onClick={() => fileRef.current?.click()} data-proof-pick="" className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#0F4C3A]/20 bg-white px-3 text-[13.5px] font-semibold text-[#0F4C3A] hover:bg-[#EEF5F2] disabled:opacity-60 md:min-h-[40px]">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImageUp className="h-4 w-4" />} <span className="md:hidden">Pilih Galeri/File</span><span className="hidden md:inline">Pilih Foto / PDF Bukti</span>
            </button>
          </div>
          <p className="mt-2 text-[12px] leading-snug text-[#64748B]">
            {busy ? "Mengompres & mengunggah…" : hint ?? (required ? "Nota, struk, atau bukti transfer BSI/QRIS. JPG, PNG, WebP, PDF · maks. 5 MB." : "Lampirkan bukti transfer BSI / screenshot QRIS jika ada. JPG, PNG, WebP, PDF · maks. 5 MB.")}
          </p>
        </div>
      )}
      {shown && <p role="alert" className="mt-1.5 text-[12px] font-semibold text-[#B91C1C]" data-proof-error="">{shown}</p>}
    </div>
  );
}

/* ── Badge kanal & tombol Lihat Bukti ── */

export function ChannelBadge({ method, className }: { method: FinancePaymentMethod; className?: string }) {
  const official = isOfficialChannel(method);
  return (
    <span
      data-channel-badge={method}
      className={cn(
        "inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums",
        official ? "bg-[#EEF5F2] text-[#0F4C3A] ring-1 ring-inset ring-[#0F4C3A]/15" : "bg-[#F1F5F9] text-[#475569]",
        className,
      )}
    >
      {CHANNEL_SHORT[method]}
    </span>
  );
}

export function ProofButton({ url, onOpen, className, size = "sm" }: { url: string | null; onOpen: (url: string) => void; className?: string; size?: "sm" | "lg" }) {
  if (!url) {
    return <span className={cn("text-[12px] text-[#94A3B8]", className)} data-proof-none="">Tanpa lampiran</span>;
  }
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onOpen(url);
      }}
      data-proof-view=""
      className={cn(
        "inline-flex items-center justify-center gap-1.5 rounded-xl font-semibold text-[#0F4C3A] transition-colors hover:bg-[#EEF5F2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/30",
        size === "lg" ? "min-h-[44px] border border-[#0F4C3A]/20 bg-white px-3.5 text-[13.5px] lg:min-h-[40px]" : "h-8 px-1.5 text-[12.5px]",
        className,
      )}
    >
      <Paperclip className="h-4 w-4" /> Lihat Bukti
    </button>
  );
}

/* ── Lightbox ── */

export interface LightboxReview {
  busy: boolean;
  disabledReason?: string | null;
  onApprove: () => Promise<boolean> | boolean;
  onReject: (note: string) => Promise<boolean> | boolean;
}

/**
 * Pratinjau bukti layar penuh (latar gelap). Ketuk gambar untuk memperbesar; unduh / buka tab baru;
 * bagi CEO & CFO tersedia Setujui / Tolak langsung di bilah bawah (aman dari safe-area).
 */
export function ProofLightbox({
  url,
  open,
  onOpenChange,
  title,
  meta = [],
  review,
}: {
  url: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  meta?: string[];
  review?: LightboxReview | null;
}) {
  const [zoom, setZoom] = useState(false);
  const [failed, setFailed] = useState(false);
  const [mime, setMime] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState("");
  const [noteError, setNoteError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setZoom(false);
    setFailed(false);
    setRejecting(false);
    setNote("");
    setNoteError(null);
    setMime(null);
    if (url && isInternalProof(url)) {
      // Tipe isi dari server (gambar vs PDF) tanpa mengunduh ulang seluruh berkas.
      fetch(url, { method: "HEAD" })
        .then((r) => setMime(r.ok ? r.headers.get("content-type") : null))
        .catch(() => setMime(null));
    }
  }, [open, url]);

  if (!url) return null;
  const internal = isInternalProof(url);
  const pdf = internal && mime === "application/pdf";
  const image = internal && !pdf && !failed;

  async function reject() {
    if (!review) return;
    const trimmed = note.trim();
    if (trimmed.length < 10) {
      setNoteError("Alasan penolakan minimal 10 karakter.");
      return;
    }
    const ok = await review.onReject(trimmed);
    if (ok) onOpenChange(false);
  }

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay data-proof-backdrop="" className="fixed inset-0 z-[80] bg-[#050B09]/[0.92] backdrop-blur-sm data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content
          data-proof-lightbox=""
          aria-describedby={undefined}
          className="fixed inset-0 z-[81] flex flex-col text-white outline-none md:inset-6 md:overflow-hidden md:rounded-[24px] md:bg-[#0B1412] md:shadow-2xl"
        >
          <header className="flex items-start gap-3 px-4 pb-3 pt-[calc(0.75rem+env(safe-area-inset-top))] md:pt-4">
            <div className="min-w-0 flex-1">
              <DialogPrimitive.Title className="truncate font-heading text-[16px] font-semibold text-white">{title}</DialogPrimitive.Title>
              {meta.length > 0 && (
                <div className="mt-0.5 space-y-0.5" data-proof-meta="">
                  {meta.map((m) => (
                    <p key={m} className="text-[12.5px] leading-snug text-white/70">{m}</p>
                  ))}
                </div>
              )}
            </div>
            <DialogPrimitive.Close aria-label="Tutup pratinjau" data-proof-close="" className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/[0.12] text-white transition hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50">
              <X className="h-5 w-5" />
            </DialogPrimitive.Close>
          </header>

          <div className={cn("relative flex min-h-0 flex-1 items-center justify-center", zoom ? "overflow-auto" : "overflow-hidden")} data-proof-stage="">
            {image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={url}
                alt={`Bukti: ${title}`}
                onError={() => setFailed(true)}
                onClick={() => setZoom((z) => !z)}
                data-proof-image=""
                className={cn("select-none transition-transform duration-200", zoom ? "max-w-none cursor-zoom-out" : "max-h-full max-w-full cursor-zoom-in object-contain px-2")}
                style={zoom ? { width: "200%", height: "auto" } : undefined}
              />
            ) : pdf ? (
              <div className="flex h-full w-full flex-col">
                <iframe src={url} title={`Bukti PDF: ${title}`} className="hidden h-full w-full flex-1 bg-white md:block" data-proof-pdf="" />
                <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center md:hidden">
                  <FileText className="h-12 w-12 text-white/80" strokeWidth={1.5} />
                  <p className="text-[14px] text-white/80">Bukti berupa dokumen PDF.</p>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-3 px-6 text-center" data-proof-external="">
                <ExternalLink className="h-10 w-10 text-white/80" strokeWidth={1.5} />
                <p className="max-w-sm text-[14px] text-white/80">{internal ? "Bukti belum bisa ditampilkan di sini." : "Bukti tersimpan sebagai link eksternal (mis. Google Drive)."}</p>
                <p className="max-w-full break-all text-[12px] text-white/55">{internal ? "" : url}</p>
              </div>
            )}
          </div>

          <footer className="space-y-2.5 border-t border-white/10 bg-black/30 px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3">
            <div className="flex flex-wrap items-center justify-center gap-2">
              {image && (
                <button type="button" onClick={() => setZoom((z) => !z)} className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-white/[0.12] px-3.5 text-[13.5px] font-semibold hover:bg-white/20 md:min-h-[40px]" data-proof-zoom="">
                  {zoom ? <ZoomOut className="h-4 w-4" /> : <ZoomIn className="h-4 w-4" />} {zoom ? "Perkecil" : "Perbesar"}
                </button>
              )}
              <a href={url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-white/[0.12] px-3.5 text-[13.5px] font-semibold hover:bg-white/20 md:min-h-[40px]" data-proof-open-tab="">
                <ExternalLink className="h-4 w-4" /> Buka Tab Baru
              </a>
              {internal && (
                <a href={proofHref(url, true)} className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-white/[0.12] px-3.5 text-[13.5px] font-semibold hover:bg-white/20 md:min-h-[40px]" data-proof-download="">
                  <Download className="h-4 w-4" /> Unduh
                </a>
              )}
            </div>

            {review && (
              <div className="space-y-2" data-proof-review="">
                {review.disabledReason && <p className="text-center text-[12.5px] text-white/70">{review.disabledReason}</p>}
                {rejecting ? (
                  <div className="space-y-2">
                    <textarea
                      autoFocus
                      rows={2}
                      maxLength={500}
                      value={note}
                      onChange={(e) => {
                        setNote(e.target.value);
                        setNoteError(null);
                      }}
                      placeholder="Alasan penolakan (min. 10 karakter), mis. bukti transfer kurang jelas"
                      className="w-full rounded-xl border border-white/20 bg-white/10 px-3 py-2.5 text-base text-white outline-none placeholder:text-white/45 focus:border-white/40 md:text-[14px]"
                      data-proof-reject-note=""
                    />
                    {noteError && <p role="alert" className="text-[12.5px] font-semibold text-rose-300">{noteError}</p>}
                    <div className="grid grid-cols-2 gap-2.5">
                      <button type="button" onClick={() => setRejecting(false)} className="min-h-[48px] rounded-xl bg-white/[0.12] text-[14px] font-semibold hover:bg-white/20">Batal</button>
                      <button type="button" disabled={review.busy} onClick={() => void reject()} data-proof-reject-submit="" className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl bg-[#B91C1C] text-[14px] font-semibold hover:bg-[#991B1B] disabled:opacity-60">
                        {review.busy && <Loader2 className="h-4 w-4 animate-spin" />} Tolak Pengajuan
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2.5">
                    <button type="button" disabled={review.busy || !!review.disabledReason} onClick={() => setRejecting(true)} data-proof-reject="" className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border border-white/25 text-[14px] font-semibold text-white hover:bg-white/10 disabled:opacity-50">
                      <XCircle className="h-4 w-4" /> Tolak
                    </button>
                    <button
                      type="button"
                      disabled={review.busy || !!review.disabledReason}
                      onClick={async () => {
                        const ok = await review.onApprove();
                        if (ok) onOpenChange(false);
                      }}
                      data-proof-approve=""
                      className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl bg-[#0F4C3A] text-[14px] font-semibold text-white hover:bg-[#15634D] disabled:opacity-50"
                    >
                      {review.busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />} Setujui
                    </button>
                  </div>
                )}
              </div>
            )}
          </footer>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
