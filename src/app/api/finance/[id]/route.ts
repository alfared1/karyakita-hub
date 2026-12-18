import { NextRequest, NextResponse } from "next/server";
import { FinanceStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  canApproveFinance,
  forbiddenResponse,
  getActiveSession,
  unauthorizedResponse,
} from "@/lib/rbac";
import { reviewFinanceSchema } from "@/lib/validators";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getActiveSession();
  if (!session) return unauthorizedResponse();

  if (!canApproveFinance(session.user.role)) {
    return forbiddenResponse(
      "Hanya Admin Keuangan atau Super Admin yang dapat memverifikasi transaksi."
    );
  }

  const { id } = await context.params;
  const existing = await prisma.financeRecord.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Catatan keuangan tidak ditemukan." }, { status: 404 });
  }

  if (existing.status !== FinanceStatus.PENDING) {
    return NextResponse.json(
      { error: "Transaksi ini sudah diverifikasi sebelumnya." },
      { status: 400 }
    );
  }

  // Maker-Checker ketat: pencatat transaksi tidak dapat menyetujui transaksinya sendiri
  if (existing.createdById === session.user.id) {
    return forbiddenResponse(
      "Prinsip Maker-Checker: pencatat transaksi tidak dapat menyetujui transaksinya sendiri."
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = reviewFinanceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Status verifikasi tidak valid." },
      { status: 400 }
    );
  }

  const record = await prisma.financeRecord.update({
    where: { id },
    data: {
      status: parsed.data.status,
      approvedById: session.user.id,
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

  return NextResponse.json({ record });
}
