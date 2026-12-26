import type { NextRequest } from "next/server";
import { z } from "zod";
import { guardStudio, json } from "@/lib/studio-server";
import { createStudioReport } from "@/lib/studio-reports";

export const dynamic = "force-dynamic";

const schema = z.object({ template: z.enum(["blank", "cbdo"]).default("blank") });

export async function POST(req: NextRequest) {
  const g = await guardStudio("edit");
  if (!g.ok) return g.response;
  const parsed = schema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json({ error: "Template tidak dikenal." }, 400);
  try {
    const id = await createStudioReport(g.user.id, parsed.data.template);
    return json({ id }, 201);
  } catch (err) {
    console.error("[studio-data] gagal membuat laporan", err instanceof Error ? err.message : err);
    return json({ error: "Laporan gagal dibuat. Coba lagi." }, 500);
  }
}
