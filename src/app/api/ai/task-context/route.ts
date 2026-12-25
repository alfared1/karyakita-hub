import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveSession, unauthorizedResponse } from "@/lib/rbac";

export const dynamic = "force-dynamic";

/** Data ringan untuk Kartu Draf Tugas di Asisten AI: akun login + anggota tim aktif. */
export async function GET() {
  const session = await getActiveSession();
  if (!session) return unauthorizedResponse();
  const members = await prisma.user.findMany({
    where: { isActive: true },
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true, fullName: true, division: true },
  });
  return NextResponse.json(
    { me: { id: session.user.id, name: session.user.name ?? "Saya", role: session.user.role }, members },
    { headers: { "Cache-Control": "no-store, private" } }
  );
}
