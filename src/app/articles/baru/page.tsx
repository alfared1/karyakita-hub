import React from "react";
import { AppShell } from "@/components/shared/app-shell";
import { prisma } from "@/lib/prisma";
import { requirePageContext } from "@/lib/server-shell";
import { CO_FOUNDER_PROFILES } from "@/lib/team-profiles";
import { isMissingTable } from "@/lib/article-server";
import { ArticlesNotReady, articlePermissions } from "@/lib/article-page";
import { ArticleEditor } from "@/components/articles/article-editor";

export const dynamic = "force-dynamic";

export default async function NewArticlePage() {
  const { user, activeSprint, sprints, teamMembers, trashCount } = await requirePageContext();
  const shell = { user, activeSprint, sprints, teamMembers, trashCount };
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
    <AppShell {...shell}>
      <div className="space-y-2">
        <h2 className="font-heading text-[22px] font-bold tracking-[-0.02em] text-[#1D1D1F]">Tulis Artikel Baru</h2>
        <ArticleEditor
          article={null}
          defaults={defaults}
          permissions={articlePermissions({ role: user.role, division: user.division })}
        />
      </div>
    </AppShell>
  );
}
