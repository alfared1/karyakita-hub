import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveSession, unauthorizedResponse } from "@/lib/rbac";
import { purgeExpiredTrashIfStale } from "@/lib/trash-retention";
import { listStudioBin } from "@/lib/studio-lifecycle";
import { listSheetBin } from "@/lib/sheet-lifecycle";
import type { Role } from "@prisma/client";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getActiveSession();
  if (!session) return unauthorizedResponse();

  await purgeExpiredTrashIfStale();

  const [trashedTasks, trashedLeads] = await Promise.all([
    prisma.task.findMany({
      where: { deletedAt: { not: null } },
      orderBy: { deletedAt: "desc" },
      include: {
        assignee: {
          select: { id: true, name: true, fullName: true, division: true, avatarColor: true },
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
          select: { id: true, name: true, fullName: true, division: true, avatarColor: true },
        },
        deletedBy: {
          select: { id: true, name: true, fullName: true },
        },
      },
    }),
  ]);

  const viewer = { id: session.user.id, role: session.user.role as Role };
  const [studio, studioArchive, sheet, sheetArchive] = await Promise.all([
    listStudioBin(viewer, "trash"),
    listStudioBin(viewer, "archive"),
    listSheetBin(viewer, "trash"),
    listSheetBin(viewer, "archive"),
  ]);

  return NextResponse.json({
    tasks: trashedTasks,
    leads: trashedLeads,
    studio,
    studioArchive,
    sheet,
    sheetArchive,
  });
}
