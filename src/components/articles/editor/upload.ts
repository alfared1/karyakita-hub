import type { ArticleAssetItem } from "@/components/articles/types";
import { shrinkImage } from "@/lib/client-image";

const MAX_BYTES = 4 * 1024 * 1024;

export async function uploadArticleImage(
  file: File
): Promise<{ ok: true; asset: ArticleAssetItem } | { ok: false; error: string }> {
  if (!/^image\/(jpeg|png|webp|gif)$/.test(file.type)) {
    return { ok: false, error: "Format harus JPG, PNG, WebP, atau GIF." };
  }
  try {
    const { blob, width, height } = await shrinkImage(file);
    if (blob.size > MAX_BYTES) return { ok: false, error: "Ukuran gambar maksimal 4 MB." };
    const form = new FormData();
    form.set("file", blob, file.name);
    form.set("width", String(width));
    form.set("height", String(height));
    const res = await fetch("/api/articles/media", { method: "POST", body: form });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: data.error ?? "Gambar gagal diunggah." };
    return { ok: true, asset: data.asset as ArticleAssetItem };
  } catch {
    return { ok: false, error: "Gambar tidak bisa dibaca atau koneksi terputus." };
  }
}

export const altFromFileName = (name: string) =>
  name
    .replace(/\.[a-z0-9]+$/i, "")
    .replace(/[-_]+/g, " ")
    .trim();
