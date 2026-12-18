import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveSession, unauthorizedResponse } from "@/lib/rbac";

export async function GET() {
  const session = await getActiveSession();
  if (!session) return unauthorizedResponse();

  const users = await prisma.user.findMany({
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      name: true,
      fullName: true,
      email: true,
      role: true,
      division: true,
      avatarColor: true,
      isActive: true,
      createdAt: true,
      _count: {
        select: {
          tasks: { where: { deletedAt: null } },
          assignedLeads: { where: { deletedAt: null } },
        },
      },
    },
  });

  return NextResponse.json({ users });
}
