import { NextRequest, NextResponse } from "next/server";
import { LeadStage } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getActiveSession, unauthorizedResponse } from "@/lib/rbac";
import { createLeadSchema } from "@/lib/validators";

export async function GET(req: NextRequest) {
  const session = await getActiveSession();
  if (!session) return unauthorizedResponse();

  const stageParam = req.nextUrl.searchParams.get("stage") as LeadStage | null;

  const leads = await prisma.clientLead.findMany({
    where: {
      deletedAt: null,
      ...(stageParam && Object.values(LeadStage).includes(stageParam)
        ? { stage: stageParam }
        : {}),
    },
    orderBy: [{ updatedAt: "desc" }],
    include: {
      pic: {
        select: { id: true, name: true, fullName: true, division: true, avatarColor: true },
      },
    },
  });

  return NextResponse.json({ leads });
}

export async function POST(req: NextRequest) {
  const session = await getActiveSession();
  if (!session) return unauthorizedResponse();

  const body = await req.json().catch(() => null);
  const parsed = createLeadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message ?? "Data prospek klien tidak valid.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  const lead = await prisma.clientLead.create({
    data: {
      businessName: parsed.data.businessName,
      category: parsed.data.category,
      contactChannel: parsed.data.contactChannel?.trim() || null,
      contactName: parsed.data.contactName?.trim() || null,
      leadSource: parsed.data.leadSource?.trim() || null,
      contactAddress: parsed.data.contactAddress?.trim() || null,
      createdById: session.user.id,
      createdByName: session.user.name ?? null,
      demoUrl: parsed.data.demoUrl?.trim() || null,
      stage: parsed.data.stage,
      picId: parsed.data.picId,
      notes: parsed.data.notes?.trim() || null,
      nextFollowUp: parsed.data.nextFollowUp ? new Date(parsed.data.nextFollowUp) : null,
    },
    include: {
      pic: {
        select: { id: true, name: true, fullName: true, division: true, avatarColor: true },
      },
    },
  });

  return NextResponse.json({ lead }, { status: 201 });
}
