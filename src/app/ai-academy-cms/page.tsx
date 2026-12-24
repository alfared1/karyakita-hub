import React from "react";
import { AppShell } from "@/components/shared/app-shell";
import { AcademyCmsClient } from "@/components/academy/academy-cms-client";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requirePageContext } from "@/lib/server-shell";
import {
  canDeleteAcademyParticipant,
  canManageAcademyContent,
  canManageAcademyParticipants,
} from "@/lib/academy";
import { participantSelect } from "@/lib/academy-server";

export const dynamic = "force-dynamic";

export default async function AcademyCmsPage() {
  const { user, activeSprint, sprints, teamMembers, trashCount, financePendingCount } = await requirePageContext();

  const order = [{ sortOrder: "asc" as const }, { createdAt: "asc" as const }];
  let data;
  try {
    data = await Promise.all([
      prisma.academyParticipant.findMany({ orderBy: { createdAt: "desc" }, select: participantSelect }),
      prisma.academyPrompt.findMany({ orderBy: order }),
      prisma.academyVideo.findMany({ orderBy: order }),
    ]);
  } catch (err) {
    // P2021: tabel belum dibuat — skema belum di-push ke database.
    if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2021")) throw err;
    return (
      <AppShell user={user} activeSprint={activeSprint} sprints={sprints} teamMembers={teamMembers} trashCount={trashCount} financePendingCount={financePendingCount}>
        <div className="apple-card mx-auto max-w-xl p-6 text-center">
          <h2 className="font-heading text-[20px] font-bold text-[#1D1D1F]">AI Academy CMS belum siap</h2>
          <p className="mt-2 text-[14px] text-[#6E6E73]">
            Tabel database AI Academy belum dibuat. Minta Super Admin menjalankan <code className="rounded bg-[#F5F5F7] px-1.5 py-0.5 text-[13px]">npm run db:push</code> lalu <code className="rounded bg-[#F5F5F7] px-1.5 py-0.5 text-[13px]">npm run db:seed:academy</code>.
          </p>
        </div>
      </AppShell>
    );
  }
  const [participants, prompts, videos] = data;

  const actor = { role: user.role, division: user.division };
  const permissions = {
    manageParticipants: canManageAcademyParticipants(actor),
    manageContent: canManageAcademyContent(actor),
    deleteParticipants: canDeleteAcademyParticipant(actor),
  };

  const iso = (d: Date | null) => (d ? d.toISOString() : null);

  return (
    <AppShell user={user} activeSprint={activeSprint} sprints={sprints} teamMembers={teamMembers} trashCount={trashCount} financePendingCount={financePendingCount}>
      <div className="space-y-5">
        <div>
          <h2 className="font-heading text-[22px] font-bold tracking-[-0.02em] text-[#1D1D1F]">AI Academy CMS</h2>
          <p className="mt-1 text-[14px] text-[#6E6E73]">
            Verifikasi peserta, terbitkan kode akses, dan kelola Prompt Pack &amp; video yang tayang di karyakita-ai.vercel.app/ai-academy.
          </p>
        </div>
        <AcademyCmsClient
          permissions={permissions}
          participants={participants.map((p) => ({
            ...p,
            verifiedAt: iso(p.verifiedAt),
            createdAt: p.createdAt.toISOString(),
            updatedAt: p.updatedAt.toISOString(),
          }))}
          prompts={prompts.map((p) => ({ ...p, createdAt: p.createdAt.toISOString(), updatedAt: p.updatedAt.toISOString() }))}
          videos={videos.map((v) => ({ ...v, createdAt: v.createdAt.toISOString(), updatedAt: v.updatedAt.toISOString() }))}
        />
      </div>
    </AppShell>
  );
}
