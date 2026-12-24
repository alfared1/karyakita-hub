import React from "react";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/shared/app-shell";
import { SpreadsheetsClient } from "@/components/spreadsheets/spreadsheets-client";
import { LedgerNotReady } from "@/components/finance-report/ledger-not-ready";
import { prisma } from "@/lib/prisma";
import { requirePageContext } from "@/lib/server-shell";
import { listSubmissions } from "@/lib/finance-submissions";
import { buildCatalogCosts } from "@/lib/finance-catalog-cost";
import { SHEETS, type SheetId } from "@/components/spreadsheets/types";
import { NOT_DELETED, canPurgeLedger, canWriteLedger, isMissingLedgerTable, serializeLease, serializeTransaction } from "@/lib/finance-server";

export const dynamic = "force-dynamic";

/** Workspace Spreadsheets Keuangan (baca-tulis) — eksklusif SUPER_ADMIN & FINANCE_ADMIN. */
export default async function SpreadsheetsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { user, activeSprint, sprints, teamMembers, trashCount, financePendingCount } = await requirePageContext();
  if (!canWriteLedger(user.role)) redirect("/laporan-keuangan");

  const { tab } = await searchParams;
  const initialSheet = (SHEETS.some((s) => s.id === tab) ? tab : "transaksi") as SheetId;
  let submissions: Awaited<ReturnType<typeof listSubmissions>>["submissions"] = [];
  let data: { transactions: ReturnType<typeof serializeTransaction>[]; leases: ReturnType<typeof serializeLease>[]; binCount: number } | null = null;
  try {
    // Baris di Sampah tidak dikirim ke workspace; baris Arsip ikut agar sakelar "Sertakan Data Arsip" bekerja.
    const [transactions, leases, binTxns, binLeases, queue] = await Promise.all([
      prisma.financeTransaction.findMany({ where: NOT_DELETED, orderBy: [{ date: "asc" }, { transactionCode: "asc" }] }),
      prisma.managedLeaseContract.findMany({ where: NOT_DELETED, orderBy: { contractCode: "asc" } }),
      prisma.financeTransaction.count({ where: { deletedAt: { not: null } } }),
      prisma.managedLeaseContract.count({ where: { deletedAt: { not: null } } }),
      listSubmissions(user),
    ]);
    submissions = queue.submissions;
    data = { transactions: transactions.map(serializeTransaction), leases: leases.map(serializeLease), binCount: binTxns + binLeases };
  } catch (err) {
    if (!isMissingLedgerTable(err)) throw err;
  }

  return (
    <AppShell user={user} activeSprint={activeSprint} sprints={sprints} teamMembers={teamMembers} trashCount={trashCount} financePendingCount={financePendingCount}>
      {data ? <SpreadsheetsClient initialTransactions={data.transactions} initialLeases={data.leases} initialBinCount={data.binCount} canPurge={canPurgeLedger(user.role)} initialSubmissions={submissions} currentUserId={user.id} currentUserRole={user.role} initialSheet={initialSheet} catalogCosts={buildCatalogCosts()} /> : <LedgerNotReady />}
    </AppShell>
  );
}
