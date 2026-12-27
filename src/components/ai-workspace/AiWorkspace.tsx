"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Check, ChevronDown, Menu as MenuIcon, PanelRight, X } from "lucide-react";
import { UserAvatar } from "@/components/shared/user-avatar";
import { getPreset } from "@/lib/ai/presets";
import { parseAnswer, type AiMode } from "@/lib/ai/protocol";
import { cn } from "@/lib/utils";
import { AiChatCanvas } from "./AiChatCanvas";
import { AiMark } from "./AiMark";
import { AiPillInput } from "./AiPillInput";
import { AiSidebar } from "./AiSidebar";
import { AiSplitCanvas } from "./AiSplitCanvas";
import { AiVoiceOverlay } from "./AiVoiceOverlay";
import type { AiConversation, AiUser } from "./types";
import { NavViewerContext } from "@/components/ai/NavActionCards";
import { IconButton, PopItem, PopMenu, PortalContext } from "./ui";
import { useAiChat } from "./use-ai-chat";
import "./ai-workspace.css";
import { useResolvedTheme } from "@/components/shared/theme-control";
import { setThemePref } from "@/lib/theme";

const MODES: Record<AiMode, { label: string; hint: string }> = {
  cepat: { label: "Cepat", hint: "Tugas harian dan jawaban ringkas" },
  mendalam: { label: "Analisis Mendalam", hint: "Strategi dan dokumen kompleks" },
};

const DESKTOP = "(min-width: 1024px)";
const subscribeDesktop = (cb: () => void) => {
  const mq = window.matchMedia(DESKTOP);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};

