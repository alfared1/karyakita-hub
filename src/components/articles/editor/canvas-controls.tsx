"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Editor } from "@tiptap/core";
import { TextSelection } from "@tiptap/pm/state";
import { useEditorState } from "@tiptap/react";
import { BubbleMenu } from "@tiptap/react/menus";
import { DragHandle } from "@tiptap/extension-drag-handle-react";
import {
  ArrowDown,
  ArrowUp,
  Bold,
  Check,
  Copy,
  GripVertical,
  Highlighter,
  Italic,
  Link2,
  Palette,
  Plus,
  Strikethrough,
  Trash2,
  Underline as UnderlineIcon,
  Unlink,
} from "lucide-react";
import { HIGHLIGHT_COLORS, isSafeHref } from "@/lib/article-markdown";
import { cn } from "@/lib/utils";
import { useSlashState, type SlashStore } from "@/components/articles/editor/extensions";

const popover = "rounded-[14px] border border-[var(--ke-line)] bg-[var(--ke-sheet)] shadow-[0_12px_36px_-10px_rgba(10,20,17,0.28)]";

/* ───────────── Menu "/" ───────────── */

const MENU_HEIGHT = 340;

export function SlashMenu({ store }: { store: SlashStore }) {
  const state = useSlashState(store);
  const [index, setIndex] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const items = useMemo(() => state?.items ?? [], [state]);
  const active = Math.min(index, Math.max(0, items.length - 1));

  const query = state?.query;
  useEffect(() => setIndex(0), [query]);

  useEffect(() => {
    store.onKey = (e) => {
      if (!state || items.length === 0) return false;
      if (e.key === "ArrowDown") setIndex((active + 1) % items.length);
      else if (e.key === "ArrowUp") setIndex((active - 1 + items.length) % items.length);
      else if (e.key === "Enter" || e.key === "Tab") state.command(items[active]);
      else return false;
      return true;
    };
    return () => {
      store.onKey = null;
    };
  }, [store, state, items, active]);

  useEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [active, items]);

  // Posisi menu dihitung ulang saat halaman digulir.
  const [, setTick] = useState(0);
  const open = Boolean(state);
  useEffect(() => {
    if (!open) return;
    const bump = () => setTick((n) => n + 1);
    window.addEventListener("scroll", bump, true);
    window.addEventListener("resize", bump);
    return () => {
      window.removeEventListener("scroll", bump, true);
      window.removeEventListener("resize", bump);
    };
  }, [open]);

  const rect = state?.clientRect?.();
  if (!state || !rect || (items.length === 0 && (query?.length ?? 0) > 12)) return null;
  const above = rect.bottom + MENU_HEIGHT > window.innerHeight && rect.top > window.innerHeight / 2;
  const style: React.CSSProperties = {
    left: Math.max(8, Math.min(rect.left, window.innerWidth - 288)),
    ...(above ? { bottom: window.innerHeight - rect.top + 8 } : { top: rect.bottom + 8 }),
    maxHeight: Math.min(MENU_HEIGHT, above ? rect.top - 72 : window.innerHeight - rect.bottom - 16),
  };

  return (
    <div
      ref={listRef}
      role="listbox"
      aria-label="Sisipkan blok"
      data-slash-menu=""
      className={cn("fixed z-40 w-[280px] overflow-y-auto overscroll-contain p-1.5", popover)}
      style={style}
    >
      {items.length === 0 && <p className="px-3 py-3 text-[13px] text-[var(--ke-muted)]">Blok tidak ditemukan.</p>}
      {items.map((item, i) => (
        <React.Fragment key={item.label}>
          {(i === 0 || items[i - 1].group !== item.group) && (
            <p className="px-2.5 pb-1 pt-2 text-[11px] font-semibold text-[var(--ke-muted)]">{item.group}</p>
          )}
          <button
            type="button"
            role="option"
            aria-selected={i === active}
            onMouseDown={(e) => e.preventDefault()}
            onMouseMove={() => setIndex(i)}
            onClick={() => state.command(item)}
            className={cn(
              "flex w-full items-center gap-3 rounded-[10px] px-2.5 py-2 text-left",
              i === active && "bg-[var(--ke-tint)]"
            )}
          >
            <item.icon className="h-[18px] w-[18px] shrink-0 text-[var(--ke-accent)]" strokeWidth={1.8} />
            <span className="min-w-0">
              <span className="block text-[13.5px] font-medium leading-tight text-[var(--ke-ink)]">{item.label}</span>
              <span className="block text-[12px] leading-tight text-[var(--ke-muted)]">{item.hint}</span>
            </span>
          </button>
        </React.Fragment>
      ))}
    </div>
  );
}

