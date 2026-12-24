"use client";

import React from "react";
import { Inbox, Plus } from "lucide-react";
import { CATEGORY_LABEL, PAYMENT_LABEL, wibStamp } from "@/lib/finance-ledger";
import { cn } from "@/lib/utils";
import { ProofLink, StatusBadge, SUBMISSION_TYPE_LABEL, TypeIcon, shortDate, signedAmount, type SubmissionDTO } from "@/components/finance-submissions/submission-ui";

/** Riwayat pengajuan milik pengguna yang sedang login (Maker). Tidak pernah memuat pengajuan anggota lain. */
export function MySubmissions({ items, onCreate }: { items: SubmissionDTO[]; onCreate: () => void }) {
  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center rounded-[18px] border border-dashed border-[#0F4C3A]/20 bg-white px-6 py-12 text-center" data-my-submissions-empty="">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#EEF5F2] text-[#0F4C3A]">
          <Inbox className="h-6 w-6" strokeWidth={1.8} />
        </span>
        <p className="mt-3 font-heading text-[16px] font-bold text-[#0F172A]">Belum ada pengajuan</p>
        <p className="mt-1 max-w-sm text-[13px] text-[#64748B]">Ajukan pemasukan, pengeluaran operasional, atau zakat. CFO/CEO akan memverifikasinya sebelum masuk Pembukuan.</p>
        <button type="button" onClick={onCreate} className="mt-4 inline-flex h-11 items-center gap-1.5 rounded-[12px] bg-[#0F4C3A] px-4 text-[14px] font-semibold text-white hover:bg-[#0B3B2D] md:h-10 md:text-[13.5px]">
          <Plus className="h-4 w-4" /> Ajukan Transaksi
        </button>
      </div>
    );
  }

  return (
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
              <p className="mt-1 text-[12.5px] leading-snug text-[#64748B]">
                {SUBMISSION_TYPE_LABEL[s.type]} · {CATEGORY_LABEL[s.category]} · {PAYMENT_LABEL[s.paymentMethod]} · {shortDate(s.date)}
              </p>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px]">
                <ProofLink url={s.proofUrl} />
                <span className="text-[#94A3B8]">Diajukan {wibStamp(s.createdAt)}</span>
              </div>
              {s.status === "APPROVED" && (
                <p className="mt-2 rounded-xl bg-[#EEF5F2] px-3 py-2 text-[12.5px] leading-snug text-[#0F4C3A]" data-submission-posted="">
                  Tercatat di Pembukuan{s.postedCode ? ` sebagai ${s.postedCode}` : ""}
                  {s.reviewedBy ? ` · diverifikasi ${s.reviewedBy.name}` : ""}
                </p>
              )}
              {s.status === "REJECTED" && (
                <p className="mt-2 rounded-xl bg-[#FEF2F2] px-3 py-2 text-[12.5px] leading-snug text-[#991B1B]" data-submission-reject-note="">
                  <span className="font-semibold">Alasan{s.reviewedBy ? ` dari ${s.reviewedBy.name}` : ""}:</span> {s.reviewNote}
                </p>
              )}
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}
