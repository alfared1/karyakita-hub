import React from "react";
import { AppShell } from "@/components/shared/app-shell";
import { TrashClient } from "@/components/sampah/trash-client";
import { prisma } from "@/lib/prisma";
import { requirePageContext } from "@/lib/server-shell";
import { purgeExpiredTrashIfStale } from "@/lib/trash-retention";
import { canPurgeLedger, canWriteLedger } from "@/lib/finance-server";

export const dynamic = "force-dynamic";

export default async function SampahPage() {
  // Hapus otomatis Tugas & Prospek yang lewat 30 hari sebelum daftar dimuat (gagal = diabaikan).
  await purgeExpiredTrashIfStale();

  const { user, activeSprint, sprints, teamMembers, trashCount, financePendingCount } =
    await requirePageContext();

  const [trashedTasks, trashedLeads] = await Promise.all([
    prisma.task.findMany({
      where: { deletedAt: { not: null } },
      orderBy: { deletedAt: "desc" },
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
          select: {
            id: true,
            name: true,
            fullName: true,
            division: true,
            avatarColor: true,
          },
        },
        deletedBy: {
          select: { id: true, name: true, fullName: true },
        },
      },
    }),
  ]);

  const serializedTasks = trashedTasks.map((t) => ({
    id: t.id,
    title: t.title,
    description: t.description,
    status: t.status,
    assigneeId: t.assigneeId,
    deletedAt: t.deletedAt!.toISOString(),
    sprint: t.sprint,
    assignee: t.assignee,
    deletedBy: t.deletedBy,
  }));

  const serializedLeads = trashedLeads.map((l) => ({
    id: l.id,
    businessName: l.businessName,
    category: l.category,
    stage: l.stage,
    picId: l.picId,
    deletedAt: l.deletedAt!.toISOString(),
    pic: l.pic,
    deletedBy: l.deletedBy,
  }));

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
            Sampah &amp; Arsip
          </h2>
          <p className="mt-1 text-[14px] text-[#6E6E73]">
            Item yang dihapus tersimpan di sini agar dapat dipulihkan kembali atau dihapus permanen.
          </p>
        </div>

        <TrashClient
          initialTasks={serializedTasks}
          initialLeads={serializedLeads}
          currentUser={{ id: user.id, role: user.role }}
          canSeeFinance={canWriteLedger(user.role)}
          canPurgeFinance={canPurgeLedger(user.role)}
        />
      </div>
    </AppShell>
  );
}
