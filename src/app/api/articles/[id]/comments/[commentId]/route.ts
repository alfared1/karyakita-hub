import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { forbiddenResponse, getActiveSession, unauthorizedResponse } from "@/lib/rbac";
import { canManageArticles } from "@/lib/articles";

export const dynamic = "force-dynamic";

const schema = z.object({ resolved: z.boolean() });

/** PATCH — tandai catatan review selesai atau buka kembali. */
export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string; commentId: string }> }) {
  const session = await getActiveSession();
  if (!session) return unauthorizedResponse();
  if (!canManageArticles(session.user)) return forbiddenResponse("Hanya Co-Founder yang dapat mengubah catatan review.");

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Permintaan tidak valid." }, { status: 400 });

  const { id, commentId } = await context.params;
  const existing = await prisma.articleComment.findFirst({ where: { id: commentId, articleId: id }, select: { id: true } });
  if (!existing) return NextResponse.json({ error: "Catatan tidak ditemukan." }, { status: 404 });

  const { resolved } = parsed.data;
  const comment = await prisma.articleComment.update({
    where: { id: commentId },
    data: {
      resolved,
      resolvedAt: resolved ? new Date() : null,
      resolvedByName: resolved ? session.user.fullName || session.user.name : null,
    },
  });
  return NextResponse.json({ comment });
}
