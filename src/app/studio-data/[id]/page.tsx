import React from "react";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/shared/app-shell";
import { StudioWorkspace } from "@/components/studio-data/studio-workspace";
import { StudioArchivedBanner, StudioTrashedState } from "@/components/studio-data/studio-lifecycle-ui";
import { prisma } from "@/lib/prisma";
import { requirePageContext } from "@/lib/server-shell";
import { canEditStudioData, canManageStudioReport } from "@/lib/studio-access";
import { financeBoundIds } from "@/lib/studio-lifecycle";
import { getStudioReport } from "@/lib/studio-reports";
import { getRemainingTrashDays } from "@/lib/trash-retention-shared";

export const dynamic = "force-dynamic";

export default async function StudioReportPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ mode?: string }> }) {
  const [{ id }, { mode }] = await Promise.all([params, searchParams]);
  const { user, activeSprint, sprints, teamMembers, trashCount, financePendingCount } = await requirePageContext();
  const state = await prisma.biReport.findUnique({ where: { id }, select: { id: true, title: true, authorId: true, deletedAt: true, archivedAt: true } });
  if (!state) notFound();
  const financeBound = (await financeBoundIds([id])).has(id);
  const canManage = canManageStudioReport(user, { authorId: state.authorId, financeBound });
  const shell = { user, activeSprint, sprints, teamMembers, trashCount, financePendingCount };

  // Di Sampah: tampilkan status informatif (bukan 404/500) bagi yang berwenang mengelola.
  if (state.deletedAt) {
    if (!canManage) notFound();
    return (
      <AppShell {...shell}>
        <StudioTrashedState id={state.id} title={state.title} daysLeft={getRemainingTrashDays(state.deletedAt.toISOString())} canRestore={canManage} />
      </AppShell>
    );
  }

  const report = await getStudioReport(id);
  if (!report) notFound();
  const archived = !!state.archivedAt;
  // Arsip = mode baca saja untuk semua orang sampai dikeluarkan dari Arsip.
  const canEdit = !archived && canEditStudioData(user);
  return (
    <AppShell {...shell}>
      {archived && <StudioArchivedBanner id={report.id} canUnarchive={canManage} />}
      <StudioWorkspace key={report.id} initialReport={report} canEdit={canEdit} initialMode={canEdit && mode === "edit" ? "edit" : "view"} />
    </AppShell>
  );
}
