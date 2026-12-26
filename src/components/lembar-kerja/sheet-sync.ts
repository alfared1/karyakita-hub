/**
 * Sinkronisasi kolaboratif Lembar Kerja (murni, tanpa React).
 * - Perubahan sel dikirim sebagai patch { base, next } per sel → server menggabungkan 3-arah.
 * - Perubahan rekan dari server digabung ke dokumen lokal tanpa menimpa suntingan yang belum tersimpan.
 */
import type { SheetCell, SheetCells } from "@/lib/sheet-formula";
import { newTabKey, type DocState, type TabState } from "./sheet-model";

export interface ServerTab {
  id: string;
  name: string;
  accentColor: string | null;
  freezeHeader: boolean;
  rowCount: number;
  colCount: number;
  columns: Record<string, { width?: number }>;
  cells: SheetCells;
}
export interface ServerState {
  version: number;
  title: string;
  tabs: ServerTab[];
}

/** Bentuk kanonik sel (null = kosong) agar perbandingan tidak terpengaruh urutan properti. */
export function canonCell(c: SheetCell | undefined | null): SheetCell | null {
  if (!c) return null;
  const out: SheetCell = { raw: typeof c.raw === "string" ? c.raw : "" };
  if (c.format && c.format !== "text") out.format = c.format;
  if (out.format === "dropdown" && c.options?.length) out.options = [...c.options];
  if (c.style) {
    const st: NonNullable<SheetCell["style"]> = {};
    if (c.style.bold) st.bold = true;
    if (c.style.italic) st.italic = true;
    if (c.style.align) st.align = c.style.align;
    if (c.style.bg) st.bg = c.style.bg;
    if (Object.keys(st).length) out.style = st;
  }
  if (out.raw === "" && !out.format && !out.style) return null;
  return out;
}
const sig = (c: SheetCell | undefined | null) => JSON.stringify(canonCell(c));
export const sameCell = (a: SheetCell | undefined | null, b: SheetCell | undefined | null) => sig(a) === sig(b);

const structSig = (t: { name: string; accentColor: string | null; freezeHeader: boolean; rowCount: number; colCount: number; columns: Record<string, { width?: number }> }) =>
  JSON.stringify([t.name, t.accentColor ?? null, t.freezeHeader, t.rowCount, t.colCount, Object.keys(t.columns ?? {}).sort().map((k) => [k, t.columns[k]?.width ?? null])]);

/** Ada perubahan struktur (tab baru/hapus/urutan/nama/ukuran) dibanding data server terakhir? */
export function hasStructuralChanges(doc: DocState, idOf: (key: string) => string | undefined, server: ServerState): boolean {
  if (doc.tabs.length !== server.tabs.length) return true;
  return doc.tabs.some((t, i) => {
    const s = server.tabs[i];
    return idOf(t.key) !== s.id || structSig(t) !== structSig(s);
  });
}

export type CellPatch = { tabId: string; changes: Record<string, { base: SheetCell | null; next: SheetCell | null }> };

/** Patch per sel: hanya sel yang berbeda dari data server terakhir. */
export function diffCells(doc: DocState, idOf: (key: string) => string | undefined, server: ServerState): CellPatch[] {
  const byId = new Map(server.tabs.map((t) => [t.id, t]));
  const out: CellPatch[] = [];
  for (const t of doc.tabs) {
    const id = idOf(t.key);
    const s = id ? byId.get(id) : undefined;
    if (!id || !s) continue;
    const changes: CellPatch["changes"] = {};
    for (const key of new Set([...Object.keys(t.cells), ...Object.keys(s.cells)])) {
      if (!sameCell(t.cells[key], s.cells[key])) changes[key] = { base: canonCell(s.cells[key]), next: canonCell(t.cells[key]) };
    }
    if (Object.keys(changes).length) out.push({ tabId: id, changes });
  }
  return out;
}

function mergeCells(local: SheetCells | null, oldS: SheetCells | null, newS: SheetCells, keepServer: Set<string>): SheetCells {
  const out: SheetCells = {};
  const keys = new Set([...Object.keys(newS), ...(local ? Object.keys(local) : []), ...(oldS ? Object.keys(oldS) : [])]);
  for (const k of keys) {
    const pending = local !== null && !keepServer.has(k) && !sameCell(local[k], oldS?.[k]);
    const v = canonCell(pending ? local![k] : newS[k]);
    if (v) out[k] = v;
  }
  return out;
}

/**
 * Gabung 3-arah: dokumen lokal (mungkin berisi suntingan belum tersimpan) di atas perubahan server.
 * - Sel yang lokalnya berbeda dari server lama = suntingan tertunda → dipertahankan (kecuali konflik).
 * - Sel lain mengikuti server baru (perubahan rekan masuk).
 * - Struktur tab: perubahan lokal yang belum tersimpan dipertahankan; selebihnya mengikuti server.
 */
export function rebaseDoc(
  local: DocState,
  idByKey: Map<string, string>,
  oldS: ServerState,
  newS: ServerState,
  conflicts: Array<{ tabId: string; key: string }> = []
): { doc: DocState; idByKey: Map<string, string> } {
  const oldById = new Map(oldS.tabs.map((t) => [t.id, t]));
  const keyById = new Map([...idByKey.entries()].map(([k, id]) => [id, k]));
  const localByKey = new Map(local.tabs.map((t) => [t.key, t]));
  const conflictSet = new Map<string, Set<string>>();
  for (const c of conflicts) {
    if (!conflictSet.has(c.tabId)) conflictSet.set(c.tabId, new Set());
    conflictSet.get(c.tabId)!.add(c.key);
  }
  const nextIds = new Map<string, string>();
  const tabs: TabState[] = [];
  const used = new Set<string>();
  for (const s of newS.tabs) {
    const key = keyById.get(s.id);
    const lt = key ? localByKey.get(key) : undefined;
    const old = oldById.get(s.id);
    // Tab yang dihapus lokal (ada di server lama, tidak ada di dokumen) tetap dihapus.
    if (old && key && !lt) continue;
    if (key && !old && !lt) continue;
    const localStructChanged = lt && old ? structSig(lt) !== structSig(old) : false;
    const base = localStructChanged && lt ? lt : s;
    const tab: TabState = {
      key: lt?.key ?? key ?? newTabKey(),
      name: base.name,
      accentColor: base.accentColor ?? null,
      freezeHeader: base.freezeHeader,
      rowCount: base.rowCount,
      colCount: base.colCount,
      columns: { ...(base.columns ?? {}) },
      cells: mergeCells(lt ? lt.cells : null, old ? old.cells : null, s.cells, conflictSet.get(s.id) ?? new Set()),
    };
    tabs.push(tab);
    used.add(tab.key);
    nextIds.set(tab.key, s.id);
  }
  // Tab baru lokal yang belum punya id server ikut dipertahankan pada posisinya (di akhir).
  local.tabs.forEach((t) => {
    if (!idByKey.get(t.key) && !used.has(t.key)) tabs.push(t);
  });
  if (!tabs.length) return { doc: local, idByKey };
  const title = local.title !== oldS.title ? local.title : newS.title;
  return { doc: { title, tabs }, idByKey: nextIds };
}

/** Status server dari respons API. */
export function toServerState(version: number, title: string, tabs: ServerTab[]): ServerState {
  return {
    version,
    title,
    tabs: tabs.map((t) => ({ id: t.id, name: t.name, accentColor: t.accentColor ?? null, freezeHeader: t.freezeHeader, rowCount: t.rowCount, colCount: t.colCount, columns: t.columns ?? {}, cells: t.cells ?? {} })),
  };
}
