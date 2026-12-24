import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  canDeleteLead,
  forbiddenResponse,
  getActiveSession,
  unauthorizedResponse,
} from "@/lib/rbac";
import { updateLeadSchema } from "@/lib/validators";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getActiveSession();
  if (!session) return unauthorizedResponse();

  const { id } = await context.params;
  const existing = await prisma.clientLead.findUnique({ where: { id } });
  if (!existing || existing.deletedAt) {
    return NextResponse.json(
      { error: "Prospek klien tidak ditemukan atau sedang berada di Sampah." },
      { status: 404 }
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = updateLeadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message ?? "Pembaruan prospek klien tidak valid.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  const lead = await prisma.clientLead.update({
    where: { id },
    data: {
      ...(parsed.data.businessName !== undefined ? { businessName: parsed.data.businessName } : {}),
      ...(parsed.data.category !== undefined ? { category: parsed.data.category } : {}),
      ...(parsed.data.contactChannel !== undefined
        ? { contactChannel: parsed.data.contactChannel?.trim() || null }
        : {}),
      ...(parsed.data.contactName !== undefined ? { contactName: parsed.data.contactName?.trim() || null } : {}),
      ...(parsed.data.leadSource !== undefined ? { leadSource: parsed.data.leadSource?.trim() || null } : {}),
      ...(parsed.data.contactAddress !== undefined ? { contactAddress: parsed.data.contactAddress?.trim() || null } : {}),
      ...(parsed.data.demoUrl !== undefined ? { demoUrl: parsed.data.demoUrl?.trim() || null } : {}),
      ...(parsed.data.stage !== undefined ? { stage: parsed.data.stage } : {}),
      ...(parsed.data.picId !== undefined ? { picId: parsed.data.picId } : {}),
      ...(parsed.data.notes !== undefined ? { notes: parsed.data.notes?.trim() || null } : {}),
      ...(parsed.data.nextFollowUp !== undefined
        ? { nextFollowUp: parsed.data.nextFollowUp ? new Date(parsed.data.nextFollowUp) : null }
        : {}),
    },
    include: {
      pic: {
        select: { id: true, name: true, fullName: true, division: true, avatarColor: true },
      },
    },
  });

  return NextResponse.json({ lead });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getActiveSession();
  if (!session) return unauthorizedResponse();

  if (!canDeleteLead(session.user.role)) {
    return forbiddenResponse("Hanya Super Admin, Operasional, atau Teknologi & CRM yang dapat menghapus prospek.");
  }

  const { id } = await context.params;
  const existing = await prisma.clientLead.findUnique({ where: { id } });
  if (!existing || existing.deletedAt) {
    return NextResponse.json({ error: "Prospek klien tidak ditemukan." }, { status: 404 });
  }

  await prisma.clientLead.update({
    where: { id },
    data: {
      deletedAt: new Date(),
      deletedById: session.user.id,
    },
  });
  return NextResponse.json({ ok: true, trashed: true });
}
