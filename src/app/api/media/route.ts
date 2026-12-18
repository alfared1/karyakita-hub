import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveSession, unauthorizedResponse } from "@/lib/rbac";
import { createMediaMetricSchema } from "@/lib/validators";

export async function GET(req: NextRequest) {
  const session = await getActiveSession();
  if (!session) return unauthorizedResponse();

  const sprintId = req.nextUrl.searchParams.get("sprintId") || undefined;

  const metrics = await prisma.mediaMetric.findMany({
    where: sprintId ? { sprintId } : undefined,
    orderBy: { createdAt: "desc" },
    include: {
      recordedBy: {
        select: { id: true, name: true, fullName: true, division: true, avatarColor: true },
      },
      sprint: {
        select: { id: true, title: true },
      },
    },
  });

  return NextResponse.json({ metrics });
}

export async function POST(req: NextRequest) {
  const session = await getActiveSession();
  if (!session) return unauthorizedResponse();

  const body = await req.json().catch(() => null);
  const parsed = createMediaMetricSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message ?? "Data metrik media tidak valid.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  const metric = await prisma.mediaMetric.create({
    data: {
      sprintId: parsed.data.sprintId,
      channel: parsed.data.channel,
      title: parsed.data.title,
      url: parsed.data.url?.trim() || null,
      viewsCount: parsed.data.viewsCount,
      proofImageUrl: parsed.data.proofImageUrl?.trim() || null,
      status: parsed.data.status,
      note: parsed.data.note?.trim() || null,
      recordedById: session.user.id,
    },
    include: {
      recordedBy: {
        select: { id: true, name: true, fullName: true, division: true, avatarColor: true },
      },
      sprint: {
        select: { id: true, title: true },
      },
    },
  });

  return NextResponse.json({ metric }, { status: 201 });
}
