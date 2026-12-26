"use client";

import React, { useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, LabelList, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AlertTriangle, Loader2, Lock } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  formatBiNumber,
  type BiCalculatedField,
  type BiField,
  type BiNumberFormat,
  type BiPalette,
  type BiRow,
  type BiWidgetData,
} from "@/lib/bi-engine";
import type { StudioWidget } from "@/lib/studio-reports";

/* ── Palet (terang & gelap; kontras teks/garis dijaga) ── */
const PALETTES: Record<BiPalette, { light: string[]; dark: string[]; label: string }> = {
  emerald: {
    label: "Emerald Utama",
    light: ["#0F4C3A", "#15634D", "#2F8F6F", "#5BB394", "#9FD4BE", "#C9E8DA", "#7FB8A4", "#3F7A66"],
    dark: ["#34D399", "#10B981", "#6EE7B7", "#059669", "#A7F3D0", "#2FB383", "#86EFC4", "#0E9F6E"],
  },
  emeraldAmber: {
    label: "Emerald & Amber",
    light: ["#0F4C3A", "#B45309", "#2F8F6F", "#D97706", "#5BB394", "#92400E", "#9FD4BE", "#F59E0B"],
    dark: ["#34D399", "#FBBF24", "#10B981", "#F59E0B", "#6EE7B7", "#FCD34D", "#A7F3D0", "#D97706"],
  },
  slate: {
    label: "Monokrom Slate",
    light: ["#1F2A27", "#3E4C47", "#5D6B66", "#7C8A85", "#A3AFAA", "#C8D1CD", "#2F3B37", "#8F9C97"],
    dark: ["#E2E8E5", "#C5CFCB", "#A3AFAA", "#7C8A85", "#5D6B66", "#B4BFBA", "#94A19C", "#D3DBD7"],
  },
};
export const PALETTE_OPTIONS: { value: BiPalette; label: string; swatch: string[] }[] = (Object.keys(PALETTES) as BiPalette[]).map((k) => ({
  value: k,
  label: PALETTES[k].label,
  swatch: PALETTES[k].light.slice(0, 4),
}));

/** Ikuti atribut data-mode di <html> (Terang/Gelap/Otomatis). */
export function useIsDark(): boolean {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const el = document.documentElement;
    const read = () => setDark(el.getAttribute("data-mode") === "dark");
    read();
    const mo = new MutationObserver(read);
    mo.observe(el, { attributes: true, attributeFilter: ["data-mode", "class"] });
    return () => mo.disconnect();
  }, []);
  return dark;
}

export type WidgetDataState =
  | { status: "loading" }
  | { status: "locked"; message: string }
  | { status: "error"; message: string }
  | { status: "empty"; message: string }
  | { status: "ok"; data: BiWidgetData; fields: BiField[]; calcs: BiCalculatedField[] };

interface Props {
  widget: StudioWidget;
  state: WidgetDataState;
  interactive: boolean;
  /** Nilai filter silang aktif bila widget ini sumber kliknya (untuk sorotan). */
  activeCrossValue: string | null;
  onCrossFilter: (value: string) => void;
}

function metricFormat(widget: StudioWidget, calcs: BiCalculatedField[]): BiNumberFormat {
  return widget.config.style.numberFormat ?? calcs.find((c) => c.key === widget.config.metricField)?.format ?? "number";
}

function cellDisplay(v: BiRow[string], field: BiField | undefined, calc: BiCalculatedField | undefined): string {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "number") {
    if (calc) return formatBiNumber(v, calc.format);
    if (field && /\(rp\)|nominal|harga|biaya|nilai/i.test(field.label)) return formatBiNumber(v, "currency");
    return formatBiNumber(v, "number");
  }
  if (field?.dataType === "date" && /^\d{4}-\d{2}-\d{2}/.test(v)) {
    const [y, m, d] = v.slice(0, 10).split("-");
    return `${d}/${m}/${y}`;
  }
  return v;
}

