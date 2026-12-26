import React from "react";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/shared/app-shell";
import { SheetEditor } from "@/components/lembar-kerja/sheet-editor";
import { StudioArchivedBanner, StudioTrashedState } from "@/components/studio-data/studio-lifecycle-ui";
import { prisma } from "@/lib/prisma";
import { requirePageContext } from "@/lib/server-shell";
import { canManageWorkbook, canUseFinanceSheetTemplate, getWorkbookPermission } from "@/lib/sheet-access";
import { loadWorkbookFor } from "@/lib/sheet-server";
import { getRemainingTrashDays } from "@/lib/trash-retention-shared";

export const dynamic = "force-dynamic";

export default async function LembarKerjaDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user, activeSprint, sprints, teamMembers, trashCount, financePendingCount } = await requirePageContext();
  const shell = { user, activeSprint, sprints, teamMembers, trashCount, financePendingCount };
  const state = await prisma.sheetWorkbook.findUnique({
    where: { id },
    select: { id: true, title: true, ownerId: true, division: true, accessMode: true, allowedRoles: true, deletedAt: true },
  });
  // Workbook Terbatas tidak boleh terungkap keberadaannya ke role lain.
  if (!state || getWorkbookPermission(user, state) === "NONE") notFound();

  if (state.deletedAt) {
    const canManage = canManageWorkbook(user, state);
    if (!canManage) notFound();
    return (
      <AppShell {...shell}>
        <StudioTrashedState id={state.id} title={state.title} daysLeft={getRemainingTrashDays(state.deletedAt.toISOString())} canRestore={canManage} apiBase="/api/lembar-kerja" />
      </AppShell>
    );
  }

  const loaded = await loadWorkbookFor(user, id);
  if (!loaded.ok) notFound();
  const wb = loaded.workbook;
  const coFounders = await prisma.user.findMany({
    where: { isActive: true, isCoFounder: true },
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true, avatarColor: true },
  });
  const members = coFounders.length ? coFounders : teamMembers.map((m) => ({ id: m.id, name: m.name, avatarColor: m.avatarColor }));
  const archived = !!wb.archivedAt;
  return (
    <AppShell {...shell}>
      {archived && <StudioArchivedBanner id={wb.id} canUnarchive={wb.canManage} apiBase="/api/lembar-kerja" />}
      <SheetEditor key={`${wb.id}:${wb.version}:${archived}`} workbook={wb} members={members} readOnlyReason={archived ? "archived" : null} canFinance={canUseFinanceSheetTemplate(user)} currentUserId={user.id} />
    </AppShell>
  );
}
