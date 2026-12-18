import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getActiveSession, unauthorizedResponse } from "@/lib/rbac";

const onboardingCompleteSchema = z
  .object({
    completed: z.boolean().optional(),
  })
  .optional();

export async function PATCH(req: NextRequest) {
  const session = await getActiveSession();
  if (!session) return unauthorizedResponse();

  const rawBody = await req.json().catch(() => ({}));
  const parsed = onboardingCompleteSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Parameter onboarding tidak valid." },
      { status: 400 }
    );
  }

  const completed = parsed.data?.completed ?? true;

  const updated = await prisma.user.update({
    where: { id: session.user.id },
    data: { hasCompletedOnboarding: completed },
    select: { id: true, hasCompletedOnboarding: true },
  });

  return NextResponse.json({
    ok: true,
    hasCompletedOnboarding: updated.hasCompletedOnboarding,
  });
}
