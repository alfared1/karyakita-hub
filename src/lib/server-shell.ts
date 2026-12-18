import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

export async function requirePageContext() {
  const session = await auth();
  if (!session?.user?.email) {
    redirect("/login");
  }
  if (!session.user.claimed || !session.user.id) {
    redirect("/onboarding");
  }

  const [sprints, teamMembers, trashedTaskCount, trashedLeadCount] = await Promise.all([
    prisma.weeklySprint.findMany({
      orderBy: { startDate: "desc" },
      select: {
        id: true,
        title: true,
        startDate: true,
        endDate: true,
        isAcademicFreeze: true,
        monevNotes: true,
      },
    }),
    prisma.user.findMany({
      where: { isActive: true },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        name: true,
        fullName: true,
        division: true,
        avatarColor: true,
      },
    }),
    prisma.task.count({ where: { deletedAt: { not: null } } }),
    prisma.clientLead.count({ where: { deletedAt: { not: null } } }),
  ]);

  const activeSprint = sprints[0] ?? null;

  return {
    user: session.user,
    activeSprint,
    sprints: sprints.map((s) => ({ id: s.id, title: s.title })),
    teamMembers,
    trashCount: trashedTaskCount + trashedLeadCount,
  };
}
