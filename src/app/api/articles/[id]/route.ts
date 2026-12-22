import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { forbiddenResponse, getActiveSession, unauthorizedResponse } from "@/lib/rbac";
import { canDeleteArticles, canFeatureArticles, canManageArticles, estimateReadTime } from "@/lib/articles";
import { articleDraftSchema, articlePatchSchema } from "@/lib/article-validators";
import { availableDraftSlug, isUniqueViolation, publishBlocker, triggerPublicRevalidate } from "@/lib/article-server";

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

  const body = await req.json().catch(() => null);
  const { id } = await context.params;
  const existing = await prisma.article.findUnique({ where: { id } });
  if (!existing) return notFound();

  // Editor mengirim versi yang sedang dibuka; tolak bila rekan lain sudah menyimpan versi lebih baru.
  if (typeof body?.expectedUpdatedAt === "string" && body.expectedUpdatedAt !== existing.updatedAt.toISOString()) {
    return NextResponse.json(
      { error: "Artikel ini baru saja diubah di perangkat atau oleh rekan lain." },
      { status: 409 }
    );
  }

  // Draf boleh setengah jadi; artikel terjadwal/tayang selalu melewati aturan lengkap.
  const isDraft = existing.status === "DRAFT" || existing.status === "READY";
  const autosave = body?.autosave === true && isDraft;
  const parsed = autosave ? articleDraftSchema.safeParse(body) : articlePatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Data artikel tidak valid." }, { status: 400 });
  }
  const data = { ...parsed.data };
  if (autosave && data.slug !== undefined) data.slug = await availableDraftSlug(data.slug, existing);

  if (data.isFeatured !== undefined && data.isFeatured !== existing.isFeatured && !canFeatureArticles(session.user)) {
    return forbiddenResponse("Hanya Super Admin, Admin Operasional, atau CMO yang dapat mengubah Berita Utama.");
  }

  const nextStatus = data.status ?? existing.status;
  if (data.status !== undefined) {
    const defined = Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined));
    const blocker = publishBlocker({ ...existing, ...defined });
    if (blocker) return NextResponse.json({ error: blocker }, { status: 400 });
  }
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
      return NextResponse.json({ error: "Slug sudah dipakai artikel lain. Ubah sedikit slug-nya." }, { status: 422 });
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
