/**
 * Panduan wajib Editor Artikel (Gated Onboarding).
 * Bila SOP penulisan berubah, naikkan angka ini: seluruh tim otomatis diminta
 * melewati panduan versi terbaru saat membuka editor berikutnya.
 */
export const CURRENT_ARTICLE_ONBOARDING_VERSION = 1;

export interface ArticleOnboardingStatus {
  completed: boolean;
  completedAt: string | null;
  version: number;
  requiredVersion: number;
  isSuperAdmin: boolean;
}

export function isArticleOnboardingDone(user: { articleOnboardingCompletedAt: Date | string | null; articleOnboardingVersion: number }): boolean {
  return Boolean(user.articleOnboardingCompletedAt) && user.articleOnboardingVersion >= CURRENT_ARTICLE_ONBOARDING_VERSION;
}

export function toArticleOnboardingStatus(
  user: { articleOnboardingCompletedAt: Date | null; articleOnboardingVersion: number },
  isSuperAdmin: boolean
): ArticleOnboardingStatus {
  return {
    completed: isArticleOnboardingDone(user),
    completedAt: user.articleOnboardingCompletedAt?.toISOString() ?? null,
    version: user.articleOnboardingVersion,
    requiredVersion: CURRENT_ARTICLE_ONBOARDING_VERSION,
    isSuperAdmin,
  };
}
