import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveSession } from "@/lib/rbac";

export const dynamic = "force-dynamic";

const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

/** GET — foto bukti meeting untuk anggota yang login (tidak publik). `?download=1` memaksa unduh. */
export async function GET(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const session = await getActiveSession();
  if (!session) return new Response("Silakan masuk terlebih dahulu.", { status: 401, headers: { "Cache-Control": "no-store" } });
  const { id } = await context.params;
  const photo = /^[\w-]{10,64}$/.test(id)
    ? await prisma.monevMeetingPhoto.findUnique({ where: { id }, select: { id: true, data: true, mimeType: true } })
    : null;
  if (!photo) return new Response("Foto tidak ditemukan.", { status: 404, headers: { "Cache-Control": "no-store" } });
  const download = req.nextUrl.searchParams.get("download") === "1";
  return new Response(new Uint8Array(photo.data), {
    headers: {
      "Content-Type": photo.mimeType,
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="bukti-meeting-${photo.id.slice(0, 8)}.${EXT[photo.mimeType] ?? "img"}"`,
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
      "Cross-Origin-Resource-Policy": "same-origin",
    },
  });
}
