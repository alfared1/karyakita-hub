import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { TaskStatus } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { forbiddenResponse, getActiveSession, unauthorizedResponse } from "@/lib/rbac";
import { DECISION_FORBIDDEN, isAwaitingReview, taskPermissions } from "@/lib/task-permissions";
import { EVIDENCE_REQUIRED, TASK_REVIEW_MAX, hasEvidence, readAttachments, readLinks } from "@/lib/task-submission-shared";
import { TASK_INCLUDE } from "@/lib/task-server";

export const dynamic = "force-dynamic";

const decisionSchema = z.object({
  action: z.enum(["APPROVE", "REVISE"]),
  reviewNote: z.string().trim().max(TASK_REVIEW_MAX, `Catatan review maksimal ${TASK_REVIEW_MAX} karakter.`).optional().nullable(),
});

/**
 * Keputusan review 1-klik oleh pembuat tugas:
 * - APPROVE ("Setujui & Selesai") → Selesai, catat peninjau & waktu, keluar dari antrean Perlu Review.
 * - REVISE ("Minta Revisi") → Dikerjakan + penanda Perlu Revisi; catatan review memberi tahu penerima apa yang diperbaiki.
 */
export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const session = await getActiveSession();
  if (!session) return unauthorizedResponse();

  const { id } = await context.params;
  const existing = await prisma.task.findUnique({ where: { id } });
  if (!existing || existing.deletedAt) {
    return NextResponse.json({ error: "Tugas tidak ditemukan atau sedang berada di Sampah." }, { status: 404 });
  }

  const parsed = decisionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Keputusan review tidak valid." }, { status: 400 });
  }

  if (!taskPermissions(existing, session.user).canDecide) {
    return forbiddenResponse(DECISION_FORBIDDEN);
  }
  if (!isAwaitingReview(existing)) {
    return NextResponse.json(
      { error: "Tugas ini tidak sedang menunggu review. Muat ulang Papan Tugas untuk melihat status terbaru." },
      { status: 409 }
    );
  }

  const approve = parsed.data.action === "APPROVE";
  if (approve && !hasEvidence(existing.driveLink, readLinks(existing.submissionLinks), readAttachments(existing.submissionAttachments))) {
    return NextResponse.json({ error: EVIDENCE_REQUIRED }, { status: 400 });
  }

  const note = parsed.data.reviewNote !== undefined ? parsed.data.reviewNote?.trim() || null : undefined;
  const now = new Date();
  const task = await prisma.task.update({
    where: { id },
    data: {
      status: approve ? TaskStatus.DONE : TaskStatus.IN_PROGRESS,
      isBlocked: false,
      blockedAt: null,
      revisionRequestedAt: approve ? null : now,
      reviewedById: session.user.id,
      reviewedByName: session.user.name ?? null,
      reviewedAt: now,
      ...(note !== undefined && note !== null ? { reviewNote: note } : {}),
    },
    include: TASK_INCLUDE,
  });

  revalidatePath("/tugas");
  revalidatePath("/");
  return NextResponse.json({ task });
}
