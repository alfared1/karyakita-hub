import { NextResponse } from "next/server";
import { isAuthorizedCron } from "@/lib/cron-auth";
import { runTaskReminders } from "@/lib/task-reminder";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const NO_STORE = { "Cache-Control": "no-store" };

/**
 * Pengingat tenggat tugas (H-1 & -5 jam). Dipanggil GitHub Actions tiap 15 menit dengan
 * `Authorization: Bearer <CRON_SECRET>`. Respons hanya berisi angka ringkasan (log Actions repo publik).
 */
async function handle(req: Request) {
  if (!isAuthorizedCron(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: NO_STORE });
  }
  try {
    const summary = await runTaskReminders();
    return NextResponse.json(summary, { status: summary.ok ? 200 : 503, headers: NO_STORE });
  } catch (err) {
    console.error("[cron/task-reminders] gagal", err instanceof Error ? err.message : err);
    return NextResponse.json({ ok: false, error: "Pengingat tenggat gagal dijalankan." }, { status: 500, headers: NO_STORE });
  }
}

export const GET = handle;
export const POST = handle;
