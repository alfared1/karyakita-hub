import type { NextRequest } from "next/server";
import { configSchema, errorResponse, getSyirkahConfig, guardSyirkah, json, readBody, saveSyirkahConfig } from "@/lib/syirkah-server";

export const dynamic = "force-dynamic";

export async function GET() {
  const g = await guardSyirkah("view");
  if (!g.ok) return g.response;
  return json({ config: await getSyirkahConfig() });
}

/** PUT — ubah rasio default (CFO/CEO). Record lama tidak berubah karena memakai salinan rasio masing-masing. */
export async function PUT(req: NextRequest) {
  const g = await guardSyirkah("make");
  if (!g.ok) return g.response;
  try {
    const input = configSchema.strict().parse(await readBody(req, 4_000));
    const r = await saveSyirkahConfig(g.user, input);
    if (!r.ok) return json({ error: r.error }, 400);
    return json({ config: r.config });
  } catch (err) {
    return errorResponse(err);
  }
}
