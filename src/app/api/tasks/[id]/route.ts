import { NextRequest, NextResponse } from "next/server";
import { Prisma, TaskStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  canReviewTasks,
  forbiddenResponse,
  getActiveSession,
  unauthorizedResponse,
} from "@/lib/rbac";
import { updateTaskSchema } from "@/lib/validators";
import {
  EVIDENCE_REQUIRED,
  attachmentIdFromUrl,
  detectLinkLabel,
  hasEvidence,
  readAttachments,
  readLinks,
  taskAttachmentPath,
} from "@/lib/task-submission-shared";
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
  const storedLinks = readLinks(existing.submissionLinks);
  const storedAttachments = readAttachments(existing.submissionAttachments);
  const parsed = updateTaskSchema.safeParse({
    ...body,
    // Gabungkan nilai tersimpan jika tidak dikirim ulang dalam payload parsial (untuk cek bukti).
    driveLink: body?.driveLink !== undefined ? body.driveLink : existing.driveLink,
    submissionLinks: body?.submissionLinks !== undefined ? body.submissionLinks : storedLinks,
    submissionAttachments: body?.submissionAttachments !== undefined ? body.submissionAttachments : storedAttachments,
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

  // ── Pengumpulan hasil: link (dedupe, label otomatis) & lampiran (hanya unggahan Hub yang benar-benar ada).
  const linksProvided = body?.submissionLinks !== undefined;
  const attachmentsProvided = body?.submissionAttachments !== undefined;
  const nextLinks = linksProvided
    ? (parsed.data.submissionLinks ?? [])
        .filter((l, i, arr) => arr.findIndex((x) => x.url === l.url) === i)
        .map((l) => ({ id: l.id, label: l.label?.trim() || detectLinkLabel(l.url), url: l.url.trim() }))
    : storedLinks;
  let nextAttachments = storedAttachments;
  if (attachmentsProvided) {
    const ids = [...new Set((parsed.data.submissionAttachments ?? []).map((a) => attachmentIdFromUrl(a.url)).filter((x): x is string => !!x))];
    const rows = ids.length
      ? await prisma.taskAttachment.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, mimeType: true, size: true } })
      : [];
    // Metadata diambil dari DB (bukan dari klien); urutan mengikuti pilihan pengguna.
    nextAttachments = ids
      .map((aid) => rows.find((r) => r.id === aid))
      .filter((r): r is NonNullable<typeof r> => !!r)
      .map((r) => ({ id: r.id, url: taskAttachmentPath(r.id), name: r.name, mimeType: r.mimeType, size: r.size }));
  }
  const nextNote =
    parsed.data.submissionNote !== undefined ? parsed.data.submissionNote?.trim() || null : existing.submissionNote;

  if (
    (nextStatus === TaskStatus.IN_REVIEW || nextStatus === TaskStatus.DONE) &&
    !hasEvidence(nextDriveLink, nextLinks, nextAttachments)
  ) {
    return NextResponse.json(
      { error: EVIDENCE_REQUIRED, fieldErrors: { driveLink: [EVIDENCE_REQUIRED] } },
      { status: 400 }
    );
  }

  const submissionChanged =
    (parsed.data.submissionNote !== undefined && nextNote !== existing.submissionNote) ||
    (linksProvided && JSON.stringify(nextLinks) !== JSON.stringify(storedLinks)) ||
    (attachmentsProvided && JSON.stringify(nextAttachments) !== JSON.stringify(storedAttachments));
  // Status menunggu cek/selesai otomatis melepas tanda Terkendala.
  const nextBlocked =
    nextStatus === TaskStatus.IN_REVIEW || nextStatus === TaskStatus.DONE
      ? false
      : parsed.data.isBlocked ?? existing.isBlocked;
  const blockedChanged = nextBlocked !== existing.isBlocked;

  // Pelaksana: penanggung jawab, siapa pun untuk tugas Seluruh Tim, atau CEO/COO.
  const isExecutor =
    existing.assigneeId === session.user.id || existing.assignScope === ALL_TEAM || canReviewTasks(session.user.role);
  if ((submissionChanged || (blockedChanged && parsed.data.isBlocked !== undefined)) && !isExecutor) {
    return forbiddenResponse("Hanya penanggung jawab tugas, CEO, atau COO yang dapat mengumpulkan hasil dan menandai kendala.");
  }
  // Status, penanggung jawab, tenggat & pekan: pelaksana, CEO/COO, atau pembuat tugas (bukan anggota lain).
  const isCreator = !!existing.createdById && existing.createdById === session.user.id;
  const metaChanged =
    (parsed.data.status !== undefined && parsed.data.status !== existing.status) ||
    (parsed.data.assigneeId !== undefined && parsed.data.assigneeId !== existing.assigneeId) ||
    (parsed.data.assignScope !== undefined && parsed.data.assignScope !== existing.assignScope) ||
    (parsed.data.dueDate !== undefined && parsed.data.dueDate.slice(0, 10) !== existing.dueDate.toISOString().slice(0, 10)) ||
    parsed.data.sprintWeek !== undefined;
  if (metaChanged && !isExecutor && !isCreator) {
    return forbiddenResponse("Hanya penanggung jawab tugas, pembuat tugas, CEO, atau COO yang dapat mengubah status dan jadwal tugas ini.");
  }

  // Review: CEO (Super Admin), COO (Admin Operasional), atau pembuat tugas.
  const nextReview = parsed.data.reviewNote !== undefined ? parsed.data.reviewNote?.trim() || null : existing.reviewNote;
  const reviewChanged = parsed.data.reviewNote !== undefined && nextReview !== existing.reviewNote;
  const canReviewThis = canReviewTasks(session.user.role) || (!!existing.createdById && existing.createdById === session.user.id);
  if (reviewChanged && !canReviewThis) {
    return forbiddenResponse("Hanya CEO, COO, atau pembuat tugas yang dapat menulis catatan review.");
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

  const shouldSetReviewer = reviewChanged || (canReviewTasks(session.user.role) && nextStatus === TaskStatus.DONE && parsed.data.status !== undefined);
  const now = new Date();
  const actorName = session.user.name ?? null;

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
      ...(reviewChanged ? { reviewNote: nextReview, reviewedByName: actorName, reviewedAt: now } : {}),
      ...(parsed.data.submissionNote !== undefined ? { submissionNote: nextNote } : {}),
      ...(linksProvided ? { submissionLinks: nextLinks as unknown as Prisma.InputJsonValue } : {}),
      ...(attachmentsProvided ? { submissionAttachments: nextAttachments as unknown as Prisma.InputJsonValue } : {}),
      ...(submissionChanged ? { submittedAt: now, submittedByName: actorName } : {}),
      ...(blockedChanged ? { isBlocked: nextBlocked, blockedAt: nextBlocked ? now : null } : {}),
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
