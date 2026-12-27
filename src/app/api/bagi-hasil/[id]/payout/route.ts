import type { NextRequest } from "next/server";
import { errorResponse, guardSyirkah, json, payoutSchema, readBody, recordPayout } from "@/lib/syirkah-server";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

/** POST — catat pencairan porsi (CFO/CEO) dengan bukti transfer BSI/QRIS; opsional dicatat ke Pembukuan. */
export async function POST(req: NextRequest, { params }: Ctx) {
  const g = await guardSyirkah("make");
  if (!g.ok) return g.response;
  const { id } = await params;
  if (!/^[A-Za-z0-9_-]{6,40}$/.test(id)) return json({ error: "Perhitungan tidak ditemukan." }, 404);
  try {
    const input = payoutSchema.parse(await readBody(req, 8_000));
    return json({ record: await recordPayout(g.user, id, input) });
  } catch (err) {
    return errorResponse(err);
  }
}
