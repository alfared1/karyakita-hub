import type { NextRequest } from "next/server";

/**
 * Pengenal format gambar dari isi berkas (bukan nama/MIME kiriman klien). SVG sengaja ditolak.
 * Dipakai bersama unggah gambar artikel dan QRIS Pengaturan Pembayaran.
 */
export function sniffImage(b: Buffer): string | null {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (/^GIF8[79]a$/.test(b.toString("latin1", 0, 6))) return "image/gif";
  if (b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP") return "image/webp";
  return null;
}

/** Website publik memuat gambar dari domain produksi Hub, bukan dari URL preview yang terkunci. */
export function publicOrigin(req: NextRequest): string {
  const production = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  return production ? `https://${production}` : req.nextUrl.origin;
}

export const dimensionFrom = (v: FormDataEntryValue | null) => {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 && n < 20000 ? n : null;
};
