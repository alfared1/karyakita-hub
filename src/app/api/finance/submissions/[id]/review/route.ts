import { NextRequest } from "next/server";
import { firstIssue, guardLedger, json } from "@/lib/finance-server";
import { REVIEW_FORBIDDEN, REVIEWER_ROLES, ReviewError, reviewSchema, reviewSubmission } from "@/lib/finance-submissions";

export const dynamic = "force-dynamic";

/** Checker (khusus CEO & CFO): APPROVE memposting ke Pembukuan secara atomik; REJECT wajib alasan ≥ 10 karakter. */
export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const g = await guardLedger(REVIEWER_ROLES, REVIEW_FORBIDDEN);
  if (!g.ok) return g.response;
  const parsed = reviewSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: firstIssue(parsed.error) }, 400);
  const { id } = await context.params;
  try {
    return json(await reviewSubmission(id, g.user, parsed.data));
  } catch (err) {
    if (err instanceof ReviewError) return json({ error: err.message }, err.status);
    throw err;
  }
}
