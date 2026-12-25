import React from "react";
import { AppShell } from "@/components/shared/app-shell";
import { TaskBoardClient } from "@/components/tugas/task-board-client";
import { prisma } from "@/lib/prisma";
import { requirePageContext } from "@/lib/server-shell";
import { backfillLegacyTeamSubmissions } from "@/lib/task-server";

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
  // Tugas Seluruh Tim lama: hasil di kolom tugas dipetakan ke baris anggota pengumpulnya (sekali, idempoten).
  await backfillLegacyTeamSubmissions();

  const [sprints, memberRows, tasks] = await Promise.all([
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
        email: true,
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
        memberSubmissions: { orderBy: [{ submittedAt: "desc" }, { createdAt: "asc" }] },
      },
    }),
  ]);
  // Email tidak dikirim ke klien; cukup penanda sudah/belum klaim akun (untuk progres Seluruh Tim).
  const members = memberRows.map(({ email, ...m }) => ({ ...m, claimed: Boolean(email) }));

  const serializedTasks = tasks.map((t) => ({
    ...t,
    dueDate: t.dueDate.toISOString(),
    submittedAt: t.submittedAt ? t.submittedAt.toISOString() : null,
    reviewedAt: t.reviewedAt ? t.reviewedAt.toISOString() : null,
    blockedAt: t.blockedAt ? t.blockedAt.toISOString() : null,
    revisionRequestedAt: t.revisionRequestedAt ? t.revisionRequestedAt.toISOString() : null,
    memberSubmissions: t.memberSubmissions.map((m) => ({
      ...m,
      submittedAt: m.submittedAt ? m.submittedAt.toISOString() : null,
      reviewedAt: m.reviewedAt ? m.reviewedAt.toISOString() : null,
      revisionRequestedAt: m.revisionRequestedAt ? m.revisionRequestedAt.toISOString() : null,
      createdAt: m.createdAt.toISOString(),
      updatedAt: m.updatedAt.toISOString(),
    })),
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
            Pilih tugas untuk melihat arahan, mengunggah bukti pengerjaan, memperbarui status, dan meninjau hasil tim.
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
