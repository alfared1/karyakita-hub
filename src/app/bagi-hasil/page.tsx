import React from "react";
import { AppShell } from "@/components/shared/app-shell";
import { BagiHasilClient } from "@/components/bagi-hasil/bagi-hasil-client";
import { requirePageContext } from "@/lib/server-shell";
import { buildSummary, canApproveSyirkah, canMakeSyirkah, canViewSyirkah, getSyirkahConfig, listFounders, listRecords, loadSyirkahUser } from "@/lib/syirkah-server";

export const dynamic = "force-dynamic";

/**
 * Bagi Hasil Syirkah 'Abdan per proyek (Opsi B 40/20/20/20).
 * 7 Co-Founder: Slip Saya, Ledger (terkunci & dicairkan), Simulator. CFO & CEO: Maker-Checker penuh.
 */
export default async function BagiHasilPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  const { user, activeSprint, sprints, teamMembers, trashCount, financePendingCount } = await requirePageContext();
  const viewer = await loadSyirkahUser(user.id);
  const allowed = !!viewer && canViewSyirkah(viewer);
  let content: React.ReactNode;
  if (!allowed || !viewer) {
    content = (
      <div className="mx-auto max-w-lg rounded-3xl border border-[#E2EAE6] bg-white p-6 text-center" data-bagi-hasil-denied="">
        <h2 className="font-heading text-[20px] font-bold text-[#111C18]">Khusus 7 Co-Founder</h2>
        <p className="mt-2 text-[14px] leading-relaxed text-[#4A5D56]">
          Bagi Hasil Syirkah &lsquo;Abdan hanya dapat dibuka oleh Mitra Pendiri KaryaKita. Hubungi CFO bila Anda merasa seharusnya memiliki akses.
        </p>
      </div>
    );
  } else {
    const [records, summary, config, founders] = await Promise.all([listRecords(viewer), buildSummary(viewer), getSyirkahConfig(), listFounders()]);
    const canMake = canMakeSyirkah(viewer.role);
    const initialTab = tab === "ledger" || tab === "buat" || (tab === "pengaturan" && canMake) ? tab : "slip";
    content = (
      <BagiHasilClient
        initial={{ records, summary, config, founders }}
        viewer={{ id: viewer.id, name: viewer.name, role: viewer.role }}
        canMake={canMake}
        canApprove={canApproveSyirkah(viewer.role)}
        initialTab={initialTab}
      />
    );
  }
  return (
    <AppShell user={user} activeSprint={activeSprint} sprints={sprints} teamMembers={teamMembers} trashCount={trashCount} financePendingCount={financePendingCount}>
      {content}
    </AppShell>
  );
}
