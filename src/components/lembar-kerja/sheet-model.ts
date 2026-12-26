/** Model data editor Lembar Kerja (murni, tanpa React): operasi sel, rentang, tempel, dan gaya tampilan. */
import { parseLooseDate } from "@/lib/bi-engine";
import {
  cellKey,
  colLabel,
  formatSheetValue,
  isSheetError,
  rewriteRowRefs,
  SHEET_MAX_COLS,
  SHEET_MAX_ROWS,
  type CellFormat,
  type CellHighlight,
  type CellStyle,
  type SheetCell,
  type SheetCells,
  type SheetValue,
} from "@/lib/sheet-formula";

export interface TabState {
  /** Kunci stabil di klien (id server dipetakan terpisah). */
  key: string;
  name: string;
  accentColor: string | null;
  freezeHeader: boolean;
  rowCount: number;
  colCount: number;
  columns: Record<string, { width?: number }>;
  cells: SheetCells;
}

export interface DocState {
  title: string;
  tabs: TabState[];
}

export interface Pos {
  c: number;
  r: number;
}

export interface Range {
  c1: number;
  r1: number;
  c2: number;
  r2: number;
}

export const toRange = (a: Pos, b: Pos): Range => ({ c1: Math.min(a.c, b.c), r1: Math.min(a.r, b.r), c2: Math.max(a.c, b.c), r2: Math.max(a.r, b.r) });
export const inRange = (rg: Range, c: number, r: number) => c >= rg.c1 && c <= rg.c2 && r >= rg.r1 && r <= rg.r2;
export const rangeLabel = (rg: Range) => (rg.c1 === rg.c2 && rg.r1 === rg.r2 ? cellKey(rg.c1, rg.r1) : `${cellKey(rg.c1, rg.r1)}:${cellKey(rg.c2, rg.r2)}`);

let keySeq = 0;
export const newTabKey = () => `t${Date.now().toString(36)}${(keySeq++).toString(36)}`;

export const DEFAULT_COL_WIDTH = 120;
export const colWidth = (tab: TabState, c: number) => tab.columns[colLabel(c)]?.width ?? DEFAULT_COL_WIDTH;

function cleanCell(cell: SheetCell): SheetCell | null {
  const out: SheetCell = { raw: cell.raw };
  if (cell.format && cell.format !== "text") out.format = cell.format;
  if (out.format === "dropdown" && cell.options?.length) out.options = cell.options;
  if (cell.style) {
    const st: CellStyle = {};
    if (cell.style.bold) st.bold = true;
    if (cell.style.italic) st.italic = true;
    if (cell.style.align) st.align = cell.style.align;
    if (cell.style.bg) st.bg = cell.style.bg;
    if (Object.keys(st).length) out.style = st;
  }
  if (out.raw === "" && !out.format && !out.style) return null;
  return out;
}

/** Terapkan perubahan ke beberapa sel sekaligus (immutable). */
export function updateCells(tab: TabState, keys: string[], fn: (cell: SheetCell, key: string) => SheetCell): TabState {
  const cells = { ...tab.cells };
  for (const k of keys) {
    const next = cleanCell(fn(cells[k] ?? { raw: "" }, k));
    if (next) cells[k] = next;
    else delete cells[k];
  }
  return { ...tab, cells };
}

export function rangeKeys(rg: Range): string[] {
  const out: string[] = [];
  for (let r = rg.r1; r <= rg.r2; r++) for (let c = rg.c1; c <= rg.c2; c++) out.push(cellKey(c, r));
  return out;
}

const TRUTHY = /^(true|ya|yes|1|x|v|✓)$/i;

