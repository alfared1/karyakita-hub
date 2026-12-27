"use client";

/**
 * Mesin AI Smart Search & Command Bar (dipakai Hero Command Bar Beranda dan palet ⌘K global).
 * Dual-mode: pencarian instan (halaman & aksi lokal 0 ms + data Hub via /api/search/command, debounce 250 ms)
 * dan eksekusi AI Asisten eksisting (prompt diteruskan ke panel yang sama lewat ai-bridge).
 */
import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  Bot,
  BriefcaseBusiness,
  CheckSquare,
  Compass,
  CornerDownLeft,
  HandCoins,
  Loader2,
  Lock,
  Newspaper,
  PieChart,
  Plus,
  Search,
  Table2,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  COMMAND_PAGES,
  canOpenPage,
  detectNavIntent,
  restrictedNote,
  searchActions,
  searchPages,
  type CommandViewer,
} from "@/config/command-registry";
import { openAIWithPrompt, showToast, type AIPromptRequest } from "@/components/ai/ai-bridge";
import { requestQuickTask } from "@/lib/quick-task-event";
import { defaultDraftDue } from "@/lib/ai/task-draft";
import type { CommandEntity, CommandEntityType } from "@/app/api/search/command/route";

/* ───────────────────────── Tipe & eksekusi ───────────────────────── */

export type CommandRun =
  | { type: "nav"; href: string; title: string; toast?: boolean }
  | { type: "quick-task" }
  | { type: "ai"; prompt: string }
  | { type: "blocked"; message: string };

type IconKey = "page" | "action" | "ai" | "blocked" | "intent" | CommandEntityType;

export interface CommandItem {
  id: string;
  group: string;
  title: string;
  subtitle?: string;
  badge?: string | null;
  icon: IconKey;
  run: CommandRun;
}

export function useRunCommand(source: AIPromptRequest["source"]) {
  const router = useRouter();
  return (run: CommandRun) => {
    if (run.type === "nav") {
      if (run.toast) showToast(`Mengarahkan ke ${run.title}…`);
      router.push(run.href);
    } else if (run.type === "quick-task") {
      requestQuickTask({ dueDate: defaultDraftDue() });
    } else if (run.type === "ai") {
      openAIWithPrompt({ prompt: run.prompt, source });
    } else {
      showToast(run.message);
    }
  };
}

/* ───────────────────────── Chip pintasan (maks. 4, sesuai peran) ───────────────────────── */

export interface CommandChip {
  id: string;
  label: string;
  icon: "ai" | "nav" | "task";
  run: CommandRun;
}

export function chipsFor(v: CommandViewer): CommandChip[] {
  const syirkah = COMMAND_PAGES.find((p) => p.key === "bagi-hasil");
  const laporan = COMMAND_PAGES.find((p) => p.key === "laporan");
  const navChip: CommandChip | null =
    syirkah && canOpenPage(syirkah, v)
      ? { id: "chip-syirkah", label: "Buka Bagi Hasil Syirkah", icon: "nav", run: { type: "nav", href: syirkah.href, title: syirkah.title } }
      : laporan
      ? { id: "chip-laporan", label: "Buka Laporan Keuangan", icon: "nav", run: { type: "nav", href: laporan.href, title: laporan.title } }
      : null;
  return [
    { id: "chip-deadline", label: "Cek deadline terdekat", icon: "ai", run: { type: "ai", prompt: "Apa saja tenggat tugas terdekat saya? Urutkan dari yang paling mendesak dan beri saran prioritas singkat." } },
    { id: "chip-ringkas", label: "Ringkas proyek aktif", icon: "ai", run: { type: "ai", prompt: "Ringkas progres tugas dan proyek aktif tim pekan ini secara singkat, sebutkan yang berisiko terlambat." } },
    ...(navChip ? [navChip] : []),
    { id: "chip-task", label: "Buat tugas baru", icon: "task", run: { type: "quick-task" } },
  ].slice(0, 4) as CommandChip[];
}

/* ───────────────────────── Hook pencarian ───────────────────────── */

