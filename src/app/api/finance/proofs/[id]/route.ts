import { NextRequest } from "next/server";
import type { Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { guardLedger, LEDGER_REPORT_ROLES } from "@/lib/finance-server";
import { canViewProof } from "@/lib/finance-proof";

export const dynamic = "force-dynamic";

const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };

/** GET — sajikan bukti untuk pengguna yang berhak (cek sesi + RBAC). `?download=1` memaksa unduh. */
export async function GET(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const g = await guardLedger(LEDGER_REPORT_ROLES as Role[]);
  if (!g.ok) return g.response;
  const { id } = await context.params;
  const proof = /^[\w-]{10,64}$/.test(id)
    ? await prisma.financeProof.findUnique({ where: { id }, select: { id: true, data: true, mimeType: true, uploadedById: true, name: true } })
    : null;
  const notFound = () => new Response("Bukti tidak ditemukan.", { status: 404, headers: { "Cache-Control": "no-store" } });
  if (!proof) return notFound();
  // Tanpa hak: jawab 404 agar keberadaan bukti tidak bocor.
  if (!(await canViewProof(g.user, proof))) return notFound();
  const download = req.nextUrl.searchParams.get("download") === "1";
  const filename = `bukti-${proof.id.slice(0, 8)}.${EXT[proof.mimeType] ?? "bin"}`;
  return new Response(new Uint8Array(proof.data), {
    headers: {
      "Content-Type": proof.mimeType,
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${filename}"`,
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
      // Gambar dikunci CSP sandbox; PDF tanpa sandbox agar penampil PDF peramban tetap jalan (isi sudah dicek "%PDF-").
      ...(proof.mimeType === "application/pdf" ? {} : { "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox" }),
      "Cross-Origin-Resource-Policy": "same-origin",
    },
  });
}
