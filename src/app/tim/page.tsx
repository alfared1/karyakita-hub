import React from "react";
import { Role, TaskStatus } from "@prisma/client";
import { AppShell } from "@/components/shared/app-shell";
import { TeamClient } from "@/components/tim/team-client";
import { prisma } from "@/lib/prisma";
import { requirePageContext } from "@/lib/server-shell";
import { isArticleOnboardingDone } from "@/lib/onboarding";
import { listTeamAudit } from "@/lib/team-admin";

export const dynamic = "force-dynamic";

export default async function TimPage() {
  const { user, activeSprint, sprints, teamMembers, trashCount, financePendingCount } = await requirePageContext();

  const users = await prisma.user.findMany({
    orderBy: { createdAt: "asc" },
    include: {
      tasks: {
        where: { deletedAt: null },
        select: { status: true },
      },
      _count: {
        select: {
          assignedLeads: { where: { deletedAt: null } },
        },
      },
    },
  });

  const rows = users.map((u) => ({
    id: u.id,
    name: u.name,
    fullName: u.fullName,
    email: u.email,
    role: u.role,
    division: u.division,
    avatarColor: u.avatarColor,
    isActive: u.isActive,
    isCoFounder: u.isCoFounder,
    title: u.title,
    unit: u.unit,
    activeTaskCount: u.tasks.filter((t) => t.status !== TaskStatus.DONE).length,
    doneTaskCount: u.tasks.filter((t) => t.status === TaskStatus.DONE).length,
    leadCount: u._count.assignedLeads,
    // Status panduan editor artikel hanya dikirim ke SUPER_ADMIN.
    articleOnboardingDone: user.role === Role.SUPER_ADMIN ? isArticleOnboardingDone(u) : null,
  }));

  // Panel keamanan sesi hanya untuk SUPER_ADMIN — 20 aktivitas autentikasi terakhir.
  const auditLogs =
    user.role === Role.SUPER_ADMIN
      ? await prisma.authAuditLog.findMany({
          orderBy: { createdAt: "desc" },
          take: 20,
          select: {
            id: true,
            userId: true,
            email: true,
            event: true,
            userAgent: true,
            createdAt: true,
          },
        })
      : [];
  const teamAudit = user.role === Role.SUPER_ADMIN ? await listTeamAudit() : [];

  return (
    <AppShell
      user={user}
      activeSprint={activeSprint}
      sprints={sprints}
      teamMembers={teamMembers}
      trashCount={trashCount} financePendingCount={financePendingCount}
    >
      <div className="space-y-5">
        <div>
          <h2 className="font-heading text-[22px] font-bold tracking-[-0.02em] text-[#1D1D1F]">
            Program Kerja Tim
          </h2>
          <p className="mt-1 text-[14px] text-[#6E6E73]">
            Pantau rasio penyelesaian tugas dan pembagian peran 7 Co-Founder serta anggota tim KaryaKita.
          </p>
        </div>

        <TeamClient
          initialUsers={rows}
          currentUserRole={user.role}
          currentUserId={user.id}
          initialTeamAudit={teamAudit}
          initialAuditLogs={auditLogs.map((l) => ({ ...l, createdAt: l.createdAt.toISOString() }))}
        />
      </div>
    </AppShell>
  );
}
