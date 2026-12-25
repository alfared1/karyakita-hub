import { Prisma, Role, TaskStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { parseYmd, sprintTitle, weekDayRange, type SprintWeek } from "@/lib/sprint-week";
import { aggregateTeamStatus } from "@/lib/task-permissions";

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
  memberSubmissions: { orderBy: [{ submittedAt: "desc" }, { createdAt: "asc" }] },
} satisfies Prisma.TaskInclude;

// ── Tugas Seluruh Tim: progres per anggota ───────────────────────────────────────────────

type Tx = Prisma.TransactionClient | typeof prisma;

/**
 * Anggota yang dihitung dalam progres tugas Seluruh Tim: aktif DAN sudah mengklaim akun (email
 * terhubung). Slot yang belum diklaim tidak bisa mengumpulkan hasil, jadi tidak boleh menahan
 * tugas tim di status "Dikerjakan" selamanya.
 */
export async function activeMemberIds(db: Tx = prisma) {
  return (await db.user.findMany({ where: { isActive: true, email: { not: null } }, select: { id: true } })).map((u) => u.id);
}

/** Hitung ulang status induk (agregat) & tanda Terkendala tugas Seluruh Tim dari baris anggota. */
export async function recomputeTeamStatus(db: Tx, taskId: string) {
  const [subs, ids, task] = await Promise.all([
    db.taskMemberSubmission.findMany({ where: { taskId }, select: { userId: true, status: true, isBlocked: true, submittedAt: true } }),
    activeMemberIds(db),
    db.task.findUnique({ where: { id: taskId }, select: { status: true, isBlocked: true } }),
  ]);
  if (!task) return;
  const status = aggregateTeamStatus(subs, ids) as TaskStatus;
  const active = new Set(ids);
  const blocked = subs.some((s) => active.has(s.userId) && s.isBlocked && s.status !== TaskStatus.DONE);
  if (status !== task.status || blocked !== task.isBlocked) {
    await db.task.update({
      where: { id: taskId },
      data: { status, ...(blocked !== task.isBlocked ? { isBlocked: blocked, blockedAt: blocked ? new Date() : null } : {}) },
    });
  }
}

const hasLegacyContent = (t: { submissionNote: string | null; driveLink: string | null; submissionLinks: unknown; submissionAttachments: unknown }) =>
  !!t.submissionNote?.trim() ||
  !!t.driveLink?.trim() ||
  (Array.isArray(t.submissionLinks) && t.submissionLinks.length > 0) ||
  (Array.isArray(t.submissionAttachments) && t.submissionAttachments.length > 0);

/**
 * Migrasi saat-baca (zero data loss): tugas Seluruh Tim lama yang punya hasil di kolom tugas tetapi
 * belum punya baris anggota → hasil dipetakan menjadi baris milik pengumpul aslinya
 * (nama "Dikumpulkan oleh", lalu pembuat tugas). Kolom lama tidak dihapus. Idempoten.
 */
export async function backfillLegacyTeamSubmissions(taskIds?: string[]) {
  const legacy = await prisma.task.findMany({
    where: {
      ...(taskIds ? { id: { in: taskIds } } : {}),
      OR: [{ assignScope: ALL_TEAM }, { assigneeId: null }],
      memberSubmissions: { none: {} },
      submittedAt: { not: null },
    },
    select: {
      id: true, status: true, isBlocked: true, createdById: true, submittedAt: true, submittedByName: true,
      submissionNote: true, submissionLinks: true, submissionAttachments: true, driveLink: true,
      reviewNote: true, reviewedById: true, reviewedByName: true, reviewedAt: true, revisionRequestedAt: true,
    },
  });
  const todo = legacy.filter(hasLegacyContent);
  if (todo.length === 0) return 0;
  const users = await prisma.user.findMany({ select: { id: true, name: true, fullName: true } });
  let created = 0;
  for (const t of todo) {
    const byName = t.submittedByName
      ? users.filter((u) => u.name === t.submittedByName || u.fullName === t.submittedByName)
      : [];
    const owner = byName.length === 1 ? byName[0] : users.find((u) => u.id === t.createdById);
    if (!owner) continue;
    const res = await prisma.taskMemberSubmission.createMany({
      data: [{
        taskId: t.id,
        userId: owner.id,
        userName: owner.name,
        status: t.status,
        isBlocked: t.isBlocked,
        submissionNote: t.submissionNote,
        submissionLinks: (t.submissionLinks ?? []) as Prisma.InputJsonValue,
        submissionAttachments: (t.submissionAttachments ?? []) as Prisma.InputJsonValue,
        driveLink: t.driveLink,
        submittedAt: t.submittedAt,
        reviewNote: t.reviewNote,
        reviewedById: t.reviewedById,
        reviewedByName: t.reviewedByName,
        reviewedAt: t.reviewedAt,
        revisionRequestedAt: t.revisionRequestedAt,
      }],
      skipDuplicates: true,
    });
    created += res.count;
    if (res.count) await recomputeTeamStatus(prisma, t.id);
  }
  return created;
}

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
