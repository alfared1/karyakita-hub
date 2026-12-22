import "server-only";
import { AI_IDLE_MS, AI_TOTAL_BUDGET_MS, getGeminiBaseUrl, type AiModeConfig } from "@/lib/ai/config";
import type { AiErrorCode, AiRequestMessage, AiStreamEvent } from "@/lib/ai/protocol";

type Part = { text: string } | { inlineData: { mimeType: string; data: string } };
interface Content {
  role: "user" | "model";
  parts: Part[];
}

interface GeminiChunk {
  candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] }; finishReason?: string }[];
  promptFeedback?: { blockReason?: string };
  error?: { code?: number; message?: string };
}

/** Ambil giliran terbaru sampai anggaran habis; pesan terakhir selalu ikut. */
export function trimHistory(messages: AiRequestMessage[], budget: number): AiRequestMessage[] {
  const kept: AiRequestMessage[] = [];
  let used = 0;
  for (let i = messages.length - 1; i >= 0; i--) {
    used += messages[i].content.length;
    if (kept.length && used > budget) break;
    kept.unshift(messages[i]);
  }
  while (kept.length > 1 && kept[0].role !== "user") kept.shift();
  return kept;
}

function toContents(messages: AiRequestMessage[]): Content[] {
  const out: Content[] = [];
  for (const m of messages) {
    const role = m.role === "assistant" ? "model" : "user";
    const parts: Part[] = [
      ...(m.files ?? []).map((f) => ({ inlineData: { mimeType: f.mimeType, data: f.data } })),
      { text: m.content },
    ];
    const last = out[out.length - 1];
    if (last?.role === role) last.parts.push(...parts);
    else out.push({ role, parts });
  }
  return out;
}

const ERRORS: Record<"config" | "quota" | "blocked" | "interrupted" | "unavailable" | "too_large", [string, boolean]> = {
  config: ["Kunci API AI ditolak oleh Google. Minta Alfatih memeriksa GEMINI_API_KEY di Vercel.", false],
  quota: ["Kuota layanan AI sedang habis. Tunggu sebentar, lalu coba lagi.", true],
  blocked: ["Permintaan ini tidak bisa dijawab karena kebijakan keamanan model. Coba ubah kalimatnya.", false],
  interrupted: ["Jawaban terputus di tengah jalan. Coba lagi untuk mendapatkan jawaban utuh.", true],
  unavailable: ["Layanan AI sedang sibuk. Coba lagi beberapa saat lagi.", true],
  too_large: ["Isi percakapan atau lampiran terlalu besar untuk model. Kurangi lampiran atau mulai percakapan baru.", false],
};

function errorEvent(code: keyof typeof ERRORS): AiStreamEvent {
  const [message, retryable] = ERRORS[code];
  return { type: "error", code: code as AiErrorCode, message, retryable };
}

function classify(status: number, body: string): keyof typeof ERRORS {
  if (status === 401 || status === 403 || /API_KEY_INVALID|API key not valid/i.test(body)) return "config";
  if (status === 429) return "quota";
  if (status === 413 || /exceeds the maximum number of tokens|payload size/i.test(body)) return "too_large";
  return "unavailable";
}

const BLOCKED = new Set(["SAFETY", "PROHIBITED_CONTENT", "BLOCKLIST", "SPII", "RECITATION"]);

async function* readSse(body: ReadableStream<Uint8Array>): AsyncGenerator<GeminiChunk> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      buffer += decoder.decode(value, { stream: !done });
      const lines = buffer.split(/\r?\n/);
      buffer = done ? "" : lines.pop() ?? "";
      for (const line of lines) {
        if (line.startsWith("data:")) yield JSON.parse(line.slice(5)) as GeminiChunk;
      }
      if (done) return;
    }
  } finally {
    reader.cancel().catch(() => undefined);
  }
}

/**
 * Alirkan jawaban Gemini dengan rantai model cadangan. Pindah model hanya terjadi sebelum
 * teks jawaban tampil; setelah itu kegagalan dilaporkan sebagai jawaban terputus.
 */
export async function* streamGemini(opts: {
  apiKey: string;
  config: AiModeConfig;
  system: string;
  messages: AiRequestMessage[];
  signal: AbortSignal;
}): AsyncGenerator<AiStreamEvent> {
  const { apiKey, config, system, signal } = opts;
  const deadline = Date.now() + AI_TOTAL_BUDGET_MS;
  const payload = JSON.stringify({
    systemInstruction: { parts: [{ text: system }] },
    contents: toContents(opts.messages),
    generationConfig: {
      maxOutputTokens: config.maxOutputTokens,
      thinkingConfig: { thinkingLevel: config.thinkingLevel, includeThoughts: true },
    },
  });

  let lastError: keyof typeof ERRORS = "unavailable";

  for (const model of config.models) {
    const remaining = deadline - Date.now();
    if (signal.aborted || remaining < 3_000) break;

    const attempt = new AbortController();
    const abort = () => attempt.abort();
    signal.addEventListener("abort", abort);
    const total = setTimeout(abort, remaining);
    let idle = setTimeout(abort, Math.min(config.firstChunkMs, remaining));
    let answered = false;
    let thought = false;

    try {
      const res = await fetch(`${getGeminiBaseUrl()}/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: payload,
        signal: attempt.signal,
        cache: "no-store",
      });

      if (!res.ok || !res.body) {
        const detail = await res.text().catch(() => "");
        lastError = classify(res.status, detail);
        console.warn(`[Asisten AI] ${model} HTTP ${res.status}: ${detail.slice(0, 200)}`);
        if (lastError === "config" || lastError === "too_large") break;
        continue;
      }

      let finish: string | undefined;
      for await (const chunk of readSse(res.body)) {
        clearTimeout(idle);
        idle = setTimeout(abort, AI_IDLE_MS);
        if (chunk.error) throw new Error(chunk.error.message ?? "stream error");
        if (chunk.promptFeedback?.blockReason) {
          yield errorEvent("blocked");
          return;
        }
        const candidate = chunk.candidates?.[0];
        for (const part of candidate?.content?.parts ?? []) {
          if (!part.text) continue;
          if (part.thought) {
            thought = true;
            yield { type: "thought", text: part.text };
          } else {
            answered = true;
            yield { type: "delta", text: part.text };
          }
        }
        if (candidate?.finishReason) finish = candidate.finishReason;
      }

      if (finish && BLOCKED.has(finish)) {
        yield errorEvent("blocked");
        return;
      }
      if (answered && finish) {
        yield { type: "done", model, truncated: finish === "MAX_TOKENS" };
        return;
      }
      if (answered) {
        yield errorEvent("interrupted");
        return;
      }
      console.warn(`[Asisten AI] ${model} selesai tanpa jawaban (${finish ?? "tanpa finishReason"})`);
      lastError = "unavailable";
    } catch (err) {
      if (signal.aborted) return;
      console.warn(`[Asisten AI] ${model} gagal: ${err instanceof Error ? err.message : String(err)}`);
      if (answered) {
        yield errorEvent("interrupted");
        return;
      }
      lastError = "unavailable";
    } finally {
      clearTimeout(idle);
      clearTimeout(total);
      signal.removeEventListener("abort", abort);
    }
    if (thought) yield { type: "reset" };
  }

  if (!signal.aborted) yield errorEvent(lastError);
}
