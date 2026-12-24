import { Prisma, Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { parseYmd, sprintTitle, weekDayRange, type SprintWeek } from "@/lib/sprint-week";

export const ASSIGN_SCOPES = ["INDIVIDUAL", "ALL_TEAM"] as const;
export type AssignScope = (typeof ASSIGN_SCOPES)[number];
export const ALL_TEAM: AssignScope = "ALL_TEAM";

export const ALL_TEAM_FORBIDDEN = "Hanya CEO / Super Admin yang dapat membuat tugas untuk seluruh tim.";
export const ALL_TEAM_EDIT_FORBIDDEN = "Hanya CEO / Super Admin yang dapat mengubah penugasan tugas seluruh tim.";

/** Tugas Seluruh Tim khusus Super Admin (CEO & CTO). */
export const canAssignAllTeam = (role: Role) => role === Role.SUPER_ADMIN;

/** Tugas milik seorang anggota: ditugaskan langsung ATAU tugas bersama seluruh tim. */
export const visibleToMember = (userId: string): Prisma.TaskWhereInput => ({
  OR: [{ assigneeId: userId }, { assignScope: ALL_TEAM }],
});

export const TASK_INCLUDE = {
  assignee: { select: { id: true, name: true, fullName: true, division: true, avatarColor: true } },
  reviewedBy: { select: { id: true, name: true, fullName: true } },
  sprint: { select: { id: true, title: true, isAcademicFreeze: true } },
} satisfies Prisma.TaskInclude;

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

/**
 * Cari atau buat WeeklySprint "Pekan N · Bln YYYY" untuk bulan tanggal tenggat. Kunci advisory
 * mencegah dua permintaan bersamaan membuat sprint ganda. Rentang disimpan dalam WIB,
 * mengikuti format sprint yang sudah ada (mulai 00:00 WIB, selesai 23:59:59 WIB).
 */
export async function resolveWeeklySprint(dueYmd: string, week: SprintWeek) {
  const d = parseYmd(dueYmd);
  if (!d) throw new Error("Tanggal tenggat tidak valid.");
  const title = sprintTitle(d.year, d.month0, week);
  const { start, end } = weekDayRange(d.year, d.month0, week);

  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"weekly-sprint:" + title}))`;
    const existing = await tx.weeklySprint.findFirst({ where: { title }, orderBy: { createdAt: "asc" }, select: { id: true } });
    if (existing) return existing.id;
    const created = await tx.weeklySprint.create({
      data: {
        title,
        startDate: new Date(Date.UTC(d.year, d.month0, start) - WIB_OFFSET_MS),
        endDate: new Date(Date.UTC(d.year, d.month0, end, 23, 59, 59) - WIB_OFFSET_MS),
      },
      select: { id: true },
    });
    return created.id;
  });
}

/** Penanggung jawab harus anggota tim yang masih aktif. */
export async function isActiveMember(userId: string) {
  const u = await prisma.user.findFirst({ where: { id: userId, isActive: true }, select: { id: true } });
  return Boolean(u);
}
