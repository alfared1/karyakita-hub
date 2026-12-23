import { prisma } from "@/lib/prisma";
import { CATEGORY_LABEL, CYCLE_LABEL, IJARAH_PACKAGES } from "@/lib/finance-ledger";
import { LEDGER_WRITER_ROLES, guardLedger, isMissingLedgerTable, json } from "@/lib/finance-server";
import type { TrashArchiveItem } from "@/components/spreadsheets/types";

export const dynamic = "force-dynamic";

/**
 * Daftar gabungan Sampah (deletedAt terisi) dan Arsip (archivedAt terisi, belum di Sampah)
 * untuk transaksi & kontrak sewa, terbaru dulu. Eksklusif SUPER_ADMIN & FINANCE_ADMIN.
 */
export async function GET() {
  const g = await guardLedger(LEDGER_WRITER_ROLES);
  if (!g.ok) return g.response;
  try {
    const binned = { OR: [{ deletedAt: { not: null } }, { archivedAt: { not: null } }] };
    const [txns, leases] = await Promise.all([
      prisma.financeTransaction.findMany({ where: binned }),
      prisma.managedLeaseContract.findMany({ where: binned }),
    ]);

    const items: TrashArchiveItem[] = [
      ...txns.map((t) => {
        const trash = t.deletedAt !== null;
        return {
          kind: "txn" as const,
          id: t.id,
          code: t.transactionCode,
          title: t.description,
          subtitle: `${CATEGORY_LABEL[t.category]} · ${t.counterparty}`,
          amountIdr: t.amountIdr,
          flow: t.type === "PEMASUKAN" ? ("in" as const) : ("out" as const),
          state: trash ? ("trash" as const) : ("archive" as const),
          actorName: trash ? t.deletedByName : t.archivedByName,
          at: (trash ? t.deletedAt! : t.archivedAt!).toISOString(),
          reason: trash ? t.deleteReason : null,
          cancelled: t.status === "DIBATALKAN",
        };
      }),
      ...leases.map((l) => {
        const trash = l.deletedAt !== null;
        return {
          kind: "lease" as const,
          id: l.id,
          code: l.contractCode,
          title: l.clientName,
          subtitle: `${IJARAH_PACKAGES[l.packageType].code} · ${CYCLE_LABEL[l.billingCycle]}`,
          amountIdr: l.recurringFeeIdr,
          flow: "lease" as const,
          state: trash ? ("trash" as const) : ("archive" as const),
          actorName: trash ? l.deletedByName : l.archivedByName,
          at: (trash ? l.deletedAt! : l.archivedAt!).toISOString(),
          reason: trash ? l.deleteReason : null,
          cancelled: false,
        };
      }),
    ].sort((a, b) => b.at.localeCompare(a.at) || a.code.localeCompare(b.code));

    const trash = items.filter((i) => i.state === "trash").length;
    return json({ items, counts: { trash, archive: items.length - trash } });
  } catch (err) {
    if (isMissingLedgerTable(err)) return json({ error: "Kolom Sampah & Arsip belum tersedia di database." }, 503);
    throw err;
  }
}
