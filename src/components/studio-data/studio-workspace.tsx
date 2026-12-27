"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  ChevronDown,
  Copy,
  Database,
  Eye,
  FileDown,
  Loader2,
  PanelRightClose,
  PanelRightOpen,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { KaryaLogo } from "@/components/shared/karya-logo";
import {
  BI_COL_SPANS,
  BI_DATE_PRESET_LABEL,
  BI_EMPTY_LABEL,
  BI_WIDGET_LABEL,
  applyCalculatedFields,
  computeWidgetData,
  defaultWidgetConfig,
  presetRange,
  type BiCalculatedField,
  type BiCrossFilter,
  type BiDatePreset,
  type BiDateRange,
  type BiField,
  type BiPageFilter,
  type BiRow,
  type BiWidgetType,
} from "@/lib/bi-engine";
import type { BiSourceMeta } from "@/lib/bi-connectors";
import type { StudioPage, StudioReport, StudioWidget } from "@/lib/studio-reports";
import { StudioWidgetBody, type WidgetDataState } from "@/components/studio-data/studio-widget";
import { BTN_PRIMARY, BTN_SECONDARY, CalcFieldDialog, DataPanel, FIELD_INPUT, PropertiesPanel, SourceDialog } from "@/components/studio-data/studio-panels";

type CacheEntry =
  | { status: "loading" }
  | { status: "ok"; meta: BiSourceMeta; rows: BiRow[] }
  | { status: "locked"; message: string }
  | { status: "error"; message: string };

type SaveState = "saved" | "dirty" | "saving" | "error";

const WIDTH_LABEL: Record<number, string> = { 3: "1/4", 4: "1/3", 6: "1/2", 8: "2/3", 12: "Penuh" };
const COL_CLASS: Record<number, string> = {
  3: "col-span-12 sm:col-span-6 xl:col-span-3 print:col-span-3",
  4: "col-span-12 sm:col-span-6 xl:col-span-4 print:col-span-4",
  6: "col-span-12 lg:col-span-6 print:col-span-6",
  8: "col-span-12 xl:col-span-8 print:col-span-8",
  12: "col-span-12",
};
/** Mode Edit: kanvas lebih sempit karena 2 panel samping, jadi kolom sempit baru diterapkan di layar 2xl. */
const COL_CLASS_EDIT: Record<number, string> = {
  3: "col-span-12 2xl:col-span-3",
  4: "col-span-12 2xl:col-span-4",
  6: "col-span-12 2xl:col-span-6",
  8: "col-span-12 2xl:col-span-8",
  12: "col-span-12",
};
const DEFAULT_SPAN: Record<BiWidgetType, number> = { SCORECARD: 3, BAR: 6, LINE: 6, DONUT: 6, TABLE: 12, TEXT: 6 };
const LIVE_KEYS = new Set(["LIVE_PROSPECTS", "LIVE_TASKS", "LIVE_FINANCE"]);
/** Dropdown filter: lebar penuh di mobile (grid 2 kolom), teks terpotong rapi bila sangat panjang. */
const FILTER_SELECT =
  "h-11 w-full min-w-0 truncate rounded-xl border border-[#E2EAE6] bg-[#F8FAF9] px-3 text-[14px] text-[#1F2A27] outline-none focus:border-[#15634D] focus:ring-2 focus:ring-[#0F4C3A]/20 lg:bg-white dark:border-[#1E332B] dark:bg-[#0B1714] dark:text-[#E6EEEA]";
const ICON_BTN =
  "inline-flex h-11 w-11 items-center justify-center rounded-xl text-[#2D3B36] hover:bg-black/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/30 disabled:opacity-40 sm:h-9 sm:w-9 dark:text-[#C9D6D0] dark:hover:bg-white/[0.06]";

const newId = () => `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
const fmtDay = (ymd: string) => new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${ymd}T00:00:00Z`));
const cellText = (v: BiRow[string] | undefined) => (v === null || v === undefined || v === "" ? BI_EMPTY_LABEL : String(v));

