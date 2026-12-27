import { NextResponse, type NextRequest } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getActiveSession, unauthorizedResponse } from "@/lib/rbac";
import { LEAD_STAGE_META, TASK_STATUS_META } from "@/lib/constants";
import { canEditStudioData } from "@/lib/studio-access";
import { sheetVisibleWhere } from "@/lib/sheet-server";
import { canMakeSyirkah, canViewSyirkah } from "@/lib/syirkah-server";
import { sheetDivisionLabel } from "@/lib/sheet-access";
import { ARTICLE_CATEGORIES } from "@/lib/articles";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" };
const TAKE = 4;

export type CommandEntityType = "task" | "lead" | "report" | "sheet" | "article" | "syirkah";

export interface CommandEntity {
  type: CommandEntityType;
  id: string;
  title: string;
  subtitle: string;
  href: string;
  badge: string | null;
}

const fmtDate = (d: Date | null | undefined) =>
  d ? new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", timeZone: "Asia/Jakarta" }).format(d) : null;

const ARTICLE_STATUS: Record<string, string> = { DRAFT: "Draf", READY: "Siap Terbit", SCHEDULED: "Terjadwal", PUBLISHED: "Terbit" };
const SYIRKAH_STATUS: Record<string, string> = {
  DRAFT: "Draf",
  PENDING_APPROVAL: "Menunggu CEO",
  APPROVED_LOCKED: "Terkunci",
  DISBURSED: "Dicairkan",
};

/**
 * Pencarian terpadu Command Bar: Tugas, Prospek, Laporan Studio Data, Lembar Kerja, Artikel, dan proyek Syirkah.
 * Hanya entitas yang boleh dibuka peran pengguna; item di Sampah (deletedAt) maupun Arsip dikecualikan.
 */
export async function GET(req: NextRequest) {
  const session = await getActiveSession();
  if (!session?.user?.id) return unauthorizedResponse();
  const viewer = await prisma.user.findFirst({ where: { id: session.user.id, isActive: true }, select: { id: true, name: true, role: true, isCoFounder: true } });
  if (!viewer) return unauthorizedResponse();

  const q = (req.nextUrl.searchParams.get("q") ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
  if (q.length < 2) return NextResponse.json({ results: [] as CommandEntity[] }, { headers: NO_STORE });
  const has = { contains: q, mode: "insensitive" as const };

  const studioWhere: Prisma.BiReportWhereInput = {
    deletedAt: null,
    archivedAt: null,
    ...(canEditStudioData(viewer) ? {} : { isPublished: true }),
    OR: [{ title: has }, { description: has }],
  };
  const syirkahWhere: Prisma.ProfitShareRecordWhereInput = {
    deletedAt: null,
    ...(canMakeSyirkah(viewer.role) ? {} : { status: { in: ["APPROVED_LOCKED", "DISBURSED"] } }),
    OR: [{ title: has }, { clientName: has }],
  };

  const [tasks, leads, reports, sheets, articles, syirkah] = await Promise.all([
    prisma.task.findMany({
      where: { deletedAt: null, OR: [{ title: has }, { description: has }] },
      take: TAKE,
      orderBy: { updatedAt: "desc" },
      select: { id: true, title: true, status: true, dueDate: true, assignScope: true, assignee: { select: { name: true } } },
    }),
    prisma.clientLead.findMany({
      where: { deletedAt: null, OR: [{ businessName: has }, { category: has }] },
      take: TAKE,
      orderBy: { updatedAt: "desc" },
      select: { id: true, businessName: true, category: true, stage: true },
    }),
    prisma.biReport.findMany({ where: studioWhere, take: TAKE, orderBy: { updatedAt: "desc" }, select: { id: true, title: true, author: { select: { name: true } } } }),
    prisma.sheetWorkbook.findMany({
      where: { AND: [{ deletedAt: null, archivedAt: null }, sheetVisibleWhere(viewer), { OR: [{ title: has }, { description: has }] }] },
      take: TAKE,
      orderBy: { updatedAt: "desc" },
      select: { id: true, title: true, division: true },
    }),
    prisma.article.findMany({ where: { OR: [{ title: has }, { excerpt: has }] }, take: TAKE, orderBy: { updatedAt: "desc" }, select: { id: true, title: true, status: true, category: true } }),
    canViewSyirkah(viewer)
      ? prisma.profitShareRecord.findMany({ where: syirkahWhere, take: TAKE, orderBy: { createdAt: "desc" }, select: { id: true, title: true, clientName: true, status: true } })
      : Promise.resolve([]),
  ]);

  const results: CommandEntity[] = [
    ...tasks.map((t) => ({
      type: "task" as const,
      id: t.id,
      title: t.title,
      subtitle: [t.assignScope === "ALL_TEAM" ? "Seluruh Tim" : t.assignee?.name ?? "Tanpa PIC", fmtDate(t.dueDate) ? `tenggat ${fmtDate(t.dueDate)}` : null].filter(Boolean).join(" · "),
      href: `/tugas?taskId=${encodeURIComponent(t.id)}`,
      badge: TASK_STATUS_META[t.status]?.label ?? null,
    })),
    ...syirkah.map((r) => ({
      type: "syirkah" as const,
      id: r.id,
      title: r.title,
      subtitle: `Proyek Syirkah · ${r.clientName}`,
      href: "/bagi-hasil?tab=ledger",
      badge: SYIRKAH_STATUS[r.status] ?? null,
    })),
    ...leads.map((l) => ({
      type: "lead" as const,
      id: l.id,
      title: l.businessName,
      subtitle: `Prospek · ${l.category}`,
      href: `/klien?leadId=${encodeURIComponent(l.id)}`,
      badge: LEAD_STAGE_META[l.stage]?.label ?? null,
    })),
    ...reports.map((r) => ({ type: "report" as const, id: r.id, title: r.title, subtitle: `Studio Data · ${r.author.name}`, href: `/studio-data/${encodeURIComponent(r.id)}`, badge: null })),
    ...sheets.map((s) => ({ type: "sheet" as const, id: s.id, title: s.title, subtitle: `Lembar Kerja · ${sheetDivisionLabel(s.division)}`, href: `/lembar-kerja/${encodeURIComponent(s.id)}`, badge: null })),
    ...articles.map((a) => ({
      type: "article" as const,
      id: a.id,
      title: a.title,
      subtitle: `Artikel · ${ARTICLE_CATEGORIES.find((c) => c.value === a.category)?.label ?? "Artikel"}`,
      href: `/articles/${encodeURIComponent(a.id)}`,
      badge: ARTICLE_STATUS[a.status] ?? null,
    })),
  ];

  return NextResponse.json({ results }, { headers: NO_STORE });
}
