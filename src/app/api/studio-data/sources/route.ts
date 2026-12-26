import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { guardStudio, json } from "@/lib/studio-server";
import { listSources } from "@/lib/bi-connectors";
import { BI_CSV_MAX_ROWS, parseCsvDataset } from "@/lib/bi-engine";

export const dynamic = "force-dynamic";

export async function GET() {
  const g = await guardStudio("view");
  if (!g.ok) return g.response;
  return json({ sources: await listSources(g.user) });
}

/** Unggah CSV: diparse ulang di server (klien tidak dipercaya), maks. 2.000 baris & ±2 MB. */
export async function POST(req: NextRequest) {
  const g = await guardStudio("edit");
  if (!g.ok) return g.response;
  const raw = await req.text();
  if (raw.length > 2_500_000) return json({ error: "File CSV terlalu besar (maks. ±2 MB)." }, 413);
  let body: { name?: unknown; csv?: unknown };
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ error: "Format data tidak valid." }, 400);
  }
  const name = typeof body.name === "string" ? body.name.trim().slice(0, 80) : "";
  if (!name) return json({ error: "Nama sumber data wajib diisi." }, 400);
  if (typeof body.csv !== "string") return json({ error: "Isi CSV tidak ditemukan." }, 400);
  let parsed;
  try {
    parsed = parseCsvDataset(body.csv, BI_CSV_MAX_ROWS);
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "CSV tidak valid." }, 400);
  }
  const src = await prisma.biDataSource.create({
    data: { name, type: "CSV_UPLOAD", schemaJson: parsed.fields as object[], rowsJson: parsed.rows as object[], calculatedFieldsJson: [], createdById: g.user.id },
    select: { id: true },
  });
  return json({ key: src.id, fields: parsed.fields, rowCount: parsed.rows.length }, 201);
}
