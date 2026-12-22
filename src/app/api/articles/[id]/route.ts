import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { forbiddenResponse, getActiveSession, unauthorizedResponse } from "@/lib/rbac";
import { canDeleteArticles, canFeatureArticles, canManageArticles, estimateReadTime } from "@/lib/articles";
import { articlePatchSchema } from "@/lib/article-validators";
import { isUniqueViolation, triggerPublicRevalidate } from "@/lib/article-server";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

const notFound = () => NextResponse.json({ error: "Artikel tidak ditemukan." }, { status: 404 });

export async function GET(_req: NextRequest, context: Ctx) {
  const session = await getActiveSession();
  if (!session) return unauthorizedResponse();
  const { id } = await context.params;
  const item = await prisma.article.findUnique({ where: { id } });
  return item ? NextResponse.json({ item }) : notFound();
}

export async function PATCH(req: NextRequest, context: Ctx) {
  const session = await getActiveSession();
  if (!session) return unauthorizedResponse();
  if (!canManageArticles(session.user)) return forbiddenResponse("Hanya Co-Founder yang dapat mengubah artikel.");

  const parsed = articlePatchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Data artikel tidak valid." }, { status: 400 });
  }
  const data = parsed.data;
  const { id } = await context.params;
  const existing = await prisma.article.findUnique({ where: { id } });
  if (!existing) return notFound();

  if (data.isFeatured !== undefined && data.isFeatured !== existing.isFeatured && !canFeatureArticles(session.user)) {
    return forbiddenResponse("Hanya Super Admin, Admin Operasional, atau CMO yang dapat mengubah Berita Utama.");
  }

  const nextStatus = data.status ?? existing.status;
  try {
    const item = await prisma.$transaction(async (tx) => {
      if (data.isFeatured === true && !existing.isFeatured) {
        await tx.article.updateMany({ where: { isFeatured: true, id: { not: id } }, data: { isFeatured: false } });
      }
      return tx.article.update({
        where: { id },
        data: {
          ...data,
          ...(data.contentMarkdown !== undefined ? { readTimeMinutes: estimateReadTime(data.contentMarkdown) } : {}),
          // Tanggal terbit dicatat saat pertama kali tayang & dipertahankan bila ditarik lalu ditayangkan lagi.
          ...(nextStatus === "PUBLISHED" && !existing.publishedAt ? { publishedAt: new Date() } : {}),
        },
      });
    });
    triggerPublicRevalidate(existing, item);
    return NextResponse.json({ item });
  } catch (err) {
    if (isUniqueViolation(err)) {
      return NextResponse.json({ error: "Slug sudah dipakai artikel lain. Ubah sedikit slug-nya." }, { status: 409 });
    }
    throw err;
  }
}

export async function DELETE(_req: NextRequest, context: Ctx) {
  const session = await getActiveSession();
  if (!session) return unauthorizedResponse();
  if (!canDeleteArticles(session.user)) {
    return forbiddenResponse("Hanya Super Admin atau Admin Operasional yang dapat menghapus artikel.");
  }
  const { id } = await context.params;
  const existing = await prisma.article.findUnique({ where: { id }, select: { id: true, slug: true, status: true } });
  if (!existing) return notFound();
  await prisma.article.delete({ where: { id } });
  triggerPublicRevalidate(existing, null);
  return NextResponse.json({ ok: true });
}
