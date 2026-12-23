import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { advanceDueDate, dateFromInput, IJARAH_PACKAGES, recurringFee } from "@/lib/finance-ledger";
import { LEDGER_WRITER_ROLES, firstIssue, guardLedger, json, leaseCreateSchema, nextCode, serializeLease, withCodeRetry } from "@/lib/finance-server";

export const dynamic = "force-dynamic";

export async function GET() {
  const g = await guardLedger(LEDGER_WRITER_ROLES);
  if (!g.ok) return g.response;
  const rows = await prisma.managedLeaseContract.findMany({ orderBy: { contractCode: "asc" } });
  return json({ leases: rows.map(serializeLease) });
}

/** Kontrak baru: tarif setup & berkala otomatis mengikuti tarif resmi paket bila tidak diisi. */
export async function POST(req: NextRequest) {
  const g = await guardLedger(LEDGER_WRITER_ROLES);
  if (!g.ok) return g.response;
  const parsed = leaseCreateSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: firstIssue(parsed.error) }, 400);
  const d = parsed.data;
  const start = dateFromInput(d.startDate);
  const row = await withCodeRetry(() =>
    prisma.$transaction(async (tx) =>
      tx.managedLeaseContract.create({
        data: {
          contractCode: await nextCode(tx, "lease", Number(d.startDate.slice(0, 4))),
          clientName: d.clientName,
          packageType: d.packageType,
          billingCycle: d.billingCycle,
          setupFeeIdr: d.setupFeeIdr ?? IJARAH_PACKAGES[d.packageType].setupIdr,
          recurringFeeIdr: d.recurringFeeIdr ?? recurringFee(d.packageType, d.billingCycle),
          startDate: start,
          nextDueDate: d.nextDueDate ? dateFromInput(d.nextDueDate) : advanceDueDate(start, d.billingCycle),
          notes: d.notes || null,
          createdById: g.user.id,
        },
      })
    )
  );
  return json({ lease: serializeLease(row) }, 201);
}
