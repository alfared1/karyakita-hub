import type { ArticleAssetItem } from "@/components/articles/types";

const MAX_WIDTH = 1600;
const MAX_BYTES = 4 * 1024 * 1024;

/** Kecilkan gambar di browser (lebar maks. 1600px, WebP) agar unggahan ringan. GIF dibiarkan supaya animasinya utuh. */
async function shrink(file: File): Promise<{ blob: Blob; width: number; height: number }> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_WIDTH / bitmap.width);
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);
  if (file.type === "image/gif" || (scale === 1 && file.size < 300 * 1024)) {
    bitmap.close();
    return { blob: file, width, height };
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.86));
  return { blob: blob && blob.size < file.size ? blob : file, width, height };
}

export async function uploadArticleImage(
  file: File
): Promise<{ ok: true; asset: ArticleAssetItem } | { ok: false; error: string }> {
  if (!/^image\/(jpeg|png|webp|gif)$/.test(file.type)) {
    return { ok: false, error: "Format harus JPG, PNG, WebP, atau GIF." };
  }
  try {
    const { blob, width, height } = await shrink(file);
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
