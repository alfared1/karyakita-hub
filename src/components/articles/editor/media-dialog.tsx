"use client";

import React, { useEffect, useRef, useState } from "react";
import { ImagePlus, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { youtubeId } from "@/lib/article-markdown";
import { altFromFileName, uploadArticleImage } from "@/components/articles/editor/upload";
import { articleRequest, type ArticleAssetItem } from "@/components/articles/types";
import { cn } from "@/lib/utils";

export interface PickedImage {
  src: string;
  alt: string;
  caption: string;
}

export type MediaRequest = { kind: "image" | "gallery" | "cover" } | { kind: "video" } | null;

const TITLES = {
  image: ["Sisipkan Gambar", "Unggah gambar baru, pilih dari pustaka, atau tempel tautan https."],
  gallery: ["Galeri 2 Kolom", "Pilih dua gambar yang akan tampil berdampingan."],
  cover: ["Gambar Sampul", "Rasio 16:9 disarankan agar tidak terpotong."],
  video: ["Sisipkan Video", "Tempel tautan YouTube. Di website publik video tampil sebagai tautan."],
} as const;

export function MediaDialog({
  request,
  onClose,
  onImages,
  onVideo,
  onUploaded,
}: {
  request: MediaRequest;
  onClose: () => void;
  onImages: (kind: "image" | "gallery" | "cover", images: PickedImage[]) => void;
  onVideo: (videoId: string) => void;
  onUploaded: (asset: ArticleAssetItem) => void;
}) {
  const kind = request?.kind;
  const [title, description] = TITLES[kind ?? "image"];
  return (
    <Dialog open={request !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto" onCloseAutoFocus={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {kind === "video" && <VideoForm onSubmit={onVideo} />}
        {kind && kind !== "video" && (
          <ImageForm key={kind} kind={kind} onSubmit={(images) => onImages(kind, images)} onUploaded={onUploaded} />
        )}
      </DialogContent>
    </Dialog>
  );
}

function VideoForm({ onSubmit }: { onSubmit: (videoId: string) => void }) {
  const [url, setUrl] = useState("");
  const [error, setError] = useState(false);
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const id = youtubeId(url);
        if (id) onSubmit(id);
        else setError(true);
      }}
    >
      <div className="space-y-1.5">
        <Label htmlFor="videoUrl">Tautan YouTube</Label>
        <Input
          id="videoUrl"
          autoFocus
          value={url}
          onChange={(e) => {
            setUrl(e.target.value);
            setError(false);
          }}
          placeholder="https://www.youtube.com/watch?v=…"
        />
        {error && <p role="alert" className="text-[12.5px] text-rose-700">Tautan ini bukan video YouTube yang dikenali.</p>}
      </div>
      <div className="flex justify-end">
        <Button type="submit" shape="roundedRect">Sisipkan</Button>
      </div>
    </form>
  );
}

