import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { purgeExpiredTrash } from "@/lib/trash-retention";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Vercel Cron mengirim `Authorization: Bearer <CRON_SECRET>`; tanpa secret, endpoint selalu menolak. */
function authorized(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) return false;
  const given = req.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function handle(req: NextRequest) {
  if (!authorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  try {
    const summary = await purgeExpiredTrash();
    return NextResponse.json(summary, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("[cron/purge-trash] gagal", err instanceof Error ? err.message : err);
    return NextResponse.json({ ok: false, error: "Pembersihan Sampah gagal dijalankan." }, { status: 500, headers: { "Cache-Control": "no-store" } });
  }
}

export const GET = handle;
export const POST = handle;
