import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  canToggleAcademicFreeze,
  forbiddenResponse,
  getActiveSession,
  unauthorizedResponse,
} from "@/lib/rbac";
import { createSprintSchema } from "@/lib/validators";

export async function GET() {
  const session = await getActiveSession();
  if (!session) return unauthorizedResponse();

  const sprints = await prisma.weeklySprint.findMany({
    orderBy: { startDate: "desc" },
    include: {
      _count: {
        select: {
          tasks: { where: { deletedAt: null } },
          mediaMetrics: true,
        },
      },
    },
  });

  return NextResponse.json({ sprints });
}

export async function POST(req: NextRequest) {
  const session = await getActiveSession();
  if (!session) return unauthorizedResponse();

  if (!canToggleAcademicFreeze(session.user.role)) {
    return forbiddenResponse("Hanya Super Admin atau Admin Operasional yang dapat membuat sprint baru.");
  }

  const body = await req.json().catch(() => null);
  const parsed = createSprintSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Data sprint tidak valid." },
      { status: 400 }
    );
  }

  const sprint = await prisma.weeklySprint.create({
    data: {
      title: parsed.data.title,
      startDate: new Date(parsed.data.startDate),
      endDate: new Date(parsed.data.endDate),
      isAcademicFreeze: parsed.data.isAcademicFreeze,
      monevNotes: parsed.data.monevNotes ?? null,
    },
  });

  return NextResponse.json({ sprint }, { status: 201 });
}