const ENTITY_GROUP: Record<CommandEntityType, "Tugas & Proyek" | "Klien & Dokumen"> = {
  task: "Tugas & Proyek",
  syirkah: "Tugas & Proyek",
  lead: "Klien & Dokumen",
  report: "Klien & Dokumen",
  sheet: "Klien & Dokumen",
  article: "Klien & Dokumen",
};

export function useCommandSearch(viewer: CommandViewer) {
  const [query, setQuery] = useState("");
  const [remote, setRemote] = useState<{ q: string; results: CommandEntity[] }>({ q: "", results: [] });
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(0);
  const trimmed = query.trim();

  useEffect(() => {
    if (trimmed.length < 2) {
      setLoading(false);
      return;
    }
    const ctrl = new AbortController();
    setLoading(true);
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search/command?q=${encodeURIComponent(trimmed)}`, { signal: ctrl.signal, cache: "no-store" });
        if (!res.ok) throw new Error(String(res.status));
        const data = (await res.json()) as { results: CommandEntity[] };
        setRemote({ q: trimmed, results: data.results ?? [] });
      } catch {
        if (!ctrl.signal.aborted) setRemote({ q: trimmed, results: [] });
      } finally {
        if (!ctrl.signal.aborted) setLoading(false);
      }
    }, 250);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [trimmed]);

  const items = useMemo<CommandItem[]>(() => {
    if (!trimmed) return [];
    const ai: CommandItem = { id: "ai", group: "Tanyakan ke AI Assistant", title: `Tanyakan ke AI: \u201c${trimmed}\u201d`, subtitle: "Jalankan dengan AI Assistant", icon: "ai", run: { type: "ai", prompt: trimmed } };
    const intent = detectNavIntent(trimmed, viewer);
    if (intent?.status === "ok") {
      return [
        { id: `intent-${intent.page.key}`, group: "Arahkan Langsung", title: `Buka ${intent.page.title}`, subtitle: "Tekan Enter untuk pindah halaman", icon: "intent", run: { type: "nav", href: intent.page.href, title: intent.page.title, toast: true } },
        ai,
      ];
    }
    if (intent?.status === "forbidden") {
      return [{ id: `blocked-${intent.page.key}`, group: "Akses Terbatas", title: restrictedNote(intent.page), subtitle: "Halaman tidak dibuka untuk peran Anda", icon: "blocked", run: { type: "blocked", message: restrictedNote(intent.page) } }, ai];
    }
    const pages: CommandItem[] = searchPages(trimmed, viewer).map((p) => ({
      id: `page-${p.key}`,
      group: "Halaman & Modul",
      title: p.title,
      subtitle: p.blurb,
      icon: "page",
      run: { type: "nav", href: p.href, title: p.title },
    }));
    const actions: CommandItem[] = searchActions(trimmed, viewer).map((a) => {
      const r = a.run(viewer);
      return {
        id: `action-${a.id}`,
        group: "Aksi Cepat",
        title: a.label,
        subtitle: a.subtitle,
        icon: "action",
        run: r.type === "navigate" ? { type: "nav", href: r.href, title: a.label } : r.type === "quick-task" ? { type: "quick-task" } : { type: "ai", prompt: r.prompt },
      } satisfies CommandItem;
    });
    const fresh = remote.q === trimmed ? remote.results : [];
    const entities = (group: string) =>
      fresh
        .filter((e) => ENTITY_GROUP[e.type] === group)
        .slice(0, 4)
        .map<CommandItem>((e) => ({ id: `${e.type}-${e.id}`, group, title: e.title, subtitle: e.subtitle, badge: e.badge, icon: e.type, run: { type: "nav", href: e.href, title: e.title } }));
    const data = [...pages, ...actions, ...entities("Tugas & Proyek"), ...entities("Klien & Dokumen")];
    // Kalimat panjang / tanpa padanan → AI menjadi aksi utama; kata kunci pendek → hasil pencarian di atas.
    const words = trimmed.split(/\s+/).length;
    return data.length > 0 && words <= 4 ? [...data, ai] : [ai, ...data];
  }, [trimmed, viewer, remote]);

  useEffect(() => setActive(0), [items.length, trimmed]);

  return { query, setQuery, items, active, setActive, loading: loading && trimmed.length >= 2 };
}

/* ───────────────────────── Tampilan hasil ───────────────────────── */

const ICONS: Record<IconKey, React.ElementType> = {
  page: Compass,
  intent: Compass,
  action: Plus,
  ai: Bot,
  blocked: Lock,
  task: CheckSquare,
  syirkah: HandCoins,
  lead: BriefcaseBusiness,
  report: PieChart,
  sheet: Table2,
  article: Newspaper,
};

export function CommandResults({
  listId,
  items,
  active,
  setActive,
  onRun,
  loading,
  className,
}: {
  listId: string;
  items: CommandItem[];
  active: number;
  setActive: (i: number) => void;
  onRun: (item: CommandItem) => void;
  loading: boolean;
  className?: string;
}) {
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`#${CSS.escape(`${listId}-opt-${active}`)}`)?.scrollIntoView({ block: "nearest" });
  }, [active, listId]);

  let lastGroup = "";
  return (
    <div ref={listRef} id={listId} role="listbox" aria-label="Hasil pencarian" className={cn("space-y-0.5", className)} data-command-results="">
      {items.map((item, i) => {
        const Icon = ICONS[item.icon];
        const header = item.group !== lastGroup ? item.group : null;
        lastGroup = item.group;
        const selected = i === active;
        return (
          <React.Fragment key={item.id}>
            {header && (
              <p role="presentation" className="px-3 pb-1 pt-2.5 text-[11.5px] font-semibold tracking-[0.02em] text-[#64748B] first:pt-1" data-command-group={header}>
                {header}
                {header === "Tugas & Proyek" && loading ? " · memuat…" : ""}
              </p>
            )}
            <div
              id={`${listId}-opt-${i}`}
              role="option"
              aria-selected={selected}
              data-command-item={item.id}
              data-command-kind={item.run.type}
              onMouseMove={() => !selected && setActive(i)}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onRun(item)}
              className={cn(
                "flex min-h-[48px] cursor-pointer items-center gap-3 rounded-xl px-3 py-2 transition-colors duration-150",
                selected ? "bg-[#EEF5F2]" : "hover:bg-[#F5F7F6]"
              )}
            >
              <span
                className={cn(
                  "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
                  item.icon === "ai" ? "bg-[#0F4C3A] text-white" : item.icon === "blocked" ? "bg-[#FEF6E7] text-[#B45309]" : "bg-[#EEF5F2] text-[#0F4C3A]"
                )}
              >
                <Icon className="h-4 w-4" strokeWidth={1.9} aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5">
                  <span className="truncate text-[14px] font-medium text-[#0F172A]">{item.title}</span>
                  {item.icon === "ai" && <span className="shrink-0 rounded-md bg-[#0F4C3A]/10 px-1.5 py-px text-[10.5px] font-bold tracking-wide text-[#0F4C3A]">AI</span>}
                </span>
                {item.subtitle && <span className="block truncate text-[12.5px] text-[#64748B]">{item.subtitle}</span>}
              </span>
              {item.badge && <span className="hidden shrink-0 rounded-full bg-[#F1F5F9] px-2 py-0.5 text-[11.5px] font-medium text-[#475569] sm:inline">{item.badge}</span>}
              {selected ? (
                <span className="hidden shrink-0 items-center gap-1 text-[11.5px] font-medium text-[#0F4C3A] md:inline-flex">
                  <CornerDownLeft className="h-3.5 w-3.5" aria-hidden /> Enter
                </span>
              ) : item.run.type === "nav" ? (
                <ArrowUpRight className="h-4 w-4 shrink-0 text-[#94A3B8]" aria-hidden />
              ) : null}
            </div>
          </React.Fragment>
        );
      })}
      {loading && items.every((i) => i.group !== "Tugas & Proyek") && (
        <p className="flex items-center gap-2 px-3 py-2 text-[12.5px] text-[#64748B]">
          <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden /> Mencari data Hub…
        </p>
      )}
    </div>
  );
}

