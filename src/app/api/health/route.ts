import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET() {
  let host = "unknown";
  let database = "unknown";

  if (process.env.DATABASE_URL) {
    try {
      const parsed = new URL(process.env.DATABASE_URL);
      host = parsed.hostname;
      database = parsed.pathname.replace(/^\//, "") || "unknown";
    } catch {
      host = "invalid-url";
    }
  } else {
    return NextResponse.json(
      { ok: false, host, database, status: "missing_env" },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const [users, tasks] = await Promise.all([
      prisma.user.count(),
      prisma.task.count({ where: { deletedAt: null } }),
    ]);

    return NextResponse.json(
      { ok: true, host, database, status: "connected", users, tasks },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    let status = "error";
    if (msg.includes("password authentication failed")) {
      status = "auth_failed";
    } else if (msg.includes("Can't reach database server") || msg.includes("P1001")) {
      status = "unreachable";
    } else if (msg.includes("does not exist") || msg.includes("P2021") || msg.includes("P2022")) {
      status = "schema_mismatch";
    }

    return NextResponse.json(
      { ok: false, host, database, status },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
