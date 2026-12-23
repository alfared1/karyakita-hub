"use client";

import React from "react";
import { cn } from "@/lib/utils";
import {
  FOUNDER_ASSET_VALUATION_IDR,
  INITIAL_CASH_CAPITAL_IDR,
  compareProjection,
  pct,
  rp,
  summarize,
  type SyirkahMode,
  type SyirkahResult,
} from "@/lib/finance-ledger";
import {
  CARD,
  CategoryTable,
  FounderTable,
  KpiGrid,
  MonthlyTable,
  PhaseBadge,
  ProjectionTable,
  ReserveProgress,
  SectionTitle,
  SyirkahFlow,
} from "@/components/finance-report/report-ui";
import type { TxnItem } from "@/components/spreadsheets/types";

/** Sheet 2 — Arus_Kas_&_Laba_Rugi (rumus hidup, baca saja). */
export function SheetCashflow({ rows }: { rows: TxnItem[] }) {
  const s = summarize(rows);
  const p = compareProjection(rows);
  return (
    <div className="space-y-4" data-sheet-cashflow="">
      <KpiGrid kpi={s.kpi} bep={s.bep} />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <div className={cn(CARD, "p-5 print:break-inside-avoid")}>
          <SectionTitle title="Rekap Bulanan 2026" desc="2026-01 s.d. 2026-12 · tanpa transaksi Dibatalkan" />
          <div className="mt-3"><MonthlyTable monthly={s.monthly} total={s.monthlyTotal} /></div>
        </div>
        <div className={cn(CARD, "p-5 print:break-inside-avoid")}>
          <SectionTitle title="Rekap 6 Kategori Layanan" desc="Pemasukan, pengeluaran, neto, dan kontribusi" />
          <div className="mt-3"><CategoryTable categories={s.categories} /></div>
        </div>
      </div>
      <div className={cn(CARD, "p-5 print:break-inside-avoid")}>
        <SectionTitle title="Pembanding Target Proyeksi 3 Bulan Pertama (BAB 9)" desc="Bulan 1 dihitung dari bulan pertama yang memiliki transaksi · 100% Zero-Debt" />
        <div className="mt-3"><ProjectionTable p={p} /></div>
      </div>
    </div>
  );
}

const MODES: { id: SyirkahMode; label: string }[] = [
  { id: "auto", label: "Otomatis Sesuai Kas" },
  { id: 1, label: "Simulasi Fase 1 (70/30)" },
  { id: 2, label: "Simulasi Fase 2 (30/70)" },
];
export const modeLabel = (m: SyirkahMode) => MODES.find((x) => x.id === m)?.label ?? "";

/** Sheet 3 — Bagi_Hasil_Syirkah (100% Zero-Cash Bootstrapping, BAB 1 & BAB 7). */
export function SheetSyirkah({
  result,
  mode,
  onMode,
  onWeight,
  onResetWeights,
  weightTotal,
}: {
  result: SyirkahResult;
  mode: SyirkahMode;
  onMode: (m: SyirkahMode) => void;
  onWeight: (i: number, bp: number) => void;
  onResetWeights: () => void;
  weightTotal: number;
}) {
  const valid = weightTotal === 10_000;
  return (
    <div className="space-y-4" data-sheet-syirkah="">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className={cn(CARD, "p-4 sm:p-5")}>
          <p className="text-[12.5px] font-medium text-[#5F6B66]">Modal Tunai Awal</p>
          <p className="mt-1.5 font-heading text-[24px] font-bold tabular-nums text-[#0F4C3A]">{rp(INITIAL_CASH_CAPITAL_IDR)}</p>
          <p className="mt-1 text-[12px] text-[#5F6B66]">100% Pure Zero-Cash Bootstrapping · tanpa pinjaman (qardh)</p>
        </div>
        <div className={cn(CARD, "p-4 sm:p-5")}>
          <p className="text-[12.5px] font-medium text-[#5F6B66]">Valuasi Aset Produktif Perangkat 7 Pendiri</p>
          <p className="mt-1.5 font-heading text-[24px] font-bold tabular-nums text-[#18221F]">{rp(FOUNDER_ASSET_VALUATION_IDR)}</p>
          <p className="mt-1 text-[12px] text-[#5F6B66]">Referensi neraca, bukan utang</p>
        </div>
      </div>

      <div className={cn(CARD, "p-5")}>
        <SectionTitle title="Aturan 2 Fase (Graduation Rule)" desc="Ambang kas cadangan Rp3.500.000" right={<PhaseBadge phase={result.phase} />} />
        <div className="mt-4 space-y-4">
          <ReserveProgress r={result} />
          <div role="radiogroup" aria-label="Mode alokasi laba" className="flex flex-wrap gap-2 print:hidden" data-syirkah-mode="">
            {MODES.map((m) => (
              <button
                key={String(m.id)}
                type="button"
                role="radio"
                aria-checked={mode === m.id}
                data-mode={String(m.id)}
                onClick={() => onMode(m.id)}
                className={cn(
                  "h-9 rounded-[10px] border px-3 text-[13px] font-semibold transition-colors",
                  mode === m.id ? "border-[#0F4C3A] bg-[#EEF5F2] text-[#0F4C3A]" : "border-[rgba(15,76,58,0.14)] bg-white text-[#5F6B66] hover:bg-[#F8FAF9]"
                )}
              >
                {m.label}
              </button>
            ))}
          </div>
          {mode !== "auto" && mode !== result.autoPhase && (
            <p className="rounded-[12px] bg-[#FEF6E7] px-3 py-2 text-[12.5px] font-medium text-[#92400E]">
              Mode simulasi: kas saat ini menunjukkan Fase {result.autoPhase}. Angka di bawah hanya simulasi.
            </p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 2xl:grid-cols-2">
        <div className={cn(CARD, "p-5")}>
          <SectionTitle title="Urutan Formula Otomatis" desc="Laba Operasional → Zakat 2,5% → Laba Bersih → Ditahan vs Pool" />
          <div className="mt-2"><SyirkahFlow r={result} /></div>
        </div>
        <div className={cn(CARD, "p-5")}>
          <SectionTitle
            title="Pool B · Mitra Pendiri (60%)"
            desc="Bobot dasar 1/7 (14,29%) per pendiri · dapat diubah, total wajib 100%"
            right={
              <button type="button" onClick={onResetWeights} className="h-8 rounded-[9px] px-2.5 text-[12.5px] font-semibold text-[#0F4C3A] hover:bg-[#EEF5F2] print:hidden">
                Kembalikan 1/7
              </button>
            }
          />
          <div className="mt-2"><FounderTable r={result} onWeight={onWeight} /></div>
          <p
            data-weight-total={weightTotal}
            role={valid ? "status" : "alert"}
            className={cn("mt-3 rounded-[12px] px-3 py-2 text-[12.5px] font-semibold tabular-nums", valid ? "bg-[#EEF5F2] text-[#0F4C3A]" : "bg-[#FEF6E7] text-[#B45309]")}
          >
            Total bobot {pct(weightTotal / 10_000, 2)} {valid ? "· valid" : "· harus tepat 100,00% sebelum dipakai"}
          </p>
        </div>
      </div>
    </div>
  );
}
