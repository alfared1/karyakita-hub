"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowDown } from "lucide-react";
import { getPreset, getRoleStarters } from "@/lib/ai/presets";
import type { AiPresetId } from "@/lib/ai/protocol";
import { AiMark } from "./AiMark";
import { AiMessageItem } from "./AiMessageItem";
import type { AiMessage, AiUser } from "./types";
import { IconButton } from "./ui";

interface AiChatCanvasProps {
  user: AiUser;
  conversationId: string | null;
  presetId: AiPresetId | null;
  messages: AiMessage[];
  streaming: boolean;
  canvasMessageId: string | null;
  onStarter: (prompt: string) => void;
  onEdit: (id: string, text: string) => void;
  onRegenerate: () => void;
  onContinue: () => void;
  onOpenCanvas: (id: string) => void;
}

export function AiChatCanvas(props: AiChatCanvasProps) {
  const { messages, conversationId } = props;
  const scroller = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);
  const [away, setAway] = useState(false);

  const toBottom = useCallback((smooth = false) => {
    const el = scroller.current;
    el?.scrollTo({ top: el.scrollHeight, behavior: smooth ? "smooth" : "auto" });
  }, []);

  // Pesan baru selalu membawa pandangan ke bawah; saat streaming hanya bila pembaca tidak menggulir ke atas.
  const count = messages.length;
  useEffect(() => {
    pinned.current = true;
    toBottom();
  }, [conversationId, count, toBottom]);
  useLayoutEffect(() => {
    if (pinned.current) toBottom();
  }, [messages, toBottom]);

  return (
    <div className="relative min-h-0 flex-1">
      <div
        ref={scroller}
        onScroll={(e) => {
          const el = e.currentTarget;
          pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
          setAway(!pinned.current);
        }}
        className="ai-scroll h-full overflow-y-auto overscroll-contain"
      >
        {messages.length === 0 ? (
          <EmptyState {...props} />
        ) : (
          <div className="mx-auto w-full max-w-[820px] space-y-8 px-4 pb-10 pt-6 sm:px-6">
            {messages.map((m, i) => (
              <AiMessageItem
                key={m.id}
                message={m}
                isLast={i === messages.length - 1}
                busy={props.streaming}
                canvasOpen={props.canvasMessageId === m.id}
                onEdit={props.onEdit}
                onRegenerate={props.onRegenerate}
                onContinue={props.onContinue}
                onOpenCanvas={props.onOpenCanvas}
              />
            ))}
          </div>
        )}
      </div>
      {away && messages.length > 0 && (
        <IconButton
          label="Ke pesan terbaru"
          onClick={() => toBottom(true)}
          className="absolute bottom-3 left-1/2 -translate-x-1/2 border border-[var(--ai-border)] bg-[var(--ai-pop)] shadow-[var(--ai-shadow)] hover:bg-[var(--ai-input)]"
        >
          <ArrowDown strokeWidth={1.75} />
        </IconButton>
      )}
    </div>
  );
}

function EmptyState({ user, presetId, onStarter }: AiChatCanvasProps) {
  const preset = getPreset(presetId);
  const starters = preset?.starters ?? getRoleStarters(user.role, user.division);
  return (
    <div className="mx-auto flex min-h-full w-full max-w-[820px] flex-col justify-center px-4 py-8 sm:px-6">
      <AiMark size={48} />
      <h1 className="mt-5 text-balance text-[28px] font-bold leading-tight tracking-[-0.025em] sm:text-[36px]">
        {preset ? preset.label : `Assalamu’alaikum, ${user.name}`}
      </h1>
      <p className="mt-2 text-[16px] text-[var(--ai-muted)] sm:text-[17px]">
        {preset ? preset.description : "Apa yang ingin dikerjakan hari ini?"}
      </p>
      <ul className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {starters.map((s) => (
          <li key={s.title}>
            <button
              type="button"
              onClick={() => onStarter(s.prompt)}
              className="h-full w-full rounded-2xl border border-[var(--ai-border)] p-4 text-left transition-colors hover:border-[var(--ai-accent)] hover:bg-[var(--ai-input)]"
            >
              <span className="block text-[15px] font-semibold">{s.title}</span>
              <span className="mt-1 line-clamp-2 block text-[13.5px] leading-snug text-[var(--ai-muted)]">{s.prompt.trim()}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
