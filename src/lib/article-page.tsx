import React from "react";
import { AppShell } from "@/components/shared/app-shell";
import { canDeleteArticles, canFeatureArticles, canManageArticles, type ArticleActor } from "@/lib/articles";
import { getCoFounderProfile } from "@/lib/team-profiles";
import type { AuthorOption } from "@/components/articles/editor/settings-drawer";
import type { ArticlePermissions } from "@/components/articles/types";

type ShellProps = Omit<React.ComponentProps<typeof AppShell>, "children">;

export function articlePermissions(actor: ArticleActor): ArticlePermissions {
  return {
    manage: canManageArticles(actor),
    remove: canDeleteArticles(actor),
    feature: canFeatureArticles(actor),
  };
}

/** Pilihan penulis di editor: Co-Founder aktif beserta jabatan publiknya. */
export function articleAuthors(
  team: Array<{ name: string; fullName: string; division: string; isCoFounder?: boolean; title?: string | null }>,
): AuthorOption[] {
  return team.map((m) => {
    const profile = m.isCoFounder === false ? null : getCoFounderProfile(m.name, m.division);
    const fallback = m.title ? `${m.title} KaryaKita` : m.isCoFounder === false ? "Tim KaryaKita" : "Co-Founder KaryaKita";
    return { name: m.fullName || m.name, role: profile ? `${profile.shortTitle} KaryaKita` : fallback };
  });
}

/** Tampilan bila tabel Article belum dibuat (skema belum di-push ke database). */
export function ArticlesNotReady(props: ShellProps) {
  return (
    <AppShell {...props}>
      <div className="apple-card mx-auto max-w-xl p-6 text-center">
        <h2 className="font-heading text-[20px] font-bold text-[#1D1D1F]">Modul Artikel belum siap</h2>
        <p className="mt-2 text-[14px] text-[#6E6E73]">
          Tabel database artikel belum dibuat. Minta Super Admin menjalankan{" "}
          <code className="rounded bg-[#F5F5F7] px-1.5 py-0.5 text-[13px]">npm run db:push</code>.
        </p>
      </div>
    </AppShell>
  );
}
