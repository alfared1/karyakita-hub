"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowUp, AudioLines, FileText, Mic, Paperclip, Plus, Square, X } from "lucide-react";
import { AI_INLINE_MIME, AI_LIMITS, AI_SCOPE_LABEL, type AiInlineMime, type AiScope } from "@/lib/ai/protocol";
import { cn } from "@/lib/utils";
import type { AiAttachment } from "./types";
import { IconButton, PopCheck, PopItem, PopLabel, PopMenu } from "./ui";
import { useSpeech } from "./use-speech";

const TEXT_EXT = /\.(txt|md|markdown|csv|json|html?|css|jsx?|tsx?|py|sql|ya?ml|xml|prisma)$/i;
const ACCEPT = [...AI_INLINE_MIME, "text/*", ".md,.csv,.json,.ts,.tsx,.js,.jsx,.py,.sql,.yml,.yaml,.prisma"].join(",");

const toBase64 = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

/** Foto ponsel sering > 4 MB; kecilkan sisi terpanjang ke 1600 px sebelum dikirim. */
async function shrinkImage(file: File): Promise<Blob> {
  if (file.size < 400_000) return file;
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob"))), "image/jpeg", 0.85)
  );
}

async function readFile(file: File): Promise<AiAttachment | string> {
  const base = { id: crypto.randomUUID(), name: file.name };
  try {
    if ((AI_INLINE_MIME as readonly string[]).includes(file.type)) {
      const blob = file.type.startsWith("image/") ? await shrinkImage(file) : file;
      const data = await toBase64(blob);
      if (data.length > AI_LIMITS.inlineBase64Chars) return `${file.name} terlalu besar. Maksimal sekitar 2,5 MB.`;
      return { ...base, kind: "inline", mimeType: blob.type as AiInlineMime, data };
    }
    if (file.type.startsWith("text/") || TEXT_EXT.test(file.name)) {
      if (file.size > 2_000_000) return `${file.name} terlalu besar untuk berkas teks.`;
      const text = await file.text();
      if (text.length > AI_LIMITS.textAttachmentChars) {
        return `${file.name} terlalu panjang. Maksimal ${AI_LIMITS.textAttachmentChars.toLocaleString("id-ID")} karakter.`;
      }
      return text.trim() ? { ...base, kind: "text", text } : `${file.name} kosong.`;
    }
    return `${file.name} tidak didukung. Pakai PDF, gambar (PNG, JPG, WebP), atau berkas teks.`;
  } catch {
    return `${file.name} tidak bisa dibaca.`;
  }
}

interface AiPillInputProps {
  value: string;
  onChange: (value: string) => void;
  streaming: boolean;
  onSend: (text: string, attachments: AiAttachment[], scopes: AiScope[]) => void;
  onStop: () => void;
  onVoice: () => void;
  inputRef: React.RefObject<HTMLTextAreaElement | null>;
}

