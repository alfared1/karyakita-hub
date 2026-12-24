import { NextRequest } from "next/server";
import type { Role } from "@prisma/client";
import { dimensionFrom } from "@/lib/media-shared";
import { guardLedger, json, LEDGER_REPORT_ROLES } from "@/lib/finance-server";
import { ProofError, storeProof } from "@/lib/finance-proof";
import { UploadQuotaError } from "@/lib/upload-guard";

export const dynamic = "force-dynamic";

/** POST multipart { file, width?, height? } — unggah bukti transaksi (semua anggota yang login). */
export async function POST(req: NextRequest) {
  const g = await guardLedger(LEDGER_REPORT_ROLES as Role[]);
  if (!g.ok) return g.response;
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!form || !(file instanceof File)) return json({ error: "Berkas bukti tidak ditemukan." }, 400);
  try {
    const proof = await storeProof({
      data: Buffer.from(await file.arrayBuffer()),
      name: file.name,
      width: dimensionFrom(form.get("width")),
      height: dimensionFrom(form.get("height")),
      uploadedById: g.user.id,
    });
    return json({ proof }, 201);
  } catch (err) {
    if (err instanceof ProofError || err instanceof UploadQuotaError) return json({ error: err.message }, err.status);
    throw err;
  }
}
