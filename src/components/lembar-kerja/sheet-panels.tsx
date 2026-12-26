"use client";

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowDownAZ, ArrowDownZA, Check, CheckCircle2, Filter, MessageSquarePlus, RotateCcw, Search, Trash2, X, Eraser } from "lucide-react";
import { cn } from "@/lib/utils";
import { initials } from "./sheet-model";

export interface CommentItem {
  id: string;
  tabId: string;
  cellKey: string;
  body: string;
  resolved: boolean;
  createdAt: string;
  authorId: string;
  authorName: string;
  avatarColor: string;
}

const PANEL = "fixed z-[65] flex flex-col overflow-hidden rounded-2xl border border-[#E2EAE6] bg-white shadow-2xl dark:border-[#1E332B] dark:bg-[#0F1D19]";
const BTN = "inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full px-4 text-[13.5px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/30 disabled:opacity-50 sm:min-h-[40px]";
const PRIMARY = cn(BTN, "bg-[#0F4C3A] text-white hover:bg-[#15634D] dark:bg-[#10B981] dark:text-[#04140E] dark:hover:bg-[#34D399]");
const SECONDARY = cn(BTN, "border border-[#E2EAE6] bg-white text-[#1F2A27] hover:border-[#0F4C3A]/40 dark:border-[#1E332B] dark:bg-[#0F1D19] dark:text-[#E6EEEA]");
const ICON_BTN = "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#4A5D56] hover:bg-black/[0.05] sm:h-9 sm:w-9 dark:text-[#9DB0A8] dark:hover:bg-white/[0.06]";

/** Panel melayang dekat sel/kolom (desktop) atau lembar bawah (ponsel). Escape & klik di luar menutup. */
function FloatingPanel({ anchor, width, onClose, children, data, label }: { anchor: DOMRect | { x: number; y: number } | null; width: number; onClose: () => void; children: React.ReactNode; data: Record<string, string>; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [style, setStyle] = useState<React.CSSProperties>({ visibility: "hidden" });
  const [mobile, setMobile] = useState(false);

  useLayoutEffect(() => {
    const isMobile = window.innerWidth < 640;
    setMobile(isMobile);
    if (isMobile) {
      setStyle({});
      return;
    }
    const el = ref.current;
    const h = el?.offsetHeight ?? 320;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let left: number;
    let top: number;
    if (anchor && "width" in anchor) {
      left = anchor.left;
      top = anchor.bottom + 6;
      if (top + h > vh - 8) top = Math.max(8, anchor.top - h - 6);
    } else {
      left = anchor?.x ?? vw / 2 - width / 2;
      top = anchor?.y ?? 120;
      if (top + h > vh - 8) top = Math.max(8, vh - h - 8);
    }
    left = Math.max(8, Math.min(left, vw - width - 8));
    setStyle({ left, top, width });
  }, [anchor, width]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    window.addEventListener("keydown", onKey);
    const t = window.setTimeout(() => window.addEventListener("pointerdown", onDown), 0);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.clearTimeout(t);
      window.removeEventListener("pointerdown", onDown);
    };
  }, [onClose]);

  return (
    <>
      {mobile && <div className="fixed inset-0 z-[64] bg-black/25" aria-hidden />}
      <div
        ref={ref}
        role="dialog"
        aria-label={label}
        className={cn(PANEL, mobile ? "inset-x-0 bottom-0 max-h-[78dvh] rounded-b-none pb-[env(safe-area-inset-bottom)]" : "max-h-[min(480px,80vh)]")}
        style={style}
        {...data}
      >
        {children}
      </div>
    </>
  );
}

const TIME = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" });

