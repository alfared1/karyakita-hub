import type { NextRequest } from "next/server";
import { guardStudio, json } from "@/lib/studio-server";
import { applyStudioLifecycle, STUDIO_LIFECYCLE_ACTIONS, type StudioLifecycleAction } from "@/lib/studio-lifecycle";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

/** POST { action: "archive" | "unarchive" | "trash" | "restore" | "purge" } */
export async function POST(req: NextRequest, { params }: Ctx) {
  const g = await guardStudio("view");
  if (!g.ok) return g.response;
  const body = (await req.json().catch(() => null)) as { action?: unknown } | null;
  const action = body?.action;
  if (typeof action !== "string" || !STUDIO_LIFECYCLE_ACTIONS.includes(action as StudioLifecycleAction)) {
    return json({ error: "Aksi tidak valid." }, 400);
  }
  const result = await applyStudioLifecycle(g.user, (await params).id, action as StudioLifecycleAction);
  if (!result.ok) return json({ error: result.error }, result.status);
  return json({ ok: true, action: result.action });
}
