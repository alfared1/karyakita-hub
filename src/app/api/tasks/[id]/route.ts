import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { Prisma, TaskStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  canReviewTasks,
  forbiddenResponse,
  getActiveSession,
  unauthorizedResponse,
} from "@/lib/rbac";
import {
  DEFINITION_FORBIDDEN,
  PROGRESS_FORBIDDEN,
  REVIEW_FORBIDDEN,
  autoSubmitStatus,
  taskPermissions,
} from "@/lib/task-permissions";
import { updateTaskSchema } from "@/lib/validators";
import { parseYmd, sprintTitle, type SprintWeek } from "@/lib/sprint-week";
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

/** Pekan sprint yang dikirim ulang tanpa perubahan (bulan & pekan sama) bukan perubahan definisi. Tanpa efek samping. */
async function sameSprint(existing: { sprintId: string; dueDate: Date }, week: number, dueDate?: string) {
  const d = parseYmd(dueDate?.slice(0, 10) ?? existing.dueDate.toISOString().slice(0, 10));
  if (!d) return false;
  const sprint = await prisma.weeklySprint.findUnique({ where: { id: existing.sprintId }, select: { title: true } });
  return sprint?.title === sprintTitle(d.year, d.month0, week as SprintWeek);
}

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

  const submissionChanged =
    (parsed.data.submissionNote !== undefined && nextNote !== existing.submissionNote) ||
    (linksProvided && JSON.stringify(nextLinks) !== JSON.stringify(storedLinks)) ||
    (attachmentsProvided && JSON.stringify(nextAttachments) !== JSON.stringify(storedAttachments));
  const perm = taskPermissions(existing, session.user);

  // Status yang dipilih eksplisit selalu disimpan persis. Jika hasil dikumpulkan TANPA memilih status,
  // status ikut maju otomatis (Menunggu Review / Selesai / Dikerjakan) agar tidak tertahan di "Belum Mulai".
  const autoStatus =
    parsed.data.status === undefined && submissionChanged
      ? (autoSubmitStatus({
          current: existing.status,
          blocked: parsed.data.isBlocked ?? existing.isBlocked,
          evidence: hasEvidence(nextDriveLink, nextLinks, nextAttachments),
          isCreator: perm.isCreator,
          isRecipient: perm.isRecipient,
        }) as TaskStatus)
      : undefined;
  const statusToSave = parsed.data.status ?? (autoStatus && autoStatus !== existing.status ? autoStatus : undefined);
  const nextStatus = statusToSave ?? existing.status;

  if (
    (nextStatus === TaskStatus.IN_REVIEW || nextStatus === TaskStatus.DONE) &&
    !hasEvidence(nextDriveLink, nextLinks, nextAttachments)
  ) {
    return NextResponse.json(
      { error: EVIDENCE_REQUIRED, fieldErrors: { driveLink: [EVIDENCE_REQUIRED] } },
      { status: 400 }
    );
  }

  // Status menunggu cek/selesai otomatis melepas tanda Terkendala.
  const nextBlocked =
    nextStatus === TaskStatus.IN_REVIEW || nextStatus === TaskStatus.DONE
      ? false
      : parsed.data.isBlocked ?? existing.isBlocked;
  const blockedChanged = nextBlocked !== existing.isBlocked;

  // Kelompok A — definisi tugas (judul, deskripsi, penanggung jawab, cakupan, tenggat, pekan): khusus pembuat.
  // Dibandingkan per nilai, jadi payload yang mengirim ulang nilai lama tidak dianggap perubahan.
  const definitionChanged =
    (parsed.data.title !== undefined && parsed.data.title !== existing.title) ||
    (parsed.data.description !== undefined && parsed.data.description !== existing.description) ||
    (parsed.data.assigneeId !== undefined && (existing.assignScope === ALL_TEAM || parsed.data.assigneeId !== existing.assigneeId)) ||
    (parsed.data.assignScope !== undefined && parsed.data.assignScope !== existing.assignScope) ||
    (parsed.data.dueDate !== undefined && parsed.data.dueDate.slice(0, 10) !== existing.dueDate.toISOString().slice(0, 10)) ||
    (parsed.data.sprintWeek !== undefined && !(await sameSprint(existing, parsed.data.sprintWeek, parsed.data.dueDate)));
  if (definitionChanged && !perm.canEditDefinition) {
    return forbiddenResponse(DEFINITION_FORBIDDEN);
  }

  // Kelompok B — progres & pengumpulan hasil: penerima tugas (PIC / anggota tugas Seluruh Tim) atau pembuat.
  const progressChanged =
    submissionChanged ||
    // Percobaan mengubah Terkendala dihitung walau efektifnya diabaikan (mis. tugas sudah Menunggu Review).
    (parsed.data.isBlocked !== undefined && parsed.data.isBlocked !== existing.isBlocked) ||
    (parsed.data.status !== undefined && parsed.data.status !== existing.status) ||
    (parsed.data.driveLink !== undefined && nextDriveLink !== existing.driveLink);
  if (progressChanged && !perm.canProgress) {
    return forbiddenResponse(PROGRESS_FORBIDDEN);
  }

  // Kelompok C — catatan review: pembuat tugas, CEO (Super Admin), atau COO (Admin Operasional).
  const nextReview = parsed.data.reviewNote !== undefined ? parsed.data.reviewNote?.trim() || null : existing.reviewNote;
  const reviewChanged = parsed.data.reviewNote !== undefined && nextReview !== existing.reviewNote;
  if (reviewChanged && !perm.canReview) {
    return forbiddenResponse(REVIEW_FORBIDDEN);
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
      ...(statusToSave !== undefined ? { status: statusToSave } : {}),
      // Penanda "Perlu Revisi" selesai begitu hasil dikumpulkan ulang atau tugas masuk review/selesai.
      ...(existing.revisionRequestedAt && (submissionChanged || nextStatus === TaskStatus.IN_REVIEW || nextStatus === TaskStatus.DONE)
        ? { revisionRequestedAt: null }
        : {}),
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

  revalidatePath("/tugas");
  revalidatePath("/");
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

  if (!taskPermissions(existing, session.user).canEditDefinition) {
    return forbiddenResponse(DEFINITION_FORBIDDEN);
  }

  await prisma.task.update({
    where: { id },
    data: {
      deletedAt: new Date(),
      deletedById: session.user.id,
    },
  });
  revalidatePath("/tugas");
  revalidatePath("/");
  return NextResponse.json({ ok: true, trashed: true });
}
