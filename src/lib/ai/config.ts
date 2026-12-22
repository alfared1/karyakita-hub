import "server-only";
import type { AiMode } from "@/lib/ai/protocol";

export interface AiModeConfig {
  models: string[];
  thinkingLevel: "MINIMAL" | "LOW" | "MEDIUM" | "HIGH";
  /** Termasuk token penalaran, jadi mode mendalam butuh ruang lebih besar. */
  maxOutputTokens: number;
  /** Anggaran riwayat percakapan (karakter; ±4 karakter per token). */
  historyChars: number;
  /** Batas tunggu data pertama dari satu model sebelum pindah ke cadangan. */
  firstChunkMs: number;
  /** Lama diam sebelum model cadangan dijalankan paralel. */
  hedgeMs: number;
}

const uniq = (list: (string | undefined)[]) =>
  [...new Set(list.map((m) => m?.trim()).filter((m): m is string => Boolean(m)))];

/**
 * Tidak mengirim temperature/topP/topK: dokumentasi Google menandainya deprecated untuk
 * Gemini 3.5 ke atas. Akurasi dijaga lewat system prompt dan thinkingLevel.
 */
export function getModeConfig(mode: AiMode): AiModeConfig {
  if (mode === "mendalam") {
    return {
      models: uniq([process.env.AI_MODEL_DEEP, "gemini-3.8-flash", "gemini-3-flash-preview", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite"]),
      thinkingLevel: "HIGH",
      maxOutputTokens: 32_768,
      historyChars: 160_000,
      // Saat Google padat, model flash bisa diam 20 detik lebih sebelum data pertama.
      firstChunkMs: 45_000,
      hedgeMs: 12_000,
    };
  }
  return {
    models: uniq([process.env.AI_MODEL_FAST, "gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-3-flash-preview"]),
    thinkingLevel: "LOW",
    maxOutputTokens: 12_288,
    historyChars: 60_000,
    firstChunkMs: 15_000,
    hedgeMs: 5_000,
  };
}

export function getGeminiKey(): string | null {
  return process.env.GEMINI_API_KEY?.trim() || null;
}

/** Bisa dialihkan ke server tiruan saat pengujian lokal. */
export function getGeminiBaseUrl(): string {
  return process.env.GEMINI_BASE_URL?.trim() || "https://generativelanguage.googleapis.com/v1beta";
}

/** Anggaran total satu permintaan; harus di bawah maxDuration route. */
export const AI_TOTAL_BUDGET_MS = 110_000;
export const AI_IDLE_MS = 30_000;
