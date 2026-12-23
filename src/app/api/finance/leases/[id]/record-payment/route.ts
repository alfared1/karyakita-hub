import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { advanceDueDate, CYCLE_LABEL, dateFromInput, IJARAH_PACKAGES } from "@/lib/finance-ledger";
import {
  LEDGER_WRITER_ROLES,
  firstIssue,
  guardLedger,
  json,
  nextCode,
  recordPaymentSchema,
  serializeLease,
  serializeTransaction,
  withCodeRetry,
} from "@/lib/finance-server";

export const dynamic = "force-dynamic";

/**
 * Catat Bayar → Transaksi: satu prisma.$transaction yang membuat baris PEMASUKAN (WEBTECH)
 * di Data_Transaksi sekaligus memajukan jatuh tempo kontrak (+1 bulan / +1 tahun).
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const g = await guardLedger(LEDGER_WRITER_ROLES);
  if (!g.ok) return g.response;
  const { id } = await params;
  const parsed = recordPaymentSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: firstIssue(parsed.error) }, 400);
  const d = parsed.data;

  const result = await withCodeRetry(() =>
    prisma.$transaction(async (tx) => {
      const lease = await tx.managedLeaseContract.findUnique({ where: { id } });
      if (!lease) return null;
      if (lease.deletedAt || lease.archivedAt) return "binned" as const;
      if (lease.status === "BERHENTI") return "stopped" as const;
      const pkg = IJARAH_PACKAGES[lease.packageType];
      const amount = lease.recurringFeeIdr + (d.includeSetup ? lease.setupFeeIdr : 0);
      const txn = await tx.financeTransaction.create({
        data: {
          transactionCode: await nextCode(tx, "txn", Number(d.date.slice(0, 4))),
          date: dateFromInput(d.date),
          month: d.date.slice(0, 7),
          type: "PEMASUKAN",
          category: "WEBTECH",
          description: `Sewa Terkelola ${pkg.code} ${CYCLE_LABEL[lease.billingCycle]}${d.includeSetup ? " + Setup Awal" : ""} · ${lease.contractCode}`,
          counterparty: lease.clientName,
          paymentMethod: d.paymentMethod,
          amountIdr: amount,
          status: "SELESAI",
          proofUrl: d.proofUrl || null,
          recordedById: g.user.id,
          recordedByName: g.user.fullName || g.user.name,
        },
      });
      const updated = await tx.managedLeaseContract.update({
        where: { id },
        data: { nextDueDate: advanceDueDate(lease.nextDueDate, lease.billingCycle), status: "AKTIF", updatedById: g.user.id },
      });
      return { txn, updated };
    })
  );

  if (result === null) return json({ error: "Kontrak sewa tidak ditemukan." }, 404);
  if (result === "binned") return json({ error: "Kontrak berada di Sampah atau Arsip. Pulihkan dulu sebelum mencatat pembayaran." }, 409);
  if (result === "stopped") return json({ error: "Kontrak sudah berhenti. Aktifkan kembali sebelum mencatat pembayaran." }, 409);
  return json({ transaction: serializeTransaction(result.txn), lease: serializeLease(result.updated) }, 201);
}
