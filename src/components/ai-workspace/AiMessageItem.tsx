"use client";

import { memo, useContext, useEffect, useState } from "react";
import { ChevronRight, FileText, Image as ImageIcon, PanelRightOpen, Pencil, RotateCcw } from "lucide-react";
import { AI_SCOPE_LABEL, parseAnswer } from "@/lib/ai/protocol";
import { cn } from "@/lib/utils";
import { AiMark } from "./AiMark";
import { AiMarkdown } from "./AiMarkdown";
import { TaskDraftCard } from "./TaskDraftCard";
import { extractTaskDrafts } from "@/lib/ai/task-draft";
import { extractNavActions } from "@/lib/ai/nav-action";
import { NavActionCards, NavViewerContext } from "@/components/ai/NavActionCards";
import type { AiMessage } from "./types";
import { CopyButton, IconButton } from "./ui";

interface AiMessageItemProps {
  message: AiMessage;
  isLast: boolean;
  busy: boolean;
  canvasOpen: boolean;
  onEdit: (id: string, text: string) => void;
  onRegenerate: () => void;
  onContinue: () => void;
  onOpenCanvas: (id: string) => void;
}

const actionClass =
  "inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3 text-[13px] text-[var(--ai-muted)] transition-colors hover:bg-[var(--ai-hover)] hover:text-[var(--ai-text)] [&_svg]:h-4 [&_svg]:w-4";

export const AiMessageItem = memo(function AiMessageItem(props: AiMessageItemProps) {
  return props.message.role === "user" ? <UserMessage {...props} /> : <AssistantMessage {...props} />;
});

function UserMessage({ message, busy, onEdit }: AiMessageItemProps) {
  const [draft, setDraft] = useState<string | null>(null);

  if (draft !== null) {
    const submit = () => {
      if (!draft.trim() || busy) return;
      onEdit(message.id, draft);
      setDraft(null);
    };
    return (
      <div className="rounded-3xl border border-[var(--ai-border)] bg-[var(--ai-input)] p-4">
        <textarea
          autoFocus
          aria-label="Edit pesan"
          value={draft}
          rows={Math.min(10, draft.split("\n").length + 1)}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              submit();
            }
            if (e.key === "Escape") setDraft(null);
          }}
          className="ai-bare w-full resize-none bg-transparent text-[16px] leading-relaxed sm:text-[15px]"
        />
        <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
          <p className="mr-auto text-[12.5px] text-[var(--ai-muted)]">Pesan sesudahnya akan diganti.</p>
          <button type="button" onClick={() => setDraft(null)} className={actionClass}>
            Batal
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={!draft.trim() || busy}
            className="min-h-[36px] rounded-full bg-[#0F4C3A] px-4 text-[13px] font-semibold text-white hover:bg-[#0B3B2D] disabled:opacity-45"
          >
            Kirim Ulang
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="group flex items-start justify-end gap-1">
      <IconButton
        label="Edit & kirim ulang"
        disabled={busy}
        onClick={() => setDraft(message.content)}
        className="lg:opacity-0 lg:focus-visible:opacity-100 lg:group-hover:opacity-100"
      >
        <Pencil strokeWidth={1.75} />
      </IconButton>
      <div className="min-w-0 max-w-[85%] space-y-2 sm:max-w-[75%]">
        {(message.attachments?.length || message.scopes?.length) ? (
          <ul className="flex flex-wrap justify-end gap-1.5">
            {message.attachments?.map((a) => (
              <li key={a.id} className="flex max-w-full items-center gap-1.5 rounded-full border border-[var(--ai-border)] px-3 py-1 text-[12.5px] text-[var(--ai-muted)]">
                {a.mimeType?.startsWith("image/") ? <ImageIcon className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} /> : <FileText className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />}
                <span className="truncate">{a.name}</span>
              </li>
            ))}
            {message.scopes?.map((s) => (
              <li key={s} className="rounded-full border border-[var(--ai-border)] px-3 py-1 text-[12.5px] text-[var(--ai-muted)]">
                {AI_SCOPE_LABEL[s]}
              </li>
            ))}
          </ul>
        ) : null}
        {message.content && (
          <div className="ml-auto w-fit max-w-full whitespace-pre-wrap rounded-2xl bg-[var(--ai-bubble)] px-4 py-2.5 text-[15px] leading-relaxed [overflow-wrap:anywhere]">
            {message.content}
          </div>
        )}
      </div>
    </div>
  );
}

