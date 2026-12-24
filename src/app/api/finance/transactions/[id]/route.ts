import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { dateFromInput, isActivePayment } from "@/lib/finance-ledger";
import {
  ACTION_DONE,
  LEDGER_PURGE_ROLES,
  LEDGER_WRITER_ROLES,
  actionConflict,
  actionData,
  firstIssue,
  guardLedger,
  json,
  ledgerActionSchema,
  purgeSchema,
  serializeTransaction,
  transactionPatchSchema,
} from "@/lib/finance-server";

export const dynamic = "force-dynamic";

/**
 * Ubah sel transaksi. Pembatalan mengubah status menjadi DIBATALKAN dengan alasan wajib, dan baris
 * yang sudah dibatalkan terkunci dari perubahan isi.
 * Body `{ action }` menjalankan aksi Sampah & Arsip (SOFT_DELETE | ARCHIVE | UNARCHIVE | RESTORE),
 * yang tetap berlaku untuk baris Dibatalkan.
 */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const g = await guardLedger(LEDGER_WRITER_ROLES);
  if (!g.ok) return g.response;
  const { id } = await params;
  const body = await req.json().catch(() => null);

  if (body && typeof body === "object" && "action" in body) {
    const act = ledgerActionSchema.safeParse(body);
    if (!act.success) return json({ error: firstIssue(act.error) }, 400);
    const row = await prisma.financeTransaction.findUnique({ where: { id }, select: { archivedAt: true, deletedAt: true } });
    if (!row) return json({ error: "Transaksi tidak ditemukan." }, 404);
    const conflict = actionConflict(row, act.data.action);
    if (conflict) return json({ error: conflict }, 409);
    const updated = await prisma.financeTransaction.update({ where: { id }, data: actionData(act.data, g.user) });
    return json({ transaction: serializeTransaction(updated), message: `${updated.transactionCode} ${ACTION_DONE[act.data.action]}.` });
  }

  const parsed = transactionPatchSchema.safeParse(body);
  if (!parsed.success) return json({ error: firstIssue(parsed.error) }, 400);

  const current = await prisma.financeTransaction.findUnique({ where: { id } });
  if (!current) return json({ error: "Transaksi tidak ditemukan." }, 404);
  if (current.deletedAt || current.archivedAt) return json({ error: "Transaksi ini berada di Sampah atau Arsip. Pulihkan dulu sebelum mengubah isinya." }, 409);
  if (current.status === "DIBATALKAN") return json({ error: "Transaksi yang sudah dibatalkan tidak dapat diubah." }, 409);
  if (parsed.data.paymentMethod && !isActivePayment(parsed.data.paymentMethod) && parsed.data.paymentMethod !== current.paymentMethod) {
    return json({ error: "Metode pembayaran lama tidak bisa dipilih lagi. Pilih Transfer BSI, QRIS, atau Tunai." }, 400);
  }

  const { date, cancelReason, proofUrl, ...rest } = parsed.data;
  const row = await prisma.financeTransaction.update({
    where: { id },
    data: {
      ...rest,
      ...(date ? { date: dateFromInput(date), month: date.slice(0, 7) } : {}),
      ...(proofUrl !== undefined ? { proofUrl: proofUrl || null } : {}),
      ...(rest.status === "DIBATALKAN" ? { cancelReason } : {}),
      updatedById: g.user.id,
    },
  });
  return json({ transaction: serializeTransaction(row) });
}

/**
 * Hapus permanen — eksklusif SUPER_ADMIN, hanya untuk item yang sudah di Sampah, dan wajib
 * mengetik ulang kode transaksi persis. Satu deleteMany bersyarat agar tidak ada celah balapan.
 */
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const g = await guardLedger(LEDGER_PURGE_ROLES, "Hapus permanen khusus Super Admin (CEO & CTO).");
  if (!g.ok) return g.response;
  const { id } = await params;
  const parsed = purgeSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: firstIssue(parsed.error) }, 400);

  const row = await prisma.financeTransaction.findUnique({ where: { id }, select: { transactionCode: true, deletedAt: true } });
  if (!row) return json({ error: "Transaksi tidak ditemukan." }, 404);
  if (!row.deletedAt) return json({ error: "Pindahkan transaksi ke Sampah dulu sebelum menghapus permanen." }, 400);
  if (parsed.data.confirmCode !== row.transactionCode) return json({ error: `Kode konfirmasi tidak cocok. Ketik ${row.transactionCode} persis.` }, 400);

  const done = await prisma.financeTransaction.deleteMany({ where: { id, deletedAt: { not: null }, transactionCode: parsed.data.confirmCode } });
  if (done.count !== 1) return json({ error: "Item berubah sebelum dihapus. Muat ulang lalu coba lagi." }, 409);
  return json({ ok: true, message: `${row.transactionCode} dihapus permanen.` });
}
