import React from "react";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requirePageContext } from "@/lib/server-shell";
import { isMissingTable } from "@/lib/article-server";
import { ArticlesNotReady, articleAuthors, articlePermissions } from "@/lib/article-page";
import { ArticleEditor } from "@/components/articles/article-editor";
import { loadArticleOnboarding } from "@/lib/onboarding-server";
import { serializeArticle } from "@/components/articles/types";

export const dynamic = "force-dynamic";

export default async function EditArticlePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user, activeSprint, sprints, teamMembers, trashCount, financePendingCount } = await requirePageContext();
  const shell = { user, activeSprint, sprints, teamMembers, trashCount, financePendingCount };

  let row;
  try {
    row = await prisma.article.findUnique({ where: { id } });
  } catch (err) {
    if (!isMissingTable(err)) throw err;
    return <ArticlesNotReady {...shell} />;
  }
  if (!row) notFound();

  return (
    <ArticleEditor
      article={serializeArticle(row)}
      defaults={{ authorName: row.authorName, authorRole: row.authorRole }}
      authors={articleAuthors(teamMembers)}
      permissions={articlePermissions({ role: user.role, division: user.division })}
      onboarding={await loadArticleOnboarding(user.id, user.role)}
    />
  );
}
