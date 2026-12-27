import type { NextRequest } from "next/server";
import { z } from "zod";
import { errorResponse, getRecord, guardSyirkah, json, readBody, recordInputSchema, updateDraft } from "@/lib/syirkah-server";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };
const idRe = /^[A-Za-z0-9_-]{6,40}$/;

export async function GET(_req: NextRequest, { params }: Ctx) {
  const g = await guardSyirkah("view");
  if (!g.ok) return g.response;
  const { id } = await params;
  const record = idRe.test(id) ? await getRecord(g.user, id) : null;
  if (!record) return json({ error: "Perhitungan tidak ditemukan." }, 404);
  return json({ record });
}

/** PUT — ubah draf `{ input, useLatestConfig? }` (Maker). */
export async function PUT(req: NextRequest, { params }: Ctx) {
  const g = await guardSyirkah("make");
  if (!g.ok) return g.response;
  const { id } = await params;
  if (!idRe.test(id)) return json({ error: "Perhitungan tidak ditemukan." }, 404);
  try {
    const body = z.object({ input: recordInputSchema, useLatestConfig: z.boolean().default(false) }).strict().parse(await readBody(req));
    return json({ record: await updateDraft(g.user, id, body.input, body.useLatestConfig) });
  } catch (err) {
    return errorResponse(err);
  }
}
