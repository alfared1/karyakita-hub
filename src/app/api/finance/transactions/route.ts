import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { dateFromInput } from "@/lib/finance-ledger";
import { verifierRoleLabel } from "@/lib/finance-proof-shared";
import {
  ACTIVE_ONLY,
  LEDGER_WRITER_ROLES,
  NOT_DELETED,
  firstIssue,
  guardLedger,
  json,
  nextCode,
  serializeTransaction,
  transactionCreateSchema,
  withCodeRetry,
} from "@/lib/finance-server";

export const dynamic = "force-dynamic";

/**
 * Baris aktif Data_Transaksi (khusus SUPER_ADMIN & FINANCE_ADMIN). Baris di Sampah tidak pernah ikut;
 * baris Arsip hanya ikut dengan ?includeArchived=true (sakelar "Sertakan Data Arsip" di Ringkasan Keuangan).
 */
export async function GET(req: NextRequest) {
  const g = await guardLedger(LEDGER_WRITER_ROLES);
  if (!g.ok) return g.response;
  const month = req.nextUrl.searchParams.get("month");
  const includeArchived = req.nextUrl.searchParams.get("includeArchived") === "true";
  const rows = await prisma.financeTransaction.findMany({
    where: { ...(includeArchived ? NOT_DELETED : ACTIVE_ONLY), ...(month && /^\d{4}-\d{2}$/.test(month) ? { month } : {}) },
    orderBy: [{ date: "asc" }, { transactionCode: "asc" }],
  });
  return json({ transactions: rows.map(serializeTransaction) });
}

export async function POST(req: NextRequest) {
  const g = await guardLedger(LEDGER_WRITER_ROLES);
  if (!g.ok) return g.response;
  const parsed = transactionCreateSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: firstIssue(parsed.error) }, 400);
  const d = parsed.data;
  const row = await withCodeRetry(() =>
    prisma.$transaction(async (tx) =>
      tx.financeTransaction.create({
        data: {
          transactionCode: await nextCode(tx, "txn", Number(d.date.slice(0, 4))),
          date: dateFromInput(d.date),
          month: d.date.slice(0, 7),
          type: d.type,
          category: d.category,
          description: d.description,
          counterparty: d.counterparty,
          paymentMethod: d.paymentMethod,
          amountIdr: d.amountIdr,
          status: d.status,
          proofUrl: d.proofUrl || null,
          recordedById: g.user.id,
          recordedByName: g.user.fullName || g.user.name,
          // Dicatat langsung oleh CEO/CFO (pemeriksa) = terverifikasi oleh pencatat.
          verifiedById: g.user.id,
          verifiedByName: g.user.fullName || g.user.name,
          verifiedByRole: verifierRoleLabel(g.user.role),
          verifiedAt: new Date(),
          verificationNote: "Dicatat langsung di Pembukuan",
        },
      })
    )
  );
  return json({ transaction: serializeTransaction(row) }, 201);
}
