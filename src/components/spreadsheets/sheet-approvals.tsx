"use client";

import React, { useMemo, useState } from "react";
import { CheckCircle2, Inbox, Loader2, XCircle } from "lucide-react";
import type { FinanceStatus } from "@prisma/client";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { MobilePrimaryButton, MobileSheet, useIsMobile } from "@/components/shared/mobile-sheet";
import { CATEGORY_LABEL, wibStamp } from "@/lib/finance-ledger";
import { CHANNEL_FILTERS, CHANNEL_SHORT, verificationLine, wibLong, type ChannelFilter } from "@/lib/finance-proof-shared";
import { ChannelBadge, ProofButton, ProofLightbox } from "@/components/finance-proof/proof-ui";
import { emitFinancePending } from "@/lib/finance-events";
import { notifyWorkspaceMutation } from "@/components/shared/auto-live-sync";
import { cn } from "@/lib/utils";
import { StatusBadge, SUBMISSION_TYPE_LABEL, TypeIcon, shortDate, signedAmount, type SubmissionDTO } from "@/components/finance-submissions/submission-ui";
import type { TxnItem } from "@/components/spreadsheets/types";

const FILTERS: { id: FinanceStatus; label: string }[] = [
  { id: "PENDING", label: "Menunggu" },
  { id: "APPROVED", label: "Disetujui" },
  { id: "REJECTED", label: "Ditolak" },
];

const NOTE_MIN = 10;

/**
 * Tab Persetujuan Kas (Checker, khusus CEO & CFO). Setujui = posting atomik ke Catat Transaksi;
 * Tolak = wajib alasan. Riwayat Disetujui/Ditolak tetap tersimpan sebagai jejak audit.
 */
