"use client";

import { useState } from "react";
import { Download, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { AiMarkdown } from "./AiMarkdown";
import { CopyButton, IconButton, PopItem, PopMenu } from "./ui";

/** Markdown → teks polos yang tetap terbaca untuk unduhan .txt. */
function toPlainText(md: string): string {
  return md
    .replace(/^```.*$/gm, "")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1 ($2)")
    .replace(/(\*\*|__)(.+?)\1/g, "$2")
    .replace(/(^|[^\w*])\*(?!\s)([^*\n]+?)\*(?!\w)/g, "$1$2")
    .replace(/`([^`\n]+)`/g, "$1")
    .replace(/^\s*[-*]\s+/gm, "• ")
    .replace(/^\|?[\s:|-]+\|[\s:|-]*$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function download(title: string, body: string, ext: "md" | "txt") {
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "dokumen";
  const url = URL.createObjectURL(
    new Blob([ext === "md" ? body : toPlainText(body)], { type: ext === "md" ? "text/markdown;charset=utf-8" : "text/plain;charset=utf-8" })
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = `${slug}.${ext}`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Aturan merek yang mudah lolos dari model. "Lini masa" bukan pelanggaran. */
function brandWarning(body: string): string | null {
  const found = [
    /\blini\b(?!\s+(masa|waktu))/i.test(body) && "“Lini”",
    /semeja\s+web\s+concept/i.test(body) && "“Semeja Web Concept”",
  ].filter(Boolean);
  return found.length ? `Dokumen memuat ${found.join(" dan ")}. Ganti sebelum dikirim ke pihak luar.` : null;
}

interface AiSplitCanvasProps {
  title: string;
  body: string;
  streaming: boolean;
  onSave: (doc: { title: string; body: string }) => void;
  onClose: () => void;
}

export function AiSplitCanvas({ title, body, streaming, onSave, onClose }: AiSplitCanvasProps) {
  const [view, setView] = useState<"preview" | "edit">("preview");
  const editing = view === "edit" && !streaming;
  const warning = streaming ? null : brandWarning(body);

  return (
    <section aria-label="Canvas dokumen" className="flex h-full min-w-0 flex-col bg-[var(--ai-bg)]">
      <header className="flex h-16 shrink-0 items-center gap-2 border-b border-[var(--ai-border)] pl-5 pr-3">
        <input
          aria-label="Judul dokumen"
          value={title}
          readOnly={streaming}
          onChange={(e) => onSave({ title: e.target.value, body })}
          className="min-w-0 flex-1 truncate rounded-lg bg-transparent py-1 font-heading text-[16px] font-semibold tracking-[-0.02em]"
        />
        <IconButton label="Tutup Canvas" onClick={onClose}>
          <X strokeWidth={1.75} />
        </IconButton>
      </header>

      <div className="flex shrink-0 flex-wrap items-center gap-1 border-b border-[var(--ai-border)] px-4 py-2">
        <div role="group" aria-label="Tampilan dokumen" className="mr-auto flex rounded-full bg-[var(--ai-input)] p-1">
          {(["preview", "edit"] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              disabled={streaming}
              onClick={() => setView(v)}
              className={cn(
                "min-h-[32px] rounded-full px-3.5 text-[13px] font-medium text-[var(--ai-muted)] disabled:opacity-60",
                view === v && "bg-[var(--ai-bg)] text-[var(--ai-text)] shadow-sm"
              )}
            >
              {v === "preview" ? "Pratinjau" : "Sunting"}
            </button>
          ))}
        </div>
        <CopyButton label="Salin" getText={() => body} className="text-[var(--ai-muted)] hover:bg-[var(--ai-hover)] hover:text-[var(--ai-text)]" />
        <PopMenu
          align="end"
          trigger={
            <button
              type="button"
              disabled={streaming}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3 text-[13px] text-[var(--ai-muted)] hover:bg-[var(--ai-hover)] hover:text-[var(--ai-text)] disabled:opacity-45"
            >
              <Download className="h-4 w-4" strokeWidth={1.75} />
              Unduh
            </button>
          }
        >
          <PopItem onSelect={() => download(title, body, "md")}>Markdown (.md)</PopItem>
          <PopItem onSelect={() => download(title, body, "txt")}>Teks polos (.txt)</PopItem>
        </PopMenu>
      </div>

      {warning && (
        <p role="status" className="shrink-0 border-b border-[var(--ai-border)] px-5 py-2.5 text-[13px] text-[var(--ai-amber)]">
          {warning}
        </p>
      )}

      {editing ? (
        <textarea
          aria-label="Isi dokumen"
          value={body}
          onChange={(e) => onSave({ title, body: e.target.value })}
          className="ai-bare ai-scroll min-h-0 flex-1 resize-none bg-transparent px-5 py-6 text-[16px] leading-relaxed [font-family:var(--ai-mono)] sm:px-8 sm:text-[14px]"
        />
      ) : (
        <div className="ai-scroll min-h-0 flex-1 overflow-y-auto px-5 py-6 sm:px-8">
          <div className="mx-auto max-w-[720px]">
            <AiMarkdown text={body} />
            {streaming && <p className="mt-4 text-[13px] text-[var(--ai-muted)]">Sedang ditulis…</p>}
          </div>
        </div>
      )}
    </section>
  );
}
