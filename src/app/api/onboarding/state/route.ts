import { NextResponse, type NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getActiveSession, unauthorizedResponse } from "@/lib/rbac";
import { applyOnboardingPatch, onboardingPatchSchema, parseOnboardingState } from "@/lib/onboarding-state";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" };

/** GET — status Panduan Halaman milik pengguna yang sedang masuk. */
export async function GET() {
  const session = await getActiveSession();
  if (!session?.user?.id) return unauthorizedResponse();
  const u = await prisma.user.findFirst({ where: { id: session.user.id, isActive: true }, select: { onboardingState: true } });
  if (!u) return unauthorizedResponse();
  return NextResponse.json({ state: parseOnboardingState(u.onboardingState) }, { headers: NO_STORE });
}

/** PATCH — tutup strip, tandai tur selesai, Mode Tenang, atau reset seluruh panduan. */
export async function PATCH(req: NextRequest) {
  const session = await getActiveSession();
  if (!session?.user?.id) return unauthorizedResponse();
  let body: unknown;
  try {
    const text = await req.text();
    if (text.length > 2_000) return NextResponse.json({ error: "Permintaan terlalu besar." }, { status: 413 });
    body = JSON.parse(text);
  } catch {
    return NextResponse.json({ error: "Format permintaan tidak valid." }, { status: 400 });
  }
  let patch;
  try {
    patch = onboardingPatchSchema.parse(body);
  } catch (err) {
    const msg = err instanceof z.ZodError ? err.issues[0]?.message ?? "Data tidak valid." : "Data tidak valid.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
  const id = session.user.id;
  const state = await prisma.$transaction(async (tx) => {
    // Kunci baris agar dua PATCH bersamaan (mis. tutup strip + Mode Tenang) tidak saling menimpa.
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${id} FOR UPDATE`;
    const u = await tx.user.findFirst({ where: { id, isActive: true }, select: { onboardingState: true } });
    if (!u) return null;
    const next = applyOnboardingPatch(parseOnboardingState(u.onboardingState), patch);
    await tx.user.update({ where: { id }, data: { onboardingState: next as unknown as Prisma.InputJsonValue } });
    return next;
  });
  if (!state) return unauthorizedResponse();
  return NextResponse.json({ state }, { headers: NO_STORE });
}
