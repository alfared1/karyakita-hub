"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AI_LIMITS,
  composeAnswer,
  parseAnswer,
  type AiChatRequest,
  type AiMode,
  type AiPresetId,
  type AiRequestMessage,
  type AiScope,
  type AiStreamEvent,
} from "@/lib/ai/protocol";
import type { AiAttachment, AiConversation, AiMessage } from "./types";

const MAX_CONVERSATIONS = 100;
const newId = () => crypto.randomUUID();

function load(key: string): AiConversation[] {
  try {
    const raw = JSON.parse(localStorage.getItem(key) ?? "[]");
    if (!Array.isArray(raw)) return [];
    return (raw as AiConversation[])
      .filter((c) => c && typeof c.id === "string" && Array.isArray(c.messages))
      .map((c) => ({
        ...c,
        messages: c.messages.map((m) => (m.status === "streaming" ? { ...m, status: "stopped" as const } : m)),
      }));
  } catch {
    return [];
  }
}

const byRecent = (a: AiConversation, b: AiConversation) => b.updatedAt - a.updatedAt;

/** Kembalikan false bila penyimpanan browser penuh dan riwayat lama terpaksa dipangkas. */
function save(key: string, list: AiConversation[]): boolean {
  let keep = [...list].sort((a, b) => Number(b.pinned) - Number(a.pinned) || byRecent(a, b)).slice(0, MAX_CONVERSATIONS);
  for (let trimmed = false; ; trimmed = true) {
    const slim = keep.map((c) => ({
      ...c,
      messages: c.messages.map((m) => ({ ...m, attachments: m.attachments?.map((a) => ({ ...a, data: undefined })) })),
    }));
    try {
      localStorage.setItem(key, JSON.stringify(slim));
      return !trimmed;
    } catch {
      if (keep.length <= 1) return false;
      keep = keep.slice(0, Math.floor(keep.length * 0.7) || 1);
    }
  }
}