/** Normalisasi input pengguna sesuai format sel. */
export function normalizeInput(raw: string, cell: SheetCell | undefined, members: Array<{ name: string }>): Partial<SheetCell> & { raw: string } {
  const fmt = cell?.format;
  if (raw.startsWith("=")) return { raw };
  if (fmt === "checkbox") return { raw: raw.trim() === "" ? "" : TRUTHY.test(raw.trim()) ? "TRUE" : "FALSE" };
  if (fmt === "date") return { raw: raw.trim() === "" ? "" : parseLooseDate(raw) ?? raw };
  if (raw.startsWith("@")) {
    const name = raw.slice(1).trim().toLowerCase();
    const m = members.find((x) => x.name.toLowerCase() === name);
    if (m) return { raw: `@${m.name}`, format: "member" };
  }
  if (fmt === "member" && raw.trim() !== "" && !raw.startsWith("@")) {
    const m = members.find((x) => x.name.toLowerCase() === raw.trim().toLowerCase());
    return { raw: m ? `@${m.name}` : raw };
  }
  return { raw };
}

export function setCellRaw(tab: TabState, c: number, r: number, raw: string, members: Array<{ name: string }>): TabState {
  const key = cellKey(c, r);
  return updateCells(tab, [key], (cell) => ({ ...cell, ...normalizeInput(raw, cell, members) }));
}

export function clearRange(tab: TabState, rg: Range): TabState {
  return updateCells(tab, rangeKeys(rg), (cell) => ({ ...cell, raw: "" }));
}

export function applyFormat(tab: TabState, rg: Range, format: CellFormat, options?: string[]): TabState {
  return updateCells(tab, rangeKeys(rg), (cell) => {
    const next: SheetCell = { ...cell, format: format === "text" ? undefined : format };
    if (format === "dropdown") next.options = options ?? cell.options ?? [];
    else delete next.options;
    if (format === "checkbox" && cell.raw !== "" && cell.raw !== "TRUE" && cell.raw !== "FALSE" && !cell.raw.startsWith("=")) next.raw = TRUTHY.test(cell.raw.trim()) ? "TRUE" : "FALSE";
    if (format === "date" && cell.raw && !cell.raw.startsWith("=")) next.raw = parseLooseDate(cell.raw) ?? cell.raw;
    return next;
  });
}

export function applyStyle(tab: TabState, rg: Range, patch: Partial<Record<keyof CellStyle, CellStyle[keyof CellStyle] | null>>): TabState {
  return updateCells(tab, rangeKeys(rg), (cell) => {
    const style: CellStyle = { ...(cell.style ?? {}) };
    for (const [k, v] of Object.entries(patch) as Array<[keyof CellStyle, unknown]>) {
      if (v === null || v === false || v === undefined) delete style[k];
      else (style as Record<string, unknown>)[k] = v;
    }
    return { ...cell, style };
  });
}

export const allStyled = (tab: TabState, rg: Range, key: "bold" | "italic") => rangeKeys(rg).every((k) => tab.cells[k]?.style?.[key]);

export interface PasteResult {
  tab: TabState;
  range: Range;
  truncated: boolean;
}

/** Tempel matriks mulai dari sel aktif; grid diperluas bila perlu (dalam batas maksimal). */
export function pasteMatrix(tab: TabState, at: Pos, matrix: Array<Array<string | SheetCell>>, members: Array<{ name: string }>): PasteResult {
  let truncated = false;
  const rows = matrix.length;
  const cols = Math.max(0, ...matrix.map((r) => r.length));
  const r2 = Math.min(at.r + rows - 1, SHEET_MAX_ROWS - 1);
  const c2 = Math.min(at.c + cols - 1, SHEET_MAX_COLS - 1);
  if (at.r + rows - 1 > r2 || at.c + cols - 1 > c2) truncated = true;
  let next: TabState = { ...tab, rowCount: Math.max(tab.rowCount, r2 + 1), colCount: Math.max(tab.colCount, c2 + 1) };
  const cells = { ...next.cells };
  for (let i = 0; i <= r2 - at.r; i++) {
    for (let j = 0; j <= c2 - at.c; j++) {
      const v = matrix[i]?.[j];
      if (v === undefined) continue;
      const key = cellKey(at.c + j, at.r + i);
      const cur = cells[key];
      const merged = typeof v === "string" ? { ...(cur ?? { raw: "" }), ...normalizeInput(v, cur, members) } : { ...v };
      const clean = cleanCell(merged);
      if (clean) cells[key] = clean;
      else delete cells[key];
    }
  }
  next = { ...next, cells };
  return { tab: next, range: { c1: at.c, r1: at.r, c2, r2 }, truncated };
}

