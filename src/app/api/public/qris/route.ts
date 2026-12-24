import { NextRequest, NextResponse } from "next/server";
import { publicOrigin } from "@/lib/media-shared";
import { buildPublicPaymentPayload } from "@/lib/payment-qris";

export const dynamic = "force-dynamic";

const ALLOWED_ORIGINS = ["https://karyakita-ai.vercel.app"];

function corsHeaders(req: NextRequest): Record<string, string> {
  const origin = req.headers.get("origin");
  const extra = process.env.PUBLIC_WEB_ORIGIN?.trim();
  const ok = origin && (ALLOWED_ORIGINS.includes(origin) || (extra && origin === extra));
  return {
    Vary: "Origin",
    ...(ok
      ? { "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Methods": "GET, OPTIONS", "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Max-Age": "86400" }
      : {}),
  };
}

/**
 * GET /api/public/qris — baca-saja untuk karyakita-ai.vercel.app.
 * Tidak di-cache agar QRIS yang baru diganti langsung terbaca; imageUrl memuat ?v=<timestamp> sehingga
 * gambar lama tidak pernah tertukar. Bila QRIS belum ada, website memakai `fallback` (Transfer BSI & WhatsApp).
 */
export async function GET(req: NextRequest) {
  const body = await buildPublicPaymentPayload(publicOrigin(req));
  return NextResponse.json(body, { headers: { ...corsHeaders(req), "Cache-Control": "no-store, max-age=0" } });
}

export function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: corsHeaders(req) });
}
