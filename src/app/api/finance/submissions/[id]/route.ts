import { NextRequest } from "next/server";
import type { Role } from "@prisma/client";
import { firstIssue, guardLedger, json, LEDGER_REPORT_ROLES } from "@/lib/finance-server";
import { ReviewError, submissionProofSchema, updateSubmissionProof } from "@/lib/finance-submissions";

export const dynamic = "force-dynamic";

/** PATCH { proofUrl } — pembuat pengajuan PENDING melengkapi atau mengganti bukti transaksi. */
export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const g = await guardLedger(LEDGER_REPORT_ROLES as Role[]);
  if (!g.ok) return g.response;
  const parsed = submissionProofSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: firstIssue(parsed.error) }, 400);
  const { id } = await context.params;
  try {
    return json({ submission: await updateSubmissionProof(id, g.user, parsed.data.proofUrl) });
  } catch (err) {
    if (err instanceof ReviewError) return json({ error: err.message }, err.status);
    throw err;
  }
}