/* ───────────────────────── Gaya tampilan ───────────────────────── */

export const HIGHLIGHT_CLASS: Record<CellHighlight, string> = {
  mint: "bg-[#E7F5EE] dark:bg-[#123528]",
  amber: "bg-[#FEF3DC] dark:bg-[#3A2A0F]",
  rose: "bg-[#FDECEE] dark:bg-[#3A1820]",
  slate: "bg-[#EEF1F4] dark:bg-[#1C2A33]",
};

export const HIGHLIGHT_OPTIONS: Array<{ key: CellHighlight | null; label: string; swatch: string }> = [
  { key: null, label: "Reset sorotan", swatch: "bg-white dark:bg-[#0F1D19]" },
  { key: "mint", label: "Mint", swatch: "bg-[#BFE8D3]" },
  { key: "amber", label: "Amber Soft", swatch: "bg-[#FBD99B]" },
  { key: "rose", label: "Rose Soft", swatch: "bg-[#F7C1C9]" },
  { key: "slate", label: "Slate Soft", swatch: "bg-[#CBD5DF]" },
];

export type StatusTone = "positive" | "progress" | "negative";
const POSITIVE = /^(selesai|terbit|tervalidasi|lunas|done|disetujui)$/i;
const PROGRESS = /^(proses|diproses|editing|naskah|review|dalam review|dikerjakan)$/i;
const NEGATIVE = /^(tertunda|batal|dibatalkan|ditolak)$/i;

/** Conditional formatting otomatis untuk teks status. */
export function statusTone(v: SheetValue): StatusTone | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  if (POSITIVE.test(t)) return "positive";
  if (PROGRESS.test(t)) return "progress";
  if (NEGATIVE.test(t)) return "negative";
  return null;
}

export const TONE_CLASS: Record<StatusTone, string> = {
  positive: "bg-[#E3F4EA] text-[#0B5D3B] dark:bg-[#12382A] dark:text-[#86EFAC]",
  progress: "bg-[#FDF1DC] text-[#8A4B08] dark:bg-[#3A2A10] dark:text-[#FCD34D]",
  negative: "bg-[#FCE8EB] text-[#9F1239] dark:bg-[#3B1820] dark:text-[#FDA4AF]",
};

export const TAB_ACCENT_CLASS: Record<string, { dot: string; label: string }> = {
  emerald: { dot: "bg-[#15634D] dark:bg-[#34D399]", label: "Emerald" },
  amber: { dot: "bg-[#B45309] dark:bg-[#FBBF24]", label: "Amber" },
  sky: { dot: "bg-[#0369A1] dark:bg-[#38BDF8]", label: "Biru" },
  violet: { dot: "bg-[#6D28D9] dark:bg-[#A78BFA]", label: "Ungu" },
  rose: { dot: "bg-[#BE123C] dark:bg-[#FB7185]", label: "Rose" },
  slate: { dot: "bg-[#475569] dark:bg-[#94A3B8]", label: "Slate" },
};

export const FORMAT_OPTIONS: Array<{ key: CellFormat; label: string }> = [
  { key: "text", label: "Teks" },
  { key: "number", label: "Angka" },
  { key: "currency", label: "Rupiah (Rp)" },
  { key: "percent", label: "Persen (%)" },
  { key: "date", label: "Tanggal" },
];

