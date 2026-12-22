import { NextResponse } from "next/server";
import { getGeminiKey } from "@/lib/ai/config";
import { getActiveSession, unauthorizedResponse } from "@/lib/rbac";

export const dynamic = "force-dynamic";

/** Hanya memeriksa apakah kunci terpasang; tidak memanggil model agar kuota tidak terpakai. */
export async function GET() {
  const session = await getActiveSession();
  if (!session) return unauthorizedResponse();
  return NextResponse.json({ configured: Boolean(getGeminiKey()) }, { headers: { "Cache-Control": "no-store" } });
}
