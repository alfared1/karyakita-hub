"use client";

import React, { useEffect, useRef, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Camera, ChevronLeft, ChevronRight, Download, ImagePlus, Images, Loader2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { shrinkImage } from "@/lib/client-image";
import { MEETING_PHOTO_MAX, MEETING_PHOTO_MAX_ORIGINAL, MEETING_PHOTO_MAX_UPLOAD } from "@/lib/monev-meeting-shared";

/** Satu slot foto di form: sedang diunggah (progress), gagal (error), atau selesai (url). */
export type PhotoSlot = { key: string; url: string | null; preview: string | null; progress: number; error?: string };

let slotSeq = 0;
export const photoSlotsFrom = (urls: string[]): PhotoSlot[] => urls.map((url) => ({ key: `p${++slotSeq}`, url, preview: null, progress: 100 }));

/** Kompres di browser (WebP, lebar maks. 1600px) lalu unggah dengan progres nyata (XHR). */
function uploadMeetingPhoto(file: File, onProgress: (pct: number) => void): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  return (async () => {
    if (!/^image\/(jpeg|png|webp|heic|heif)$/.test(file.type)) return { ok: false as const, error: "Format foto harus JPG, PNG, atau WebP." };
    if (file.size > MEETING_PHOTO_MAX_ORIGINAL) return { ok: false as const, error: "Ukuran foto maksimal 5 MB." };
    let shrunk: { blob: Blob; width: number; height: number };
    try {
      shrunk = await shrinkImage(file, { maxWidth: 1600, quality: 0.82, skipBelow: 250 * 1024 });
    } catch {
      return { ok: false as const, error: "Foto tidak bisa dibaca. Coba format JPG atau PNG." };
    }
    if (shrunk.blob.size > MEETING_PHOTO_MAX_UPLOAD) return { ok: false as const, error: "Foto masih terlalu besar setelah dikompresi." };
    const form = new FormData();
    form.set("file", shrunk.blob, file.name.replace(/\.(heic|heif)$/i, ".webp"));
    form.set("width", String(shrunk.width));
    form.set("height", String(shrunk.height));
    return new Promise<{ ok: true; url: string } | { ok: false; error: string }>((resolve) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", "/api/monev/meetings/photos");
      xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.min(99, Math.round((e.loaded / e.total) * 100)));
      xhr.onload = () => {
        let data: { photo?: { url: string }; error?: string } | null = null;
        try {
          data = JSON.parse(xhr.responseText);
        } catch {}
        if (xhr.status >= 200 && xhr.status < 300 && data?.photo?.url) resolve({ ok: true, url: data.photo.url });
        else resolve({ ok: false, error: data?.error ?? "Foto gagal diunggah." });
      };
      xhr.onerror = () => resolve({ ok: false, error: "Koneksi terputus saat mengunggah foto." });
      xhr.send(form);
    });
  })();
}

/** Unduh semua foto bukti (untuk dilampirkan manual di WhatsApp). */
export function downloadPhotos(urls: string[]) {
  urls.forEach((u, i) => {
    window.setTimeout(() => {
      const a = document.createElement("a");
      a.href = `${u}?download=1`;
      a.download = "";
      a.rel = "noopener";
      document.body.appendChild(a);
      a.click();
      a.remove();
    }, i * 350);
  });
}

/* ───────────── Seksi unggah di form ───────────── */

