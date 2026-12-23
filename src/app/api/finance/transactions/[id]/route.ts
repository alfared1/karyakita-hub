import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { dateFromInput } from "@/lib/finance-ledger";
import { LEDGER_WRITER_ROLES, firstIssue, guardLedger, json, serializeTransaction, transactionPatchSchema } from "@/lib/finance-server";

export const dynamic = "force-dynamic";

/**
 * Ubah sel transaksi. Tidak ada hapus permanen: pembatalan hanya mengubah status menjadi
 * DIBATALKAN dengan alasan wajib, dan baris yang sudah dibatalkan terkunci dari perubahan.
 */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const g = await guardLedger(LEDGER_WRITER_ROLES);
  if (!g.ok) return g.response;
  const { id } = await params;
  const parsed = transactionPatchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: firstIssue(parsed.error) }, 400);

  const current = await prisma.financeTransaction.findUnique({ where: { id } });
  if (!current) return json({ error: "Transaksi tidak ditemukan." }, 404);
  if (current.status === "DIBATALKAN") return json({ error: "Transaksi yang sudah dibatalkan tidak dapat diubah." }, 409);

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
