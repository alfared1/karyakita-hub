import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { dateFromInput } from "@/lib/finance-ledger";
import { LEDGER_WRITER_ROLES, firstIssue, guardLedger, json, leasePatchSchema, serializeLease } from "@/lib/finance-server";

export const dynamic = "force-dynamic";

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const g = await guardLedger(LEDGER_WRITER_ROLES);
  if (!g.ok) return g.response;
  const { id } = await params;
  const parsed = leasePatchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: firstIssue(parsed.error) }, 400);
  const exists = await prisma.managedLeaseContract.findUnique({ where: { id }, select: { id: true } });
  if (!exists) return json({ error: "Kontrak sewa tidak ditemukan." }, 404);

  const { startDate, nextDueDate, notes, ...rest } = parsed.data;
  const row = await prisma.managedLeaseContract.update({
    where: { id },
    data: {
      ...rest,
      ...(startDate ? { startDate: dateFromInput(startDate) } : {}),
      ...(nextDueDate ? { nextDueDate: dateFromInput(nextDueDate) } : {}),
      ...(notes !== undefined ? { notes: notes || null } : {}),
      updatedById: g.user.id,
    },
  });
  return json({ lease: serializeLease(row) });
}
