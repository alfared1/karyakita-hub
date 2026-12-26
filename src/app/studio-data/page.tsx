import React from "react";
import { AppShell } from "@/components/shared/app-shell";
import { ReportListClient, type ReportCard } from "@/components/studio-data/report-list-client";
import { prisma } from "@/lib/prisma";
import { requirePageContext } from "@/lib/server-shell";
import { canEditStudioData, canManageStudioReport } from "@/lib/studio-access";
import { financeBoundIds } from "@/lib/studio-lifecycle";

export const dynamic = "force-dynamic";

export default async function StudioDataPage() {
  const { user, activeSprint, sprints, teamMembers, trashCount, financePendingCount } = await requirePageContext();
  const canEdit = canEditStudioData(user);
  const reports = await prisma.biReport.findMany({
    // Daftar aktif saja: laporan di Arsip & Sampah tampil di halaman Sampah & Arsip.
    where: { deletedAt: null, archivedAt: null, ...(canEdit ? {} : { isPublished: true }) },
    orderBy: { updatedAt: "desc" },
    select: { id: true, title: true, description: true, updatedAt: true, authorId: true, author: { select: { name: true } }, _count: { select: { pages: true } } },
  });
  const fin = await financeBoundIds(reports.map((r) => r.id));
  const cards: ReportCard[] = reports.map((r) => ({
    id: r.id,
    title: r.title,
    description: r.description,
    updatedAt: r.updatedAt.toISOString(),
    authorName: r.author.name,
    pageCount: r._count.pages,
    canManage: canManageStudioReport(user, { authorId: r.authorId, financeBound: fin.has(r.id) }),
  }));
  return (
    <AppShell user={user} activeSprint={activeSprint} sprints={sprints} teamMembers={teamMembers} trashCount={trashCount} financePendingCount={financePendingCount}>
      <ReportListClient initialReports={cards} canEdit={canEdit} />
    </AppShell>
  );
}
