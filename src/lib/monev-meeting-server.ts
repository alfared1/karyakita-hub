import { randomUUID } from "node:crypto";
import type { MonevMeetingNote, Prisma, Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ROLE_META } from "@/lib/constants";
import { getCoFounderProfile } from "@/lib/team-profiles";
import {
  MEETING_TYPES,
  MEETING_STATUSES,
  type MeetingActionItem,
  type MeetingStatus,
  type MeetingAttendee,
  type MeetingDTO,
  type MeetingMember,
  type MeetingType,
  MEETING_PHOTO_RE,
  meetingInputSchema,
} from "@/lib/monev-meeting-shared";
import type { z } from "zod";

type MemberRow = { id: string; name: string; fullName: string | null; role: Role; division: string | null; title: string | null; avatarColor: string | null };

/** Jabatan singkat untuk chip peserta: jabatan di profil tim → profil Co-Founder → label peran. */
export function memberRoleLabel(u: MemberRow): string {
  return u.title?.trim() || getCoFounderProfile(u.name, u.division ?? undefined)?.shortTitle || ROLE_META[u.role]?.label || "Anggota Tim";
}

export async function listMeetingMembers(): Promise<MeetingMember[]> {
  const rows = await prisma.user.findMany({
    where: { isActive: true },
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true, fullName: true, role: true, division: true, title: true, avatarColor: true },
  });
  return rows.map((u) => ({ id: u.id, name: u.name, role: memberRoleLabel(u), avatarColor: u.avatarColor }));
}

const asArray = <T,>(v: Prisma.JsonValue): T[] => (Array.isArray(v) ? (v as unknown as T[]) : []);

export function serializeMeeting(m: MonevMeetingNote): MeetingDTO {
  return {
    id: m.id,
    title: m.title,
    meetingDate: m.meetingDate.toISOString(),
    meetingType: (MEETING_TYPES as readonly string[]).includes(m.meetingType) ? (m.meetingType as MeetingType) : "ADHOC",
    status: (MEETING_STATUSES as readonly string[]).includes(m.status) ? (m.status as MeetingStatus) : "COMPLETED",
    locationOrLink: m.locationOrLink,
    attendees: asArray<MeetingAttendee>(m.attendees),
    agendaSummary: m.agendaSummary,
    decisions: m.decisions,
    actionItems: asArray<MeetingActionItem>(m.actionItems).map((a) => ({
      id: String(a.id),
      task: String(a.task ?? ""),
      picId: a.picId ?? null,
      picName: String(a.picName ?? ""),
      dueDate: a.dueDate ?? null,
      done: Boolean(a.done),
    })),
    proofPhotos: asArray<string>(m.proofPhotos ?? []).filter((u) => typeof u === "string" && MEETING_PHOTO_RE.test(u)).slice(0, 3),
    createdById: m.createdById,
    createdByName: m.createdByName,
    createdAt: m.createdAt.toISOString(),
    updatedAt: m.updatedAt.toISOString(),
  };
}

type Input = z.output<typeof meetingInputSchema>;

/**
 * Normalisasi input dari klien: nama & jabatan peserta serta nama PIC diambil dari database
 * (bukan dari klien), ID tindak lanjut lama dipertahankan agar status centang tidak hilang.
 */
export async function buildMeetingData(input: Partial<Input>, previousItems: MeetingActionItem[] = []) {
  const ids = new Set<string>([...(input.attendeeIds ?? []), ...((input.actionItems ?? []).map((a) => a.picId).filter(Boolean) as string[])]);
  const users = ids.size
    ? await prisma.user.findMany({
        where: { id: { in: [...ids] } },
        select: { id: true, name: true, fullName: true, role: true, division: true, title: true, avatarColor: true },
      })
    : [];
  const byId = new Map(users.map((u) => [u.id, u]));
  const data: Prisma.MonevMeetingNoteUpdateInput = {};
  if (input.title !== undefined) data.title = input.title;
  if (input.meetingDate !== undefined) data.meetingDate = new Date(input.meetingDate);
  if (input.meetingType !== undefined) data.meetingType = input.meetingType;
  if (input.status !== undefined) data.status = input.status;
  if (input.locationOrLink !== undefined) data.locationOrLink = input.locationOrLink || null;
  if (input.agendaSummary !== undefined) data.agendaSummary = input.agendaSummary;
  if (input.decisions !== undefined) data.decisions = input.decisions;
  if (input.attendeeIds !== undefined) {
    const seen = new Set<string>();
    data.attendees = input.attendeeIds
      .filter((id) => byId.has(id) && !seen.has(id) && seen.add(id))
      .map((id) => {
        const u = byId.get(id)!;
        return { id: u.id, name: u.name, role: memberRoleLabel(u) };
      }) as unknown as Prisma.InputJsonValue;
  }
  if (input.actionItems !== undefined) {
    const known = new Set(previousItems.map((a) => a.id));
    data.actionItems = input.actionItems.map((a) => {
      const pic = a.picId ? byId.get(a.picId) : undefined;
      return {
        id: a.id && known.has(a.id) ? a.id : randomUUID().slice(0, 12),
        task: a.task,
        picId: pic ? pic.id : null,
        picName: pic ? pic.name : (a.picName ?? "").trim() || "Seluruh Tim",
        dueDate: a.dueDate || null,
        done: Boolean(a.done),
      } satisfies MeetingActionItem;
    }) as unknown as Prisma.InputJsonValue;
  }
  if (input.proofPhotos !== undefined) {
    // Hanya foto yang benar-benar tersimpan di Hub; urutan dipertahankan, tanpa duplikat.
    const uniq = [...new Set(input.proofPhotos)];
    const ids = uniq.map((u) => u.split("/").pop()!);
    const found = ids.length
      ? new Set((await prisma.monevMeetingPhoto.findMany({ where: { id: { in: ids } }, select: { id: true } })).map((p) => p.id))
      : new Set<string>();
    data.proofPhotos = uniq.filter((u) => found.has(u.split("/").pop()!)) as unknown as Prisma.InputJsonValue;
  }
  return data;
}

export class MeetingConflict extends Error {}

/** Centang/batal centang satu tindak lanjut dengan optimistic concurrency (updatedAt) + 3 kali coba. */
export async function toggleActionItem(id: string, itemId: string, done: boolean) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const row = await prisma.monevMeetingNote.findUnique({ where: { id } });
    if (!row) return null;
    const items = serializeMeeting(row).actionItems;
    if (!items.some((a) => a.id === itemId)) throw new MeetingConflict("Tindak lanjut tidak ditemukan.");
    const next = items.map((a) => (a.id === itemId ? { ...a, done } : a));
    const res = await prisma.monevMeetingNote.updateMany({
      where: { id, updatedAt: row.updatedAt },
      data: { actionItems: next as unknown as Prisma.InputJsonValue },
    });
    if (res.count === 1) return prisma.monevMeetingNote.findUnique({ where: { id } });
  }
  throw new MeetingConflict("Catatan sedang diperbarui anggota lain. Coba lagi.");
}
