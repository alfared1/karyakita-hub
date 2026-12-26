import type { NextRequest } from "next/server";
import { guardStudio, json } from "@/lib/studio-server";
import { loadSourceData } from "@/lib/bi-connectors";

export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ key: string }> }) {
  const g = await guardStudio("view");
  if (!g.ok) return g.response;
  try {
    const res = await loadSourceData((await params).key, g.user);
    if (!res.ok) return json({ error: res.error, locked: res.locked ?? false, trashed: res.trashed ?? false }, res.status);
    return json({ source: res.source, rows: res.rows });
  } catch (err) {
    console.error("[studio-data] gagal memuat sumber", err instanceof Error ? err.message : err);
    return json({ error: "Data gagal dimuat." }, 500);
  }
}
