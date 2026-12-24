import { NextRequest, NextResponse } from "next/server";
import { getActiveSession, unauthorizedResponse } from "@/lib/rbac";
import { dimensionFrom } from "@/lib/media-shared";
import { MeetingPhotoError, storeMeetingPhoto } from "@/lib/monev-meeting-photo";
import { UploadQuotaError } from "@/lib/upload-guard";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store, private" };

/** POST multipart { file, width?, height? } — unggah foto bukti meeting (anggota yang login). */
export async function POST(req: NextRequest) {
  const session = await getActiveSession();
  if (!session) return unauthorizedResponse();
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!form || !(file instanceof File)) return NextResponse.json({ error: "Berkas foto tidak ditemukan." }, { status: 400, headers: NO_STORE });
  try {
    const photo = await storeMeetingPhoto({
      data: Buffer.from(await file.arrayBuffer()),
      width: dimensionFrom(form.get("width")),
      height: dimensionFrom(form.get("height")),
      uploadedById: session.user.id,
    });
    return NextResponse.json({ photo }, { status: 201, headers: NO_STORE });
  } catch (err) {
    if (err instanceof MeetingPhotoError || err instanceof UploadQuotaError) return NextResponse.json({ error: err.message }, { status: err.status, headers: NO_STORE });
    throw err;
  }
}
