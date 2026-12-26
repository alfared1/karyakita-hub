import type { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { createRevision, guardSheet, json, loadWorkbookFor, restoreRevision, sheetError } from "@/lib/sheet-server";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Ctx) {
  const g = await guardSheet();
  if (!g.ok) return g.response;
  const { id } = await params;
  const r = await loadWorkbookFor(g.user, id);
  if (!r.ok) return sheetError(r);
  const revs = await prisma.sheetRevision.findMany({
    where: { workbookId: id },
    orderBy: { createdAt: "desc" },
    take: 60,
    select: { id: true, version: true, summary: true, createdAt: true, createdBy: { select: { name: true } } },
  });
  return json({ revisions: revs.map((v) => ({ id: v.id, version: v.version, summary: v.summary, createdAt: v.createdAt.toISOString(), byName: v.createdBy.name })) });
}

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("snapshot"), summary: z.string().max(120).nullable().optional() }),
  z.object({ action: z.literal("restore"), revisionId: z.string().trim().min(6).max(40) }),
]);

export async function POST(req: NextRequest, { params }: Ctx) {
  const g = await guardSheet();
  if (!g.ok) return g.response;
  const { id } = await params;
  const parsed = schema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json({ error: "Aksi riwayat versi tidak valid." }, 400);
  if (parsed.data.action === "snapshot") {
    const r = await createRevision(g.user, id, parsed.data.summary ?? null);
    if (!r.ok) return sheetError(r);
    return json({ ok: true }, 201);
  }
  const r = await restoreRevision(g.user, id, parsed.data.revisionId);
  if (!r.ok) return sheetError(r);
  return json({ version: r.version, tabs: r.tabs });
}
