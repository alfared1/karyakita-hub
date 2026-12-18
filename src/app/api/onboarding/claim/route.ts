import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "crypto";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { claimOnboardingSchema } from "@/lib/validators";

function isInviteCodeMatch(input: string, expected: string): boolean {
  const a = Buffer.from(input.trim(), "utf8");
  const b = Buffer.from(expected.trim(), "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.email) {
    return NextResponse.json(
      { error: "Sesi Google belum aktif. Silakan masuk kembali." },
      { status: 401 }
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = claimOnboardingSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message ?? "Data onboarding tidak valid.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  const expectedCode = process.env.TEAM_INVITE_CODE?.trim();
  if (!expectedCode) {
    return NextResponse.json(
      {
        error:
          "Kode Undangan Tim (TEAM_INVITE_CODE) belum diatur di konfigurasi server (.env).",
      },
      { status: 500 }
    );
  }

  if (!isInviteCodeMatch(parsed.data.inviteCode, expectedCode)) {
    return NextResponse.json(
      {
        error: "Kode Undangan Tim tidak sesuai. Periksa kembali kode dari PIC KaryaKita.",
        fieldErrors: { inviteCode: ["Kode Undangan Tim salah."] },
      },
      { status: 403 }
    );
  }

  const normalizedEmail = session.user.email.trim().toLowerCase();

  // Pastikan email Google ini belum pernah terikat ke slot lain
  const existingBound = await prisma.user.findFirst({
    where: {
      email: { equals: normalizedEmail, mode: "insensitive" },
    },
    select: { id: true, name: true },
  });

  if (existingBound) {
    return NextResponse.json(
      {
        error: `Akun Google ini sudah terikat ke profil ${existingBound.name}.`,
      },
      { status: 409 }
    );
  }

  // Klaim secara atomik hanya jika slot masih belum memiliki email (email === null)
  const claimResult = await prisma.user.updateMany({
    where: {
      id: parsed.data.slotId,
      email: null,
      isActive: true,
    },
    data: {
      email: normalizedEmail,
    },
  });

  if (claimResult.count === 0) {
    return NextResponse.json(
      {
        error:
          "Profil Co-Founder ini sudah diklaim oleh rekan lain atau tidak tersedia. Silakan pilih profil lain.",
      },
      { status: 409 }
    );
  }

  const claimedUser = await prisma.user.findUnique({
    where: { id: parsed.data.slotId },
    select: {
      id: true,
      name: true,
      fullName: true,
      email: true,
      role: true,
      division: true,
    },
  });

  return NextResponse.json({ user: claimedUser });
}
