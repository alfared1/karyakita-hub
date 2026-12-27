"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUp, Loader2, Maximize2, RotateCcw, Square, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { AI_LIMITS, parseAnswer, type AiScope, type AiStreamEvent } from "@/lib/ai/protocol";
import { AiMarkdown } from "@/components/ai-workspace/AiMarkdown";
import { TaskDraftCard } from "@/components/ai-workspace/TaskDraftCard";
import { extractTaskDrafts } from "@/lib/ai/task-draft";
import { KaryaKitaAIIcon } from "@/components/KaryaKitaAIIcon";
import { extractNavActions } from "@/lib/ai/nav-action";
import { NavActionCards } from "@/components/ai/NavActionCards";
import type { CommandViewer } from "@/config/command-registry";
import "@/components/ai-workspace/ai-workspace.css";

type Msg = { id: string; role: "user" | "assistant"; content: string; status?: "streaming" | "done" | "error" };

export const QUICK_PROMPTS = [
  "Ringkas tugas pekan ini",
  "Bantu pecah tugas sprint jadi sub-task",
  "Cek prioritas kerja hari ini",
];

const HISTORY_LIMIT = 20;
const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Math.random()));

/** Data Hub yang relevan dengan halaman aktif; data Papan Tugas selalu ikut. Hak akses tetap dicek server. */
function scopesFor(pathname: string): AiScope[] {
  const extra: AiScope | null = pathname.startsWith("/klien")
    ? "klien"
    : /^\/(keuangan|laporan-keuangan|spreadsheets)/.test(pathname)
    ? "keuangan"
    : pathname.startsWith("/monev")
    ? "monev"
    : pathname.startsWith("/ai-academy-cms")
    ? "academy"
    : null;
  return extra ? ["tugas", extra] : ["tugas"];
}

function answerText(content: string, streaming: boolean) {
  const p = parseAnswer(content, streaming);
  return [p.before, p.doc ? `**${p.doc.title}**\n\n${p.doc.body}` : "", p.after].filter(Boolean).join("\n\n");
}

function AssistantBubble({
  id,
  content,
  streaming,
  viewer,
  onNavigate,
}: {
  id: string;
  content: string;
  streaming: boolean;
  viewer: CommandViewer;
  onNavigate: () => void;
}) {
  const tasks = extractTaskDrafts(content, streaming);
  const nav = extractNavActions(tasks.text, viewer, streaming);
  const { drafts, invalid, pending } = tasks;
  const text = nav.text;
  const hasDrafts = drafts.length > 0 || pending || invalid > 0;
  return (
    <div className={cn("rounded-2xl rounded-bl-md bg-[#F1F5F3] px-3.5 py-2.5 text-[14px]", hasDrafts ? "w-full max-w-full" : "max-w-[92%]")}>
      {text && <AiMarkdown text={answerText(text, streaming)} />}
      {hasDrafts && (
        <div className={cn("space-y-2.5", text && "mt-2.5")} data-ai-task-drafts="">
          {drafts.map((d, i) => (
            <TaskDraftCard key={`${i}-${d.title}`} draft={d} />
          ))}
          {pending && (
            <p className="inline-flex items-center gap-2 text-[12.5px] text-[#475569]">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Menyusun draf tugas...
            </p>
          )}
          {invalid > 0 && !pending && (
            <p className="text-[12.5px] text-[#B45309]" data-ai-task-invalid="">Satu draf tugas tidak terbaca. Minta Asisten menyusun ulang.</p>
          )}
        </div>
      )}
      {nav.actions.length > 0 && (
        <div className={cn(text && "mt-2.5")}>
          <NavActionCards messageId={id} actions={nav.actions} streaming={streaming} onNavigate={onNavigate} allowAuto />
        </div>
      )}
    </div>
  );
}