export function MeetingPhotoField({
  slots,
  onChange,
  mobile,
}: {
  slots: PhotoSlot[];
  onChange: (update: (prev: PhotoSlot[]) => PhotoSlot[]) => void;
  mobile: boolean;
}) {
  const [drag, setDrag] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const remaining = MEETING_PHOTO_MAX - slots.length;
  const full = remaining <= 0;
  const previews = useRef(new Set<string>());

  useEffect(() => {
    const set = previews.current;
    return () => set.forEach((u) => URL.revokeObjectURL(u));
  }, []);

  function addFiles(list: FileList | File[] | null) {
    setNotice(null);
    const files = Array.from(list ?? []).filter((f) => f.type.startsWith("image/"));
    if (!files.length) return;
    const take = files.slice(0, Math.max(0, remaining));
    if (files.length > take.length) setNotice(`Maksimal ${MEETING_PHOTO_MAX} foto. ${files.length - take.length} foto tidak ditambahkan.`);
    for (const file of take) {
      const key = `p${++slotSeq}`;
      const preview = URL.createObjectURL(file);
      previews.current.add(preview);
      onChange((prev) => [...prev, { key, url: null, preview, progress: 2 }]);
      void uploadMeetingPhoto(file, (pct) => onChange((prev) => prev.map((s) => (s.key === key ? { ...s, progress: pct } : s)))).then((r) =>
        onChange((prev) => prev.map((s) => (s.key === key ? (r.ok ? { ...s, url: r.url, progress: 100 } : { ...s, error: r.error, progress: 0 }) : s)))
      );
    }
  }

  const pickBtn =
    "relative inline-flex h-11 w-full cursor-pointer items-center justify-center gap-1.5 overflow-hidden rounded-2xl border border-[#0F4C3A]/15 bg-[#F2F7F5] px-3 text-sm font-semibold text-[#0F4C3A] transition active:scale-[0.99] focus-within:ring-2 focus-within:ring-[#0F4C3A]/30 dark:border-white/10 dark:bg-white/[0.08] dark:text-white";
  const hiddenInput = "absolute inset-0 cursor-pointer opacity-0";

  return (
    <div data-meeting-photos="">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="text-[12.5px] font-semibold text-[#475569] dark:text-slate-300">Foto Bukti Meeting (Opsional · Maks. 3 Foto)</span>
        <span className="text-[12px] tabular-nums text-[#64748B]" data-photo-count="">
          {slots.length}/{MEETING_PHOTO_MAX}
        </span>
      </div>

      {mobile ? (
        <div className="grid w-full grid-cols-2 gap-2.5" data-photo-pickers="">
          <label className={cn(pickBtn, full && "pointer-events-none opacity-50")} data-photo-camera="">
            <Camera className="h-4 w-4" /> Ambil Foto
            <input type="file" accept="image/*" capture="environment" disabled={full} className={hiddenInput} onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} aria-label="Ambil foto bukti meeting dengan kamera" />
          </label>
          <label className={cn(pickBtn, full && "pointer-events-none opacity-50")} data-photo-gallery="">
            <Images className="h-4 w-4" /> Pilih Galeri
            <input type="file" accept="image/*" multiple disabled={full} className={hiddenInput} onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} aria-label="Pilih foto bukti meeting dari galeri" />
          </label>
        </div>
      ) : (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            if (!full) setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            if (!full) addFiles(e.dataTransfer.files);
          }}
          className={cn(
            "flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed px-4 py-4 text-center transition-colors",
            drag ? "border-[#0F4C3A] bg-[#EEF5F2]" : "border-[#0F4C3A]/25 bg-white dark:border-white/15 dark:bg-white/[0.03]",
            full && "opacity-60"
          )}
          data-photo-dropzone=""
        >
          <p className="text-[12.5px] leading-snug text-[#64748B]">Seret foto ke sini, atau</p>
          <label className={cn(pickBtn, "h-10 w-auto px-4", full && "pointer-events-none")} data-photo-pick="">
            <ImagePlus className="h-4 w-4" /> Pilih Foto Bukti
            <input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={full} className={hiddenInput} onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} aria-label="Pilih foto bukti meeting" />
          </label>
          <p className="text-[11.5px] text-[#94A3B8]">Screenshot Meet/Zoom, foto rapat, atau papan tulis · JPG/PNG/WebP maks. 5 MB</p>
        </div>
      )}

      {notice && <p className="mt-2 text-[12px] font-medium text-[#B45309]">{notice}</p>}

      {slots.length > 0 && (
        <ul className="mt-2.5 grid grid-cols-3 gap-2" data-photo-thumbs="">
          {slots.map((s, i) => (
            <li key={s.key} className="relative aspect-square overflow-hidden rounded-xl bg-[#F2F7F5] ring-1 ring-inset ring-[#0F4C3A]/10" data-photo-thumb={s.url ? "done" : s.error ? "error" : "uploading"}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={s.preview ?? s.url ?? ""} alt={`Foto bukti ${i + 1}`} className={cn("h-full w-full object-cover", !s.url && "opacity-60")} />
              {!s.url && !s.error && (
                <div className="absolute inset-x-1.5 bottom-1.5 rounded-full bg-black/40 p-0.5" aria-label={`Mengunggah ${s.progress}%`} data-photo-progress={s.progress}>
                  <div className="h-1.5 rounded-full bg-white transition-[width] duration-200" style={{ width: `${s.progress}%` }} />
                </div>
              )}
              {!s.url && !s.error && <Loader2 className="absolute left-1/2 top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 animate-spin text-white drop-shadow" />}
              {s.error && (
                <div className="absolute inset-0 flex items-center justify-center bg-[#FEF2F2]/90 p-2 text-center text-[11px] font-semibold leading-snug text-[#B91C1C]" role="alert">
                  {s.error}
                </div>
              )}
              <button
                type="button"
                aria-label={`Hapus foto bukti ${i + 1}`}
                onClick={() => onChange((prev) => prev.filter((x) => x.key !== s.key))}
                className="absolute right-1 top-1 inline-flex h-7 w-7 items-center justify-center rounded-full bg-black/55 text-white transition hover:bg-black/70 active:scale-95"
                data-photo-remove=""
              >
                <X className="h-3.5 w-3.5" strokeWidth={2.4} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ───────────── Strip thumbnail (kartu & detail) ───────────── */

export function MeetingPhotoStrip({ urls, onOpen, size = "sm" }: { urls: string[]; onOpen: (index: number) => void; size?: "sm" | "lg" }) {
  if (!urls.length) return null;
  return (
    <div className={cn(size === "lg" ? "grid grid-cols-3 gap-2" : "flex gap-2")} data-photo-strip="">
      {urls.slice(0, MEETING_PHOTO_MAX).map((u, i) => (
        <button
          key={u}
          type="button"
          onClick={() => onOpen(i)}
          aria-label={`Lihat foto bukti ${i + 1}`}
          className={cn(
            "overflow-hidden rounded-xl bg-[#F2F7F5] ring-1 ring-inset ring-[#0F4C3A]/10 transition hover:opacity-90 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/40",
            size === "lg" ? "aspect-square w-full" : "h-14 w-14 shrink-0"
          )}
          data-photo-open={i}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={u} alt="" loading="lazy" className="h-full w-full object-cover" />
        </button>
      ))}
    </div>
  );
}

/* ───────────── Lightbox ───────────── */

export function MeetingPhotoLightbox({
  urls,
  index,
  onIndex,
  onClose,
  title = "Foto Bukti Meeting",
}: {
  urls: string[];
  index: number | null;
  onIndex: (i: number) => void;
  onClose: () => void;
  /** Judul lightbox (dipakai ulang oleh lampiran tugas). */
  title?: string;
}) {
  const open = index !== null && urls.length > 0;
  const i = index ?? 0;
  const touchX = useRef<number | null>(null);
  const many = urls.length > 1;
  const go = (d: number) => onIndex((i + d + urls.length) % urls.length);

  return (
    <DialogPrimitive.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-[70] bg-[#050B09]/[0.92] data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content
          className="fixed inset-0 z-[70] flex flex-col outline-none"
          data-photo-lightbox=""
          onKeyDown={(e) => {
            if (!many) return;
            if (e.key === "ArrowRight") go(1);
            if (e.key === "ArrowLeft") go(-1);
          }}
          onTouchStart={(e) => (touchX.current = e.touches[0]?.clientX ?? null)}
          onTouchEnd={(e) => {
            const start = touchX.current;
            const end = e.changedTouches[0]?.clientX;
            touchX.current = null;
            if (!many || start == null || end == null) return;
            if (Math.abs(end - start) > 50) go(end < start ? 1 : -1);
          }}
        >
          <div className="flex shrink-0 items-center justify-between gap-3 px-4 pb-2 pt-[calc(env(safe-area-inset-top)+12px)]">
            <DialogPrimitive.Title className="text-[14px] font-semibold text-white">
              {title}{many ? ` · ${i + 1}/${urls.length}` : ""}
            </DialogPrimitive.Title>
            <DialogPrimitive.Description className="sr-only">Pratinjau {title.toLowerCase()}</DialogPrimitive.Description>
            <DialogPrimitive.Close aria-label="Tutup" className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/[0.12] text-white transition hover:bg-white/20" data-photo-close="">
              <X className="h-5 w-5" />
            </DialogPrimitive.Close>
          </div>
          <div className="relative flex min-h-0 flex-1 items-center justify-center px-3">
            {open && (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={urls[i]} src={urls[i]} alt={`${title} ${i + 1}`} className="max-h-full max-w-full rounded-xl object-contain" data-photo-image="" />
            )}
            {many && (
              <>
                <button type="button" aria-label="Foto sebelumnya" onClick={() => go(-1)} className="absolute left-2 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/[0.14] text-white transition hover:bg-white/25 md:left-6" data-photo-prev="">
                  <ChevronLeft className="h-6 w-6" />
                </button>
                <button type="button" aria-label="Foto berikutnya" onClick={() => go(1)} className="absolute right-2 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/[0.14] text-white transition hover:bg-white/25 md:right-6" data-photo-next="">
                  <ChevronRight className="h-6 w-6" />
                </button>
              </>
            )}
          </div>
          <div className="flex shrink-0 justify-center px-4 pb-[calc(env(safe-area-inset-bottom)+16px)] pt-3">
            <a
              href={open ? `${urls[i]}?download=1` : undefined}
              download
              className="inline-flex h-11 w-full max-w-xs items-center justify-center gap-2 rounded-2xl bg-white text-sm font-semibold text-[#0F4C3A] transition hover:bg-[#F2F7F5] active:scale-[0.99]"
              data-photo-download=""
            >
              <Download className="h-4 w-4" /> Unduh Foto
            </a>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
