"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Calculator, Database, FileUp, Lock, Plus, Table2, Trash2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  BI_AGG_LABEL,
  BI_CSV_MAX_ROWS,
  BI_WIDGET_LABEL,
  formatBiNumber,
  makeFieldKey,
  parseCsvDataset,
  previewCalculatedField,
  type BiAggregation,
  type BiCalculatedField,
  type BiField,
  type BiFilterOp,
  type BiNumberFormat,
  type BiRow,
  type BiWidgetConfig,
} from "@/lib/bi-engine";
import type { BiSourceMeta } from "@/lib/bi-connectors";
import type { StudioWidget } from "@/lib/studio-reports";
import { PALETTE_OPTIONS } from "@/components/studio-data/studio-widget";
import { BTN_PRIMARY, BTN_SECONDARY, FIELD_INPUT } from "@/components/studio-data/studio-ui";

export { BTN_PRIMARY, BTN_SECONDARY, FIELD_INPUT };

const LABEL = "mb-1.5 block text-[12.5px] font-semibold text-[#2D3B36] dark:text-[#C9D6D0]";
const PANEL = "rounded-2xl border border-[#E2EAE6] bg-white p-4 dark:border-[#1E332B] dark:bg-[#0F1D19]";

const TYPE_BADGE: Record<string, { label: string; cls: string }> = {
  string: { label: "Teks", cls: "bg-[#F1F5F3] text-[#4A5D56] dark:bg-[#162822] dark:text-[#9DB0A8]" },
  number: { label: "Angka", cls: "bg-[#EEF5F2] text-[#0F4C3A] dark:bg-[#123227] dark:text-[#6EE7B7]" },
  date: { label: "Tanggal", cls: "bg-[#EEF2FA] text-[#334E7E] dark:bg-[#18233A] dark:text-[#A9C1EC]" },
  calc: { label: "Rumus", cls: "bg-[#FEF3C7] text-[#92400E] dark:bg-[#3A270B] dark:text-[#FBBF24]" },
};

export function TypeBadge({ kind }: { kind: "string" | "number" | "date" | "calc" }) {
  const b = TYPE_BADGE[kind];
  return <span className={cn("rounded-md px-1.5 py-0.5 text-[11px] font-semibold", b.cls)}>{b.label}</span>;
}

const OPS: { value: BiFilterOp; label: string }[] = [
  { value: "eq", label: "sama dengan" },
  { value: "neq", label: "tidak sama dengan" },
  { value: "contains", label: "mengandung" },
  { value: "gt", label: "lebih dari" },
  { value: "lt", label: "kurang dari" },
];

/* ───────────────────────── Panel Properti ───────────────────────── */

