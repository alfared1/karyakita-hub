import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveSession, unauthorizedResponse } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getActiveSession();
  if (!session) return unauthorizedResponse();

  const [taskAgg, leadAgg, financeGroups, mediaAgg, sprints, users] = await Promise.all([
    prisma.task.aggregate({
      _count: { _all: true },
      _max: { updatedAt: true, deletedAt: true },
    }),
    prisma.clientLead.aggregate({
      _count: { _all: true },
      _max: { updatedAt: true, deletedAt: true },
    }),
    prisma.financeRecord.groupBy({
      by: ["status"],
      _count: { _all: true },
      _max: { createdAt: true },
    }),
    prisma.mediaMetric.aggregate({
      _count: { _all: true },
      _max: { createdAt: true },
    }),
    prisma.weeklySprint.findMany({
      orderBy: { id: "asc" },
      select: {
        id: true,
        title: true,
        isAcademicFreeze: true,
        monevNotes: true,
      },
    }),
    prisma.user.findMany({
      orderBy: { id: "asc" },
      select: {
        id: true,
        role: true,
        division: true,
        email: true,
        isActive: true,
      },
    }),
  ]);

  const finSig = financeGroups
    .map((g) => `${g.status}:${g._count._all}:${g._max.createdAt?.getTime() ?? 0}`)
    .sort()
    .join(",");

  const sprintSig = sprints
    .map((s) => `${s.id}:${s.isAcademicFreeze ? 1 : 0}:${s.title}:${s.monevNotes?.length ?? 0}`)
    .join(",");

  const userSig = users
    .map((u) => `${u.id}:${u.role}:${u.division}:${u.email ? 1 : 0}:${u.isActive ? 1 : 0}`)
    .join(",");

  const version = [
    `t:${taskAgg._count._all}:${taskAgg._max.updatedAt?.getTime() ?? 0}:${taskAgg._max.deletedAt?.getTime() ?? 0}`,
    `l:${leadAgg._count._all}:${leadAgg._max.updatedAt?.getTime() ?? 0}:${leadAgg._max.deletedAt?.getTime() ?? 0}`,
    `f:${finSig}`,
    `m:${mediaAgg._count._all}:${mediaAgg._max.createdAt?.getTime() ?? 0}`,
    `s:${sprintSig}`,
    `u:${userSig}`,
  ].join("|");

  return NextResponse.json(
    { version },
    {
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    }
  );
}
