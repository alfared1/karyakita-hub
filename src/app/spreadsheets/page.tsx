import React from "react";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/shared/app-shell";
import { SpreadsheetsClient } from "@/components/spreadsheets/spreadsheets-client";
import { LedgerNotReady } from "@/components/finance-report/ledger-not-ready";
import { prisma } from "@/lib/prisma";
import { requirePageContext } from "@/lib/server-shell";
import { canWriteLedger, isMissingLedgerTable, serializeLease, serializeTransaction } from "@/lib/finance-server";

export const dynamic = "force-dynamic";

/** Workspace Spreadsheets Keuangan (baca-tulis) — eksklusif SUPER_ADMIN & FINANCE_ADMIN. */
export default async function SpreadsheetsPage() {
  const { user, activeSprint, sprints, teamMembers, trashCount } = await requirePageContext();
  if (!canWriteLedger(user.role)) redirect("/laporan-keuangan");

  let data: { transactions: ReturnType<typeof serializeTransaction>[]; leases: ReturnType<typeof serializeLease>[] } | null = null;
  try {
    const [transactions, leases] = await Promise.all([
      prisma.financeTransaction.findMany({ orderBy: [{ date: "asc" }, { transactionCode: "asc" }] }),
      prisma.managedLeaseContract.findMany({ orderBy: { contractCode: "asc" } }),
    ]);
    data = { transactions: transactions.map(serializeTransaction), leases: leases.map(serializeLease) };
  } catch (err) {
    if (!isMissingLedgerTable(err)) throw err;
  }

  return (
    <AppShell user={user} activeSprint={activeSprint} sprints={sprints} teamMembers={teamMembers} trashCount={trashCount}>
      {data ? <SpreadsheetsClient initialTransactions={data.transactions} initialLeases={data.leases} /> : <LedgerNotReady />}
    </AppShell>
  );
}
