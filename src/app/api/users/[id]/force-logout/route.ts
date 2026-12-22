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
 * SUPER_ADMIN: putus semua sesi aktif user target di semua perangkat.
 * Caranya: naikkan User.sessionVersion (+1). Token lama yang membawa versi
 * sebelumnya langsung ditolak oleh jwt callback pada request berikutnya.
 */
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getActiveSession();
  if (!session) return unauthorizedResponse();
  if (!canManageUsers(session.user.role)) {
    return forbiddenResponse("Hanya Super Admin yang dapat memaksa logout anggota tim.");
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
    event: "FORCE_LOGOUT",
    userAgent: `by:${session.user.email} | ${req.headers.get("user-agent") ?? ""}`,
  });

  return NextResponse.json(
    { ok: true, sessionVersion: updated.sessionVersion, message: `Semua sesi ${target.name} telah diputus.` },
    { headers: { "Cache-Control": "no-store, no-cache, must-revalidate, private" } }
  );
}
