import { prisma } from "@/lib/prisma";
import { forbiddenResponse, getActiveSession, unauthorizedResponse } from "@/lib/rbac";
import { canManageQris } from "@/lib/payment-qris";

export const dynamic = "force-dynamic";

/** GET — gambar QRIS versi mana pun untuk riwayat audit (khusus CEO/CFO). */
export async function GET(_req: Request, context: { params: Promise<{ id: string }> }) {
  const session = await getActiveSession();
  if (!session) return unauthorizedResponse();
  if (!canManageQris(session.user.role)) return forbiddenResponse("Riwayat QRIS hanya untuk CEO atau CFO.");
  const { id } = await context.params;
  const row = /^[\w-]{10,64}$/.test(id) ? await prisma.paymentQris.findUnique({ where: { id }, select: { data: true, mimeType: true } }) : null;
  if (!row) return new Response("Gambar tidak ditemukan.", { status: 404, headers: { "Cache-Control": "no-store" } });
  return new Response(new Uint8Array(row.data), {
    headers: { "Content-Type": row.mimeType, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
  });
}