/* ───────────── Tombol + dan pegangan geser ───────────── */

const handleButton =
  "flex h-7 w-6 items-center justify-center rounded-[7px] text-[var(--ke-muted)] transition-colors hover:bg-[var(--ke-tint)] hover:text-[var(--ke-accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--ke-accent)_40%,transparent)]";

export function BlockControls({ editor }: { editor: Editor }) {
  const target = useRef(-1);
  const [menuPos, setMenuPos] = useState<number | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  // Harus stabil: perubahan referensi membuat plugin DragHandle dipasang ulang.
  const onNodeChange = useCallback(({ pos }: { pos: number }) => {
    target.current = pos;
  }, []);
  const position = useMemo(
    () => ({ placement: window.matchMedia("(max-width: 900px)").matches ? ("top-end" as const) : ("left-start" as const) }),
    []
  );

  const closeMenu = useCallback(() => {
    setMenuPos(null);
    if (!editor.isDestroyed) editor.view.dispatch(editor.state.tr.setMeta("lockDragHandle", false));
  }, [editor]);

  useEffect(() => {
    if (menuPos === null) return;
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as globalThis.Node)) closeMenu();
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closeMenu();
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuPos, closeMenu]);

  /** Sisipkan paragraf berisi "/" setelah blok ini (atau pakai blok ini bila kosong) sehingga menu blok terbuka. */
  function addBlock() {
    const pos = target.current;
    const node = pos >= 0 ? editor.state.doc.nodeAt(pos) : null;
    if (!node) return;
    const tr = editor.state.tr;
    let start = pos + 1;
    if (node.type.name !== "paragraph" || node.content.size > 0) {
      start = pos + node.nodeSize + 1;
      tr.insert(pos + node.nodeSize, editor.schema.nodes.paragraph.create());
    }
    tr.setSelection(TextSelection.create(tr.doc, start)).insertText("/").scrollIntoView();
    editor.view.dispatch(tr);
    editor.view.focus();
  }

  function act(kind: "up" | "down" | "copy" | "delete" | "tone") {
    const pos = menuPos;
    closeMenu();
    if (pos === null) return;
    const { state } = editor;
    const node = state.doc.nodeAt(pos);
    if (!node) return;
    const $pos = state.doc.resolve(pos);
    const { tr } = state;
    if (kind === "delete") tr.delete(pos, pos + node.nodeSize);
    else if (kind === "copy") tr.insert(pos + node.nodeSize, node.copy(node.content));
    else if (kind === "tone") tr.setNodeMarkup(pos, undefined, { tone: node.attrs.tone === "amber" ? "mint" : "amber" });
    else if (kind === "up") {
      if (!$pos.nodeBefore) return;
      tr.delete(pos, pos + node.nodeSize).insert(pos - $pos.nodeBefore.nodeSize, node);
    } else {
      const next = state.doc.nodeAt(pos + node.nodeSize);
      if (!next) return;
      tr.delete(pos, pos + node.nodeSize).insert(pos + next.nodeSize, node);
    }
    editor.view.dispatch(tr.scrollIntoView());
    editor.view.focus();
  }

  const isCallout = menuPos !== null && editor.state.doc.nodeAt(menuPos)?.type.name === "callout";
  const actions = [
    { kind: "up", label: "Pindah ke Atas", icon: ArrowUp },
    { kind: "down", label: "Pindah ke Bawah", icon: ArrowDown },
    { kind: "copy", label: "Duplikat", icon: Copy },
    ...(isCallout ? [{ kind: "tone", label: "Ganti Warna Callout", icon: Palette } as const] : []),
    { kind: "delete", label: "Hapus Blok", icon: Trash2 },
  ] as const;

  return (
    <DragHandle editor={editor} onNodeChange={onNodeChange} computePositionConfig={position} className="z-20">
      <div ref={rootRef} className="relative flex items-center rounded-[8px] bg-[var(--ke-sheet)] pr-1.5" data-block-controls="">
        <button type="button" className={handleButton} aria-label="Tambah blok" title="Tambah blok" onClick={addBlock}>
          <Plus className="h-4 w-4" />
        </button>
        <button
          type="button"
          className={cn(handleButton, "cursor-grab active:cursor-grabbing")}
          aria-label="Geser atau buka menu blok"
          aria-haspopup="menu"
          aria-expanded={menuPos !== null}
          title="Geser untuk memindah, klik untuk menu"
          onClick={() => {
            if (menuPos !== null) return closeMenu();
            if (target.current < 0) return;
            editor.view.dispatch(editor.state.tr.setMeta("lockDragHandle", true));
            setMenuPos(target.current);
          }}
        >
          <GripVertical className="h-4 w-4" />
        </button>
        {menuPos !== null && (
          <div role="menu" className={cn("absolute right-0 top-8 z-30 w-[210px] p-1.5 sm:left-6 sm:right-auto", popover)}>
            {actions.map((a) => (
              <button
                key={a.kind}
                type="button"
                role="menuitem"
                onClick={() => act(a.kind)}
                className={cn(
                  "flex w-full items-center gap-2.5 rounded-[9px] px-2.5 py-2 text-left text-[13px] font-medium hover:bg-[var(--ke-tint)]",
                  a.kind === "delete" ? "text-rose-700 dark:text-rose-400" : "text-[var(--ke-ink)]"
                )}
              >
                <a.icon className="h-4 w-4" strokeWidth={1.8} /> {a.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </DragHandle>
  );
}

/* ───────────── Toolbar melayang ───────────── */

function ToolButton({
  label,
  active,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cn(
        "flex h-8 min-w-8 items-center justify-center rounded-[8px] px-1.5 text-[12.5px] font-semibold text-[var(--ke-ink)] hover:bg-[var(--ke-tint)]",
        active && "bg-[var(--ke-tint)] text-[var(--ke-accent)]"
      )}
    >
      {children}
    </button>
  );
}

const Separator = () => <span className="mx-0.5 h-5 w-px bg-[var(--ke-line)]" aria-hidden="true" />;

export function FloatingToolbar({ editor }: { editor: Editor }) {
  const [linkDraft, setLinkDraft] = useState<string | null>(null);
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      paragraph: e.isActive("paragraph") && !e.isActive("blockquote"),
      h2: e.isActive("heading", { level: 2 }),
      h3: e.isActive("heading", { level: 3 }),
      quote: e.isActive("blockquote"),
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      underline: e.isActive("underline"),
      strike: e.isActive("strike"),
      link: e.isActive("link"),
      mint: e.isActive("highlight", { color: HIGHLIGHT_COLORS.mint }),
      amber: e.isActive("highlight", { color: HIGHLIGHT_COLORS.amber }),
      selection: `${e.state.selection.from}-${e.state.selection.to}`,
    }),
  });
  useEffect(() => setLinkDraft(null), [s.selection]);

  const icon = "h-4 w-4";
  const chain = () => editor.chain().focus();

  function applyLink(e: React.FormEvent) {
    e.preventDefault();
    const raw = (linkDraft ?? "").trim();
    const href = !raw || isSafeHref(raw) ? raw : `https://${raw}`;
    if (!href) chain().extendMarkRange("link").unsetLink().run();
    else chain().extendMarkRange("link").setLink({ href }).run();
    setLinkDraft(null);
  }

  return (
    <BubbleMenu
      editor={editor}
      pluginKey="textToolbar"
      options={{ placement: "top", offset: 8 }}
      shouldShow={({ editor: e, state, from, to }) =>
        e.isEditable && state.selection instanceof TextSelection && from !== to && !e.isActive("codeBlock") &&
        state.doc.textBetween(from, to).trim().length > 0
      }
      className="z-40"
    >
      <div className={cn("flex max-w-[calc(100vw-16px)] flex-wrap items-center gap-0.5 p-1", popover)} role="toolbar" aria-label="Format teks" data-floating-toolbar="">
        {linkDraft !== null ? (
          <form onSubmit={applyLink} className="flex items-center gap-1">
            <input
              autoFocus
              value={linkDraft}
              onChange={(e) => setLinkDraft(e.target.value)}
              onKeyDown={(e) => e.key === "Escape" && setLinkDraft(null)}
              placeholder="https://…"
              aria-label="Alamat tautan"
              className="h-8 w-56 rounded-[8px] bg-[var(--ke-tint)] px-2.5 text-[13px] text-[var(--ke-ink)] outline-none"
            />
            <button type="submit" aria-label="Terapkan tautan" className="flex h-8 w-8 items-center justify-center rounded-[8px] bg-[#0F4C3A] text-white">
              <Check className={icon} />
            </button>
          </form>
        ) : (
          <>
            {!editor.isActive("table") && (
              <>
                <ToolButton label="Paragraf" active={s.paragraph} onClick={() => chain().setParagraph().run()}>Teks</ToolButton>
                <ToolButton label="Heading 2" active={s.h2} onClick={() => chain().toggleHeading({ level: 2 }).run()}>H2</ToolButton>
                <ToolButton label="Heading 3" active={s.h3} onClick={() => chain().toggleHeading({ level: 3 }).run()}>H3</ToolButton>
                <ToolButton label="Kutipan" active={s.quote} onClick={() => chain().toggleBlockquote().run()}>Kutip</ToolButton>
                <Separator />
              </>
            )}
            <ToolButton label="Tebal" active={s.bold} onClick={() => chain().toggleBold().run()}><Bold className={icon} /></ToolButton>
            <ToolButton label="Miring" active={s.italic} onClick={() => chain().toggleItalic().run()}><Italic className={icon} /></ToolButton>
            <ToolButton label="Garis bawah" active={s.underline} onClick={() => chain().toggleUnderline().run()}><UnderlineIcon className={icon} /></ToolButton>
            <ToolButton label="Coret" active={s.strike} onClick={() => chain().toggleStrike().run()}><Strikethrough className={icon} /></ToolButton>
            <Separator />
            <ToolButton label="Tautan" active={s.link} onClick={() => setLinkDraft(editor.getAttributes("link").href ?? "")}><Link2 className={icon} /></ToolButton>
            {s.link && (
              <ToolButton label="Lepas tautan" onClick={() => chain().extendMarkRange("link").unsetLink().run()}><Unlink className={icon} /></ToolButton>
            )}
            <ToolButton label="Highlight mint" active={s.mint} onClick={() => chain().toggleHighlight({ color: HIGHLIGHT_COLORS.mint }).run()}>
              <Highlighter className={cn(icon, "text-[#0F4C3A] dark:text-[#7CC4A8]")} />
            </ToolButton>
            <ToolButton label="Highlight amber" active={s.amber} onClick={() => chain().toggleHighlight({ color: HIGHLIGHT_COLORS.amber }).run()}>
              <Highlighter className={cn(icon, "text-[#B45309]")} />
            </ToolButton>
          </>
        )}
      </div>
    </BubbleMenu>
  );
}

