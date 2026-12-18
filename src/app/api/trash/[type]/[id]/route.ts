import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  canDeleteLead,
  canReviewTasks,
  forbiddenResponse,
  getActiveSession,
  unauthorizedResponse,
} from "@/lib/rbac";

function isValidType(value: string): value is "task" | "lead" {
  return value === "task" || value === "lead";
}

export async function PATCH(
  _req: NextRequest,
  context: { params: Promise<{ type: string; id: string }> }
) {
  const session = await getActiveSession();
  if (!session) return unauthorizedResponse();

  const { type, id } = await context.params;
  if (!isValidType(type)) {
    return NextResponse.json({ error: "Jenis arsip tidak valid." }, { status: 400 });
  }

  if (type === "task") {
    const existing = await prisma.task.findUnique({ where: { id } });
    if (!existing || !existing.deletedAt) {
      return NextResponse.json(
        { error: "Tugas tidak ditemukan di Sampah." },
        { status: 404 }
      );
    }

    const canRestore =
      canReviewTasks(session.user.role) ||
      existing.assigneeId === session.user.id ||
      existing.deletedById === session.user.id;
    if (!canRestore) {
      return forbiddenResponse(
        "Anda hanya dapat memulihkan tugas milik sendiri atau sebagai Admin."
      );
    }

    const task = await prisma.task.update({
      where: { id },
      data: { deletedAt: null, deletedById: null },
    });

    return NextResponse.json({ ok: true, task });
  }

  const existingLead = await prisma.clientLead.findUnique({ where: { id } });
  if (!existingLead || !existingLead.deletedAt) {
    return NextResponse.json(
      { error: "Prospek klien tidak ditemukan di Sampah." },
      { status: 404 }
    );
  }

  const canRestoreLead =
    canDeleteLead(session.user.role) ||
    existingLead.picId === session.user.id ||
    existingLead.deletedById === session.user.id;
  if (!canRestoreLead) {
    return forbiddenResponse(
      "Peran Anda tidak memiliki izin untuk memulihkan prospek klien ini."
    );
  }

  const lead = await prisma.clientLead.update({
    where: { id },
    data: { deletedAt: null, deletedById: null },
  });

  return NextResponse.json({ ok: true, lead });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ type: string; id: string }> }
) {
  const session = await getActiveSession();
  if (!session) return unauthorizedResponse();

  const { type, id } = await context.params;
  if (!isValidType(type)) {
    return NextResponse.json({ error: "Jenis arsip tidak valid." }, { status: 400 });
  }

  if (type === "task") {
    const existing = await prisma.task.findUnique({ where: { id } });
    if (!existing || !existing.deletedAt) {
      return NextResponse.json(
        { error: "Tugas tidak ditemukan di Sampah." },
        { status: 404 }
      );
    }

    if (!canReviewTasks(session.user.role) && existing.assigneeId !== session.user.id) {
      return forbiddenResponse(
        "Hanya Admin atau penanggung jawab tugas yang dapat menghapus permanen."
      );
    }

    await prisma.task.delete({ where: { id } });
    return NextResponse.json({ ok: true, permanent: true });
  }

  const existingLead = await prisma.clientLead.findUnique({ where: { id } });
  if (!existingLead || !existingLead.deletedAt) {
    return NextResponse.json(
      { error: "Prospek klien tidak ditemukan di Sampah." },
      { status: 404 }
    );
  }

  if (!canDeleteLead(session.user.role)) {
    return forbiddenResponse(
      "Hanya Super Admin, Operasional, atau Teknologi & CRM yang dapat menghapus permanen prospek."
    );
  }

  await prisma.clientLead.delete({ where: { id } });
  return NextResponse.json({ ok: true, permanent: true });
}
