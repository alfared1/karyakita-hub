import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { getWorkbookPermission } from "@/lib/sheet-access";
import { guardSheet, json } from "@/lib/sheet-server";

export const dynamic = "force-dynamic";

const WINDOW_MS = 25_000;

/**
 * Detak kehadiran: tiap 3 detik saat tab browser aktif (dijeda saat tidak terlihat).
 * Simpan tab & sel aktif, kembalikan rekan yang aktif 25 detik terakhir + versi workbook
 * (klien memuat perubahan rekan bila versinya bertambah).
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const g = await guardSheet();
  if (!g.ok) return g.response;
  const { id } = await params;
  const body = (await req.json().catch(() => ({}))) as { activeCell?: unknown; activeTabId?: unknown };
  const activeCell = typeof body.activeCell === "string" && /^[A-Z]{1,3}\d{1,5}$/.test(body.activeCell) ? body.activeCell : null;
  const activeTabId = typeof body.activeTabId === "string" && /^[A-Za-z0-9_-]{6,40}$/.test(body.activeTabId) ? body.activeTabId : null;
  const wb = await prisma.sheetWorkbook.findUnique({ where: { id }, select: { ownerId: true, accessMode: true, allowedRoles: true, deletedAt: true, version: true } });
  if (!wb || wb.deletedAt) return json({ error: "Lembar Kerja tidak ditemukan." }, 404);
  if (getWorkbookPermission(g.user, wb) === "NONE") return json({ error: "Lembar Kerja ini terbatas untuk role tertentu." }, 403);
  const now = new Date();
  await prisma.sheetPresence.upsert({
    where: { workbookId_userId: { workbookId: id, userId: g.user.id } },
    create: { workbookId: id, userId: g.user.id, activeCell, activeTabId, lastSeenAt: now },
    update: { activeCell, activeTabId, lastSeenAt: now },
  });
  const others = await prisma.sheetPresence.findMany({
    where: { workbookId: id, userId: { not: g.user.id }, lastSeenAt: { gte: new Date(now.getTime() - WINDOW_MS) } },
    orderBy: { lastSeenAt: "desc" },
    take: 12,
    select: { activeCell: true, activeTabId: true, lastSeenAt: true, user: { select: { id: true, name: true, avatarColor: true } } },
  });
  const stamp = await prisma.sheetCellComment.aggregate({ where: { workbookId: id }, _count: { _all: true }, _max: { updatedAt: true } });
  return json({
    version: wb.version,
    commentStamp: `${stamp._count._all}:${stamp._max.updatedAt?.getTime() ?? 0}`,
    viewers: others.map((p) => ({ id: p.user.id, name: p.user.name, avatarColor: p.user.avatarColor, activeCell: p.activeCell, activeTabId: p.activeTabId, lastSeenAt: p.lastSeenAt.toISOString() })),
  });
}
