import type { NextRequest } from "next/server";
import { z } from "zod";
import { applySheetLifecycle, SHEET_LIFECYCLE_ACTIONS } from "@/lib/sheet-lifecycle";
import { guardSheet, json } from "@/lib/sheet-server";

export const dynamic = "force-dynamic";

const schema = z.object({ action: z.enum(SHEET_LIFECYCLE_ACTIONS as [string, ...string[]]) });

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const g = await guardSheet();
  if (!g.ok) return g.response;
  const parsed = schema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json({ error: "Aksi tidak dikenal." }, 400);
  const r = await applySheetLifecycle(g.user, (await params).id, parsed.data.action as (typeof SHEET_LIFECYCLE_ACTIONS)[number]);
  if (!r.ok) return json({ error: r.error }, r.status);
  return json({ ok: true, action: r.action });
}
