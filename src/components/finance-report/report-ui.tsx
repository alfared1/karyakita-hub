"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, Percent, TrendingDown, TrendingUp, Wallet } from "lucide-react";
import { useIsMobile } from "@/components/shared/mobile-sheet";
import { cn } from "@/lib/utils";
import { fadeStyle, useScrollEdges } from "@/components/shared/scroll-fade";
import {
  CASH_RESERVE_TARGET_IDR,
  CATEGORY_LABEL,
  PROJECTION_TARGETS,
  monthShort,
  pct,
  rp,
  type BepStatus,
  type CategoryRow,
  type MonthRow,
  type ProjectionComparison,
  type SyirkahResult,
  type Totals,
} from "@/lib/finance-ledger";

export const CARD = "rounded-[20px] border border-[rgba(15,76,58,0.10)] bg-white";
export const TH = "px-3 py-2.5 text-left text-[11.5px] font-semibold uppercase tracking-[0.04em] text-[#5F6B66]";
export const TD = "px-3 py-2.5 text-[13px] text-[#18221F]";
export const NUM = "text-right tabular-nums";

export function SectionTitle({ title, desc, right }: { title: string; desc?: string; right?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-2 max-md:flex-nowrap max-md:items-start">
      <div className="min-w-0 max-md:flex-1">
        <h3 className="font-heading text-[15.5px] font-bold tracking-[-0.01em] text-[#18221F]">{title}</h3>
        {desc && <p className="mt-0.5 text-[12.5px] text-[#5F6B66]">{desc}</p>}
      </div>
      {right}
    </div>
  );
}

/**
 * Kartu KPI. Di HP (< 768px) memakai anatomi ringkas: ikon bulat lembut di kiri, label kecil,
 * dan angka tebal di bawahnya; mulai `md` tampilan desktop tidak berubah.
 */
export function KpiCard({
  label,
  value,
  tone = "ink",
  hint,
  icon: Icon,
  children,
}: {
  label: string;
  value: string;
  tone?: "emerald" | "amber" | "ink";
  hint?: React.ReactNode;
  icon?: React.ElementType;
  children?: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        CARD,
        "min-w-0 rounded-2xl p-3.5 shadow-[0_2px_10px_-4px_rgba(15,76,58,0.08)] md:rounded-[20px] md:p-5 md:shadow-none"
      )}
      data-kpi={label}
    >
      <div className="flex items-center gap-2.5 md:block">
        {Icon && (
          <span
            aria-hidden
            className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-full md:hidden", tone === "amber" ? "bg-[#FEF6E7] text-[#B45309]" : "bg-[#EEF5F2] text-[#0F4C3A]")}
          >
            <Icon className="h-[18px] w-[18px]" strokeWidth={1.9} />
          </span>
        )}
        <p className="min-w-0 text-xs leading-snug text-[#64748B] md:text-[12.5px] md:font-medium md:leading-normal md:text-[#5F6B66]">{label}</p>
      </div>
      <p
        className={cn(
          "mt-2 truncate font-heading text-base font-bold leading-tight tracking-[-0.01em] tabular-nums text-[#0F172A] md:mt-1.5 md:overflow-visible md:whitespace-normal md:text-[24px] md:tracking-[-0.02em]",
          tone === "emerald" ? "md:text-[#0F4C3A]" : tone === "amber" ? "md:text-[#B45309]" : "md:text-[#18221F]"
        )}
        data-kpi-value=""
      >
        {value}
      </p>
      {hint && <div className="mt-1 text-[11.5px] leading-snug text-[#64748B] md:mt-1.5 md:text-[12px] md:text-[#5F6B66]">{hint}</div>}
      {children}
    </div>
  );
}

