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

const ERRORS: Record<"config" | "billing" | "quota" | "blocked" | "interrupted" | "unavailable" | "too_large", [string, boolean]> = {
  config: ["Layanan AI belum aktif untuk kunci API saat ini. Hubungi admin Hub agar memeriksa konfigurasi AI di server.", false],
  billing: ["Layanan AI sedang belum bisa dipakai karena penagihan akun penyedia belum aktif. Hubungi admin Hub untuk mengaktifkan paket berbayar.", false],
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
  if (status === 401 || /API_KEY_INVALID|API key not valid/i.test(body)) return "config";
  if (status === 403 || /billing|PERMISSION_DENIED|paid tier/i.test(body)) return "billing";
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

type ErrorKey = keyof typeof ERRORS;

interface Attempt {
  model: string;
  /** Selesai saat potongan berguna pertama tiba, atau saat percobaan gagal. Tidak pernah reject. */
  opened: Promise<Opened>;
  close: () => void;
}

const partsOf = (chunk: GeminiChunk) => (chunk.candidates?.[0]?.content?.parts ?? []).filter((p) => p.text);

/**
 * Payload per model: gemini-4-neon memakai thinkingConfig.thinkingLevel (tanpa MINIMAL),
 * sedangkan gemini-2.5-* memakai thinkingBudget. Explicit caching tidak dipakai (tidak didukung
 * gemini-4-neon). temperature/topP/topK sengaja tidak dikirim.
 */
function buildPayload(model: string, config: AiModeConfig, system: string, messages: AiRequestMessage[]): string {
  const thinking = /gemini-2\.5/i.test(model)
    ? { thinkingBudget: config.thinkingLevel === "HIGH" || config.thinkingLevel === "XHIGH" ? 24_576 : 0 }
    : { thinkingLevel: config.thinkingLevel, includeThoughts: true };
  return JSON.stringify({
    systemInstruction: { parts: [{ text: system }] },
    contents: toContents(messages),
    generationConfig: {
      maxOutputTokens: config.maxOutputTokens,
      thinkingConfig: thinking,
    },
  });
}

const RETRY_STATUSES = new Set([429, 503]);
const RETRY_DELAY_MS = 700;

type OpenedErr = { error: ErrorKey; skipModel: boolean; retryable: boolean };
type Opened = { chunk: GeminiChunk; rest: AsyncGenerator<GeminiChunk> } | OpenedErr;

interface Attempt {
  model: string;
  /** Selesai saat potongan berguna pertama tiba, atau saat percobaan gagal. Tidak pernah reject. */
  opened: Promise<Opened>;
  close: () => void;
}

function openAttempt(model: string, payload: string, apiKey: string, config: AiModeConfig, signal: AbortSignal, remaining: number): Attempt {
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal.addEventListener("abort", abort);
  const total = setTimeout(abort, remaining);
  let idle = setTimeout(abort, Math.min(config.firstChunkMs, remaining));
  const close = () => {
    clearTimeout(idle);
    clearTimeout(total);
    signal.removeEventListener("abort", abort);
    controller.abort();
  };

  async function* chunks(body: ReadableStream<Uint8Array>) {
    for await (const chunk of readSse(body)) {
      clearTimeout(idle);
      idle = setTimeout(abort, AI_IDLE_MS);
      if (chunk.error) throw new Error(chunk.error.message ?? "stream error");
      yield chunk;
    }
  }

  const opened = (async (): Promise<Opened> => {
    try {
      const res = await fetch(`${getGeminiBaseUrl()}/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: payload,
        signal: controller.signal,
        cache: "no-store",
      });
      if (!res.ok || !res.body) {
        const detail = await res.text().catch(() => "");
        console.warn(`[Asisten AI] ${model} HTTP ${res.status}: ${detail.replace(/\s+/g, " ").slice(0, 200)}`);
        const error = classify(res.status, detail);
        return { error, skipModel: res.status < 500, retryable: RETRY_STATUSES.has(res.status) };
      }
      const rest = chunks(res.body);
      for (;;) {
        const next = await rest.next();
        if (next.done) throw new Error("stream selesai tanpa isi");
        if (partsOf(next.value).length || next.value.promptFeedback?.blockReason || next.value.candidates?.[0]?.finishReason) {
          return { chunk: next.value, rest };
        }
      }
    } catch (err) {
      if (!signal.aborted) console.warn(`[Asisten AI] ${model} gagal: ${err instanceof Error ? err.message : String(err)}`);
      return { error: "unavailable", skipModel: false, retryable: false };
    }
  })();

  return { model, opened, close };
}

const RETRY_PAUSE_MS = 1_500;
const sleep = (ms: number) => new Promise<null>((resolve) => setTimeout(() => resolve(null), ms));

/**
 * Alirkan jawaban Gemini dengan rantai model cadangan (dua putaran). Bila satu model diam lebih
 * lama dari `hedgeMs`, model berikutnya dijalankan paralel dan yang lebih dulu menjawab dipakai.
 * Pindah model hanya terjadi sebelum teks jawaban tampil; setelah itu kegagalan dilaporkan
 * sebagai jawaban terputus.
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
  // Rantai model: model utama (env / GEMINI_MODEL), lalu GEMINI_FALLBACK_MODEL.
  const models = [...new Set([config.envModel, config.primaryModel, config.fallbackModel].map((m) => m?.trim()).filter((m): m is string => Boolean(m)))];
  const payloads = new Map(models.map((m) => [m, buildPayload(m, config, system, opts.messages)]));

  let queue = [...models];
  let secondRound = false;
  const skipped = new Set<string>();
  const retried = new Set<string>();
  let lastError: ErrorKey = "unavailable";
  let pending: Attempt[] = [];

  const hasTime = () => !signal.aborted && deadline - Date.now() > 3_000;
  const launch = () => {
    const model = queue.shift()!;
    pending.push(openAttempt(model, payloads.get(model)!, apiKey, config, signal, deadline - Date.now()));
  };

  try {
    while (hasTime()) {
      if (!pending.length) {
        if (!queue.length) {
          if (secondRound) break;
          secondRound = true;
          queue = models.filter((m) => !skipped.has(m));
          if (!queue.length) break;
          await sleep(RETRY_PAUSE_MS);
          if (!hasTime()) break;
        }
        launch();
      }

      const canHedge = queue.length > 0 && pending.length < 2;
      const settled = await Promise.race([
        ...pending.map((attempt) => attempt.opened.then((result) => ({ attempt, result }))),
        ...(canHedge ? [sleep(config.hedgeMs)] : []),
      ]);
      if (!settled) {
        if (hasTime()) launch();
        continue;
      }

      const { attempt, result } = settled;
      pending = pending.filter((a) => a !== attempt);
      if ("error" in result) {
        attempt.close();
        lastError = result.error;
        if (result.error === "billing" || result.error === "config" || result.error === "too_large") break;
        // 503/429: retry singkat 1x untuk model yang sama, lalu pindah ke cadangan.
        if (result.retryable && !retried.has(attempt.model) && hasTime()) {
          retried.add(attempt.model);
          await sleep(RETRY_DELAY_MS);
          if (hasTime()) queue.unshift(attempt.model);
          continue;
        }
        if (result.skipModel || retried.has(attempt.model)) skipped.add(attempt.model);
        continue;
      }

      // Ada pemenang: batalkan percobaan lain, lalu alirkan jawabannya.
      pending.forEach((a) => a.close());
      pending = [];
      let answered = false;
      let thought = false;
      let finish: string | undefined;
      try {
        let chunk: GeminiChunk | undefined = result.chunk;
        while (chunk) {
          if (chunk.promptFeedback?.blockReason) {
            yield errorEvent("blocked");
            return;
          }
          for (const part of partsOf(chunk)) {
            if (part.thought) thought = true;
            else answered = true;
            yield { type: part.thought ? "thought" : "delta", text: part.text! };
          }
          finish = chunk.candidates?.[0]?.finishReason ?? finish;
          const next: IteratorResult<GeminiChunk> = await result.rest.next();
          chunk = next.done ? undefined : next.value;
        }
      } catch (err) {
        if (signal.aborted) return;
        finish = undefined;
        console.warn(`[Asisten AI] ${attempt.model} terputus: ${err instanceof Error ? err.message : String(err)}`);
      } finally {
        attempt.close();
      }

      if (finish && BLOCKED.has(finish)) {
        yield errorEvent("blocked");
        return;
      }
      if (answered) {
        yield finish
          ? { type: "done", model: attempt.model, truncated: finish === "MAX_TOKENS", fallback: attempt.model !== models[0] }
          : errorEvent("interrupted");
        return;
      }
      lastError = "unavailable";
      if (thought) yield { type: "reset" };
    }
    if (!signal.aborted) yield errorEvent(lastError);
  } finally {
    pending.forEach((a) => a.close());
  }
}
