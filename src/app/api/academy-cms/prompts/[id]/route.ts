import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { forbiddenResponse, getActiveSession, unauthorizedResponse } from "@/lib/rbac";
import { canManageAcademyContent } from "@/lib/academy";
import { academyPromptPatchSchema } from "@/lib/academy-validators";

type Ctx = { params: Promise<{ id: string }> };

async function guard() {
  const session = await getActiveSession();
  if (!session) return { error: unauthorizedResponse() };
  if (!canManageAcademyContent(session.user)) {
    return { error: forbiddenResponse("Hanya Super Admin, Admin Operasional, atau Lead Editing yang dapat mengelola materi.") };
  }
  return { session };
}

export async function PATCH(req: NextRequest, context: Ctx) {
  const g = await guard();
  if (g.error) return g.error;
  const parsed = academyPromptPatchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Data prompt tidak valid." }, { status: 400 });
  }
  const { id } = await context.params;
  const exists = await prisma.academyPrompt.findUnique({ where: { id }, select: { id: true } });
  if (!exists) return NextResponse.json({ error: "Materi tidak ditemukan." }, { status: 404 });
  const item = await prisma.academyPrompt.update({ where: { id }, data: parsed.data });
  return NextResponse.json({ item });
}

export async function DELETE(_req: NextRequest, context: Ctx) {
  const g = await guard();
  if (g.error) return g.error;
  const { id } = await context.params;
  const exists = await prisma.academyPrompt.findUnique({ where: { id }, select: { id: true } });
  if (!exists) return NextResponse.json({ error: "Materi tidak ditemukan." }, { status: 404 });
  await prisma.academyPrompt.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
