import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveSession } from "@/lib/rbac";

export const dynamic = "force-dynamic";

const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };

/**
 * GET — sajikan lampiran hasil kerja untuk anggota tim yang login (Papan Tugas terbuka untuk seluruh tim).
 * Tidak pernah publik. `?download=1` memaksa unduh.
 */
export async function GET(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const session = await getActiveSession();
  if (!session) return new Response("Silakan masuk untuk melihat lampiran.", { status: 401, headers: { "Cache-Control": "no-store" } });
  const { id } = await context.params;
  const file = /^[\w-]{10,64}$/.test(id)
    ? await prisma.taskAttachment.findUnique({ where: { id }, select: { id: true, data: true, mimeType: true, name: true } })
    : null;
  if (!file) return new Response("Lampiran tidak ditemukan.", { status: 404, headers: { "Cache-Control": "no-store" } });
  const download = req.nextUrl.searchParams.get("download") === "1";
  const base = file.name.replace(/\.[a-z0-9]+$/i, "").replace(/[^\w.-]+/g, "-").slice(0, 60) || `lampiran-${file.id.slice(0, 8)}`;
  const filename = `${base}.${EXT[file.mimeType] ?? "bin"}`;
  return new Response(new Uint8Array(file.data), {
    headers: {
      "Content-Type": file.mimeType,
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${filename}"`,
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
      // Gambar dikunci CSP sandbox; PDF tanpa sandbox agar penampil PDF peramban tetap jalan (isi sudah dicek "%PDF-").
      ...(file.mimeType === "application/pdf" ? {} : { "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox" }),
      "Cross-Origin-Resource-Policy": "same-origin",
    },
  });
}
