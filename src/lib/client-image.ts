/**
 * Kecilkan gambar di browser (lebar maks. `maxWidth`, WebP) agar unggahan ringan di jaringan seluler.
 * Dipakai bersama unggah gambar Editor Artikel dan Bukti Transaksi. GIF dibiarkan agar animasinya utuh.
 */
export async function shrinkImage(
  file: File,
  { maxWidth = 1600, quality = 0.86, skipBelow = 300 * 1024 }: { maxWidth?: number; quality?: number; skipBelow?: number } = {}
): Promise<{ blob: Blob; width: number; height: number }> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxWidth / bitmap.width);
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);
  if (file.type === "image/gif" || (scale === 1 && file.size < skipBelow)) {
    bitmap.close();
    return { blob: file, width, height };
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", quality));
  return { blob: blob && blob.size < file.size ? blob : file, width, height };
}
