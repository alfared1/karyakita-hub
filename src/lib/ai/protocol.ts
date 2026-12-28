/** Kontrak bersama klien ↔ server Asisten AI. Aman diimpor dari kedua sisi (tanpa rahasia). */

export type AiMode = "cepat" | "mendalam";
export type AiPresetId = "proposal" | "kontrak" | "copywriting" | "syura";
export type AiScope = "tugas" | "klien" | "keuangan" | "monev" | "academy";

export const AI_SCOPE_LABEL: Record<AiScope, string> = {
  tugas: "Papan Tugas",
  klien: "Prospek Klien",
  keuangan: "Keuangan & Kas",
  monev: "Media & Monev",
  academy: "AI Academy",
};

export type AiErrorCode =
  | "auth"
  | "config"
  | "billing"
  | "quota"
  | "rate_limit"
  | "too_large"
  | "invalid"
  | "blocked"
  | "interrupted"
  | "unavailable"
  | "network";

export type AiStreamEvent =
  | { type: "meta"; sources: AiScope[] }
  | { type: "thought"; text: string }
  | { type: "delta"; text: string }
  /** Model pertama gagal sebelum menjawab; buang penalaran yang sudah tampil. */
  | { type: "reset" }
  | { type: "done"; model: string; truncated: boolean; /** Dijawab model cadangan. */ fallback: boolean }
  | { type: "error"; code: AiErrorCode; message: string; retryable: boolean };

/**
 * Batas ukuran. Vercel Functions menolak body > 4,5 MB, jadi total base64 dijaga di bawahnya.
 */
export const AI_LIMITS = {
  userInputChars: 20_000,
  messageChars: 80_000,
  textAttachmentChars: 30_000,
  messagesPerRequest: 40,
  attachmentsPerMessage: 4,
  inlineBase64Chars: 3_600_000,
  bodyBytes: 4_300_000,
} as const;

export const AI_INLINE_MIME = ["image/png", "image/jpeg", "image/webp", "application/pdf"] as const;
export type AiInlineMime = (typeof AI_INLINE_MIME)[number];

export interface AiRequestMessage {
  role: "user" | "assistant";
  content: string;
  files?: { name: string; mimeType: AiInlineMime; data: string }[];
}

export interface AiChatRequest {
  mode: AiMode;
  presetId: AiPresetId | null;
  scopes: AiScope[];
  messages: AiRequestMessage[];
}

// ── Dokumen Canvas ──────────────────────────────────────────────────────────
// Model membungkus dokumen panjang dengan <dokumen judul="…">…</dokumen>.

export interface ParsedAnswer {
  before: string;
  doc: { title: string; body: string; closed: boolean } | null;
  after: string;
}

const OPEN_TAG = /<dokumen(?:\s+judul\s*=\s*"([^"]*)")?\s*>/i;
const CLOSE_TAG = "</dokumen>";

/** Sembunyikan tag yang baru tiba sebagian saat streaming, mis. "<dokum" atau "</dok". */
function dropPartialTag(text: string): string {
  const at = text.lastIndexOf("<");
  if (at === -1) return text;
  const tail = text.slice(at).toLowerCase();
  const isPartial =
    "<dokumen".startsWith(tail) ||
    CLOSE_TAG.startsWith(tail) ||
    (tail.startsWith("<dokumen") && !tail.includes(">"));
  return isPartial ? text.slice(0, at) : text;
}

export function parseAnswer(raw: string, streaming = false): ParsedAnswer {
  const open = OPEN_TAG.exec(raw);
  if (!open) return { before: streaming ? dropPartialTag(raw) : raw, doc: null, after: "" };

  const before = raw.slice(0, open.index).trimEnd();
  const rest = raw.slice(open.index + open[0].length);
  const closeAt = rest.toLowerCase().indexOf(CLOSE_TAG);
  const closed = closeAt !== -1;
  const body = closed ? rest.slice(0, closeAt) : streaming ? dropPartialTag(rest) : rest;
  return {
    before,
    doc: { title: open[1]?.trim() || "Dokumen", body: body.trim(), closed },
    after: closed ? rest.slice(closeAt + CLOSE_TAG.length).trim() : "",
  };
}

export function composeAnswer(parsed: ParsedAnswer, doc: { title: string; body: string }): string {
  const title = doc.title.replace(/"/g, "'");
  return [parsed.before, `<dokumen judul="${title}">\n${doc.body}\n</dokumen>`, parsed.after]
    .filter(Boolean)
    .join("\n\n");
}
