import type { NextRequest } from "next/server";
import { actionSchema, errorResponse, guardSyirkah, json, readBody, runAction } from "@/lib/syirkah-server";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

/** POST — alur Maker-Checker: submit · approve · return · reopen · release · delete · restore. Hak per aksi dicek di server. */
export async function POST(req: NextRequest, { params }: Ctx) {
  const g = await guardSyirkah("make");
  if (!g.ok) return g.response;
  const { id } = await params;
  if (!/^[A-Za-z0-9_-]{6,40}$/.test(id)) return json({ error: "Perhitungan tidak ditemukan." }, 404);
  try {
    const action = actionSchema.parse(await readBody(req, 8_000));
    return json({ record: await runAction(g.user, id, action) });
  } catch (err) {
    return errorResponse(err);
  }
}
