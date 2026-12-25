import React from "react";
import { LeadStage } from "@prisma/client";
import { ACTIVE_ONLY } from "@/lib/finance-server";
import { summarize } from "@/lib/finance-ledger";
import { AppShell } from "@/components/shared/app-shell";
import { MonevClient } from "@/components/monev/monev-client";
import { prisma } from "@/lib/prisma";
import { listMeetingMembers, serializeMeeting } from "@/lib/monev-meeting-server";
import { requirePageContext } from "@/lib/server-shell";

export const dynamic = "force-dynamic";

export default async function MonevPage({ searchParams }: { searchParams: Promise<{ tab?: string; meetingId?: string; completeId?: string }> }) {
  const sp = await searchParams;
  const { user, activeSprint, sprints: shellSprints, teamMembers, trashCount, financePendingCount } = await requirePageContext();

  const [sprints, ledgerRows, leads, meetingRows, meetingMembers] = await Promise.all([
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
    // Saldo kas dari Pembukuan aktif (Single Source of Truth), sama dengan Laporan Keuangan
    prisma.financeTransaction.findMany({
      where: { status: { not: "DIBATALKAN" }, ...ACTIVE_ONLY },
      select: { month: true, type: true, category: true, amountIdr: true, status: true },
    }),
    prisma.clientLead.findMany({
      where: { deletedAt: null },
      select: { stage: true },
    }),
    prisma.monevMeetingNote.findMany({ orderBy: { meetingDate: "desc" }, take: 200 }),
    listMeetingMembers(),
  ]);

  const netCashBalance = summarize(ledgerRows).cash;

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
      trashCount={trashCount} financePendingCount={financePendingCount}
    >
      <MonevClient
        initialSprints={serializedSprints}
        netCashBalance={netCashBalance}
        dealCount={dealCount}
        activeLeadsCount={activeLeadsCount}
        currentUserRole={user.role}
        meetings={meetingRows.map(serializeMeeting)}
        meetingMembers={meetingMembers}
        currentUser={{ id: user.id, role: user.role, name: user.name }}
        initialTab={sp.tab === "meeting" || sp.completeId ? "meeting" : "laporan"}
        initialMeetingId={sp.meetingId ?? null}
        initialCompleteId={sp.completeId ?? null}
      />
    </AppShell>
  );
}
