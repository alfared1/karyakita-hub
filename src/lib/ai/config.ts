import "server-only";
import type { AiMode } from "@/lib/ai/protocol";

export type ThinkingLevel = "LOW" | "MEDIUM" | "HIGH" | "XHIGH";

/**
 * Sentralisasi model Gemini (bukan hardcode di banyak file).
 * GEMINI_MODEL = model utama; GEMINI_FALLBACK_MODEL = cadangan saat 503/429.
 * AI_MODEL_FAST / AI_MODEL_DEEP (opsional) menimpa per mode.
 * Catatan: gemini-4-neon hanya Paid tier; fallback dipakai bila key belum berbayar.
 */
export const GEMINI_MODEL = process.env.GEMINI_MODEL?.trim() || "gemini-4-neon";
/**
 * Cadangan saat model utama 503/429. Default gemini-3.5-flash-lite karena gemini-2.5-flash
 * sudah 404 ("no longer available to new users") untuk key baru. Bisa diubah via env.
 */
export const GEMINI_FALLBACK_MODEL = process.env.GEMINI_FALLBACK_MODEL?.trim() || "gemini-3.5-flash-lite";

export interface AiModeConfig {
  /** Model utama untuk mode ini (dipakai jika GEMINI_MODEL kosong). */
  primaryModel: string;
  /** Override opsional per mode (AI_MODEL_FAST / AI_MODEL_DEEP). */
  envModel?: string;
  /** Cadangan saat model utama error 503/429 (diambil dari GEMINI_FALLBACK_MODEL). */
  fallbackModel: string;
  thinkingLevel: ThinkingLevel;
  /** Termasuk token penalaran, jadi mode mendalam butuh ruang lebih besar. */
  maxOutputTokens: number;
  /** Anggaran riwayat percakapan (karakter; ±4 karakter per token). */
  historyChars: number;
  /** Batas tunggu data pertama dari satu model sebelum pindah ke cadangan. */
  firstChunkMs: number;
  /** Lama diam sebelum model cadangan dijalankan paralel. */
  hedgeMs: number;
}

/**
 * Tidak mengirim temperature/topP/topK: dokumentasi Google menandainya deprecated untuk
 * Gemini 3.5 ke atas. Akurasi dijaga lewat system prompt dan thinkingLevel.
 * gemini-4-neon default thinking = HIGH; mode cepat memakai LOW agar AI Assistant tetap
 * cepat & hemat, mode mendalam memakai HIGH untuk analisis kompleks.
 */
export function getModeConfig(mode: AiMode): AiModeConfig {
  if (mode === "mendalam") {
    return {
      primaryModel: GEMINI_MODEL,
      envModel: process.env.AI_MODEL_DEEP,
      fallbackModel: GEMINI_FALLBACK_MODEL,
      thinkingLevel: "HIGH",
      maxOutputTokens: 32_768,
      historyChars: 160_000,
      // Saat Google padat, model flash bisa diam 20 detik lebih sebelum data pertama.
      firstChunkMs: 45_000,
      hedgeMs: 12_000,
    };
  }
  return {
    primaryModel: GEMINI_MODEL,
    envModel: process.env.AI_MODEL_FAST,
    fallbackModel: GEMINI_FALLBACK_MODEL,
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
