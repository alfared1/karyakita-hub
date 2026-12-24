import { NextRequest } from "next/server";
import { firstIssue, guardLedger, json } from "@/lib/finance-server";
import { REVIEW_FORBIDDEN, REVIEWER_ROLES, ReviewError, reviewSchema, reviewSubmission } from "@/lib/finance-submissions";

export const dynamic = "force-dynamic";

/**
 * Rute verifikasi lama ({ status: "APPROVED" | "REJECTED" }). Diteruskan ke alur Maker-Checker resmi agar
 * persetujuan selalu memposting ke Pembukuan dan penolakan tetap wajib beralasan.
 */
export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const g = await guardLedger(REVIEWER_ROLES, REVIEW_FORBIDDEN);
  if (!g.ok) return g.response;
  const body = (await req.json().catch(() => null)) as { status?: string; reviewNote?: string } | null;
  const parsed = reviewSchema.safeParse(
    body?.status === "APPROVED" ? { action: "APPROVE" } : body?.status === "REJECTED" ? { action: "REJECT", reviewNote: body.reviewNote } : body
  );
  if (!parsed.success) return json({ error: firstIssue(parsed.error) }, 400);
  const { id } = await context.params;
  try {
    return json(await reviewSubmission(id, g.user, parsed.data));
  } catch (err) {
    if (err instanceof ReviewError) return json({ error: err.message }, err.status);
    throw err;
  }
}
