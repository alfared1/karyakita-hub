import { timingSafeEqual, createHash } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { generateAccessCode } from "@/lib/academy";

/** Buat kode unik; ulangi bila (sangat jarang) bentrok dengan kode yang sudah ada. */
export async function createUniqueAccessCode(): Promise<string> {
  for (let i = 0; i < 25; i++) {
    const code = generateAccessCode();
    const taken = await prisma.academyParticipant.findUnique({ where: { accessCode: code }, select: { id: true } });
    if (!taken) return code;
  }
  throw new Error("Gagal membuat kode akses unik.");
}

export function isUniqueViolation(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";
}

function safeEqual(a: string, b: string): boolean {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

const NO_STORE = { "Cache-Control": "private, no-store" };

/**
 * Validasi header x-academy-api-key untuk API server-to-server website publik.
 * Mengembalikan respons error, atau null bila lolos.
 */
export function requireAcademyApiKey(req: NextRequest): NextResponse | null {
  const expected = process.env.ACADEMY_API_KEY?.trim();
  if (!expected) {
    return NextResponse.json(
      { error: "ACADEMY_API_KEY belum diatur di server KaryaKita Hub." },
      { status: 503, headers: NO_STORE }
    );
  }
  const provided = req.headers.get("x-academy-api-key")?.trim() ?? "";
  if (!provided || !safeEqual(provided, expected)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: NO_STORE });
  }
  return null;
}

export const publicJson = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: NO_STORE });

export const participantSelect = {
  id: true,
  fullName: true,
  email: true,
  whatsapp: true,
  programName: true,
  amountPaid: true,
  accessCode: true,
  status: true,
  source: true,
  verifiedAt: true,
  createdAt: true,
  updatedAt: true,
  verifiedBy: { select: { id: true, name: true } },
} satisfies Prisma.AcademyParticipantSelect;