function AssistantMessage({ message, isLast, busy, canvasOpen, onRegenerate, onContinue, onOpenCanvas }: AiMessageItemProps) {
  const streaming = message.status === "streaming";
  const viewer = useContext(NavViewerContext);
  // Riwayat yang dimuat ulang tidak boleh memicu pindah halaman otomatis; hanya jawaban yang ditulis sekarang.
  const [fresh, setFresh] = useState(streaming);
  useEffect(() => {
    if (streaming) setFresh(true);
  }, [streaming]);
  const rawTasks = extractTaskDrafts(message.content, streaming);
  const nav = extractNavActions(rawTasks.text, viewer, streaming);
  const tasks = { ...rawTasks, text: nav.text };
  const { before, doc, after } = parseAnswer(tasks.text, streaming);
  const hasContent = Boolean(message.content);
  const title = message.draft?.title ?? doc?.title;
  const body = message.draft?.body ?? doc?.body ?? "";
  // Setelah disunting di Canvas, "Salin" harus memberi versi yang terlihat di Canvas.
  const plain = doc ? [before, body, after].filter(Boolean).join("\n\n") : message.draft?.body ?? tasks.text;

  return (
    <article aria-label="Jawaban Asisten AI" className="flex flex-col gap-3 sm:flex-row sm:gap-4">
      <AiMark size={30} active={streaming} />
      <div className="min-w-0 flex-1 space-y-3 sm:pt-0.5">
        {message.thoughts && <Thinking text={message.thoughts} active={streaming && !hasContent} />}
        {streaming && !hasContent && !message.thoughts && (
          <Waiting />
        )}

        {before && <AiMarkdown text={before} />}
        {doc && (
          <button
            type="button"
            onClick={() => onOpenCanvas(message.id)}
            className={cn(
              "flex w-full items-center gap-3 rounded-2xl border border-[var(--ai-border)] bg-[var(--ai-input)] p-4 text-left transition-colors hover:border-[var(--ai-accent)]",
              canvasOpen && "border-[var(--ai-accent)]"
            )}
          >
            <FileText className="h-5 w-5 shrink-0 text-[var(--ai-accent)]" strokeWidth={1.75} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-semibold">{title}</span>
              <span className="block text-[13px] text-[var(--ai-muted)]">
                {streaming && !doc.closed ? "Sedang ditulis…" : `${body.split(/\s+/).filter(Boolean).length} kata`}
              </span>
            </span>
            <span className="text-[13px] font-medium text-[var(--ai-accent)]">{canvasOpen ? "Terbuka" : "Buka di Canvas"}</span>
          </button>
        )}
        {after && <AiMarkdown text={after} />}
        {(tasks.drafts.length > 0 || tasks.pending || tasks.invalid > 0) && (
          <div className="space-y-3" data-ai-task-drafts="">
            {tasks.drafts.map((d, i) => (
              <TaskDraftCard key={`${i}-${d.title}`} draft={d} variant="workspace" />
            ))}
            {tasks.pending && <p className="text-[14px] text-[var(--ai-muted)]">Menyusun draf tugas…</p>}
            {tasks.invalid > 0 && !tasks.pending && (
              <p className="text-[13.5px] text-[#B45309]" data-ai-task-invalid="">Satu draf tugas tidak terbaca. Minta Asisten menyusun ulang.</p>
            )}
          </div>
        )}

        {nav.actions.length > 0 && <NavActionCards messageId={message.id} actions={nav.actions} streaming={streaming} variant="workspace" allowAuto={fresh} />}

        {message.error && (
          <div role="alert" className="flex flex-wrap items-center gap-3 rounded-2xl border border-[var(--ai-border)] bg-[var(--ai-input)] px-4 py-3">
            <p className="min-w-[200px] flex-1 text-[14px]">{message.error.message}</p>
            {isLast && message.error.code === "auth" ? (
              <a href="/login?callbackUrl=/asisten" className="inline-flex min-h-[40px] items-center rounded-full bg-[#0F4C3A] px-4 text-[13.5px] font-semibold text-white">
                Masuk Lagi
              </a>
            ) : isLast ? (
              <button
                type="button"
                onClick={onRegenerate}
                disabled={busy}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-full bg-[#0F4C3A] px-4 text-[13.5px] font-semibold text-white hover:bg-[#0B3B2D] disabled:opacity-45"
              >
                <RotateCcw className="h-4 w-4" strokeWidth={1.75} />
                Coba Lagi
              </button>
            ) : null}
          </div>
        )}
        {message.status === "stopped" && <p className="text-[13px] text-[var(--ai-muted)]">Jawaban dihentikan.</p>}
        {message.truncated && (
          <p className="flex flex-wrap items-center gap-2 text-[13px] text-[var(--ai-muted)]">
            Jawaban mencapai batas panjang.
            {isLast && (
              <button type="button" disabled={busy} onClick={onContinue} className="min-h-[36px] font-semibold text-[var(--ai-accent)] underline underline-offset-4">
                Lanjutkan
              </button>
            )}
          </p>
        )}

        {message.fallback && (
          <p className="text-[12.5px] text-[var(--ai-muted)]">Model utama sedang padat, jadi dijawab model cadangan.</p>
        )}

        {!streaming && (
          <div className="-ml-3 flex flex-wrap items-center">
            {hasContent && <CopyButton label="Salin" getText={() => plain} className={actionClass} />}
            {isLast && !message.error && (
              <button type="button" onClick={onRegenerate} disabled={busy} className={actionClass}>
                <RotateCcw strokeWidth={1.75} />
                Buat Ulang
              </button>
            )}
            {hasContent && !doc && (
              <button type="button" onClick={() => onOpenCanvas(message.id)} className={actionClass}>
                <PanelRightOpen strokeWidth={1.75} />
                Buka di Canvas
              </button>
            )}
            {message.sources && message.sources.length > 0 && hasContent && (
              <span className="px-3 py-1 text-[12.5px] text-[var(--ai-muted)]">
                Data Hub: {message.sources.map((s) => AI_SCOPE_LABEL[s]).join(", ")}
              </span>
            )}
          </div>
        )}
      </div>
    </article>
  );
}

function Waiting() {
  const [long, setLong] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setLong(true), 7000);
    return () => clearTimeout(t);
  }, []);
  return (
    <p role="status" className="text-[15px] text-[var(--ai-muted)]">
      {long ? "Masih dianalisis. Permintaan yang berat bisa memakan waktu sampai satu menit." : "Menyiapkan jawaban…"}
    </p>
  );
}

function Thinking({ text, active }: { text: string; active: boolean }) {
  return (
    <details className="group/think">
      <summary className="inline-flex min-h-[36px] cursor-pointer list-none items-center gap-1.5 rounded-full text-[13.5px] font-medium text-[var(--ai-muted)] hover:text-[var(--ai-text)] [&::-webkit-details-marker]:hidden">
        <ChevronRight className="h-4 w-4 transition-transform group-open/think:rotate-90" strokeWidth={1.75} />
        {active ? "Sedang berpikir…" : "Tampilkan proses berpikir"}
      </summary>
      <div className="mt-2 border-l-2 border-[var(--ai-border)] pl-4 text-[var(--ai-muted)] [&_.ai-md]:text-[14px]">
        <AiMarkdown text={text} />
      </div>
    </details>
  );
}
