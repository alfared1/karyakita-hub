import React from "react";
import { AppShell } from "@/components/shared/app-shell";
import { LeadsClient } from "@/components/klien/leads-client";
import { prisma } from "@/lib/prisma";
import { requirePageContext } from "@/lib/server-shell";

export const dynamic = "force-dynamic";

interface KlienPageProps {
  searchParams: Promise<{ leadId?: string }>;
}

export default async function KlienPage({ searchParams }: KlienPageProps) {
  const { user, activeSprint, sprints, teamMembers, trashCount, financePendingCount } = await requirePageContext();
  const params = await searchParams;

  const [leads, members] = await Promise.all([
    prisma.clientLead.findMany({
      where: { deletedAt: null },
      orderBy: { updatedAt: "desc" },
      include: {
        pic: {
          select: {
            id: true,
            name: true,
            fullName: true,
            division: true,
            avatarColor: true,
          },
        },
      },
    }),
    prisma.user.findMany({
      where: { isActive: true },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        name: true,
        fullName: true,
        division: true,
      },
    }),
  ]);

  const serializedLeads = leads.map((l) => ({
    ...l,
    nextFollowUp: l.nextFollowUp ? l.nextFollowUp.toISOString() : null,
  }));

  return (
    <AppShell
      user={user}
      activeSprint={activeSprint}
      sprints={sprints}
      teamMembers={teamMembers}
      trashCount={trashCount} financePendingCount={financePendingCount}
    >
      <div className="space-y-5">
        <div>
          <h2 className="font-heading text-[22px] font-bold tracking-[-0.02em] text-[#1D1D1F]">
            Prospek Klien &amp; Umpan Cepat
          </h2>
          <p className="mt-1 text-[14px] text-[#6E6E73]">
            Pilih prospek untuk mengedit catatan, membuka demo produk, dan memperbarui tahap kesepakatan.
          </p>
        </div>

        <LeadsClient
          initialLeads={serializedLeads}
          members={members}
          currentUser={{ id: user.id, role: user.role }}
          initialLeadId={params.leadId}
        />
      </div>
    </AppShell>
  );
}
