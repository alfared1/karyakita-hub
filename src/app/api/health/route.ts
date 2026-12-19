import https from "node:https";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

function probeNeonHttp(dbUrl: string, host: string): Promise<{ status: number; message: string }> {
  return new Promise((resolve) => {
    const req = https.request(
      {
        hostname: host,
        path: "/sql",
        method: "POST",
        timeout: 8000,
        headers: {
          "Content-Type": "application/json",
          "Neon-Connection-String": dbUrl,
        },
      },
      (res) => {
        let body = "";
        res.on("data", (chunk) => (body += chunk));
        res.on("end", () => {
          try {
            const parsed = JSON.parse(body) as { message?: string };
            resolve({
              status: res.statusCode ?? 0,
              message: parsed.message ?? (res.statusCode === 200 ? "ok" : "unknown_error"),
            });
          } catch {
            resolve({ status: res.statusCode ?? 0, message: "non_json_response" });
          }
        });
      }
    );
    req.on("timeout", () => {
      req.destroy();
      resolve({ status: 0, message: "http_timeout" });
    });
    req.on("error", (err) => resolve({ status: 0, message: err.message }));
    req.write(JSON.stringify({ query: "SELECT 1 AS ok" }));
    req.end();
  });
}

export async function GET() {
  const rawUrl = process.env.DATABASE_URL;
  let host = "unknown";
  let database = "unknown";
  let username = "unknown";

  if (!rawUrl) {
    return NextResponse.json(
      { ok: false, host, database, status: "missing_env" },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const parsed = new URL(rawUrl);
    host = parsed.hostname;
    database = parsed.pathname.replace(/^\//, "") || "unknown";
    username = parsed.username || "unknown";
  } catch {
    return NextResponse.json(
      { ok: false, host: "invalid-url", database, status: "invalid_url" },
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
    const prismaErrorLine = msg.split("\n").filter(Boolean).slice(-2).join(" | ");
    let status = "error";
    if (msg.includes("password authentication failed")) {
      status = "auth_failed";
    } else if (msg.includes("Can't reach database server") || msg.includes("P1001")) {
      status = "unreachable";
    } else if (msg.includes("does not exist") || msg.includes("P2021") || msg.includes("P2022")) {
      status = "schema_mismatch";
    }

    const neonProbe = host.includes("neon.tech")
      ? await probeNeonHttp(rawUrl, host)
      : null;

    return NextResponse.json(
      {
        ok: false,
        host,
        database,
        username,
        status,
        prismaHint: prismaErrorLine.slice(0, 180),
        neonHttp: neonProbe,
      },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
