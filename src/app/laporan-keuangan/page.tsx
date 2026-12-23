import React from "react";
import { AppShell } from "@/components/shared/app-shell";
import { LaporanClient } from "@/components/laporan/laporan-client";
import { LedgerNotReady } from "@/components/finance-report/ledger-not-ready";
import { requirePageContext } from "@/lib/server-shell";
import { buildExecutiveSummary, canWriteLedger, isMissingLedgerTable } from "@/lib/finance-server";

export const dynamic = "force-dynamic";

/** Ringkasan Eksekutif Keuangan (baca saja) untuk seluruh 7 Co-Founder: hanya agregat. */
export default async function LaporanKeuanganPage() {
  const { user, activeSprint, sprints, teamMembers, trashCount } = await requirePageContext();
  let summary;
  try {
    summary = await buildExecutiveSummary(null);
  } catch (err) {
    if (!isMissingLedgerTable(err)) throw err;
  }
  return (
    <AppShell user={user} activeSprint={activeSprint} sprints={sprints} teamMembers={teamMembers} trashCount={trashCount}>
      {summary ? <LaporanClient initial={summary} canOpenWorkspace={canWriteLedger(user.role)} /> : <LedgerNotReady />}
    </AppShell>
  );
}
