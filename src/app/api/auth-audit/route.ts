import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { canManageUsers, forbiddenResponse, getActiveSession, unauthorizedResponse } from "@/lib/rbac";

export const dynamic = "force-dynamic";

/** SUPER_ADMIN: ringkasan 20 aktivitas autentikasi terakhir (opsional difilter user). */
export async function GET(req: NextRequest) {
  const session = await getActiveSession();
  if (!session) return unauthorizedResponse();
  if (!canManageUsers(session.user.role)) {
    return forbiddenResponse("Hanya Super Admin yang dapat melihat log autentikasi.");
  }

  const userId = req.nextUrl.searchParams.get("userId");
  const logs = await prisma.authAuditLog.findMany({
    ...(userId ? { where: { userId } } : {}),
    orderBy: { createdAt: "desc" },
    take: 20,
    select: {
      id: true,
      userId: true,
      email: true,
      event: true,
      userAgent: true,
      createdAt: true,
    },
  });

  return NextResponse.json(
    { logs },
    { headers: { "Cache-Control": "no-store, no-cache, must-revalidate, private" } }
  );
}