export function KpiGrid({ kpi, bep }: { kpi: Totals; bep: BepStatus }) {
  return (
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      <KpiCard label="Total Pemasukan" icon={TrendingUp} value={rp(kpi.income)} tone="emerald" hint={`${kpi.incomeCount} transaksi pemasukan`} />
      <KpiCard label="Total Pengeluaran" icon={TrendingDown} value={rp(kpi.expense)} tone="amber" hint="Operasional & biaya proyek" />
      <KpiCard label="Laba Operasional / Surplus Kas" icon={Wallet} value={rp(kpi.profit)} tone={kpi.profit < 0 ? "amber" : "ink"} hint="Pemasukan − Pengeluaran" />
      <KpiCard
        label="Margin Bersih (%)"
        icon={Percent}
        value={pct(kpi.margin)}
        hint={
          <span className="flex flex-col gap-1">
            <span
              data-bep={bep.reached ? "reached" : "pending"}
              className={cn(
                "inline-flex w-fit items-center rounded-full px-2 py-0.5 text-[11.5px] font-semibold",
                bep.reached ? "bg-[#EEF5F2] text-[#0F4C3A]" : "bg-[#FEF6E7] text-[#B45309]"
              )}
            >
              {bep.label}
            </span>
            <span>{bep.detail}</span>
          </span>
        }
      />
    </div>
  );
}

export function ProgressBar({ value, tone = "emerald", label }: { value: number; tone?: "emerald" | "amber"; label: string }) {
  const v = Math.max(0, Math.min(1, value));
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v * 100)} className="h-2 overflow-hidden rounded-full bg-[#EEF5F2]">
      <div className={cn("h-full rounded-full motion-safe:transition-[width] motion-safe:duration-500", tone === "emerald" ? "bg-[#0F4C3A]" : "bg-[#B45309]")} style={{ width: `${v * 100}%` }} />
    </div>
  );
}

const reducedMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Apple Underline Tabs (bukan pill toggle). Bila tab melebihi lebar layar: tepi memudar,
 * tombol ‹/› muncul di desktop, dan tab aktif selalu digeser ke tengah (termasuk di HP).
 */
export function UnderlineTabs<T extends string>({
  tabs,
  value,
  onChange,
  ariaLabel,
  className,
  tourKey,
}: {
  tabs: { id: T; label: string; badge?: number; badgeTone?: "rose" | "amber" }[];
  value: T;
  onChange: (id: T) => void;
  ariaLabel: string;
  className?: string;
  /** Sasaran Tur Singkat (atribut data-tour). */
  tourKey?: string;
}) {
  const { ref, edges } = useScrollEdges<HTMLDivElement>("x");
  const firstRun = useRef(true);

  useEffect(() => {
    const list = ref.current;
    const tab = list?.querySelector<HTMLElement>(`[data-tab="${value}"]`);
    if (!list || !tab) return;
    const left = tab.offsetLeft - (list.clientWidth - tab.offsetWidth) / 2;
    list.scrollTo({ left: Math.max(0, left), behavior: firstRun.current || reducedMotion() ? "auto" : "smooth" });
    firstRun.current = false;
  }, [value, ref]);

  const nudge = (dir: -1 | 1) => {
    const list = ref.current;
    if (list) list.scrollBy({ left: dir * Math.max(160, list.clientWidth * 0.6), behavior: reducedMotion() ? "auto" : "smooth" });
  };

  const arrow = (dir: -1 | 1) => (
    <button
      type="button"
      tabIndex={-1}
      aria-label={dir < 0 ? "Geser tab ke kiri" : "Geser tab ke kanan"}
      data-tab-arrow={dir < 0 ? "prev" : "next"}
      onClick={() => nudge(dir)}
      className={cn(
        "absolute top-1/2 z-[1] hidden h-7 w-7 -translate-y-[calc(50%+1px)] items-center justify-center rounded-full border border-[rgba(15,76,58,0.12)] bg-white text-[#0F4C3A] shadow-[0_2px_8px_-2px_rgba(15,31,26,0.18)] transition-colors hover:bg-[#EEF5F2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/30 md:flex print:hidden",
        dir < 0 ? "left-0" : "right-0"
      )}
    >
      {dir < 0 ? <ChevronLeft className="h-4 w-4" strokeWidth={2} /> : <ChevronRight className="h-4 w-4" strokeWidth={2} />}
    </button>
  );

  return (
    <div className={cn("relative border-b border-[rgba(15,76,58,0.10)]", className)} data-tour={tourKey}>
      <div
        ref={ref}
        role="tablist"
        aria-label={ariaLabel}
        style={fadeStyle(edges, 40)}
        className="kk-edge-fade-x relative flex gap-5 overflow-x-auto px-1 [scrollbar-width:none] md:px-0 [&::-webkit-scrollbar]:hidden"
      >
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={value === t.id}
            tabIndex={value === t.id ? 0 : -1}
            data-tab={t.id}
            onClick={() => onChange(t.id)}
            onKeyDown={(e) => {
              const i = tabs.findIndex((x) => x.id === value);
              const target =
                e.key === "ArrowRight" ? tabs[(i + 1) % tabs.length] : e.key === "ArrowLeft" ? tabs[(i + tabs.length - 1) % tabs.length] : e.key === "Home" ? tabs[0] : e.key === "End" ? tabs[tabs.length - 1] : null;
              if (!target) return;
              e.preventDefault();
              onChange(target.id);
              ref.current?.querySelector<HTMLElement>(`[data-tab="${target.id}"]`)?.focus({ preventScroll: true });
            }}
            className={cn(
              "relative shrink-0 whitespace-nowrap rounded-t-md pb-2.5 pt-1 font-heading text-[13.5px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0F4C3A]/30",
              value === t.id ? "text-[#0F4C3A]" : "text-[#5F6B66] hover:text-[#18221F]"
            )}
          >
            {t.label}
            {t.badge ? (
              <span data-tab-badge={t.badge} className={cn("ml-1.5 inline-flex min-w-[20px] items-center justify-center rounded-full px-1.5 py-px align-[1px] text-[11px] font-bold tabular-nums", t.badgeTone === "amber" ? "bg-[#B45309] text-white" : "bg-[#FEF2F2] text-[#B91C1C]")}>
                <span className="sr-only">, </span>
                {t.badge}
                <span className="sr-only"> item</span>
              </span>
            ) : null}
            <span aria-hidden className={cn("absolute inset-x-0 bottom-0 h-[2px] rounded-full transition-colors", value === t.id ? "bg-[#0F4C3A]" : "bg-transparent")} />
          </button>
        ))}
      </div>
      {edges.start && arrow(-1)}
      {edges.end && arrow(1)}
    </div>
  );
}

