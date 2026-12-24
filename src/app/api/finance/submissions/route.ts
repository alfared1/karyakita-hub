import { NextRequest } from "next/server";
import { FinanceStatus, type Role } from "@prisma/client";
import { firstIssue, guardLedger, json, LEDGER_REPORT_ROLES } from "@/lib/finance-server";
import { createSubmission, listSubmissions, submissionCreateSchema } from "@/lib/finance-submissions";

export const dynamic = "force-dynamic";

const ALL_ROLES = LEDGER_REPORT_ROLES as Role[];
const STATUSES = new Set<string>(Object.values(FinanceStatus));

/** CEO/CFO: seluruh pengajuan (PENDING di atas) + pendingCount. Peran lain: hanya pengajuan miliknya. */
export async function GET(req: NextRequest) {
  const g = await guardLedger(ALL_ROLES);
  if (!g.ok) return g.response;
  const raw = req.nextUrl.searchParams.get("status");
  const status = raw && STATUSES.has(raw) ? (raw as FinanceStatus) : null;
  const data = await listSubmissions(g.user, status, { mine: req.nextUrl.searchParams.get("mine") === "1" });
  if (req.nextUrl.searchParams.get("summary") === "1") return json({ pendingCount: data.pendingCount });
  return json(data);
}

/** Maker: seluruh anggota tim yang login boleh mengajukan (status selalu PENDING). */
export async function POST(req: NextRequest) {
  const g = await guardLedger(ALL_ROLES);
  if (!g.ok) return g.response;
  const parsed = submissionCreateSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: firstIssue(parsed.error) }, 400);
  const submission = await createSubmission(g.user, parsed.data);
  return json({ submission }, 201);
}
