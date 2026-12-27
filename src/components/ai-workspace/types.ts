import type { AiErrorCode, AiInlineMime, AiMode, AiPresetId, AiScope } from "@/lib/ai/protocol";
import type { Role } from "@prisma/client";

export interface AiUser {
  id: string;
  name: string;
  role: Role;
  division: string;
  avatarColor: string;
  isCoFounder?: boolean;
}

/** `text` disimpan bersama riwayat; `data` (gambar/PDF) hanya hidup di memori tab ini. */
export interface AiAttachment {
  id: string;
  name: string;
  kind: "text" | "inline";
  text?: string;
  mimeType?: AiInlineMime;
  data?: string;
}

export interface AiMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  status: "streaming" | "done" | "stopped" | "error";
  thoughts?: string;
  attachments?: AiAttachment[];
  scopes?: AiScope[];
  sources?: AiScope[];
  truncated?: boolean;
  fallback?: boolean;
  error?: { code: AiErrorCode; message: string; retryable: boolean };
  /** Versi dokumen yang sudah disunting pengguna di Canvas. */
  draft?: { title: string; body: string };
}

export interface AiConversation {
  id: string;
  title: string;
  pinned: boolean;
  presetId: AiPresetId | null;
  mode: AiMode;
  updatedAt: number;
  messages: AiMessage[];
}
