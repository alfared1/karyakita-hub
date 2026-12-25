import React from "react";
import { AppShell } from "@/components/shared/app-shell";
import { TaskBoardClient } from "@/components/tugas/task-board-client";
import { prisma } from "@/lib/prisma";
import { requirePageContext } from "@/lib/server-shell";

export const dynamic = "force-dynamic";

interface TugasPageProps {
  searchParams: Promise<{
    taskId?: string;
    assigneeId?: string;
    mine?: string;
    new?: string;
    tab?: string;
  }>;
}

export default async function TugasPage({ searchParams }: TugasPageProps) {
  const { user, activeSprint, sprints: shellSprints, teamMembers, trashCount, financePendingCount } = await requirePageContext();
  const params = await searchParams;

  const [sprints, members, tasks] = await Promise.all([
    prisma.weeklySprint.findMany({
      orderBy: { startDate: "desc" },
      select: { id: true, title: true, isAcademicFreeze: true },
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
    prisma.task.findMany({
      where: { deletedAt: null },
      orderBy: [{ dueDate: "asc" }, { createdAt: "desc" }],
      include: {
        assignee: {
          select: {
            id: true,
            name: true,
            fullName: true,
            division: true,
            avatarColor: true,
          },
        },
        reviewedBy: {
          select: { id: true, name: true, fullName: true },
        },
        sprint: {
          select: { id: true, title: true, isAcademicFreeze: true },
        },
      },
    }),
  ]);

  const serializedTasks = tasks.map((t) => ({
    ...t,
    dueDate: t.dueDate.toISOString(),
    submittedAt: t.submittedAt ? t.submittedAt.toISOString() : null,
    reviewedAt: t.reviewedAt ? t.reviewedAt.toISOString() : null,
    blockedAt: t.blockedAt ? t.blockedAt.toISOString() : null,
    revisionRequestedAt: t.revisionRequestedAt ? t.revisionRequestedAt.toISOString() : null,
  }));

  return (
    <AppShell
      user={user}
      activeSprint={activeSprint}
      sprints={shellSprints}
      teamMembers={teamMembers}
      trashCount={trashCount} financePendingCount={financePendingCount}
    >
      <div className="space-y-5">
        <div>
          <h2 className="font-heading text-[22px] font-bold tracking-[-0.02em] text-[#1D1D1F]">
            Papan Tugas Mingguan
          </h2>
          <p className="mt-1 text-[14px] text-[#6E6E73]">
            Pilih tugas untuk menempel Link Google Drive dan memperbarui status progres secara langsung.
          </p>
        </div>

        <TaskBoardClient
          initialTasks={serializedTasks}
          sprints={sprints}
          members={members}
          currentUser={{ id: user.id, role: user.role }}
          initialTaskId={params.taskId}
          initialAssigneeId={params.assigneeId}
          initialMine={params.mine === "1"}
          initialReview={params.tab === "review"}
          initialCreateOpen={params.new === "1"}
        />
      </div>
    </AppShell>
  );
}
