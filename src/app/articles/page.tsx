import React from "react";
import { AppShell } from "@/components/shared/app-shell";
import { prisma } from "@/lib/prisma";
import { requirePageContext } from "@/lib/server-shell";
import { isMissingTable, publishDueArticles } from "@/lib/article-server";
import { ArticlesNotReady, articlePermissions } from "@/lib/article-page";
import { ArticlesListClient } from "@/components/articles/articles-list-client";
import { serializeArticle } from "@/components/articles/types";

export const dynamic = "force-dynamic";

export default async function ArticlesPage() {
  const { user, activeSprint, sprints, teamMembers, trashCount, financePendingCount } = await requirePageContext();
  const shell = { user, activeSprint, sprints, teamMembers, trashCount, financePendingCount };

  let rows;
  try {
    await publishDueArticles();
    rows = await prisma.article.findMany({ orderBy: [{ updatedAt: "desc" }] });
  } catch (err) {
    if (!isMissingTable(err)) throw err;
    return <ArticlesNotReady {...shell} />;
  }

  return (
    <AppShell {...shell}>
      <div className="space-y-5">
        <div>
          <h2 className="font-heading text-[22px] font-bold tracking-[-0.02em] text-[#1D1D1F]">Artikel &amp; Rilis</h2>
          <p className="mt-1 text-[14px] text-[#6E6E73]">
            Tulis press release, liputan media, panduan bisnis, dan studi kasus. Artikel berstatus Tayang otomatis
            tampil di karyakita-ai.vercel.app/artikel.
          </p>
        </div>
        <ArticlesListClient
          articles={rows.map(serializeArticle)}
          permissions={articlePermissions({ role: user.role, division: user.division })}
        />
      </div>
    </AppShell>
  );
}
