import React from "react";
import { FinanceStatus, FinanceType, LeadStage } from "@prisma/client";
import { AppShell } from "@/components/shared/app-shell";
import { MonevClient } from "@/components/monev/monev-client";
import { prisma } from "@/lib/prisma";
import { requirePageContext } from "@/lib/server-shell";

export const dynamic = "force-dynamic";

export default async function MonevPage() {
  const { user, activeSprint, sprints: shellSprints, teamMembers, trashCount } = await requirePageContext();

  const [sprints, financeRecords, leads] = await Promise.all([
    prisma.weeklySprint.findMany({
      orderBy: { startDate: "desc" },
      include: {
        tasks: {
          where: { deletedAt: null },
          orderBy: { dueDate: "asc" },
          select: {
            id: true,
            title: true,
            status: true,
            assignee: {
              select: { name: true, division: true },
            },
          },
        },
        mediaMetrics: {
          orderBy: { createdAt: "desc" },
          include: {
            recordedBy: {
              select: { id: true, name: true, avatarColor: true },
            },
          },
        },
      },
    }),
    prisma.financeRecord.findMany({
      where: { status: FinanceStatus.APPROVED },
      select: { type: true, amount: true },
    }),
    prisma.clientLead.findMany({
      where: { deletedAt: null },
      select: { stage: true },
    }),
  ]);

  let netCashBalance = 0;
  for (const r of financeRecords) {
    if (r.type === FinanceType.INCOME) netCashBalance += r.amount;
    else netCashBalance -= r.amount;
  }

  const dealCount = leads.filter((l) => l.stage === LeadStage.DEAL).length;
  const activeLeadsCount = leads.filter(
    (l) => l.stage !== LeadStage.DEAL && l.stage !== LeadStage.BATAL
  ).length;

  const serializedSprints = sprints.map((sp) => ({
    ...sp,
    startDate: sp.startDate.toISOString(),
    endDate: sp.endDate.toISOString(),
    mediaMetrics: sp.mediaMetrics.map((m) => ({
      ...m,
      createdAt: m.createdAt.toISOString(),
    })),
  }));

  return (
    <AppShell
      user={user}
      activeSprint={activeSprint}
      sprints={shellSprints}
      teamMembers={teamMembers}
      trashCount={trashCount}
    >
      <MonevClient
        initialSprints={serializedSprints}
        netCashBalance={netCashBalance}
        dealCount={dealCount}
        activeLeadsCount={activeLeadsCount}
        currentUserRole={user.role}
      />
    </AppShell>
  );
}
