import { NextRequest, NextResponse } from "next/server";
import { FinanceStatus, FinanceType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getActiveSession, unauthorizedResponse } from "@/lib/rbac";
import { createFinanceSchema } from "@/lib/validators";

export async function GET() {
  const session = await getActiveSession();
  if (!session) return unauthorizedResponse();

  const records = await prisma.financeRecord.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      createdBy: {
        select: { id: true, name: true, fullName: true, division: true, avatarColor: true },
      },
      approvedBy: {
        select: { id: true, name: true, fullName: true },
      },
    },
  });

  let totalIncome = 0;
  let totalExpense = 0;
  let totalZakat = 0;
  let pendingCount = 0;

  for (const r of records) {
    if (r.status === FinanceStatus.PENDING) {
      pendingCount += 1;
      continue;
    }
    if (r.status !== FinanceStatus.APPROVED) continue;

    if (r.type === FinanceType.INCOME) totalIncome += r.amount;
    if (r.type === FinanceType.EXPENSE) totalExpense += r.amount;
    if (r.type === FinanceType.ZAKAT_INFAQ) totalZakat += r.amount;
  }

  return NextResponse.json({
    records,
    summary: {
      totalIncome,
      totalExpense,
      totalZakat,
      netBalance: totalIncome - totalExpense - totalZakat,
      pendingCount,
    },
  });
}

export async function POST(req: NextRequest) {
  const session = await getActiveSession();
  if (!session) return unauthorizedResponse();

  const body = await req.json().catch(() => null);
  const parsed = createFinanceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message ?? "Data transaksi keuangan tidak valid.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  const record = await prisma.financeRecord.create({
    data: {
      type: parsed.data.type,
      amount: parsed.data.amount,
      description: parsed.data.description,
      proofUrl: parsed.data.proofUrl,
      createdById: session.user.id,
      status: FinanceStatus.PENDING,
    },
    include: {
      createdBy: {
        select: { id: true, name: true, fullName: true, division: true, avatarColor: true },
      },
      approvedBy: {
        select: { id: true, name: true, fullName: true },
      },
    },
  });

  return NextResponse.json({ record }, { status: 201 });
}
