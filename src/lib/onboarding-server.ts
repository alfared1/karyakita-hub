import { Prisma, Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { CURRENT_ARTICLE_ONBOARDING_VERSION, toArticleOnboardingStatus, type ArticleOnboardingStatus } from "@/lib/onboarding";

export const articleOnboardingSelect = {
  articleOnboardingCompletedAt: true,
  articleOnboardingVersion: true,
} satisfies Prisma.UserSelect;

/** Kolom onboarding belum ada di database (skema belum di-push). */
function isMissingColumn(err: unknown) {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2022";
}

/**
 * Status panduan editor untuk user yang sedang login.
 * Bila kolomnya belum tersedia di database, editor tidak dikunci agar penulisan tetap berjalan.
 */
export async function loadArticleOnboarding(userId: string, role: Role): Promise<ArticleOnboardingStatus> {
  const isSuperAdmin = role === Role.SUPER_ADMIN;
  try {
    const row = await prisma.user.findUnique({ where: { id: userId }, select: articleOnboardingSelect });
    if (row) return toArticleOnboardingStatus(row, isSuperAdmin);
  } catch (err) {
    if (!isMissingColumn(err)) throw err;
  }
  return {
    completed: true,
    completedAt: null,
    version: CURRENT_ARTICLE_ONBOARDING_VERSION,
    requiredVersion: CURRENT_ARTICLE_ONBOARDING_VERSION,
    isSuperAdmin,
  };
}
