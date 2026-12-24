"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Loader2, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import { CATEGORY_LABEL, rp } from "@/lib/finance-ledger";
import { CHANNEL_FILTERS, CHANNEL_SHORT, verificationLine, type ChannelFilter } from "@/lib/finance-proof-shared";
import { ChannelBadge, ProofButton, ProofLightbox } from "@/components/finance-proof/proof-ui";
import type { TxnItem } from "@/components/spreadsheets/types";

export const txnVerification = (t: TxnItem) =>
  verificationLine({
    name: t.verifiedByName ?? t.recordedByName,
    role: t.verifiedByRole ?? null,
    at: t.verifiedAt ?? t.createdAt,
    channel: t.paymentMethod,
    direct: !!t.verificationNote?.startsWith("Dicatat & langsung"),
  });

const shortYmd = (iso: string) =>
  new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(iso));

/**
 * Rincian transaksi terverifikasi (khusus CEO & CFO) di Laporan Keuangan: kanal, ikon Lihat Bukti,
 * dan jejak verifikator. Anggota lain tetap hanya melihat agregat (tanpa baris & bukti).
 */
export function VerifiedLedgerList() {
  const [rows, setRows] = useState<TxnItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [channel, setChannel] = useState<ChannelFilter>("ALL");
  const [preview, setPreview] = useState<TxnItem | null>(null);

  useEffect(() => {
    let alive = true;
    fetch("/api/finance/transactions", { cache: "no-store" })
      .then(async (r) => {
        const d = await r.json().catch(() => null);
        if (!alive) return;
        if (!r.ok) setError(d?.error ?? "Rincian transaksi belum bisa dimuat.");
        else setRows((d.transactions as TxnItem[]).filter((t) => t.status !== "DIBATALKAN").reverse());
      })
      .catch(() => alive && setError("Koneksi terputus saat memuat rincian."));
    return () => {
      alive = false;
    };
  }, []);

  const counts = useMemo(() => {
    const c: Record<ChannelFilter, number> = { ALL: 0, BSI_7350300672: 0, QRIS: 0, KAS_TUNAI: 0 };
    for (const t of rows ?? []) {
      c.ALL += 1;
      c[t.paymentMethod as ChannelFilter] = (c[t.paymentMethod as ChannelFilter] ?? 0) + 1;
    }
    return c;
  }, [rows]);
  const visible = (rows ?? []).filter((t) => channel === "ALL" || t.paymentMethod === channel);

  if (error) return <p role="alert" className="rounded-[12px] bg-[#FEF6E7] px-3 py-2 text-[13px] font-medium text-[#92400E]">{error}</p>;
  if (!rows)
    return (
      <p role="status" className="flex items-center gap-2 rounded-[12px] bg-[#EEF5F2] px-3 py-2 text-[13px] font-medium text-[#0F4C3A]">
        <Loader2 className="h-4 w-4 animate-spin" /> Memuat rincian transaksi…
      </p>
    );

  return (
    <div className="space-y-3" data-verified-ledger="">
      <div role="group" aria-label="Filter kanal pembayaran" className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto whitespace-nowrap px-4 pb-1 [scrollbar-width:none] md:mx-0 md:px-0 [&::-webkit-scrollbar]:hidden">
        {CHANNEL_FILTERS.map((x) => (
          <button
            key={x.id}
            type="button"
            aria-pressed={channel === x.id}
            data-ledger-channel={x.id}
            onClick={() => setChannel(x.id)}
            className={cn(
              "inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-semibold transition-colors",
              channel === x.id ? "border-[#0F4C3A] bg-[#0F4C3A] text-white" : "border-[#0F4C3A]/15 bg-white text-[#475569] hover:bg-[#F8FAF9]",
            )}
          >
            {x.label}
            <span className={cn("rounded-full px-1.5 text-[11px] tabular-nums", channel === x.id ? "bg-white/20" : "bg-[#F1F5F9]")}>{counts[x.id]}</span>
          </button>
        ))}
      </div>
      {visible.length === 0 ? (
        <p className="rounded-[18px] border border-dashed border-[#0F4C3A]/20 bg-white px-6 py-10 text-center text-[13px] text-[#64748B]">Belum ada transaksi untuk kanal ini.</p>
      ) : (
        <ul className="divide-y divide-[#0F4C3A]/[0.06] overflow-hidden rounded-[18px] border border-[rgba(15,76,58,0.08)] bg-white">
          {visible.map((t) => (
            <li key={t.id} data-verified-row={t.transactionCode} className="flex flex-col gap-2 p-4 md:flex-row md:items-center md:gap-4">
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <p className="min-w-0 break-words text-[14px] font-semibold leading-snug text-[#0F172A]">{t.description}</p>
                  <span className={cn("shrink-0 font-heading text-[15px] font-bold tabular-nums", t.type === "PEMASUKAN" ? "text-[#0F4C3A]" : "text-[#B45309]")}>
                    {t.type === "PEMASUKAN" ? "+" : "−"} {rp(t.amountIdr)}
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[12.5px] text-[#64748B]">
                  <ChannelBadge method={t.paymentMethod} />
                  <span className="tabular-nums">{t.transactionCode} · {shortYmd(t.date)} · {CATEGORY_LABEL[t.category]}</span>
                </div>
                <p className="mt-1 flex items-start gap-1.5 text-[12px] leading-snug text-[#64748B]" data-verified-meta="">
                  <ShieldCheck className="mt-px h-3.5 w-3.5 shrink-0 text-[#0F4C3A]" /> {txnVerification(t)}
                </p>
              </div>
              <ProofButton url={t.proofUrl} onOpen={() => setPreview(t)} size="lg" className="self-start md:self-center" />
            </li>
          ))}
        </ul>
      )}
      <ProofLightbox
        url={preview?.proofUrl ?? null}
        open={!!preview}
        onOpenChange={(o) => !o && setPreview(null)}
        title={preview ? `${preview.transactionCode} · ${preview.description}` : ""}
        meta={preview ? [`${preview.type === "PEMASUKAN" ? "+" : "−"} ${rp(preview.amountIdr)} · Kanal ${CHANNEL_SHORT[preview.paymentMethod]}`, txnVerification(preview)] : []}
      />
    </div>
  );
}
