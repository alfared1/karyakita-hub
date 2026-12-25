"use client";

import React, { useState } from "react";
import { Inbox, Plus, RotateCcw } from "lucide-react";
import { CATEGORY_LABEL, wibStamp } from "@/lib/finance-ledger";
import { cn } from "@/lib/utils";
import { CHANNEL_SHORT, verificationLine, wibLong } from "@/lib/finance-proof-shared";
import { ChannelBadge, ProofButton, ProofLightbox, ProofUploader } from "@/components/finance-proof/proof-ui";
import { StatusBadge, SUBMISSION_TYPE_LABEL, TypeIcon, shortDate, signedAmount, type SubmissionDTO, type SubmissionSeed } from "@/components/finance-submissions/submission-ui";

/** Riwayat pengajuan milik pengguna yang sedang login (Maker). Tidak pernah memuat pengajuan anggota lain. */
export function MySubmissions({
  items,
  onCreate,
  onUpdated,
  onResubmit,
}: {
  items: SubmissionDTO[];
  onCreate: () => void;
  /** Bukti dilengkapi/diganti pada pengajuan PENDING. */
  onUpdated?: (s: SubmissionDTO) => void;
  /** Ajukan ulang pengajuan yang ditolak (form terisi, bukti baru wajib dipilih lagi). */
  onResubmit?: (seed: SubmissionSeed) => void;
}) {
  const [preview, setPreview] = useState<SubmissionDTO | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function attach(s: SubmissionDTO, url: string) {
    if (!url) return;
    setSavingId(s.id);
    setErrors((e) => ({ ...e, [s.id]: "" }));
    try {
      const res = await fetch(`/api/finance/submissions/${s.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ proofUrl: url }) });
      const data = await res.json().catch(() => null);
      if (!res.ok) setErrors((e) => ({ ...e, [s.id]: data?.error ?? "Bukti gagal disimpan." }));
      else onUpdated?.(data.submission as SubmissionDTO);
    } catch {
      setErrors((e) => ({ ...e, [s.id]: "Koneksi terputus. Coba lagi." }));
    } finally {
      setSavingId(null);
    }
  }

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center rounded-[18px] border border-dashed border-[#0F4C3A]/20 bg-white px-6 py-12 text-center" data-my-submissions-empty="">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#EEF5F2] text-[#0F4C3A]">
          <Inbox className="h-6 w-6" strokeWidth={1.8} />
        </span>
        <p className="mt-3 font-heading text-[16px] font-bold text-[#0F172A]">Belum ada pengajuan</p>
        <p className="mt-1 max-w-sm text-[13px] text-[#64748B]">Ajukan pemasukan, pengeluaran operasional, atau zakat. CFO/CEO akan memverifikasinya sebelum masuk Pembukuan.</p>
        <button type="button" onClick={onCreate} className="mt-4 inline-flex h-11 items-center justify-center gap-1.5 rounded-[12px] bg-[#0F4C3A] px-4 text-[14px] font-semibold text-white hover:bg-[#15634D] max-md:w-full max-md:rounded-2xl md:h-10 md:text-[13.5px]">
          <Plus className="h-4 w-4" /> Ajukan Transaksi
        </button>
      </div>
    );
  }

  return (
    <>
      <ul className="space-y-2.5" data-my-submissions="">
        {items.map((s) => (
          <li key={s.id} data-submission-id={s.id} className="rounded-[18px] border border-[rgba(15,76,58,0.08)] bg-white p-4 shadow-[0_2px_10px_-6px_rgba(15,31,26,0.12)]">
            <div className="flex items-start gap-3">
              <TypeIcon type={s.type} />
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <p className="min-w-0 break-words text-[14.5px] font-semibold leading-snug text-[#0F172A]">{s.description}</p>
                  <StatusBadge status={s.status} />
                </div>
                <p className={cn("mt-1 font-heading text-[16px] font-bold tabular-nums", s.type === "INCOME" ? "text-[#0F4C3A]" : "text-[#B45309]")}>{signedAmount(s)}</p>
                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[12.5px] leading-snug text-[#64748B]">
                  <ChannelBadge method={s.paymentMethod} />
                  <span>
                    {SUBMISSION_TYPE_LABEL[s.type]} · {CATEGORY_LABEL[s.category]} · {shortDate(s.date)}
                  </span>
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px]">
                  <ProofButton url={s.proofUrl} onOpen={() => setPreview(s)} className="-ml-1.5" />
                  <span className="text-[#94A3B8]">Diajukan {wibStamp(s.createdAt)}</span>
                </div>

                {s.status === "PENDING" && (
                  <div className="mt-2.5" data-my-proof-edit="">
                    <ProofUploader
                      value=""
                      onChange={(url) => void attach(s, url)}
                      label={s.proofUrl ? "Ganti Bukti" : "Lengkapi Bukti"}
                      required={false}
                      disabled={savingId === s.id}
                      hint={s.proofUrl ? "Unggah bukti yang lebih jelas bila diminta CFO/CEO." : "Belum ada lampiran. Unggah nota, bukti transfer BSI, atau screenshot QRIS."}
                      error={errors[s.id] || null}
                    />
                  </div>
                )}

                {s.status === "APPROVED" && (
                  <p className="mt-2 rounded-xl bg-[#EEF5F2] px-3 py-2 text-[12.5px] leading-snug text-[#0F4C3A]" data-submission-posted="">
                    Tercatat di Pembukuan{s.postedCode ? ` sebagai ${s.postedCode}` : ""}
                    {s.reviewedBy ? ` · diverifikasi ${s.reviewedBy.name}${s.reviewedBy.role ? ` (${s.reviewedBy.role})` : ""}` : ""}
                    {s.reviewedAt ? ` · ${wibLong(s.reviewedAt)}` : ""}
                  </p>
                )}
                {s.status === "REJECTED" && (
                  <div className="mt-2 space-y-2">
                    <p className="whitespace-pre-line break-words rounded-xl bg-[#FEF2F2] px-3 py-2 text-[12.5px] leading-relaxed text-[#991B1B]" data-submission-reject-note="">
                      <span className="font-semibold">Alasan{s.reviewedBy ? ` dari ${s.reviewedBy.name}` : ""}:</span> {s.reviewNote}
                    </p>
                    {onResubmit && (
                      <button
                        type="button"
                        onClick={() =>
                          onResubmit({ type: s.type, amount: String(s.amount), date: s.date, category: s.category, paymentMethod: s.paymentMethod, description: s.description })
                        }
                        data-resubmit={s.id}
                        className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-[#0F4C3A]/20 bg-white px-3.5 text-[13.5px] font-semibold text-[#0F4C3A] hover:bg-[#EEF5F2] md:min-h-[38px] md:w-auto"
                      >
                        <RotateCcw className="h-4 w-4" /> Ajukan Ulang dengan Bukti Baru
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          </li>
        ))}
      </ul>
      <ProofLightbox
        url={preview?.proofUrl ?? null}
        open={!!preview}
        onOpenChange={(o) => !o && setPreview(null)}
        title={preview ? preview.description : ""}
        meta={
          preview
            ? [
                `${signedAmount(preview)} · ${SUBMISSION_TYPE_LABEL[preview.type]} · Kanal ${CHANNEL_SHORT[preview.paymentMethod]}`,
                preview.status === "APPROVED" && preview.reviewedBy
                  ? verificationLine({ name: preview.reviewedBy.name, role: preview.reviewedBy.role, at: preview.reviewedAt, channel: preview.paymentMethod, direct: preview.directVerified })
                  : preview.status === "PENDING"
                    ? "Menunggu verifikasi CFO/CEO"
                    : `Ditolak${preview.reviewedBy ? ` oleh ${preview.reviewedBy.name}` : ""}`,
              ]
            : []
        }
      />
    </>
  );
}
