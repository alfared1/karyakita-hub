import React from "react";
import { prisma } from "@/lib/prisma";
import { requirePageContext } from "@/lib/server-shell";
import { CO_FOUNDER_PROFILES } from "@/lib/team-profiles";
import { isMissingTable } from "@/lib/article-server";
import { ArticlesNotReady, articleAuthors, articlePermissions } from "@/lib/article-page";
import { ArticleEditor } from "@/components/articles/article-editor";
import { loadArticleOnboarding } from "@/lib/onboarding-server";

export const dynamic = "force-dynamic";

export default async function NewArticlePage() {
  const { user, activeSprint, sprints, teamMembers, trashCount, financePendingCount } = await requirePageContext();
  const shell = { user, activeSprint, sprints, teamMembers, trashCount, financePendingCount };
  try {
    await prisma.article.count();
  } catch (err) {
    if (!isMissingTable(err)) throw err;
    return <ArticlesNotReady {...shell} />;
  }

  // Penulis default: profil Co-Founder yang sedang login.
  const profile = CO_FOUNDER_PROFILES[user.name];
  const defaults = {
    authorName: user.fullName || user.name,
    authorRole: profile ? `${profile.shortTitle} KaryaKita` : "Co-Founder KaryaKita",
  };

  return (
    <ArticleEditor
      article={null}
      defaults={defaults}
      authors={articleAuthors(teamMembers)}
      permissions={articlePermissions({ role: user.role, division: user.division })}
      onboarding={await loadArticleOnboarding(user.id, user.role)}
    />
  );
}
