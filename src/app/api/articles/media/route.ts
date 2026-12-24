import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { forbiddenResponse, getActiveSession, unauthorizedResponse } from "@/lib/rbac";
import { canManageArticles } from "@/lib/articles";
import { publicOrigin, sniffImage } from "@/lib/media-shared";

export const dynamic = "force-dynamic";

/** Batas badan permintaan Vercel Function 4,5 MB; editor mengecilkan gambar sebelum mengunggah. */
const MAX_BYTES = 4 * 1024 * 1024;

const assetSelect = { id: true, url: true, name: true, size: true, width: true, height: true } as const;

const dimension = (v: FormDataEntryValue | null) => {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 && n < 20000 ? n : null;
};

export async function GET() {
  const session = await getActiveSession();
  if (!session) return unauthorizedResponse();
  const assets = await prisma.articleAsset.findMany({ orderBy: { createdAt: "desc" }, take: 60, select: assetSelect });
  return NextResponse.json({ assets });
}

export async function POST(req: NextRequest) {
  const session = await getActiveSession();
  if (!session) return unauthorizedResponse();
  if (!canManageArticles(session.user)) return forbiddenResponse("Hanya Co-Founder yang dapat mengunggah gambar.");

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!form || !(file instanceof File)) {
    return NextResponse.json({ error: "Berkas gambar tidak ditemukan." }, { status: 400 });
  }
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "Ukuran gambar maksimal 4 MB." }, { status: 413 });

  const data = Buffer.from(await file.arrayBuffer());
  const mimeType = sniffImage(data);
  if (!mimeType) {
    return NextResponse.json({ error: "Format harus JPG, PNG, WebP, atau GIF." }, { status: 415 });
  }

  const id = randomUUID();
  const asset = await prisma.articleAsset.create({
    data: {
      id,
      url: `${publicOrigin(req)}/api/public/media/${id}`,
      name: file.name.slice(0, 120) || "gambar",
      mimeType,
      size: data.length,
      width: dimension(form.get("width")),
      height: dimension(form.get("height")),
      data,
      uploadedById: session.user.id,
    },
    select: assetSelect,
  });
  return NextResponse.json({ asset }, { status: 201 });
}
