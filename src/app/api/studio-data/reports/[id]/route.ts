import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { guardStudio, json } from "@/lib/studio-server";
import { getStudioReport, saveReportSchema, saveStudioReport } from "@/lib/studio-reports";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Ctx) {
  const g = await guardStudio("view");
  if (!g.ok) return g.response;
  const report = await getStudioReport((await params).id);
  if (!report) return json({ error: "Laporan tidak ditemukan." }, 404);
  return json({ report });
}

export async function PUT(req: NextRequest, { params }: Ctx) {
  const g = await guardStudio("edit");
  if (!g.ok) return g.response;
  const { id } = await params;
  const exists = await prisma.biReport.findFirst({ where: { id, deletedAt: null }, select: { id: true } });
  if (!exists) return json({ error: "Laporan tidak ditemukan." }, 404);
  const raw = await req.text();
  if (raw.length > 600_000) return json({ error: "Laporan terlalu besar untuk disimpan." }, 413);
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ error: "Format data tidak valid." }, 400);
  }
  const parsed = saveReportSchema.safeParse(body);
  if (!parsed.success) return json({ error: parsed.error.issues[0]?.message ?? "Data laporan tidak valid." }, 400);
  try {
    await saveStudioReport(id, parsed.data);
    return json({ report: await getStudioReport(id) });
  } catch (err) {
    console.error("[studio-data] gagal menyimpan laporan", err instanceof Error ? err.message : err);
    return json({ error: "Laporan gagal disimpan. Coba lagi." }, 500);
  }
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const g = await guardStudio("edit");
  if (!g.ok) return g.response;
  const { id } = await params;
  const done = await prisma.biReport.updateMany({ where: { id, deletedAt: null }, data: { deletedAt: new Date() } });
  if (done.count !== 1) return json({ error: "Laporan tidak ditemukan." }, 404);
  return json({ ok: true });
}
