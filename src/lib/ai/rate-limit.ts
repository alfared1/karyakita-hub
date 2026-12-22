import "server-only";
import type { AiMode } from "@/lib/ai/protocol";

const WINDOW_MS = 10 * 60 * 1000;
const MAX: Record<AiMode, number> = { cepat: 40, mendalam: 12 };
const hits = new Map<string, number[]>();

/**
 * Batas per Co-Founder per mode (jendela geser 10 menit). Disimpan di memori instance,
 * jadi sifatnya penahan lonjakan, bukan kuota global yang persis.
 * Mengembalikan 0 bila lolos, atau sisa detik tunggu.
 */
export function takeAiSlot(userId: string, mode: AiMode): number {
  const key = `${userId}:${mode}`;
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= MAX[mode]) {
    hits.set(key, recent);
    return Math.ceil((recent[0] + WINDOW_MS - now) / 1000);
  }
  recent.push(now);
  hits.set(key, recent);
  return 0;
}
