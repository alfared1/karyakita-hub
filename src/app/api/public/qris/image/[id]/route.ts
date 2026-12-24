import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

/**
 * GET /api/public/qris/image/[id] — gambar QRIS, hanya bila versi ini yang sedang AKTIF.
 * QRIS lama yang sudah diganti/dinonaktifkan tidak lagi tersaji agar pembayaran tidak salah tujuan.
 */
export async function GET(_req: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const row = /^[\w-]{10,64}$/.test(id)
    ? await prisma.paymentQris.findFirst({ where: { id, isActive: true }, select: { data: true, mimeType: true } })
    : null;
  if (!row) return new Response("QRIS tidak aktif atau tidak ditemukan.", { status: 404, headers: { "Cache-Control": "no-store" } });
  return new Response(new Uint8Array(row.data), {
    headers: {
      "Content-Type": row.mimeType,
      // Singkat & wajib validasi ulang: penggantian QRIS harus cepat terlihat.
      "Cache-Control": "public, max-age=60, s-maxage=60, must-revalidate",
      "X-Content-Type-Options": "nosniff",
      "Cross-Origin-Resource-Policy": "cross-origin",
      "Content-Disposition": "inline",
    },
  });
}
