import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveSession, unauthorizedResponse } from "@/lib/rbac";

export const dynamic = "force-dynamic";

/** Sinyal perubahan AI Academy CMS; aman bila tabel academy belum dibuat (sebelum db push). */
async function academySignature(): Promise<string> {
  try {
    const agg = { _count: { _all: true }, _max: { updatedAt: true } } as const;
    const [p, pr, v] = await Promise.all([
      prisma.academyParticipant.aggregate(agg),
      prisma.academyPrompt.aggregate(agg),
      prisma.academyVideo.aggregate(agg),
    ]);
    return [p, pr, v].map((x) => `${x._count._all}:${x._max.updatedAt?.getTime() ?? 0}`).join(",");
  } catch {
    return "na";
  }
}

/** Sinyal perubahan CMS Artikel; aman bila tabel belum dibuat. */
async function articleSignature(): Promise<string> {
  try {
    const agg = await prisma.article.aggregate({ _count: { _all: true }, _max: { updatedAt: true } });
    return `${agg._count._all}:${agg._max.updatedAt?.getTime() ?? 0}`;
  } catch {
    return "na";
  }
}

export async function GET() {
  const session = await getActiveSession();
  if (!session) return unauthorizedResponse();

  const [taskAgg, leadAgg, financeGroups, mediaAgg, sprints, users, academySig, articleSig, ledgerAgg, memberSubAgg, meetingAgg] = await Promise.all([
    prisma.task.aggregate({
      _count: { _all: true },
      _max: { updatedAt: true, deletedAt: true },
    }),
    prisma.clientLead.aggregate({
      _count: { _all: true },
      _max: { updatedAt: true, deletedAt: true },
    }),
    prisma.financeRecord.groupBy({
      by: ["status"],
      _count: { _all: true },
      _max: { createdAt: true, reviewedAt: true },
    }),
    prisma.mediaMetric.aggregate({
      _count: { _all: true },
      _max: { createdAt: true },
    }),
    prisma.weeklySprint.findMany({
      orderBy: { id: "asc" },
      select: {
        id: true,
        title: true,
        isAcademicFreeze: true,
        monevNotes: true,
      },
    }),
    prisma.user.findMany({
      orderBy: { id: "asc" },
      select: {
        id: true,
        role: true,
        division: true,
        email: true,
        isActive: true,
      },
    }),
    academySignature(),
    articleSignature(),
    // Pembukuan (Single Source of Truth): posting Maker-Checker & edit CFO ikut menyegarkan Laporan Keuangan.
    prisma.financeTransaction
      .aggregate({ _count: { _all: true }, _max: { updatedAt: true } })
      .catch(() => null),
    // Status pribadi tugas Seluruh Tim: tidak selalu mengubah Task.updatedAt (mis. persetujuan anggota kedua).
    prisma.taskMemberSubmission.aggregate({ _count: { _all: true }, _max: { updatedAt: true } }),
    // Rencana & notulensi Monev: titik Monev di Kalender Beranda ikut segar di perangkat lain.
    prisma.monevMeetingNote.aggregate({ _count: { _all: true }, _max: { updatedAt: true } }),
  ]);

  const finSig = financeGroups
    .map((g) => `${g.status}:${g._count._all}:${g._max.createdAt?.getTime() ?? 0}:${g._max.reviewedAt?.getTime() ?? 0}`)
    .sort()
    .join(",");

  const sprintSig = sprints
    .map((s) => `${s.id}:${s.isAcademicFreeze ? 1 : 0}:${s.title}:${s.monevNotes?.length ?? 0}`)
    .join(",");

  const userSig = users
    .map((u) => `${u.id}:${u.role}:${u.division}:${u.email ? 1 : 0}:${u.isActive ? 1 : 0}`)
    .join(",");

  const version = [
    `t:${taskAgg._count._all}:${taskAgg._max.updatedAt?.getTime() ?? 0}:${taskAgg._max.deletedAt?.getTime() ?? 0}`,
    `tm:${memberSubAgg._count._all}:${memberSubAgg._max.updatedAt?.getTime() ?? 0}`,
    `mm:${meetingAgg._count._all}:${meetingAgg._max.updatedAt?.getTime() ?? 0}`,
    `l:${leadAgg._count._all}:${leadAgg._max.updatedAt?.getTime() ?? 0}:${leadAgg._max.deletedAt?.getTime() ?? 0}`,
    `f:${finSig}`,
    `fl:${ledgerAgg?._count._all ?? 0}:${ledgerAgg?._max.updatedAt?.getTime() ?? 0}`,
    `m:${mediaAgg._count._all}:${mediaAgg._max.createdAt?.getTime() ?? 0}`,
    `s:${sprintSig}`,
    `u:${userSig}`,
    `a:${academySig}`,
    `ar:${articleSig}`,
  ].join("|");

  return NextResponse.json(
    { version },
    {
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    }
  );
}
