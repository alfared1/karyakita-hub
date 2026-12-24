import { NextRequest, NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { forbiddenResponse, getActiveSession, unauthorizedResponse } from "@/lib/rbac";
import { teamErrorResponse, unbindGmail } from "@/lib/team-admin";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store, no-cache, must-revalidate, private" };

/**
 * POST — lepas Gmail dari slot anggota (khusus SUPER_ADMIN). Baris User tetap ada sehingga
 * tugas, artikel, dan pembukuan tidak tersentuh; slot kembali "Menunggu Klaim Gmail".
 */
export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const session = await getActiveSession();
  if (!session) return unauthorizedResponse();
  if (session.user.role !== Role.SUPER_ADMIN) {
    return forbiddenResponse("Hanya Super Admin yang dapat melepas Gmail dari slot anggota.");
  }
  const { id } = await context.params;
  try {
    const target = await unbindGmail(
      { id: session.user.id, email: session.user.email ?? "" },
      id,
      req.headers.get("user-agent"),
    );
    return NextResponse.json(
      {
        ok: true,
        message: `Gmail ${target.email} dilepas dari slot ${target.name}. Sesi lama sudah keluar dan slot siap diklaim ulang.`,
      },
      { headers: NO_STORE },
    );
  } catch (err) {
    const r = teamErrorResponse(err);
    return NextResponse.json(r.body, { status: r.status, headers: NO_STORE });
  }
}
