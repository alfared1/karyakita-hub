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
        email: true,
        role: true,
        division: true,
        avatarColor: true,
        hasCompletedOnboarding: true,
      },
    }),
    prisma.task.count({ where: { deletedAt: { not: null } } }),
    prisma.clientLead.count({ where: { deletedAt: { not: null } } }),
  ]);

  const matchedUser =
    teamMembers.find((m) => m.id === session.user.id) ??
    teamMembers.find(
      (m) =>
        m.email &&
        m.email.toLowerCase() === session.user.email.trim().toLowerCase()
    );

  if (!matchedUser) {
    redirect("/api/auth/signout?callbackUrl=/login");
  }

  const activeSprint = sprints[0] ?? null;

  return {
    user: {
      ...session.user,
      id: matchedUser.id,
      claimed: true,
      name: matchedUser.name,
      fullName: matchedUser.fullName,
      role: matchedUser.role,
      division: matchedUser.division,
      avatarColor: matchedUser.avatarColor,
      hasCompletedOnboarding: matchedUser.hasCompletedOnboarding,
    },
    activeSprint,
    sprints: sprints.map((s) => ({ id: s.id, title: s.title })),
    teamMembers: teamMembers.map((m) => ({
      id: m.id,
      name: m.name,
      fullName: m.fullName,
      division: m.division,
      avatarColor: m.avatarColor,
    })),
    trashCount: trashedTaskCount + trashedLeadCount,
  };
}
