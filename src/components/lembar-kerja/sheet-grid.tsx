"use client";

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Filter } from "lucide-react";
import { cn } from "@/lib/utils";
import { cellKey, colLabel, formatSheetValue, isNumericFormat, isSheetError, sheetErrorText, type SheetCell, type SheetValue } from "@/lib/sheet-formula";
import { colWidth, HIGHLIGHT_CLASS, inRange, initials, statusTone, TONE_CLASS, type PeerCursor, type Pos, type Range, type TabState } from "./sheet-model";

export const ROW_H = 34;
export const HEAD_H = 30;
export const ROWNUM_W = 48;
const OVERSCAN = 12;

export interface GridMember {
  id: string;
  name: string;
  avatarColor: string;
}

const ERROR_HINT: Record<string, string> = {
  "#CYCLE!": "Referensi melingkar: rumus merujuk ke dirinya sendiri.",
  "#DIV/0!": "Pembagian dengan nol.",
  "#VALUE!": "Tipe nilai tidak sesuai (mis. teks dikalikan angka).",
  "#NAME?": "Nama fungsi atau referensi tidak dikenal.",
  "#REF!": "Referensi tab atau sumber IMPORTRANGE tidak dapat dipakai.",
  "#ERROR!": "Sintaks rumus tidak valid.",
  "#N/A": "Nilai yang dicari tidak ditemukan.",
  "#LOADING": "Mengambil data IMPORTRANGE…",
};

