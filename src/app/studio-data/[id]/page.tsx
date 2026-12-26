import React from "react";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/shared/app-shell";
import { StudioWorkspace } from "@/components/studio-data/studio-workspace";
import { requirePageContext } from "@/lib/server-shell";
import { canEditStudioData } from "@/lib/studio-access";
import { getStudioReport } from "@/lib/studio-reports";

export const dynamic = "force-dynamic";

export default async function StudioReportPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ mode?: string }> }) {
  const [{ id }, { mode }] = await Promise.all([params, searchParams]);
  const { user, activeSprint, sprints, teamMembers, trashCount, financePendingCount } = await requirePageContext();
  const report = await getStudioReport(id);
  if (!report) notFound();
  const canEdit = canEditStudioData(user);
  return (
    <AppShell user={user} activeSprint={activeSprint} sprints={sprints} teamMembers={teamMembers} trashCount={trashCount} financePendingCount={financePendingCount}>
      <StudioWorkspace key={report.id} initialReport={report} canEdit={canEdit} initialMode={canEdit && mode === "edit" ? "edit" : "view"} />
    </AppShell>
  );
}
