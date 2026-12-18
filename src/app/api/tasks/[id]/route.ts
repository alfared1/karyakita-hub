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

  const shouldSetReviewer =
    canReviewTasks(session.user.role) &&
    (nextStatus === TaskStatus.DONE || parsed.data.reviewNote !== undefined);

  const task = await prisma.task.update({
    where: { id },
    data: {
      ...(parsed.data.title !== undefined ? { title: parsed.data.title } : {}),
      ...(parsed.data.description !== undefined ? { description: parsed.data.description } : {}),
      ...(parsed.data.assigneeId !== undefined ? { assigneeId: parsed.data.assigneeId } : {}),
      ...(parsed.data.status !== undefined ? { status: parsed.data.status } : {}),
      ...(parsed.data.driveLink !== undefined ? { driveLink: nextDriveLink } : {}),
      ...(parsed.data.reviewNote !== undefined ? { reviewNote: parsed.data.reviewNote } : {}),
      ...(parsed.data.dueDate !== undefined ? { dueDate: new Date(parsed.data.dueDate) } : {}),
      ...(shouldSetReviewer ? { reviewedById: session.user.id } : {}),
    },
    include: {
      assignee: {
        select: { id: true, name: true, fullName: true, division: true, avatarColor: true },
      },
      reviewedBy: {
        select: { id: true, name: true, fullName: true },
      },
      sprint: {
        select: { id: true, title: true, isAcademicFreeze: true },
      },
    },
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
