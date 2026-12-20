import { NextRequest } from "next/server";
import { AcademyParticipantStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ACCESS_CODE_PATTERN, normalizeAccessCode, normalizeEmail } from "@/lib/academy";
import { publicVerifySchema } from "@/lib/academy-validators";
import { publicJson, requireAcademyApiKey } from "@/lib/academy-server";

export const dynamic = "force-dynamic";

const INVALID = { valid: false, message: "Email atau Kode Akses tidak valid / belum aktif." };

export async function POST(req: NextRequest) {
  const denied = requireAcademyApiKey(req);
  if (denied) return denied;

  const parsed = publicVerifySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return publicJson(INVALID, 401);

  const accessCode = normalizeAccessCode(parsed.data.accessCode);
  if (!ACCESS_CODE_PATTERN.test(accessCode)) return publicJson(INVALID, 401);

  const participant = await prisma.academyParticipant.findFirst({
    where: {
      accessCode,
      email: normalizeEmail(parsed.data.email),
      status: AcademyParticipantStatus.ACTIVE,
    },
    select: { id: true, fullName: true, email: true, programName: true, accessCode: true, updatedAt: true },
  });
  if (!participant) return publicJson(INVALID, 401);

  return publicJson({
    valid: true,
    participant: {
      id: participant.id,
      fullName: participant.fullName,
      email: participant.email,
      programName: participant.programName,
    },
  });
}
