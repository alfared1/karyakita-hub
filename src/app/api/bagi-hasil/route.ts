import type { NextRequest } from "next/server";
import { buildSummary, canMakeSyirkah, createRecord, errorResponse, getSyirkahConfig, guardSyirkah, json, listFounders, listRecords, readBody, recordInputSchema } from "@/lib/syirkah-server";

export const dynamic = "force-dynamic";

/** GET — ledger yang boleh dilihat + KPI + rasio aktif + daftar Co-Founder. `?trash=1` (CFO/CEO): draf di Sampah. */
export async function GET(req: NextRequest) {
  const g = await guardSyirkah("view");
  if (!g.ok) return g.response;
  const trash = req.nextUrl.searchParams.get("trash") === "1" && canMakeSyirkah(g.user.role);
  const [records, summary, config, founders] = await Promise.all([listRecords(g.user, { trash }), buildSummary(g.user), getSyirkahConfig(), listFounders()]);
  return json({ records, summary, config, founders });
}

/** POST — simpan draf baru (Maker: CFO/CEO). Nominal alokasi selalu dihitung ulang di server. */
export async function POST(req: NextRequest) {
  const g = await guardSyirkah("make");
  if (!g.ok) return g.response;
  try {
    const input = recordInputSchema.parse(await readBody(req));
    return json({ record: await createRecord(g.user, input) }, 201);
  } catch (err) {
    return errorResponse(err);
  }
}