export function uniqueTabName(tabs: TabState[], base = "Sheet"): string {
  const taken = new Set(tabs.map((t) => t.name.toLowerCase()));
  for (let i = tabs.length + 1; ; i++) {
    const name = `${base} ${i}`;
    if (!taken.has(name.toLowerCase())) return name;
  }
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}

/* ───────────────────────── Sortir & filter kolom ───────────────────────── */

const AGGREGATE_RE = /^=\s*(SUM|AVERAGE|COUNTA?|MIN|MAX|SUMIF|COUNTIF|SUBTOTAL)\s*\(/i;
const LOCAL_RANGE_RE = /(^|[^A-Za-z0-9_!'$])\$?[A-Za-z]{1,3}\$?(\d{1,5}):\$?[A-Za-z]{1,3}\$?(\d{1,5})/g;

/** Rumus agregat yang merangkum baris DI ATASNYA (mis. =SUM(C2:C7) di baris 8) → baris ringkasan. */
function isSummaryFormula(raw: string, row1: number): boolean {
  if (!AGGREGATE_RE.test(raw)) return false;
  for (const m of raw.matchAll(LOCAL_RANGE_RE)) {
    const a = Number(m[2]);
    const b = Number(m[3]);
    if (Math.max(a, b) < row1 && Math.min(a, b) < Math.max(a, b)) return true;
  }
  return false;
}
const SUMMARY_LABEL_RE = /^(total|jumlah|ringkasan|rata-rata|grand total|subtotal)\b/i;

/**
 * Baris data yang boleh diurutkan/difilter: dari baris 2 sampai sebelum baris kosong pertama
 * atau baris ringkasan (rumus agregat seperti =SUM(...) atau label "Total"/"Ringkasan").
 * Baris 1 (judul) dan baris ringkasan di bawahnya tidak pernah ikut berpindah.
 */
export function dataRegion(tab: TabState, values: Map<string, SheetValue>): { r1: number; r2: number } | null {
  const r1 = 1;
  let r = r1;
  for (; r < tab.rowCount; r++) {
    let empty = true;
    let summary = false;
    for (let c = 0; c < tab.colCount; c++) {
      const k = cellKey(c, r);
      const raw = tab.cells[k]?.raw ?? "";
      if (isSummaryFormula(raw, r + 1) || (c === 0 && SUMMARY_LABEL_RE.test(raw.trim()))) summary = true;
      const v = values.get(k) ?? null;
      if (v !== null && v !== "") empty = false;
    }
    if (summary || empty) break;
  }
  return r - 1 >= r1 ? { r1, r2: r - 1 } : null;
}

function sortKey(v: SheetValue): { rank: number; n?: number; s?: string } {
  if (v === null || v === "") return { rank: 9 };
  if (isSheetError(v)) return { rank: 8 };
  if (typeof v === "number") return { rank: 0, n: v };
  if (typeof v === "boolean") return { rank: 2, n: v ? 1 : 0 };
  return { rank: 1, s: v.toLowerCase() };
}

/** Urutkan baris data berdasarkan nilai terhitung kolom `col`. Sel kosong selalu di bawah. Rumus sebaris ikut digeser. */
export function sortRegion(tab: TabState, values: Map<string, SheetValue>, region: { r1: number; r2: number }, col: number, dir: "asc" | "desc"): TabState {
  const rows = [];
  for (let r = region.r1; r <= region.r2; r++) rows.push({ r, k: sortKey(values.get(cellKey(col, r)) ?? null) });
  const sign = dir === "asc" ? 1 : -1;
  rows.sort((a, b) => {
    if (a.k.rank !== b.k.rank) {
      if (a.k.rank >= 8 || b.k.rank >= 8) return a.k.rank - b.k.rank; // kosong & galat tetap di bawah
      return sign * (a.k.rank - b.k.rank);
    }
    if (a.k.n !== undefined && b.k.n !== undefined && a.k.n !== b.k.n) return sign * (a.k.n - b.k.n);
    if (a.k.s !== undefined && b.k.s !== undefined && a.k.s !== b.k.s) return sign * a.k.s.localeCompare(b.k.s, "id");
    return a.r - b.r;
  });
  if (rows.every((x, i) => x.r === region.r1 + i)) return tab;
  const cells: SheetCells = {};
  for (const [k, v] of Object.entries(tab.cells)) {
    const m = /^([A-Z]+)(\d+)$/.exec(k);
    const r = m ? Number(m[2]) - 1 : -1;
    if (r < region.r1 || r > region.r2) cells[k] = v;
  }
  rows.forEach((src, i) => {
    const dest = region.r1 + i;
    for (let c = 0; c < tab.colCount; c++) {
      const cell = tab.cells[cellKey(c, src.r)];
      if (!cell) continue;
      const raw = cell.raw.startsWith("=") && src.r !== dest ? rewriteRowRefs(cell.raw, (r) => (r === src.r ? dest : r)) : cell.raw;
      cells[cellKey(c, dest)] = { ...cell, raw };
    }
  });
  return { ...tab, cells };
}

export const EMPTY_FILTER_LABEL = "(Kosong)";
export const filterText = (v: SheetValue, cell: SheetCell | undefined) => {
  const t = formatSheetValue(v, cell?.format).trim();
  return t === "" ? EMPTY_FILTER_LABEL : t;
};

/** Nilai unik (teks tampilan) satu kolom di area data, beserta jumlah kemunculannya. */
export function uniqueColumnValues(tab: TabState, values: Map<string, SheetValue>, region: { r1: number; r2: number }, col: number): Array<{ text: string; count: number }> {
  const map = new Map<string, number>();
  for (let r = region.r1; r <= region.r2; r++) {
    const k = cellKey(col, r);
    const t = filterText(values.get(k) ?? null, tab.cells[k]);
    map.set(t, (map.get(t) ?? 0) + 1);
  }
  return [...map.entries()].map(([text, count]) => ({ text, count })).sort((a, b) => (a.text === EMPTY_FILTER_LABEL ? 1 : b.text === EMPTY_FILTER_LABEL ? -1 : a.text.localeCompare(b.text, "id", { numeric: true })));
}

/** Filter tampilan: kolom → nilai yang diizinkan. Baris di luar area data selalu tampil. */
export type ColumnFilters = Record<number, string[]>;

export function visibleRows(tab: TabState, values: Map<string, SheetValue>, filters: ColumnFilters | undefined, region: { r1: number; r2: number } | null): number[] | null {
  const cols = filters ? Object.keys(filters).map(Number) : [];
  if (!cols.length || !region) return null;
  const sets = new Map(cols.map((c) => [c, new Set(filters![c])]));
  const out: number[] = [];
  for (let r = 0; r < tab.rowCount; r++) {
    if (r < region.r1 || r > region.r2) {
      out.push(r);
      continue;
    }
    let ok = true;
    for (const [c, set] of sets) {
      const k = cellKey(c, r);
      if (!set.has(filterText(values.get(k) ?? null, tab.cells[k]))) {
        ok = false;
        break;
      }
    }
    if (ok) out.push(r);
  }
  return out;
}

/* ───────────────────────── Multi-kursor ───────────────────────── */

export const PEER_COLORS = [
  { key: "emerald", border: "#059669", label: "bg-[#047857] text-white" },
  { key: "amber", border: "#D97706", label: "bg-[#B45309] text-white" },
  { key: "blue", border: "#2563EB", label: "bg-[#1D4ED8] text-white" },
  { key: "violet", border: "#7C3AED", label: "bg-[#6D28D9] text-white" },
] as const;

export function peerColor(userId: string) {
  let h = 0;
  for (const ch of userId) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return PEER_COLORS[h % PEER_COLORS.length];
}

export interface PeerCursor {
  id: string;
  name: string;
  color: (typeof PEER_COLORS)[number];
}
