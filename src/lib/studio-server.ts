import "server-only";
import type { Role } from "@prisma/client";
import { getActiveSession, forbiddenResponse, unauthorizedResponse } from "@/lib/rbac";
import { canEditStudioData } from "@/lib/studio-access";
import { json } from "@/lib/finance-server";

export { json };

export type StudioUser = { id: string; name: string; role: Role };
type Guard = { ok: true; user: StudioUser } | { ok: false; response: Response };

/** Penjaga API Studio Data: "view" = semua anggota login, "edit" = canEditStudioData. */
export async function guardStudio(mode: "view" | "edit"): Promise<Guard> {
  const session = await getActiveSession();
  if (!session) return { ok: false, response: unauthorizedResponse() };
  const user: StudioUser = { id: session.user.id, name: session.user.name ?? "", role: session.user.role as Role };
  if (mode === "edit" && !canEditStudioData(user)) {
    return { ok: false, response: forbiddenResponse("Mode Edit Studio Data khusus Super Admin, CBDO/CDO, Admin Keuangan, dan Admin Operasional.") };
  }
  return { ok: true, user };
}
