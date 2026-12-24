import { NextRequest, NextResponse } from "next/server";
import { teamErrorResponse, updateMember } from "@/lib/team-admin";
import {
  canManageUsers,
  forbiddenResponse,
  getActiveSession,
  unauthorizedResponse,
} from "@/lib/rbac";
import { updateUserRoleSchema } from "@/lib/validators";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getActiveSession();
  if (!session) return unauthorizedResponse();

  if (!canManageUsers(session.user.role)) {
    return forbiddenResponse("Hanya Super Admin yang dapat mengubah peran atau status anggota tim.");
  }

  const { id } = await context.params;
  const body = await req.json().catch(() => null);
  const parsed = updateUserRoleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Data pembaruan anggota tidak valid." },
      { status: 400 }
    );
  }

  // Aturan sama dengan /api/admin/team/[id]: pengaman diri sendiri + riwayat permanen.
  try {
    const user = await updateMember(session.user.id, id, parsed.data);
    return NextResponse.json({ user });
  } catch (err) {
    const r = teamErrorResponse(err);
    return NextResponse.json(r.body, { status: r.status });
  }
}