function ImageForm({
  kind,
  onSubmit,
  onUploaded,
}: {
  kind: "image" | "gallery" | "cover";
  onSubmit: (images: PickedImage[]) => void;
  onUploaded: (asset: ArticleAssetItem) => void;
}) {
  const needed = kind === "gallery" ? 2 : 1;
  const [picked, setPicked] = useState<PickedImage[]>([]);
  const [url, setUrl] = useState("");
  const [assets, setAssets] = useState<ArticleAssetItem[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let alive = true;
    void articleRequest<{ assets: ArticleAssetItem[] }>("/api/articles/media", "GET").then((res) => {
      if (alive) setAssets(res.ok ? res.data.assets : []);
    });
    return () => {
      alive = false;
    };
  }, []);

  const add = (img: PickedImage) => setPicked((list) => [...list.slice(needed === 1 ? 1 : Math.max(0, list.length - 1)), img]);
  const patch = (i: number, p: Partial<PickedImage>) => setPicked((list) => list.map((x, j) => (j === i ? { ...x, ...p } : x)));

  async function upload(files: FileList | File[] | null) {
    const list = Array.from(files ?? []).slice(0, needed);
    if (list.length === 0) return;
    setBusy(true);
    setError(null);
    for (const file of list) {
      const res = await uploadArticleImage(file);
      if (!res.ok) {
        setError(res.error);
        break;
      }
      onUploaded(res.asset);
      setAssets((a) => [res.asset, ...(a ?? [])]);
      add({ src: res.asset.url, alt: altFromFileName(file.name), caption: "" });
    }
    setBusy(false);
  }

  function addUrl() {
    const src = url.trim();
    if (!/^https:\/\/\S+\.\S+/.test(src)) {
      setError("Tautan gambar harus diawali https://");
      return;
    }
    setError(null);
    setUrl("");
    add({ src, alt: "", caption: "" });
  }

  return (
    <div className="space-y-4">
      <button
        type="button"
        disabled={busy}
        onClick={() => fileRef.current?.click()}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          void upload(e.dataTransfer.files);
        }}
        className="flex w-full flex-col items-center gap-1.5 rounded-[14px] border border-dashed border-[#0F4C3A]/30 bg-[#EEF5F2]/60 px-4 py-6 text-center hover:bg-[#EEF5F2]"
      >
        {busy ? <Loader2 className="h-5 w-5 animate-spin text-[#0F4C3A]" /> : <ImagePlus className="h-5 w-5 text-[#0F4C3A]" />}
        <span className="text-[13.5px] font-semibold text-[#0F4C3A]">{busy ? "Mengunggah…" : "Pilih atau letakkan gambar"}</span>
        <span className="text-[12px] text-[#6E6E73]">JPG, PNG, WebP, atau GIF</span>
      </button>
      <input
        ref={fileRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        multiple={needed > 1}
        hidden
        data-media-file=""
        onChange={(e) => {
          void upload(e.target.files);
          e.target.value = "";
        }}
      />
      <div className="flex gap-2">
        <Input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addUrl();
            }
          }}
          placeholder="https://… tautan gambar"
          aria-label="Tautan gambar"
        />
        <Button type="button" variant="gray" shape="roundedRect" onClick={addUrl}>Pakai</Button>
      </div>

      {assets && assets.length > 0 && (
        <div>
          <p className="mb-1.5 text-[12.5px] font-medium text-[#3A3A3C]">Pustaka gambar</p>
          <div className="grid max-h-[150px] grid-cols-5 gap-1.5 overflow-y-auto">
            {assets.map((a) => (
              <button
                key={a.id}
                type="button"
                title={a.name}
                aria-label={`Pilih ${a.name}`}
                onClick={() => add({ src: a.url, alt: altFromFileName(a.name), caption: "" })}
                className={cn(
                  "overflow-hidden rounded-[9px] border-2 border-transparent",
                  picked.some((p) => p.src === a.url) && "border-[#0F4C3A]"
                )}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={a.url} alt="" loading="lazy" className="aspect-square w-full object-cover" />
              </button>
            ))}
          </div>
        </div>
      )}

      {picked.map((img, i) => (
        <div key={`${img.src}-${i}`} className="flex gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={img.src} alt="" className="h-[84px] w-[112px] shrink-0 rounded-[10px] border border-black/[0.06] object-cover" />
          <div className="min-w-0 flex-1 space-y-2">
            <Input value={img.alt} onChange={(e) => patch(i, { alt: e.target.value })} placeholder="Alt text (SEO)" aria-label="Alt text" maxLength={200} />
            {kind === "image" && (
              <Input value={img.caption} onChange={(e) => patch(i, { caption: e.target.value })} placeholder="Keterangan (opsional)" aria-label="Keterangan gambar" maxLength={200} />
            )}
          </div>
        </div>
      ))}

      {error && <p role="alert" className="text-[13px] text-rose-700">{error}</p>}
      <div className="flex justify-end">
        <Button type="button" shape="roundedRect" disabled={busy || picked.length < needed} onClick={() => onSubmit(picked)}>
          {kind === "cover" ? "Jadikan Sampul" : "Sisipkan"}
        </Button>
      </div>
    </div>
  );
}
