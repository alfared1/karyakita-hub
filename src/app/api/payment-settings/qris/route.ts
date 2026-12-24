import { NextRequest, NextResponse } from "next/server";
import { forbiddenResponse, getActiveSession, unauthorizedResponse } from "@/lib/rbac";
import { dimensionFrom, sniffImage } from "@/lib/media-shared";
import { QRIS_MAX_BYTES, QRIS_MIME_TYPES, qrisMetaSchema } from "@/lib/payment-qris-shared";
import { QRIS_FORBIDDEN, QrisError, activateQris, canManageQris, getActiveQris, listQrisAudit } from "@/lib/payment-qris";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store, no-cache, must-revalidate, private" };
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: NO_STORE });

/** GET — QRIS aktif untuk semua anggota; riwayat audit hanya untuk CEO/CFO. */
export async function GET() {
  const session = await getActiveSession();
  if (!session) return unauthorizedResponse();
  const canManage = canManageQris(session.user.role);
  const [active, audit] = await Promise.all([getActiveQris(), canManage ? listQrisAudit() : Promise.resolve(null)]);
  return json({ active, canManage, ...(audit ? { audit } : {}) });
}

/** POST multipart — unggah & aktifkan QRIS baru (CEO/CFO). Field: file, merchantName, nmid?, note, confirmed=true, width?, height?. */
export async function POST(req: NextRequest) {
  const session = await getActiveSession();
  if (!session) return unauthorizedResponse();
  if (!canManageQris(session.user.role)) return forbiddenResponse(QRIS_FORBIDDEN);

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!form || !(file instanceof File)) return json({ error: "Berkas gambar QRIS tidak ditemukan." }, 400);
  if (file.size > QRIS_MAX_BYTES) return json({ error: "Ukuran gambar QRIS maksimal 2 MB." }, 413);

  const meta = qrisMetaSchema.safeParse({
    merchantName: form.get("merchantName") ?? "",
    nmid: form.get("nmid") ?? "",
    note: form.get("note") ?? "",
    confirmed: form.get("confirmed") === "true",
  });
  if (!meta.success) return json({ error: meta.error.issues[0]?.message ?? "Data tidak valid." }, 400);

  const data = Buffer.from(await file.arrayBuffer());
  if (data.length === 0) return json({ error: "Berkas gambar QRIS kosong." }, 400);
  if (data.length > QRIS_MAX_BYTES) return json({ error: "Ukuran gambar QRIS maksimal 2 MB." }, 413);
  const mimeType = sniffImage(data);
  if (!mimeType || !(QRIS_MIME_TYPES as readonly string[]).includes(mimeType)) {
    return json({ error: "Format QRIS harus PNG, JPG, atau WEBP." }, 415);
  }

  try {
    const qris = await activateQris({
      data,
      mimeType,
      width: dimensionFrom(form.get("width")),
      height: dimensionFrom(form.get("height")),
      merchantName: meta.data.merchantName,
      nmid: meta.data.nmid,
      note: meta.data.note,
      actorId: session.user.id,
    });
    return json({ qris, message: "QRIS baru aktif dan tercatat di riwayat." }, 201);
  } catch (err) {
    if (err instanceof QrisError) return json({ error: err.message }, err.status);
    throw err;
  }
}
