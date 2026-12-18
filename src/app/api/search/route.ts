import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveSession, unauthorizedResponse } from "@/lib/rbac";

export async function GET(req: NextRequest) {
  const session = await getActiveSession();
  if (!session) return unauthorizedResponse();

  const q = req.nextUrl.searchParams.get("q")?.trim() ?? "";
  if (q.length < 1) {
    const [recentTasks, recentLeads] = await Promise.all([
      prisma.task.findMany({
        where: { deletedAt: null },
        take: 4,
        orderBy: { updatedAt: "desc" },
        select: {
          id: true,
          title: true,
          status: true,
          assignee: { select: { name: true } },
        },
      }),
      prisma.clientLead.findMany({
        where: { deletedAt: null },
        take: 4,
        orderBy: { updatedAt: "desc" },
        select: {
          id: true,
          businessName: true,
          category: true,
          stage: true,
        },
      }),
    ]);

    return NextResponse.json({ tasks: recentTasks, leads: recentLeads });
  }

  const [tasks, leads] = await Promise.all([
    prisma.task.findMany({
      where: {
        deletedAt: null,
        OR: [
          { title: { contains: q, mode: "insensitive" } },
          { description: { contains: q, mode: "insensitive" } },
        ],
      },
      take: 6,
      orderBy: { updatedAt: "desc" },
      select: {
        id: true,
        title: true,
        status: true,
        assignee: { select: { name: true } },
      },
    }),
    prisma.clientLead.findMany({
      where: {
        deletedAt: null,
        OR: [
          { businessName: { contains: q, mode: "insensitive" } },
          { category: { contains: q, mode: "insensitive" } },
          { notes: { contains: q, mode: "insensitive" } },
        ],
      },
      take: 6,
      orderBy: { updatedAt: "desc" },
      select: {
        id: true,
        businessName: true,
        category: true,
        stage: true,
      },
    }),
  ]);

  return NextResponse.json({ tasks, leads });
}
