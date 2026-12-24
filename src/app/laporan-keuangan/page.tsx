import React from "react";
import { AppShell } from "@/components/shared/app-shell";
import { LaporanClient } from "@/components/laporan/laporan-client";
import { LedgerNotReady } from "@/components/finance-report/ledger-not-ready";
import { requirePageContext } from "@/lib/server-shell";
import { buildExecutiveSummary, canWriteLedger, isMissingLedgerTable } from "@/lib/finance-server";
import { listSubmissions } from "@/lib/finance-submissions";

export const dynamic = "force-dynamic";

/**
 * Ringkasan Eksekutif Keuangan (baca saja) untuk seluruh 7 Co-Founder: hanya agregat dari Pembukuan.
 * Tab "Pengajuan Saya" memuat pengajuan Maker-Checker milik pengguna yang login saja.
 */
export default async function LaporanKeuanganPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  const { user, activeSprint, sprints, teamMembers, trashCount, financePendingCount } = await requirePageContext();
  let summary;
  let mine: Awaited<ReturnType<typeof listSubmissions>>["submissions"] = [];
  try {
    [summary, { submissions: mine }] = await Promise.all([buildExecutiveSummary(null), listSubmissions(user, null, { mine: true })]);
  } catch (err) {
    if (!isMissingLedgerTable(err)) throw err;
  }
  return (
    <AppShell user={user} activeSprint={activeSprint} sprints={sprints} teamMembers={teamMembers} trashCount={trashCount} financePendingCount={financePendingCount}>
      {summary ? <LaporanClient initial={summary} canOpenWorkspace={canWriteLedger(user.role)} initialMine={mine} initialTab={tab === "pengajuan" ? "pengajuan" : tab === "rincian" && canWriteLedger(user.role) ? "rincian" : "ringkasan"} role={user.role} /> : <LedgerNotReady />}
    </AppShell>
  );
}
