import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { guardStudio, json } from "@/lib/studio-server";
import { isLiveType, isSheetKey, LIVE_SCHEMA, loadSourceData, readCalculatedFields, readFields, validateCalculatedFields } from "@/lib/bi-connectors";
import { BI_SOURCE_LABEL } from "@/lib/bi-engine";
import { canAccessFinanceSource, FINANCE_LOCKED_MESSAGE } from "@/lib/studio-access";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ key: string }> };

/** Simpan daftar Metrik Rumus untuk satu sumber data (divalidasi parser aman di server). */
export async function PATCH(req: NextRequest, { params }: Ctx) {
  const g = await guardStudio("edit");
  if (!g.ok) return g.response;
  const { key } = await params;
  if (key === "LIVE_FINANCE" && !canAccessFinanceSource(g.user)) return json({ error: FINANCE_LOCKED_MESSAGE }, 403);
  const body = (await req.json().catch(() => null)) as { calculatedFields?: unknown } | null;
  const calcs = readCalculatedFields(body?.calculatedFields);
  if (!Array.isArray(body?.calculatedFields)) return json({ error: "Daftar metrik tidak valid." }, 400);
  try {
    if (isLiveType(key)) {
      validateCalculatedFields(LIVE_SCHEMA[key].fields, calcs);
      const row = await prisma.biDataSource.findFirst({ where: { type: key }, select: { id: true } });
      if (row) await prisma.biDataSource.update({ where: { id: row.id }, data: { calculatedFieldsJson: calcs as object[] } });
      else await prisma.biDataSource.create({ data: { name: BI_SOURCE_LABEL[key], type: key, schemaJson: [], calculatedFieldsJson: calcs as object[], createdById: g.user.id } });
    } else if (isSheetKey(key)) {
      // Metrik Rumus untuk tab Lembar Kerja disimpan per kunci sumber (SHEET:<tabId>).
      const loaded = await loadSourceData(key, g.user);
      if (!loaded.ok) return json({ error: loaded.error }, loaded.status);
      validateCalculatedFields(loaded.source.fields, calcs);
      const row = await prisma.biDataSource.findFirst({ where: { type: "LIVE_SHEET", name: key }, select: { id: true } });
      if (row) await prisma.biDataSource.update({ where: { id: row.id }, data: { calculatedFieldsJson: calcs as object[] } });
      else await prisma.biDataSource.create({ data: { name: key, type: "LIVE_SHEET", schemaJson: [], calculatedFieldsJson: calcs as object[], createdById: g.user.id } });
    } else {
      const src = await prisma.biDataSource.findUnique({ where: { id: key }, select: { type: true, schemaJson: true } });
      if (!src || src.type !== "CSV_UPLOAD") return json({ error: "Sumber data tidak ditemukan." }, 404);
      validateCalculatedFields(readFields(src.schemaJson), calcs);
      await prisma.biDataSource.update({ where: { id: key }, data: { calculatedFieldsJson: calcs as object[] } });
    }
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "Metrik tidak valid." }, 400);
  }
  return json({ calculatedFields: calcs });
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const g = await guardStudio("edit");
  if (!g.ok) return g.response;
  const { key } = await params;
  if (isLiveType(key) || isSheetKey(key)) return json({ error: "Sumber data live tidak dapat dihapus." }, 400);
  const done = await prisma.biDataSource.deleteMany({ where: { id: key, type: "CSV_UPLOAD" } });
  if (done.count !== 1) return json({ error: "Sumber data tidak ditemukan." }, 404);
  return json({ ok: true });
}
