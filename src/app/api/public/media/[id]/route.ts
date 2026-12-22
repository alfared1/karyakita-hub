import { prisma } from "@/lib/prisma";

/** GET /api/public/media/[id] — gambar artikel. Isi aset tidak pernah berubah, jadi aman di-cache selamanya. */
export async function GET(_req: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const asset = /^[\w-]{10,64}$/.test(id)
    ? await prisma.articleAsset.findUnique({ where: { id }, select: { data: true, mimeType: true } })
    : null;
  if (!asset) return new Response("Gambar tidak ditemukan.", { status: 404, headers: { "Cache-Control": "no-store" } });
  return new Response(new Uint8Array(asset.data), {
    headers: {
      "Content-Type": asset.mimeType,
      "Cache-Control": "public, max-age=31536000, s-maxage=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "Cross-Origin-Resource-Policy": "cross-origin",
    },
  });
}