function Body({ text, members }: { text: string; members: string[] }) {
  const names = useMemo(() => new Set(members.map((m) => m.toLowerCase())), [members]);
  const parts = text.split(/(@[\p{L}][\p{L}\p{N}._-]{0,39})/u);
  return (
    <p className="whitespace-pre-wrap break-words text-[13.5px] leading-relaxed text-[#1F2A27] dark:text-[#E6EEEA]">
      {parts.map((p, i) =>
        p.startsWith("@") && names.has(p.slice(1).toLowerCase()) ? (
          <span key={i} className="rounded bg-[#EEF5F2] px-1 font-semibold text-[#0F4C3A] dark:bg-[#13241E] dark:text-[#6EE7B7]">
            {p}
          </span>
        ) : (
          <React.Fragment key={i}>{p}</React.Fragment>
        )
      )}
    </p>
  );
}

export function CommentsPanel(props: {
  anchor: DOMRect | null;
  title: string;
  thread: CommentItem[];
  members: Array<{ id: string; name: string; avatarColor: string }>;
  currentUserId: string;
  canComment: boolean;
  canResolve: boolean;
  canManage: boolean;
  onClose: () => void;
  onPost: (body: string) => Promise<string | null>;
  onResolve: (resolved: boolean) => Promise<string | null>;
  onDelete: (id: string) => Promise<string | null>;
}) {
  const { anchor, title, thread, members, currentUserId, canComment, canResolve, canManage, onClose, onPost, onResolve, onDelete } = props;
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const listRef = useRef<HTMLOListElement>(null);
  const resolved = thread.length > 0 && thread.every((c) => c.resolved);

  useEffect(() => {
    if (canComment) inputRef.current?.focus({ preventScroll: true });
  }, [canComment]);
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [thread.length]);

  async function run(fn: () => Promise<string | null>, after?: () => void) {
    setBusy(true);
    setError(null);
    const err = await fn();
    setBusy(false);
    if (err) setError(err);
    else after?.();
  }

  function insertMention(name: string) {
    const el = inputRef.current;
    const at = el?.selectionStart ?? text.length;
    const before = text.slice(0, at);
    const sep = before && !/\s$/.test(before) ? " " : "";
    const next = `${before}${sep}@${name} ${text.slice(at)}`;
    setText(next.slice(0, 2000));
    window.setTimeout(() => {
      el?.focus();
      const pos = (before + sep + name).length + 2;
      el?.setSelectionRange(pos, pos);
    }, 0);
  }

  return (
    <FloatingPanel anchor={anchor} width={360} onClose={onClose} data={{ "data-sheet-comments": "" }} label={`Komentar ${title}`}>
      <div className="flex items-center gap-2 border-b border-[#EDF2EF] px-4 py-2.5 dark:border-[#1B2E27]">
        <div className="min-w-0 flex-1">
          <p className="text-[14px] font-semibold text-[#111C18] dark:text-[#F1F5F3]">Komentar</p>
          <p className="truncate text-[12px] tabular-nums text-[#4A5D56] dark:text-[#9DB0A8]">{title}</p>
        </div>
        {resolved && (
          <span className="inline-flex items-center gap-1 rounded-full bg-[#E3F4EA] px-2.5 py-1 text-[11.5px] font-semibold text-[#14532D] dark:bg-[#0F2A1C] dark:text-[#86EFAC]" data-sheet-comment-resolved="">
            <CheckCircle2 className="h-3 w-3" aria-hidden /> Selesai
          </span>
        )}
        <button type="button" className={ICON_BTN} onClick={onClose} aria-label="Tutup komentar" data-sheet-comment-close="">
          <X className="h-4 w-4" aria-hidden />
        </button>
      </div>
      <ol ref={listRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3" aria-label="Utas komentar">
        {thread.length === 0 && <li className="py-4 text-center text-[13px] text-[#4A5D56] dark:text-[#9DB0A8]">Belum ada komentar di sel ini.</li>}
        {thread.map((c) => (
          <li key={c.id} className={cn("flex gap-2.5", c.resolved && "opacity-75")} data-sheet-comment={c.id}>
            <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10.5px] font-bold text-white" style={{ backgroundColor: c.avatarColor }} aria-hidden>
              {initials(c.authorName)}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline gap-2">
                <span className="text-[13px] font-semibold text-[#111C18] dark:text-[#F1F5F3]">{c.authorName}</span>
                <span className="text-[11.5px] tabular-nums text-[#4A5D56] dark:text-[#9DB0A8]">{TIME.format(new Date(c.createdAt))}</span>
                {(c.authorId === currentUserId || canManage) && canComment && (
                  <button type="button" className="ml-auto inline-flex h-8 w-8 items-center justify-center rounded-full text-[#4A5D56] hover:bg-rose-50 hover:text-rose-700 dark:text-[#9DB0A8] dark:hover:bg-rose-500/10" onClick={() => void run(() => onDelete(c.id))} disabled={busy} aria-label="Hapus komentar" data-sheet-comment-delete="">
                    <Trash2 className="h-3.5 w-3.5" aria-hidden />
                  </button>
                )}
              </div>
              <Body text={c.body} members={members.map((m) => m.name)} />
            </div>
          </li>
        ))}
      </ol>
      {error && (
        <p className="mx-4 mb-2 rounded-xl bg-rose-50 px-3 py-2 text-[12.5px] text-rose-800 dark:bg-rose-500/10 dark:text-rose-200" role="alert">
          {error}
        </p>
      )}
      <div className="space-y-2 border-t border-[#EDF2EF] px-4 py-3 dark:border-[#1B2E27]">
        {canComment ? (
          <>
            <textarea
              ref={inputRef}
              value={text}
              maxLength={2000}
              rows={2}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && text.trim()) {
                  e.preventDefault();
                  void run(() => onPost(text.trim()), () => setText(""));
                }
              }}
              placeholder={thread.length ? "Balas diskusi… (ketik @Nama untuk menyebut)" : "Tulis komentar… (ketik @Nama untuk menyebut)"}
              className="w-full resize-none rounded-xl border border-[#E2EAE6] bg-white px-3 py-2 text-base text-[#1F2A27] outline-none focus:border-[#15634D] sm:text-[13.5px] dark:border-[#1E332B] dark:bg-[#0B1714] dark:text-[#E6EEEA]"
              aria-label="Isi komentar"
              data-sheet-comment-input=""
            />
            {members.length > 0 && (
              <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto" aria-label="Sebut anggota">
                <span className="shrink-0 text-[11.5px] font-medium text-[#4A5D56] dark:text-[#9DB0A8]">Sebut:</span>
                {members.map((m) => (
                  <button key={m.id} type="button" onClick={() => insertMention(m.name)} className="inline-flex min-h-[36px] shrink-0 items-center rounded-full bg-[#F1F5F3] px-2.5 text-[12px] font-medium text-[#1F2A27] hover:bg-[#E5ECE8] dark:bg-[#16241F] dark:text-[#E6EEEA]" data-sheet-comment-mention={m.name}>
                    @{m.name}
                  </button>
                ))}
              </div>
            )}
            <div className="flex flex-wrap items-center justify-end gap-2">
              {thread.length > 0 && canResolve && (
                <button type="button" className={SECONDARY} disabled={busy} onClick={() => void run(() => onResolve(!resolved))} data-sheet-comment-resolve={resolved ? "reopen" : "resolve"}>
                  {resolved ? <RotateCcw className="h-4 w-4" aria-hidden /> : <Check className="h-4 w-4" aria-hidden />} {resolved ? "Buka Lagi" : "Tandai Selesai"}
                </button>
              )}
              <button type="button" className={PRIMARY} disabled={busy || !text.trim()} onClick={() => void run(() => onPost(text.trim()), () => setText(""))} data-sheet-comment-send="">
                <MessageSquarePlus className="h-4 w-4" aria-hidden /> Kirim
              </button>
            </div>
          </>
        ) : (
          <p className="text-[12.5px] text-[#4A5D56] dark:text-[#9DB0A8]">Lembar Kerja sedang diarsipkan — diskusi hanya bisa dibaca.</p>
        )}
      </div>
    </FloatingPanel>
  );
}

