import { NextRequest, NextResponse } from "next/server";
import { TaskStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  canReviewTasks,
  forbiddenResponse,
  getActiveSession,
  unauthorizedResponse,
} from "@/lib/rbac";
import { isValidHttpUrl } from "@/lib/utils";
import { updateTaskSchema } from "@/lib/validators";
import {
  ALL_TEAM,
  ALL_TEAM_EDIT_FORBIDDEN,
  ALL_TEAM_FORBIDDEN,
  TASK_INCLUDE,
  canAssignAllTeam,
  isActiveMember,
  resolveWeeklySprint,
} from "@/lib/task-server";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getActiveSession();
  if (!session) return unauthorizedResponse();

  const { id } = await context.params;
  const existing = await prisma.task.findUnique({ where: { id } });
  if (!existing || existing.deletedAt) {
    return NextResponse.json(
      { error: "Tugas tidak ditemukan atau sedang berada di Sampah." },
      { status: 404 }
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = updateTaskSchema.safeParse({
    ...body,
    // Gabungkan driveLink yang sudah tersimpan jika tidak dikirim ulang dalam payload parsial
    driveLink: body?.driveLink !== undefined ? body.driveLink : existing.driveLink,
  });

  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message ?? "Pembaruan tugas tidak valid.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  const nextStatus = parsed.data.status ?? existing.status;
  const nextDriveLink =
    parsed.data.driveLink !== undefined
      ? parsed.data.driveLink?.trim() || null
      : existing.driveLink;

  if (
    (nextStatus === TaskStatus.IN_REVIEW || nextStatus === TaskStatus.DONE) &&
    !isValidHttpUrl(nextDriveLink)
  ) {
    return NextResponse.json(
      {
        error:
          "Link Google Drive wajib diisi dengan URL valid sebelum status diubah ke Menunggu Cek atau Selesai.",
        fieldErrors: { driveLink: ["Link Google Drive wajib diisi."] },
      },
      { status: 400 }
    );
  }

  if (parsed.data.reviewNote !== undefined && !canReviewTasks(session.user.role)) {
    return forbiddenResponse(
      "Hanya Super Admin atau Admin Operasional yang dapat menambahkan catatan peninjauan."
    );
  }

  // Judul & deskripsi hanya boleh diubah penanggung jawab, Super Admin, atau Admin Operasional.
  const contentChanged =
    (parsed.data.title !== undefined && parsed.data.title !== existing.title) ||
    (parsed.data.description !== undefined && parsed.data.description !== existing.description);
  if (contentChanged && !canReviewTasks(session.user.role) && existing.assigneeId !== session.user.id) {
    return forbiddenResponse("Hanya penanggung jawab, CEO, atau COO yang dapat mengubah judul dan deskripsi tugas.");
  }

  // Cakupan penugasan: "Seluruh Tim" khusus Super Admin, termasuk mengubah tugas bersama yang sudah ada.
  const isSuper = canAssignAllTeam(session.user.role);
  const wasAllTeam = existing.assignScope === ALL_TEAM;
  if (parsed.data.assignScope === ALL_TEAM && !isSuper) {
    return forbiddenResponse(ALL_TEAM_FORBIDDEN);
  }
  if (wasAllTeam && !isSuper && (parsed.data.assignScope !== undefined || parsed.data.assigneeId !== undefined)) {
    return forbiddenResponse(ALL_TEAM_EDIT_FORBIDDEN);
  }
  const nextScope = parsed.data.assignScope ?? (wasAllTeam && parsed.data.assigneeId ? "INDIVIDUAL" : existing.assignScope);
  const scopeChanged = nextScope !== existing.assignScope;
  const nextAssigneeId = nextScope === ALL_TEAM ? null : parsed.data.assigneeId ?? existing.assigneeId;
  if (nextScope !== ALL_TEAM) {
    if (!nextAssigneeId) {
      return NextResponse.json(
        { error: "Penanggung jawab wajib dipilih.", fieldErrors: { assigneeId: ["Penanggung jawab wajib dipilih."] } },
        { status: 400 }
      );
    }
    if (nextAssigneeId !== existing.assigneeId && !(await isActiveMember(nextAssigneeId))) {
      return NextResponse.json(
        { error: "Penanggung jawab tidak ditemukan atau sudah nonaktif.", fieldErrors: { assigneeId: ["Pilih anggota tim yang aktif."] } },
        { status: 400 }
      );
    }
  }

  // Pekan Sprint disimpan persis sesuai pilihan; bulannya mengikuti tanggal tenggat (baru atau lama).
  const dueYmd = parsed.data.dueDate?.slice(0, 10) ?? existing.dueDate.toISOString().slice(0, 10);
  const nextSprintId = parsed.data.sprintWeek ? await resolveWeeklySprint(dueYmd, parsed.data.sprintWeek) : undefined;

  const shouldSetReviewer =
    canReviewTasks(session.user.role) &&
    (nextStatus === TaskStatus.DONE || parsed.data.reviewNote !== undefined);

  const task = await prisma.task.update({
    where: { id },
    data: {
      ...(parsed.data.title !== undefined ? { title: parsed.data.title } : {}),
      ...(parsed.data.description !== undefined ? { description: parsed.data.description } : {}),
      ...(scopeChanged || parsed.data.assigneeId !== undefined
        ? { assignScope: nextScope, assigneeId: nextAssigneeId }
        : {}),
      ...(nextSprintId ? { sprintId: nextSprintId } : {}),
      ...(parsed.data.status !== undefined ? { status: parsed.data.status } : {}),
      ...(parsed.data.driveLink !== undefined ? { driveLink: nextDriveLink } : {}),
      ...(parsed.data.reviewNote !== undefined ? { reviewNote: parsed.data.reviewNote } : {}),
      ...(parsed.data.dueDate !== undefined ? { dueDate: new Date(dueYmd) } : {}),
      ...(shouldSetReviewer ? { reviewedById: session.user.id } : {}),
    },
    include: TASK_INCLUDE,
  });

  return NextResponse.json({ task });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getActiveSession();
  if (!session) return unauthorizedResponse();

  const { id } = await context.params;
  const existing = await prisma.task.findUnique({ where: { id } });
  if (!existing || existing.deletedAt) {
    return NextResponse.json({ error: "Tugas tidak ditemukan." }, { status: 404 });
  }

  if (!canReviewTasks(session.user.role) && existing.assigneeId !== session.user.id) {
    return forbiddenResponse("Anda hanya dapat menghapus tugas milik sendiri atau sebagai Admin.");
  }

  await prisma.task.update({
    where: { id },
    data: {
      deletedAt: new Date(),
      deletedById: session.user.id,
    },
  });
  return NextResponse.json({ ok: true, trashed: true });
}