export function SheetApprovals({
  items,
  onItems,
  currentUserId,
  currentUserRole,
  onPosted,
  notify,
}: {
  items: SubmissionDTO[];
  onItems: (next: SubmissionDTO[]) => void;
  currentUserId: string;
  /** CEO & Founder (SUPER_ADMIN) boleh memverifikasi pengajuannya sendiri. */
  currentUserRole?: string;
  onPosted: (t: TxnItem) => void;
  notify: (msg: string, tone?: "ok" | "error") => void;
}) {
  const mobile = useIsMobile();
  const [filter, setFilter] = useState<FinanceStatus>("PENDING");
  const [channel, setChannel] = useState<ChannelFilter>("ALL");
  const [previewId, setPreviewId] = useState<string | null>(null);
  const selfReviewAllowed = currentUserRole === "SUPER_ADMIN";
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<SubmissionDTO | null>(null);
  const [note, setNote] = useState("");
  const [rejectError, setRejectError] = useState<string | null>(null);

  const counts = useMemo(() => {
    const c: Record<FinanceStatus, number> = { PENDING: 0, APPROVED: 0, REJECTED: 0 };
    for (const s of items) c[s.status] += 1;
    return c;
  }, [items]);
  const byStatus = items.filter((s) => s.status === filter);
  const channelCounts = useMemo(() => {
    const c: Record<ChannelFilter, number> = { ALL: byStatus.length, BSI_7350300672: 0, QRIS: 0, KAS_TUNAI: 0 };
    for (const s of byStatus) c[s.paymentMethod as ChannelFilter] = (c[s.paymentMethod as ChannelFilter] ?? 0) + 1;
    return c;
  }, [byStatus]);
  const visible = byStatus.filter((s) => channel === "ALL" || s.paymentMethod === channel);
  const preview = previewId ? items.find((s) => s.id === previewId) ?? null : null;
  const blockedOwn = (s: SubmissionDTO) => s.submittedBy.id === currentUserId && !selfReviewAllowed;

  function replace(updated: SubmissionDTO) {
    const next = items.map((s) => (s.id === updated.id ? updated : s));
    onItems(next);
    emitFinancePending(next.filter((s) => s.status === "PENDING").length);
  }

  async function refetch() {
    try {
      const res = await fetch("/api/finance/submissions", { cache: "no-store" });
      const data = await res.json().catch(() => null);
      if (res.ok && Array.isArray(data?.submissions)) {
        onItems(data.submissions);
        emitFinancePending(data.pendingCount ?? 0);
      }
    } catch {
      /* biarkan daftar lama; pesan error sudah tampil */
    }
  }

  async function review(s: SubmissionDTO, body: { action: "APPROVE" } | { action: "REJECT"; reviewNote: string }) {
    if (busyId) return false;
    setBusyId(s.id);
    try {
      const res = await fetch(`/api/finance/submissions/${s.id}/review`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        const msg = data?.error ?? "Verifikasi gagal. Coba lagi.";
        if (body.action === "REJECT" && res.status === 400) setRejectError(msg);
        else notify(msg, "error");
        if (res.status === 409 || res.status === 404) void refetch();
        return false;
      }
      replace(data.submission as SubmissionDTO);
      if (data.transaction) onPosted(data.transaction as TxnItem);
      notifyWorkspaceMutation();
      notify(
        body.action === "APPROVE"
          ? `Disetujui dan tercatat di Pembukuan${data.submission?.postedCode ? ` sebagai ${data.submission.postedCode}` : ""}.`
          : "Pengajuan ditolak. Alasan dikirim ke pengaju."
      );
      return true;
    } catch {
      notify("Koneksi terputus. Periksa jaringan lalu coba lagi.", "error");
      return false;
    } finally {
      setBusyId(null);
    }
  }

  async function submitReject(e?: React.FormEvent) {
    e?.preventDefault();
    if (!rejectTarget) return;
    const trimmed = note.trim();
    if (trimmed.length < NOTE_MIN) {
      setRejectError(`Alasan penolakan minimal ${NOTE_MIN} karakter.`);
      return;
    }
    const ok = await review(rejectTarget, { action: "REJECT", reviewNote: trimmed });
    if (ok) setRejectTarget(null);
  }

  function openReject(s: SubmissionDTO) {
    setRejectTarget(s);
    setNote("");
    setRejectError(null);
  }

  const rejectFields = (
    <form id="reject-form" onSubmit={submitReject} className="space-y-3">
      {rejectTarget && (
        <div className="rounded-xl bg-[#F8FAF9] px-3 py-2.5 text-[13px] text-[#475569]">
          <span className="font-semibold text-[#0F172A]">{rejectTarget.description}</span> · {signedAmount(rejectTarget)} · {rejectTarget.submittedBy.name}
        </div>
      )}
      <div>
        <label htmlFor="reject-note" className="mb-1.5 block text-[12.5px] font-semibold text-[#475569]">Alasan penolakan</label>
        <textarea
          id="reject-note"
          rows={4}
          maxLength={500}
          value={note}
          onChange={(e) => {
            setNote(e.target.value);
            setRejectError(null);
          }}
          placeholder="Contoh: Bukti transfer belum dilampirkan, mohon unggah ulang."
          className="min-h-[104px] w-full rounded-xl border border-[#0F4C3A]/15 bg-white px-3 py-2.5 text-base leading-snug text-[#0F172A] outline-none focus:border-[#0F4C3A]/40 focus:ring-2 focus:ring-[#0F4C3A]/15 md:text-[14px]"
          data-reject-note=""
          aria-invalid={!!rejectError}
          aria-describedby="reject-note-hint"
        />
        <p id="reject-note-hint" className={cn("mt-1 text-[12px] tabular-nums", rejectError ? "font-semibold text-[#B91C1C]" : "text-[#64748B]")} role={rejectError ? "alert" : undefined}>
          {rejectError ?? `${note.trim().length}/${NOTE_MIN} karakter minimal · alasan tampil di akun pengaju`}
        </p>
      </div>
      {!mobile && (
        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => setRejectTarget(null)} className="inline-flex h-10 items-center rounded-[12px] border border-[#0F4C3A]/15 px-4 text-[13.5px] font-semibold text-[#0F4C3A] hover:bg-[#EEF5F2]">Batal</button>
          <button type="submit" disabled={!!busyId} data-reject-submit="" className="inline-flex h-10 items-center gap-1.5 rounded-[12px] bg-[#B91C1C] px-4 text-[13.5px] font-semibold text-white hover:bg-[#991B1B] disabled:opacity-60">
            {busyId && <Loader2 className="h-4 w-4 animate-spin" />} Tolak Pengajuan
          </button>
        </div>
      )}
    </form>
  );

  return (
    <div className="space-y-3" data-approvals="">
      <div role="group" aria-label="Filter status pengajuan" className="-mx-4 flex gap-2 overflow-x-auto whitespace-nowrap px-4 pb-1 [scrollbar-width:none] md:mx-0 md:px-0 [&::-webkit-scrollbar]:hidden">
        {FILTERS.map((x) => (
          <button
            key={x.id}
            type="button"
            aria-pressed={filter === x.id}
            data-approval-filter={x.id}
            onClick={() => setFilter(x.id)}
            className={cn(
              "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/30",
              filter === x.id ? "border-[#0F4C3A] bg-[#0F4C3A] text-white" : "border-[#0F4C3A]/15 bg-white text-[#475569] hover:bg-[#F8FAF9]"
            )}
          >
            {x.label}
            <span className={cn("rounded-full px-1.5 text-[11px] tabular-nums", filter === x.id ? "bg-white/20" : x.id === "PENDING" && counts.PENDING > 0 ? "bg-[#B45309] text-white" : "bg-[#F1F5F9]")}>{counts[x.id]}</span>
          </button>
        ))}
      </div>

      <div role="group" aria-label="Filter kanal pembayaran" className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto whitespace-nowrap px-4 pb-1 [scrollbar-width:none] md:mx-0 md:px-0 [&::-webkit-scrollbar]:hidden" data-approval-channels="">
        {CHANNEL_FILTERS.map((x) => (
          <button
            key={x.id}
            type="button"
            aria-pressed={channel === x.id}
            data-approval-channel={x.id}
            onClick={() => setChannel(x.id)}
            className={cn(
              "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/30",
              channel === x.id ? "bg-[#EEF5F2] text-[#0F4C3A] ring-1 ring-inset ring-[#0F4C3A]/30" : "bg-[#F1F5F9]/80 text-[#475569] hover:bg-[#EEF5F2]"
            )}
          >
            {x.label}
            <span className="tabular-nums text-[11px] opacity-70">{channelCounts[x.id]}</span>
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <div className="flex flex-col items-center rounded-[18px] border border-dashed border-[#0F4C3A]/20 bg-white px-6 py-12 text-center" data-approvals-empty="">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#EEF5F2] text-[#0F4C3A]"><Inbox className="h-6 w-6" strokeWidth={1.8} /></span>
          <p className="mt-3 font-heading text-[16px] font-bold text-[#0F172A]">
            {channel !== "ALL" ? `Tidak ada pengajuan kanal ${CHANNEL_SHORT[channel]}` : filter === "PENDING" ? "Tidak ada pengajuan yang menunggu" : filter === "APPROVED" ? "Belum ada pengajuan disetujui" : "Belum ada pengajuan ditolak"}
          </p>
          <p className="mt-1 max-w-sm text-[13px] text-[#64748B]">Anggota mengajukan transaksi dari halaman Laporan Keuangan. Pengajuan baru akan muncul di sini.</p>
        </div>
      ) : (
        <ul className="space-y-2.5">
          {visible.map((s) => {
            const own = s.submittedBy.id === currentUserId;
            const blocked = blockedOwn(s);
            const busy = busyId === s.id;
            return (
              <li key={s.id} data-approval-id={s.id} className="rounded-[18px] border border-[rgba(15,76,58,0.08)] bg-white p-4 shadow-[0_2px_10px_-6px_rgba(15,31,26,0.12)]">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <TypeIcon type={s.type} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="min-w-0 break-words text-[14.5px] font-semibold leading-snug text-[#0F172A]">{s.description}</p>
                        <StatusBadge status={s.status} view="checker" />
                      </div>
                      <p className="mt-0.5 text-[12.5px] leading-snug text-[#64748B]">
                        <span className="font-semibold text-[#334155]">{s.submittedBy.name}</span> · {shortDate(s.date)} · {SUBMISSION_TYPE_LABEL[s.type]} · {CATEGORY_LABEL[s.category]}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <ChannelBadge method={s.paymentMethod} />
                        {!s.proofUrl && <span className="text-[12px] text-[#94A3B8]" data-proof-none="">Tanpa lampiran</span>}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px]">
                        <span className={cn("font-heading text-[16px] font-bold tabular-nums", s.type === "INCOME" ? "text-[#0F4C3A]" : "text-[#B45309]")}>{signedAmount(s)}</span>
                        {s.status !== "PENDING" && s.proofUrl && <ProofButton url={s.proofUrl} onOpen={() => setPreviewId(s.id)} />}
                        {s.status !== "PENDING" && s.reviewedAt && (
                          <span className="text-[#94A3B8]" data-review-audit="">
                            {s.status === "APPROVED" ? (s.directVerified ? "Dicatat & diverifikasi langsung" : "Disetujui") : "Ditolak"} {s.reviewedBy ? `oleh ${s.reviewedBy.name}${s.reviewedBy.role ? ` (${s.reviewedBy.role})` : ""} ` : ""}· {wibLong(s.reviewedAt)}
                          </span>
                        )}
                      </div>
                      {s.status === "APPROVED" && s.postedCode && (
                        <p className="mt-1.5 text-[12.5px] font-semibold text-[#0F4C3A]">Tercatat sebagai {s.postedCode}</p>
                      )}
                      {s.status === "REJECTED" && s.reviewNote && (
                        <p className="mt-1.5 rounded-xl bg-[#FEF2F2] px-3 py-2 text-[12.5px] text-[#991B1B]">Alasan: {s.reviewNote}</p>
                      )}
                      {s.status === "PENDING" && own && (
                        <p className="mt-1.5 text-[12px] text-[#64748B]" data-own-submission="">
                          {blocked
                            ? "Pengajuan Anda sendiri: perlu diverifikasi CEO/CFO lain (prinsip Maker-Checker)."
                            : "Pengajuan Anda sendiri: sebagai CEO & Founder Anda boleh memverifikasinya langsung (rekonsiliasi mutasi BSI/QRIS)."}
                        </p>
                      )}
                    </div>
                  </div>
                  {s.status === "PENDING" && (
                    <div className="grid grid-cols-2 gap-2 lg:flex lg:shrink-0" data-approval-actions="">
                      <button
                        type="button"
                        disabled={blocked || !!busyId}
                        onClick={() => void review(s, { action: "APPROVE" })}
                        data-approve={s.id}
                        className="col-span-2 inline-flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-[12px] bg-[#0F4C3A] px-4 text-[13.5px] font-semibold text-white transition hover:bg-[#15634D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/40 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 lg:order-2 lg:min-h-[40px]"
                      >
                        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />} Setujui &amp; Masuk Pembukuan
                      </button>
                      {s.proofUrl ? (
                        <ProofButton url={s.proofUrl} onOpen={() => setPreviewId(s.id)} size="lg" className="lg:order-1" />
                      ) : (
                        <span className="inline-flex min-h-[44px] items-center justify-center rounded-[12px] bg-[#F8FAF9] px-3 text-[12.5px] font-medium text-[#94A3B8] lg:order-1 lg:min-h-[40px]">Tanpa lampiran</span>
                      )}
                      <button
                        type="button"
                        disabled={blocked || !!busyId}
                        onClick={() => openReject(s)}
                        data-reject={s.id}
                        className="inline-flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-[12px] border border-[#B91C1C]/25 bg-white px-4 text-[13.5px] font-semibold text-[#B91C1C] transition hover:bg-[#FEF2F2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B91C1C]/30 disabled:cursor-not-allowed disabled:opacity-50 lg:order-3 lg:min-h-[40px]"
                      >
                        <XCircle className="h-4 w-4" /> Tolak
                      </button>
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <ProofLightbox
        url={preview?.proofUrl ?? null}
        open={!!preview}
        onOpenChange={(o) => !o && setPreviewId(null)}
        title={preview ? preview.description : ""}
        meta={
          preview
            ? [
                `${signedAmount(preview)} · ${preview.submittedBy.name} · ${shortDate(preview.date)} · Kanal ${CHANNEL_SHORT[preview.paymentMethod]}`,
                preview.status === "APPROVED" && preview.reviewedBy
                  ? verificationLine({ name: preview.reviewedBy.name, role: preview.reviewedBy.role, at: preview.reviewedAt, channel: preview.paymentMethod, direct: preview.directVerified })
                  : preview.status === "REJECTED"
                    ? `Ditolak${preview.reviewedBy ? ` oleh ${preview.reviewedBy.name}` : ""}${preview.reviewNote ? ` · ${preview.reviewNote}` : ""}`
                    : "Menunggu verifikasi",
              ]
            : []
        }
        review={
          preview && preview.status === "PENDING"
            ? {
                busy: busyId === preview.id,
                disabledReason: blockedOwn(preview) ? "Pengajuan Anda sendiri perlu diverifikasi CEO/CFO lain." : null,
                onApprove: () => review(preview, { action: "APPROVE" }),
                onReject: (reviewNote) => review(preview, { action: "REJECT", reviewNote }),
              }
            : null
        }
      />

      {mobile ? (
        <MobileSheet
          open={!!rejectTarget}
          onOpenChange={(o) => !o && setRejectTarget(null)}
          title="Tolak Pengajuan"
          description="Alasan wajib diisi dan akan tampil di akun pengaju"
          dataSheet="reject"
          footer={
            <MobilePrimaryButton type="submit" form="reject-form" disabled={!!busyId} className="min-h-[48px] bg-[#B91C1C] active:bg-[#991B1B] disabled:bg-[#B91C1C]/40" data-reject-submit="">
              {busyId && <Loader2 className="h-4 w-4 animate-spin" />} Tolak Pengajuan
            </MobilePrimaryButton>
          }
        >
          {rejectFields}
        </MobileSheet>
      ) : (
        <Dialog open={!!rejectTarget} onOpenChange={(o) => !o && setRejectTarget(null)}>
          <DialogContent className="sm:max-w-[480px]" data-reject-dialog="">
            <DialogHeader>
              <DialogTitle>Tolak Pengajuan</DialogTitle>
              <DialogDescription>Alasan wajib diisi (minimal {NOTE_MIN} karakter) dan akan tampil di akun pengaju.</DialogDescription>
            </DialogHeader>
            {rejectFields}
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
