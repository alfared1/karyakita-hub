import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { forbiddenResponse, getActiveSession, unauthorizedResponse } from "@/lib/rbac";
import { canManageArticles } from "@/lib/articles";

export const dynamic = "force-dynamic";

/** Batas badan permintaan Vercel Function 4,5 MB; editor mengecilkan gambar sebelum mengunggah. */
const MAX_BYTES = 4 * 1024 * 1024;

const assetSelect = { id: true, url: true, name: true, size: true, width: true, height: true } as const;

/** Kenali format dari isi berkas, bukan dari nama atau MIME kiriman klien. SVG sengaja ditolak. */
function sniffImage(b: Buffer): string | null {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (/^GIF8[79]a$/.test(b.toString("latin1", 0, 6))) return "image/gif";
  if (b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP") return "image/webp";
  return null;
}

/** Website publik memuat gambar dari domain produksi Hub, bukan dari URL preview yang terkunci. */
function publicOrigin(req: NextRequest): string {
  const production = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  return production ? `https://${production}` : req.nextUrl.origin;
}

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
