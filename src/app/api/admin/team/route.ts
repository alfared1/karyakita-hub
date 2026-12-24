import { NextRequest, NextResponse } from "next/server";
import { canManageUsers, forbiddenResponse, getActiveSession, unauthorizedResponse } from "@/lib/rbac";
import { createMemberSchema } from "@/lib/team-admin-shared";
import { createMember, listTeamAudit, teamErrorResponse } from "@/lib/team-admin";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store, no-cache, must-revalidate, private" };
const FORBIDDEN = "Hanya Super Admin yang dapat menambah atau mengelola anggota tim.";

/** GET — riwayat perubahan tim (Super Admin). */
export async function GET() {
  const session = await getActiveSession();
  if (!session) return unauthorizedResponse();
  if (!canManageUsers(session.user.role)) return forbiddenResponse(FORBIDDEN);
  return NextResponse.json({ audit: await listTeamAudit() }, { headers: NO_STORE });
}

/** POST — tambah anggota/slot tim baru (Super Admin). */
export async function POST(req: NextRequest) {
  const session = await getActiveSession();
  if (!session) return unauthorizedResponse();
  if (!canManageUsers(session.user.role)) return forbiddenResponse(FORBIDDEN);

  const parsed = createMemberSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Data anggota tidak valid.", fieldErrors: parsed.error.flatten().fieldErrors },
      { status: 400, headers: NO_STORE },
    );
  }
  try {
    const user = await createMember(session.user.id, parsed.data);
    return NextResponse.json(
      {
        user,
        message: user.email
          ? `${user.name} ditambahkan dan bisa langsung masuk dengan Gmail-nya.`
          : `${user.name} ditambahkan. Slot menunggu klaim Gmail lewat halaman Onboarding.`,
      },
      { status: 201, headers: NO_STORE },
    );
  } catch (err) {
    const r = teamErrorResponse(err);
    return NextResponse.json(r.body, { status: r.status, headers: NO_STORE });
  }
}