function readPref(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function writePref(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {}
}

const noSubscribe = () => () => undefined;

/** Riwayat dan tema dibaca dari browser, jadi ruang kerja baru dirender setelah hidrasi. */
export function AiWorkspace({ user }: { user: AiUser }) {
  const hydrated = useSyncExternalStore(noSubscribe, () => true, () => false);
  if (!hydrated) return <AiWorkspaceLoading />;
  return (
    <NavViewerContext.Provider value={{ role: user.role, isCoFounder: !!user.isCoFounder }}>
      <Workspace user={user} />
    </NavViewerContext.Provider>
  );
}

export function AiWorkspaceLoading() {
  return (
    <div className="aiw fixed inset-0 flex items-center justify-center" role="status" aria-label="Memuat Asisten AI">
      <AiMark size={48} active />
    </div>
  );
}

function Workspace({ user }: { user: AiUser }) {
  const chat = useAiChat(user.id);
  const isDesktop = useSyncExternalStore(subscribeDesktop, () => window.matchMedia(DESKTOP).matches, () => true);

  const [container, setContainer] = useState<HTMLElement | null>(null);
  // Mengikuti tema global Hub (Terang | Gelap | Otomatis) agar tidak ada dua pengaturan tema.
  const theme = useResolvedTheme();
  const [sidebarOpen, setSidebarOpen] = useState(() => readPref("kk_ai_sidebar") !== "closed");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [deleting, setDeleting] = useState<AiConversation | null>(null);
  const [input, setInput] = useState("");
  const [canvasId, setCanvasId] = useState<string | null>(null);
  const [aiStatus, setAiStatus] = useState<"checking" | "ready" | "missing" | "offline">("checking");
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    fetch("/api/ai/status")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d: { configured: boolean }) => setAiStatus(d.configured ? "ready" : "missing"))
      .catch(() => setAiStatus("offline"));
  }, []);

  const messages = chat.active?.messages ?? [];
  const canvasMessage = messages.find((m) => m.id === canvasId) ?? null;

  // Buka Canvas otomatis sekali saat dokumen mulai ditulis (desktop saja).
  const autoOpened = useRef<string | null>(null);
  const live = messages.find((m) => m.id === chat.streamingId);
  const liveHasDoc = Boolean(live && parseAnswer(live.content, true).doc);
  useEffect(() => {
    if (!isDesktop || !live || !liveHasDoc || autoOpened.current === live.id) return;
    autoOpened.current = live.id;
    setCanvasId(live.id);
  }, [isDesktop, live, liveHasDoc]);

  const latestDoc = messages.findLast((m) => m.role === "assistant" && (m.draft || parseAnswer(m.content, true).doc));
  const canvasTarget = canvasMessage ?? latestDoc ?? null;

  function toggleSidebar(open: boolean) {
    setSidebarOpen(open);
    writePref("kk_ai_sidebar", open ? "open" : "closed");
  }

  function toggleTheme() {
    setThemePref(theme === "dark" ? "light" : "dark");
  }

  function leaveConversation(action: () => void) {
    action();
    setCanvasId(null);
    setDrawerOpen(false);
  }

  const focusInput = () => setTimeout(() => inputRef.current?.focus(), 60);

  const { stop, send, editAndResend, regenerate } = chat;
  const openCanvas = useCallback((id: string) => setCanvasId(id), []);
  const continueAnswer = useCallback(() => send("Lanjutkan tepat dari bagian terakhir, tanpa mengulang."), [send]);

  const sidebar = (
    <AiSidebar
      conversations={chat.conversations}
      activeId={chat.active?.id ?? null}
      presetId={chat.presetId}
      theme={theme}
      aiStatus={aiStatus}
      storageFull={chat.storageFull}
      onCollapse={() => (isDesktop ? toggleSidebar(false) : setDrawerOpen(false))}
      onNew={() => {
        leaveConversation(() => chat.startNew());
        focusInput();
      }}
      onPreset={(id) => leaveConversation(() => chat.startNew(id))}
      onSelect={(id) => leaveConversation(() => chat.select(id))}
      onRename={chat.rename}
      onPin={chat.togglePin}
      onDelete={setDeleting}
      onToggleTheme={toggleTheme}
    />
  );

  const canvasDoc = canvasMessage && (canvasMessage.draft ?? parseAnswer(canvasMessage.content, true).doc);
  const canvas = canvasMessage && (
    <AiSplitCanvas
      key={canvasMessage.id}
      title={canvasDoc?.title ?? chat.active?.title ?? "Dokumen"}
      body={canvasDoc?.body ?? canvasMessage.content}
      streaming={canvasMessage.status === "streaming"}
      onSave={(doc) => chat.saveDraft(canvasMessage.id, doc)}
      onClose={() => setCanvasId(null)}
    />
  );

  const preset = getPreset(chat.presetId);
  const split = isDesktop && Boolean(canvas);

  return (
    <div ref={setContainer} data-theme={theme} className="aiw fixed inset-0 flex h-dvh overflow-hidden">
      <PortalContext.Provider value={container}>
        {isDesktop && (
          <aside
            aria-label="Panel samping Asisten AI"
            inert={!sidebarOpen}
            className={cn(
              "shrink-0 overflow-hidden border-[var(--ai-border)] transition-[width] duration-300 [transition-timing-function:cubic-bezier(0.22,1,0.36,1)]",
              sidebarOpen ? "w-[285px] border-r" : "w-0"
            )}
          >
            {sidebar}
          </aside>
        )}

        <div className="flex min-w-0 flex-1">
          <main
            className={cn(
              "flex min-w-0 flex-col transition-[width] duration-300 [transition-timing-function:cubic-bezier(0.22,1,0.36,1)]",
              split ? "w-[42%]" : "w-full"
            )}
          >
            <header className="flex h-16 shrink-0 items-center gap-1 px-2 sm:px-4">
              {(!isDesktop || !sidebarOpen) && (
                <IconButton label="Buka panel samping" onClick={() => (isDesktop ? toggleSidebar(true) : setDrawerOpen(true))}>
                  <MenuIcon strokeWidth={1.75} />
                </IconButton>
              )}
              <PopMenu
                trigger={
                  <button
                    type="button"
                    aria-label={`Mode AI: ${MODES[chat.mode].label}`}
                    className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full px-3 font-heading text-[15px] font-semibold tracking-[-0.01em] transition-colors hover:bg-[var(--ai-hover)]"
                  >
                    {MODES[chat.mode].label}
                    <ChevronDown className="h-4 w-4 text-[var(--ai-muted)]" strokeWidth={1.75} />
                  </button>
                }
              >
                {(Object.keys(MODES) as AiMode[]).map((m) => (
                  <PopItem key={m} onSelect={() => chat.setMode(m)}>
                    <span className="flex-1">
                      <span className="block font-medium">{MODES[m].label}</span>
                      <span className="block text-[12.5px] text-[var(--ai-muted)]">{MODES[m].hint}</span>
                    </span>
                    {chat.mode === m && <Check strokeWidth={2} className="text-[var(--ai-accent)]" />}
                  </PopItem>
                ))}
              </PopMenu>
              {preset && (
                <span className="flex min-w-0 items-center rounded-full bg-[var(--ai-bubble)] pl-3 text-[13px]">
                  <span className="truncate">{preset.label}</span>
                  <button
                    type="button"
                    aria-label={`Lepas preset ${preset.label}`}
                    onClick={chat.clearPreset}
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
                  >
                    <X className="h-3.5 w-3.5" strokeWidth={2} />
                  </button>
                </span>
              )}
              <div className="ml-auto flex shrink-0 items-center gap-1.5">
                {canvasTarget && (
                  <IconButton
                    label={canvasMessage ? "Tutup Canvas" : "Buka Canvas"}
                    aria-pressed={Boolean(canvasMessage)}
                    onClick={() => setCanvasId(canvasMessage ? null : canvasTarget.id)}
                    className={cn(canvasMessage && "bg-[var(--ai-bubble)] text-[var(--ai-accent)]")}
                  >
                    <PanelRight strokeWidth={1.75} />
                  </IconButton>
                )}
                <UserAvatar name={user.name} avatarColor={user.avatarColor} size="md" />
              </div>
            </header>

            <AiChatCanvas
              user={user}
              conversationId={chat.active?.id ?? null}
              presetId={chat.presetId}
              messages={messages}
              streaming={chat.streaming}
              canvasMessageId={canvasMessage?.id ?? null}
              onStarter={(prompt) => {
                // Starter yang diakhiri baris kosong menunggu teks dari pengguna.
                if (prompt.endsWith("\n")) {
                  setInput(prompt);
                  focusInput();
                } else send(prompt);
              }}
              onEdit={editAndResend}
              onRegenerate={regenerate}
              onContinue={continueAnswer}
              onOpenCanvas={openCanvas}
            />

            <AiPillInput
              value={input}
              onChange={setInput}
              streaming={chat.streaming}
              onSend={send}
              onStop={stop}
              onVoice={() => setVoiceOpen(true)}
              inputRef={inputRef}
            />
          </main>

          {split && (
            <div className="w-[58%] min-w-0 border-l border-[var(--ai-border)] duration-300 animate-in fade-in-0 slide-in-from-right-8">
              {canvas}
            </div>
          )}
        </div>

        <Dialog.Root open={!isDesktop && drawerOpen} onOpenChange={setDrawerOpen}>
          <Dialog.Portal container={container}>
            <Dialog.Overlay className="fixed inset-0 z-[60] bg-black/40 animate-in fade-in-0" />
            <Dialog.Content
              aria-describedby={undefined}
              className="fixed inset-y-0 left-0 z-[61] shadow-2xl duration-300 animate-in slide-in-from-left"
            >
              <Dialog.Title className="sr-only">Panel samping Asisten AI</Dialog.Title>
              {sidebar}
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>

        <Dialog.Root open={!isDesktop && Boolean(canvas)} onOpenChange={(open) => !open && setCanvasId(null)}>
          <Dialog.Portal container={container}>
            <Dialog.Content
              aria-describedby={undefined}
              onOpenAutoFocus={(e) => {
                // Jangan fokuskan kolom judul: di ponsel itu memunculkan keyboard.
                e.preventDefault();
                (e.currentTarget as HTMLElement).focus();
              }}
              className="fixed inset-0 z-[60] outline-none duration-300 animate-in slide-in-from-bottom-10 fade-in-0"
            >
              <Dialog.Title className="sr-only">Canvas dokumen</Dialog.Title>
              {canvas}
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>

        <Dialog.Root open={Boolean(deleting)} onOpenChange={(open) => !open && setDeleting(null)}>
          <Dialog.Portal container={container}>
            <Dialog.Overlay className="fixed inset-0 z-[90] bg-black/40 animate-in fade-in-0" />
            <Dialog.Content className="fixed left-1/2 top-1/2 z-[91] w-[calc(100%-2rem)] max-w-[400px] -translate-x-1/2 -translate-y-1/2 rounded-3xl bg-[var(--ai-pop)] p-6 shadow-2xl">
              <Dialog.Title className="text-[18px] font-bold">Hapus percakapan?</Dialog.Title>
              <Dialog.Description className="mt-2 text-[14px] text-[var(--ai-muted)] [overflow-wrap:anywhere]">
                “{deleting?.title}” akan dihapus dari browser ini dan tidak bisa dikembalikan.
              </Dialog.Description>
              <div className="mt-6 flex justify-end gap-2">
                <Dialog.Close className="min-h-[44px] rounded-full px-5 text-[14px] font-medium hover:bg-[var(--ai-hover)]">Batal</Dialog.Close>
                <button
                  type="button"
                  onClick={() => {
                    if (deleting) {
                      chat.remove(deleting.id);
                      if (deleting.id === chat.active?.id) setCanvasId(null);
                    }
                    setDeleting(null);
                  }}
                  className="min-h-[44px] rounded-full bg-[#BE123C] px-5 text-[14px] font-semibold text-white hover:bg-[#9F1239]"
                >
                  Hapus
                </button>
              </div>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>

        {voiceOpen && (
          <AiVoiceOverlay
            onClose={() => setVoiceOpen(false)}
            onSubmit={(text) => {
              setVoiceOpen(false);
              send(text);
            }}
          />
        )}
      </PortalContext.Provider>
    </div>
  );
}
