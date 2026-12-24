import { NextRequest, NextResponse } from "next/server";
import { canManageUsers, forbiddenResponse, getActiveSession, unauthorizedResponse } from "@/lib/rbac";
import { updateMemberSchema } from "@/lib/team-admin-shared";
import { teamErrorResponse, updateMember } from "@/lib/team-admin";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store, no-cache, must-revalidate, private" };

/** PATCH — ubah jabatan, unit, peran, divisi (Mitra Pendiri), atau status aktif (Super Admin). */
export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const session = await getActiveSession();
  if (!session) return unauthorizedResponse();
  if (!canManageUsers(session.user.role)) {
    return forbiddenResponse("Hanya Super Admin yang dapat mengubah data anggota tim.");
  }
  const { id } = await context.params;
  const parsed = updateMemberSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Data pembaruan anggota tidak valid." }, { status: 400, headers: NO_STORE });
  }
  try {
    const user = await updateMember(session.user.id, id, parsed.data);
    return NextResponse.json({ user }, { headers: NO_STORE });
  } catch (err) {
    const r = teamErrorResponse(err);
    return NextResponse.json(r.body, { status: r.status, headers: NO_STORE });
  }
}