export function ColumnMenu(props: {
  anchor: DOMRect | null;
  title: string;
  numeric: boolean;
  canSort: boolean;
  hasRegion: boolean;
  values: Array<{ text: string; count: number }>;
  allowed: string[] | undefined;
  onSort: (dir: "asc" | "desc") => void;
  onApply: (allowed: string[] | null) => void;
  onClose: () => void;
}) {
  const { anchor, title, numeric, canSort, hasRegion, values, allowed, onSort, onApply, onClose } = props;
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<Set<string>>(() => new Set(allowed ?? values.map((v) => v.text)));
  const shown = values.filter((v) => v.text.toLowerCase().includes(q.trim().toLowerCase()));
  const toggle = (t: string) =>
    setPicked((s) => {
      const n = new Set(s);
      if (n.has(t)) n.delete(t);
      else n.add(t);
      return n;
    });
  return (
    <FloatingPanel anchor={anchor} width={300} onClose={onClose} data={{ "data-sheet-colmenu": "" }} label={`Urutkan dan filter ${title}`}>
      <div className="border-b border-[#EDF2EF] px-4 py-2.5 dark:border-[#1B2E27]">
        <p className="truncate text-[14px] font-semibold text-[#111C18] dark:text-[#F1F5F3]">{title}</p>
      </div>
      <div className="space-y-1 border-b border-[#EDF2EF] p-2 dark:border-[#1B2E27]">
        {(["asc", "desc"] as const).map((d) => (
          <button
            key={d}
            type="button"
            disabled={!canSort || !hasRegion}
            onClick={() => onSort(d)}
            className="flex min-h-[44px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-[14px] font-medium text-[#111C18] hover:bg-[#EEF5F2] disabled:opacity-40 sm:min-h-[40px] dark:text-[#E6EEEA] dark:hover:bg-[#13241E]"
            data-sheet-sort={d}
          >
            {d === "asc" ? <ArrowDownAZ className="h-4 w-4" aria-hidden /> : <ArrowDownZA className="h-4 w-4" aria-hidden />}
            {numeric ? (d === "asc" ? "Urutkan Terkecil → Terbesar" : "Urutkan Terbesar → Terkecil") : d === "asc" ? "Urutkan A → Z" : "Urutkan Z → A"}
          </button>
        ))}
        {!canSort && <p className="px-3 pb-1 text-[11.5px] text-[#4A5D56] dark:text-[#9DB0A8]">Mengurutkan mengubah data — khusus penyunting.</p>}
        {canSort && !hasRegion && <p className="px-3 pb-1 text-[11.5px] text-[#4A5D56] dark:text-[#9DB0A8]">Belum ada baris data di bawah judul.</p>}
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-2 p-3">
        <p className="flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-[0.04em] text-[#4A5D56] dark:text-[#9DB0A8]">
          <Filter className="h-3.5 w-3.5" aria-hidden /> Filter nilai
        </p>
        <label className="relative block">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#4A5D56] dark:text-[#9DB0A8]" aria-hidden />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari nilai…" className="h-11 w-full rounded-xl border border-[#E2EAE6] bg-white pl-9 pr-3 text-base outline-none focus:border-[#15634D] sm:h-10 sm:text-[13.5px] dark:border-[#1E332B] dark:bg-[#0B1714] dark:text-[#E6EEEA]" aria-label="Cari nilai filter" data-sheet-filter-search="" />
        </label>
        <div className="flex items-center gap-3 text-[12.5px] font-semibold">
          <button type="button" className="min-h-[36px] text-[#0F4C3A] dark:text-[#6EE7B7]" onClick={() => setPicked(new Set(values.map((v) => v.text)))} data-sheet-filter-all="">
            Pilih semua
          </button>
          <button type="button" className="min-h-[36px] text-[#0F4C3A] dark:text-[#6EE7B7]" onClick={() => setPicked(new Set())} data-sheet-filter-none="">
            Kosongkan
          </button>
        </div>
        <ul className="min-h-0 max-h-56 flex-1 overflow-y-auto rounded-xl border border-[#EDF2EF] dark:border-[#1B2E27]">
          {shown.length === 0 && <li className="px-3 py-3 text-[12.5px] text-[#4A5D56] dark:text-[#9DB0A8]">{hasRegion ? "Tidak ada nilai yang cocok." : "Belum ada data."}</li>}
          {shown.map((v) => (
            <li key={v.text}>
              <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 px-3 text-[13.5px] text-[#1F2A27] hover:bg-[#F8FAF9] sm:min-h-[38px] dark:text-[#E6EEEA] dark:hover:bg-[#13241E]" data-sheet-filter-option={v.text}>
                <input type="checkbox" checked={picked.has(v.text)} onChange={() => toggle(v.text)} className="h-4 w-4 accent-[#0F4C3A]" />
                <span className="min-w-0 flex-1 truncate">{v.text}</span>
                <span className="text-[11.5px] tabular-nums text-[#4A5D56] dark:text-[#9DB0A8]">{v.count}</span>
              </label>
            </li>
          ))}
        </ul>
      </div>
      <div className="flex items-center justify-end gap-2 border-t border-[#EDF2EF] px-3 py-2.5 dark:border-[#1B2E27]">
        <button type="button" className={SECONDARY} onClick={() => onApply(null)} data-sheet-filter-reset="">
          Reset
        </button>
        <button type="button" className={PRIMARY} disabled={!hasRegion} onClick={() => onApply(picked.size === values.length ? null : [...picked])} data-sheet-filter-apply="">
          Terapkan
        </button>
      </div>
    </FloatingPanel>
  );
}

export function CellContextMenu(props: {
  at: { x: number; y: number };
  hasComments: boolean;
  canEdit: boolean;
  canSort: boolean;
  onAction: (a: "comment" | "sort-asc" | "sort-desc" | "filter" | "clear") => void;
  onClose: () => void;
}) {
  const { at, hasComments, canEdit, canSort, onAction, onClose } = props;
  const item = "flex min-h-[44px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-[14px] font-medium text-[#111C18] hover:bg-[#EEF5F2] disabled:opacity-40 sm:min-h-[38px] dark:text-[#E6EEEA] dark:hover:bg-[#13241E]";
  return (
    <FloatingPanel anchor={at} width={232} onClose={onClose} data={{ "data-sheet-context-menu": "" }} label="Menu sel">
      <div className="p-1.5" role="menu">
        <button type="button" role="menuitem" className={item} onClick={() => onAction("comment")} data-sheet-ctx="comment">
          <MessageSquarePlus className="h-4 w-4" aria-hidden /> {hasComments ? "Lihat komentar" : "Tambah komentar"}
        </button>
        <div className="my-1 h-px bg-[#EDF2EF] dark:bg-[#1B2E27]" />
        <button type="button" role="menuitem" className={item} disabled={!canSort} onClick={() => onAction("sort-asc")} data-sheet-ctx="sort-asc">
          <ArrowDownAZ className="h-4 w-4" aria-hidden /> Urutkan kolom A → Z
        </button>
        <button type="button" role="menuitem" className={item} disabled={!canSort} onClick={() => onAction("sort-desc")} data-sheet-ctx="sort-desc">
          <ArrowDownZA className="h-4 w-4" aria-hidden /> Urutkan kolom Z → A
        </button>
        <button type="button" role="menuitem" className={item} onClick={() => onAction("filter")} data-sheet-ctx="filter">
          <Filter className="h-4 w-4" aria-hidden /> Filter kolom ini
        </button>
        {canEdit && (
          <>
            <div className="my-1 h-px bg-[#EDF2EF] dark:bg-[#1B2E27]" />
            <button type="button" role="menuitem" className={item} onClick={() => onAction("clear")} data-sheet-ctx="clear">
              <Eraser className="h-4 w-4" aria-hidden /> Kosongkan sel
            </button>
          </>
        )}
      </div>
    </FloatingPanel>
  );
}
