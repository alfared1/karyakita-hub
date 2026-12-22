import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { forbiddenResponse, getActiveSession, unauthorizedResponse } from "@/lib/rbac";
import { canManageArticles } from "@/lib/articles";
import { articleCommentSchema } from "@/lib/article-validators";
import { getCoFounderProfile } from "@/lib/team-profiles";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, context: Ctx) {
  const session = await getActiveSession();
  if (!session) return unauthorizedResponse();
  const { id } = await context.params;
  const comments = await prisma.articleComment.findMany({ where: { articleId: id }, orderBy: { createdAt: "desc" } });
  return NextResponse.json({ comments });
}

export async function POST(req: NextRequest, context: Ctx) {
  const session = await getActiveSession();
  if (!session) return unauthorizedResponse();
  if (!canManageArticles(session.user)) return forbiddenResponse("Hanya Co-Founder yang dapat menulis catatan review.");

  const parsed = articleCommentSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Catatan tidak valid." }, { status: 400 });
  }
  const { id } = await context.params;
  const article = await prisma.article.findUnique({ where: { id }, select: { id: true } });
  if (!article) return NextResponse.json({ error: "Artikel tidak ditemukan." }, { status: 404 });

  const { user } = session;
  const comment = await prisma.articleComment.create({
    data: {
      articleId: id,
      authorId: user.id,
      authorName: user.fullName || user.name || "Co-Founder",
      authorRole: getCoFounderProfile(user.name ?? "", user.division)?.shortTitle ?? null,
      body: parsed.data.body,
    },
  });
  return NextResponse.json({ comment }, { status: 201 });
}
