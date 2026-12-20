import { NextRequest, NextResponse } from "next/server";
import { AcademyParticipantStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { forbiddenResponse, getActiveSession, unauthorizedResponse } from "@/lib/rbac";
import { canManageAcademyParticipants, normalizeEmail } from "@/lib/academy";
import { academyParticipantSchema } from "@/lib/academy-validators";
import { createUniqueAccessCode, isUniqueViolation, participantSelect } from "@/lib/academy-server";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getActiveSession();
  if (!session) return unauthorizedResponse();
  const participants = await prisma.academyParticipant.findMany({
    orderBy: { createdAt: "desc" },
    select: participantSelect,
  });
  return NextResponse.json({ participants });
}

/** Tambah peserta manual (sudah bayar) → langsung ACTIVE dengan kode unik. */
export async function POST(req: NextRequest) {
  const session = await getActiveSession();
  if (!session) return unauthorizedResponse();
  if (!canManageAcademyParticipants(session.user)) {
    return forbiddenResponse("Hanya Super Admin, Admin Keuangan, atau Lead Affiliate yang dapat menambah peserta.");
  }

  const parsed = academyParticipantSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Data peserta tidak valid." }, { status: 400 });
  }
  const email = normalizeEmail(parsed.data.email);

  const existing = await prisma.academyParticipant.findFirst({
    where: { email, programName: parsed.data.programName },
    select: { id: true, status: true },
  });
  if (existing) {
    return NextResponse.json(
      { error: "Peserta dengan email & program ini sudah ada. Gunakan tombol Verifikasi atau Aktifkan Kembali di tabel." },
      { status: 409 }
    );
  }

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const participant = await prisma.academyParticipant.create({
        data: {
          ...parsed.data,
          email,
          accessCode: await createUniqueAccessCode(),
          status: AcademyParticipantStatus.ACTIVE,
          source: "manual",
          verifiedById: session.user.id,
          verifiedAt: new Date(),
        },
        select: participantSelect,
      });
      return NextResponse.json({ participant }, { status: 201 });
    } catch (err) {
      if (!isUniqueViolation(err)) throw err;
    }
  }
  return NextResponse.json({ error: "Gagal membuat kode unik, coba lagi." }, { status: 500 });
}
