import type { NextRequest } from "next/server";
import { guardSyirkah, json, listIncomeCandidates } from "@/lib/syirkah-server";

export const dynamic = "force-dynamic";

/** GET — kas masuk Pembukuan (aktif) untuk ditarik ke form; `?exclude=<recordId>` saat mengubah draf. */
export async function GET(req: NextRequest) {
  const g = await guardSyirkah("make");
  if (!g.ok) return g.response;
  const ex = req.nextUrl.searchParams.get("exclude");
  return json({ transactions: await listIncomeCandidates(ex && /^[A-Za-z0-9_-]{6,40}$/.test(ex) ? ex : null) });
}
