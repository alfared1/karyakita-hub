import type { NextRequest } from "next/server";
import { guardSheet, json, loadWorkbookFor, patchCells, patchCellsSchema, saveWorkbook, saveWorkbookSchema, sheetError } from "@/lib/sheet-server";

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
  const body = await readJson(req);
  if (!body.ok) return body.response;
  const parsed = saveWorkbookSchema.safeParse(body.data);
  if (!parsed.success) return json({ error: parsed.error.issues[0]?.message ?? "Data tidak valid." }, 400);
  const r = await saveWorkbook(g.user, (await params).id, parsed.data);
  if (!r.ok) return sheetError(r);
  return json({ version: r.version, tabs: r.tabs, revisionCreated: r.revisionCreated });
}

/**
 * Simpan per sel (cellPatches): hanya sel yang berubah dikirim lalu digabung ke data terbaru,
 * jadi dua anggota yang menyunting sel berbeda tidak saling menimpa.
 */
export async function PATCH(req: NextRequest, { params }: Ctx) {
  const g = await guardSheet();
  if (!g.ok) return g.response;
  const body = await readJson(req);
  if (!body.ok) return body.response;
  const parsed = patchCellsSchema.safeParse(body.data);
  if (!parsed.success) return json({ error: parsed.error.issues[0]?.message ?? "Data tidak valid." }, 400);
  const r = await patchCells(g.user, (await params).id, parsed.data);
  if (!r.ok) return sheetError(r);
  return json({ version: r.version, tabs: r.tabs, conflicts: r.conflicts, applied: r.applied, revisionCreated: r.revisionCreated });
}

async function readJson(req: NextRequest): Promise<{ ok: true; data: unknown } | { ok: false; response: Response }> {
  const raw = await req.text();
  if (raw.length > 3_000_000) return { ok: false, response: json({ error: "Lembar Kerja terlalu besar untuk disimpan (maks. ±3 MB)." }, 413) };
  try {
    return { ok: true, data: JSON.parse(raw) };
  } catch {
    return { ok: false, response: json({ error: "Format data tidak valid." }, 400) };
  }
}
