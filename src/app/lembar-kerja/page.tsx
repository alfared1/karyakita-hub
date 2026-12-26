import React from "react";
import { AppShell } from "@/components/shared/app-shell";
import { SheetListClient, type SheetCardData } from "@/components/lembar-kerja/sheet-list-client";
import { prisma } from "@/lib/prisma";
import { requirePageContext } from "@/lib/server-shell";
import { canManageWorkbook, canUseFinanceSheetTemplate, getWorkbookPermission } from "@/lib/sheet-access";
import { sheetVisibleWhere } from "@/lib/sheet-server";

export const dynamic = "force-dynamic";

export default async function LembarKerjaPage() {
  const { user, activeSprint, sprints, teamMembers, trashCount, financePendingCount } = await requirePageContext();
  const books = await prisma.sheetWorkbook.findMany({
    // Daftar aktif saja: Arsip & Sampah tampil di halaman Sampah & Arsip.
    where: { AND: [{ deletedAt: null, archivedAt: null }, sheetVisibleWhere(user)] },
    orderBy: { updatedAt: "desc" },
    take: 300,
    select: {
      id: true,
      title: true,
      description: true,
      division: true,
      accessMode: true,
      allowedRoles: true,
      ownerId: true,
      updatedAt: true,
      owner: { select: { name: true } },
      _count: { select: { tabs: true } },
    },
  });
  const cards: SheetCardData[] = books
    .filter((b) => getWorkbookPermission(user, b) !== "NONE")
    .map((b) => ({
      id: b.id,
      title: b.title,
      description: b.description,
      division: b.division,
      accessMode: b.accessMode,
      ownerName: b.owner.name,
      updatedAt: b.updatedAt.toISOString(),
      tabCount: b._count.tabs,
      permission: getWorkbookPermission(user, b),
      canManage: canManageWorkbook(user, b),
    }));
  return (
    <AppShell user={user} activeSprint={activeSprint} sprints={sprints} teamMembers={teamMembers} trashCount={trashCount} financePendingCount={financePendingCount}>
      <SheetListClient initialSheets={cards} canUseFinance={canUseFinanceSheetTemplate(user)} />
    </AppShell>
  );
}