function MemberChip({ name, members }: { name: string; members: Map<string, GridMember> }) {
  const m = members.get(name.toLowerCase());
  return (
    <span className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-[#F1F5F3] py-0.5 pl-0.5 pr-2 text-[12.5px] font-medium text-[#1F2A27] dark:bg-[#16241F] dark:text-[#E6EEEA]" data-sheet-chip={name}>
      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[9.5px] font-bold text-white" style={{ backgroundColor: m?.avatarColor ?? "#64748B" }} aria-hidden>
        {initials(name)}
      </span>
      <span className="truncate">{name}</span>
    </span>
  );
}

function CellContent({ cell, value, members, canEdit, onToggle }: { cell: SheetCell | undefined; value: SheetValue; members: Map<string, GridMember>; canEdit: boolean; onToggle: () => void }) {
  const fmt = cell?.format;
  if (fmt === "checkbox" && !(cell?.raw ?? "").startsWith("=")) {
    const on = value === true;
    return (
      <span className="flex h-full w-full items-center justify-center">
        <span
          role="checkbox"
          aria-checked={on}
          aria-label={on ? "Dicentang" : "Belum dicentang"}
          onPointerDown={(e) => {
            if (!canEdit) return;
            e.stopPropagation();
            e.preventDefault();
            onToggle();
          }}
          className={cn(
            "flex h-[18px] w-[18px] items-center justify-center rounded-[5px] border transition-colors",
            on ? "border-[#0F4C3A] bg-[#0F4C3A] text-white dark:border-[#34D399] dark:bg-[#10B981] dark:text-[#04140E]" : "border-[#9FB3AA] bg-white dark:border-[#4B6359] dark:bg-[#0B1714]",
            canEdit && "cursor-pointer"
          )}
          data-sheet-checkbox={on ? "on" : "off"}
        >
          {on && <Check className="h-3 w-3" strokeWidth={3} aria-hidden />}
        </span>
      </span>
    );
  }
  if (isSheetError(value)) {
    if (value.error === "#LOADING")
      return (
        <span className="block truncate text-right text-[12.5px] italic text-[#4A5D56] dark:text-[#9DB0A8]" data-sheet-error="#LOADING">
          {sheetErrorText(value)}
        </span>
      );
    return (
      <span className="block truncate text-right font-semibold text-[#B91C1C] dark:text-[#FCA5A5]" title={value.detail ? `${value.error} ${value.detail}` : ERROR_HINT[value.error] ?? value.error} data-sheet-error={value.error}>
        {sheetErrorText(value)}
      </span>
    );
  }
  if (fmt === "member" && typeof value === "string" && value) return <MemberChip name={value} members={members} />;
  const text = formatSheetValue(value, fmt);
  if (fmt === "dropdown") {
    const tone = statusTone(value);
    if (!text) return <span className="flex h-full items-center justify-end text-[#9FB3AA] dark:text-[#4B6359]"><ChevronDown className="h-3.5 w-3.5" aria-hidden /></span>;
    return (
      <span className={cn("inline-flex max-w-full items-center gap-1 rounded-full px-2 py-0.5 text-[12.5px] font-medium", tone ? TONE_CLASS[tone] : "bg-[#F1F5F3] text-[#1F2A27] dark:bg-[#16241F] dark:text-[#E6EEEA]")} data-sheet-pill={text}>
        <span className="truncate">{text}</span>
        <ChevronDown className="h-3 w-3 shrink-0 opacity-70" aria-hidden />
      </span>
    );
  }
  return <span className="block truncate">{text}</span>;
}

export interface SheetGridProps {
  tab: TabState;
  values: Map<string, SheetValue>;
  sel: Pos;
  range: Range;
  editingPos: Pos | null;
  editor: React.ReactNode;
  canEdit: boolean;
  members: Map<string, GridMember>;
  onCellPointerDown: (p: Pos, e: React.PointerEvent) => void;
  onCellPointerEnter: (p: Pos, e: React.PointerEvent) => void;
  onCellDoubleClick: (p: Pos) => void;
  onToggleCheckbox: (p: Pos) => void;
  className?: string;
  /** Baris yang tampil (filter kolom aktif); null = semua baris. */
  rows?: number[] | null;
  /** Rekan yang sedang berada di sel (kunci A1) pada tab ini. */
  peers?: Map<string, PeerCursor[]>;
  /** Jumlah komentar terbuka per sel (penanda segitiga amber). */
  commentMarks?: Map<string, number>;
  onCommentMarker?: (p: Pos) => void;
  onCellContextMenu?: (p: Pos, e: React.MouseEvent) => void;
  /** Tombol urutkan/filter di judul kolom (baris 1 beku). */
  onHeaderMenu?: (c: number, rect: DOMRect) => void;
  filteredCols?: Set<number>;
}

/** Kanvas grid: header kolom & nomor baris sticky, virtualisasi baris untuk tab besar. */
export function SheetGrid(props: SheetGridProps) {
  const { tab, values, sel, range, editingPos, editor, canEdit, members, onCellPointerDown, onCellPointerEnter, onCellDoubleClick, onToggleCheckbox, className, rows, peers, commentMarks, onCommentMarker, onCellContextMenu, onHeaderMenu, filteredCols } = props;
  const ref = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ top: 0, height: 600 });
  const freeze = tab.freezeHeader;
  const bodyTop = HEAD_H + (freeze ? ROW_H : 0);
  // Baris badan (tanpa baris 1 bila dibekukan), mengikuti filter kolom bila aktif.
  const bodyRows = useMemo(() => {
    const all = rows ?? Array.from({ length: tab.rowCount }, (_, r) => r);
    return freeze ? all.filter((r) => r !== 0) : all;
  }, [rows, tab.rowCount, freeze]);
  const indexOf = useMemo(() => new Map(bodyRows.map((r, i) => [r, i])), [bodyRows]);

  const widths = useMemo(() => Array.from({ length: tab.colCount }, (_, c) => colWidth(tab, c)), [tab]);
  const lefts = useMemo(() => {
    const out: number[] = [];
    let x = ROWNUM_W;
    for (const w of widths) {
      out.push(x);
      x += w;
    }
    return out;
  }, [widths]);
  const totalW = ROWNUM_W + widths.reduce((s, w) => s + w, 0);

  const onScroll = useCallback(() => {
    const el = ref.current;
    if (el) setView({ top: el.scrollTop, height: el.clientHeight });
  }, []);
  useLayoutEffect(() => {
    onScroll();
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(onScroll);
    ro.observe(el);
    return () => ro.disconnect();
  }, [onScroll]);

  // Jaga sel aktif tetap terlihat saat navigasi keyboard.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const idx = indexOf.get(sel.r);
    if (!(freeze && sel.r === 0) && idx !== undefined) {
      const top = bodyTop + idx * ROW_H;
      if (top < el.scrollTop + bodyTop) el.scrollTop = Math.max(0, top - bodyTop);
      else if (top + ROW_H > el.scrollTop + el.clientHeight) el.scrollTop = top + ROW_H - el.clientHeight;
    }
    const left = lefts[sel.c] ?? ROWNUM_W;
    const w = widths[sel.c] ?? 120;
    if (left - ROWNUM_W < el.scrollLeft) el.scrollLeft = Math.max(0, left - ROWNUM_W);
    else if (left + w > el.scrollLeft + el.clientWidth) el.scrollLeft = left + w - el.clientWidth;
  }, [sel.c, sel.r, freeze, lefts, widths, indexOf, bodyTop]);

  const start = Math.max(0, Math.floor((view.top - bodyTop) / ROW_H) - OVERSCAN);
  const end = Math.min(bodyRows.length - 1, Math.ceil((view.top + view.height - bodyTop) / ROW_H) + OVERSCAN);

  const renderRow = (r: number, sticky: boolean) => (
    <tr key={r} style={{ height: ROW_H }} data-sheet-row={r + 1}>
      <th
        scope="row"
        className={cn(
          "sticky left-0 z-[2] border-b border-r border-[#E5ECE8] bg-[#F4F8F6] text-center text-[11.5px] font-medium tabular-nums text-[#4A5D56] dark:border-[#1D3029] dark:bg-[#0C1915] dark:text-[#9DB0A8]",
          r >= range.r1 && r <= range.r2 && "bg-[#E2EFE9] text-[#0F4C3A] dark:bg-[#143026] dark:text-[#A7D7C5]",
          sticky && "z-[4]"
        )}
        style={sticky ? { top: HEAD_H } : undefined}
      >
        {r + 1}
      </th>
      {widths.map((_, c) => {
        const key = cellKey(c, r);
        const cell = tab.cells[key];
        const value = values.get(key) ?? null;
        const active = sel.c === c && sel.r === r;
        const selected = inRange(range, c, r);
        const isEditing = editingPos?.c === c && editingPos?.r === r;
        const numeric = typeof value === "number" || (isNumericFormat(cell?.format) && value !== null);
        const tone = cell?.format !== "dropdown" ? statusTone(value) : null;
        const align = cell?.style?.align ?? (numeric ? "right" : cell?.format === "checkbox" ? "center" : "left");
        const here = peers?.get(key);
        const marks = commentMarks?.get(key) ?? 0;
        const headerBtn = sticky && r === 0 && onHeaderMenu && (cell?.raw ?? "") !== "";
        return (
          <td
            key={c}
            data-cell={key}
            aria-selected={selected}
            onContextMenu={onCellContextMenu ? (e) => onCellContextMenu({ c, r }, e) : undefined}
            onPointerDown={(e) => onCellPointerDown({ c, r }, e)}
            onPointerEnter={(e) => onCellPointerEnter({ c, r }, e)}
            onDoubleClick={() => onCellDoubleClick({ c, r })}
            className={cn(
              "relative overflow-hidden whitespace-nowrap border-b border-r border-[#E5ECE8] px-2 text-[13px] text-[#1F2A27] dark:border-[#1D3029] dark:text-[#E6EEEA]",
              "bg-white dark:bg-[#0F1D19]",
              cell?.style?.bg && HIGHLIGHT_CLASS[cell.style.bg],
              !cell?.style?.bg && tone && TONE_CLASS[tone],
              cell?.style?.bold && "font-semibold",
              cell?.style?.italic && "italic",
              numeric && "tabular-nums",
              align === "right" ? "text-right" : align === "center" ? "text-center" : "text-left",
              selected && !active && "after:pointer-events-none after:absolute after:inset-0 after:bg-[#0F4C3A]/[0.08] dark:after:bg-[#34D399]/[0.10]",
              sticky && "sticky z-[3]",
              headerBtn && "pr-8"
            )}
            style={sticky ? { top: HEAD_H } : undefined}
          >
            {isEditing ? editor : <CellContent cell={cell} value={value} members={members} canEdit={canEdit} onToggle={() => onToggleCheckbox({ c, r })} />}
            {active && <span className="pointer-events-none absolute inset-0 z-[1] border-2 border-[#15634D] dark:border-[#34D399]" data-sheet-active-cell={key} aria-hidden />}
            {here && !isEditing && (
              <>
                <span className="pointer-events-none absolute inset-0 z-[1] border-2" style={{ borderColor: here[0].color.border }} aria-hidden data-sheet-peer-frame={here.map((p) => p.name).join(",")} />
                <span className={cn("pointer-events-none absolute left-0 top-0 z-[2] max-w-[70%] truncate rounded-br-md px-1 text-[9.5px] font-semibold leading-[14px]", here[0].color.label)} data-sheet-peer={here[0].name}>
                  {here.length > 1 ? `${here[0].name} +${here.length - 1}` : here[0].name}
                </span>
              </>
            )}
            {marks > 0 && !isEditing && (
              <button
                type="button"
                className="absolute right-0 top-0 z-[2] h-4 w-4"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  e.preventDefault();
                  onCommentMarker?.({ c, r });
                }}
                aria-label={`${marks} komentar terbuka di sel ${key}`}
                data-sheet-comment-marker={key}
              >
                <span className="absolute right-0 top-0 h-0 w-0 border-l-[9px] border-t-[9px] border-l-transparent border-t-[#B45309] dark:border-t-[#FBBF24]" aria-hidden />
              </button>
            )}
            {headerBtn && (
              <button
                type="button"
                className={cn(
                  "absolute right-1 top-1/2 z-[2] hidden h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg md:flex",
                  filteredCols?.has(c) ? "bg-[#0F4C3A] text-white dark:bg-[#10B981] dark:text-[#04140E]" : "text-[#4A5D56] hover:bg-black/[0.06] dark:text-[#9DB0A8] dark:hover:bg-white/[0.08]"
                )}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  e.preventDefault();
                  onHeaderMenu(c, (e.currentTarget.closest("td") as HTMLElement).getBoundingClientRect());
                }}
                aria-label={`Urutkan atau filter kolom ${colLabel(c)}`}
                data-sheet-col-menu={colLabel(c)}
              >
                {filteredCols?.has(c) ? <Filter className="h-3.5 w-3.5" aria-hidden /> : <ChevronDown className="h-3.5 w-3.5" aria-hidden />}
              </button>
            )}
          </td>
        );
      })}
    </tr>
  );

  return (
    <div ref={ref} onScroll={onScroll} className={cn("relative overflow-auto overscroll-contain", className)} data-sheet-grid="" role="grid" aria-rowcount={rows ? rows.length : tab.rowCount} aria-colcount={tab.colCount}>
      <table className="border-separate border-spacing-0 select-none" style={{ width: totalW, tableLayout: "fixed" }}>
        <colgroup>
          <col style={{ width: ROWNUM_W }} />
          {widths.map((w, c) => (
            <col key={c} style={{ width: w }} />
          ))}
        </colgroup>
        <thead>
          <tr style={{ height: HEAD_H }}>
            <th className="sticky left-0 top-0 z-[5] border-b border-r border-[#E5ECE8] bg-[#F4F8F6] dark:border-[#1D3029] dark:bg-[#0C1915]" aria-hidden />
            {widths.map((_, c) => (
              <th
                key={c}
                scope="col"
                className={cn(
                  "sticky top-0 z-[4] border-b border-r border-[#E5ECE8] bg-[#F4F8F6] text-center text-[11.5px] font-semibold text-[#4A5D56] dark:border-[#1D3029] dark:bg-[#0C1915] dark:text-[#9DB0A8]",
                  c >= range.c1 && c <= range.c2 && "bg-[#E2EFE9] text-[#0F4C3A] dark:bg-[#143026] dark:text-[#A7D7C5]"
                )}
                data-sheet-col={colLabel(c)}
              >
                {colLabel(c)}
              </th>
            ))}
          </tr>
          {freeze && renderRow(0, true)}
        </thead>
        <tbody>
          {start > 0 && <tr style={{ height: start * ROW_H }} aria-hidden />}
          {Array.from({ length: Math.max(0, end - start + 1) }, (_, i) => renderRow(bodyRows[start + i], false))}
          {end < bodyRows.length - 1 && <tr style={{ height: (bodyRows.length - 1 - end) * ROW_H }} aria-hidden />}
        </tbody>
      </table>
    </div>
  );
}
