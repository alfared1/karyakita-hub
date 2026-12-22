import React from "react";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/shared/app-shell";
import { prisma } from "@/lib/prisma";
import { requirePageContext } from "@/lib/server-shell";
import { isMissingTable } from "@/lib/article-server";
import { ArticlesNotReady, articlePermissions } from "@/lib/article-page";
import { ArticleEditor } from "@/components/articles/article-editor";
import { serializeArticle } from "@/components/articles/types";

export const dynamic = "force-dynamic";

export default async function EditArticlePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user, activeSprint, sprints, teamMembers, trashCount } = await requirePageContext();
  const shell = { user, activeSprint, sprints, teamMembers, trashCount };

  let row;
  try {
    row = await prisma.article.findUnique({ where: { id } });
  } catch (err) {
    if (!isMissingTable(err)) throw err;
    return <ArticlesNotReady {...shell} />;
  }
  if (!row) notFound();

  return (
    <AppShell {...shell}>
      <div className="space-y-2">
        <h2 className="font-heading text-[22px] font-bold tracking-[-0.02em] text-[#1D1D1F]">Edit Artikel</h2>
        <ArticleEditor
          article={serializeArticle(row)}
          defaults={{ authorName: row.authorName, authorRole: row.authorRole }}
          permissions={articlePermissions({ role: user.role, division: user.division })}
        />
      </div>
    </AppShell>
  );
}
