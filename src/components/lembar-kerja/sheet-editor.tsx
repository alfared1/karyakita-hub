"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import Link from "next/link";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowLeft,
  Bold,
  CheckSquare,
  ChevronDown,
  Copy,
  Download,
  FileSpreadsheet,
  Filter,
  Highlighter,
  History,
  Italic,
  ListChecks,
  Lock,
  MessageSquare,
  MoreVertical,
  Palette,
  Pencil,
  Pin,
  Plus,
  Redo2,
  RefreshCw,
  Rows3,
  Columns3,
  Trash2,
  Undo2,
  Upload,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  cellKey,
  colLabel,
  formatSheetValue,
  importKey,
  isNumericFormat,
  parseCellKey,
  parseTsv,
  SheetEvaluator,
  SHEET_FUNCTIONS,
  SHEET_MAX_COLS,
  SHEET_MAX_ROWS,
  SHEET_MAX_TABS,
  toCsv,
  toTsv,
  usedBounds,
  type CellFormat,
  type CellHighlight,
  type SheetCell,
  type SheetError,
  type SheetTabLike,
  type SheetValue,
} from "@/lib/sheet-formula";
import type { SheetTabDto, SheetWorkbookDto } from "@/lib/sheet-server";
import { TAB_ACCENTS } from "@/lib/sheet-templates";
import { AccessBadge, DivisionBadge } from "./sheet-list-client";
import { AccessDialog, DeleteTabDialog, DropdownOptionsDialog, HistoryDrawer, RenameTabDialog } from "./sheet-dialogs";
import { SheetGrid, type GridMember } from "./sheet-grid";
import { CellContextMenu, ColumnMenu, CommentsPanel, type CommentItem } from "./sheet-panels";
import { diffCells, hasStructuralChanges, rebaseDoc, toServerState, type ServerState } from "./sheet-sync";
import { exportWorkbookXlsx, importSheetFile } from "./sheet-xlsx";
import {
  allStyled,
  applyFormat,
  applyStyle,
  clearRange,
  dataRegion,
  FORMAT_OPTIONS,
  HIGHLIGHT_OPTIONS,
  initials,
  newTabKey,
  pasteMatrix,
  peerColor,
  rangeKeys,
  rangeLabel,
  setCellRaw,
  sortRegion,
  TAB_ACCENT_CLASS,
  toRange,
  uniqueColumnValues,
  uniqueTabName,
  updateCells,
  visibleRows,
  type ColumnFilters,
  type DocState,
  type PeerCursor,
  type Pos,
  type TabState,
} from "./sheet-model";

type SaveState = "saved" | "dirty" | "saving" | "error" | "conflict";
interface Editing {
  pos: Pos;
  value: string;
  source: "cell" | "bar";
  /** Dimulai dengan mengetik langsung: panah menyimpan & berpindah sel. */
  quick: boolean;
  /** Sel dropdown dibuka sebagai daftar pilihan. */
  picker?: boolean;
}
interface Viewer {
  id: string;
  name: string;
  avatarColor: string;
  activeCell: string | null;
  activeTabId: string | null;
}
type ImportValue = SheetValue[][] | SheetError;

const HISTORY_LIMIT = 30;
const TOOL =
  "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#2D3B36] transition-colors hover:bg-black/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/30 disabled:opacity-40 md:h-9 md:w-9 dark:text-[#C9D6D0] dark:hover:bg-white/[0.06]";
const TOOL_ON = "bg-[#0F4C3A]/10 text-[#0F4C3A] dark:bg-[#34D399]/15 dark:text-[#6EE7B7]";
const HEAD_BTN =
  "inline-flex h-11 min-w-[44px] shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-[#E2EAE6] bg-white px-3 text-[13.5px] font-medium text-[#1F2A27] transition-colors hover:border-[#0F4C3A]/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/30 disabled:opacity-50 sm:px-4 lg:h-10 dark:border-[#1E332B] dark:bg-[#0F1D19] dark:text-[#E6EEEA]";
const MENU_ITEM = "flex min-h-[44px] cursor-pointer select-none items-center gap-2.5 rounded-xl px-3 text-[14px] font-medium text-[#111C18] outline-none data-[highlighted]:bg-[#EEF5F2] data-[disabled]:opacity-40 dark:text-[#E6EEEA] dark:data-[highlighted]:bg-[#13241E]";
const MENU_CONTENT = "z-[60] min-w-[200px] rounded-2xl border border-[#E2EAE6] bg-white p-1.5 shadow-xl dark:border-[#1E332B] dark:bg-[#0F1D19]";