export function StudioWidgetBody({ widget, state, interactive, activeCrossValue, onCrossFilter }: Props) {
  const dark = useIsDark();
  const style = widget.config.style;
  const colors = PALETTES[style.palette ?? "emerald"]?.[dark ? "dark" : "light"] ?? PALETTES.emerald.light;
  const axis = dark ? "#9DB0A8" : "#4A5D56";
  const grid = dark ? "#1E332B" : "#E2EAE6";
  const tooltipStyle = {
    background: dark ? "#0F1D19" : "#FFFFFF",
    border: `1px solid ${dark ? "#1E332B" : "#E2EAE6"}`,
    borderRadius: 12,
    color: dark ? "#F1F5F3" : "#111C18",
    fontSize: 12,
  };

  if (widget.type === "TEXT") {
    return (
      <div className="whitespace-pre-wrap break-words text-[14px] leading-relaxed text-[#2D3B36] dark:text-[#C9D6D0]" data-widget-text="">
        {style.textContent?.trim() || "Tulis catatan atau insight di panel Gaya."}
      </div>
    );
  }

  if (state.status === "loading") {
    return (
      <div className="flex h-40 items-center justify-center text-[13px] text-[#4A5D56] dark:text-[#9DB0A8]">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden /> Memuat data…
      </div>
    );
  }
  if (state.status === "locked") {
    return (
      <div className="flex h-40 flex-col items-center justify-center gap-2 rounded-xl bg-[#F4F8F6] text-center text-[13px] font-medium text-[#4A5D56] dark:bg-[#13241E] dark:text-[#9DB0A8]" data-widget-locked="">
        <Lock className="h-5 w-5" strokeWidth={1.75} aria-hidden />
        {state.message}
      </div>
    );
  }
  if (state.status === "error" || state.status === "empty") {
    return (
      <div className="flex h-40 flex-col items-center justify-center gap-2 text-center text-[13px] text-[#4A5D56] dark:text-[#9DB0A8]" data-widget-empty="">
        {state.status === "error" && <AlertTriangle className="h-5 w-5 text-[#B45309] dark:text-[#FBBF24]" strokeWidth={1.75} aria-hidden />}
        {state.message}
      </div>
    );
  }

  const { data, fields, calcs } = state;
  const fmt = metricFormat(widget, calcs);

  if (widget.type === "SCORECARD") {
    return (
      <div className="py-1">
        <p className="font-heading text-[30px] font-bold leading-tight tracking-[-0.02em] text-[#0F4C3A] tabular-nums dark:text-[#6EE7B7]" data-widget-value={data.total}>
          {formatBiNumber(data.total, fmt)}
        </p>
        <p className="mt-1 text-[12.5px] text-[#4A5D56] tabular-nums dark:text-[#9DB0A8]">
          dari {data.rows.length.toLocaleString("id-ID")} baris data
        </p>
      </div>
    );
  }

  if (widget.type === "TABLE") {
    const allKeys = [...fields.map((f) => f.key), ...calcs.map((c) => c.key)];
    const cols = (widget.config.columns?.length ? widget.config.columns : allKeys.slice(0, 6)).filter((k) => allKeys.includes(k));
    const labelOf = (k: string) => fields.find((f) => f.key === k)?.label ?? calcs.find((c) => c.key === k)?.label ?? k;
    const shown = data.rows.slice(0, 100);
    return (
      <div>
        <div className="max-h-80 overflow-auto rounded-xl border border-[#E2EAE6] print:max-h-none print:overflow-visible dark:border-[#1E332B]" data-widget-table="">
          <table className="w-full min-w-[480px] border-collapse text-left text-[13px]">
            <thead className="sticky top-0 bg-[#F4F8F6] dark:bg-[#13241E]">
              <tr>
                {cols.map((k) => (
                  <th key={k} scope="col" className="whitespace-nowrap px-3 py-2 font-semibold text-[#2D3B36] dark:text-[#C9D6D0]">
                    {labelOf(k)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((r, i) => (
                <tr key={i} className="border-t border-[#EDF2EF] dark:border-[#1B2E27]">
                  {cols.map((k) => {
                    const v = r[k];
                    return (
                      <td key={k} className={cn("px-3 py-2 text-[#111C18] dark:text-[#E6EEEA]", typeof v === "number" && "text-right tabular-nums")}>
                        {cellDisplay(v, fields.find((f) => f.key === k), calcs.find((c) => c.key === k))}
                      </td>
                    );
                  })}
                </tr>
              ))}
              {shown.length === 0 && (
                <tr>
                  <td colSpan={cols.length || 1} className="px-3 py-6 text-center text-[#4A5D56] dark:text-[#9DB0A8]">
                    Tidak ada baris yang sesuai filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-[12px] text-[#4A5D56] tabular-nums dark:text-[#9DB0A8]" data-widget-table-count={data.rows.length}>
          {data.rows.length > shown.length ? `Menampilkan ${shown.length} dari ${data.rows.length.toLocaleString("id-ID")} baris` : `${data.rows.length.toLocaleString("id-ID")} baris`}
        </p>
      </div>
    );
  }

  if (!widget.config.dimensionField) {
    return <div className="flex h-40 items-center justify-center text-[13px] text-[#4A5D56] dark:text-[#9DB0A8]">Pilih Dimensi di panel Setup.</div>;
  }
  if (data.groups.length === 0) {
    return <div className="flex h-40 items-center justify-center text-[13px] text-[#4A5D56] dark:text-[#9DB0A8]">Tidak ada data untuk filter ini.</div>;
  }

  const chartData = data.groups.map((g) => ({ name: g.key, value: g.value }));
  const summary = data.groups
    .slice(0, 8)
    .map((g) => `${g.key}: ${formatBiNumber(g.value, fmt)}`)
    .join(", ");
  const faded = (name: string) => activeCrossValue !== null && activeCrossValue !== name;
  const crossOptions = interactive && (widget.type === "BAR" || widget.type === "DONUT") && (
    <div className="sr-only" data-cross-options="">
      {data.groups.map((g) => (
        <button key={g.key} type="button" data-cross-option={g.key} onClick={() => onCrossFilter(g.key)}>
          Filter silang {g.key}
        </button>
      ))}
    </div>
  );

  if (widget.type === "BAR") {
    const height = Math.max(200, Math.min(520, chartData.length * 34 + 40));
    const yWidth = Math.min(170, Math.max(72, Math.max(...chartData.map((d) => d.name.length)) * 7 + 14));
    return (
      <div role="img" aria-label={`${widget.title}. ${summary}`} data-widget-chart="bar">
        <div style={{ height }} className="w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} layout="vertical" margin={{ top: 4, right: style.showDataLabels ? 56 : 16, bottom: 4, left: 4 }}>
              <CartesianGrid horizontal={false} stroke={grid} />
              <XAxis type="number" tick={{ fill: axis, fontSize: 12 }} tickFormatter={(v: number) => formatBiNumber(v, fmt, true)} axisLine={{ stroke: grid }} tickLine={false} allowDecimals={false} />
              <YAxis type="category" dataKey="name" width={yWidth} tick={{ fill: axis, fontSize: 12 }} axisLine={false} tickLine={false} interval={0} />
              <Tooltip cursor={{ fill: dark ? "rgba(255,255,255,0.04)" : "rgba(15,76,58,0.05)" }} contentStyle={tooltipStyle} formatter={(v) => [formatBiNumber(Number(v), fmt), widget.title]} />
              {style.showLegend && <Legend formatter={() => widget.title} wrapperStyle={{ fontSize: 12, color: axis }} />}
              <Bar
                dataKey="value"
                fill={colors[0]}
                radius={[0, 6, 6, 0]}
                isAnimationActive={false}
                cursor={interactive ? "pointer" : undefined}
                onClick={interactive ? (d: { name?: string; payload?: { name?: string } }) => onCrossFilter(String(d?.payload?.name ?? d?.name ?? "")) : undefined}
              >
                {chartData.map((d) => (
                  <Cell key={d.name} fill={colors[0]} fillOpacity={faded(d.name) ? 0.3 : 1} data-bar-name={d.name} />
                ))}
                {style.showDataLabels && (
                  <LabelList dataKey="value" position="right" formatter={(v: unknown) => formatBiNumber(Number(v), fmt, true)} style={{ fill: axis, fontSize: 12, fontVariantNumeric: "tabular-nums" }} />
                )}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
        {crossOptions}
      </div>
    );
  }

  if (widget.type === "DONUT") {
    const total = chartData.reduce((s, d) => s + d.value, 0);
    return (
      <div role="img" aria-label={`${widget.title}. ${summary}`} data-widget-chart="donut">
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Tooltip contentStyle={tooltipStyle} formatter={(v, n) => [`${formatBiNumber(Number(v), fmt)} (${total ? Math.round((Number(v) / total) * 100) : 0}%)`, String(n)]} />
              {style.showLegend && <Legend verticalAlign="bottom" wrapperStyle={{ fontSize: 12, color: axis }} />}
              <Pie
                data={chartData}
                dataKey="value"
                nameKey="name"
                innerRadius="55%"
                outerRadius="80%"
                paddingAngle={1.5}
                isAnimationActive={false}
                stroke={dark ? "#0F1D19" : "#FFFFFF"}
                cursor={interactive ? "pointer" : undefined}
                label={style.showDataLabels ? ({ value }: { value?: number }) => formatBiNumber(Number(value ?? 0), fmt, true) : false}
                labelLine={style.showDataLabels}
                onClick={interactive ? (d: { name?: string; payload?: { name?: string } }) => onCrossFilter(String(d?.payload?.name ?? d?.name ?? "")) : undefined}
              >
                {chartData.map((d, i) => (
                  <Cell key={d.name} fill={colors[i % colors.length]} fillOpacity={faded(d.name) ? 0.3 : 1} data-slice-name={d.name} />
                ))}
              </Pie>
            </PieChart>
          </ResponsiveContainer>
        </div>
        {crossOptions}
      </div>
    );
  }

  // LINE / Time Series
  return (
    <div role="img" aria-label={`${widget.title}. ${summary}`} data-widget-chart="line">
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={chartData} margin={{ top: 12, right: 16, bottom: 4, left: 4 }}>
            <CartesianGrid vertical={false} stroke={grid} />
            <XAxis dataKey="name" tick={{ fill: axis, fontSize: 12 }} axisLine={{ stroke: grid }} tickLine={false} minTickGap={16} />
            <YAxis tick={{ fill: axis, fontSize: 12 }} tickFormatter={(v: number) => formatBiNumber(v, fmt, true)} axisLine={false} tickLine={false} width={64} allowDecimals={false} />
            <Tooltip contentStyle={tooltipStyle} formatter={(v) => [formatBiNumber(Number(v), fmt), widget.title]} />
            {style.showLegend && <Legend formatter={() => widget.title} wrapperStyle={{ fontSize: 12, color: axis }} />}
            <Line type="monotone" dataKey="value" stroke={colors[0]} strokeWidth={2.5} dot={{ r: 3, fill: colors[0] }} isAnimationActive={false}>
              {style.showDataLabels && <LabelList dataKey="value" position="top" formatter={(v: unknown) => formatBiNumber(Number(v), fmt, true)} style={{ fill: axis, fontSize: 11 }} />}
            </Line>
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