/** Navigasi keyboard listbox: ArrowUp/Down, Enter, Esc. */
export function useCommandKeys(opts: { items: CommandItem[]; active: number; setActive: (i: number) => void; onRun: (item: CommandItem) => void; onEscape: () => void }) {
  return (e: React.KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return;
    const n = opts.items.length;
    if (e.key === "ArrowDown" && n) {
      e.preventDefault();
      opts.setActive((opts.active + 1) % n);
    } else if (e.key === "ArrowUp" && n) {
      e.preventDefault();
      opts.setActive((opts.active - 1 + n) % n);
    } else if (e.key === "Enter") {
      const item = opts.items[opts.active];
      if (item) {
        e.preventDefault();
        opts.onRun(item);
      }
    } else if (e.key === "Escape") {
      e.preventDefault();
      opts.onEscape();
    }
  };
}

/* ───────────────────────── Panel lengkap (Sheet ponsel & palet ⌘K) ───────────────────────── */

export function CommandChips({ chips, onRun, className }: { chips: CommandChip[]; onRun: (c: CommandChip) => void; className?: string }) {
  return (
    <div className={cn("no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1", className)} data-command-chips="">
      {chips.map((c) => {
        const Icon = c.icon === "ai" ? Bot : c.icon === "nav" ? Compass : Plus;
        return (
          <button
            key={c.id}
            type="button"
            onClick={() => onRun(c)}
            data-command-chip={c.id}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-slate-200/90 bg-white px-3.5 text-[13px] font-medium text-[#334155] transition-colors duration-150 hover:border-[#0F4C3A]/30 hover:text-[#0F4C3A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/30 md:min-h-[36px]"
          >
            <Icon className="h-3.5 w-3.5 text-[#0F4C3A]" strokeWidth={2} aria-hidden />
            {c.label}
          </button>
        );
      })}
    </div>
  );
}

export const COMMAND_PLACEHOLDER = "Cari halaman, buka fitur, kelola tugas, atau tanyakan ke AI Assistant...";

/**
 * Input + hasil + chip dalam satu panel. Dipakai Full-Screen Search Sheet ponsel (Beranda & ⌘K)
 * dan dialog ⌘K desktop. `onDone` dipanggil setelah aksi dijalankan / Batal.
 */
export function CommandPanel({
  viewer,
  source,
  onDone,
  variant,
}: {
  viewer: CommandViewer;
  source: AIPromptRequest["source"];
  onDone: () => void;
  variant: "sheet" | "dialog";
}) {
  const listId = useId().replace(/:/g, "");
  const search = useCommandSearch(viewer);
  const runCommand = useRunCommand(source);
  const inputRef = useRef<HTMLInputElement>(null);
  const chips = useMemo(() => chipsFor(viewer), [viewer]);
  const browse = useMemo(() => COMMAND_PAGES.filter((p) => canOpenPage(p, viewer) && p.key !== "beranda"), [viewer]);

  useEffect(() => {
    const t = requestAnimationFrame(() => inputRef.current?.focus());
    return () => cancelAnimationFrame(t);
  }, []);

  const run = (r: CommandRun) => {
    onDone();
    runCommand(r);
  };
  const onKeyDown = useCommandKeys({ items: search.items, active: search.active, setActive: search.setActive, onRun: (i) => run(i.run), onEscape: onDone });

  return (
    <div className={cn("flex min-h-0 flex-1 flex-col", variant === "dialog" && "max-h-[min(560px,80vh)]")} data-command-panel={variant}>
      <div className={cn("flex items-center gap-2 border-b border-slate-200/80 bg-white", variant === "sheet" ? "px-3 pb-2.5 pt-[calc(env(safe-area-inset-top)+10px)]" : "px-4 py-3")}>
        <div className="relative flex min-w-0 flex-1 items-center">
          <Search className="pointer-events-none absolute left-3.5 h-[18px] w-[18px] text-[#64748B]" strokeWidth={1.9} aria-hidden />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded={search.items.length > 0}
            aria-controls={listId}
            aria-activedescendant={search.items.length ? `${listId}-opt-${search.active}` : undefined}
            aria-autocomplete="list"
            aria-label="Cari atau tanyakan ke AI Assistant"
            enterKeyHint="go"
            autoComplete="off"
            value={search.query}
            onChange={(e) => search.setQuery(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder={variant === "sheet" ? "Cari halaman atau tanya AI…" : COMMAND_PLACEHOLDER}
            data-command-input={variant}
            className="h-12 w-full min-w-0 rounded-2xl border border-slate-200/90 bg-white pl-10 pr-11 text-base text-[#0F172A] outline-none transition-[border-color,box-shadow] duration-200 placeholder:text-[#94A3B8] focus:border-[#0F4C3A] focus:ring-4 focus:ring-[#0F4C3A]/10 md:text-[14.5px]"
          />
          {search.query && (
            <button
              type="button"
              aria-label="Bersihkan teks"
              onClick={() => {
                search.setQuery("");
                inputRef.current?.focus();
              }}
              className="absolute right-0.5 inline-flex h-11 w-11 items-center justify-center rounded-full text-[#64748B] hover:text-[#0F172A]"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          )}
        </div>
        {variant === "sheet" ? (
          <button type="button" onClick={onDone} className="min-h-[44px] shrink-0 px-2 text-[15px] font-semibold text-[#0F4C3A]" data-command-cancel="">
            Batal
          </button>
        ) : (
          <kbd className="hidden shrink-0 rounded-md border border-slate-200 bg-[#F8FAF9] px-2 py-0.5 text-[11px] font-medium text-[#64748B] sm:inline-block">Esc</kbd>
        )}
      </div>
      <div className={cn("kk-thin-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain", variant === "sheet" ? "px-2 py-3 pb-[calc(env(safe-area-inset-bottom)+16px)]" : "p-2")}>
        {search.query.trim() ? (
          <CommandResults listId={listId} items={search.items} active={search.active} setActive={search.setActive} onRun={(i) => run(i.run)} loading={search.loading} />
        ) : (
          <div className="space-y-4 px-1">
            <div>
              <p className="px-2 pb-2 text-[11.5px] font-semibold tracking-[0.02em] text-[#64748B]">Pintasan</p>
              <CommandChips chips={chips} onRun={(c) => run(c.run)} className="flex-wrap overflow-visible" />
            </div>
            <div>
              <p className="px-2 pb-1 text-[11.5px] font-semibold tracking-[0.02em] text-[#64748B]">Halaman & Modul</p>
              <ul data-command-browse="">
                {browse.map((p) => (
                  <li key={p.key}>
                    <button
                      type="button"
                      onClick={() => run({ type: "nav", href: p.href, title: p.title })}
                      className="flex min-h-[48px] w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-[#F5F7F6]"
                    >
                      <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EEF5F2] text-[#0F4C3A]">
                        <Compass className="h-4 w-4" strokeWidth={1.9} aria-hidden />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[14px] font-medium text-[#0F172A]">{p.title}</span>
                        <span className="block truncate text-[12.5px] text-[#64748B]">{p.blurb}</span>
                      </span>
                      <ArrowUpRight className="h-4 w-4 shrink-0 text-[#94A3B8]" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/** Full-Screen Top-Anchored Search Sheet (ponsel): input menempel di atas agar tidak tertutup keyboard. */
export function CommandSheet({ open, onClose, viewer, source }: { open: boolean; onClose: () => void; viewer: CommandViewer; source: AIPromptRequest["source"] }) {
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.dataset.kkCommand = "on";
    return () => {
      document.body.style.overflow = prev;
      delete document.documentElement.dataset.kkCommand;
    };
  }, [open]);
  if (!open || typeof document === "undefined") return null;
  // Portal ke <body>: induk halaman yang memakai transform tidak boleh menggeser lapisan fixed ini.
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Pencarian & AI Assistant" className="fixed inset-0 z-[65] flex flex-col bg-[#F8FAF9] motion-safe:animate-in motion-safe:fade-in-0 motion-safe:duration-150" data-command-sheet="">
      <CommandPanel viewer={viewer} source={source} onDone={onClose} variant="sheet" />
    </div>,
    document.body
  );
}
