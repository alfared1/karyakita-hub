import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { dateFromInput } from "@/lib/finance-ledger";
import {
  ACTION_DONE,
  LEDGER_PURGE_ROLES,
  LEDGER_WRITER_ROLES,
  actionConflict,
  actionData,
  firstIssue,
  guardLedger,
  json,
  leasePatchSchema,
  ledgerActionSchema,
  purgeSchema,
  serializeLease,
} from "@/lib/finance-server";

export const dynamic = "force-dynamic";

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const g = await guardLedger(LEDGER_WRITER_ROLES);
  if (!g.ok) return g.response;
  const { id } = await params;
  const body = await req.json().catch(() => null);

  // Aksi Sampah & Arsip: SOFT_DELETE | ARCHIVE | UNARCHIVE | RESTORE
  if (body && typeof body === "object" && "action" in body) {
    const act = ledgerActionSchema.safeParse(body);
    if (!act.success) return json({ error: firstIssue(act.error) }, 400);
    const row = await prisma.managedLeaseContract.findUnique({ where: { id }, select: { archivedAt: true, deletedAt: true } });
    if (!row) return json({ error: "Kontrak sewa tidak ditemukan." }, 404);
    const conflict = actionConflict(row, act.data.action);
    if (conflict) return json({ error: conflict }, 409);
    const updated = await prisma.managedLeaseContract.update({ where: { id }, data: actionData(act.data, g.user) });
    return json({ lease: serializeLease(updated), message: `${updated.contractCode} ${ACTION_DONE[act.data.action]}.` });
  }

  const parsed = leasePatchSchema.safeParse(body);
  if (!parsed.success) return json({ error: firstIssue(parsed.error) }, 400);
  const exists = await prisma.managedLeaseContract.findUnique({ where: { id }, select: { id: true, archivedAt: true, deletedAt: true } });
  if (!exists) return json({ error: "Kontrak sewa tidak ditemukan." }, 404);
  if (exists.deletedAt || exists.archivedAt) return json({ error: "Kontrak ini berada di Sampah atau Arsip. Pulihkan dulu sebelum mengubahnya." }, 409);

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

/** Hapus permanen kontrak — eksklusif SUPER_ADMIN, hanya dari Sampah, wajib mengetik ulang kode kontrak. */
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const g = await guardLedger(LEDGER_PURGE_ROLES, "Hapus permanen khusus Super Admin (CEO & CTO).");
  if (!g.ok) return g.response;
  const { id } = await params;
  const parsed = purgeSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: firstIssue(parsed.error) }, 400);

  const row = await prisma.managedLeaseContract.findUnique({ where: { id }, select: { contractCode: true, deletedAt: true } });
  if (!row) return json({ error: "Kontrak sewa tidak ditemukan." }, 404);
  if (!row.deletedAt) return json({ error: "Pindahkan kontrak ke Sampah dulu sebelum menghapus permanen." }, 400);
  if (parsed.data.confirmCode !== row.contractCode) return json({ error: `Kode konfirmasi tidak cocok. Ketik ${row.contractCode} persis.` }, 400);

  const done = await prisma.managedLeaseContract.deleteMany({ where: { id, deletedAt: { not: null }, contractCode: parsed.data.confirmCode } });
  if (done.count !== 1) return json({ error: "Item berubah sebelum dihapus. Muat ulang lalu coba lagi." }, 409);
  return json({ ok: true, message: `${row.contractCode} dihapus permanen.` });
}
