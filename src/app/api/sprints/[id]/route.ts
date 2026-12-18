import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  canToggleAcademicFreeze,
  forbiddenResponse,
  getActiveSession,
  unauthorizedResponse,
} from "@/lib/rbac";
import { updateSprintSchema } from "@/lib/validators";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getActiveSession();
  if (!session) return unauthorizedResponse();

  if (!canToggleAcademicFreeze(session.user.role)) {
    return forbiddenResponse(
      "Hanya Super Admin atau Admin Operasional yang dapat mengubah Mode Ujian dan catatan Monev."
    );
  }

  const { id } = await context.params;
  const body = await req.json().catch(() => null);
  const parsed = updateSprintSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Data pembaruan sprint tidak valid." },
      { status: 400 }
    );
  }

  const existing = await prisma.weeklySprint.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Sprint mingguan tidak ditemukan." }, { status: 404 });
  }

  const sprint = await prisma.weeklySprint.update({
    where: { id },
    data: {
      ...(parsed.data.title !== undefined ? { title: parsed.data.title } : {}),
      ...(parsed.data.isAcademicFreeze !== undefined
        ? { isAcademicFreeze: parsed.data.isAcademicFreeze }
        : {}),
      ...(parsed.data.monevNotes !== undefined ? { monevNotes: parsed.data.monevNotes } : {}),
    },
  });

  return NextResponse.json({ sprint });
}
