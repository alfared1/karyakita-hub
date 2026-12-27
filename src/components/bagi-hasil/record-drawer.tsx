"use client";

import React, { useMemo, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { CheckCircle2, FileCheck2, Lock, Pencil, RotateCcw, Send, Trash2, Undo2, Unlock, Upload, Wallet, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { PAYMENT_STAGE_LABEL, PROJECT_TYPE_LABEL, type RoleCategory } from "@/lib/syirkahCalculator";
import { useConfirm } from "@/components/shared/confirm-dialog";
import { BTN_AMBER, BTN_DANGER, BTN_PRIMARY, BTN_SECONDARY, Field, fmtDate, fmtDateTime, idr, INPUT, Notice, pctText, ProportionBar, RoleBadge, StatusBadge, type ProfitShareDTO } from "./bh-ui";

type Alloc = ProfitShareDTO["allocations"][number];
const ROLE_ORDER: RoleCategory[] = ["EXECUTOR", "CLOSER", "COFOUNDER_POOL", "ZAKAT", "STUDIO_KAS"];

function payState(a: Alloc): { label: string; cls: string } {
  if (a.recipientType === "STUDIO_KAS") return { label: "Tetap di Kas", cls: "text-[#475569]" };
  if (a.amountIdr === 0) return { label: a.isActiveSyirkah ? "–" : "Dialihkan", cls: "text-[#B45309]" };
  if (a.paidAt) return { label: `Cair ${fmtDate(a.paidAt)}`, cls: "text-[#14532D]" };
  if (a.held) return { label: "Menunggu Pelunasan & BAST", cls: "text-[#92400E]" };
  return { label: "Belum cair", cls: "text-[#475569]" };
}

export function RecordDrawer({
  record,
  open,
  onOpenChange,
  viewerId,
  canMake,
  canApprove,
  onChanged,
  onEdit,
}: {
  record: ProfitShareDTO | null;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  viewerId: string;
  canMake: boolean;
  canApprove: boolean;
  onChanged: (r: ProfitShareDTO, message: string) => void;
  onEdit: (r: ProfitShareDTO) => void;
}) {
  const [confirm, confirmDialog] = useConfirm();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [noteFor, setNoteFor] = useState<null | "return" | "reopen" | "release">(null);
  const [note, setNote] = useState("");
  const [payOpen, setPayOpen] = useState(false);

  const r = record;
  const groups = useMemo(() => {
    if (!r) return [];
    return ROLE_ORDER.map((role) => ({ role, rows: r.allocations.filter((a) => a.roleCategory === role) })).filter((g) => g.rows.length);
  }, [r]);
  if (!r) return null;

  const deleted = !!r.deletedAt;
  const isSubmitter = r.submittedById === viewerId;
  const paidAny = r.allocations.some((a) => a.paidAt);
  const payable = r.allocations.filter((a) => a.recipientType !== "STUDIO_KAS" && a.amountIdr > 0 && !a.paidAt && !a.held);
  const sumRole = (role: RoleCategory) => r.allocations.filter((a) => a.roleCategory === role).reduce((s, a) => s + a.amountIdr, 0);
  const total = r.allocations.reduce((s, a) => s + a.amountIdr, 0);

  async function act(action: string, extra: Record<string, unknown> = {}, done = "Tersimpan.") {
    setBusy(action);
    setError(null);
    try {
      const res = await fetch(`/api/bagi-hasil/${r!.id}/action`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, ...extra }) });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) return setError(body.error ?? "Aksi gagal.");
      setNoteFor(null);
      setNote("");
      onChanged(body.record, done);
    } catch {
      setError("Koneksi bermasalah. Coba lagi.");
    } finally {
      setBusy(null);
    }
  }

  const noteMeta = {
    return: { title: "Kembalikan ke Draf", placeholder: "Catatan revisi untuk CFO…", action: "return", done: "Dikembalikan ke draf dengan catatan revisi." },
    reopen: { title: "Buka kembali perhitungan terkunci", placeholder: "Alasan membuka kembali…", action: "reopen", done: "Perhitungan dibuka kembali ke draf." },
    release: { title: "Konfirmasi Pelunasan & BAST", placeholder: "mis. Pelunasan KK-2026-014 masuk 3 Jan, BAST ditandatangani klien.", action: "release", done: "Porsi tim dilepas — siap dicairkan." },
  } as const;

  const actions: React.ReactNode[] = [];
  if (deleted && canMake) actions.push(<button key="restore" type="button" className={BTN_PRIMARY} disabled={!!busy} onClick={() => void act("restore", {}, "Draf dipulihkan dari Sampah.")} data-bh-act="restore"><RotateCcw className="h-4 w-4" aria-hidden /> Pulihkan</button>);
  if (!deleted && r.status === "DRAFT" && canMake) {
    actions.push(<button key="edit" type="button" className={BTN_SECONDARY} onClick={() => onEdit(r)} data-bh-act="edit"><Pencil className="h-4 w-4" aria-hidden /> Ubah Draf</button>);
    actions.push(<button key="submit" type="button" className={BTN_PRIMARY} disabled={!!busy} onClick={() => void act("submit", {}, "Diajukan ke CEO untuk persetujuan.")} data-bh-act="submit"><Send className="h-4 w-4" aria-hidden /> Ajukan Persetujuan</button>);
    actions.push(
      <button key="delete" type="button" className={cn(BTN_DANGER, "col-span-2")} disabled={!!busy} data-bh-act="delete" onClick={async () => {
        if (await confirm({ title: "Pindahkan draf ke Sampah?", description: "Draf bisa dipulihkan dalam 30 hari sebelum terhapus otomatis.", confirmLabel: "Pindahkan", tone: "danger" })) void act("delete", {}, "Draf dipindahkan ke Sampah.");
      }}><Trash2 className="h-4 w-4" aria-hidden /> Hapus Draf</button>
    );
  }
  if (!deleted && r.status === "PENDING_APPROVAL" && canApprove) {
    actions.push(<button key="return" type="button" className={BTN_SECONDARY} disabled={!!busy} onClick={() => setNoteFor("return")} data-bh-act="return"><Undo2 className="h-4 w-4" aria-hidden /> Kembalikan ke Draf</button>);
    actions.push(
      <button key="approve" type="button" className={BTN_PRIMARY} disabled={!!busy || isSubmitter} title={isSubmitter ? "Pengaju tidak boleh menyetujui pengajuannya sendiri" : undefined} data-bh-act="approve" onClick={async () => {
        if (await confirm({ title: "Setujui & kunci perhitungan?", description: `Laba bersih ${idr(r.netProfit)} akan dikunci beserta rincian ${r.allocations.length} pos. Setelah terkunci, angka tidak dapat diubah kecuali dibuka kembali.`, confirmLabel: "Setujui & Kunci" })) void act("approve", {}, "Disetujui & dikunci.");
      }}><Lock className="h-4 w-4" aria-hidden /> Setujui & Kunci</button>
    );
  }
  if (!deleted && r.status === "APPROVED_LOCKED") {
    if (canMake && payable.length) actions.push(<button key="pay" type="button" className={cn(BTN_PRIMARY, "col-span-2")} onClick={() => setPayOpen(true)} data-bh-act="pay"><Wallet className="h-4 w-4" aria-hidden /> Catat Pencairan</button>);
    if (canApprove && r.paymentStage === "DP_50" && !r.payoutReleased) actions.push(<button key="release" type="button" className={BTN_AMBER} disabled={!!busy} onClick={() => setNoteFor("release")} data-bh-act="release"><FileCheck2 className="h-4 w-4" aria-hidden /> Pelunasan & BAST</button>);
    if (canApprove && !paidAny) actions.push(<button key="reopen" type="button" className={BTN_SECONDARY} disabled={!!busy} onClick={() => setNoteFor("reopen")} data-bh-act="reopen"><Unlock className="h-4 w-4" aria-hidden /> Buka Kembali</button>);
  }

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-[#0F172A]/30 backdrop-blur-[2px]" />
        <DialogPrimitive.Content
          className="fixed inset-x-0 bottom-0 z-50 flex max-h-[94dvh] flex-col rounded-t-3xl bg-[#F8FAF9] shadow-2xl outline-none md:inset-y-0 md:left-auto md:right-0 md:max-h-none md:w-[640px] md:rounded-none md:rounded-l-3xl"
          data-bh-drawer={r.id}
          aria-describedby={undefined}
        >
          <div className="flex items-start gap-3 border-b border-[#E2EAE6] bg-white px-4 py-3 md:rounded-tl-3xl md:px-5">
            <div className="min-w-0 flex-1">
              <DialogPrimitive.Title className="font-heading text-[17px] font-bold leading-snug text-[#111C18]">{r.title}</DialogPrimitive.Title>
              <p className="mt-0.5 truncate text-[12.5px] text-[#64748B]">{r.clientName} · {PROJECT_TYPE_LABEL[r.projectType]}{r.recurringMonthNumber ? ` · bulan ${r.recurringMonthNumber}` : ""} · {PAYMENT_STAGE_LABEL[r.paymentStage]}</p>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                <StatusBadge status={r.status} deleted={deleted} />
                {r.isOrganicClient && <span className="rounded-full bg-[#EEF5F2] px-2.5 py-0.5 text-[12px] font-semibold text-[#0F4C3A]">Klien Organik</span>}
              </div>
            </div>
            <DialogPrimitive.Close className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-[#334155] hover:bg-black/[0.05]" aria-label="Tutup rincian" data-bh-drawer-close="">
              <X className="h-5 w-5" aria-hidden />
            </DialogPrimitive.Close>
          </div>

          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 md:px-5">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {[
                ["Omzet", r.grossRevenue],
                ["At-cost", r.atCostExpense],
                ["Laba bersih", r.netProfit],
              ].map(([l, v], i) => (
                <div key={l as string} className={cn("min-w-0 rounded-2xl border border-[#E2EAE6] bg-white px-3 py-2", i === 2 && "col-span-2 sm:col-span-1")}>
                  <p className="text-[11.5px] font-medium text-[#64748B]">{l}</p>
                  <p className="truncate text-[14px] font-bold tabular-nums text-[#111C18] sm:text-[15px]">{idr(v as number)}</p>
                </div>
              ))}
            </div>
            <ProportionBar parts={ROLE_ORDER.map((role) => ({ role, amount: sumRole(role) }))} />
            <p className="text-[12px] text-[#64748B]">
              Rasio beku: Eksekutor {pctText(r.config.executorPct)} · Closer {pctText(r.config.closerPct)} · Pool {pctText(r.config.cofounderPoolPct)} · Zakat {pctText(r.config.zakatPct)} · Kas {pctText(r.config.studioReservePct)}
            </p>

            {r.revisionNote && r.status === "DRAFT" && <Notice tone="amber"><b>Catatan revisi CEO:</b> {r.revisionNote}</Notice>}
            {r.handoverNotes && <Notice tone="slate"><b>Catatan serah terima:</b> {r.handoverNotes}</Notice>}
            {r.paymentStage === "DP_50" && !r.payoutReleased && <Notice tone="amber">Tahap DP 50% — porsi tim menunggu pelunasan & BAST. Zakat dan Kas Studio diprioritaskan.</Notice>}

            {r.lineItems.length > 0 && (
              <section className="rounded-2xl border border-[#E2EAE6] bg-white p-3">
                <h4 className="mb-2 text-[13px] font-bold text-[#111C18]">Rincian layanan bundling</h4>
                <ul className="space-y-1 text-[13px]">
                  {r.lineItems.map((l) => (
                    <li key={l.serviceUnit} className="flex items-center gap-2">
                      <span className="min-w-0 flex-1 truncate font-medium">{l.serviceUnit}</span>
                      <span className="shrink-0 tabular-nums text-[#64748B]">{idr(l.grossAfterDiscount)} − {idr(l.atCostAmount)}</span>
                      <span className="shrink-0 font-semibold tabular-nums">{idr(l.netAmount)}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* Rincian 100% per pos: tabel (desktop) / kartu (ponsel) */}
            <section className="space-y-3" data-bh-allocations="">
              {groups.map((g) => (
                <div key={g.role} className="rounded-2xl border border-[#E2EAE6] bg-white">
                  <div className="flex items-center gap-2 border-b border-[#EDF2EF] px-3 py-2">
                    <RoleBadge role={g.role} />
                    <span className="ml-auto text-[13px] font-bold tabular-nums">{idr(g.rows.reduce((s, a) => s + a.amountIdr, 0))}</span>
                  </div>
                  <table className="hidden w-full text-[13px] md:table">
                    <thead className="text-left text-[11.5px] font-semibold uppercase tracking-[0.03em] text-[#64748B]">
                      <tr>
                        <th className="px-3 py-1.5">Penerima</th>
                        <th className="px-3 py-1.5 text-right">Bobot</th>
                        <th className="px-3 py-1.5 text-right">Efektif</th>
                        <th className="px-3 py-1.5 text-right">Nominal</th>
                        <th className="px-3 py-1.5">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {g.rows.map((a) => {
                        const st = payState(a);
                        return (
                          <tr key={a.id} className={cn("border-t border-[#F1F5F3] align-top", a.userId === viewerId && "bg-[#F4FAF7]")} data-bh-alloc={a.name}>
                            <td className="px-3 py-2">
                              <span className="font-semibold text-[#111C18]">{a.name}</span>
                              {a.serviceUnit && <span className="text-[#64748B]"> · {a.serviceUnit}</span>}
                              {!a.isActiveSyirkah && <span className="block text-[12px] text-[#B45309]">Non-Aktif: {a.inactiveReason}</span>}
                              {a.note && a.isActiveSyirkah && <span className="block text-[12px] text-[#64748B]">{a.note}</span>}
                            </td>
                            <td className="px-3 py-2 text-right tabular-nums">{pctText(a.weightPct)}</td>
                            <td className="px-3 py-2 text-right tabular-nums">{pctText(a.effectivePct)}</td>
                            <td className="px-3 py-2 text-right font-semibold tabular-nums">{idr(a.amountIdr)}</td>
                            <td className={cn("px-3 py-2 text-[12px] font-semibold", st.cls)}>
                              {st.label}
                              {a.transferProofUrl && <a href={a.transferProofUrl} target="_blank" rel="noopener noreferrer" className="block font-semibold text-[#0F4C3A] underline">Bukti</a>}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  <ul className="divide-y divide-[#F1F5F3] md:hidden">
                    {g.rows.map((a) => {
                      const st = payState(a);
                      return (
                        <li key={a.id} className={cn("space-y-0.5 px-3 py-2.5", a.userId === viewerId && "bg-[#F4FAF7]")} data-bh-alloc-card={a.name}>
                          <div className="flex items-start gap-2">
                            <span className="min-w-0 flex-1 text-[14px] font-semibold text-[#111C18]">{a.name}{a.serviceUnit ? <span className="font-normal text-[#64748B]"> · {a.serviceUnit}</span> : null}</span>
                            <span className="shrink-0 text-[14px] font-bold tabular-nums">{idr(a.amountIdr)}</span>
                          </div>
                          <p className="text-[12px] tabular-nums text-[#64748B]">Bobot {pctText(a.weightPct)} · efektif {pctText(a.effectivePct)}</p>
                          {!a.isActiveSyirkah && <p className="text-[12px] text-[#B45309]">Non-Aktif: {a.inactiveReason}</p>}
                          {a.note && a.isActiveSyirkah && <p className="text-[12px] text-[#64748B]">{a.note}</p>}
                          <p className={cn("text-[12px] font-semibold", st.cls)}>
                            {st.label}
                            {a.transferProofUrl && <> · <a href={a.transferProofUrl} target="_blank" rel="noopener noreferrer" className="text-[#0F4C3A] underline">Bukti</a></>}
                          </p>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
              <div className="flex items-center gap-2 rounded-2xl bg-[#0F4C3A] px-3 py-2.5 text-[14px] font-bold text-white" data-bh-drawer-total={total}>
                <CheckCircle2 className="h-4 w-4" aria-hidden />
                <span className="flex-1">Total 100% = laba bersih</span>
                <span className="tabular-nums">{idr(total)}</span>
              </div>
            </section>

            <section className="rounded-2xl border border-[#E2EAE6] bg-white p-3">
              <h4 className="mb-2 text-[13px] font-bold text-[#111C18]">Jejak verifikasi</h4>
              <ol className="space-y-1.5 text-[12.5px] text-[#334155]" data-bh-history="">
                {r.history.map((h, i) => (
                  <li key={i} className="flex gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#15634D]" aria-hidden />
                    <span className="min-w-0">
                      <b>{h.action}</b> · {h.byName} · <span className="tabular-nums">{fmtDateTime(h.at)}</span>
                      {h.note && <span className="block text-[#64748B]">“{h.note}”</span>}
                    </span>
                  </li>
                ))}
              </ol>
            </section>
          </div>

          {(actions.length > 0 || error || noteFor) && (
            <div className="space-y-2 border-t border-[#E2EAE6] bg-white px-4 py-3 pb-[calc(env(safe-area-inset-bottom)+12px)] md:px-5">
              {error && <Notice tone="rose">{error}</Notice>}
              {noteFor ? (
                <div className="space-y-2" data-bh-note-form={noteFor}>
                  <Field label={noteMeta[noteFor].title}>
                    <textarea className={cn(INPUT, "h-auto min-h-[80px] py-2")} value={note} maxLength={1000} placeholder={noteMeta[noteFor].placeholder} onChange={(e) => setNote(e.target.value)} data-bh-note-input="" />
                  </Field>
                  <div className="grid grid-cols-2 gap-2">
                    <button type="button" className={BTN_SECONDARY} onClick={() => setNoteFor(null)}>Batal</button>
                    <button type="button" className={BTN_PRIMARY} disabled={!!busy || note.trim().length < 5} onClick={() => void act(noteMeta[noteFor].action, { note: note.trim() }, noteMeta[noteFor].done)} data-bh-note-send="">Kirim</button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2" data-bh-drawer-actions="">
                  {actions.length === 1 ? <div className="col-span-2 grid">{actions}</div> : actions}
                </div>
              )}
              {!deleted && r.status === "PENDING_APPROVAL" && canApprove && isSubmitter && <p className="text-[12px] text-[#B45309]">Maker-Checker: Anda yang mengajukan, jadi persetujuan perlu dilakukan setelah CFO mengajukan ulang.</p>}
            </div>
          )}
          {payOpen && <PayoutForm record={r} payable={payable} onClose={() => setPayOpen(false)} onDone={(rec, msg) => { setPayOpen(false); onChanged(rec, msg); }} />}
          {confirmDialog}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

function PayoutForm({ record, payable, onClose, onDone }: { record: ProfitShareDTO; payable: Alloc[]; onClose: () => void; onDone: (r: ProfitShareDTO, msg: string) => void }) {
  const [picked, setPicked] = useState<Set<string>>(() => new Set(payable.map((a) => a.id)));
  const [proofUrl, setProofUrl] = useState<string | null>(null);
  const [proofName, setProofName] = useState("");
  const [date, setDate] = useState(() => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10));
  const [method, setMethod] = useState<"BSI_7350300672" | "QRIS">("BSI_7350300672");
  const [post, setPost] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sum = payable.filter((a) => picked.has(a.id)).reduce((s, a) => s + a.amountIdr, 0);

  async function upload(file: File | undefined) {
    if (!file) return;
    setError(null);
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/finance/proofs", { method: "POST", body: fd });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) return setError(body.error ?? "Unggah bukti gagal.");
      setProofUrl(body.proof.url);
      setProofName(file.name);
    } catch {
      setError("Unggah bukti gagal. Coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    if (!proofUrl) return setError("Unggah bukti transfer terlebih dulu.");
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/bagi-hasil/${record.id}/payout`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ allocationIds: [...picked], proofUrl, paidDate: date, paymentMethod: method, postToLedger: post }) });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) return setError(body.error ?? "Pencairan gagal dicatat.");
      onDone(body.record, `${picked.size} porsi tercatat dicairkan${post ? " & dicatat ke Pembukuan" : ""}.`);
    } catch {
      setError("Koneksi bermasalah. Coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="absolute inset-0 z-10 flex flex-col bg-white md:rounded-l-3xl" data-bh-payout="">
      <div className="flex items-center gap-2 border-b border-[#E2EAE6] px-4 py-3">
        <p className="min-w-0 flex-1 font-heading text-[16px] font-bold text-[#111C18]">Catat Pencairan</p>
        <button type="button" className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full hover:bg-black/[0.05]" onClick={onClose} aria-label="Tutup pencairan">
          <X className="h-5 w-5" aria-hidden />
        </button>
      </div>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
        <ul className="space-y-1.5">
          {payable.map((a) => (
            <li key={a.id}>
              <label className="flex min-h-[48px] cursor-pointer items-center gap-3 rounded-2xl border border-[#E2EAE6] px-3" data-bh-pay-item={a.name}>
                <input type="checkbox" className="h-5 w-5 accent-[#0F4C3A]" checked={picked.has(a.id)} onChange={(e) => setPicked((s) => { const n = new Set(s); if (e.target.checked) n.add(a.id); else n.delete(a.id); return n; })} />
                <span className="min-w-0 flex-1 truncate text-[14px] font-medium">{a.name} <span className="text-[#64748B]">· {a.roleCategory === "ZAKAT" ? "Zakat" : a.serviceUnit ?? ""}</span></span>
                <span className="shrink-0 font-semibold tabular-nums">{idr(a.amountIdr)}</span>
              </label>
            </li>
          ))}
        </ul>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Tanggal transfer">
            <input type="date" className={INPUT} value={date} onChange={(e) => setDate(e.target.value)} data-bh-pay-date="" />
          </Field>
          <Field label="Kanal resmi">
            <select className={INPUT} value={method} onChange={(e) => setMethod(e.target.value as "BSI_7350300672" | "QRIS")}>
              <option value="BSI_7350300672">BSI 7350300672</option>
              <option value="QRIS">QRIS Resmi KaryaKita</option>
            </select>
          </Field>
        </div>
        <label className={cn(BTN_SECONDARY, "w-full cursor-pointer")}>
          <Upload className="h-4 w-4" aria-hidden /> {proofUrl ? `Bukti: ${proofName}` : "Unggah bukti transfer (JPG/PNG/PDF)"}
          <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="sr-only" onChange={(e) => void upload(e.target.files?.[0])} data-bh-pay-proof="" />
        </label>
        <label className="flex min-h-[44px] cursor-pointer items-start gap-2.5 rounded-2xl bg-[#F8FAF9] px-3 py-2.5 text-[13.5px] text-[#334155]">
          <input type="checkbox" className="mt-0.5 h-5 w-5 accent-[#0F4C3A]" checked={post} onChange={(e) => setPost(e.target.checked)} data-bh-pay-ledger="" />
          <span>Catat otomatis pengeluaran Zakat & Bagi Hasil ke Pembukuan <span className="block text-[12px] text-[#64748B]">Satu transaksi per jenis; porsi yang sudah tercatat tidak akan dicatat dua kali.</span></span>
        </label>
        {error && <Notice tone="rose">{error}</Notice>}
      </div>
      <div className="border-t border-[#E2EAE6] p-4 pb-[calc(env(safe-area-inset-bottom)+16px)]">
        <button type="button" className={cn(BTN_PRIMARY, "w-full")} disabled={busy || !picked.size || !proofUrl} onClick={() => void submit()} data-bh-pay-submit="">
          Tandai Sudah Dicairkan · <span className="tabular-nums">{idr(sum)}</span>
        </button>
      </div>
    </div>
  );
}
