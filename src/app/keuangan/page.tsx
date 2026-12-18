import React from "react";
import { AppShell } from "@/components/shared/app-shell";
import { FinanceClient } from "@/components/keuangan/finance-client";
import { prisma } from "@/lib/prisma";
import { requirePageContext } from "@/lib/server-shell";

export const dynamic = "force-dynamic";

export default async function KeuanganPage() {
  const { user, activeSprint, sprints, teamMembers, trashCount } = await requirePageContext();

  const records = await prisma.financeRecord.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      createdBy: {
        select: {
          id: true,
          name: true,
          fullName: true,
          division: true,
          avatarColor: true,
        },
      },
      approvedBy: {
        select: { id: true, name: true, fullName: true },
      },
    },
  });

  const serialized = records.map((r) => ({
    ...r,
    createdAt: r.createdAt.toISOString(),
  }));

  return (
    <AppShell
      user={user}
      activeSprint={activeSprint}
      sprints={sprints}
      teamMembers={teamMembers}
      trashCount={trashCount}
    >
      <div className="space-y-5">
        <div>
          <h2 className="font-heading text-[22px] font-bold tracking-[-0.02em] text-[#1D1D1F]">
            Keuangan &amp; Kas Studio
          </h2>
          <p className="mt-1 text-[14px] text-[#6E6E73]">
            Catat pemasukan, pengeluaran, dan sisihan zakat/infaq dengan aturan persetujuan Maker-Checker.
          </p>
        </div>

        <FinanceClient
          initialRecords={serialized}
          currentUser={{ id: user.id, role: user.role }}
        />
      </div>
    </AppShell>
  );
}