/** Kendali baris & kolom, tampil saat kursor berada di dalam tabel. */
export function TableToolbar({ editor }: { editor: Editor }) {
  const chain = () => editor.chain().focus();
  return (
    <BubbleMenu
      editor={editor}
      pluginKey="tableToolbar"
      options={{ placement: "top", offset: 8 }}
      shouldShow={({ editor: e, state }) => e.isEditable && e.isActive("table") && state.selection.empty}
      className="z-30"
    >
      <div className={cn("flex items-center gap-0.5 p-1", popover)} role="toolbar" aria-label="Atur tabel">
        <ToolButton label="Tambah baris" onClick={() => chain().addRowAfter().run()}>+ Baris</ToolButton>
        <ToolButton label="Tambah kolom" onClick={() => chain().addColumnAfter().run()}>+ Kolom</ToolButton>
        <Separator />
        <ToolButton label="Hapus baris" onClick={() => chain().deleteRow().run()}>− Baris</ToolButton>
        <ToolButton label="Hapus kolom" onClick={() => chain().deleteColumn().run()}>− Kolom</ToolButton>
        <ToolButton label="Hapus tabel" onClick={() => chain().deleteTable().run()}><Trash2 className="h-4 w-4" /></ToolButton>
      </div>
    </BubbleMenu>
  );
}
