import { NextRequest, NextResponse } from "next/server";
import { forbiddenResponse, getActiveSession, unauthorizedResponse } from "@/lib/rbac";
import { qrisDeactivateSchema } from "@/lib/payment-qris-shared";
import { QRIS_FORBIDDEN, QrisError, canManageQris, deactivateQris } from "@/lib/payment-qris";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store, no-cache, must-revalidate, private" };

/** POST { note } — nonaktifkan QRIS aktif (CEO/CFO). Website otomatis kembali ke Transfer BSI & WhatsApp. */
export async function POST(req: NextRequest) {
  const session = await getActiveSession();
  if (!session) return unauthorizedResponse();
  if (!canManageQris(session.user.role)) return forbiddenResponse(QRIS_FORBIDDEN);
  const parsed = qrisDeactivateSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Data tidak valid." }, { status: 400, headers: NO_STORE });
  try {
    await deactivateQris(session.user.id, parsed.data.note);
    return NextResponse.json({ ok: true, message: "QRIS dinonaktifkan. Website menampilkan Transfer BSI sebagai gantinya." }, { headers: NO_STORE });
  } catch (err) {
    if (err instanceof QrisError) return NextResponse.json({ error: err.message }, { status: err.status, headers: NO_STORE });
    throw err;
  }
}
