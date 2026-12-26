import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveSession, unauthorizedResponse } from "@/lib/rbac";
import { purgeExpiredTrashIfStale } from "@/lib/trash-retention";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getActiveSession();
  if (!session) return unauthorizedResponse();

  await purgeExpiredTrashIfStale();

  const [trashedTasks, trashedLeads] = await Promise.all([
    prisma.task.findMany({
      where: { deletedAt: { not: null } },
      orderBy: { deletedAt: "desc" },
      include: {
        assignee: {
          select: { id: true, name: true, fullName: true, division: true, avatarColor: true },
        },
        sprint: {
          select: { id: true, title: true },
        },
        deletedBy: {
          select: { id: true, name: true, fullName: true },
        },
      },
    }),
    prisma.clientLead.findMany({
      where: { deletedAt: { not: null } },
      orderBy: { deletedAt: "desc" },
      include: {
        pic: {
          select: { id: true, name: true, fullName: true, division: true, avatarColor: true },
        },
        deletedBy: {
          select: { id: true, name: true, fullName: true },
        },
      },
    }),
  ]);

  return NextResponse.json({
    tasks: trashedTasks,
    leads: trashedLeads,
  });
}
