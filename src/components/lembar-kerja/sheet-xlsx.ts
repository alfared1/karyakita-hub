/**
 * Impor & ekspor .xlsx / .csv Lembar Kerja di sisi klien (SheetJS 0.20.3, dimuat saat dibutuhkan).
 * Ekspor menulis HASIL rumus (bukan rumusnya) per tab; impor membaca nilai sel sebagai tab baru.
 */
import { cellKey, colLabel, isSheetError, SHEET_MAX_COLS, SHEET_MAX_RAW, SHEET_MAX_ROWS, usedBounds, type SheetCell, type SheetCells, type SheetValue } from "@/lib/sheet-formula";
import { newTabKey, type DocState, type TabState } from "./sheet-model";

export const IMPORT_MAX_BYTES = 5 * 1024 * 1024;
const NUM_FMT: Partial<Record<NonNullable<SheetCell["format"]>, string>> = { currency: '"Rp" #,##0', percent: "0.0%", number: "#,##0.##", date: "d mmm yyyy" };

/** Nama sheet Excel: maks. 31 karakter, tanpa : \ / ? * [ ], unik. */
function sheetName(name: string, taken: Set<string>): string {
  const base = name.replace(/[:\\/?*[\]]/g, " ").replace(/\s+/g, " ").trim().slice(0, 31) || "Sheet";
  let out = base;
  for (let i = 2; taken.has(out.toLowerCase()); i++) out = `${base.slice(0, 31 - String(i).length - 1)} ${i}`;
  taken.add(out.toLowerCase());
  return out;
}

export async function exportWorkbookXlsx(doc: DocState, valuesOf: (tabIdx: number) => Map<string, SheetValue>, fileName: string): Promise<void> {
  const XLSX = await import("xlsx");
  const wb = XLSX.utils.book_new();
  const taken = new Set<string>();
  doc.tabs.forEach((tab, ti) => {
    const values = valuesOf(ti);
    const { lastCol, lastRow } = usedBounds({ name: tab.name, rowCount: tab.rowCount, colCount: tab.colCount, cells: tab.cells });
    const ws: Record<string, unknown> = {};
    for (let r = 0; r <= lastRow; r++) {
      for (let c = 0; c <= lastCol; c++) {
        const k = cellKey(c, r);
        const cell = tab.cells[k];
        const v = values.get(k) ?? null;
        if (v === null || v === "") continue;
        const fmt = cell?.format;
        if (isSheetError(v)) ws[k] = { t: "s", v: v.detail ? `${v.error} ${v.detail}` : v.error };
        else if (typeof v === "number") ws[k] = { t: "n", v, ...(fmt && NUM_FMT[fmt] && fmt !== "date" ? { z: NUM_FMT[fmt] } : {}) };
        else if (typeof v === "boolean") ws[k] = { t: "b", v };
        else if (fmt === "date" && /^\d{4}-\d{2}-\d{2}$/.test(v)) ws[k] = { t: "d", v: new Date(`${v}T00:00:00Z`), z: NUM_FMT.date };
        else ws[k] = { t: "s", v };
      }
    }
    ws["!ref"] = lastRow < 0 || lastCol < 0 ? "A1" : `A1:${colLabel(lastCol)}${lastRow + 1}`;
    ws["!cols"] = Array.from({ length: Math.max(0, lastCol + 1) }, (_, c) => ({ wpx: tab.columns[colLabel(c)]?.width ?? 120 }));
    XLSX.utils.book_append_sheet(wb, ws as never, sheetName(tab.name, taken));
  });
  XLSX.writeFile(wb, fileName, { compression: true, cellDates: true });
}

function toRaw(v: unknown): SheetCell | null {
  if (v === null || v === undefined || v === "") return null;
  if (v instanceof Date) {
    if (Number.isNaN(v.getTime())) return null;
    const ymd = new Date(v.getTime() - v.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
    return { raw: ymd, format: "date" };
  }
  if (typeof v === "number") return Number.isFinite(v) ? { raw: String(Math.round(v * 1e10) / 1e10) } : null;
  if (typeof v === "boolean") return { raw: v ? "TRUE" : "FALSE" };
  const s = String(v).slice(0, SHEET_MAX_RAW);
  return s.trim() === "" ? null : { raw: s };
}

export interface ImportResult {
  tabs: TabState[];
  truncated: boolean;
  skippedSheets: number;
}

/** Baca .xlsx/.xls/.csv menjadi tab baru (maks. 2.000 baris × 52 kolom per tab). */
export async function importSheetFile(file: File, existingNames: string[], slots: number): Promise<ImportResult> {
  if (file.size > IMPORT_MAX_BYTES) throw new Error("Ukuran file maksimal 5 MB.");
  const lower = file.name.toLowerCase();
  if (!/\.(xlsx|xls|csv)$/.test(lower)) throw new Error("Format file harus .xlsx, .xls, atau .csv.");
  const XLSX = await import("xlsx");
  const isCsv = lower.endsWith(".csv");
  const book = isCsv
    ? XLSX.read(new TextDecoder("utf-8").decode(await file.arrayBuffer()).replace(/^\uFEFF/, ""), { type: "string", raw: true, dense: true })
    : XLSX.read(new Uint8Array(await file.arrayBuffer()), { type: "array", cellDates: true, dense: true, cellFormula: false, cellHTML: false, cellStyles: false, sheetRows: SHEET_MAX_ROWS + 1 });
  const taken = new Set(existingNames.map((n) => n.toLowerCase()));
  const tabs: TabState[] = [];
  let truncated = false;
  let skipped = 0;
  const baseName = file.name.replace(/\.[^.]+$/, "");
  for (const name of book.SheetNames) {
    if (tabs.length >= slots) {
      skipped++;
      continue;
    }
    const ws = book.Sheets[name];
    const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: true, defval: null, blankrows: true });
    if (rows.length > SHEET_MAX_ROWS) truncated = true;
    const cells: SheetCells = {};
    let maxCol = 0;
    rows.slice(0, SHEET_MAX_ROWS).forEach((row, r) => {
      if (!Array.isArray(row)) return;
      if (row.length > SHEET_MAX_COLS) truncated = true;
      row.slice(0, SHEET_MAX_COLS).forEach((v, c) => {
        const cell = toRaw(v);
        if (!cell) return;
        cells[cellKey(c, r)] = r === 0 ? { ...cell, style: { bold: true, bg: "mint" } } : cell;
        if (c + 1 > maxCol) maxCol = c + 1;
      });
    });
    let tabName = (isCsv ? baseName : name).replace(/\s+/g, " ").trim().slice(0, 36) || "Impor";
    for (let i = 2; taken.has(tabName.toLowerCase()); i++) tabName = `${(isCsv ? baseName : name).slice(0, 34)} ${i}`;
    taken.add(tabName.toLowerCase());
    const rowCount = Math.min(SHEET_MAX_ROWS, Math.max(30, rows.length + 5));
    const colCount = Math.min(SHEET_MAX_COLS, Math.max(12, maxCol));
    tabs.push({ key: newTabKey(), name: tabName, accentColor: "sky", freezeHeader: true, rowCount, colCount, columns: {}, cells });
  }
  return { tabs, truncated, skippedSheets: skipped };
}
