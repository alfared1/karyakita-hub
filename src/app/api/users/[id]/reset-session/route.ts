import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  canManageUsers,
  forbiddenResponse,
  getActiveSession,
  unauthorizedResponse,
} from "@/lib/rbac";
import { writeAuthAudit } from "@/lib/auth-session";

export const dynamic = "force-dynamic";

/**
 * SUPER_ADMIN: "Reset Kredensial" — memutus semua sesi lama user target.
 * Login KaryaKita Hub memakai Google OAuth (tanpa password lokal), sehingga
 * reset = sessionVersion + 1. User harus masuk ulang lewat Google dengan
 * akun yang benar (layar pilih akun selalu muncul berkat prompt=select_account).
 */
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getActiveSession();
  if (!session) return unauthorizedResponse();
  if (!canManageUsers(session.user.role)) {
    return forbiddenResponse("Hanya Super Admin yang dapat mereset kredensial anggota tim.");
  }

  const { id } = await context.params;

  const target = await prisma.user.findUnique({
    where: { id },
    select: { id: true, name: true, email: true },
  });
  if (!target) {
    return NextResponse.json({ error: "Anggota tim tidak ditemukan." }, { status: 404 });
  }

  const updated = await prisma.user.update({
    where: { id },
    data: { sessionVersion: { increment: 1 } },
    select: { id: true, sessionVersion: true },
  });

  await writeAuthAudit({
    userId: target.id,
    email: target.email,
    event: "PASSWORD_CHANGED",
    userAgent: `reset-by:${session.user.email} | ${req.headers.get("user-agent") ?? ""}`,
  });

  return NextResponse.json(
    {
      ok: true,
      sessionVersion: updated.sessionVersion,
      message: `Kredensial ${target.name} direset. Semua sesi lama diputus; minta masuk ulang dengan akun Google yang benar.`,
    },
    { headers: { "Cache-Control": "no-store, no-cache, must-revalidate, private" } }
  );
}
