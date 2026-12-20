import { NextRequest } from "next/server";
import { AcademyParticipantStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ACADEMY_DEFAULT_AMOUNT, ACADEMY_DEFAULT_PROGRAM, normalizeEmail } from "@/lib/academy";
import { publicRegisterSchema } from "@/lib/academy-validators";
import { createUniqueAccessCode, isUniqueViolation, publicJson, requireAcademyApiKey } from "@/lib/academy-server";

export const dynamic = "force-dynamic";

/** Pendaftar dari modal website → PENDING dengan kode awal yang belum aktif. */
export async function POST(req: NextRequest) {
  const denied = requireAcademyApiKey(req);
  if (denied) return denied;

  const parsed = publicRegisterSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return publicJson({ ok: false, error: "Data pendaftar belum lengkap." }, 400);

  const email = normalizeEmail(parsed.data.email);
  const programName = parsed.data.programName || ACADEMY_DEFAULT_PROGRAM;

  const existing = await prisma.academyParticipant.findFirst({
    where: { email, programName },
    select: { id: true, status: true },
  });
  if (existing) {
    // Peserta aktif/dicabut tidak diubah dari formulir publik; pendaftar PENDING diperbarui datanya.
    if (existing.status === AcademyParticipantStatus.PENDING) {
      await prisma.academyParticipant.update({
        where: { id: existing.id },
        data: { fullName: parsed.data.fullName, whatsapp: parsed.data.whatsapp },
      });
      return publicJson({ ok: true, status: "updated" });
    }
    return publicJson({ ok: true, status: "already-registered" });
  }

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      await prisma.academyParticipant.create({
        data: {
          fullName: parsed.data.fullName,
          email,
          whatsapp: parsed.data.whatsapp,
          programName,
          amountPaid: programName === ACADEMY_DEFAULT_PROGRAM ? ACADEMY_DEFAULT_AMOUNT : 0,
          accessCode: await createUniqueAccessCode(),
          status: AcademyParticipantStatus.PENDING,
          source: "website",
        },
      });
      return publicJson({ ok: true, status: "created" }, 201);
    } catch (err) {
      if (!isUniqueViolation(err)) throw err;
    }
  }
  return publicJson({ ok: false, error: "Gagal membuat kode unik." }, 500);
}