/* ── Grafik batang arus kas bulanan ── */

const axisLabel = (v: number) => (v >= 1_000_000 ? `${new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 }).format(v / 1_000_000)} jt` : v >= 1000 ? `${Math.round(v / 1000)} rb` : String(v));

function niceMax(v: number) {
  if (v <= 0) return 1_000_000;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
}

export type ChartRange = "year" | "6m" | "3m" | "month";
const RANGE_LABEL: Record<ChartRange, string> = { year: "Tahun Ini", "6m": "6 Bulan Terakhir", "3m": "3 Bulan Terakhir", month: "Bulan Ini" };

/** Potong data bulanan 2026 sampai bulan berjalan (WIB) sesuai rentang kapsul. */
export function sliceMonths(monthly: MonthRow[], range: ChartRange) {
  if (range === "year") return monthly;
  const now = new Date(Date.now() + 7 * 3_600_000);
  const end = now.getUTCFullYear() > 2026 ? monthly.length : now.getUTCFullYear() < 2026 ? 1 : now.getUTCMonth() + 1;
  const n = range === "6m" ? 6 : range === "3m" ? 3 : 1;
  return monthly.slice(Math.max(0, end - n), end);
}

/** Dropdown kapsul kecil di pojok kanan atas kartu grafik (khusus HP). */
export function ChartRangeCapsule({ value, onChange }: { value: ChartRange; onChange: (r: ChartRange) => void }) {
  return (
    <span className="relative inline-flex md:hidden print:hidden">
      <select
        aria-label="Rentang waktu grafik"
        data-chart-range=""
        value={value}
        onChange={(e) => onChange(e.target.value as ChartRange)}
        className="h-7 appearance-none rounded-full border border-[#0F4C3A]/15 bg-[#F8FAF9] py-1 pl-3 pr-7 text-xs font-medium text-[#0F4C3A] outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/25"
      >
        {(Object.keys(RANGE_LABEL) as ChartRange[]).map((r) => <option key={r} value={r}>{RANGE_LABEL[r]}</option>)}
      </select>
      <ChevronDown aria-hidden className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#0F4C3A]" />
    </span>
  );
}