export function StudioWorkspace({
  initialReport,
  canEdit,
  initialMode,
}: {
  initialReport: StudioReport;
  canEdit: boolean;
  initialMode: "view" | "edit";
}) {
  const [report, setReport] = useState<StudioReport>(initialReport);
  const [mode, setMode] = useState<"view" | "edit">(canEdit ? initialMode : "view");
  const [pageIdx, setPageIdx] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [sources, setSources] = useState<BiSourceMeta[]>([]);
  const [cache, setCache] = useState<Record<string, CacheEntry>>({});
  const [preset, setPreset] = useState<BiDatePreset>("ALL");
  const [range, setRange] = useState<BiDateRange>({ from: null, to: null });
  const [pageFilter, setPageFilter] = useState<BiPageFilter | null>(null);
  const [pageFilterField, setPageFilterField] = useState<string>("");
  const [cross, setCross] = useState<BiCrossFilter | null>(null);
  const [dataOpen, setDataOpen] = useState(true);
  const [dataKey, setDataKey] = useState<string | null>(null);
  const [sourceOpen, setSourceOpen] = useState(false);
  const [calcOpen, setCalcOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [deletePageOpen, setDeletePageOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [printedAt, setPrintedAt] = useState<string>("");
  const inflight = useRef(new Set<string>());

  const edit = mode === "edit" && canEdit;
  const page: StudioPage = report.pages[Math.min(pageIdx, report.pages.length - 1)];
  const selected = edit ? page.widgets.find((w) => w.id === selectedId) ?? null : null;

  /* ── Data ── */
  const loadSources = useCallback(async () => {
    try {
      const res = await fetch("/api/studio-data/sources", { cache: "no-store" });
      if (res.ok) setSources((await res.json()).sources);
    } catch {
      /* daftar sumber opsional untuk Mode Lihat */
    }
  }, []);

  const loadSource = useCallback(async (key: string, force = false) => {
    if (inflight.current.has(key)) return;
    inflight.current.add(key);
    if (!force) setCache((c) => ({ ...c, [key]: { status: "loading" } }));
    try {
      const res = await fetch(`/api/studio-data/sources/${encodeURIComponent(key)}/data`, { cache: "no-store" });
      const body = await res.json().catch(() => ({}));
      let entry: CacheEntry;
      if (res.status === 403 && body.locked) entry = { status: "locked", message: body.error ?? "Data terbatas untuk Finance & Admin" };
      else if (!res.ok) entry = { status: "error", message: body.error ?? "Data gagal dimuat." };
      else {
        const meta = body.source as BiSourceMeta;
        entry = { status: "ok", meta, rows: applyCalculatedFields(body.rows as BiRow[], meta.fields, meta.calculatedFields) };
      }
      setCache((c) => ({ ...c, [key]: entry }));
    } catch {
      if (!force) setCache((c) => ({ ...c, [key]: { status: "error", message: "Koneksi bermasalah saat memuat data." } }));
    } finally {
      inflight.current.delete(key);
    }
  }, []);

  useEffect(() => {
    void loadSources();
  }, [loadSources]);

  const neededKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const w of page.widgets) if (w.type !== "TEXT" && w.config.dataSourceKey) keys.add(w.config.dataSourceKey);
    if (edit && dataKey) keys.add(dataKey);
    return [...keys];
  }, [page.widgets, edit, dataKey]);

  useEffect(() => {
    for (const k of neededKeys) if (!cache[k]) void loadSource(k);
  }, [neededKeys, cache, loadSource]);

  // Data live (termasuk tab Lembar Kerja) diperbarui otomatis tiap 60 detik selama tab terlihat
  // dan saat jendela kembali difokuskan, jadi Lembar Kerja yang dipulihkan dari Sampah langsung tersinkron lagi.
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState !== "visible") return;
      for (const k of neededKeys) if (LIVE_KEYS.has(k) || k.startsWith("SHEET:")) void loadSource(k, true);
    };
    const t = window.setInterval(refresh, 60_000);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(t);
      window.removeEventListener("focus", refresh);
    };
  }, [neededKeys, loadSource]);

  useEffect(() => {
    if (!dataKey && neededKeys.length) setDataKey(neededKeys[0]);
  }, [dataKey, neededKeys]);

  useEffect(() => {
    if (selected?.config.dataSourceKey) setDataKey(selected.config.dataSourceKey);
  }, [selected?.config.dataSourceKey]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (!(edit && saveState === "dirty")) return;
    const h = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [edit, saveState]);

  useEffect(() => {
    const stamp = () =>
      setPrintedAt(new Intl.DateTimeFormat("id-ID", { dateStyle: "long", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(new Date()) + " WIB");
    stamp();
    window.addEventListener("beforeprint", stamp);
    return () => window.removeEventListener("beforeprint", stamp);
  }, []);

  /* ── Filter halaman ── */
  const pageMetas = useMemo(() => {
    const out: { meta: BiSourceMeta; rows: BiRow[] }[] = [];
    for (const k of neededKeys) {
      const e = cache[k];
      if (e?.status === "ok") out.push({ meta: e.meta, rows: e.rows });
    }
    return out;
  }, [neededKeys, cache]);

  const categoryFields = useMemo(() => {
    const map = new Map<string, string>();
    for (const { meta } of pageMetas) for (const f of meta.fields) if (f.dataType === "string" && !map.has(f.key)) map.set(f.key, f.label);
    return [...map.entries()].map(([key, label]) => ({ key, label }));
  }, [pageMetas]);

  const categoryValues = useMemo(() => {
    if (!pageFilterField) return [];
    const set = new Set<string>();
    for (const { meta, rows } of pageMetas) if (meta.fields.some((f) => f.key === pageFilterField)) for (const r of rows) set.add(cellText(r[pageFilterField]));
    return [...set].sort((a, b) => a.localeCompare(b, "id")).slice(0, 200);
  }, [pageFilterField, pageMetas]);

  function resetFilters() {
    setCross(null);
    setPageFilter(null);
    setPageFilterField("");
    setPreset("ALL");
    setRange({ from: null, to: null });
  }

  function choosePreset(p: BiDatePreset) {
    setPreset(p);
    if (p !== "CUSTOM") setRange(presetRange(p));
  }

  function goPage(i: number) {
    setPageIdx(i);
    setSelectedId(null);
    setCross(null);
    setPageFilter(null);
    setPageFilterField("");
  }

  /* ── Data per widget ── */
  const widgetStates = useMemo(() => {
    const out: Record<string, WidgetDataState> = {};
    for (const w of page.widgets) {
      if (w.type === "TEXT") continue;
      const key = w.config.dataSourceKey;
      if (!key) {
        out[w.id] = { status: "empty", message: edit ? "Pilih Sumber Data di panel Setup." : "Komponen belum dihubungkan ke data." };
        continue;
      }
      const e = cache[key];
      if (!e || e.status === "loading") out[w.id] = { status: "loading" };
      else if (e.status === "locked") out[w.id] = { status: "locked", message: e.message };
      else if (e.status === "error") out[w.id] = { status: "error", message: e.message };
      else {
        const calcFields: BiField[] = e.meta.calculatedFields.map((c) => ({ key: c.key, label: c.label, dataType: "number" }));
        const fields = [...e.meta.fields, ...calcFields];
        const data = computeWidgetData(e.rows, w.config, {
          type: w.type,
          fields,
          dateField: e.meta.dateField,
          dateRange: range,
          pageFilter,
          crossFilter: cross,
          widgetId: w.id,
        });
        out[w.id] = { status: "ok", data, fields: e.meta.fields, calcs: e.meta.calculatedFields };
      }
    }
    return out;
  }, [page.widgets, cache, range, pageFilter, cross, edit]);

  function handleCross(w: StudioWidget, value: string) {
    const dim = w.config.dimensionField;
    if (!dim || !value) return;
    if (cross && cross.widgetId === w.id && cross.value === value) return setCross(null);
    const e = w.config.dataSourceKey ? cache[w.config.dataSourceKey] : undefined;
    const label = e?.status === "ok" ? e.meta.fields.find((f) => f.key === dim)?.label ?? dim : dim;
    setCross({ widgetId: w.id, field: dim, fieldLabel: label, value });
  }

  /* ── Mutasi laporan ── */
  function mutate(fn: (r: StudioReport) => StudioReport) {
    setReport((r) => fn(r));
    setSaveState("dirty");
    setSaveError(null);
  }
  const mutatePage = (fn: (p: StudioPage) => StudioPage) =>
    mutate((r) => ({ ...r, pages: r.pages.map((p, i) => (i === pageIdx ? fn(p) : p)) }));
  const updateWidget = (id: string, patch: Partial<StudioWidget>) =>
    mutatePage((p) => ({ ...p, widgets: p.widgets.map((w) => (w.id === id ? { ...w, ...patch } : w)) }));

  function addWidget(type: BiWidgetType) {
    const key = dataKey ?? neededKeys[0] ?? sources.find((s) => !s.locked)?.key ?? "LIVE_PROSPECTS";
    const w: StudioWidget = {
      id: newId(),
      type,
      title: BI_WIDGET_LABEL[type],
      colSpan: DEFAULT_SPAN[type],
      order: page.widgets.length,
      config: defaultWidgetConfig({ dataSourceKey: type === "TEXT" ? null : key }),
    };
    mutatePage((p) => ({ ...p, widgets: [...p.widgets, w] }));
    setSelectedId(w.id);
    setAddOpen(false);
  }

  function moveWidget(id: string, dir: -1 | 1) {
    mutatePage((p) => {
      const i = p.widgets.findIndex((w) => w.id === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= p.widgets.length) return p;
      const next = [...p.widgets];
      [next[i], next[j]] = [next[j], next[i]];
      return { ...p, widgets: next };
    });
  }

  function duplicateWidget(id: string) {
    const src = page.widgets.find((w) => w.id === id);
    if (!src) return;
    const copy: StudioWidget = { ...src, id: newId(), title: `${src.title} (salinan)`, config: JSON.parse(JSON.stringify(src.config)) };
    mutatePage((p) => {
      const i = p.widgets.findIndex((w) => w.id === id);
      const next = [...p.widgets];
      next.splice(i + 1, 0, copy);
      return { ...p, widgets: next };
    });
    setSelectedId(copy.id);
  }

  function deleteWidget(id: string) {
    mutatePage((p) => ({ ...p, widgets: p.widgets.filter((w) => w.id !== id) }));
    if (selectedId === id) setSelectedId(null);
    if (cross?.widgetId === id) setCross(null);
  }

  function addPage() {
    const n = report.pages.length;
    if (n >= 20) return;
    mutate((r) => ({ ...r, pages: [...r.pages, { id: newId(), title: `Halaman ${n + 1}`, order: n, widgets: [] }] }));
    goPage(n);
  }

  function deletePage() {
    if (report.pages.length <= 1) return;
    mutate((r) => ({ ...r, pages: r.pages.filter((_, i) => i !== pageIdx) }));
    goPage(Math.max(0, pageIdx - 1));
    setDeletePageOpen(false);
  }

  async function save() {
    setSaveState("saving");
    setSaveError(null);
    try {
      const res = await fetch(`/api/studio-data/reports/${report.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: report.title.trim() || "Laporan Tanpa Judul",
          description: report.description,
          layoutMode: report.layoutMode,
          pages: report.pages.map((p) => ({
            title: p.title.trim() || "Halaman",
            widgets: p.widgets.map((w) => ({ type: w.type, title: w.title.trim(), colSpan: w.colSpan, config: w.config })),
          })),
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setSaveState("error");
        setSaveError(body.error ?? "Gagal menyimpan laporan.");
        return;
      }
      setSaveState("saved");
      setReport((r) => ({ ...r, updatedAt: body.report?.updatedAt ?? r.updatedAt }));
    } catch {
      setSaveState("error");
      setSaveError("Koneksi bermasalah saat menyimpan.");
    }
  }

  async function saveCalcFields(key: string, calcs: BiCalculatedField[]): Promise<string | null> {
    try {
      const res = await fetch(`/api/studio-data/sources/${encodeURIComponent(key)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ calculatedFields: calcs }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) return body.error ?? "Gagal menyimpan metrik.";
      await Promise.all([loadSources(), loadSource(key, true)]);
      return null;
    } catch {
      return "Koneksi bermasalah saat menyimpan metrik.";
    }
  }

  function pickSource(key: string) {
    setSourceOpen(false);
    setDataKey(key);
    if (selected && selected.type !== "TEXT") updateWidget(selected.id, { config: { ...selected.config, dataSourceKey: key, dimensionField: null, metricField: null, filters: [], columns: [] } });
    setToast("Sumber data siap dipakai.");
  }

  const dataMeta = sources.find((s) => s.key === dataKey) ?? (dataKey && cache[dataKey]?.status === "ok" ? (cache[dataKey] as { meta: BiSourceMeta }).meta : null);
  const dataEntry = dataKey ? cache[dataKey] : undefined;
  const selectedMeta = selected?.config.dataSourceKey ? sources.find((s) => s.key === selected.config.dataSourceKey) ?? null : null;

  const rangeText =
    preset === "ALL" || (!range.from && !range.to)
      ? "Semua Waktu"
      : preset !== "CUSTOM"
        ? `${BI_DATE_PRESET_LABEL[preset]} (${range.from ? fmtDay(range.from) : "…"} – ${range.to ? fmtDay(range.to) : "…"})`
        : `${range.from ? fmtDay(range.from) : "…"} – ${range.to ? fmtDay(range.to) : "…"}`;
  const pageFilterLabel = pageFilter ? `${categoryFields.find((f) => f.key === pageFilter.field)?.label ?? pageFilter.field} = ${pageFilter.value}` : null;
  const filtersActive = !!cross || !!pageFilter || preset !== "ALL";

  const saveLabel = saveState === "saving" ? "Menyimpan…" : saveState === "dirty" ? "Belum disimpan" : saveState === "error" ? "Gagal disimpan" : "Tersimpan";

  return (
    <div className="space-y-4" data-studio-root="" data-studio-mode={edit ? "edit" : "view"}>
      {/* ── Kartu kontrol terpadu: judul & aksi, mode, tab halaman, kontrol edit, filter ── */}
      <div className="rounded-2xl border border-[#E2EAE6] bg-white p-3 sm:p-4 print:hidden dark:border-[#1E332B] dark:bg-[#0F1D19]" data-studio-toolbar="" data-tour="studio-toolbar">
        {/* Baris 1: kembali + judul (+ status simpan) | mode (desktop) + Ekspor PDF */}
        <div className="flex flex-wrap items-center gap-2 lg:flex-nowrap">
          <Link href="/studio-data" className={cn(ICON_BTN, "order-1 h-10 w-10 shrink-0 sm:h-11 sm:w-11")} aria-label="Kembali ke daftar laporan" data-studio-back="">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div className="order-2 min-w-0 flex-1">
            {edit ? (
              <input
                value={report.title}
                maxLength={120}
                onChange={(e) => mutate((r) => ({ ...r, title: e.target.value }))}
                aria-label="Judul laporan"
                data-studio-title-input=""
                className="h-10 w-full min-w-0 truncate rounded-xl border border-transparent bg-transparent px-1.5 font-heading text-[16px] font-semibold text-[#111C18] outline-none hover:border-[#E2EAE6] focus:border-[#15634D] lg:h-11 lg:px-2 lg:text-[18px] lg:font-bold dark:text-[#F1F5F3] dark:hover:border-[#1E332B]"
              />
            ) : (
              <h1 className="truncate px-1.5 font-heading text-[16px] font-semibold text-[#111C18] lg:px-2 lg:text-[18px] lg:font-bold dark:text-[#F1F5F3]" data-studio-title="">
                {report.title}
              </h1>
            )}
            {edit && (
              <p
                className={cn(
                  "flex items-center gap-1.5 px-1.5 text-[12px] font-medium leading-4 lg:px-2",
                  saveState === "error" ? "text-rose-700 dark:text-rose-300" : saveState === "dirty" ? "text-[#92400E] dark:text-[#FBBF24]" : "text-[#4A5D56] dark:text-[#9DB0A8]"
                )}
                data-studio-save-state={saveState}
                role="status"
              >
                <span
                  aria-hidden
                  className={cn(
                    "h-1.5 w-1.5 shrink-0 rounded-full",
                    saveState === "error" ? "bg-rose-600" : saveState === "dirty" ? "bg-[#D97706]" : saveState === "saving" ? "bg-[#15634D]/50" : "bg-[#15634D] dark:bg-[#34D399]"
                  )}
                />
                {saveLabel}
              </p>
            )}
          </div>
          {canEdit && (
            <div
              className="order-4 grid w-full grid-cols-2 rounded-full border border-[#E2EAE6] bg-[#F1F5F3] p-1 lg:order-3 lg:inline-grid lg:w-auto dark:border-[#1E332B] dark:bg-[#13241E]"
              role="group"
              aria-label="Mode laporan"
              data-studio-mode-toggle="" data-tour="studio-mode"
            >
              {(
                [
                  ["view", "Mode Lihat", Eye],
                  ["edit", "Mode Edit", Pencil],
                ] as const
              ).map(([m, l, Icon]) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={mode === m}
                  data-mode-option={m}
                  onClick={() => {
                    setMode(m);
                    setSelectedId(null);
                    setCross(null);
                  }}
                  className={cn(
                    "inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full px-4 text-[13.5px] transition-colors lg:min-h-[40px]",
                    mode === m
                      ? "bg-white font-semibold text-[#0F4C3A] shadow-sm dark:bg-[#0F1D19] dark:text-[#6EE7B7]"
                      : "font-medium text-[#4A5D56] hover:text-[#0F4C3A] dark:text-[#9DB0A8] dark:hover:text-[#E6EEEA]"
                  )}
                >
                  <Icon className="h-4 w-4" strokeWidth={1.75} aria-hidden /> {l}
                </button>
              ))}
            </div>
          )}
          <button
            type="button"
            className="order-3 inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-full border border-[#E2EAE6] bg-white px-3 text-[13.5px] font-medium text-[#1F2A27] transition-colors hover:border-[#0F4C3A]/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/30 sm:min-h-[44px] sm:px-4 lg:order-4 dark:border-[#1E332B] dark:bg-[#0F1D19] dark:text-[#E6EEEA]"
            onClick={() => window.print()}
            aria-label="Ekspor PDF"
            data-studio-print="" data-tour="studio-print"
          >
            <FileDown className="h-4 w-4" strokeWidth={1.75} aria-hidden />
            <span className="sm:hidden">PDF</span>
            <span className="hidden sm:inline">Ekspor PDF</span>
          </button>
        </div>

        {/* Baris 2: tab halaman (1 baris, geser horizontal) | kontrol Mode Edit */}
        <div className="mt-2.5 flex flex-col gap-2.5 lg:mt-3 lg:border-t lg:border-[#EDF2EF] lg:pt-3 2xl:flex-row 2xl:items-center lg:dark:border-[#1B2E27]">
          <div
            className="no-scrollbar -mx-1 flex min-w-0 items-center gap-2 overflow-x-auto whitespace-nowrap px-1 py-0.5 2xl:flex-1"
            role="tablist"
            aria-label="Halaman laporan"
            data-studio-pages=""
          >
            {report.pages.map((p, i) => (
              <button
                key={p.id}
                type="button"
                role="tab"
                aria-selected={i === pageIdx}
                data-studio-page-tab={i}
                onClick={() => goPage(i)}
                className={cn(
                  "min-h-[40px] max-w-[240px] shrink-0 truncate rounded-full border px-4 text-[13.5px] font-medium transition-colors lg:min-h-[44px]",
                  i === pageIdx
                    ? "border-[#0F4C3A] bg-[#0F4C3A] text-white dark:border-[#10B981] dark:bg-[#10B981] dark:text-[#04140E]"
                    : "border-[#E2EAE6] bg-white text-[#2D3B36] hover:bg-[#F8FAF9] dark:border-[#1E332B] dark:bg-[#0F1D19] dark:text-[#C9D6D0] dark:hover:bg-[#13241E]"
                )}
              >
                {p.title}
              </button>
            ))}
            {edit && (
              <button
                type="button"
                onClick={addPage}
                className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full border border-dashed border-[#15634D]/45 bg-white px-3.5 text-[13.5px] font-medium text-[#0F4C3A] transition-colors hover:bg-[#EEF5F2] disabled:opacity-50 lg:min-h-[44px] dark:border-[#34D399]/40 dark:bg-[#0F1D19] dark:text-[#6EE7B7] dark:hover:bg-[#13241E]"
                data-studio-add-page=""
                disabled={report.pages.length >= 20}
              >
                <Plus className="h-4 w-4" aria-hidden /> Halaman
              </button>
            )}
          </div>
          {edit && (
            <div className="grid grid-cols-2 gap-2 lg:flex lg:shrink-0 lg:items-center lg:self-end 2xl:self-auto" data-studio-edit-controls="">
              <div className="relative lg:order-2">
                <button
                  type="button"
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-[#0F4C3A]/20 bg-[#0F4C3A]/10 px-3 text-[14px] font-medium text-[#0F4C3A] transition-colors hover:bg-[#0F4C3A]/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/30 lg:w-auto lg:rounded-full dark:border-[#34D399]/25 dark:bg-[#10B981]/15 dark:text-[#6EE7B7] dark:hover:bg-[#10B981]/25"
                  onClick={() => setAddOpen((o) => !o)}
                  aria-expanded={addOpen}
                  aria-haspopup="menu"
                  data-studio-add-widget=""
                >
                  <Plus className="h-4 w-4" aria-hidden /> <span className="lg:hidden">Komponen</span>
                  <span className="hidden lg:inline">Tambah Komponen</span> <ChevronDown className="h-4 w-4" aria-hidden />
                </button>
                {addOpen && (
                  <div role="menu" className="absolute left-0 z-30 mt-2 w-60 rounded-2xl border border-[#E2EAE6] bg-white p-1.5 shadow-xl lg:left-auto lg:right-0 dark:border-[#1E332B] dark:bg-[#0F1D19]" data-studio-add-menu="">
                    {(Object.keys(BI_WIDGET_LABEL) as BiWidgetType[]).map((t) => (
                      <button key={t} type="button" role="menuitem" data-add-widget-type={t} onClick={() => addWidget(t)} className="flex min-h-[44px] w-full items-center rounded-xl px-3 text-left text-[14px] text-[#111C18] hover:bg-[#F1F5F3] dark:text-[#E6EEEA] dark:hover:bg-[#13241E]">
                        {BI_WIDGET_LABEL[t]}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <button
                type="button"
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-[#E2EAE6] bg-white px-3 text-[14px] font-medium text-[#1F2A27] transition-colors hover:border-[#0F4C3A]/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/30 lg:order-1 lg:w-auto lg:rounded-full dark:border-[#1E332B] dark:bg-[#0F1D19] dark:text-[#E6EEEA]"
                onClick={() => setSourceOpen(true)}
                data-studio-add-source=""
              >
                <Database className="h-4 w-4" strokeWidth={1.75} aria-hidden /> Sumber Data
              </button>
              <div className="col-span-2 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 lg:order-3 lg:flex">
                <select
                  className={cn(FIELD_INPUT, "min-h-[44px] lg:w-auto")}
                  value={report.layoutMode}
                  aria-label="Tata letak"
                  data-studio-layout=""
                  onChange={(e) => mutate((r) => ({ ...r, layoutMode: e.target.value === "SLIDE_16_9" ? "SLIDE_16_9" : "SCROLL" }))}
                >
                  <option value="SCROLL">Dashboard Gulir</option>
                  <option value="SLIDE_16_9">Presentasi 16:9</option>
                </select>
                <button
                  type="button"
                  onClick={save}
                  disabled={saveState === "saving" || saveState === "saved"}
                  data-studio-save=""
                  className={cn(
                    "inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-5 text-[14px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/40 lg:rounded-full",
                    saveState === "saved"
                      ? "cursor-default border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-[#1E3B30] dark:bg-[#10B981]/10 dark:text-[#6EE7B7]"
                      : "border-[#0F4C3A] bg-[#0F4C3A] text-white hover:bg-[#15634D] disabled:cursor-wait dark:border-[#10B981] dark:bg-[#10B981] dark:text-[#04140E] dark:hover:bg-[#34D399]"
                  )}
                >
                  {saveState === "saving" ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Check className="h-4 w-4" aria-hidden />} Simpan
                </button>
              </div>
            </div>
          )}
        </div>

        {saveError && (
          <p className="mt-2 rounded-xl bg-rose-50 px-3 py-2 text-[13px] text-rose-700 dark:bg-rose-500/10 dark:text-rose-300" role="alert">
            {saveError}
          </p>
        )}

        {/* Baris 3: filter interaktif (grid 2 kolom sama lebar di mobile) */}
        <div className="mt-3 grid grid-cols-2 gap-2.5 border-t border-[#EDF2EF] pt-3 lg:flex lg:flex-wrap lg:items-center lg:gap-2 dark:border-[#1B2E27]" data-studio-filters="" data-tour="studio-filters">
          <label className="min-w-0">
            <span className="sr-only">Rentang tanggal</span>
            <select className={cn(FILTER_SELECT, "lg:w-auto")} value={preset} onChange={(e) => choosePreset(e.target.value as BiDatePreset)} data-filter-date-preset="">
              {(Object.keys(BI_DATE_PRESET_LABEL) as BiDatePreset[]).map((p) => (
                <option key={p} value={p}>
                  {BI_DATE_PRESET_LABEL[p]}
                </option>
              ))}
            </select>
          </label>
          <label className="min-w-0">
            <span className="sr-only">Kolom filter kategori</span>
            <select
              className={cn(FILTER_SELECT, "lg:w-auto")}
              value={pageFilterField}
              aria-label="Kolom filter kategori"
              data-filter-category-field=""
              onChange={(e) => {
                setPageFilterField(e.target.value);
                setPageFilter(null);
              }}
            >
              <option value="">Semua Kategori</option>
              {categoryFields.map((f) => (
                <option key={f.key} value={f.key}>
                  {f.label}
                </option>
              ))}
            </select>
          </label>
          {preset === "CUSTOM" && (
            <span className="col-span-2 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1.5 lg:flex">
              <input type="date" className={cn(FILTER_SELECT, "text-base lg:w-auto")} value={range.from ?? ""} max={range.to ?? undefined} onChange={(e) => setRange((r) => ({ ...r, from: e.target.value || null }))} aria-label="Tanggal mulai" data-filter-date-from="" />
              <span className="text-[13px] text-[#4A5D56] dark:text-[#9DB0A8]">s.d.</span>
              <input type="date" className={cn(FILTER_SELECT, "text-base lg:w-auto")} value={range.to ?? ""} min={range.from ?? undefined} onChange={(e) => setRange((r) => ({ ...r, to: e.target.value || null }))} aria-label="Tanggal akhir" data-filter-date-to="" />
            </span>
          )}
          {pageFilterField && (
            <select
              className={cn(FILTER_SELECT, "col-span-2 lg:w-auto lg:max-w-[240px]")}
              value={pageFilter?.value ?? ""}
              aria-label="Nilai filter kategori"
              data-filter-category-value=""
              onChange={(e) => setPageFilter(e.target.value ? { field: pageFilterField, value: e.target.value } : null)}
            >
              <option value="">Semua nilai</option>
              {categoryValues.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          )}
          {(cross || filtersActive) && (
            <div className="col-span-2 flex min-w-0 flex-wrap items-center gap-2 lg:ml-auto lg:flex-nowrap">
              {cross && (
                <span className="inline-flex min-h-[40px] min-w-0 max-w-full items-center gap-1 rounded-full bg-[#0F4C3A] pl-3.5 pr-1 text-[13px] font-medium text-white dark:bg-[#10B981] dark:text-[#04140E]" data-cross-pill="">
                  <span className="truncate">
                    Filter Silang: {cross.fieldLabel} = {cross.value}
                  </span>
                  <button type="button" onClick={() => setCross(null)} className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full hover:bg-white/15" aria-label="Hapus filter silang">
                    <X className="h-4 w-4" />
                  </button>
                </span>
              )}
              {filtersActive && (
                <button
                  type="button"
                  className="ml-auto inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full border border-[#E2EAE6] bg-white px-3.5 text-[13px] font-medium text-[#1F2A27] hover:border-[#0F4C3A]/40 dark:border-[#1E332B] dark:bg-[#0F1D19] dark:text-[#E6EEEA]"
                  onClick={resetFilters}
                  data-filter-reset=""
                >
                  <RotateCcw className="h-4 w-4" aria-hidden /> Reset Filter
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ── Kop cetak resmi (hanya saat Ekspor PDF) ── */}
      <div className="hidden items-start justify-between gap-6 border-b-2 border-[#0F4C3A] pb-3 print:flex" data-print-letterhead="" data-studio-print-header="">
        <div className="flex items-center gap-3">
          <KaryaLogo size={40} />
          <div>
            <p className="text-[12px] font-semibold uppercase tracking-wide text-[#0F4C3A]">KaryaKita Hub — Studio Data</p>
            <p className="font-heading text-[20px] font-bold text-[#111C18]">{report.title}</p>
            <p className="text-[13px] text-[#2D3B36]">{page.title}</p>
          </div>
        </div>
        <div className="text-right text-[11.5px] leading-relaxed text-[#2D3B36]">
          <p>Dicetak: {printedAt}</p>
          <p>Rentang tanggal: {rangeText}</p>
          {pageFilterLabel && <p>Kategori: {pageFilterLabel}</p>}
          {cross && (
            <p>
              Filter silang: {cross.fieldLabel} = {cross.value}
            </p>
          )}
        </div>
      </div>

      {/* ── Kanvas + panel ── */}
      <div
        className={cn(
          edit && "lg:grid lg:items-start lg:gap-4 print:block",
          edit && (dataOpen ? "lg:grid-cols-[minmax(0,1fr)_300px] xl:grid-cols-[minmax(0,1fr)_300px_250px]" : "lg:grid-cols-[minmax(0,1fr)_300px] xl:grid-cols-[minmax(0,1fr)_300px_52px]")
        )}
      >
        <div
          className={cn("relative min-w-0", report.layoutMode === "SLIDE_16_9" && "rounded-3xl border border-[#E2EAE6] bg-[#F8FAF9] p-4 dark:border-[#1E332B] dark:bg-[#0B1714] print:border-0 print:bg-transparent print:p-0")}
          data-studio-canvas="" data-tour="studio-canvas"
          data-layout={report.layoutMode}
          style={report.layoutMode === "SLIDE_16_9" ? { aspectRatio: "16 / 9", overflow: "auto" } : undefined}
          onClick={(e) => {
            if (edit && e.target === e.currentTarget) setSelectedId(null);
          }}
        >
          {edit && (
            <div className="pointer-events-none absolute inset-0 grid grid-cols-12 gap-4 print:hidden" aria-hidden data-studio-gridlines="">
              {Array.from({ length: 12 }, (_, i) => (
                <div key={i} className="rounded-md border border-dashed border-[#0F4C3A]/[0.09] dark:border-[#6EE7B7]/[0.08]" />
              ))}
            </div>
          )}
          {page.widgets.length === 0 ? (
            <div className="relative flex min-h-[260px] flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-[#B9CCC3] bg-white/70 p-8 text-center dark:border-[#2A4238] dark:bg-[#0F1D19]/70" data-studio-empty="">
              <p className="text-[15px] font-semibold text-[#111C18] dark:text-[#F1F5F3]">Halaman ini masih kosong</p>
              <p className="max-w-sm text-[13.5px] text-[#4A5D56] dark:text-[#9DB0A8]">
                {edit ? "Tambahkan Scorecard, grafik, tabel, atau catatan lewat tombol Tambah Komponen." : "Pembuat laporan belum menambahkan komponen di halaman ini."}
              </p>
              {edit && (
                <button type="button" className={BTN_PRIMARY} onClick={() => addWidget("SCORECARD")}>
                  <Plus className="h-4 w-4" /> Tambah Scorecard
                </button>
              )}
            </div>
          ) : (
            <div className="relative grid grid-cols-12 gap-4" data-studio-grid="">
              {page.widgets.map((w, i) => {
                const isSel = selected?.id === w.id;
                return (
                  <section
                    key={w.id}
                    data-widget={w.id}
                    data-widget-type={w.type}
                    data-widget-span={w.colSpan}
                    aria-label={w.title}
                    tabIndex={edit ? 0 : undefined}
                    onClick={edit ? () => setSelectedId(w.id) : undefined}
                    onKeyDown={edit ? (e) => (e.key === "Enter" && e.target === e.currentTarget ? setSelectedId(w.id) : undefined) : undefined}
                    className={cn(
                      (edit ? COL_CLASS_EDIT : COL_CLASS)[w.colSpan] ?? COL_CLASS[6],
                      "relative min-w-0 break-inside-avoid rounded-2xl border border-[#E2EAE6] bg-white p-4 shadow-[0_1px_2px_rgba(15,76,58,0.04)] sm:p-5 print:shadow-none dark:border-[#1E332B] dark:bg-[#0F1D19]",
                      edit && "cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/40",
                      isSel && "border-[#0F4C3A] ring-2 ring-[#0F4C3A]/70 dark:border-[#10B981] dark:ring-[#10B981]/60"
                    )}
                    style={{ breakInside: "avoid" }}
                  >
                    {edit && isSel && (
                      <div className="-mx-1 -mt-1 mb-3 flex flex-wrap items-center gap-1 rounded-xl bg-[#F4F8F6] p-1 print:hidden dark:bg-[#13241E]" data-widget-controls="" onClick={(e) => e.stopPropagation()}>
                        {BI_COL_SPANS.map((s) => (
                          <button
                            key={s}
                            type="button"
                            aria-pressed={w.colSpan === s}
                            data-widget-width={s}
                            onClick={() => updateWidget(w.id, { colSpan: s })}
                            className={cn(
                              "inline-flex h-11 min-w-[44px] items-center justify-center rounded-lg px-2 text-[12px] font-semibold sm:h-9 sm:min-w-[40px]",
                              w.colSpan === s ? "bg-[#0F4C3A] text-white dark:bg-[#10B981] dark:text-[#04140E]" : "text-[#2D3B36] hover:bg-white dark:text-[#C9D6D0] dark:hover:bg-[#0F1D19]"
                            )}
                          >
                            {WIDTH_LABEL[s]}
                          </button>
                        ))}
                        <span className="mx-1 h-5 w-px bg-[#D5E0DA] dark:bg-[#24392F]" aria-hidden />
                        <button type="button" className={ICON_BTN} onClick={() => moveWidget(w.id, -1)} disabled={i === 0} aria-label="Geser ke atas" data-widget-up="">
                          <ArrowUp className="h-4 w-4" />
                        </button>
                        <button type="button" className={ICON_BTN} onClick={() => moveWidget(w.id, 1)} disabled={i === page.widgets.length - 1} aria-label="Geser ke bawah" data-widget-down="">
                          <ArrowDown className="h-4 w-4" />
                        </button>
                        <button type="button" className={ICON_BTN} onClick={() => duplicateWidget(w.id)} aria-label="Duplikat komponen" data-widget-duplicate="">
                          <Copy className="h-4 w-4" />
                        </button>
                        <button type="button" className={cn(ICON_BTN, "text-[#B91C1C] dark:text-rose-300")} onClick={() => deleteWidget(w.id)} aria-label="Hapus komponen" data-widget-delete="">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                    <div className="mb-3">
                      <h3 className="text-[14.5px] font-semibold text-[#111C18] dark:text-[#F1F5F3]" data-widget-title="">
                        {w.title || "Tanpa Judul"}
                      </h3>
                      {w.config.style.subtitle && <p className="mt-0.5 text-[12.5px] text-[#4A5D56] dark:text-[#9DB0A8]">{w.config.style.subtitle}</p>}
                    </div>
                    <StudioWidgetBody
                      widget={w}
                      state={widgetStates[w.id] ?? { status: "loading" }}
                      interactive={!edit}
                      activeCrossValue={cross?.widgetId === w.id ? cross.value : null}
                      onCrossFilter={(v) => handleCross(w, v)}
                    />
                  </section>
                );
              })}
            </div>
          )}
        </div>

        {edit && (
          <>
            <div className="mt-4 space-y-4 lg:sticky lg:top-[4.5rem] lg:mt-0 print:hidden">
              {selected ? (
                <PropertiesPanel
                  key={selected.id}
                  widget={selected}
                  sources={sources}
                  meta={selectedMeta}
                  onChange={(patch) => updateWidget(selected.id, patch)}
                  onClose={() => setSelectedId(null)}
                />
              ) : (
                <aside className="rounded-2xl border border-[#E2EAE6] bg-white p-4 dark:border-[#1E332B] dark:bg-[#0F1D19]" data-page-settings="">
                  <p className="mb-3 text-[13px] font-semibold text-[#111C18] dark:text-[#F1F5F3]">Pengaturan Halaman</p>
                  <label className="block">
                    <span className="mb-1.5 block text-[12.5px] font-semibold text-[#2D3B36] dark:text-[#C9D6D0]">Nama Halaman</span>
                    <input className={FIELD_INPUT} value={page.title} maxLength={60} onChange={(e) => mutatePage((p) => ({ ...p, title: e.target.value }))} data-page-title-input="" />
                  </label>
                  <label className="mt-3 block">
                    <span className="mb-1.5 block text-[12.5px] font-semibold text-[#2D3B36] dark:text-[#C9D6D0]">Deskripsi Laporan</span>
                    <textarea className={cn(FIELD_INPUT, "h-20 py-2")} value={report.description ?? ""} maxLength={500} onChange={(e) => mutate((r) => ({ ...r, description: e.target.value }))} />
                  </label>
                  <p className="mt-3 text-[12.5px] text-[#4A5D56] dark:text-[#9DB0A8]">Klik komponen di kanvas untuk mengatur data dan gayanya.</p>
                  <button type="button" className={cn(BTN_SECONDARY, "mt-3 w-full text-[#B91C1C] dark:text-rose-300")} onClick={() => setDeletePageOpen(true)} disabled={report.pages.length <= 1} data-page-delete="">
                    <Trash2 className="h-4 w-4" /> Hapus Halaman
                  </button>
                </aside>
              )}
              <div className="xl:hidden">
                <DataPanel sources={sources} activeKey={dataKey} onPickSource={setDataKey} canEditFields={!!dataMeta && !dataMeta.locked} onCreateCalc={() => setCalcOpen(true)} onDeleteCalc={(k) => dataKey && dataMeta && void saveCalcFields(dataKey, dataMeta.calculatedFields.filter((c) => c.key !== k))} />
              </div>
            </div>
            <div className="hidden xl:sticky xl:top-[4.5rem] xl:block print:hidden">
              {dataOpen ? (
                <div className="space-y-2">
                  <button type="button" className={cn(BTN_SECONDARY, "w-full")} onClick={() => setDataOpen(false)} aria-label="Lipat Panel Data" data-data-panel-toggle="">
                    <PanelRightClose className="h-4 w-4" /> Lipat
                  </button>
                  <DataPanel sources={sources} activeKey={dataKey} onPickSource={setDataKey} canEditFields={!!dataMeta && !dataMeta.locked} onCreateCalc={() => setCalcOpen(true)} onDeleteCalc={(k) => dataKey && dataMeta && void saveCalcFields(dataKey, dataMeta.calculatedFields.filter((c) => c.key !== k))} />
                </div>
              ) : (
                <button type="button" className={cn(BTN_SECONDARY, "h-11 w-11 px-0")} onClick={() => setDataOpen(true)} aria-label="Buka Panel Data" data-data-panel-toggle="">
                  <PanelRightOpen className="h-4 w-4" />
                </button>
              )}
            </div>
          </>
        )}
      </div>

      {canEdit && (
        <>
          <SourceDialog
            open={sourceOpen}
            sources={sources}
            onClose={() => setSourceOpen(false)}
            onPick={pickSource}
            onUploaded={async (key) => {
              await loadSources();
              pickSource(key);
            }}
          />
          <CalcFieldDialog
            open={calcOpen}
            meta={dataMeta && !dataMeta.locked ? dataMeta : null}
            sampleRows={dataEntry?.status === "ok" ? dataEntry.rows : []}
            onClose={() => setCalcOpen(false)}
            onSave={async (calc) => {
              if (!dataKey || !dataMeta) return "Pilih sumber data dulu.";
              const err = await saveCalcFields(dataKey, [...dataMeta.calculatedFields, calc]);
              if (!err) {
                setCalcOpen(false);
                setToast(`Metrik "${calc.label}" tersimpan.`);
              }
              return err;
            }}
          />
          <Dialog open={deletePageOpen} onOpenChange={setDeletePageOpen}>
            <DialogContent className="max-w-md" data-page-delete-dialog="">
              <DialogHeader>
                <DialogTitle>Hapus halaman?</DialogTitle>
                <DialogDescription>
                  Halaman &ldquo;{page.title}&rdquo; beserta {page.widgets.length} komponennya akan dihapus setelah laporan disimpan.
                </DialogDescription>
              </DialogHeader>
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <button type="button" className={BTN_SECONDARY} onClick={() => setDeletePageOpen(false)}>
                  Batal
                </button>
                <button type="button" className={cn(BTN_PRIMARY, "bg-[#B91C1C] hover:bg-[#991B1B] dark:bg-rose-500 dark:text-white dark:hover:bg-rose-600")} onClick={deletePage} data-page-delete-confirm="">
                  Hapus Halaman
                </button>
              </div>
            </DialogContent>
          </Dialog>
        </>
      )}

      {toast && (
        <div role="status" aria-live="polite" data-studio-toast="" className="fixed inset-x-4 bottom-24 z-50 mx-auto max-w-md rounded-2xl bg-[#0F4C3A] px-4 py-3 text-[13.5px] font-medium text-white shadow-lg print:hidden md:bottom-8 dark:bg-[#10B981] dark:text-[#04140E]">
          {toast}
        </div>
      )}
    </div>
  );
}
