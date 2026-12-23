import { NextRequest } from "next/server";
import { LEDGER_REPORT_ROLES, buildExecutiveSummary, guardLedger, isMissingLedgerTable, json } from "@/lib/finance-server";

export const dynamic = "force-dynamic";

/**
 * Ringkasan Eksekutif Keuangan (baca saja) untuk seluruh 7 Co-Founder.
 * Hanya agregat: tanpa baris transaksi mentah, link bukti, maupun nama klien kontrak.
 */
export async function GET(req: NextRequest) {
  const g = await guardLedger(LEDGER_REPORT_ROLES);
  if (!g.ok) return g.response;
  try {
    return json(await buildExecutiveSummary(req.nextUrl.searchParams.get("month")));
  } catch (err) {
    if (isMissingLedgerTable(err)) return json({ error: "Tabel pembukuan belum tersedia di database." }, 503);
    throw err;
  }
}
