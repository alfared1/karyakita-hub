"use client";

import React, { useRef, useState } from "react";
import { Camera, ExternalLink, FileText, ImagePlus, Link2, Loader2, MessageSquareText, Paperclip, Plus, Trash2, Upload, X, CheckCircle2, AlertTriangle, RotateCcw } from "lucide-react";
import { BLOCKED_BADGE } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { shrinkImage } from "@/lib/client-image";
import {
  TASK_ATTACH_MAX,
  TASK_ATTACH_MAX_ORIGINAL,
  TASK_ATTACH_MAX_UPLOAD,
  TASK_LINK_MAX,
  commitLinkDraft,
  formatBytes,
  wibDateTime,
  type TaskAttachmentItem,
  type TaskLinkItem,
} from "@/lib/task-submission-shared";

/* ───────────── Lampiran ───────────── */

/** Satu slot lampiran di form: sedang diunggah, gagal, atau selesai (item). */
export type AttachSlot = { key: string; item: TaskAttachmentItem | null; preview: string | null; isPdf: boolean; name: string; progress: number; error?: string };

let seq = 0;
export const attachSlotsFrom = (items: TaskAttachmentItem[]): AttachSlot[] =>
  items.map((item) => ({ key: `a${++seq}`, item, preview: null, isPdf: item.mimeType === "application/pdf", name: item.name, progress: 100 }));

type UploadResult = { ok: true; item: TaskAttachmentItem } | { ok: false; error: string };

/** Gambar dikompresi (WebP, lebar maks. 1600px); PDF dikirim apa adanya. Progres nyata via XHR. */
function uploadTaskAttachment(file: File, onProgress: (pct: number) => void): Promise<UploadResult> {
  return (async () => {
    const pdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
    const image = /^image\/(jpeg|png|webp|heic|heif)$/.test(file.type);
    if (!pdf && !image) return { ok: false as const, error: "Format lampiran harus JPG, PNG, WebP, atau PDF." };
    if (file.size > TASK_ATTACH_MAX_ORIGINAL) return { ok: false as const, error: "Ukuran lampiran maksimal 5 MB." };
    const form = new FormData();
    if (pdf) {
      if (file.size > TASK_ATTACH_MAX_UPLOAD) return { ok: false as const, error: "PDF maksimal 4 MB. Perkecil dulu (mis. ilovepdf / Smallpdf)." };
      form.set("file", file, file.name);
    } else {
      let shrunk: { blob: Blob; width: number; height: number };
      try {
        shrunk = await shrinkImage(file, { maxWidth: 1600, quality: 0.82, skipBelow: 250 * 1024 });
      } catch {
        return { ok: false as const, error: "Gambar tidak bisa dibaca. Coba format JPG atau PNG." };
      }
      if (shrunk.blob.size > TASK_ATTACH_MAX_UPLOAD) return { ok: false as const, error: "Gambar masih terlalu besar setelah dikompresi." };
      form.set("file", shrunk.blob, file.name.replace(/\.(heic|heif)$/i, ".webp"));
      form.set("width", String(shrunk.width));
      form.set("height", String(shrunk.height));
    }
    return new Promise<UploadResult>((resolve) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", "/api/tasks/attachments");
      xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.min(99, Math.round((e.loaded / e.total) * 100)));
      xhr.onload = () => {
        let data: { attachment?: TaskAttachmentItem; error?: string } | null = null;
        try {
          data = JSON.parse(xhr.responseText);
        } catch {}
        if (xhr.status >= 200 && xhr.status < 300 && data?.attachment?.url) resolve({ ok: true, item: data.attachment });
        else resolve({ ok: false, error: data?.error ?? "Lampiran gagal diunggah." });
      };
      xhr.onerror = () => resolve({ ok: false, error: "Koneksi terputus saat mengunggah lampiran." });
      xhr.send(form);
    });
  })();
}