export function FloatingAIPanel({
  open,
  onClose,
  pageLabel,
  viewer,
  pendingPrompt,
  onPromptHandled,
}: {
  open: boolean;
  onClose: () => void;
  pageLabel: string;
  viewer: CommandViewer;
  /** Prompt dari Command Bar Beranda / ⌘K yang harus langsung dikirim saat panel siap. */
  pendingPrompt?: { id: number; text: string } | null;
  onPromptHandled?: () => void;
}) {
  const pathname = usePathname();
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Cek konfigurasi tanpa memanggil model (kuota aman).
  useEffect(() => {
    let alive = true;
    fetch("/api/ai/status")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (alive && d && d.configured === false) {
          setNotice("Asisten AI belum aktif karena kunci layanan AI belum diatur di server Hub. Hubungi Alfatih untuk mengaktifkannya.");
        }
      })
      .catch(() => null);
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => () => abortRef.current?.abort(), []);

  useEffect(() => {
    if (!open) return;
    const desktop = window.matchMedia("(min-width: 768px)").matches;
    // Desktop: langsung siap mengetik. HP: jangan memunculkan keyboard otomatis.
    if (desktop) requestAnimationFrame(() => inputRef.current?.focus());
    if (desktop) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages]);

  const patchLast = useCallback((patch: Partial<Msg>) => {
    setMessages((list) => list.map((m, i) => (i === list.length - 1 ? { ...m, ...patch } : m)));
  }, []);

  const send = useCallback(
    async (text: string) => {
      const content = text.trim().slice(0, AI_LIMITS.userInputChars);
      if (!content || busy || notice) return;
      const history: Msg[] = [...messages.filter((m) => m.content.trim() && m.status !== "error"), { id: newId(), role: "user", content }];
      setMessages([...messages, history[history.length - 1], { id: newId(), role: "assistant", content: "", status: "streaming" }]);
      setInput("");
      setBusy(true);

      const controller = new AbortController();
      abortRef.current = controller;
      let answer = "";
      try {
        const res = await fetch("/api/ai/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            mode: "cepat",
            presetId: null,
            scopes: scopesFor(pathname),
            page: pageLabel,
            messages: history.slice(-HISTORY_LIMIT).map((m) => ({ role: m.role, content: m.content.slice(0, AI_LIMITS.messageChars) })),
          }),
        });
        if (!res.ok || !res.body || !res.headers.get("content-type")?.includes("text/event-stream")) {
          const data = await res.json().catch(() => null);
          patchLast({ status: "error", content: data?.error ?? "Asisten AI sedang tidak bisa dihubungi. Coba lagi sebentar lagi." });
          return;
        }
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let failed: string | null = null;
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let cut: number;
          while ((cut = buffer.indexOf("\n\n")) >= 0) {
            const block = buffer.slice(0, cut);
            buffer = buffer.slice(cut + 2);
            for (const line of block.split("\n")) {
              if (!line.startsWith("data: ")) continue;
              let ev: AiStreamEvent;
              try {
                ev = JSON.parse(line.slice(6));
              } catch {
                continue;
              }
              if (ev.type === "delta") answer += ev.text;
              else if (ev.type === "reset") answer = "";
              else if (ev.type === "error") failed = ev.message;
            }
          }
          patchLast({ content: answer });
        }
        if (failed && !answer) patchLast({ status: "error", content: failed });
        else patchLast({ status: "done", content: answer || "Asisten tidak mengirim jawaban. Coba ulangi pertanyaannya." });
      } catch {
        if (controller.signal.aborted) patchLast({ status: "done", content: answer || "Dihentikan." });
        else patchLast({ status: "error", content: "Koneksi terputus saat menunggu jawaban. Coba lagi." });
      } finally {
        abortRef.current = null;
        setBusy(false);
      }
    },
    [busy, messages, notice, pageLabel, pathname, patchLast]
  );

  // Prompt dari luar panel: kirim langsung (jawaban yang masih berjalan dihentikan lebih dulu).
  useEffect(() => {
    if (!pendingPrompt) return;
    if (busy) {
      abortRef.current?.abort();
      return;
    }
    onPromptHandled?.();
    send(pendingPrompt.text);
  }, [pendingPrompt, busy, send, onPromptHandled]);

  return (
    <div style={{ display: open ? undefined : "none" }} data-floating-ai-root="">
      <button
        type="button"
        aria-label="Tutup AI Asisten"
        tabIndex={-1}
        onClick={onClose}
        className="fixed inset-0 z-50 bg-[#0F172A]/30 backdrop-blur-[2px] md:hidden"
      />
      <section
        role="dialog"
        aria-label="KaryaKita AI Asisten"
        data-floating-ai-panel=""
        className={cn(
          "fixed inset-x-0 bottom-0 z-50 flex h-[82dvh] max-h-[82dvh] w-full flex-col overflow-hidden rounded-t-3xl",
          "border border-[#0F4C3A]/15 bg-white/95 shadow-2xl backdrop-blur-xl dark:bg-[#0F1F1A]/95",
          "md:inset-x-auto md:bottom-6 md:right-6 md:h-[520px] md:max-h-[75vh] md:w-[380px] md:rounded-3xl",
          "animate-in fade-in-0 slide-in-from-bottom-4 duration-200 motion-reduce:animate-none print:hidden"
        )}
      >
        <div aria-hidden className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-[#0F4C3A]/15 md:hidden" />
        <header className="flex shrink-0 items-center gap-2.5 border-b border-[#0F4C3A]/10 px-4 py-3">
          <KaryaKitaAIIcon size={28} />
          <div className="min-w-0 flex-1">
            <h2 className="truncate font-heading text-[15px] font-bold tracking-[-0.01em] text-[#0F172A]">KaryaKita AI Asisten</h2>
            <p className="truncate text-[12px] text-[#64748B]" data-floating-ai-context="">Halaman: {pageLabel}</p>
          </div>
          {messages.length > 0 && (
            <button
              type="button"
              aria-label="Mulai obrolan baru"
              title="Mulai obrolan baru"
              disabled={busy}
              onClick={() => setMessages([])}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#475569] transition hover:bg-[#F1F5F9] active:scale-95 disabled:opacity-40"
            >
              <RotateCcw className="h-4 w-4" strokeWidth={1.9} />
            </button>
          )}
          <Link
            href="/asisten"
            aria-label="Buka layar penuh"
            title="Buka layar penuh"
            onClick={onClose}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#475569] transition hover:bg-[#F1F5F9] active:scale-95"
          >
            <Maximize2 className="h-4 w-4" strokeWidth={1.9} />
          </Link>
          <button
            type="button"
            aria-label="Tutup"
            onClick={onClose}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F8FAF9] text-[#475569] transition hover:bg-[#F1F5F9] active:scale-95"
          >
            <X className="h-4 w-4" strokeWidth={2} />
          </button>
        </header>

        <div ref={listRef} className="aiw kk-thin-scroll min-h-0 flex-1 overflow-y-auto !bg-transparent px-4 py-4" aria-live="polite">
          {notice && (
            <p data-floating-ai-notice="" className="mb-3 rounded-2xl border border-[#B45309]/20 bg-[#FEF6E7] px-3.5 py-3 text-[13px] leading-snug text-[#92400E]">
              {notice}
            </p>
          )}
          {messages.length === 0 ? (
            <div className="flex h-full flex-col justify-end gap-3">
              <p className="text-[13.5px] leading-relaxed text-[#475569]">
                Halo! Saya bisa membantu merangkum tugas, memecah pekerjaan sprint, dan menimbang prioritas tim berdasarkan data Hub.
              </p>
              <div className="flex flex-col gap-2" data-floating-ai-quick="">
                {QUICK_PROMPTS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    disabled={Boolean(notice)}
                    onClick={() => send(q)}
                    className="min-h-[44px] rounded-2xl border border-[#0F4C3A]/15 bg-white px-3.5 py-2.5 text-left text-[13.5px] font-medium text-[#0F4C3A] transition hover:bg-[#EEF5F2] active:scale-[0.99] disabled:opacity-50"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <ul className="space-y-3">
              {messages.map((m) => (
                <li key={m.id} className={cn("flex", m.role === "user" ? "justify-end" : "justify-start")} data-ai-msg={m.role}>
                  {m.role === "user" ? (
                    <p className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-[#0F4C3A] px-3.5 py-2.5 text-[14px] leading-relaxed text-white">{m.content}</p>
                  ) : m.status === "error" ? (
                    <p className="max-w-[90%] rounded-2xl rounded-bl-md border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[13.5px] text-rose-700">{m.content}</p>
                  ) : m.status === "streaming" && !m.content ? (
                    <p className="inline-flex items-center gap-2 rounded-2xl rounded-bl-md bg-[#F1F5F3] px-3.5 py-2.5 text-[13px] text-[#475569]">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Menyusun jawaban...
                    </p>
                  ) : (
                    <AssistantBubble id={m.id} content={m.content} streaming={m.status === "streaming"} viewer={viewer} onNavigate={onClose} />
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            send(input);
          }}
          className="sticky bottom-0 flex shrink-0 items-end gap-2 border-t border-[#0F4C3A]/10 bg-white/95 px-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 md:pb-3"
        >
          <label htmlFor="floating-ai-input" className="sr-only">
            Tulis pertanyaan untuk AI Asisten
          </label>
          <textarea
            id="floating-ai-input"
            ref={inputRef}
            rows={1}
            value={input}
            disabled={Boolean(notice)}
            maxLength={AI_LIMITS.userInputChars}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                send(input);
              }
            }}
            placeholder="Tanyakan sesuatu..."
            className="max-h-32 min-h-[44px] flex-1 resize-none rounded-2xl border border-[#0F4C3A]/15 bg-white px-3.5 py-2.5 text-base text-[#0F172A] outline-none placeholder:text-[#94A3B8] focus:border-[#0F4C3A]/40 focus:ring-2 focus:ring-[#0F4C3A]/15 disabled:bg-[#F8FAF9] md:text-[14px]"
          />
          {busy ? (
            <button
              type="button"
              aria-label="Hentikan jawaban"
              onClick={() => abortRef.current?.abort()}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#0F172A] text-white transition active:scale-95"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
            </button>
          ) : (
            <button
              type="submit"
              aria-label="Kirim"
              disabled={!input.trim() || Boolean(notice)}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#0F4C3A] text-white transition active:scale-95 disabled:bg-[#0F4C3A]/30"
            >
              <ArrowUp className="h-5 w-5" strokeWidth={2.2} />
            </button>
          )}
        </form>
      </section>
    </div>
  );
}
