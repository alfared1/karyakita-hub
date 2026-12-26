import type { NextRequest } from "next/server";
import { guardSheet, importRangeSchema, json, resolveImports } from "@/lib/sheet-server";

export const dynamic = "force-dynamic";

/**
 * IMPORTRANGE internal: nilai terhitung rentang dari Lembar Kerja lain.
 * Setiap sumber dicek getWorkbookPermission(viewer) — tanpa izin VIEW hasilnya "#REF! Akses Ditolak".
 */
export async function POST(req: NextRequest) {
  const g = await guardSheet();
  if (!g.ok) return g.response;
  const raw = await req.text();
  if (raw.length > 20_000) return json({ error: "Permintaan terlalu besar." }, 413);
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ error: "Format data tidak valid." }, 400);
  }
  const parsed = importRangeSchema.safeParse(body);
  if (!parsed.success) return json({ error: parsed.error.issues[0]?.message ?? "Data tidak valid." }, 400);
  const resolved = await resolveImports(g.user, parsed.data.requests);
  return json({ results: [...resolved.entries()].map(([key, v]) => (Array.isArray(v) ? { key, values: v } : { key, error: v })) });
}