export function MonthlyCashChart({ monthly }: { monthly: MonthRow[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const mobile = useIsMobile();
  const n = Math.max(1, monthly.length);
  const cols = { gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` };
  const max = niceMax(Math.max(...monthly.map((m) => Math.max(m.income, m.expense))));
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * max);
  const id = useId();
  const active = hover === null ? null : monthly[hover];
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-4 text-[12px] text-[#5F6B66]">
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px] bg-[#0F4C3A]" />Pemasukan</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px] bg-[#B45309]" />Pengeluaran</span>
      </div>
      <div className="relative h-72" role="img" aria-labelledby={`${id}-cap`}>
        <span id={`${id}-cap`} className="sr-only">
          Grafik batang pemasukan dan pengeluaran bulanan 2026. {monthly.map((m) => `${monthShort(m.month)}: pemasukan ${rp(m.income)}, pengeluaran ${rp(m.expense)}`).join("; ")}.
        </span>
        <div className="absolute inset-0 bottom-6 left-12">
          {ticks.map((t) => (
            <div key={t} className="absolute inset-x-0 border-t border-dashed border-[rgba(15,76,58,0.10)]" style={{ bottom: `${(t / max) * 100}%` }}>
              <span className="absolute -left-12 -translate-y-1/2 text-[10.5px] tabular-nums text-[#8A9792]">{axisLabel(t)}</span>
            </div>
          ))}
          <div className="absolute inset-0 grid" style={cols}>
            {monthly.map((m, i) => (
              <button
                key={m.month}
                type="button"
                data-chart-month={m.month}
                aria-label={`${monthShort(m.month)}: pemasukan ${rp(m.income)}, pengeluaran ${rp(m.expense)}`}
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
                className={cn("relative flex h-full items-end justify-center gap-[3px] rounded-md px-[2px] focus-visible:outline-none sm:gap-1", hover === i && "bg-[#EEF5F2]/70")}
              >
                <span className="w-full max-w-[14px] rounded-t-[4px] bg-[#0F4C3A]" style={{ height: `${(m.income / max) * 100}%` }} />
                <span className="w-full max-w-[14px] rounded-t-[4px] bg-[#B45309]" style={{ height: `${(m.expense / max) * 100}%` }} />
              </button>
            ))}
          </div>
          {active && hover !== null && (
            <div
              role="status"
              data-chart-tooltip=""
              className="pointer-events-none absolute top-2 z-10 w-[220px] rounded-[14px] max-md:w-[190px] border border-[rgba(15,76,58,0.10)] bg-white p-3 text-[12.5px] shadow-[0_12px_32px_-12px_rgba(15,31,26,0.3)]"
              style={
                mobile
                  ? { left: "50%", transform: "translateX(-50%)" }
                  : hover < n / 2
                  ? { left: `calc(${((hover + 1) / n) * 100}% + 4px)` }
                  : { right: `calc(${((n - hover) / n) * 100}% + 4px)` }
              }
            >
              <p className="font-heading font-bold text-[#18221F]">{monthShort(active.month)}</p>
              <dl className="mt-1.5 space-y-1 tabular-nums">
                <div className="flex justify-between gap-3"><dt className="text-[#5F6B66]">Pemasukan</dt><dd className="font-semibold text-[#0F4C3A]">{rp(active.income)}</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-[#5F6B66]">Pengeluaran</dt><dd className="font-semibold text-[#B45309]">{rp(active.expense)}</dd></div>
                <div className="flex justify-between gap-3 border-t border-[rgba(15,76,58,0.08)] pt-1"><dt className="text-[#5F6B66]">Neto</dt><dd className="font-semibold text-[#18221F]">{rp(active.net)}</dd></div>
              </dl>
            </div>
          )}
        </div>
        <div className="absolute inset-x-0 bottom-0 left-12 grid h-5" style={cols}>
          {monthly.map((m) => (
            <span key={m.month} className="text-center text-[10.5px] text-[#8A9792]">{monthShort(m.month).slice(0, 3)}</span>
          ))}
        </div>
      </div>
    </div>
  );
}

export function CategoryTable({ categories }: { categories: CategoryRow[] }) {
  const total = categories.reduce((a, c) => ({ income: a.income + c.income, expense: a.expense + c.expense, net: a.net + c.net }), { income: 0, expense: 0, net: 0 });
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[520px]" data-category-table="">
        <thead className="border-b border-[rgba(15,76,58,0.10)]">
          <tr>
            <th className={TH}>Kategori Layanan</th>
            <th className={cn(TH, "text-right")}>Pemasukan</th>
            <th className={cn(TH, "text-right")}>Pengeluaran</th>
            <th className={cn(TH, "text-right")}>Neto</th>
            <th className={cn(TH, "text-right")}>% Kontribusi</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[rgba(15,76,58,0.06)]">
          {categories.map((c) => (
            <tr key={c.category}>
              <td className={cn(TD, "font-medium")}>{CATEGORY_LABEL[c.category]}</td>
              <td className={cn(TD, NUM)}>{rp(c.income)}</td>
              <td className={cn(TD, NUM)}>{rp(c.expense)}</td>
              <td className={cn(TD, NUM, c.net < 0 && "text-[#B45309]")}>{rp(c.net)}</td>
              <td className={cn(TD, NUM)}>{pct(c.share)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot className="border-t border-[rgba(15,76,58,0.12)] bg-[#F8FAF9]">
          <tr>
            <td className={cn(TD, "font-semibold")}>Total</td>
            <td className={cn(TD, NUM, "font-semibold")}>{rp(total.income)}</td>
            <td className={cn(TD, NUM, "font-semibold")}>{rp(total.expense)}</td>
            <td className={cn(TD, NUM, "font-semibold")}>{rp(total.net)}</td>
            <td className={cn(TD, NUM, "font-semibold")}>{total.income > 0 ? "100,0%" : "–"}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

export function MonthlyTable({ monthly, total }: { monthly: MonthRow[]; total: MonthRow }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[480px]" data-monthly-table="">
        <thead className="border-b border-[rgba(15,76,58,0.10)]">
          <tr>
            <th className={TH}>Bulan</th>
            <th className={cn(TH, "text-right")}>Pemasukan</th>
            <th className={cn(TH, "text-right")}>Pengeluaran</th>
            <th className={cn(TH, "text-right")}>Neto</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[rgba(15,76,58,0.06)]">
          {monthly.map((m) => (
            <tr key={m.month}>
              <td className={cn(TD, "tabular-nums")}>{m.month}</td>
              <td className={cn(TD, NUM)}>{rp(m.income)}</td>
              <td className={cn(TD, NUM)}>{rp(m.expense)}</td>
              <td className={cn(TD, NUM, m.net < 0 && "text-[#B45309]")}>{rp(m.net)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot className="border-t border-[rgba(15,76,58,0.12)] bg-[#F8FAF9]">
          <tr>
            <td className={cn(TD, "font-semibold")}>Total</td>
            <td className={cn(TD, NUM, "font-semibold")}>{rp(total.income)}</td>
            <td className={cn(TD, NUM, "font-semibold")}>{rp(total.expense)}</td>
            <td className={cn(TD, NUM, "font-semibold")}>{rp(total.net)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

export function ProjectionTable({ p }: { p: ProjectionComparison }) {
  const rows: [string, number, number][] = [
    ...PROJECTION_TARGETS.grossByMonth.map((t, i) => [`Gross Revenue Bulan ${i + 1}${p.months[i] ? ` · ${monthShort(p.months[i])}` : ""}`, t, p.gross[i] ?? 0] as [string, number, number]),
    ["Total Gross Revenue 3 Bulan", PROJECTION_TARGETS.grossTotal, p.grossTotal],
    ["Zakat Perusahaan 2,5%", PROJECTION_TARGETS.zakat, p.zakat],
    ["Laba Bersih", PROJECTION_TARGETS.netProfit, p.netProfit],
    ["Kas Mandiri Akhir Bulan 3 (100% Zero-Debt)", PROJECTION_TARGETS.cashEnd, p.cashEnd],
  ];
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[560px]" data-projection-table="">
        <thead className="border-b border-[rgba(15,76,58,0.10)]">
          <tr>
            <th className={TH}>Indikator BAB 9</th>
            <th className={cn(TH, "text-right")}>Target</th>
            <th className={cn(TH, "text-right")}>Realisasi</th>
            <th className={cn(TH, "w-[180px]")}>Capaian</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[rgba(15,76,58,0.06)]">
          {rows.map(([label, target, real]) => (
            <tr key={label}>
              <td className={TD}>{label}</td>
              <td className={cn(TD, NUM)}>{rp(target)}</td>
              <td className={cn(TD, NUM, "font-semibold")}>{rp(real)}</td>
              <td className={TD}>
                <div className="flex items-center gap-2">
                  <div className="min-w-0 flex-1"><ProgressBar value={real / target} label={`Capaian ${label}`} tone={real >= target ? "emerald" : "amber"} /></div>
                  <span className="w-12 text-right text-[12px] tabular-nums text-[#5F6B66]">{pct(target ? real / target : null, 0)}</span>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ── Syirkah 'Abdan ── */

export function PhaseBadge({ phase }: { phase: 1 | 2 }) {
  return (
    <span data-phase={phase} className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-[12px] font-semibold tabular-nums", phase === 1 ? "bg-[#FEF6E7] text-[#B45309]" : "bg-[#EEF5F2] text-[#0F4C3A]")}>
      {phase === 1 ? "Fase 1 · 70/30" : "Fase 2 · 30/70"}
    </span>
  );
}

export function ReserveProgress({ r }: { r: SyirkahResult }) {
  return (
    <div className="space-y-2" data-reserve="">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] font-semibold text-[#18221F]">Kas Cadangan Studio</p>
        <PhaseBadge phase={r.autoPhase} />
      </div>
      <ProgressBar value={r.cashProgress} label="Progres kas cadangan terhadap Rp3.500.000" tone={r.autoPhase === 2 ? "emerald" : "amber"} />
      <p className="text-[12.5px] tabular-nums text-[#5F6B66]">
        <span className="font-semibold text-[#18221F]">{rp(r.cash)}</span> dari {rp(CASH_RESERVE_TARGET_IDR)} ({pct(r.cashProgress, 0)}) ·{" "}
        {r.autoPhase === 1 ? "di bawah ambang: 70% laba ditahan, 30% dibagi" : "ambang tercapai: 30% laba ditahan, 70% dibagi"}
      </p>
    </div>
  );
}

/** Graduation Rule untuk halaman transparansi: progress Deep Emerald menuju kas cadangan Rp3.500.000 + fase aktif. */
export function GraduationProgress({ r }: { r: SyirkahResult }) {
  const reached = r.cash >= CASH_RESERVE_TARGET_IDR;
  const ratio = CASH_RESERVE_TARGET_IDR > 0 ? Math.max(0, r.cash) / CASH_RESERVE_TARGET_IDR : 0;
  return (
    <div className="space-y-2" data-graduation="">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] font-semibold text-[#18221F]">Graduation Rule · Kas Cadangan Studio</p>
        <span
          data-graduation-phase={reached ? 2 : 1}
          className={cn("inline-flex rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold leading-snug", reached ? "bg-[#0F4C3A] text-white" : "bg-[#EEF5F2] text-[#0F4C3A]")}
        >
          {reached ? "Fase 2 Tercapai · 30% Laba Ditahan / 70% Bagi Hasil" : "Fase 1 Aktif · 70% Laba Ditahan / 30% Bagi Hasil"}
        </span>
      </div>
      <ProgressBar value={ratio} label="Progres kas cadangan menuju Rp3.500.000" tone="emerald" />
      <p className="text-[12.5px] tabular-nums text-[#5F6B66]" data-graduation-amount="">
        <span className="font-semibold text-[#18221F]">{rp(r.cash)}</span> / {rp(CASH_RESERVE_TARGET_IDR)} ({pct(Math.min(ratio, 1), 0)})
        {reached ? " · ambang Fase 2 tercapai" : ` · kurang ${rp(CASH_RESERVE_TARGET_IDR - r.cash)} menuju Fase 2`}
      </p>
    </div>
  );
}

export function SyirkahFlow({ r }: { r: SyirkahResult }) {
  const rows: { label: string; value: number; note?: string; strong?: boolean; tone?: "amber" | "emerald" }[] = [
    { label: "Laba Operasional", value: r.profit, note: "Pemasukan − Pengeluaran (tanpa Dibatalkan)" },
    { label: "Zakat Perusahaan (2,5%)", value: -r.zakat, note: "2,5% × laba positif", tone: "amber" },
    { label: "Laba Bersih Siap Alokasi", value: r.netAllocable, strong: true },
    { label: `Laba Ditahan (${Math.round(r.retainRate * 100)}%)`, value: r.retained, note: "Memperkuat kas cadangan studio" },
    { label: `Total Pool Bagi Hasil (${Math.round(r.poolRate * 100)}%)`, value: r.pool, strong: true, tone: "emerald" },
    { label: "Pool A · Eksekutor Proyek Aktif (40%)", value: r.poolExecutor },
    { label: "Pool B · Mitra Pendiri 7 Co-Founders (60%)", value: r.poolFounders },
  ];
  return (
    <ol className="divide-y divide-[rgba(15,76,58,0.06)]" data-syirkah-flow="">
      {rows.map((x) => (
        <li key={x.label} className="flex items-baseline justify-between gap-3 py-2.5">
          <span className="min-w-0">
            <span className={cn("block text-[13px]", x.strong ? "font-semibold text-[#18221F]" : "text-[#18221F]")}>{x.label}</span>
            {x.note && <span className="block text-[11.5px] text-[#8A9792]">{x.note}</span>}
          </span>
          <span className={cn("shrink-0 font-heading text-[14px] font-bold tabular-nums", x.tone === "amber" ? "text-[#B45309]" : x.tone === "emerald" ? "text-[#0F4C3A]" : "text-[#18221F]")}>{rp(x.value)}</span>
        </li>
      ))}
    </ol>
  );
}

export function FounderTable({
  r,
  onWeight,
}: {
  r: SyirkahResult;
  /** Diisi hanya di /spreadsheets: bobot bisa diubah (basis poin, total 10.000). */
  onWeight?: (index: number, basisPoints: number) => void;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[300px]" data-founder-table="">
        <thead className="border-b border-[rgba(15,76,58,0.10)]">
          <tr>
            <th className={TH}>Co-Founder</th>
            <th className={cn(TH, "text-right")}>Bobot Pool B</th>
            <th className={cn(TH, "text-right")}>Bagian</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[rgba(15,76,58,0.06)]">
          {r.founders.map((f, i) => (
            <tr key={f.name}>
              <td className={TD}>
                <span className="block font-medium">{f.name}</span>
                <span className="block text-[11.5px] text-[#8A9792]">{f.title}</span>
              </td>
              <td className={cn(TD, NUM, "whitespace-nowrap")}>
                {onWeight ? (
                  <span className="inline-flex items-center gap-1">
                    <input
                      type="number"
                      inputMode="decimal"
                      min={0}
                      max={100}
                      step={0.01}
                      aria-label={`Bobot ${f.name} (%)`}
                      data-weight-input={i}
                      value={(f.weight / 100).toFixed(2)}
                      onChange={(e) => onWeight(i, Math.round(Number(e.target.value || 0) * 100))}
                      className="h-8 w-20 rounded-[9px] border border-[rgba(15,76,58,0.14)] bg-white px-2 text-right text-[13px] tabular-nums outline-none focus:border-[#0F4C3A]/40 focus:ring-2 focus:ring-[#0F4C3A]/15"
                    />
                    %
                  </span>
                ) : (
                  pct(f.weight / 10_000, 2)
                )}
              </td>
              <td className={cn(TD, NUM, "whitespace-nowrap font-semibold")}>{rp(f.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Kop resmi yang hanya tampil saat dicetak. */
export function PrintLetterhead({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div data-print-letterhead="" className="hidden border-b-2 border-[#0F4C3A] pb-3 print:mb-4 print:block">
      <p className="font-heading text-[16px] font-bold text-[#0F4C3A]">KaryaKita AI &amp; Venture Studio</p>
      <p className="text-[11px] text-[#5F6B66]">Rekening BSI 7350300672 a.n. Syauqi Muhammad Al Fatih · QRIS Resmi KaryaKita (0% Admin) · WhatsApp Bisnis +62 856-5950-6628</p>
      <p className="mt-2 font-heading text-[14px] font-bold text-[#18221F]">{title}</p>
      {/* Subjudul memuat jam "Dicetak …" yang dihitung saat render; server & browser bisa berbeda menit. */}
      <p className="text-[11px] text-[#5F6B66]" suppressHydrationWarning>{subtitle}</p>
    </div>
  );
}
