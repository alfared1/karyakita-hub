import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { forbiddenResponse, getActiveSession, unauthorizedResponse } from "@/lib/rbac";
import { MEETING_FORBIDDEN, canEditMeeting, meetingPatchSchema } from "@/lib/monev-meeting-shared";
import { MeetingConflict, buildMeetingData, serializeMeeting, toggleActionItem } from "@/lib/monev-meeting-server";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store, private" };
const notFound = () => NextResponse.json({ error: "Catatan meeting tidak ditemukan." }, { status: 404, headers: NO_STORE });

/** PATCH { toggleActionItem: { id, done } } (semua anggota) atau edit kolom (CEO, COO, pembuat). */
export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const session = await getActiveSession();
  if (!session) return unauthorizedResponse();
  const { id } = await ctx.params;
  const body = await req.json().catch(() => null);
  const parsed = meetingPatchSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Data pembaruan tidak valid." }, { status: 400 });

  if ("toggleActionItem" in parsed.data) {
    try {
      const row = await toggleActionItem(id, parsed.data.toggleActionItem.id, parsed.data.toggleActionItem.done);
      return row ? NextResponse.json({ meeting: serializeMeeting(row) }, { headers: NO_STORE }) : notFound();
    } catch (err) {
      if (err instanceof MeetingConflict) return NextResponse.json({ error: err.message }, { status: 409, headers: NO_STORE });
      throw err;
    }
  }

  const existing = await prisma.monevMeetingNote.findUnique({ where: { id } });
  if (!existing) return notFound();
  if (!canEditMeeting({ id: session.user.id, role: session.user.role }, existing)) return forbiddenResponse(MEETING_FORBIDDEN);
  const data = await buildMeetingData(parsed.data, serializeMeeting(existing).actionItems);
  const row = await prisma.monevMeetingNote.update({ where: { id }, data });
  return NextResponse.json({ meeting: serializeMeeting(row) }, { headers: NO_STORE });
}

export async function DELETE(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const session = await getActiveSession();
  if (!session) return unauthorizedResponse();
  const { id } = await ctx.params;
  const existing = await prisma.monevMeetingNote.findUnique({ where: { id } });
  if (!existing) return notFound();
  if (!canEditMeeting({ id: session.user.id, role: session.user.role }, existing)) return forbiddenResponse(MEETING_FORBIDDEN);
  await prisma.monevMeetingNote.delete({ where: { id } });
  return NextResponse.json({ ok: true }, { headers: NO_STORE });
}