const toTab = (t: SheetTabDto): TabState => ({ key: newTabKey(), name: t.name, accentColor: t.accentColor, freezeHeader: t.freezeHeader, rowCount: t.rowCount, colCount: t.colCount, columns: t.columns ?? {}, cells: t.cells ?? {} });
const asLike = (t: TabState): SheetTabLike => ({ name: t.name, rowCount: t.rowCount, colCount: t.colCount, cells: t.cells });
const safeFile = (s: string) => s.replace(/[\\/:*?"<>|]+/g, "-").replace(/\s+/g, " ").trim().slice(0, 80) || "Lembar Kerja";

function SaveIndicator({ state }: { state: SaveState }) {
  const label = state === "saving" ? "Menyimpan…" : state === "dirty" ? "Belum disimpan" : state === "error" ? "Gagal disimpan" : state === "conflict" ? "Konflik versi" : "Tersimpan";
  return (
    <span
      role="status"
      aria-live="polite"
      className={cn(
        "inline-flex items-center gap-1.5 text-[12px] font-medium",
        state === "error" || state === "conflict" ? "text-rose-700 dark:text-rose-300" : state === "dirty" ? "text-[#92400E] dark:text-[#FBBF24]" : "text-[#4A5D56] dark:text-[#9DB0A8]"
      )}
      data-sheet-save-state={state}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", state === "error" || state === "conflict" ? "bg-rose-600" : state === "dirty" ? "bg-[#D97706]" : state === "saving" ? "bg-[#15634D]/50" : "bg-[#15634D] dark:bg-[#34D399]")} aria-hidden />
      {label}
    </span>
  );
}

export function SheetEditor({ workbook, members, readOnlyReason, canFinance, currentUserId }: { workbook: SheetWorkbookDto; members: GridMember[]; readOnlyReason: "archived" | null; canFinance: boolean; currentUserId: string }) {
  const canEdit = workbook.permission === "EDIT" && !readOnlyReason;
  const wbId = workbook.id;

  /* ── Dokumen, riwayat lokal & penyimpanan ── */
  const initialDoc = useMemo<DocState>(() => ({ title: workbook.title, tabs: workbook.tabs.map(toTab) }), [workbook]);
  const [doc, setDocState] = useState<DocState>(initialDoc);
  const docRef = useRef(doc);
  const idByKey = useRef(new Map<string, string>());
  const initIds = useRef(false);
  if (!initIds.current) {
    initIds.current = true;
    initialDoc.tabs.forEach((t, i) => idByKey.current.set(t.key, workbook.tabs[i].id));
  }
  /** Data server terakhir yang diketahui (dasar penggabungan 3-arah). */
  const serverRef = useRef<ServerState>(toServerState(workbook.version, workbook.title, workbook.tabs));
  const conflictRetries = useRef(0);
  const past = useRef<DocState[]>([]);
  const future = useRef<DocState[]>([]);
  const [, setHistoryTick] = useState(0);
  const seq = useRef(0);
  const savedSeq = useRef(0);
  const inflight = useRef<Promise<boolean> | null>(null);
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [meta, setMeta] = useState({ accessMode: workbook.accessMode, allowedRoles: workbook.allowedRoles, division: workbook.division });

  const setDoc = useCallback((next: DocState) => {
    docRef.current = next;
    setDocState(next);
  }, []);

  const commit = useCallback(
    (fn: (d: DocState) => DocState) => {
      if (!canEdit) return;
      const prev = docRef.current;
      const next = fn(prev);
      if (next === prev) return;
      past.current = [...past.current.slice(-(HISTORY_LIMIT - 1)), prev];
      future.current = [];
      setDoc(next);
      seq.current++;
      setHistoryTick((n) => n + 1);
      setSaveState((s) => (s === "conflict" ? s : "dirty"));
    },
    [canEdit, setDoc]
  );

  const [active, setActive] = useState(0);
  const tabIdx = Math.min(active, doc.tabs.length - 1);
  const tab = doc.tabs[tabIdx];

  const updateTab = useCallback((idx: number, fn: (t: TabState) => TabState) => commit((d) => ({ ...d, tabs: d.tabs.map((t, i) => (i === idx ? fn(t) : t)) })), [commit]);

  const undo = useCallback(() => {
    const prev = past.current.pop();
    if (!prev) return;
    future.current.push(docRef.current);
    setDoc(prev);
    seq.current++;
    setHistoryTick((n) => n + 1);
    setSaveState((s) => (s === "conflict" ? s : "dirty"));
  }, [setDoc]);
  const redo = useCallback(() => {
    const next = future.current.pop();
    if (!next) return;
    past.current.push(docRef.current);
    setDoc(next);
    seq.current++;
    setHistoryTick((n) => n + 1);
    setSaveState((s) => (s === "conflict" ? s : "dirty"));
  }, [setDoc]);

  /** Terapkan data server baru ke dokumen lokal + riwayat undo tanpa menimpa suntingan tertunda. */
  const absorbServer = useCallback(
    (base: ServerState, next: ServerState) => {
      const ids = idByKey.current;
      const merged = rebaseDoc(docRef.current, ids, base, next);
      past.current = past.current.map((d) => rebaseDoc(d, ids, base, next).doc);
      future.current = future.current.map((d) => rebaseDoc(d, ids, base, next).doc);
      idByKey.current = merged.idByKey;
      serverRef.current = next;
      if (merged.doc !== docRef.current) setDoc(merged.doc);
      setActive((a) => Math.min(a, merged.doc.tabs.length - 1));
    },
    [setDoc]
  );

  const save = useCallback(async (): Promise<boolean> => {
    if (inflight.current) return inflight.current;
    const run = (async () => {
      const seqAt = seq.current;
      const snap = docRef.current;
      const keys = snap.tabs.map((t) => t.key);
      const server = serverRef.current;
      const idOf = (k: string) => idByKey.current.get(k);
      const title = snap.title.trim() || "Lembar Kerja Tanpa Judul";
      setSaveState("saving");
      try {
        // Perubahan struktur (tab, ukuran) → simpan utuh dengan cek versi; selain itu kirim per sel saja.
        const structural = hasStructuralChanges(snap, idOf, server);
        let res: Response;
        if (structural) {
          res = await fetch(`/api/lembar-kerja/${wbId}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              baseVersion: server.version,
              title,
              tabs: snap.tabs.map((t) => ({ id: idOf(t.key), name: t.name, accentColor: t.accentColor, freezeHeader: t.freezeHeader, rowCount: t.rowCount, colCount: t.colCount, columns: t.columns, cells: t.cells })),
            }),
          });
        } else {
          const patches = diffCells(snap, idOf, server);
          if (!patches.length && title === server.title) {
            savedSeq.current = seqAt;
            setSaveError(null);
            setSaveState(seq.current === seqAt ? "saved" : "dirty");
            return true;
          }
          res = await fetch(`/api/lembar-kerja/${wbId}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ baseVersion: server.version, ...(title !== server.title ? { title } : {}), patches }),
          });
        }
        const body = await res.json().catch(() => ({}));
        if (res.ok) {
          const next = toServerState(body.version, title, body.tabs as SheetTabDto[]);
          if (structural) {
            (body.tabs as SheetTabDto[]).forEach((bt, i) => keys[i] && idByKey.current.set(keys[i], bt.id));
            serverRef.current = next;
          } else {
            // Dasar = isi yang dikirim: sel yang ditolak (konflik) atau diubah rekan ikut nilai server.
            const sent = toServerState(server.version, title, snap.tabs.filter((t) => idOf(t.key)).map((t) => ({ id: idOf(t.key)!, name: t.name, accentColor: t.accentColor, freezeHeader: t.freezeHeader, rowCount: t.rowCount, colCount: t.colCount, columns: t.columns, cells: t.cells })));
            absorbServer(sent, next);
            const conflicts = (body.conflicts as Array<{ key: string }> | undefined) ?? [];
            if (conflicts.length) showToast(conflicts.length === 1 ? `Sel ${conflicts[0].key} baru saja diubah anggota lain — nilai terbaru dipertahankan.` : `${conflicts.length} sel baru saja diubah anggota lain — nilai terbaru dipertahankan.`);
          }
          conflictRetries.current = 0;
          savedSeq.current = seqAt;
          setSaveError(null);
          setSaveState(seq.current === seqAt ? "saved" : "dirty");
          return true;
        }
        if (res.status === 409 && body.conflict) {
          // Versi bentrok saat simpan struktur: gabungkan perubahan rekan lalu coba lagi otomatis.
          if (conflictRetries.current < 2) {
            conflictRetries.current++;
            const latest = await fetch(`/api/lembar-kerja/${wbId}`, { cache: "no-store" });
            const lb = await latest.json().catch(() => ({}));
            if (latest.ok) {
              const wb = lb.workbook as SheetWorkbookDto;
              absorbServer(serverRef.current, toServerState(wb.version, wb.title, wb.tabs));
              setSaveState("dirty");
              return false;
            }
          }
          setSaveState("conflict");
          setSaveError(body.error ?? "Ada perubahan dari anggota tim lain.");
          return false;
        }
        setSaveState("error");
        setSaveError(body.error ?? "Lembar Kerja gagal disimpan.");
        return false;
      } catch {
        setSaveState("error");
        setSaveError("Koneksi bermasalah saat menyimpan. Perubahan akan dicoba lagi.");
        return false;
      }
    })();
    inflight.current = run;
    const ok = await run;
    inflight.current = null;
    return ok;
  }, [wbId, absorbServer]);

  // Autosave debounce 800 ms setelah perubahan terakhir.
  useEffect(() => {
    if (saveState !== "dirty" || !canEdit) return;
    const t = window.setTimeout(() => void save(), 800);
    return () => window.clearTimeout(t);
  }, [saveState, doc, save, canEdit]);

  // Gagal karena koneksi: coba lagi otomatis tiap 5 detik.
  useEffect(() => {
    if (saveState !== "error") return;
    const t = window.setTimeout(() => setSaveState("dirty"), 5000);
    return () => window.clearTimeout(t);
  }, [saveState]);

  const flush = useCallback(async () => {
    for (let i = 0; i < 4; i++) {
      if (inflight.current) await inflight.current;
      if (seq.current === savedSeq.current) return true;
      if (!(await save())) return false;
    }
    return seq.current === savedSeq.current;
  }, [save]);

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (seq.current !== savedSeq.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, []);

  const replaceFromServer = useCallback(
    (ver: number, tabs: SheetTabDto[], title?: string) => {
      const next: DocState = { title: title ?? docRef.current.title, tabs: tabs.map(toTab) };
      idByKey.current = new Map(next.tabs.map((t, i) => [t.key, tabs[i].id]));
      serverRef.current = toServerState(ver, next.title, tabs);
      conflictRetries.current = 0;
      past.current = [];
      future.current = [];
      setDoc(next);
      seq.current++;
      savedSeq.current = seq.current;
      setHistoryTick((n) => n + 1);
      setSaveState("saved");
      setSaveError(null);
      setActive((a) => Math.min(a, next.tabs.length - 1));
    },
    [setDoc]
  );

  async function reloadLatest() {
    try {
      const res = await fetch(`/api/lembar-kerja/${wbId}`, { cache: "no-store" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? "Versi terbaru gagal dimuat.");
      const wb = body.workbook as SheetWorkbookDto;
      replaceFromServer(wb.version, wb.tabs, wb.title);
      setMeta({ accessMode: wb.accessMode, allowedRoles: wb.allowedRoles, division: wb.division });
      showToast("Versi terbaru dimuat.");
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Versi terbaru gagal dimuat.");
    }
  }

  /* ── Evaluasi rumus ── */
  const [importMap, setImportMap] = useState<Map<string, ImportValue>>(() => new Map());
  const importInflight = useRef(new Set<string>());
  const evaluator = useMemo(() => new SheetEvaluator(doc.tabs.map(asLike), { imports: (id, r) => importMap.get(importKey(id, r)) }), [doc.tabs, importMap]);
  const values = useMemo(() => evaluator.evaluateTab(tabIdx), [evaluator, tabIdx]);

  // IMPORTRANGE: ambil rentang yang belum ada dari server (izin dicek per sumber di server).
  const fetchImports = useCallback(async (reqs: Array<{ workbookId: string; range: string }>) => {
    const todo = reqs.filter((r) => !importInflight.current.has(importKey(r.workbookId, r.range))).slice(0, 20);
    if (!todo.length) return;
    todo.forEach((r) => importInflight.current.add(importKey(r.workbookId, r.range)));
    try {
      const res = await fetch("/api/lembar-kerja/import-range", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ requests: todo }) });
      const body = await res.json().catch(() => ({}));
      setImportMap((prev) => {
        const next = new Map(prev);
        if (res.ok) for (const it of body.results as Array<{ key: string; values?: SheetValue[][]; error?: SheetError }>) next.set(it.key, it.values ?? it.error ?? { error: "#REF!" });
        else todo.forEach((r) => next.set(importKey(r.workbookId, r.range), { error: "#REF!", detail: res.status === 401 ? "Sesi berakhir" : "Gagal memuat" }));
        return next;
      });
    } catch {
      setImportMap((prev) => {
        const next = new Map(prev);
        todo.forEach((r) => next.set(importKey(r.workbookId, r.range), { error: "#REF!", detail: "Gagal memuat" }));
        return next;
      });
    } finally {
      todo.forEach((r) => importInflight.current.delete(importKey(r.workbookId, r.range)));
    }
  }, []);
  useEffect(() => {
    if (evaluator.pendingImports.size) void fetchImports([...evaluator.pendingImports.values()]);
  }, [evaluator, values, fetchImports]);
  // Segarkan data IMPORTRANGE tiap 60 detik selama halaman terlihat.
  useEffect(() => {
    const t = window.setInterval(() => {
      if (document.visibilityState !== "visible" || !importMap.size) return;
      void fetchImports([...importMap.keys()].map((k) => ({ workbookId: k.slice(0, k.indexOf("|")), range: k.slice(k.indexOf("|") + 1) })));
    }, 60_000);
    return () => window.clearInterval(t);
  }, [importMap, fetchImports]);
  const memberMap = useMemo(() => new Map(members.map((m) => [m.name.toLowerCase(), m])), [members]);

  /* ── Seleksi & pengeditan ── */
  const [sel, setSel] = useState<Pos>({ c: 0, r: 0 });
  const [ext, setExt] = useState<Pos>({ c: 0, r: 0 });
  const range = toRange(sel, ext);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [suggestIdx, setSuggestIdx] = useState(0);
  const [suggestNav, setSuggestNav] = useState(false);
  const sinkRef = useRef<HTMLTextAreaElement>(null);
  const cellInputRef = useRef<HTMLInputElement | HTMLSelectElement>(null);
  const barRef = useRef<HTMLInputElement>(null);
  const dragging = useRef(false);
  const clip = useRef<{ text: string; cells: SheetCell[][] } | null>(null);
  const activeKey = cellKey(sel.c, sel.r);
  const activeCell = tab.cells[activeKey];
  const activeRaw = activeCell?.raw ?? "";

  const focusSink = useCallback(() => sinkRef.current?.focus({ preventScroll: true }), []);

  const clamp = useCallback((p: Pos): Pos => ({ c: Math.max(0, Math.min(tab.colCount - 1, p.c)), r: Math.max(0, Math.min(tab.rowCount - 1, p.r)) }), [tab.colCount, tab.rowCount]);

  const select = useCallback(
    (p: Pos, extend = false) => {
      const q = clamp(p);
      if (extend) setExt(q);
      else {
        setSel(q);
        setExt(q);
      }
    },
    [clamp]
  );

  useEffect(() => {
    setSel({ c: 0, r: 0 });
    setExt({ c: 0, r: 0 });
    setEditing(null);
  }, [tabIdx]);

  const startEdit = useCallback(
    (p: Pos, initial?: string, source: "cell" | "bar" = "cell") => {
      if (!canEdit) return;
      const cell = tab.cells[cellKey(p.c, p.r)];
      const picker = initial === undefined && source === "cell" && cell?.format === "dropdown" && !(cell.raw ?? "").startsWith("=");
      setEditing({ pos: p, value: initial ?? cell?.raw ?? "", source, quick: initial !== undefined, picker });
      setSuggestIdx(0);
      setSuggestNav(false);
    },
    [canEdit, tab.cells]
  );

  useEffect(() => {
    if (editing?.source === "cell") {
      const el = cellInputRef.current;
      if (el) {
        el.focus({ preventScroll: true });
        if (el instanceof HTMLInputElement) {
          const n = el.value.length;
          el.setSelectionRange(n, n);
        }
      }
    }
  }, [editing?.source, editing?.pos.c, editing?.pos.r, editing?.picker]);

  /* ── Filter kolom (tampilan lokal, data asli tidak berubah) ── */
  const [filters, setFilters] = useState<Record<string, ColumnFilters>>({});
  const tabFilters = filters[tab.key];
  const region = useMemo(() => dataRegion(tab, values), [tab, values]);
  const shownRows = useMemo(() => visibleRows(tab, values, tabFilters, region), [tab, values, tabFilters, region]);
  const filteredCols = useMemo(() => new Set(Object.keys(tabFilters ?? {}).map(Number)), [tabFilters]);

  const move = useCallback(
    (dc: number, dr: number) => {
      if (shownRows && dr) {
        const idx = shownRows.indexOf(sel.r);
        const ni = Math.max(0, Math.min(shownRows.length - 1, (idx < 0 ? 0 : idx) + dr));
        select({ c: sel.c + dc, r: shownRows[ni] ?? sel.r });
        return;
      }
      select({ c: sel.c + dc, r: sel.r + dr });
    },
    [select, sel.c, sel.r, shownRows]
  );

  const commitEdit = useCallback(
    (dir: "down" | "right" | "left" | "up" | null, valueOverride?: string) => {
      const ed = editing;
      if (!ed) return;
      const value = valueOverride ?? ed.value;
      const original = tab.cells[cellKey(ed.pos.c, ed.pos.r)]?.raw ?? "";
      if (value !== original) updateTab(tabIdx, (t) => setCellRaw(t, ed.pos.c, ed.pos.r, value, members));
      setEditing(null);
      const p = ed.pos;
      if (dir === "down") select({ c: p.c, r: p.r + 1 });
      else if (dir === "up") select({ c: p.c, r: p.r - 1 });
      else if (dir === "right") select({ c: p.c + 1, r: p.r });
      else if (dir === "left") select({ c: p.c - 1, r: p.r });
      else select(p);
      window.setTimeout(focusSink, 0);
    },
    [editing, tab.cells, updateTab, tabIdx, members, select, focusSink]
  );

  const cancelEdit = useCallback(() => {
    setEditing(null);
    window.setTimeout(focusSink, 0);
  }, [focusSink]);

  /* ── Saran rumus & Smart Chip ── */
  const suggestions = useMemo(() => {
    if (!editing) return null;
    const v = editing.value;
    if (v.startsWith("=")) {
      const m = /(^|[=(,;+\-*/&<> ])([A-Za-z]+)$/.exec(v);
      if (v === "=") return { kind: "fn" as const, token: "", items: SHEET_FUNCTIONS };
      if (!m) return null;
      const token = m[2].toUpperCase();
      const items = SHEET_FUNCTIONS.filter((f) => f.name.startsWith(token) && f.name !== token);
      return items.length ? { kind: "fn" as const, token: m[2], items } : null;
    }
    if (v.startsWith("@")) {
      const q = v.slice(1).trim().toLowerCase();
      const items = members.filter((m) => m.name.toLowerCase().includes(q)).slice(0, 8);
      return items.length ? { kind: "member" as const, token: q, items } : null;
    }
    return null;
  }, [editing, members]);

  const applySuggestion = useCallback(
    (i: number) => {
      if (!editing || !suggestions) return;
      if (suggestions.kind === "fn") {
        const f = suggestions.items[i];
        if (!f) return;
        const base = editing.value.slice(0, editing.value.length - suggestions.token.length);
        setEditing({ ...editing, value: `${base}${f.name}(` });
        setSuggestIdx(0);
        setSuggestNav(false);
        window.setTimeout(() => (editing.source === "bar" ? barRef.current : cellInputRef.current)?.focus(), 0);
      } else {
        const m = suggestions.items[i];
        if (!m) return;
        const ed = editing;
        updateTab(tabIdx, (t) => updateCells(t, [cellKey(ed.pos.c, ed.pos.r)], (cell) => ({ ...cell, raw: `@${m.name}`, format: "member", options: undefined })));
        setEditing(null);
        select({ c: ed.pos.c, r: ed.pos.r + 1 });
        window.setTimeout(focusSink, 0);
      }
    },
    [editing, suggestions, updateTab, tabIdx, select, focusSink]
  );

  function onEditKey(e: React.KeyboardEvent<HTMLInputElement | HTMLSelectElement>) {
    if (!editing) return;
    if (suggestions && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      e.preventDefault();
      setSuggestNav(true);
      setSuggestIdx((i) => (i + (e.key === "ArrowDown" ? 1 : -1) + suggestions.items.length) % suggestions.items.length);
      return;
    }
    if (suggestions && (e.key === "Tab" || (e.key === "Enter" && (suggestNav || suggestions.kind === "member")))) {
      e.preventDefault();
      applySuggestion(suggestIdx);
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      commitEdit(e.shiftKey ? "up" : "down");
    } else if (e.key === "Tab") {
      e.preventDefault();
      commitEdit(e.shiftKey ? "left" : "right");
    } else if (e.key === "Escape") {
      e.preventDefault();
      cancelEdit();
    } else if (editing.quick && editing.source === "cell" && ["ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight"].includes(e.key)) {
      e.preventDefault();
      commitEdit(e.key === "ArrowDown" ? "down" : e.key === "ArrowUp" ? "up" : e.key === "ArrowLeft" ? "left" : "right");
    }
  }

  /* ── Operasi rentang ── */
  const toggleCheckbox = useCallback(
    (p: Pos) => {
      select(p);
      if (!canEdit) return;
      updateTab(tabIdx, (t) => updateCells(t, [cellKey(p.c, p.r)], (cell) => ({ ...cell, raw: cell.raw === "TRUE" ? "FALSE" : "TRUE" })));
    },
    [select, canEdit, updateTab, tabIdx]
  );

  const clearSelection = useCallback(() => updateTab(tabIdx, (t) => clearRange(t, range)), [updateTab, tabIdx, range]);

  function copySelection(e: React.ClipboardEvent, cut = false) {
    if (editing) return;
    e.preventDefault();
    const rows: string[][] = [];
    const cells: SheetCell[][] = [];
    for (let r = range.r1; r <= range.r2; r++) {
      const row: string[] = [];
      const crow: SheetCell[] = [];
      for (let c = range.c1; c <= range.c2; c++) {
        const k = cellKey(c, r);
        const cell = tab.cells[k];
        row.push(formatSheetValue(values.get(k) ?? null, cell?.format));
        crow.push(cell ? { ...cell } : { raw: "" });
      }
      rows.push(row);
      cells.push(crow);
    }
    const text = toTsv(rows);
    e.clipboardData.setData("text/plain", text);
    clip.current = { text, cells };
    if (cut && canEdit) clearSelection();
  }

  function pasteText(e: React.ClipboardEvent) {
    if (editing || !canEdit) return;
    e.preventDefault();
    const text = e.clipboardData.getData("text/plain");
    if (!text) return;
    let matrix: Array<Array<string | SheetCell>> = clip.current?.text === text ? clip.current.cells : parseTsv(text);
    // Satu nilai ditempel ke rentang terpilih: isi seluruh rentang.
    if (matrix.length === 1 && matrix[0].length === 1 && (range.c1 !== range.c2 || range.r1 !== range.r2)) {
      matrix = Array.from({ length: range.r2 - range.r1 + 1 }, () => Array.from({ length: range.c2 - range.c1 + 1 }, () => matrix[0][0]));
    }
    const at = { c: range.c1, r: range.r1 };
    let res: ReturnType<typeof pasteMatrix> | null = null;
    updateTab(tabIdx, (t) => {
      res = pasteMatrix(t, at, matrix, members);
      return res.tab;
    });
    const done = res as ReturnType<typeof pasteMatrix> | null;
    if (done) {
      setSel({ c: done.range.c1, r: done.range.r1 });
      setExt({ c: done.range.c2, r: done.range.r2 });
      if (done.truncated) showToast(`Sebagian data tidak ditempel: batas ${SHEET_MAX_ROWS.toLocaleString("id-ID")} baris × ${SHEET_MAX_COLS} kolom.`);
    }
  }

  function onGridKey(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (editing) return;
    const mod = e.ctrlKey || e.metaKey;
    const k = e.key;
    if (mod && (k === "z" || k === "Z")) {
      e.preventDefault();
      if (e.shiftKey) redo();
      else undo();
      return;
    }
    if (mod && (k === "y" || k === "Y")) {
      e.preventDefault();
      redo();
      return;
    }
    if (mod && (k === "b" || k === "B")) {
      e.preventDefault();
      toggleStyle("bold");
      return;
    }
    if (mod && (k === "i" || k === "I")) {
      e.preventDefault();
      toggleStyle("italic");
      return;
    }
    if (mod && (k === "a" || k === "A")) {
      e.preventDefault();
      setSel({ c: 0, r: 0 });
      setExt({ c: tab.colCount - 1, r: tab.rowCount - 1 });
      return;
    }
    if (mod) return; // biarkan Ctrl+C / Ctrl+V / Ctrl+X ditangani event clipboard
    switch (k) {
      case "ArrowUp":
      case "ArrowDown":
      case "ArrowLeft":
      case "ArrowRight": {
        e.preventDefault();
        const dc = k === "ArrowLeft" ? -1 : k === "ArrowRight" ? 1 : 0;
        const dr = k === "ArrowUp" ? -1 : k === "ArrowDown" ? 1 : 0;
        if (e.shiftKey) select({ c: ext.c + dc, r: ext.r + dr }, true);
        else move(dc, dr);
        return;
      }
      case "Tab":
        e.preventDefault();
        move(e.shiftKey ? -1 : 1, 0);
        return;
      case "Enter":
        e.preventDefault();
        if (canEdit) startEdit(sel);
        else move(0, e.shiftKey ? -1 : 1);
        return;
      case "F2":
        e.preventDefault();
        startEdit(sel);
        return;
      case "Escape":
        setExt(sel);
        return;
      case "Delete":
      case "Backspace":
        e.preventDefault();
        if (canEdit) clearSelection();
        return;
      case " ":
        if (activeCell?.format === "checkbox" && canEdit) {
          e.preventDefault();
          toggleCheckbox(sel);
          return;
        }
        break;
    }
    if (k.length === 1 && canEdit) {
      e.preventDefault();
      startEdit(sel, k);
    }
  }

  const onCellPointerDown = useCallback(
    (p: Pos, e: React.PointerEvent) => {
      if (e.button !== 0) return;
      const wasActive = sel.c === p.c && sel.r === p.r && sel.c === ext.c && sel.r === ext.r;
      if (editing) {
        if (editing.pos.c === p.c && editing.pos.r === p.r && editing.source === "cell") return;
        commitEdit(null);
      }
      e.preventDefault();
      if (e.shiftKey) select(p, true);
      else select(p);
      if (e.pointerType === "mouse") dragging.current = true;
      focusSink();
      // Klik kedua pada sel aktif: dropdown dibuka (mouse) atau sel langsung diedit (sentuh).
      if (wasActive && !e.shiftKey && canEdit) {
        const cell = tab.cells[cellKey(p.c, p.r)];
        if (e.pointerType !== "mouse" || cell?.format === "dropdown") window.setTimeout(() => startEdit(p), 0);
      }
    },
    [sel, ext, editing, commitEdit, select, focusSink, canEdit, tab.cells, startEdit]
  );

  const onCellPointerEnter = useCallback(
    (p: Pos, e: React.PointerEvent) => {
      if (dragging.current && e.buttons === 1) select(p, true);
    },
    [select]
  );

  useEffect(() => {
    const up = () => (dragging.current = false);
    window.addEventListener("pointerup", up);
    return () => window.removeEventListener("pointerup", up);
  }, []);

  /* ── Toolbar ── */
  function toggleStyle(key: "bold" | "italic") {
    const on = allStyled(tab, range, key);
    updateTab(tabIdx, (t) => applyStyle(t, range, { [key]: on ? null : true }));
  }
  const setAlign = (align: "left" | "center" | "right") => updateTab(tabIdx, (t) => applyStyle(t, range, { align: activeCell?.style?.align === align ? null : align }));
  const setHighlight = (bg: CellHighlight | null) => updateTab(tabIdx, (t) => applyStyle(t, range, { bg }));
  const setFormat = (f: CellFormat) => updateTab(tabIdx, (t) => applyFormat(t, range, f));
  const toggleCheckboxFormat = () => {
    const all = rangeKeys(range).every((k) => tab.cells[k]?.format === "checkbox");
    updateTab(tabIdx, (t) => applyFormat(t, range, all ? "text" : "checkbox"));
  };
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const addRow = () => updateTab(tabIdx, (t) => (t.rowCount >= SHEET_MAX_ROWS ? t : { ...t, rowCount: t.rowCount + 1 }));
  const addCol = () => updateTab(tabIdx, (t) => (t.colCount >= SHEET_MAX_COLS ? t : { ...t, colCount: t.colCount + 1 }));
  const toggleFreeze = () => updateTab(tabIdx, (t) => ({ ...t, freezeHeader: !t.freezeHeader }));
  const currentFormat: CellFormat = activeCell?.format && FORMAT_OPTIONS.some((f) => f.key === activeCell.format) ? activeCell.format : "text";

  /* ── Tab bawah ── */
  const [renameIdx, setRenameIdx] = useState<number | null>(null);
  const [deleteIdx, setDeleteIdx] = useState<number | null>(null);
  function addTab() {
    if (doc.tabs.length >= SHEET_MAX_TABS) return showToast(`Maksimal ${SHEET_MAX_TABS} tab per Lembar Kerja.`);
    commit((d) => ({ ...d, tabs: [...d.tabs, { key: newTabKey(), name: uniqueTabName(d.tabs), accentColor: null, freezeHeader: true, rowCount: 30, colCount: 12, columns: {}, cells: {} }] }));
    setActive(doc.tabs.length);
  }
  function duplicateTab(i: number) {
    if (doc.tabs.length >= SHEET_MAX_TABS) return showToast(`Maksimal ${SHEET_MAX_TABS} tab per Lembar Kerja.`);
    commit((d) => {
      const src = d.tabs[i];
      const copy: TabState = { ...src, key: newTabKey(), name: uniqueTabName(d.tabs, `${src.name.slice(0, 30)} (salinan)`.replace(/\s+\(salinan\)$/, " salinan")), cells: { ...src.cells }, columns: { ...src.columns } };
      const tabs = [...d.tabs];
      tabs.splice(i + 1, 0, copy);
      return { ...d, tabs };
    });
    setActive(i + 1);
  }
  function deleteTab(i: number) {
    if (doc.tabs.length <= 1) return;
    commit((d) => ({ ...d, tabs: d.tabs.filter((_, j) => j !== i) }));
    setActive((a) => (a >= i ? Math.max(0, a - 1) : a));
    setDeleteIdx(null);
  }

  /* ── Kehadiran, multi-kursor & perubahan rekan (polling 3 detik saat tab terlihat) ── */
  const [viewers, setViewers] = useState<Viewer[]>([]);
  const activeKeyRef = useRef(activeKey);
  activeKeyRef.current = activeKey;
  const activeTabIdRef = useRef<string | undefined>(undefined);
  activeTabIdRef.current = idByKey.current.get(tab.key);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const commentStamp = useRef<string | null>(null);
  const loadComments = useCallback(async () => {
    try {
      const res = await fetch(`/api/lembar-kerja/${wbId}/comments`, { cache: "no-store" });
      if (res.ok) setComments(((await res.json()).comments ?? []) as CommentItem[]);
    } catch {
      /* komentar dimuat ulang pada detak berikutnya */
    }
  }, [wbId]);
  const pullLatest = useCallback(async () => {
    if (inflight.current) return;
    try {
      const res = await fetch(`/api/lembar-kerja/${wbId}`, { cache: "no-store" });
      if (!res.ok || inflight.current) return;
      const wb = (await res.json()).workbook as SheetWorkbookDto;
      if (wb.version <= serverRef.current.version) return;
      absorbServer(serverRef.current, toServerState(wb.version, wb.title, wb.tabs));
      setMeta({ accessMode: wb.accessMode, allowedRoles: wb.allowedRoles, division: wb.division });
    } catch {
      /* dicoba lagi pada detak berikutnya */
    }
  }, [wbId, absorbServer]);
  const beatRef = useRef<() => void>(() => {});
  useEffect(() => {
    let stopped = false;
    let busy = false;
    const beat = async () => {
      if (document.visibilityState !== "visible" || busy) return;
      busy = true;
      try {
        const res = await fetch(`/api/lembar-kerja/${wbId}/presence`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ activeCell: activeKeyRef.current, activeTabId: activeTabIdRef.current }) });
        if (!res.ok || stopped) return;
        const body = await res.json();
        setViewers(body.viewers ?? []);
        if (typeof body.version === "number" && body.version > serverRef.current.version) void pullLatest();
        if (typeof body.commentStamp === "string" && body.commentStamp !== commentStamp.current) {
          commentStamp.current = body.commentStamp;
          void loadComments();
        }
      } catch {
        /* kehadiran bersifat opsional */
      } finally {
        busy = false;
      }
    };
    beatRef.current = () => void beat();
    void beat();
    const t = window.setInterval(beat, 3_000);
    const onVis = () => document.visibilityState === "visible" && void beat();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      stopped = true;
      window.clearInterval(t);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [wbId, pullLatest, loadComments]);

  // Pindah tab → kabari rekan segera agar kursor tidak tertinggal di tab lama.
  useEffect(() => {
    const t = window.setTimeout(() => beatRef.current(), 150);
    return () => window.clearTimeout(t);
  }, [tab.key]);

  const peers = useMemo(() => {
    const id = idByKey.current.get(tab.key);
    const map = new Map<string, PeerCursor[]>();
    for (const v of viewers) {
      if (!v.activeCell || !id || v.activeTabId !== id) continue;
      const list = map.get(v.activeCell) ?? [];
      list.push({ id: v.id, name: v.name, color: peerColor(v.id) });
      map.set(v.activeCell, list);
    }
    return map;
  }, [viewers, tab.key]);

  /* ── Komentar sel ── */
  const tabId = idByKey.current.get(tab.key);
  const commentMarks = useMemo(() => {
    const m = new Map<string, number>();
    for (const c of comments) if (c.tabId === tabId && !c.resolved) m.set(c.cellKey, (m.get(c.cellKey) ?? 0) + 1);
    return m;
  }, [comments, tabId]);
  const [commentAt, setCommentAt] = useState<{ tabId: string; key: string; anchor: DOMRect | null } | null>(null);
  const cellRect = (key: string) => (document.querySelector(`[data-sheet-grid] [data-cell="${key}"]`) as HTMLElement | null)?.getBoundingClientRect() ?? null;
  function openComments(p: Pos) {
    const id = idByKey.current.get(tab.key);
    if (!id) return showToast("Tab baru sedang disimpan — coba lagi sebentar.");
    select(p);
    setCommentAt({ tabId: id, key: cellKey(p.c, p.r), anchor: cellRect(cellKey(p.c, p.r)) });
  }
  const thread = commentAt ? comments.filter((c) => c.tabId === commentAt.tabId && c.cellKey === commentAt.key) : [];
  async function commentRequest(method: "POST" | "PATCH" | "DELETE", payload: object): Promise<{ ok: boolean; body: Record<string, unknown>; error: string | null }> {
    try {
      const res = await fetch(`/api/lembar-kerja/${wbId}/comments`, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const body = await res.json().catch(() => ({}));
      return { ok: res.ok, body, error: res.ok ? null : String(body.error ?? "Komentar gagal diproses.") };
    } catch {
      return { ok: false, body: {}, error: "Koneksi bermasalah. Coba lagi." };
    }
  }

  /* ── Menu kolom (urutkan & filter) dan menu klik kanan ── */
  const [colMenu, setColMenu] = useState<{ c: number; anchor: DOMRect | null } | null>(null);
  const [ctxMenu, setCtxMenu] = useState<{ p: Pos; at: { x: number; y: number } } | null>(null);
  function sortColumn(c: number, dir: "asc" | "desc") {
    if (!canEdit) return;
    if (!region || region.r2 - region.r1 < 1) return showToast("Belum ada cukup baris data untuk diurutkan.");
    updateTab(tabIdx, (t) => sortRegion(t, values, region, c, dir));
    showToast(`Baris ${region.r1 + 1}–${region.r2 + 1} diurutkan berdasarkan kolom ${colLabel(c)}. Judul & baris ringkasan tidak berpindah.`);
  }
  function applyFilter(c: number, allowed: string[] | null) {
    setFilters((prev) => {
      const cur = { ...(prev[tab.key] ?? {}) };
      if (allowed === null) delete cur[c];
      else cur[c] = allowed;
      return { ...prev, [tab.key]: cur };
    });
  }

  /* ── Dialog & ekspor ── */
  const [historyOpen, setHistoryOpen] = useState(false);
  const [accessOpen, setAccessOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  function showToast(msg: string) {
    setToast(msg);
  }
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(t);
  }, [toast]);

  const importRef = useRef<HTMLInputElement>(null);
  const [importing, setImporting] = useState(false);
  async function exportXlsx() {
    try {
      await exportWorkbookXlsx(doc, (i) => evaluator.evaluateTab(i), `${safeFile(doc.title)}.xlsx`);
    } catch {
      showToast("Ekspor Excel gagal. Coba lagi.");
    }
  }
  async function onImportFile(file: File | undefined) {
    if (!file || !canEdit) return;
    const slots = SHEET_MAX_TABS - docRef.current.tabs.length;
    if (slots <= 0) return showToast(`Maksimal ${SHEET_MAX_TABS} tab per Lembar Kerja.`);
    setImporting(true);
    try {
      const res = await importSheetFile(file, docRef.current.tabs.map((t) => t.name), slots);
      if (!res.tabs.length) return showToast("File tidak berisi lembar yang bisa diimpor.");
      const first = docRef.current.tabs.length;
      commit((d) => ({ ...d, tabs: [...d.tabs, ...res.tabs] }));
      setActive(first);
      const notes = [res.truncated ? `dipotong ke ${SHEET_MAX_ROWS.toLocaleString("id-ID")} baris × ${SHEET_MAX_COLS} kolom` : "", res.skippedSheets ? `${res.skippedSheets} lembar dilewati (batas ${SHEET_MAX_TABS} tab)` : ""].filter(Boolean);
      showToast(`${res.tabs.length} tab diimpor dari ${file.name}${notes.length ? ` — ${notes.join("; ")}` : ""}.`);
    } catch (e) {
      showToast(e instanceof Error ? e.message : "File gagal diimpor.");
    } finally {
      setImporting(false);
      if (importRef.current) importRef.current.value = "";
    }
  }

  function exportCsv() {
    const { lastCol, lastRow } = usedBounds(asLike(tab));
    const matrix: string[][] = [];
    for (let r = 0; r <= lastRow; r++) {
      const row: string[] = [];
      for (let c = 0; c <= lastCol; c++) {
        const k = cellKey(c, r);
        const cell = tab.cells[k];
        const v = values.get(k) ?? null;
        row.push(cell?.format === "checkbox" && typeof v === "boolean" ? (v ? "TRUE" : "FALSE") : formatSheetValue(v, cell?.format));
      }
      matrix.push(row);
    }
    const blob = new Blob([toCsv(matrix)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${safeFile(doc.title)} - ${safeFile(tab.name)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  /* ── Name Box ── */
  const [nameBox, setNameBox] = useState<string | null>(null);
  function jumpTo(text: string) {
    const [a, b] = text.trim().toUpperCase().split(":");
    const p = parseCellKey(a ?? "");
    if (!p) return showToast("Referensi sel tidak dikenali (contoh: B4 atau A1:C5).");
    const q = b ? parseCellKey(b) : null;
    setSel(clamp(p));
    setExt(clamp(q ?? p));
    setNameBox(null);
    focusSink();
  }

  /* ── Render editor sel ── */
  const editingPos = editing?.source === "cell" ? editing.pos : null;
  const editorNode = editing && editing.source === "cell" ? (
    editing.picker ? (
      <select
        ref={cellInputRef as React.RefObject<HTMLSelectElement>}
        value={editing.value}
        onChange={(e) => commitEdit(null, e.target.value)}
        onKeyDown={onEditKey}
        onBlur={() => setEditing(null)}
        className="absolute inset-0 z-[2] h-full w-full border-2 border-[#15634D] bg-white px-1.5 text-[13px] text-[#1F2A27] outline-none dark:border-[#34D399] dark:bg-[#0B1714] dark:text-[#E6EEEA]"
        aria-label={`Pilihan untuk sel ${cellKey(editing.pos.c, editing.pos.r)}`}
        data-sheet-cell-select=""
      >
        <option value="">—</option>
        {(tab.cells[cellKey(editing.pos.c, editing.pos.r)]?.options ?? []).map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    ) : (
      <input
        ref={cellInputRef as React.RefObject<HTMLInputElement>}
        value={editing.value}
        onChange={(e) => {
          setEditing({ ...editing, value: e.target.value });
          setSuggestIdx(0);
          setSuggestNav(false);
        }}
        onKeyDown={onEditKey}
        onBlur={() => commitEdit(null)}
        className="absolute inset-0 z-[2] h-full w-full border-2 border-[#15634D] bg-white px-2 text-base text-[#1F2A27] outline-none md:text-[13px] dark:border-[#34D399] dark:bg-[#0B1714] dark:text-[#E6EEEA]"
        aria-label={`Isi sel ${cellKey(editing.pos.c, editing.pos.r)}`}
        spellCheck={false}
        autoComplete="off"
        data-sheet-cell-input=""
      />
    )
  ) : null;

  const barValue = editing ? editing.value : activeRaw;
  const canUndo = past.current.length > 0;
  const canRedo = future.current.length > 0;

  return (
    <div className="relative space-y-3" data-sheet-editor="" data-sheet-permission={canEdit ? "EDIT" : "VIEW"}>
      <textarea
        ref={sinkRef}
        className="pointer-events-none absolute left-0 top-0 h-px w-px resize-none opacity-0"
        aria-label="Navigasi grid Lembar Kerja"
        inputMode="none"
        value=""
        onChange={() => undefined}
        onKeyDown={onGridKey}
        onCopy={(e) => copySelection(e)}
        onCut={(e) => copySelection(e, true)}
        onPaste={pasteText}
        data-sheet-keys=""
      />

      {/* 1 ── Header & Collaboration Bar */}
      <header className="rounded-2xl border border-[#E2EAE6] bg-white p-3 sm:p-4 dark:border-[#1E332B] dark:bg-[#0F1D19]" data-sheet-header="">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-3">
          <div className="flex min-w-0 basis-full items-center gap-2 lg:basis-auto lg:flex-1">
            <Link href="/lembar-kerja" className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#2D3B36] hover:bg-black/[0.05] lg:h-10 lg:w-10 dark:text-[#C9D6D0] dark:hover:bg-white/[0.06]" aria-label="Kembali ke daftar Lembar Kerja" data-sheet-back="">
              <ArrowLeft className="h-5 w-5" aria-hidden />
            </Link>
            <div className="min-w-0 flex-1">
              {canEdit ? (
                <input
                  value={doc.title}
                  maxLength={120}
                  onChange={(e) => {
                    const v = e.target.value;
                    commit((d) => ({ ...d, title: v }));
                  }}
                  className="h-10 w-full min-w-0 truncate rounded-xl border border-transparent bg-transparent px-1.5 font-heading text-[17px] font-semibold text-[#111C18] outline-none hover:border-[#E2EAE6] focus:border-[#15634D] lg:text-[19px] dark:text-[#F1F5F3] dark:hover:border-[#1E332B]"
                  aria-label="Judul Lembar Kerja"
                  data-sheet-title=""
                />
              ) : (
                <h1 className="truncate px-1.5 font-heading text-[17px] font-semibold text-[#111C18] lg:text-[19px] dark:text-[#F1F5F3]" data-sheet-title="">
                  {doc.title}
                </h1>
              )}
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 px-1.5">
                <DivisionBadge division={meta.division} />
                <AccessBadge mode={meta.accessMode} />
                {!canEdit && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF3C7] px-2.5 py-1 text-[11.5px] font-semibold text-[#92400E] dark:bg-[#3A270B] dark:text-[#FBBF24]" data-sheet-readonly="">
                    <Lock className="h-3 w-3" aria-hidden /> Mode Lihat Saja
                  </span>
                )}
                {canEdit && <SaveIndicator state={saveState} />}
              </div>
            </div>
          </div>
          <div className="flex min-w-0 flex-1 items-center justify-between gap-2 lg:flex-none lg:justify-end">
            <div className="flex items-center -space-x-2" aria-label={viewers.length ? `${viewers.length} rekan sedang membuka` : "Tidak ada rekan lain yang membuka"} data-sheet-presence={viewers.length} data-tour="lembar-presence">
              {viewers.slice(0, 5).map((v) => (
                <span key={v.id} title={`${v.name}${v.activeCell ? ` · sel ${v.activeCell}` : ""}`} className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-white text-[11px] font-bold text-white dark:border-[#0F1D19]" style={{ backgroundColor: v.avatarColor }} data-sheet-viewer={v.name}>
                  {initials(v.name)}
                </span>
              ))}
              {viewers.length > 5 && <span className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-white bg-[#E2EAE6] text-[11px] font-bold text-[#2D3B36] dark:border-[#0F1D19] dark:bg-[#1E332B] dark:text-[#C9D6D0]">+{viewers.length - 5}</span>}
            </div>
            <div className="no-scrollbar flex min-w-0 items-center gap-2 overflow-x-auto">
              <button type="button" className={HEAD_BTN} onClick={() => setHistoryOpen(true)} aria-label="Riwayat Versi" data-sheet-open-history="">
                <History className="h-4 w-4" aria-hidden /> <span className="hidden sm:inline">Riwayat Versi</span>
              </button>
              {workbook.canManage && !readOnlyReason && (
                <button type="button" className={HEAD_BTN} onClick={() => setAccessOpen(true)} aria-label="Atur Akses" data-sheet-open-access="">
                  <Lock className="h-4 w-4" aria-hidden /> <span className="hidden sm:inline">Atur Akses</span>
                </button>
              )}
              {canEdit && (
                <>
                  <button type="button" className={HEAD_BTN} onClick={() => importRef.current?.click()} disabled={importing} aria-label="Impor file .xlsx atau .csv" data-sheet-import="">
                    <Upload className="h-4 w-4" aria-hidden /> <span className="hidden sm:inline">{importing ? "Mengimpor…" : "Impor"}</span>
                  </button>
                  <input ref={importRef} type="file" accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv" className="hidden" onChange={(e) => void onImportFile(e.target.files?.[0])} data-sheet-import-input="" />
                </>
              )}
              <DropdownMenu.Root>
                <DropdownMenu.Trigger asChild>
                  <button type="button" className={HEAD_BTN} aria-label="Ekspor" data-sheet-export="" data-tour="lembar-export">
                    <Download className="h-4 w-4" aria-hidden /> <span className="hidden sm:inline">Ekspor</span>
                    <ChevronDown className="hidden h-3.5 w-3.5 sm:block" aria-hidden />
                  </button>
                </DropdownMenu.Trigger>
                <DropdownMenu.Portal>
                  <DropdownMenu.Content align="end" sideOffset={6} className={MENU_CONTENT}>
                    <DropdownMenu.Item className={MENU_ITEM} onSelect={() => void exportXlsx()} data-sheet-export-xlsx="">
                      <FileSpreadsheet className="h-4 w-4" aria-hidden /> Excel .xlsx (semua tab)
                    </DropdownMenu.Item>
                    <DropdownMenu.Item className={MENU_ITEM} onSelect={exportCsv} data-sheet-export-csv="">
                      <Download className="h-4 w-4" aria-hidden /> CSV (tab ini)
                    </DropdownMenu.Item>
                  </DropdownMenu.Content>
                </DropdownMenu.Portal>
              </DropdownMenu.Root>
            </div>
          </div>
        </div>
        {(saveState === "conflict" || saveState === "error") && saveError && (
          <div
            className={cn(
              "mt-3 flex flex-col gap-2 rounded-xl px-3 py-2.5 text-[13px] sm:flex-row sm:items-center sm:justify-between",
              saveState === "conflict" ? "bg-[#FEF3C7] text-[#78350F] dark:bg-[#3A270B] dark:text-[#FDE68A]" : "bg-rose-50 text-rose-800 dark:bg-rose-500/10 dark:text-rose-200"
            )}
            role="alert"
            data-sheet-save-alert={saveState}
          >
            <span>
              {saveError}
              {saveState === "conflict" && " Muat versi terbaru untuk melanjutkan."}
            </span>
            <button type="button" className={cn(HEAD_BTN, "self-start sm:self-auto")} onClick={() => (saveState === "conflict" ? void reloadLatest() : void save())} data-sheet-reload-latest="">
              <RefreshCw className="h-4 w-4" aria-hidden /> {saveState === "conflict" ? "Muat Versi Terbaru" : "Coba Simpan Lagi"}
            </button>
          </div>
        )}
      </header>

      {/* 2 ── Formatting Toolbar (frosted glass, 1 baris) */}
      {canEdit && (
        <div className="no-scrollbar flex items-center gap-0.5 overflow-x-auto rounded-2xl border border-[#E2EAE6] bg-white/80 p-1 backdrop-blur-xl dark:border-[#1E332B] dark:bg-[#0F1D19]/80" role="toolbar" aria-label="Format sel" data-sheet-toolbar="" data-tour="lembar-toolbar">
          <button type="button" className={TOOL} onClick={undo} disabled={!canUndo} aria-label="Urungkan (Ctrl+Z)" data-sheet-undo="">
            <Undo2 className="h-4 w-4" aria-hidden />
          </button>
          <button type="button" className={TOOL} onClick={redo} disabled={!canRedo} aria-label="Ulangi (Ctrl+Y)" data-sheet-redo="">
            <Redo2 className="h-4 w-4" aria-hidden />
          </button>
          <span className="mx-1 h-6 w-px shrink-0 bg-[#E2EAE6] dark:bg-[#1E332B]" aria-hidden />
          <select
            value={currentFormat}
            onChange={(e) => setFormat(e.target.value as CellFormat)}
            className="h-11 shrink-0 rounded-xl border border-[#E2EAE6] bg-white px-2 text-[13px] text-[#1F2A27] outline-none focus:border-[#15634D] md:h-9 dark:border-[#1E332B] dark:bg-[#0B1714] dark:text-[#E6EEEA]"
            aria-label="Format nilai"
            data-sheet-format=""
          >
            {FORMAT_OPTIONS.map((f) => (
              <option key={f.key} value={f.key}>
                {f.label}
              </option>
            ))}
          </select>
          <span className="mx-1 h-6 w-px shrink-0 bg-[#E2EAE6] dark:bg-[#1E332B]" aria-hidden />
          <button type="button" className={cn(TOOL, activeCell?.style?.bold && TOOL_ON)} onClick={() => toggleStyle("bold")} aria-label="Tebal (Ctrl+B)" aria-pressed={!!activeCell?.style?.bold} data-sheet-bold="">
            <Bold className="h-4 w-4" aria-hidden />
          </button>
          <button type="button" className={cn(TOOL, activeCell?.style?.italic && TOOL_ON)} onClick={() => toggleStyle("italic")} aria-label="Miring (Ctrl+I)" aria-pressed={!!activeCell?.style?.italic} data-sheet-italic="">
            <Italic className="h-4 w-4" aria-hidden />
          </button>
          {(
            [
              ["left", AlignLeft, "Rata kiri"],
              ["center", AlignCenter, "Rata tengah"],
              ["right", AlignRight, "Rata kanan"],
            ] as const
          ).map(([a, Icon, label]) => (
            <button key={a} type="button" className={cn(TOOL, activeCell?.style?.align === a && TOOL_ON)} onClick={() => setAlign(a)} aria-label={label} aria-pressed={activeCell?.style?.align === a} data-sheet-align={a}>
              <Icon className="h-4 w-4" aria-hidden />
            </button>
          ))}
          <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
              <button type="button" className={cn(TOOL, "w-auto gap-0.5 px-2 md:w-auto")} aria-label="Warna sorotan sel" data-sheet-highlight="">
                <Highlighter className="h-4 w-4" aria-hidden />
                <ChevronDown className="h-3 w-3" aria-hidden />
              </button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content align="start" sideOffset={6} className={MENU_CONTENT}>
                {HIGHLIGHT_OPTIONS.map((h) => (
                  <DropdownMenu.Item key={h.label} className={MENU_ITEM} onSelect={() => setHighlight(h.key)} data-sheet-highlight-option={h.key ?? "reset"}>
                    <span className={cn("h-5 w-5 rounded-md border border-black/10 dark:border-white/15", h.swatch)} aria-hidden /> {h.label}
                  </DropdownMenu.Item>
                ))}
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
          <span className="mx-1 h-6 w-px shrink-0 bg-[#E2EAE6] dark:bg-[#1E332B]" aria-hidden />
          <button type="button" className={cn(TOOL, tab.freezeHeader && TOOL_ON)} onClick={toggleFreeze} aria-label="Bekukan baris 1" aria-pressed={tab.freezeHeader} data-sheet-freeze="">
            <Pin className="h-4 w-4" aria-hidden />
          </button>
          <button type="button" className={cn(TOOL, "w-auto shrink-0 gap-1 whitespace-nowrap px-2.5 text-[12.5px] font-medium md:w-auto")} onClick={addRow} disabled={tab.rowCount >= SHEET_MAX_ROWS} data-sheet-add-row="">
            <Rows3 className="h-4 w-4" aria-hidden /> + Baris
          </button>
          <button type="button" className={cn(TOOL, "w-auto shrink-0 gap-1 whitespace-nowrap px-2.5 text-[12.5px] font-medium md:w-auto")} onClick={addCol} disabled={tab.colCount >= SHEET_MAX_COLS} data-sheet-add-col="">
            <Columns3 className="h-4 w-4" aria-hidden /> + Kolom
          </button>
          <button type="button" className={cn(TOOL, "w-auto shrink-0 gap-1 whitespace-nowrap px-2.5 text-[12.5px] font-medium md:w-auto", activeCell?.format === "checkbox" && TOOL_ON)} onClick={toggleCheckboxFormat} data-sheet-make-checkbox="">
            <CheckSquare className="h-4 w-4" aria-hidden /> Checkbox
          </button>
          <button type="button" className={cn(TOOL, "w-auto shrink-0 gap-1 whitespace-nowrap px-2.5 text-[12.5px] font-medium md:w-auto", activeCell?.format === "dropdown" && TOOL_ON)} onClick={() => setDropdownOpen(true)} data-sheet-make-dropdown="">
            <ListChecks className="h-4 w-4" aria-hidden /> Dropdown
          </button>
        </div>
      )}

      {/* 3 ── Formula Bar */}
      <div className="relative">
        <div className="flex items-stretch overflow-hidden rounded-xl border border-[#E2EAE6] bg-white dark:border-[#1E332B] dark:bg-[#0F1D19]" data-sheet-formula-bar="" data-tour="lembar-formula">
          <input
            value={nameBox ?? rangeLabel(range)}
            onChange={(e) => setNameBox(e.target.value)}
            onFocus={(e) => {
              setNameBox(rangeLabel(range));
              e.target.select();
            }}
            onBlur={() => setNameBox(null)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                jumpTo(nameBox ?? "");
              } else if (e.key === "Escape") {
                setNameBox(null);
                focusSink();
              }
            }}
            className="h-11 w-[84px] shrink-0 border-r border-[#E2EAE6] bg-[#F8FAF9] px-2 text-center text-base font-semibold tabular-nums text-[#0F4C3A] outline-none sm:w-[96px] md:h-10 md:text-[13px] dark:border-[#1E332B] dark:bg-[#0B1714] dark:text-[#6EE7B7]"
            aria-label="Kotak nama sel"
            data-sheet-namebox=""
          />
          <span className="flex shrink-0 items-center px-2.5 font-serif text-[14px] italic text-[#4A5D56] dark:text-[#9DB0A8]" aria-hidden>
            fx
          </span>
          <input
            ref={barRef}
            value={barValue}
            readOnly={!canEdit}
            onFocus={() => {
              if (canEdit && !editing) startEdit(sel, undefined, "bar");
            }}
            onChange={(e) => {
              if (!canEdit) return;
              setEditing((cur) => (cur ? { ...cur, value: e.target.value, picker: false } : { pos: sel, value: e.target.value, source: "bar", quick: false }));
              setSuggestIdx(0);
              setSuggestNav(false);
            }}
            onKeyDown={onEditKey}
            onBlur={() => {
              if (editing?.source === "bar") commitEdit(null);
            }}
            className="h-11 min-w-0 flex-1 bg-transparent pr-3 text-base text-[#1F2A27] outline-none md:h-10 md:text-[13.5px] dark:text-[#E6EEEA]"
            aria-label="Isi atau rumus sel aktif"
            placeholder={canEdit ? "Ketik nilai atau rumus, mis. =SUM(B2:B10)" : ""}
            spellCheck={false}
            autoComplete="off"
            data-sheet-formula-input=""
          />
          <button type="button" className={cn("inline-flex h-11 w-11 shrink-0 items-center justify-center border-l border-[#E2EAE6] text-[#2D3B36] hover:bg-black/[0.04] md:h-10 dark:border-[#1E332B] dark:text-[#C9D6D0] dark:hover:bg-white/[0.05]", filteredCols.has(sel.c) && "text-[#0F4C3A] dark:text-[#6EE7B7]")} onClick={(e) => setColMenu({ c: sel.c, anchor: (e.currentTarget as HTMLElement).getBoundingClientRect() })} aria-label={`Urutkan atau filter kolom ${colLabel(sel.c)}`} data-sheet-open-colmenu="">
            <Filter className="h-4 w-4" aria-hidden />
          </button>
          <button type="button" className="relative inline-flex h-11 w-11 shrink-0 items-center justify-center border-l border-[#E2EAE6] text-[#2D3B36] hover:bg-black/[0.04] md:h-10 dark:border-[#1E332B] dark:text-[#C9D6D0] dark:hover:bg-white/[0.05]" onClick={() => openComments(sel)} aria-label={`Komentar sel ${activeKey}`} data-sheet-comment-open="">
            <MessageSquare className="h-4 w-4" aria-hidden />
            {commentMarks.get(activeKey) ? <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[#B45309] dark:bg-[#FBBF24]" aria-hidden /> : null}
          </button>
        </div>
        {suggestions && (
          <ul className="absolute left-0 right-0 top-full z-30 mt-1 max-h-72 overflow-y-auto rounded-2xl border border-[#E2EAE6] bg-white p-1.5 shadow-xl sm:left-[96px] sm:right-auto sm:w-[380px] dark:border-[#1E332B] dark:bg-[#0F1D19]" role="listbox" data-sheet-suggestions={suggestions.kind}>
            {suggestions.kind === "fn"
              ? suggestions.items.map((f, i) => (
                  <li key={f.name} role="option" aria-selected={i === suggestIdx}>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => applySuggestion(i)}
                      className={cn("flex min-h-[44px] w-full flex-col items-start justify-center rounded-xl px-3 py-1.5 text-left", i === suggestIdx ? "bg-[#EEF5F2] dark:bg-[#13241E]" : "hover:bg-[#F8FAF9] dark:hover:bg-[#13241E]")}
                      data-sheet-suggestion={f.name}
                    >
                      <span className="font-mono text-[13px] font-semibold text-[#0F4C3A] dark:text-[#6EE7B7]">{f.syntax}</span>
                      <span className="text-[12px] text-[#4A5D56] dark:text-[#9DB0A8]">{f.hint}</span>
                    </button>
                  </li>
                ))
              : suggestions.items.map((m, i) => (
                  <li key={m.id} role="option" aria-selected={i === suggestIdx}>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => applySuggestion(i)}
                      className={cn("flex min-h-[44px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-[14px] text-[#111C18] dark:text-[#E6EEEA]", i === suggestIdx ? "bg-[#EEF5F2] dark:bg-[#13241E]" : "hover:bg-[#F8FAF9] dark:hover:bg-[#13241E]")}
                      data-sheet-member-option={m.name}
                    >
                      <span className="flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-bold text-white" style={{ backgroundColor: m.avatarColor }} aria-hidden>
                        {initials(m.name)}
                      </span>
                      {m.name}
                    </button>
                  </li>
                ))}
          </ul>
        )}
      </div>

      {shownRows && region && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-[#EEF5F2] px-3 py-2 text-[13px] text-[#0F4C3A] dark:bg-[#13241E] dark:text-[#A7D7C5]" role="status" data-sheet-filter-banner="">
          <Filter className="h-4 w-4" aria-hidden />
          <span className="font-semibold">Filter kolom aktif</span>
          <span className="tabular-nums">
            · {shownRows.filter((r) => r >= region.r1 && r <= region.r2).length} dari {region.r2 - region.r1 + 1} baris data tampil ({[...filteredCols].map((c) => colLabel(c)).join(", ")})
          </span>
          <button type="button" className="ml-auto inline-flex min-h-[36px] items-center gap-1 rounded-full px-3 font-semibold hover:bg-[#0F4C3A]/10 dark:hover:bg-white/[0.06]" onClick={() => setFilters((p) => ({ ...p, [tab.key]: {} }))} data-sheet-filter-reset-all="">
            <X className="h-3.5 w-3.5" aria-hidden /> Reset
          </button>
        </div>
      )}

      {/* 4 ── Spreadsheet Grid Canvas */}
      <SheetGrid
        tab={tab}
        values={values}
        sel={sel}
        range={range}
        editingPos={editingPos}
        editor={editorNode}
        canEdit={canEdit}
        members={memberMap}
        onCellPointerDown={onCellPointerDown}
        onCellPointerEnter={onCellPointerEnter}
        onCellDoubleClick={(p) => startEdit(p)}
        onToggleCheckbox={toggleCheckbox}
        rows={shownRows}
        peers={peers}
        commentMarks={commentMarks}
        onCommentMarker={openComments}
        onCellContextMenu={(p, e) => {
          e.preventDefault();
          if (editing) commitEdit(null);
          select(p);
          setCtxMenu({ p, at: { x: e.clientX, y: e.clientY } });
        }}
        onHeaderMenu={(c, rect) => setColMenu({ c, anchor: rect })}
        filteredCols={filteredCols}
        className="h-[56dvh] min-h-[320px] rounded-2xl border border-[#E2EAE6] bg-white md:h-[calc(100dvh-380px)] md:min-h-[360px] dark:border-[#1E332B] dark:bg-[#0F1D19]"
      />

      {/* 5 ── Bottom Sheet Tabs */}
      <nav className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1" aria-label="Tab Lembar Kerja" data-sheet-tabs="" data-tour="lembar-tabs">
        {canEdit && (
          <button type="button" className={cn(TOOL, "border border-[#E2EAE6] bg-white dark:border-[#1E332B] dark:bg-[#0F1D19]")} onClick={addTab} aria-label="Tambah tab" data-sheet-add-tab="">
            <Plus className="h-4 w-4" aria-hidden />
          </button>
        )}
        {doc.tabs.map((t, i) => {
          const on = i === tabIdx;
          const accent = t.accentColor ? TAB_ACCENT_CLASS[t.accentColor] : null;
          return (
            <div
              key={t.key}
              className={cn(
                "flex shrink-0 items-center rounded-xl border transition-colors",
                on ? "border-[#0F4C3A]/40 bg-white shadow-sm dark:border-[#34D399]/40 dark:bg-[#0F1D19]" : "border-transparent bg-[#EEF3F0] hover:bg-[#E5ECE8] dark:bg-[#13241E] dark:hover:bg-[#16241F]"
              )}
              data-sheet-tab={t.name}
              data-sheet-tab-active={on ? "true" : "false"}
            >
              <button type="button" onClick={() => setActive(i)} className="inline-flex min-h-[44px] items-center gap-2 pl-3 pr-2 text-[13px] font-medium text-[#1F2A27] md:min-h-[38px] dark:text-[#E6EEEA]" aria-current={on ? "page" : undefined}>
                {accent && <span className={cn("h-2.5 w-2.5 rounded-full", accent.dot)} aria-hidden />}
                {t.name}
              </button>
              {canEdit && on && (
                <DropdownMenu.Root>
                  <DropdownMenu.Trigger asChild>
                    <button type="button" className="mr-1 inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#4A5D56] hover:bg-black/[0.05] dark:text-[#9DB0A8] dark:hover:bg-white/[0.06]" aria-label={`Menu tab ${t.name}`} data-sheet-tab-menu="">
                      <MoreVertical className="h-4 w-4" aria-hidden />
                    </button>
                  </DropdownMenu.Trigger>
                  <DropdownMenu.Portal>
                    <DropdownMenu.Content side="top" align="start" sideOffset={6} className={MENU_CONTENT}>
                      <DropdownMenu.Item className={MENU_ITEM} onSelect={() => setRenameIdx(i)} data-sheet-tab-rename="">
                        <Pencil className="h-4 w-4" aria-hidden /> Ganti nama
                      </DropdownMenu.Item>
                      <DropdownMenu.Sub>
                        <DropdownMenu.SubTrigger className={MENU_ITEM} data-sheet-tab-color="">
                          <Palette className="h-4 w-4" aria-hidden /> Warna aksen
                        </DropdownMenu.SubTrigger>
                        <DropdownMenu.Portal>
                          <DropdownMenu.SubContent className={MENU_CONTENT} sideOffset={6}>
                            <DropdownMenu.Item className={MENU_ITEM} onSelect={() => updateTab(i, (x) => ({ ...x, accentColor: null }))}>
                              <span className="h-3 w-3 rounded-full border border-[#9FB3AA]" aria-hidden /> Tanpa warna
                            </DropdownMenu.Item>
                            {TAB_ACCENTS.map((a) => (
                              <DropdownMenu.Item key={a} className={MENU_ITEM} onSelect={() => updateTab(i, (x) => ({ ...x, accentColor: a }))} data-sheet-tab-accent={a}>
                                <span className={cn("h-3 w-3 rounded-full", TAB_ACCENT_CLASS[a].dot)} aria-hidden /> {TAB_ACCENT_CLASS[a].label}
                              </DropdownMenu.Item>
                            ))}
                          </DropdownMenu.SubContent>
                        </DropdownMenu.Portal>
                      </DropdownMenu.Sub>
                      <DropdownMenu.Item className={MENU_ITEM} onSelect={() => duplicateTab(i)} data-sheet-tab-duplicate="">
                        <Copy className="h-4 w-4" aria-hidden /> Duplikat
                      </DropdownMenu.Item>
                      <DropdownMenu.Separator className="my-1 h-px bg-[#EDF2EF] dark:bg-[#1B2E27]" />
                      <DropdownMenu.Item
                        className={cn(MENU_ITEM, "text-[#B91C1C] data-[highlighted]:bg-rose-50 dark:text-rose-300 dark:data-[highlighted]:bg-rose-500/10")}
                        disabled={doc.tabs.length <= 1}
                        onSelect={() => setDeleteIdx(i)}
                        data-sheet-tab-delete=""
                      >
                        <Trash2 className="h-4 w-4" aria-hidden /> Hapus tab
                      </DropdownMenu.Item>
                    </DropdownMenu.Content>
                  </DropdownMenu.Portal>
                </DropdownMenu.Root>
              )}
            </div>
          );
        })}
        <span className="ml-auto hidden shrink-0 pl-3 pr-16 text-[12px] tabular-nums text-[#4A5D56] sm:inline dark:text-[#9DB0A8]" data-sheet-dimensions="">
          {tab.rowCount.toLocaleString("id-ID")} baris × {tab.colCount} kolom · A–{colLabel(tab.colCount - 1)}
        </span>
      </nav>

      <HistoryDrawer open={historyOpen} onOpenChange={setHistoryOpen} workbookId={wbId} canEdit={canEdit} flush={flush} onRestored={(v, tabs) => replaceFromServer(v, tabs as SheetTabDto[])} />
      {workbook.canManage && (
        <AccessDialog
          open={accessOpen}
          onOpenChange={setAccessOpen}
          workbookId={wbId}
          initial={meta}
          canFinance={canFinance}
          onSaved={(v) => {
            setMeta(v);
            showToast("Pengaturan akses disimpan.");
          }}
        />
      )}
      <DropdownOptionsDialog
        open={dropdownOpen}
        initial={activeCell?.options ?? []}
        onOpenChange={setDropdownOpen}
        onApply={(opts) => {
          updateTab(tabIdx, (t) => applyFormat(t, range, "dropdown", opts));
          setDropdownOpen(false);
          window.setTimeout(focusSink, 0);
        }}
      />
      <RenameTabDialog
        open={renameIdx !== null}
        initial={renameIdx !== null ? doc.tabs[renameIdx]?.name ?? "" : ""}
        taken={doc.tabs.map((t) => t.name)}
        onOpenChange={(o) => !o && setRenameIdx(null)}
        onApply={(name) => {
          if (renameIdx !== null) updateTab(renameIdx, (t) => ({ ...t, name }));
          setRenameIdx(null);
        }}
      />
      <DeleteTabDialog open={deleteIdx !== null} name={deleteIdx !== null ? doc.tabs[deleteIdx]?.name ?? "" : ""} onOpenChange={(o) => !o && setDeleteIdx(null)} onConfirm={() => deleteIdx !== null && deleteTab(deleteIdx)} />

      {commentAt && (
        <CommentsPanel
          anchor={commentAt.anchor}
          title={`${doc.tabs.find((t) => idByKey.current.get(t.key) === commentAt.tabId)?.name ?? tab.name} · sel ${commentAt.key}`}
          thread={thread}
          members={members}
          currentUserId={currentUserId}
          canComment={!readOnlyReason}
          canResolve={canEdit || workbook.canManage || thread[0]?.authorId === currentUserId}
          canManage={workbook.canManage}
          onClose={() => {
            setCommentAt(null);
            window.setTimeout(focusSink, 0);
          }}
          onPost={async (body) => {
            const r = await commentRequest("POST", { tabId: commentAt.tabId, cellKey: commentAt.key, body });
            if (r.ok && r.body.comment) setComments((prev) => [...prev, r.body.comment as CommentItem]);
            return r.error;
          }}
          onResolve={async (resolved) => {
            const r = await commentRequest("PATCH", { tabId: commentAt.tabId, cellKey: commentAt.key, resolved });
            if (r.ok) setComments((prev) => prev.map((c) => (c.tabId === commentAt.tabId && c.cellKey === commentAt.key ? { ...c, resolved } : c)));
            return r.error;
          }}
          onDelete={async (id) => {
            const r = await commentRequest("DELETE", { commentId: id });
            if (r.ok) setComments((prev) => prev.filter((c) => c.id !== id));
            return r.error;
          }}
        />
      )}
      {colMenu && (
        <ColumnMenu
          key={`${tab.key}:${colMenu.c}`}
          anchor={colMenu.anchor}
          title={`Kolom ${colLabel(colMenu.c)}${(tab.cells[cellKey(colMenu.c, 0)]?.raw ?? "").trim() ? ` · ${formatSheetValue(values.get(cellKey(colMenu.c, 0)) ?? null)}` : ""}`}
          numeric={!!region && (isNumericFormat(tab.cells[cellKey(colMenu.c, region.r1)]?.format) || typeof values.get(cellKey(colMenu.c, region.r1)) === "number")}
          canSort={canEdit}
          hasRegion={!!region}
          values={region ? uniqueColumnValues(tab, values, region, colMenu.c) : []}
          allowed={tabFilters?.[colMenu.c]}
          onSort={(d) => {
            sortColumn(colMenu.c, d);
            setColMenu(null);
          }}
          onApply={(allowed) => {
            applyFilter(colMenu.c, allowed);
            setColMenu(null);
          }}
          onClose={() => setColMenu(null)}
        />
      )}
      {ctxMenu && (
        <CellContextMenu
          at={ctxMenu.at}
          hasComments={comments.some((c) => c.tabId === tabId && c.cellKey === cellKey(ctxMenu.p.c, ctxMenu.p.r))}
          canEdit={canEdit}
          canSort={canEdit && !!region}
          onClose={() => setCtxMenu(null)}
          onAction={(a) => {
            const p = ctxMenu.p;
            setCtxMenu(null);
            if (a === "comment") openComments(p);
            else if (a === "sort-asc" || a === "sort-desc") sortColumn(p.c, a === "sort-asc" ? "asc" : "desc");
            else if (a === "filter") setColMenu({ c: p.c, anchor: cellRect(cellKey(p.c, p.r)) });
            else if (a === "clear") clearSelection();
          }}
        />
      )}

      {toast && (
        <div role="status" aria-live="polite" className="fixed inset-x-4 bottom-[calc(6.5rem+env(safe-area-inset-bottom))] z-[70] mx-auto max-w-md rounded-2xl bg-[#111C18] px-4 py-3 text-[13.5px] font-medium text-white shadow-xl md:bottom-8 dark:bg-[#E6EEEA] dark:text-[#0B1714]" data-sheet-toast="">
          {toast}
        </div>
      )}
    </div>
  );
}
