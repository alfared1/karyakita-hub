"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  FileSignature,
  FileText,
  ListChecks,
  Moon,
  MoreHorizontal,
  PanelLeftClose,
  Pencil,
  PenLine,
  Pin,
  PinOff,
  Plus,
  Sun,
  Trash2,
} from "lucide-react";
import { AI_PRESETS } from "@/lib/ai/presets";
import type { AiPresetId } from "@/lib/ai/protocol";
import { cn } from "@/lib/utils";
import { AiMark } from "./AiMark";
import type { AiConversation } from "./types";
import { IconButton, PopItem, PopMenu } from "./ui";

const PRESET_ICON = { proposal: FileText, kontrak: FileSignature, copywriting: PenLine, syura: ListChecks } as const;

interface AiSidebarProps {
  conversations: AiConversation[];
  activeId: string | null;
  presetId: AiPresetId | null;
  theme: "light" | "dark";
  aiStatus: "checking" | "ready" | "missing" | "offline";
  storageFull: boolean;
  onCollapse: () => void;
  onNew: () => void;
  onPreset: (id: AiPresetId) => void;
  onSelect: (id: string) => void;
  onRename: (id: string, title: string) => void;
  onPin: (id: string, pinned: boolean) => void;
  onDelete: (conversation: AiConversation) => void;
  onToggleTheme: () => void;
}

const STATUS = {
  checking: ["Memeriksa AI…", "bg-[var(--ai-muted)]"],
  ready: ["AI siap dipakai", "bg-[#2f8f70]"],
  missing: ["Kunci AI belum diatur", "bg-[var(--ai-amber)]"],
  offline: ["AI tidak terjangkau", "bg-[var(--ai-danger)]"],
} as const;