export function AiPillInput({ value, onChange, streaming, onSend, onStop, onVoice, inputRef }: AiPillInputProps) {
  const [attachments, setAttachments] = useState<AiAttachment[]>([]);
  const [scopes, setScopes] = useState<AiScope[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const beforeDictation = useRef("");

  const speech = useSpeech({
    continuous: true,
    onText: (text) => onChange([beforeDictation.current, text].filter(Boolean).join(" ")),
  });

  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [value, inputRef]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 6000);
    return () => clearTimeout(t);
  }, [notice]);

  async function addFiles(files: File[]) {
    const room = AI_LIMITS.attachmentsPerMessage - attachments.length;
    const problems: string[] = [];
    if (files.length > room) problems.push(`Maksimal ${AI_LIMITS.attachmentsPerMessage} lampiran per pesan.`);
    const added: AiAttachment[] = [];
    let used = attachments.reduce((n, a) => n + (a.data?.length ?? 0), 0);
    for (const file of files.slice(0, Math.max(0, room))) {
      const result = await readFile(file);
      if (typeof result === "string") problems.push(result);
      else if (used + (result.data?.length ?? 0) > AI_LIMITS.inlineBase64Chars) problems.push("Total lampiran melebihi sekitar 2,5 MB.");
      else {
        used += result.data?.length ?? 0;
        added.push(result);
      }
    }
    setAttachments((list) => [...list, ...added].slice(0, AI_LIMITS.attachmentsPerMessage));
    setNotice(problems.join(" ") || null);
  }

  const tooLong = value.length > AI_LIMITS.userInputChars;
  const canSend = !streaming && !tooLong && (value.trim().length > 0 || attachments.length > 0);

  function submit() {
    if (!canSend) return;
    speech.cancel();
    onSend(value, attachments, scopes);
    onChange("");
    setAttachments([]);
    setScopes([]);
    setNotice(null);
  }

  const message = tooLong
    ? `Pesan terlalu panjang (${value.length.toLocaleString("id-ID")} dari ${AI_LIMITS.userInputChars.toLocaleString("id-ID")} karakter). Lampirkan sebagai berkas teks.`
    : speech.error ?? notice;

  return (
    <div className="mx-auto w-full max-w-[820px] px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5">
      {message && (
        <p role="alert" className="mb-2 px-4 text-[13px] text-[var(--ai-amber)]">
          {message}
        </p>
      )}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          void addFiles([...e.dataTransfer.files]);
        }}
        className={cn(
          "rounded-[28px] border border-[var(--ai-border)] bg-[var(--ai-input)] p-1.5 shadow-[var(--ai-shadow)] transition-colors focus-within:border-[var(--ai-accent)]",
          dragging && "border-[var(--ai-accent)]"
        )}
      >
        {(attachments.length > 0 || scopes.length > 0) && (
          <ul className="flex flex-wrap gap-1.5 px-2 pb-1 pt-1.5">
            {attachments.map((a) => (
              <Chip key={a.id} label={a.name} onRemove={() => setAttachments((l) => l.filter((x) => x.id !== a.id))} file />
            ))}
            {scopes.map((s) => (
              <Chip key={s} label={AI_SCOPE_LABEL[s]} onRemove={() => setScopes((l) => l.filter((x) => x !== s))} />
            ))}
          </ul>
        )}
        <div className="flex items-end gap-0.5">
          <input
            ref={fileRef}
            type="file"
            multiple
            hidden
            accept={ACCEPT}
            onChange={(e) => {
              void addFiles([...(e.target.files ?? [])]);
              e.target.value = "";
            }}
          />
          <PopMenu
            side="top"
            trigger={
              <IconButton label="Tambah lampiran atau data Hub">
                <Plus strokeWidth={1.75} />
              </IconButton>
            }
          >
            <PopItem onSelect={() => fileRef.current?.click()}>
              <Paperclip strokeWidth={1.75} />
              Unggah berkas atau gambar
            </PopItem>
            <PopLabel>Sertakan data Hub</PopLabel>
            {(Object.keys(AI_SCOPE_LABEL) as AiScope[]).map((s) => (
              <PopCheck
                key={s}
                checked={scopes.includes(s)}
                onSelect={(e) => e.preventDefault()}
                onCheckedChange={(on) => setScopes((l) => (on ? [...l, s] : l.filter((x) => x !== s)))}
              >
                {AI_SCOPE_LABEL[s]}
              </PopCheck>
            ))}
          </PopMenu>

          <textarea
            ref={inputRef}
            rows={1}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onPaste={(e) => {
              const files = [...e.clipboardData.files];
              if (files.length) {
                e.preventDefault();
                void addFiles(files);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                submit();
              }
            }}
            aria-label="Tulis pesan untuk Asisten AI"
            placeholder={speech.listening ? "Mendengarkan…" : "Tanya Asisten AI"}
            className="ai-bare ai-scroll min-h-[40px] min-w-0 flex-1 resize-none bg-transparent px-1.5 py-2 text-[16px] leading-6 placeholder:text-[var(--ai-muted)] sm:text-[15px]"
          />

          <IconButton
            label={speech.listening ? "Hentikan dikte" : "Dikte suara"}
            aria-pressed={speech.listening}
            onClick={() => {
              if (speech.listening) return speech.stop();
              beforeDictation.current = value.trim();
              speech.start();
            }}
            className={cn(speech.listening && "bg-[#B45309] text-white hover:bg-[#B45309] hover:text-white")}
          >
            <Mic strokeWidth={1.75} />
          </IconButton>
          <IconButton
            label="Mode suara"
            disabled={streaming}
            onClick={() => {
              speech.cancel();
              onVoice();
            }}
          >
            <AudioLines strokeWidth={1.75} />
          </IconButton>
          {streaming ? (
            <IconButton label="Hentikan jawaban" onClick={onStop} className="bg-[#0F4C3A] text-white hover:bg-[#0B3B2D] hover:text-white">
              <Square strokeWidth={0} fill="currentColor" className="!h-3.5 !w-3.5" />
            </IconButton>
          ) : (
            <IconButton
              label="Kirim pesan"
              disabled={!canSend}
              onClick={submit}
              className="bg-[#0F4C3A] text-white hover:bg-[#0B3B2D] hover:text-white"
            >
              <ArrowUp strokeWidth={2} />
            </IconButton>
          )}
        </div>
      </div>
      <p className="mt-2 px-2 text-center text-[12px] text-[var(--ai-muted)]">
        Asisten AI bisa keliru. Periksa angka dan klausul sebelum dikirim ke klien.
      </p>
    </div>
  );
}

function Chip({ label, onRemove, file }: { label: string; onRemove: () => void; file?: boolean }) {
  return (
    <li className="flex max-w-[240px] items-center gap-1.5 rounded-full bg-[var(--ai-bubble)] py-0.5 pl-3 pr-0.5 text-[13px]">
      {file && <FileText className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />}
      <span className="truncate">{label}</span>
      <button type="button" aria-label={`Hapus ${label}`} onClick={onRemove} className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full hover:bg-[var(--ai-hover)]">
        <X className="h-3.5 w-3.5" strokeWidth={2} />
      </button>
    </li>
  );
}
