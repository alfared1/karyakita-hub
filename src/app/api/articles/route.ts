import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { forbiddenResponse, getActiveSession, unauthorizedResponse } from "@/lib/rbac";
import { canFeatureArticles, canManageArticles, estimateReadTime } from "@/lib/articles";
import { articleDraftSchema, articleSchema } from "@/lib/article-validators";
import { availableDraftSlug, isUniqueViolation, triggerPublicRevalidate } from "@/lib/article-server";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getActiveSession();
  if (!session) return unauthorizedResponse();
  const items = await prisma.article.findMany({ orderBy: [{ updatedAt: "desc" }] });
  return NextResponse.json({ items });
}

export async function POST(req: NextRequest) {
  const session = await getActiveSession();
  if (!session) return unauthorizedResponse();
  if (!canManageArticles(session.user)) return forbiddenResponse("Hanya Co-Founder yang dapat menulis artikel.");

  // Simpan otomatis membuat draf baru; semua kolom boleh belum lengkap.
  const body = await req.json().catch(() => null);
  const parsed = body?.autosave === true ? articleDraftSchema.safeParse(body) : articleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Data artikel tidak valid." }, { status: 400 });
  }
  const { data } = parsed;
  const status = data.status ?? "DRAFT";
  if (status === "SCHEDULED" && !data.scheduledAt) {
    return NextResponse.json({ error: "Tentukan tanggal dan jam tayang terlebih dahulu." }, { status: 400 });
  }
  if (data.isFeatured && !canFeatureArticles(session.user)) {
    return forbiddenResponse("Hanya Super Admin, Admin Operasional, atau CMO yang dapat menetapkan Berita Utama.");
  }

  const slug = body?.autosave === true ? await availableDraftSlug(data.slug ?? "") : (data.slug as string);
  try {
    const item = await prisma.$transaction(async (tx) => {
      // Hanya satu Berita Utama dalam satu waktu.
      if (data.isFeatured) await tx.article.updateMany({ where: { isFeatured: true }, data: { isFeatured: false } });
      return tx.article.create({
        data: {
          ...data,
          title: data.title ?? "",
          slug,
          category: data.category ?? "PRESS_RELEASE",
          excerpt: data.excerpt ?? "",
          contentMarkdown: data.contentMarkdown ?? "",
          authorName: data.authorName ?? session.user.fullName ?? "",
          authorRole: data.authorRole ?? "",
          status,
          readTimeMinutes: estimateReadTime(data.contentMarkdown ?? ""),
          publishedAt: status === "PUBLISHED" ? new Date() : null,
        },
      });
    });
    triggerPublicRevalidate(null, item);
    return NextResponse.json({ item }, { status: 201 });
  } catch (err) {
    if (isUniqueViolation(err)) {
      return NextResponse.json({ error: "Slug sudah dipakai artikel lain. Ubah sedikit slug-nya." }, { status: 409 });
    }
    throw err;
  }
}
