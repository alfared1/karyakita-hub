import type { NextRequest } from "next/server";
import { guardSheet, json, loadWorkbookFor, saveWorkbook, saveWorkbookSchema, sheetError } from "@/lib/sheet-server";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Ctx) {
  const g = await guardSheet();
  if (!g.ok) return g.response;
  const r = await loadWorkbookFor(g.user, (await params).id);
  if (!r.ok) return sheetError(r);
  return json({ workbook: r.workbook });
}

/** Simpan seluruh tab (autosave). Body dibatasi ±3 MB; baseVersion wajib untuk optimistic locking. */
export async function PUT(req: NextRequest, { params }: Ctx) {
  const g = await guardSheet();
  if (!g.ok) return g.response;
  const raw = await req.text();
  if (raw.length > 3_000_000) return json({ error: "Lembar Kerja terlalu besar untuk disimpan (maks. ±3 MB)." }, 413);
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ error: "Format data tidak valid." }, 400);
  }
  const parsed = saveWorkbookSchema.safeParse(body);
  if (!parsed.success) return json({ error: parsed.error.issues[0]?.message ?? "Data tidak valid." }, 400);
  const r = await saveWorkbook(g.user, (await params).id, parsed.data);
  if (!r.ok) return sheetError(r);
  return json({ version: r.version, tabs: r.tabs, revisionCreated: r.revisionCreated });
}