export function TaskAttachmentField({
  slots,
  onChange,
  mobile,
  onOpenImage,
  disabled,
}: {
  slots: AttachSlot[];
  onChange: React.Dispatch<React.SetStateAction<AttachSlot[]>>;
  mobile: boolean;
  onOpenImage: (url: string) => void;
  disabled?: boolean;
}) {
  const [notice, setNotice] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  const pickRef = useRef<HTMLInputElement>(null);
  const camRef = useRef<HTMLInputElement>(null);
  const full = slots.length >= TASK_ATTACH_MAX;

  const add = (list: FileList | File[] | null) => {
    if (!list || disabled) return;
    const files = Array.from(list);
    const room = TASK_ATTACH_MAX - slots.length;
    if (room <= 0) {
      setNotice(`Maksimal ${TASK_ATTACH_MAX} lampiran. Hapus salah satu untuk mengganti.`);
      return;
    }
    setNotice(files.length > room ? `Maksimal ${TASK_ATTACH_MAX} lampiran — ${files.length - room} berkas tidak ditambahkan.` : null);
    for (const file of files.slice(0, room)) {
      const key = `a${++seq}`;
      const pdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
      const preview = !pdf && file.type.startsWith("image/") ? URL.createObjectURL(file) : null;
      onChange((prev) => [...prev, { key, item: null, preview, isPdf: pdf, name: file.name, progress: 0 }]);
      uploadTaskAttachment(file, (pct) => onChange((prev) => prev.map((s) => (s.key === key ? { ...s, progress: pct } : s)))).then((res) =>
        onChange((prev) => prev.map((s) => (s.key === key ? (res.ok ? { ...s, item: res.item, progress: 100 } : { ...s, progress: 0, error: res.error }) : s)))
      );
    }
  };

  const remove = (key: string) => {
    onChange((prev) => prev.filter((s) => s.key !== key));
    setNotice(null);
  };

  const btn = "inline-flex h-11 w-full min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl px-2 text-[13px] font-semibold transition active:scale-[0.98] disabled:opacity-50";

  return (
    <div className="space-y-2.5" data-task-attach-field="">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12.5px] font-semibold text-[#3A3A3C] dark:text-slate-300">Lampiran Bukti (Foto / Screenshot / PDF · Maks. {TASK_ATTACH_MAX})</span>
        <span className="text-[12px] tabular-nums text-[#6E6E73]" data-attach-count="">{slots.length}/{TASK_ATTACH_MAX}</span>
      </div>

      <input ref={camRef} type="file" accept="image/*" capture="environment" className="hidden" data-attach-camera="" onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
      <input ref={pickRef} type="file" accept="image/*,application/pdf" multiple className="hidden" data-attach-pick-input="" onChange={(e) => { add(e.target.files); e.target.value = ""; }} />

      {!disabled &&
        (mobile ? (
          <div className="grid w-full grid-cols-2 gap-2.5" data-attach-mobile-buttons="">
            <button type="button" disabled={full} onClick={() => camRef.current?.click()} className={cn(btn, "bg-[#0F4C3A] text-white hover:bg-[#15634D]")} data-attach-camera-btn="">
              <Camera className="h-4 w-4 shrink-0 max-[399px]:hidden" /> <span className="truncate">Ambil Foto</span>
            </button>
            <button type="button" disabled={full} onClick={() => pickRef.current?.click()} className={cn(btn, "border border-[#0F4C3A]/15 bg-[#F2F7F5] text-[#0F4C3A]")} data-attach-gallery-btn="">
              <ImagePlus className="h-4 w-4 shrink-0 max-[399px]:hidden" /> <span className="truncate">Pilih File / Galeri</span>
            </button>
          </div>
        ) : (
          <div
            onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => { e.preventDefault(); setDrag(false); add(e.dataTransfer.files); }}
            className={cn(
              "flex items-center justify-between gap-3 rounded-2xl border border-dashed px-4 py-3.5 transition",
              drag ? "border-[#0F4C3A]/50 bg-[#EEF5F2]" : "border-[#0F4C3A]/20 bg-[#F8FAF9] dark:border-white/15 dark:bg-white/[0.03]",
              full && "opacity-60"
            )}
            data-attach-dropzone=""
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <Upload className="h-5 w-5 shrink-0 text-[#0F4C3A]" strokeWidth={1.8} />
              <p className="min-w-0 text-[12.5px] leading-snug text-[#475569] dark:text-slate-300">Seret screenshot, foto, atau PDF ke sini — JPG/PNG/WebP/PDF, maks. 5 MB per berkas.</p>
            </div>
            <button type="button" disabled={full} onClick={() => pickRef.current?.click()} className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-[#0F4C3A] px-3.5 text-[13px] font-semibold text-white transition hover:bg-[#15634D] disabled:opacity-50" data-attach-pick="">
              <Paperclip className="h-4 w-4" /> Pilih Lampiran
            </button>
          </div>
        ))}

      {notice && <p className="text-[12px] font-medium text-[#B45309]" role="status" data-attach-notice="">{notice}</p>}

      {slots.length > 0 && (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5" data-attach-grid="">
          {slots.map((s) => {
            const state = s.error ? "error" : s.item ? "done" : "uploading";
            const url = s.item?.url ?? null;
            return (
              <div key={s.key} className="relative min-w-0" data-attach-item={state} data-attach-kind={s.isPdf ? "pdf" : "image"}>
                {s.isPdf ? (
                  <a
                    href={url ?? undefined}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => !url && e.preventDefault()}
                    className="flex aspect-square w-full flex-col items-center justify-center gap-1 rounded-xl border border-[#0F4C3A]/12 bg-[#F2F7F5] px-1.5 text-center dark:border-white/10 dark:bg-white/[0.05]"
                    data-attach-open-pdf=""
                  >
                    <FileText className="h-6 w-6 text-[#B45309]" strokeWidth={1.8} />
                    <span className="line-clamp-2 w-full break-all text-[10.5px] font-medium leading-tight text-[#1D1D1F] dark:text-white">{s.name}</span>
                    {s.item && <span className="text-[10px] text-[#6E6E73]">PDF · {formatBytes(s.item.size)}</span>}
                  </a>
                ) : (
                  <button
                    type="button"
                    disabled={!url}
                    onClick={() => url && onOpenImage(url)}
                    className="block aspect-square w-full overflow-hidden rounded-xl border border-black/[0.06] bg-[#F2F7F5]"
                    data-attach-open-image=""
                    aria-label={`Buka ${s.name}`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {(s.preview || url) && <img src={s.preview ?? url!} alt={s.name} className="h-full w-full object-cover" />}
                  </button>
                )}
                {state === "uploading" && (
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1 rounded-xl bg-white/75 text-[11px] font-semibold text-[#0F4C3A]">
                    <Loader2 className="h-4 w-4 animate-spin" /> {s.progress}%
                  </div>
                )}
                {state === "error" && (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-xl bg-rose-50/90 p-1.5 text-center text-[10.5px] font-medium leading-tight text-rose-700" data-attach-error="">
                    {s.error}
                  </div>
                )}
                {!disabled && (
                  <button
                    type="button"
                    onClick={() => remove(s.key)}
                    aria-label={`Hapus ${s.name}`}
                    className="absolute -right-1.5 -top-1.5 inline-flex h-7 w-7 items-center justify-center rounded-full bg-[#0F172A]/80 text-white shadow transition hover:bg-[#0F172A]"
                    data-attach-remove=""
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ───────────── Multi-link ───────────── */

let linkSeq = 0;
export const newLinkId = () => `l${Date.now().toString(36)}${++linkSeq}`;

export type LinkDraft = { label: string; url: string };
export const EMPTY_LINK_DRAFT: LinkDraft = { label: "", url: "" };

/**
 * Daftar link hasil + kolom tambah. Draf (label & URL yang sedang diketik) bisa dikendalikan induk
 * agar ikut tersimpan saat "Simpan & Kumpulkan Hasil" walau tombol "Tambah Link" belum ditekan.
 * (Sengaja tidak ditambahkan saat kolom ditinggalkan: daftar yang memanjang akan menggeser tombol
 * Simpan tepat ketika diklik sehingga klik meleset.)
 */
export function TaskLinksField({
  links,
  onChange,
  disabled,
  draft: draftProp,
  onDraftChange,
}: {
  links: TaskLinkItem[];
  onChange: (v: TaskLinkItem[]) => void;
  disabled?: boolean;
  draft?: LinkDraft;
  onDraftChange?: (d: LinkDraft) => void;
}) {
  const [innerDraft, setInnerDraft] = useState<LinkDraft>(EMPTY_LINK_DRAFT);
  const draft = draftProp ?? innerDraft;
  const setDraft = onDraftChange ?? setInnerDraft;
  const [error, setError] = useState<string | null>(null);
  const full = links.length >= TASK_LINK_MAX;

  const add = () => {
    if (!draft.url.trim()) {
      setError("Tempel link hasil kerja terlebih dahulu.");
      return;
    }
    const res = commitLinkDraft(links, draft, newLinkId);
    if (res.error) {
      setError(res.error);
      return;
    }
    if (!res.added) {
      setError("Link ini sudah ada di daftar.");
      return;
    }
    onChange(res.links);
    setDraft(EMPTY_LINK_DRAFT);
    setError(null);
  };

  const field =
    "block h-11 w-full min-w-0 rounded-xl border border-transparent bg-[#F5F5F7]/90 px-3.5 text-base text-[#1D1D1F] outline-none transition placeholder:text-slate-400 focus:border-[#0F4C3A]/35 focus:bg-white focus:ring-2 focus:ring-[#0F4C3A]/15 md:h-10 md:text-[14px] dark:bg-white/[0.06] dark:text-white dark:placeholder:text-slate-500";

  return (
    <div className="space-y-2.5" data-task-links-field="">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12.5px] font-semibold text-[#3A3A3C] dark:text-slate-300">Link Hasil Kerja (Canva, Figma, Drive, Sheets, dll.)</span>
        <span className="text-[12px] tabular-nums text-[#6E6E73]" data-link-count="">{links.length}/{TASK_LINK_MAX}</span>
      </div>

      {links.length > 0 && (
        <ul className="space-y-2" data-link-list="">
          {links.map((l) => (
            <li key={l.id} className="flex min-w-0 items-center gap-2 rounded-xl border border-black/[0.06] bg-white px-3 py-2 dark:border-white/10 dark:bg-white/[0.03]" data-link-item={l.id}>
              <Link2 className="h-4 w-4 shrink-0 text-[#0F4C3A]" strokeWidth={1.9} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-semibold text-[#1D1D1F] dark:text-white" data-link-label="">{l.label}</p>
                <p className="truncate text-[11.5px] text-[#6E6E73]">{l.url}</p>
              </div>
              <a href={l.url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg bg-[#F2F7F5] px-2.5 text-[12px] font-semibold text-[#0F4C3A] transition hover:bg-[#E6F0EC]" data-link-open="">
                <ExternalLink className="h-3.5 w-3.5" /> Buka
              </a>
              {!disabled && (
                <button type="button" onClick={() => onChange(links.filter((x) => x.id !== l.id))} className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg px-2 text-[12px] font-semibold text-rose-600 transition hover:bg-rose-50" aria-label={`Hapus link ${l.label}`} data-link-remove="">
                  <Trash2 className="h-3.5 w-3.5" /> Hapus
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {!disabled && !full && (
        <div className="space-y-2 rounded-2xl bg-[#F8FAF9] p-2.5 dark:bg-white/[0.03]">
          <div className="grid grid-cols-1 gap-2 md:grid-cols-[minmax(0,0.8fr)_minmax(0,1.6fr)]">
            <input value={draft.label} onChange={(e) => setDraft({ ...draft, label: e.target.value })} maxLength={60} placeholder="Label (opsional)" className={field} data-link-label-input="" aria-label="Label link" />
            <input
              value={draft.url}
              onChange={(e) => { setDraft({ ...draft, url: e.target.value }); if (error) setError(null); }}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }}
              placeholder="https://www.canva.com/design/..."
              inputMode="url"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              className={field}
              data-link-url-input=""
              aria-label="URL link hasil"
            />
          </div>
          <button type="button" onClick={add} className="inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-[#0F4C3A]/15 bg-white text-[13px] font-semibold text-[#0F4C3A] transition hover:bg-[#F2F7F5] active:scale-[0.99] md:h-9" data-link-add="">
            <Plus className="h-4 w-4" /> Tambah Link
          </button>
          {error ? (
            <p className="text-[12px] font-medium text-rose-600" data-link-error="">{error}</p>
          ) : (
            <p className="text-[11.5px] leading-snug text-[#6E6E73]" data-link-hint="">Link yang sudah ditempel otomatis ikut tersimpan saat Anda menekan Simpan.</p>
          )}
        </div>
      )}
    </div>
  );
}

/** Bukti terkumpul (link + lampiran) dalam bentuk ringkas untuk peninjau. */
export function TaskEvidenceList({
  links,
  attachments,
  onOpenImage,
  compact = false,
}: {
  links: TaskLinkItem[];
  attachments: TaskAttachmentItem[];
  onOpenImage: (urls: string[], index: number) => void;
  compact?: boolean;
}) {
  if (!links.length && !attachments.length) return null;
  const images = attachments.filter((a) => a.mimeType !== "application/pdf").map((a) => a.url);
  const chip =
    "inline-flex min-h-[32px] max-w-full items-center gap-1.5 rounded-full bg-white px-3 py-1 text-[12px] font-semibold ring-1 ring-inset transition hover:bg-[#F2F7F5] dark:bg-white/[0.06]";
  return (
    <div className={cn("flex min-w-0 flex-wrap items-center gap-1.5", !compact && "gap-2")} data-evidence-list="">
      {links.map((l) => (
        <a
          key={l.id}
          href={l.url}
          target="_blank"
          rel="noopener noreferrer nofollow"
          title={l.url}
          className={cn(chip, "text-[#0F4C3A] ring-[#0F4C3A]/15 dark:text-emerald-200")}
          data-evidence-link=""
        >
          <Link2 className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
          <span className="truncate">{l.label}</span>
          <ExternalLink className="h-3 w-3 shrink-0 opacity-70" strokeWidth={2} />
        </a>
      ))}
      {attachments.map((a) =>
        a.mimeType === "application/pdf" ? (
          <a key={a.id} href={a.url} target="_blank" rel="noopener noreferrer" className={cn(chip, "text-[#3A3A3C] ring-black/10 dark:text-slate-200")} data-evidence-pdf="">
            <FileText className="h-3.5 w-3.5 shrink-0 text-[#B45309]" strokeWidth={2} />
            <span className="truncate">{a.name}</span>
          </a>
        ) : (
          <button
            key={a.id}
            type="button"
            onClick={() => onOpenImage(images, Math.max(0, images.indexOf(a.url)))}
            className={cn("overflow-hidden rounded-xl ring-1 ring-black/10", compact ? "h-12 w-12" : "h-14 w-14")}
            aria-label={`Lihat lampiran ${a.name}`}
            data-evidence-image=""
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={a.url} alt="" className="h-full w-full object-cover" />
          </button>
        )
      )}
    </div>
  );
}

/* ───────────── Review & indikator ───────────── */

export function TaskReviewCard({ note, by, at }: { note: string; by: string | null; at: string | null }) {
  return (
    <div className="rounded-2xl border border-[#0F4C3A]/15 bg-[#EEF5F2] p-3.5 dark:border-[#34D399]/20 dark:bg-[#34D399]/[0.07]" data-task-review-card="">
      <p className="flex items-center gap-1.5 text-[12px] font-semibold text-[#0F4C3A] dark:text-[#34D399]" data-task-review-by="">
        <MessageSquareText className="h-4 w-4" strokeWidth={1.9} />
        Catatan Review{by ? ` dari ${by}` : ""}{at ? ` · ${wibDateTime(at)}` : ""}
      </p>
      <p className="mt-1.5 whitespace-pre-line break-words text-[13.5px] leading-relaxed text-[#1D1D1F] dark:text-white" data-task-review-text="">{note}</p>
    </div>
  );
}

export { BLOCKED_BADGE };
/** Penanda "Perlu Revisi" dari pembuat tugas: amber lembut (Terkendala tetap amber pekat). */
export const REVISION_BADGE = "bg-[#B45309]/10 text-[#B45309] ring-1 ring-inset ring-[#B45309]/25";

/** Indikator mikro di kartu: Terkendala · jumlah lampiran · jumlah link · catatan terisi. */
export function TaskCardIndicators({ blocked, revision = false, attachments, links, hasNote, className }: { blocked: boolean; revision?: boolean; attachments: number; links: number; hasNote: boolean; className?: string }) {
  if (!blocked && !revision && !attachments && !links && !hasNote) return null;
  return (
    <span className={cn("inline-flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] text-[#6E6E73]", className)} data-task-indicators="">
      {blocked && (
        <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold", BLOCKED_BADGE)} data-task-blocked-badge="">
          <AlertTriangle className="h-3 w-3" strokeWidth={2.2} /> Terkendala
        </span>
      )}
      {revision && (
        <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold", REVISION_BADGE)} data-task-revision-badge="">
          <RotateCcw className="h-3 w-3" strokeWidth={2.2} /> Perlu Revisi
        </span>
      )}
      {attachments > 0 && (
        <span className="inline-flex items-center gap-0.5 tabular-nums" data-task-attach-count={attachments} title={`${attachments} lampiran`}>
          <Paperclip className="h-3 w-3" strokeWidth={2} /> {attachments}
        </span>
      )}
      {links > 0 && (
        <span className="inline-flex items-center gap-0.5 tabular-nums" data-task-link-count={links} title={`${links} link hasil`}>
          <Link2 className="h-3 w-3" strokeWidth={2} /> {links}
        </span>
      )}
      {hasNote && (
        <span className="inline-flex items-center text-[#0F4C3A]" data-task-note-done="" title="Catatan hasil sudah diisi">
          <CheckCircle2 className="h-3 w-3" strokeWidth={2.2} />
        </span>
      )}
    </span>
  );
}