function messageText(m: AiMessage): string {
  if (m.role === "assistant") {
    return m.draft ? composeAnswer(parseAnswer(m.content), m.draft) : m.content;
  }
  const extra = (m.attachments ?? []).map((a) => {
    const name = a.name.replace(/["<>]/g, "");
    if (a.kind === "text") return `<lampiran nama="${name}">\n${a.text}\n</lampiran>`;
    return a.data ? `[Lampiran: ${name}]` : `[Lampiran ${name} tidak lagi tersedia; minta pengguna mengunggah ulang bila perlu]`;
  });
  return [m.content, ...extra].filter(Boolean).join("\n\n").slice(0, AI_LIMITS.messageChars);
}

function toRequestMessages(messages: AiMessage[]): AiRequestMessage[] {
  const usable = messages.filter((m) => m.content.trim() || m.attachments?.length).slice(-AI_LIMITS.messagesPerRequest);
  let budget: number = AI_LIMITS.inlineBase64Chars;
  const out: AiRequestMessage[] = [];
  // Dari yang terbaru, agar berkas terakhir yang diprioritaskan masuk batas ukuran.
  for (let i = usable.length - 1; i >= 0; i--) {
    const m = usable[i];
    const files: NonNullable<AiRequestMessage["files"]> = [];
    for (const a of m.attachments ?? []) {
      if (!a.data || !a.mimeType || a.data.length > budget) continue;
      budget -= a.data.length;
      files.push({ name: a.name, mimeType: a.mimeType, data: a.data });
    }
    out.unshift({
      role: m.role,
      content: messageText(m).slice(0, AI_LIMITS.messageChars),
      ...(files.length ? { files } : {}),
    });
  }
  return out;
}

export function useAiChat(userId: string) {
  const storageKey = `kk_ai_v1:${userId}`;
  const [conversations, setConversations] = useState<AiConversation[]>(() => load(storageKey));
  const [activeId, setActiveId] = useState<string | null>(null);
  const [streamingId, setStreamingId] = useState<string | null>(null);
  const [storageFull, setStorageFull] = useState(false);
  const [draftSettings, setDraftSettings] = useState<{ mode: AiMode; presetId: AiPresetId | null }>({
    mode: "cepat",
    presetId: null,
  });
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setStorageFull(!save(storageKey, conversations)), 400);
    return () => clearTimeout(t);
  }, [conversations, storageKey]);

  // Simpan segera saat tab ditutup, dan ikuti perubahan dari tab lain.
  const latest = useRef(conversations);
  latest.current = conversations;
  useEffect(() => {
    const flush = () => save(storageKey, latest.current);
    const sync = (e: StorageEvent) => {
      if (e.key !== storageKey || abortRef.current) return;
      const incoming = load(storageKey);
      // Pertahankan berkas biner yang hanya ada di memori tab ini.
      const blobs = new Map(
        latest.current.flatMap((c) => c.messages.flatMap((m) => (m.attachments ?? []).map((a) => [a.id, a.data] as const)))
      );
      for (const c of incoming) for (const m of c.messages) for (const a of m.attachments ?? []) a.data = blobs.get(a.id);
      setConversations(incoming);
    };
    window.addEventListener("pagehide", flush);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("pagehide", flush);
      window.removeEventListener("storage", sync);
    };
  }, [storageKey]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const active = conversations.find((c) => c.id === activeId) ?? null;
  const mode = active?.mode ?? draftSettings.mode;
  const presetId = active?.presetId ?? (active ? null : draftSettings.presetId);

  const patchConversation = useCallback((id: string, patch: Partial<AiConversation>) => {
    setConversations((list) => list.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  }, []);

  const patchMessage = useCallback((convId: string, msgId: string, patch: Partial<AiMessage>) => {
    setConversations((list) =>
      list.map((c) =>
        c.id === convId ? { ...c, messages: c.messages.map((m) => (m.id === msgId ? { ...m, ...patch } : m)) } : c
      )
    );
  }, []);

  const stop = useCallback(() => abortRef.current?.abort(), []);

  /** Kirim `history` (berakhir dengan pesan pengguna) dan alirkan jawabannya ke percakapan. */
  const run = useCallback(
    async (conv: AiConversation, history: AiMessage[]) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      const answer: AiMessage = { id: newId(), role: "assistant", content: "", status: "streaming" };
      const next: AiConversation = { ...conv, messages: [...history, answer], updatedAt: Date.now() };
      setConversations((list) => [next, ...list.filter((c) => c.id !== conv.id)]);
      setActiveId(conv.id);
      setStreamingId(answer.id);

      let content = "";
      let thoughts = "";
      let final: Partial<AiMessage> | null = null;
      let timer: ReturnType<typeof setTimeout> | null = null;
      const flush = () => {
        timer = null;
        patchMessage(conv.id, answer.id, { content, thoughts });
      };
      const schedule = () => {
        timer ??= setTimeout(flush, 50);
      };
      const failWith = (error: NonNullable<AiMessage["error"]>) => {
        final = { status: "error", error };
      };

      try {
        const body: AiChatRequest = {
          mode: conv.mode,
          presetId: conv.presetId,
          scopes: [...new Set(history.flatMap((m) => m.scopes ?? []))],
          messages: toRequestMessages(history),
        };
        const res = await fetch("/api/ai/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
          signal: controller.signal,
        });

        if (!res.ok || !res.body || !res.headers.get("content-type")?.includes("text/event-stream")) {
          const data = await res.json().catch(() => null);
          failWith({
            code: data?.code ?? (res.status === 401 ? "auth" : res.status === 413 ? "too_large" : "unavailable"),
            message:
              data?.error ??
              (res.status === 413
                ? "Ukuran pesan dan lampiran terlalu besar. Kurangi lampiran, lalu kirim lagi."
                : "Asisten AI sedang tidak bisa dihubungi. Coba lagi sebentar lagi."),
            retryable: data?.retryable ?? res.status >= 500,
          });
        } else {
          const reader = res.body.getReader();
          const decoder = new TextDecoder();
          let buffer = "";
          for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const frames = buffer.split("\n\n");
            buffer = frames.pop() ?? "";
            for (const frame of frames) {
              if (!frame.startsWith("data:")) continue;
              const event = JSON.parse(frame.slice(5)) as AiStreamEvent;
              if (event.type === "delta") content += event.text;
              else if (event.type === "thought") thoughts += event.text;
              else if (event.type === "reset") thoughts = "";
              else if (event.type === "meta") patchMessage(conv.id, answer.id, { sources: event.sources });
              else if (event.type === "done") final = { status: "done", truncated: event.truncated, fallback: event.fallback };
              else failWith({ code: event.code, message: event.message, retryable: event.retryable });
              schedule();
            }
          }
          if (!final) failWith({ code: "interrupted", message: "Koneksi terputus sebelum jawaban selesai.", retryable: true });
        }
      } catch {
        if (controller.signal.aborted) final = { status: "stopped" };
        else
          failWith({
            code: "network",
            message: "Jaringan terputus. Periksa koneksi internet Anda, lalu coba lagi.",
            retryable: true,
          });
      } finally {
        if (timer) clearTimeout(timer);
        patchMessage(conv.id, answer.id, { content, thoughts, ...final });
        if (abortRef.current === controller) {
          abortRef.current = null;
          setStreamingId(null);
        }
      }
    },
    [patchMessage]
  );

  const send = useCallback(
    (text: string, attachments: AiAttachment[] = [], scopes: AiScope[] = []) => {
      const content = text.trim();
      if (!content && !attachments.length) return;
      const conv: AiConversation = active ?? {
        id: newId(),
        title: (content || attachments[0].name).replace(/\s+/g, " ").slice(0, 60),
        pinned: false,
        updatedAt: Date.now(),
        messages: [],
        ...draftSettings,
      };
      const message: AiMessage = { id: newId(), role: "user", content, status: "done", attachments, scopes };
      void run(conv, [...conv.messages, message]);
    },
    [active, draftSettings, run]
  );

  const editAndResend = useCallback(
    (messageId: string, text: string) => {
      if (!active) return;
      const at = active.messages.findIndex((m) => m.id === messageId);
      if (at === -1) return;
      void run(active, [...active.messages.slice(0, at), { ...active.messages[at], id: newId(), content: text.trim() }]);
    },
    [active, run]
  );

  /** Buat ulang / coba lagi: buang jawaban terakhir dan kirim ulang pesan sebelumnya. */
  const regenerate = useCallback(() => {
    if (!active) return;
    const lastUser = active.messages.findLastIndex((m) => m.role === "user");
    if (lastUser !== -1) void run(active, active.messages.slice(0, lastUser + 1));
  }, [active, run]);

  const startNew = useCallback(
    (preset: AiPresetId | null = null) => {
      setDraftSettings({ mode, presetId: preset });
      setActiveId(null);
    },
    [mode]
  );

  const remove = useCallback(
    (id: string) => {
      const target = latest.current.find((c) => c.id === id);
      if (target?.messages.some((m) => m.id === streamingId)) abortRef.current?.abort();
      setConversations((list) => list.filter((c) => c.id !== id));
      setActiveId((cur) => (cur === id ? null : cur));
    },
    [streamingId]
  );

  const setMode = useCallback(
    (value: AiMode) => (active ? patchConversation(active.id, { mode: value }) : setDraftSettings((s) => ({ ...s, mode: value }))),
    [active, patchConversation]
  );

  const clearPreset = useCallback(
    () => (active ? patchConversation(active.id, { presetId: null }) : setDraftSettings((s) => ({ ...s, presetId: null }))),
    [active, patchConversation]
  );

  const saveDraft = useCallback(
    (messageId: string, draft: { title: string; body: string }) => {
      if (active) patchMessage(active.id, messageId, { draft });
    },
    [active, patchMessage]
  );

  return {
    conversations,
    active,
    mode,
    presetId,
    streaming: streamingId !== null,
    streamingId,
    storageFull,
    select: setActiveId,
    startNew,
    send,
    stop,
    editAndResend,
    regenerate,
    remove,
    rename: (id: string, title: string) => patchConversation(id, { title }),
    togglePin: (id: string, pinned: boolean) => patchConversation(id, { pinned }),
    setMode,
    clearPreset,
    saveDraft,
  };
}
