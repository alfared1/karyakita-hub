import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { forbiddenResponse, getActiveSession, unauthorizedResponse } from "@/lib/rbac";
import { canManageAcademyContent } from "@/lib/academy";
import { academyPromptSchema } from "@/lib/academy-validators";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getActiveSession();
  if (!session) return unauthorizedResponse();
  const items = await prisma.academyPrompt.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] });
  return NextResponse.json({ items });
}

export async function POST(req: NextRequest) {
  const session = await getActiveSession();
  if (!session) return unauthorizedResponse();
  if (!canManageAcademyContent(session.user)) {
    return forbiddenResponse("Hanya Super Admin, Admin Operasional, atau Lead Editing yang dapat mengelola materi.");
  }
  const parsed = academyPromptSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Data prompt tidak valid." }, { status: 400 });
  }
  const item = await prisma.academyPrompt.create({ data: { ...parsed.data, createdById: session.user.id } });
  return NextResponse.json({ item }, { status: 201 });
}
