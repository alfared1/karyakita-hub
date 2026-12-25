import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { TaskStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { forbiddenResponse, getActiveSession, unauthorizedResponse } from "@/lib/rbac";
import { PROGRESS_FORBIDDEN, isAllTeamTask, taskPermissions } from "@/lib/task-permissions";
import { TASK_INCLUDE, backfillLegacyTeamSubmissions, recomputeTeamStatus } from "@/lib/task-server";

/**
 * Penerima membuka tugas → status otomatis "Dikerjakan" (hanya dari "Belum Mulai"; idempoten).
 * Tugas Seluruh Tim: status pribadi anggota ini, lalu status induk dihitung ulang.
 * Tidak menyentuh hasil kerja, catatan review, atau status lain.
 */
export async function POST(_req: Request, context: { params: Promise<{ id: string }> }) {
  const session = await getActiveSession();
  if (!session) return unauthorizedResponse();

  const { id } = await context.params;
  const existing = await prisma.task.findUnique({ where: { id } });
  if (!existing || existing.deletedAt) {
    return NextResponse.json({ error: "Tugas tidak ditemukan atau sedang berada di Sampah." }, { status: 404 });
  }
  if (!taskPermissions(existing, session.user).isRecipient) return forbiddenResponse(PROGRESS_FORBIDDEN);

  const teamMode = isAllTeamTask(existing);
  if (teamMode) await backfillLegacyTeamSubmissions([id]);

  const result = await prisma.$transaction(async (tx) => {
    let started = false;
    if (teamMode) {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"task-team:" + id}))`;
      const mine = await tx.taskMemberSubmission.findUnique({ where: { taskId_userId: { taskId: id, userId: session.user.id } } });
      if (!mine) {
        await tx.taskMemberSubmission.create({
          data: { taskId: id, userId: session.user.id, userName: session.user.name ?? null, status: TaskStatus.IN_PROGRESS },
        });
        started = true;
      } else if (mine.status === TaskStatus.TODO) {
        await tx.taskMemberSubmission.update({ where: { id: mine.id }, data: { status: TaskStatus.IN_PROGRESS } });
        started = true;
      }
      if (started) await recomputeTeamStatus(tx, id);
    } else {
      const res = await tx.task.updateMany({ where: { id, deletedAt: null, status: TaskStatus.TODO }, data: { status: TaskStatus.IN_PROGRESS } });
      started = res.count > 0;
    }
    const task = await tx.task.findUniqueOrThrow({ where: { id }, include: TASK_INCLUDE });
    return { started, task };
  });

  if (result.started) {
    revalidatePath("/tugas");
    revalidatePath("/");
  }
  return NextResponse.json(result);
}
