import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { forbiddenResponse, getActiveSession, unauthorizedResponse } from "@/lib/rbac";
import { MEETING_CREATE_FORBIDDEN, MEETING_STATUSES, MEETING_TYPES, canCreateMeeting, meetingInputSchema } from "@/lib/monev-meeting-shared";
import { buildMeetingData, serializeMeeting } from "@/lib/monev-meeting-server";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store, private" };

/** GET ?type=MINGGUAN&status=PLANNED&q=kata — notulensi & rencana Monev (semua anggota yang login), terbaru dulu. */
export async function GET(req: NextRequest) {
  const session = await getActiveSession();
  if (!session) return unauthorizedResponse();
  const type = req.nextUrl.searchParams.get("type");
  const q = req.nextUrl.searchParams.get("q")?.trim().slice(0, 100);
  const where: Prisma.MonevMeetingNoteWhereInput = {};
  if (type && (MEETING_TYPES as readonly string[]).includes(type)) where.meetingType = type;
  const status = req.nextUrl.searchParams.get("status");
  if (status && (MEETING_STATUSES as readonly string[]).includes(status)) where.status = status;
  if (q) {
    where.OR = [
      { title: { contains: q, mode: "insensitive" } },
      { agendaSummary: { contains: q, mode: "insensitive" } },
      { decisions: { contains: q, mode: "insensitive" } },
    ];
  }
  const rows = await prisma.monevMeetingNote.findMany({ where, orderBy: { meetingDate: "desc" }, take: 200 });
  return NextResponse.json({ meetings: rows.map(serializeMeeting) }, { headers: NO_STORE });
}

export async function POST(req: NextRequest) {
  const session = await getActiveSession();
  if (!session) return unauthorizedResponse();
  if (!canCreateMeeting(session.user.role)) return forbiddenResponse(MEETING_CREATE_FORBIDDEN);
  const body = await req.json().catch(() => null);
  const parsed = meetingInputSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Data meeting tidak valid." }, { status: 400 });
  const data = await buildMeetingData(parsed.data);
  const row = await prisma.monevMeetingNote.create({
    data: {
      title: parsed.data.title,
      meetingDate: new Date(parsed.data.meetingDate),
      meetingType: parsed.data.meetingType,
      status: parsed.data.status,
      locationOrLink: parsed.data.locationOrLink || null,
      agendaSummary: parsed.data.agendaSummary,
      decisions: parsed.data.decisions,
      attendees: (data.attendees ?? []) as Prisma.InputJsonValue,
      actionItems: (data.actionItems ?? []) as Prisma.InputJsonValue,
      proofPhotos: (data.proofPhotos ?? []) as Prisma.InputJsonValue,
      createdById: session.user.id,
      createdByName: session.user.name ?? "Anggota Tim",
    },
  });
  return NextResponse.json({ meeting: serializeMeeting(row) }, { status: 201, headers: NO_STORE });
}
