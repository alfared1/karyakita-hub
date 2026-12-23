import { NextRequest, NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { applyNoStore } from "@/lib/auth-session";
import { forbiddenResponse, getActiveSession, unauthorizedResponse } from "@/lib/rbac";
import { CURRENT_ARTICLE_ONBOARDING_VERSION, toArticleOnboardingStatus } from "@/lib/onboarding";
import { articleOnboardingSelect, loadArticleOnboarding } from "@/lib/onboarding-server";

export const dynamic = "force-dynamic";

const completeSchema = z.object({
  acknowledgedBrandRules: z.literal(true),
  version: z.literal(CURRENT_ARTICLE_ONBOARDING_VERSION),
});

/** Status panduan Editor Artikel milik user yang sedang login. */
export async function GET() {
  const session = await getActiveSession();
  if (!session) return unauthorizedResponse();
  const status = await loadArticleOnboarding(session.user.id, session.user.role as Role);
  return applyNoStore(NextResponse.json(status));
}

/** Tandai panduan selesai setelah 3 aturan Brand Copy Guard disetujui. */
export async function POST(req: NextRequest) {
  const session = await getActiveSession();
  if (!session) return unauthorizedResponse();

  const parsed = completeSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return applyNoStore(
      NextResponse.json(
        { error: "Setujui ketiga aturan Brand Copy Guard dan gunakan versi panduan terbaru." },
        { status: 400 }
      )
    );
  }

  const row = await prisma.user.update({
    where: { id: session.user.id },
    data: {
      articleOnboardingCompletedAt: new Date(),
      articleOnboardingVersion: CURRENT_ARTICLE_ONBOARDING_VERSION,
    },
    select: articleOnboardingSelect,
  });
  return applyNoStore(NextResponse.json(toArticleOnboardingStatus(row, session.user.role === Role.SUPER_ADMIN)));
}

/** Khusus SUPER_ADMIN: reset status miliknya sendiri untuk menguji tampilan anggota baru. */
export async function DELETE() {
  const session = await getActiveSession();
  if (!session) return unauthorizedResponse();
  if (session.user.role !== Role.SUPER_ADMIN) return forbiddenResponse("Reset panduan hanya tersedia untuk Super Admin.");

  const row = await prisma.user.update({
    where: { id: session.user.id },
    data: { articleOnboardingCompletedAt: null, articleOnboardingVersion: 0 },
    select: articleOnboardingSelect,
  });
  return applyNoStore(NextResponse.json(toArticleOnboardingStatus(row, true)));
}
