import { NextRequest, NextResponse } from "next/server";
import { AcademyParticipantStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { forbiddenResponse, getActiveSession, unauthorizedResponse } from "@/lib/rbac";
import { canDeleteAcademyParticipant, canManageAcademyParticipants } from "@/lib/academy";
import { academyParticipantActionSchema } from "@/lib/academy-validators";
import { createUniqueAccessCode, participantSelect } from "@/lib/academy-server";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, context: Ctx) {
  const session = await getActiveSession();
  if (!session) return unauthorizedResponse();
  if (!canManageAcademyParticipants(session.user)) {
    return forbiddenResponse("Peran Anda hanya dapat melihat data peserta AI Academy.");
  }

  const parsed = academyParticipantActionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Aksi tidak dikenali." }, { status: 400 });

  const { id } = await context.params;
  const existing = await prisma.academyParticipant.findUnique({ where: { id }, select: { id: true, status: true } });
  if (!existing) return NextResponse.json({ error: "Peserta tidak ditemukan." }, { status: 404 });

  const { action } = parsed.data;
  let data: Parameters<typeof prisma.academyParticipant.update>[0]["data"];
  switch (action) {
    case "verify":
      if (existing.status !== AcademyParticipantStatus.PENDING) {
        return NextResponse.json({ error: "Peserta ini sudah diverifikasi sebelumnya." }, { status: 400 });
      }
      data = { status: AcademyParticipantStatus.ACTIVE, verifiedById: session.user.id, verifiedAt: new Date() };
      break;
    case "revoke":
      data = { status: AcademyParticipantStatus.REVOKED };
      break;
    case "reactivate":
      data = {
        status: AcademyParticipantStatus.ACTIVE,
        verifiedById: session.user.id,
        verifiedAt: new Date(),
      };
      break;
    case "regenerate":
      data = { accessCode: await createUniqueAccessCode() };
      break;
  }

  const participant = await prisma.academyParticipant.update({ where: { id }, data, select: participantSelect });
  return NextResponse.json({ participant });
}

export async function DELETE(_req: NextRequest, context: Ctx) {
  const session = await getActiveSession();
  if (!session) return unauthorizedResponse();
  if (!canDeleteAcademyParticipant(session.user)) {
    return forbiddenResponse("Hanya Super Admin (Alfatih) yang dapat menghapus data peserta.");
  }
  const { id } = await context.params;
  const existing = await prisma.academyParticipant.findUnique({ where: { id }, select: { id: true } });
  if (!existing) return NextResponse.json({ error: "Peserta tidak ditemukan." }, { status: 404 });
  await prisma.academyParticipant.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