export function PropertiesPanel({
  widget,
  sources,
  meta,
  onChange,
  onClose,
}: {
  widget: StudioWidget;
  sources: BiSourceMeta[];
  meta: BiSourceMeta | null;
  onChange: (patch: Partial<StudioWidget> & { config?: BiWidgetConfig }) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<"setup" | "style">("setup");
  const cfg = widget.config;
  const fields = meta?.fields ?? [];
  const calcs = meta?.calculatedFields ?? [];
  const numeric = fields.filter((f) => f.dataType === "number");
  const setCfg = (patch: Partial<BiWidgetConfig>) => onChange({ config: { ...cfg, ...patch } });
  const setStyle = (patch: Partial<BiWidgetConfig["style"]>) => onChange({ config: { ...cfg, style: { ...cfg.style, ...patch } } });
  const needsDim = widget.type === "BAR" || widget.type === "LINE" || widget.type === "DONUT";
  const needsMetric = widget.type !== "TABLE" && widget.type !== "TEXT";
  const allCols = [...fields.map((f) => ({ key: f.key, label: f.label })), ...calcs.map((c) => ({ key: c.key, label: c.label }))];
  const colsSel = cfg.columns?.length ? cfg.columns : allCols.slice(0, 6).map((c) => c.key);

  return (
    <aside className={cn(PANEL, "print:hidden")} data-properties-panel="" aria-label="Panel properti komponen">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11.5px] font-semibold uppercase tracking-wide text-[#4A5D56] dark:text-[#9DB0A8]">{BI_WIDGET_LABEL[widget.type]}</p>
          <p className="truncate text-[15px] font-semibold text-[#111C18] dark:text-[#F1F5F3]">{widget.title || "Tanpa Judul"}</p>
        </div>
        <button type="button" onClick={onClose} className="inline-flex h-11 w-11 items-center justify-center rounded-full text-[#4A5D56] hover:bg-black/[0.05] dark:text-[#9DB0A8] dark:hover:bg-white/[0.06]" aria-label="Tutup panel properti">
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="mb-4 grid grid-cols-2 gap-1 rounded-full bg-[#F1F5F3] p-1 dark:bg-[#13241E]" role="tablist">
        {(["setup", "style"] as const).map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            data-prop-tab={t}
            onClick={() => setTab(t)}
            className={cn(
              "min-h-[40px] rounded-full text-[13px] font-semibold",
              tab === t ? "bg-white text-[#0F4C3A] shadow-sm dark:bg-[#0F1D19] dark:text-[#6EE7B7]" : "text-[#4A5D56] dark:text-[#9DB0A8]"
            )}
          >
            {t === "setup" ? "Setup (Data)" : "Gaya"}
          </button>
        ))}
      </div>

      {tab === "setup" ? (
        <div className="space-y-4">
          {widget.type !== "TEXT" && (
            <label className="block">
              <span className={LABEL}>Sumber Data</span>
              <select
                className={FIELD_INPUT}
                value={cfg.dataSourceKey ?? ""}
                data-prop-source=""
                onChange={(e) => setCfg({ dataSourceKey: e.target.value || null, dimensionField: null, metricField: null, filters: [], columns: [] })}
              >
                <option value="">— Pilih sumber —</option>
                {sources.map((s) => (
                  <option key={s.key} value={s.key} disabled={s.locked}>
                    {s.name}
                    {s.locked ? " (terkunci)" : ""}
                  </option>
                ))}
              </select>
            </label>
          )}
          {meta?.locked && <p className="rounded-xl bg-[#F4F8F6] px-3 py-2 text-[12.5px] text-[#4A5D56] dark:bg-[#13241E] dark:text-[#9DB0A8]">Data terbatas untuk Finance & Admin.</p>}
          {needsDim && (
            <label className="block">
              <span className={LABEL}>Dimensi</span>
              <select className={FIELD_INPUT} value={cfg.dimensionField ?? ""} data-prop-dimension="" onChange={(e) => setCfg({ dimensionField: e.target.value || null })}>
                <option value="">— Pilih kolom —</option>
                {fields
                  .filter((f) => (widget.type === "LINE" ? f.dataType === "date" || f.dataType === "string" : f.dataType !== "number"))
                  .map((f) => (
                    <option key={f.key} value={f.key}>
                      {f.label}
                    </option>
                  ))}
              </select>
            </label>
          )}
          {needsMetric && (
            <>
              <label className="block">
                <span className={LABEL}>Metrik</span>
                <select
                  className={FIELD_INPUT}
                  value={cfg.metricField ?? ""}
                  data-prop-metric=""
                  onChange={(e) => {
                    const key = e.target.value || null;
                    const calc = calcs.find((c) => c.key === key);
                    onChange({
                      config: {
                        ...cfg,
                        metricField: key,
                        aggregation: key ? (cfg.aggregation === "COUNT" ? "SUM" : cfg.aggregation) : "COUNT",
                        style: { ...cfg.style, numberFormat: calc ? calc.format : /\(rp\)/i.test(fields.find((f) => f.key === key)?.label ?? "") ? "currency" : cfg.style.numberFormat },
                      },
                    });
                  }}
                >
                  <option value="">Jumlah baris (Record Count)</option>
                  {numeric.length > 0 && (
                    <optgroup label="Kolom angka">
                      {numeric.map((f) => (
                        <option key={f.key} value={f.key}>
                          {f.label}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {calcs.length > 0 && (
                    <optgroup label="Metrik Rumus">
                      {calcs.map((c) => (
                        <option key={c.key} value={c.key}>
                          ƒ {c.label}
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
              </label>
              <label className="block">
                <span className={LABEL}>Agregasi</span>
                <select className={FIELD_INPUT} value={cfg.aggregation} data-prop-agg="" onChange={(e) => setCfg({ aggregation: e.target.value as BiAggregation })}>
                  {(Object.keys(BI_AGG_LABEL) as BiAggregation[]).map((a) => (
                    <option key={a} value={a} disabled={!cfg.metricField && a !== "COUNT"}>
                      {BI_AGG_LABEL[a]}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
          {widget.type === "TABLE" && allCols.length > 0 && (
            <fieldset>
              <legend className={LABEL}>Kolom Tabel</legend>
              <div className="max-h-48 space-y-1 overflow-y-auto pr-1">
                {allCols.map((c) => (
                  <label key={c.key} className="flex min-h-[36px] items-center gap-2 text-[13px] text-[#2D3B36] dark:text-[#C9D6D0]">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-[#0F4C3A]"
                      checked={colsSel.includes(c.key)}
                      onChange={(e) => setCfg({ columns: e.target.checked ? [...colsSel, c.key] : colsSel.filter((k) => k !== c.key) })}
                    />
                    {c.label}
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          {widget.type !== "TEXT" && fields.length > 0 && (
            <div data-prop-filters="">
              <p className={LABEL}>Filter Lokal Widget</p>
              <div className="space-y-2">
                {cfg.filters.map((f, i) => (
                  <div key={i} className="space-y-1.5 rounded-xl border border-[#EDF2EF] p-2 dark:border-[#1B2E27]">
                    <div className="flex gap-1.5">
                      <select className={cn(FIELD_INPUT, "h-10 text-[13px]")} value={f.field} aria-label="Kolom filter" onChange={(e) => setCfg({ filters: cfg.filters.map((x, j) => (j === i ? { ...x, field: e.target.value } : x)) })}>
                        {[...fields, ...calcs.map((c) => ({ key: c.key, label: c.label }))].map((x) => (
                          <option key={x.key} value={x.key}>
                            {x.label}
                          </option>
                        ))}
                      </select>
                      <button type="button" aria-label="Hapus filter" onClick={() => setCfg({ filters: cfg.filters.filter((_, j) => j !== i) })} className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#B91C1C] hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-500/10">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="flex gap-1.5">
                      <select className={cn(FIELD_INPUT, "h-10 w-[46%] text-[13px]")} value={f.op} aria-label="Operator filter" onChange={(e) => setCfg({ filters: cfg.filters.map((x, j) => (j === i ? { ...x, op: e.target.value as BiFilterOp } : x)) })}>
                        {OPS.map((o) => (
                          <option key={o.value} value={o.value}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                      <input className={cn(FIELD_INPUT, "h-10 text-[13px]")} value={f.value} aria-label="Nilai filter" placeholder="Nilai" onChange={(e) => setCfg({ filters: cfg.filters.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)) })} />
                    </div>
                  </div>
                ))}
                <button
                  type="button"
                  className={cn(BTN_SECONDARY, "w-full")}
                  data-prop-add-filter=""
                  onClick={() => setCfg({ filters: [...cfg.filters, { field: fields[0].key, op: "eq", value: "" }] })}
                  disabled={cfg.filters.length >= 10}
                >
                  <Plus className="h-4 w-4" /> Tambah Filter
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <label className="block">
            <span className={LABEL}>Judul Kartu</span>
            <input className={FIELD_INPUT} value={widget.title} maxLength={120} data-prop-title="" onChange={(e) => onChange({ title: e.target.value })} />
          </label>
          <label className="block">
            <span className={LABEL}>Subjudul</span>
            <input className={FIELD_INPUT} value={cfg.style.subtitle} maxLength={160} onChange={(e) => setStyle({ subtitle: e.target.value })} />
          </label>
          {widget.type === "TEXT" ? (
            <label className="block">
              <span className={LABEL}>Isi Teks / Catatan</span>
              <textarea className={cn(FIELD_INPUT, "h-40 py-2 leading-relaxed")} value={cfg.style.textContent} maxLength={4000} data-prop-text="" onChange={(e) => setStyle({ textContent: e.target.value })} />
            </label>
          ) : (
            <>
              <fieldset>
                <legend className={LABEL}>Palet Warna</legend>
                <div className="grid gap-1.5">
                  {PALETTE_OPTIONS.map((p) => (
                    <button
                      key={p.value}
                      type="button"
                      aria-pressed={cfg.style.palette === p.value}
                      data-prop-palette={p.value}
                      onClick={() => setStyle({ palette: p.value })}
                      className={cn(
                        "flex min-h-[44px] items-center justify-between rounded-xl border px-3 text-[13px] font-medium",
                        cfg.style.palette === p.value ? "border-[#0F4C3A] bg-[#EEF5F2] text-[#0F4C3A] dark:border-[#10B981] dark:bg-[#123227] dark:text-[#6EE7B7]" : "border-[#E2EAE6] text-[#2D3B36] dark:border-[#1E332B] dark:text-[#C9D6D0]"
                      )}
                    >
                      {p.label}
                      <span className="flex gap-0.5">
                        {p.swatch.map((c) => (
                          <span key={c} className="h-4 w-4 rounded" style={{ background: c }} />
                        ))}
                      </span>
                    </button>
                  ))}
                </div>
              </fieldset>
              <fieldset>
                <legend className={LABEL}>Format Angka</legend>
                <div className="grid grid-cols-3 gap-1 rounded-full bg-[#F1F5F3] p-1 dark:bg-[#13241E]">
                  {(
                    [
                      ["number", "Angka"],
                      ["currency", "Rupiah (Rp)"],
                      ["percent", "Persen (%)"],
                    ] as [BiNumberFormat, string][]
                  ).map(([v, l]) => (
                    <button
                      key={v}
                      type="button"
                      aria-pressed={cfg.style.numberFormat === v}
                      data-prop-format={v}
                      onClick={() => setStyle({ numberFormat: v })}
                      className={cn("min-h-[40px] rounded-full px-1 text-[12px] font-semibold", cfg.style.numberFormat === v ? "bg-white text-[#0F4C3A] shadow-sm dark:bg-[#0F1D19] dark:text-[#6EE7B7]" : "text-[#4A5D56] dark:text-[#9DB0A8]")}
                    >
                      {l}
                    </button>
                  ))}
                </div>
              </fieldset>
              {(
                [
                  ["showDataLabels", "Tampilkan Label Data"],
                  ["showLegend", "Tampilkan Legenda"],
                ] as const
              ).map(([k, l]) => (
                <label key={k} className="flex min-h-[44px] items-center justify-between gap-3 text-[13.5px] font-medium text-[#2D3B36] dark:text-[#C9D6D0]">
                  {l}
                  <input type="checkbox" role="switch" className="h-5 w-5 accent-[#0F4C3A]" checked={cfg.style[k]} onChange={(e) => setStyle({ [k]: e.target.checked })} data-prop-toggle={k} />
                </label>
              ))}
            </>
          )}
        </div>
      )}
    </aside>
  );
}

/* ───────────────────────── Panel Data ───────────────────────── */

export function DataPanel({
  sources,
  activeKey,
  onPickSource,
  canEditFields,
  onCreateCalc,
  onDeleteCalc,
}: {
  sources: BiSourceMeta[];
  activeKey: string | null;
  onPickSource: (key: string) => void;
  canEditFields: boolean;
  onCreateCalc: () => void;
  onDeleteCalc: (key: string) => void;
}) {
  const meta = sources.find((s) => s.key === activeKey) ?? null;
  return (
    <aside className={cn(PANEL, "print:hidden")} data-data-panel="" aria-label="Panel data">
      <p className="mb-2 flex items-center gap-2 text-[13px] font-semibold text-[#111C18] dark:text-[#F1F5F3]">
        <Database className="h-4 w-4" strokeWidth={1.75} aria-hidden /> Panel Data
      </p>
      <select className={FIELD_INPUT} value={activeKey ?? ""} onChange={(e) => onPickSource(e.target.value)} aria-label="Sumber data aktif" data-data-panel-source="">
        <option value="" disabled>
          — Pilih sumber —
        </option>
        {sources.map((s) => (
          <option key={s.key} value={s.key} disabled={s.locked}>
            {s.name}
            {s.locked ? " (terkunci)" : ""}
          </option>
        ))}
      </select>
      {meta?.locked ? (
        <p className="mt-3 flex items-center gap-2 rounded-xl bg-[#F4F8F6] px-3 py-2 text-[12.5px] text-[#4A5D56] dark:bg-[#13241E] dark:text-[#9DB0A8]">
          <Lock className="h-4 w-4" aria-hidden /> Data terbatas untuk Finance & Admin
        </p>
      ) : meta ? (
        <>
          <ul className="mt-3 max-h-72 space-y-1 overflow-y-auto pr-1" data-data-fields="">
            {meta.fields.map((f) => (
              <li key={f.key} className="flex min-h-[34px] items-center justify-between gap-2 text-[13px] text-[#2D3B36] dark:text-[#C9D6D0]">
                <span className="truncate">{f.label}</span>
                <TypeBadge kind={f.dataType} />
              </li>
            ))}
            {meta.calculatedFields.map((c) => (
              <li key={c.key} className="flex min-h-[34px] items-center justify-between gap-2 text-[13px] text-[#2D3B36] dark:text-[#C9D6D0]" data-calc-field={c.key}>
                <span className="min-w-0 truncate" title={c.expression}>
                  ƒ {c.label}
                </span>
                <span className="flex shrink-0 items-center gap-1">
                  <TypeBadge kind="calc" />
                  {canEditFields && (
                    <button type="button" aria-label={`Hapus metrik ${c.label}`} onClick={() => onDeleteCalc(c.key)} className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#4A5D56] hover:bg-rose-50 hover:text-[#B91C1C] dark:text-[#9DB0A8] dark:hover:bg-rose-500/10">
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </span>
              </li>
            ))}
          </ul>
          {canEditFields && (
            <button type="button" className={cn(BTN_SECONDARY, "mt-3 w-full")} onClick={onCreateCalc} data-create-calc="">
              <Calculator className="h-4 w-4" strokeWidth={1.75} /> Buat Metrik Rumus
            </button>
          )}
        </>
      ) : (
        <p className="mt-3 text-[12.5px] text-[#4A5D56] dark:text-[#9DB0A8]">Pilih sumber data untuk melihat kolomnya.</p>
      )}
    </aside>
  );
}

/* ───────────────────────── Modal Metrik Rumus ───────────────────────── */

export function CalcFieldDialog({
  open,
  meta,
  sampleRows,
  onClose,
  onSave,
}: {
  open: boolean;
  meta: BiSourceMeta | null;
  sampleRows: BiRow[];
  onClose: () => void;
  onSave: (calc: BiCalculatedField) => Promise<string | null>;
}) {
  const [label, setLabel] = useState("");
  const [format, setFormat] = useState<BiNumberFormat>("number");
  const [expr, setExpr] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fields = meta?.fields ?? [];
  const known = useMemo(() => [...(meta?.fields ?? []).map((f) => f.key), ...(meta?.calculatedFields ?? []).map((c) => c.key)], [meta]);
  const rows = sampleRows.slice(0, 3);
  const preview = expr.trim() ? previewCalculatedField(expr, rows, known) : null;

  function insert(token: string) {
    setExpr((e) => (e && !/[\s(]$/.test(e) ? `${e} ${token}` : `${e}${token}`));
  }

  async function save() {
    if (!meta) return;
    if (!label.trim()) return setError("Nama metrik wajib diisi.");
    if (!preview || !preview.ok) return setError(preview && !preview.ok ? preview.error : "Rumus masih kosong.");
    setSaving(true);
    setError(null);
    const key = makeFieldKey(label, known);
    const err = await onSave({ id: key, key, label: label.trim(), expression: expr.trim(), format });
    setSaving(false);
    if (err) return setError(err);
    setLabel("");
    setExpr("");
    setFormat("number");
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="max-h-[90dvh] max-w-lg overflow-y-auto" data-calc-dialog="">
        <DialogHeader>
          <DialogTitle>Buat Metrik Rumus</DialogTitle>
          <DialogDescription>Rumus dihitung aman per baris (tanpa eval). Contoh: nilai - biaya, ROUND(nominal * 0.15, 0), IF(status == &quot;Deal&quot;, 1, 0).</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-[1fr_150px]">
            <label className="block">
              <span className={LABEL}>Nama Metrik</span>
              <input className={cn(FIELD_INPUT, "text-base")} value={label} maxLength={60} onChange={(e) => setLabel(e.target.value)} placeholder="mis. Margin" data-calc-name="" />
            </label>
            <label className="block">
              <span className={LABEL}>Format Output</span>
              <select className={cn(FIELD_INPUT, "text-base")} value={format} onChange={(e) => setFormat(e.target.value as BiNumberFormat)} data-calc-format="">
                <option value="number">Angka</option>
                <option value="currency">Rupiah (Rp)</option>
                <option value="percent">Persen (%)</option>
              </select>
            </label>
          </div>
          <div>
            <p className={LABEL}>Kolom (klik untuk menyisipkan)</p>
            <div className="flex flex-wrap gap-1.5">
              {fields.map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => insert(f.key)}
                  data-calc-chip={f.key}
                  className={cn(
                    "min-h-[36px] rounded-full border px-3 text-[12.5px] font-medium",
                    f.dataType === "number" ? "border-[#0F4C3A]/30 bg-[#EEF5F2] text-[#0F4C3A] dark:border-[#10B981]/40 dark:bg-[#123227] dark:text-[#6EE7B7]" : "border-[#E2EAE6] text-[#4A5D56] dark:border-[#1E332B] dark:text-[#9DB0A8]"
                  )}
                >
                  {f.label}
                </button>
              ))}
              {["+", "-", "*", "/", "(", ")", "ROUND(", "ABS(", "IF("].map((t) => (
                <button key={t} type="button" onClick={() => insert(t)} className="min-h-[36px] min-w-[36px] rounded-full border border-[#E2EAE6] px-2.5 font-mono text-[12.5px] text-[#2D3B36] dark:border-[#1E332B] dark:text-[#C9D6D0]">
                  {t}
                </button>
              ))}
            </div>
          </div>
          <label className="block">
            <span className={LABEL}>Rumus</span>
            <textarea className={cn(FIELD_INPUT, "h-20 py-2 font-mono text-base")} value={expr} maxLength={500} onChange={(e) => setExpr(e.target.value)} placeholder="nilai - biaya" data-calc-expr="" spellCheck={false} />
          </label>
          <div data-calc-preview="">
            <p className={LABEL}>Pratinjau 3 baris pertama</p>
            {preview && !preview.ok ? (
              <p className="rounded-xl bg-rose-50 px-3 py-2 text-[13px] text-rose-700 dark:bg-rose-500/10 dark:text-rose-300" role="alert" data-calc-error="">
                {preview.error}
              </p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-[#E2EAE6] dark:border-[#1E332B]">
                <table className="w-full text-[12.5px]">
                  <tbody>
                    {rows.map((r, i) => (
                      <tr key={i} className="border-t border-[#EDF2EF] first:border-t-0 dark:border-[#1B2E27]">
                        <td className="px-3 py-1.5 text-[#4A5D56] dark:text-[#9DB0A8]">Baris {i + 1}</td>
                        <td className="px-3 py-1.5 text-right font-semibold tabular-nums text-[#111C18] dark:text-[#F1F5F3]" data-calc-preview-value={preview?.ok ? preview.values[i] : ""}>
                          {preview?.ok ? formatBiNumber(preview.values[i], format) : "—"}
                        </td>
                      </tr>
                    ))}
                    {rows.length === 0 && (
                      <tr>
                        <td className="px-3 py-2 text-[#4A5D56] dark:text-[#9DB0A8]">Belum ada baris data untuk pratinjau.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          {error && (
            <p className="rounded-xl bg-rose-50 px-3 py-2 text-[13px] text-rose-700 dark:bg-rose-500/10 dark:text-rose-300" role="alert">
              {error}
            </p>
          )}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" className={BTN_SECONDARY} onClick={onClose} disabled={saving}>
              Batal
            </button>
            <button type="button" className={BTN_PRIMARY} onClick={save} disabled={saving} data-calc-save="">
              {saving ? "Menyimpan…" : "Simpan Metrik"}
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/* ───────────────────────── Modal Sumber Data ───────────────────────── */

export function SourceDialog({
  open,
  sources,
  onClose,
  onPick,
  onUploaded,
}: {
  open: boolean;
  sources: BiSourceMeta[];
  onClose: () => void;
  onPick: (key: string) => void;
  onUploaded: (key: string) => void;
}) {
  const [tab, setTab] = useState<"live" | "sheet" | "csv">("live");
  const [name, setName] = useState("");
  const [csv, setCsv] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ fields: BiField[]; count: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const live = sources.filter((s) => s.type !== "CSV_UPLOAD" && s.type !== "LIVE_SHEET");
  const uploaded = sources.filter((s) => s.type === "CSV_UPLOAD");
  const sheets = sources.filter((s) => s.type === "LIVE_SHEET");
  const sheetGroups = useMemo(() => {
    const m = new Map<string, BiSourceMeta[]>();
    for (const s of sheets) m.set(s.group ?? "Lembar Kerja", [...(m.get(s.group ?? "Lembar Kerja") ?? []), s]);
    return [...m.entries()];
  }, [sheets]);

  async function onFile(file: File | undefined) {
    setError(null);
    setPreview(null);
    setCsv(null);
    if (!file) return;
    if (file.size > 2_000_000) return setError("File CSV terlalu besar (maks. ±2 MB).");
    const text = await file.text();
    try {
      const parsed = parseCsvDataset(text, BI_CSV_MAX_ROWS);
      setCsv(text);
      setPreview({ fields: parsed.fields, count: parsed.rows.length });
      if (!name.trim()) setName(file.name.replace(/\.csv$/i, "").slice(0, 80));
    } catch (e) {
      setError(e instanceof Error ? e.message : "CSV tidak valid.");
    }
  }

  async function upload() {
    if (!csv || !name.trim()) return setError("Pilih file CSV dan isi nama sumber data.");
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/studio-data/sources", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: name.trim(), csv }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return setError(data.error ?? "Gagal mengunggah CSV.");
      setCsv(null);
      setPreview(null);
      setName("");
      onUploaded(data.key);
    } catch {
      setError("Koneksi bermasalah saat mengunggah.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="max-h-[90dvh] max-w-lg overflow-y-auto" data-source-dialog="">
        <DialogHeader>
          <DialogTitle>Tambah Sumber Data</DialogTitle>
          <DialogDescription>Pilih data live dari Hub, tab Lembar Kerja, atau unggah CSV (maks. {BI_CSV_MAX_ROWS.toLocaleString("id-ID")} baris).</DialogDescription>
        </DialogHeader>
        <div className="mb-3 grid grid-cols-3 gap-1 rounded-full bg-[#F1F5F3] p-1 dark:bg-[#13241E]" role="tablist">
          {(
            [
              ["live", "Live Database"],
              ["sheet", "Lembar Kerja"],
              ["csv", "Unggah CSV"],
            ] as const
          ).map(([t, l]) => (
            <button key={t} type="button" role="tab" aria-selected={tab === t} data-source-tab={t} onClick={() => setTab(t)} className={cn("min-h-[40px] rounded-full text-[13px] font-semibold", tab === t ? "bg-white text-[#0F4C3A] shadow-sm dark:bg-[#0F1D19] dark:text-[#6EE7B7]" : "text-[#4A5D56] dark:text-[#9DB0A8]")}>
              {l}
            </button>
          ))}
        </div>
        {tab === "sheet" ? (
          <div className="space-y-4" data-source-sheets="">
            {sheetGroups.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-[#B9CCC3] px-4 py-5 text-center text-[13px] leading-relaxed text-[#4A5D56] dark:border-[#2A4238] dark:text-[#9DB0A8]" data-source-sheets-empty="">
                Belum ada Lembar Kerja yang bisa Anda akses.{" "}
                <Link href="/lembar-kerja" className="font-semibold text-[#0F4C3A] underline-offset-2 hover:underline dark:text-[#6EE7B7]">
                  Buat Lembar Kerja
                </Link>
              </p>
            ) : (
              sheetGroups.map(([group, items]) => (
                <div key={group}>
                  <p className="mb-1.5 flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-wide text-[#4A5D56] dark:text-[#9DB0A8]">
                    <Table2 className="h-3.5 w-3.5" aria-hidden /> {group}
                  </p>
                  <div className="space-y-2">
                    {items.map((s) => (
                      <button
                        key={s.key}
                        type="button"
                        data-source-option={s.key}
                        onClick={() => onPick(s.key)}
                        className="flex min-h-[56px] w-full items-center justify-between gap-3 rounded-2xl border border-[#E2EAE6] px-4 text-left hover:border-[#0F4C3A]/40 dark:border-[#1E332B]"
                      >
                        <span className="min-w-0">
                          <span className="block truncate text-[14px] font-semibold text-[#111C18] dark:text-[#F1F5F3]">{s.name.split(" › ").slice(1).join(" › ") || s.name}</span>
                          <span className="block text-[12px] tabular-nums text-[#4A5D56] dark:text-[#9DB0A8]">
                            {s.rowCount.toLocaleString("id-ID")} baris · {s.fields.length} kolom · selalu terbaru
                          </span>
                        </span>
                        <Table2 className="h-4 w-4 shrink-0 text-[#0F4C3A] dark:text-[#6EE7B7]" aria-hidden />
                      </button>
                    ))}
                  </div>
                </div>
              ))
            )}
            <p className="text-[12px] leading-relaxed text-[#4A5D56] dark:text-[#9DB0A8]">Baris 1 dibaca sebagai judul kolom; data diambil dari baris 2 sampai baris kosong pertama, sesuai hasil rumus terbaru.</p>
          </div>
        ) : tab === "live" ? (
          <div className="space-y-2">
            {[...live, ...uploaded].map((s) => (
              <button
                key={s.key}
                type="button"
                disabled={s.locked}
                data-source-option={s.key}
                onClick={() => onPick(s.key)}
                className="flex min-h-[56px] w-full items-center justify-between gap-3 rounded-2xl border border-[#E2EAE6] px-4 text-left hover:border-[#0F4C3A]/40 disabled:cursor-not-allowed disabled:opacity-70 dark:border-[#1E332B]"
              >
                <span>
                  <span className="block text-[14px] font-semibold text-[#111C18] dark:text-[#F1F5F3]">{s.name}</span>
                  <span className="block text-[12px] text-[#4A5D56] dark:text-[#9DB0A8]">
                    {s.locked ? "Data terbatas untuk Finance & Admin" : s.type === "CSV_UPLOAD" ? `${s.rowCount.toLocaleString("id-ID")} baris · ${s.fields.length} kolom` : `${s.fields.length} kolom · selalu terbaru`}
                  </span>
                </span>
                {s.locked ? <Lock className="h-4 w-4 text-[#4A5D56] dark:text-[#9DB0A8]" aria-hidden /> : <Database className="h-4 w-4 text-[#0F4C3A] dark:text-[#6EE7B7]" aria-hidden />}
              </button>
            ))}
          </div>
        ) : (
          <div className="space-y-3">
            <label className="block">
              <span className={LABEL}>Nama Sumber Data</span>
              <input className={cn(FIELD_INPUT, "text-base")} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder="mis. Riset Harga Kompetitor" data-csv-name="" />
            </label>
            <label className="flex min-h-[88px] cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border border-dashed border-[#B9CCC3] bg-[#F8FAF9] px-4 text-center text-[13px] text-[#2D3B36] hover:border-[#0F4C3A] dark:border-[#2A4238] dark:bg-[#0B1714] dark:text-[#C9D6D0]">
              <FileUp className="h-5 w-5" strokeWidth={1.75} aria-hidden />
              Pilih file .csv (koma atau titik koma)
              <input type="file" accept=".csv,text/csv" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} data-csv-file="" />
            </label>
            {preview && (
              <div className="rounded-xl border border-[#E2EAE6] p-3 text-[12.5px] dark:border-[#1E332B]" data-csv-preview="">
                <p className="mb-2 font-semibold text-[#111C18] tabular-nums dark:text-[#F1F5F3]">
                  {preview.count.toLocaleString("id-ID")} baris · {preview.fields.length} kolom terdeteksi
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {preview.fields.map((f) => (
                    <span key={f.key} className="inline-flex items-center gap-1 rounded-full border border-[#E2EAE6] px-2 py-1 text-[#2D3B36] dark:border-[#1E332B] dark:text-[#C9D6D0]">
                      {f.label} <TypeBadge kind={f.dataType} />
                    </span>
                  ))}
                </div>
              </div>
            )}
            {error && (
              <p className="rounded-xl bg-rose-50 px-3 py-2 text-[13px] text-rose-700 dark:bg-rose-500/10 dark:text-rose-300" role="alert" data-csv-error="">
                {error}
              </p>
            )}
            <button type="button" className={cn(BTN_PRIMARY, "w-full")} onClick={upload} disabled={busy || !csv} data-csv-upload="">
              {busy ? "Mengunggah…" : "Simpan Sumber Data"}
            </button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
