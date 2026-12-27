"use client";

/**
 * Jembatan ke AI Asisten eksisting (FloatingAIAssistant + FloatingAIPanel).
 * Tidak ada mesin AI baru: fungsi di sini hanya membuka panel yang sama dan mengirim prompt
 * lewat event jendela, sehingga bisa dipanggil dari Beranda, Command Bar ⌘K, atau komponen lain.
 */
import { useCallback } from "react";

export const AI_PROMPT_EVENT = "karyakita:ai-prompt";

export interface AIPromptRequest {
  prompt: string;
  source: "dashboard-search" | "command-palette" | "quick-chip";
  currentPath?: string;
}

export function openAIWithPrompt(req: AIPromptRequest) {
  const prompt = req.prompt.trim();
  if (!prompt) return;
  window.dispatchEvent(new CustomEvent<AIPromptRequest>(AI_PROMPT_EVENT, { detail: { ...req, prompt, currentPath: req.currentPath ?? window.location.pathname } }));
}

/** Hook ringan untuk komponen React. */
export function useAIAssistant() {
  const openWithPrompt = useCallback((prompt: string, source: AIPromptRequest["source"] = "dashboard-search") => openAIWithPrompt({ prompt, source }), []);
  return { openWithPrompt };
}

/* ───────────── Toast ringan (dipasang di root layout agar bertahan saat pindah halaman) ───────────── */

export const TOAST_EVENT = "karyakita:toast";

export function showToast(message: string) {
  window.dispatchEvent(new CustomEvent<string>(TOAST_EVENT, { detail: message }));
}