export function AiSidebar(props: AiSidebarProps) {
  const sorted = [...props.conversations].sort((a, b) => b.updatedAt - a.updatedAt);
  const pinned = sorted.filter((c) => c.pinned);
  const recent = sorted.filter((c) => !c.pinned);
  const [statusText, statusDot] = STATUS[props.aiStatus];

  const list = (items: AiConversation[]) => (
    <ul className="space-y-0.5">
      {items.map((c) => (
        <ConversationRow key={c.id} conversation={c} active={c.id === props.activeId} {...props} />
      ))}
    </ul>
  );

  return (
    <div className="flex h-full w-[284px] flex-col bg-[var(--ai-sidebar)]">
      <div className="flex h-16 shrink-0 items-center justify-between pl-4 pr-2">
        <div className="flex items-center gap-2.5">
          <AiMark size={30} />
          <span className="font-heading text-[15px] font-bold tracking-[-0.02em]">Asisten AI</span>
        </div>
        <IconButton label="Tutup panel samping" onClick={props.onCollapse}>
          <PanelLeftClose strokeWidth={1.75} />
        </IconButton>
      </div>

      <div className="shrink-0 px-3 pb-3">
        <button
          type="button"
          onClick={props.onNew}
          className="flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#0F4C3A] text-[14px] font-semibold text-white transition-colors hover:bg-[#0B3B2D] active:scale-[0.985]"
        >
          <Plus className="h-4 w-4" strokeWidth={2} />
          Percakapan Baru
        </button>
      </div>

      <nav aria-label="Percakapan dan preset" className="ai-scroll min-h-0 flex-1 overflow-y-auto px-3 pb-4">
        <SectionTitle>Preset peran</SectionTitle>
        <ul className="space-y-0.5">
          {AI_PRESETS.map((p) => {
            const Icon = PRESET_ICON[p.id];
            return (
              <li key={p.id}>
                <button
                  type="button"
                  title={p.description}
                  onClick={() => props.onPreset(p.id)}
                  className={cn(
                    "flex min-h-[40px] w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[13.5px] leading-snug transition-colors hover:bg-[var(--ai-hover)]",
                    props.presetId === p.id && "bg-[var(--ai-bubble)] font-medium"
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0 text-[var(--ai-accent)]" strokeWidth={1.75} />
                  {p.label}
                </button>
              </li>
            );
          })}
        </ul>

        {pinned.length > 0 && (
          <>
            <SectionTitle>Disematkan</SectionTitle>
            {list(pinned)}
          </>
        )}
        <SectionTitle>Riwayat terbaru</SectionTitle>
        {recent.length > 0 ? (
          list(recent)
        ) : (
          <p className="px-2.5 py-1 text-[13px] text-[var(--ai-muted)]">
            {pinned.length ? "Tidak ada percakapan lain." : "Percakapan Anda akan muncul di sini."}
          </p>
        )}
      </nav>

      <div className="shrink-0 space-y-0.5 border-t border-[var(--ai-border)] p-3">
        {props.storageFull && (
          <p className="px-2.5 pb-1 text-[12.5px] text-[var(--ai-amber)]">
            Penyimpanan browser penuh. Riwayat terlama tidak lagi tersimpan.
          </p>
        )}
        <button
          type="button"
          onClick={props.onToggleTheme}
          className="flex min-h-[40px] w-full items-center gap-2.5 rounded-xl px-2.5 text-[13.5px] transition-colors hover:bg-[var(--ai-hover)]"
        >
          {props.theme === "dark" ? <Sun className="h-4 w-4" strokeWidth={1.75} /> : <Moon className="h-4 w-4" strokeWidth={1.75} />}
          {props.theme === "dark" ? "Mode Terang" : "Mode Gelap"}
        </button>
        <Link
          href="/"
          className="flex min-h-[40px] items-center gap-2.5 rounded-xl px-2.5 text-[13.5px] transition-colors hover:bg-[var(--ai-hover)]"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={1.75} />
          Kembali ke Hub
        </Link>
        <p role="status" className="flex items-center gap-2.5 px-2.5 pt-1.5 text-[12.5px] text-[var(--ai-muted)]">
          <span className={cn("mx-1 h-2 w-2 rounded-full", statusDot)} />
          {statusText}
        </p>
      </div>
    </div>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h2 className="px-2.5 pb-1.5 pt-4 text-[12.5px] font-semibold tracking-normal !text-[var(--ai-muted)]">{children}</h2>;
}

function ConversationRow({
  conversation: c,
  active,
  onSelect,
  onRename,
  onPin,
  onDelete,
}: { conversation: AiConversation; active: boolean } & Pick<AiSidebarProps, "onSelect" | "onRename" | "onPin" | "onDelete">) {
  const [editing, setEditing] = useState(false);

  if (editing) {
    const commit = (value: string) => {
      if (value.trim()) onRename(c.id, value.trim().slice(0, 80));
      setEditing(false);
    };
    return (
      <li>
        <input
          ref={(el) => {
            // Menu mengembalikan fokus ke pemicunya saat menutup; ambil alih sesudahnya.
            if (el && document.activeElement !== el && !el.dataset.ready) {
              el.dataset.ready = "1";
              setTimeout(() => el.select(), 60);
            }
          }}
          aria-label="Nama percakapan"
          defaultValue={c.title}
          maxLength={80}
          onKeyDown={(e) => {
            if (e.key === "Enter") commit(e.currentTarget.value);
            if (e.key === "Escape") {
              e.stopPropagation();
              setEditing(false);
            }
          }}
          onBlur={(e) => commit(e.currentTarget.value)}
          className="h-10 w-full rounded-xl border border-[var(--ai-accent)] bg-[var(--ai-bg)] px-2.5 text-[16px] sm:text-[13.5px]"
        />
      </li>
    );
  }

  return (
    <li
      className={cn(
        "group flex items-center rounded-xl transition-colors hover:bg-[var(--ai-hover)]",
        active && "bg-[var(--ai-bubble)]"
      )}
    >
      <button
        type="button"
        onClick={() => onSelect(c.id)}
        aria-current={active ? "true" : undefined}
        className="min-h-[40px] min-w-0 flex-1 truncate rounded-xl px-2.5 text-left text-[13.5px]"
      >
        {c.title}
      </button>
      <PopMenu
        align="end"
        trigger={
          <IconButton
            label={`Opsi untuk ${c.title}`}
            className="h-9 w-9 hover:bg-transparent lg:opacity-0 lg:focus-visible:opacity-100 lg:group-hover:opacity-100 lg:data-[state=open]:opacity-100"
          >
            <MoreHorizontal strokeWidth={1.75} />
          </IconButton>
        }
      >
        <PopItem onSelect={() => onPin(c.id, !c.pinned)}>
          {c.pinned ? <PinOff strokeWidth={1.75} /> : <Pin strokeWidth={1.75} />}
          {c.pinned ? "Lepas sematan" : "Sematkan"}
        </PopItem>
        <PopItem onSelect={() => setEditing(true)}>
          <Pencil strokeWidth={1.75} />
          Ubah nama
        </PopItem>
        <PopItem danger onSelect={() => onDelete(c)}>
          <Trash2 strokeWidth={1.75} />
          Hapus
        </PopItem>
      </PopMenu>
    </li>
  );
}
