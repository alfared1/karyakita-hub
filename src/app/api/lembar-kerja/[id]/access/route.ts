import type { NextRequest } from "next/server";
import { Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { canManageWorkbook, canUseFinanceSheetTemplate } from "@/lib/sheet-access";
import { accessSchema, guardSheet, json } from "@/lib/sheet-server";

export const dynamic = "force-dynamic";

/** Atur Akses: mode akses, role yang diizinkan, dan divisi. Hanya pengelola workbook. */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const g = await guardSheet();
  if (!g.ok) return g.response;
  const { id } = await params;
  const parsed = accessSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json({ error: "Pengaturan akses tidak valid." }, 400);
  const wb = await prisma.sheetWorkbook.findUnique({ where: { id }, select: { ownerId: true, division: true, accessMode: true, allowedRoles: true, deletedAt: true, archivedAt: true } });
  if (!wb || wb.deletedAt) return json({ error: "Lembar Kerja tidak ditemukan." }, 404);
  if (!canManageWorkbook(g.user, wb)) return json({ error: "Pengaturan akses hanya untuk pemilik, Admin Operasional, atau Super Admin." }, 403);
  if (wb.archivedAt) return json({ error: "Lembar Kerja sedang diarsipkan — keluarkan dari Arsip untuk mengubah akses." }, 409);
  const { accessMode } = parsed.data;
  const division = parsed.data.division ?? wb.division;
  if (division === "KEUANGAN" && wb.division !== "KEUANGAN" && !canUseFinanceSheetTemplate(g.user)) {
    return json({ error: "Divisi Keuangan khusus Super Admin & Admin Keuangan." }, 403);
  }
  // Super Admin selalu dapat membuka; daftar role hanya berlaku untuk mode Terbatas.
  const allowedRoles = accessMode === "ROLE_RESTRICTED" ? [...new Set([Role.SUPER_ADMIN as string, ...parsed.data.allowedRoles])] : [];
  const updated = await prisma.sheetWorkbook.update({ where: { id }, data: { accessMode, allowedRoles, division }, select: { accessMode: true, allowedRoles: true, division: true } });
  return json(updated);
}
