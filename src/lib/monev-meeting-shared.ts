import { z } from "zod";

/** Catatan Meeting Monev: tipe, validasi, dan format pesan WhatsApp (dipakai server & browser). */

export const MEETING_TYPES = ["MINGGUAN", "BULANAN", "SPRINT_REVIEW", "TARGET_PUBLIKASI", "ADHOC"] as const;
export type MeetingType = (typeof MEETING_TYPES)[number];

export const MEETING_TYPE_LABEL: Record<MeetingType, string> = {
  MINGGUAN: "Mingguan",
  BULANAN: "Bulanan",
  SPRINT_REVIEW: "Sprint Review",
  TARGET_PUBLIKASI: "Target Publikasi",
  ADHOC: "Ad-hoc",
};

/** PLANNED = rencana/jadwal Monev mendatang; COMPLETED = notulensi sudah dicatat. */
export const MEETING_STATUSES = ["PLANNED", "COMPLETED"] as const;
export type MeetingStatus = (typeof MEETING_STATUSES)[number];
export const MEETING_STATUS_LABEL: Record<MeetingStatus, string> = { PLANNED: "Rencana", COMPLETED: "Terdokumentasi" };

export const MEETING_FILTERS: { id: "ALL" | MeetingType; label: string }[] = [
  { id: "ALL", label: "Semua" },
  { id: "MINGGUAN", label: "Mingguan" },
  { id: "BULANAN", label: "Bulanan" },
  { id: "SPRINT_REVIEW", label: "Sprint" },
  { id: "TARGET_PUBLIKASI", label: "Publikasi" },
  { id: "ADHOC", label: "Ad-hoc" },
];

export interface MeetingAttendee {
  id: string;
  name: string;
  role: string;
}

export interface MeetingActionItem {
  id: string;
  task: string;
  picId: string | null;
  picName: string;
  dueDate: string | null; // YYYY-MM-DD
  done: boolean;
}

export interface MeetingDTO {
  id: string;
  title: string;
  meetingDate: string; // ISO
  meetingType: MeetingType;
  status: MeetingStatus;
  locationOrLink: string | null;
  attendees: MeetingAttendee[];
  agendaSummary: string;
  decisions: string;
  actionItems: MeetingActionItem[];
  /** URL internal foto bukti (maks. 3). */
  proofPhotos: string[];
  createdById: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface MeetingMember {
  id: string;
  name: string;
  role: string;
  avatarColor?: string | null;
}

/** Buat catatan: CEO (SUPER_ADMIN) & COO (OPS_ADMIN). Ubah/hapus: keduanya + pembuat catatan. */
export const canCreateMeeting = (role: string) => role === "SUPER_ADMIN" || role === "OPS_ADMIN";
export const canEditMeeting = (user: { id: string; role: string }, m: { createdById: string }) =>
  canCreateMeeting(user.role) || m.createdById === user.id;

export const MEETING_FORBIDDEN = "Hanya CEO, COO, atau pembuat catatan yang dapat mengubah notulensi meeting.";
export const MEETING_CREATE_FORBIDDEN = "Hanya CEO atau COO yang dapat mencatat meeting Monev baru.";

/* Foto bukti meeting */
export const MEETING_PHOTO_MAX = 3;
export const MEETING_PHOTO_RE = /^\/api\/monev\/meetings\/photos\/[\w-]{10,64}$/;
export const meetingPhotoPath = (id: string) => `/api/monev/meetings/photos/${id}`;
export const MEETING_PHOTO_MAX_ORIGINAL = 5 * 1024 * 1024;
export const MEETING_PHOTO_MAX_UPLOAD = 4 * 1024 * 1024;

const ymd = /^\d{4}-\d{2}-\d{2}$/;
const validYmd = (v: string) => ymd.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().startsWith(v);

export const actionItemInput = z.object({
  id: z.string().trim().max(40).optional(),
  task: z.string().trim().min(2, "Tugas tindak lanjut minimal 2 karakter.").max(300, "Tugas tindak lanjut maksimal 300 karakter."),
  picId: z.string().trim().max(40).nullish(),
  picName: z.string().trim().max(80).nullish(),
  dueDate: z
    .string()
    .trim()
    .nullish()
    .refine((v) => !v || validYmd(v), "Tenggat tindak lanjut tidak valid."),
  done: z.boolean().optional().default(false),
});

export const meetingInputSchema = z.object({
  title: z.string().trim().min(3, "Judul meeting minimal 3 karakter.").max(160, "Judul meeting maksimal 160 karakter."),
  meetingDate: z
    .string()
    .trim()
    .refine((v) => !Number.isNaN(Date.parse(v)), "Tanggal & jam meeting tidak valid.")
    .refine((v) => {
      const y = new Date(v).getUTCFullYear();
      return y >= 2024 && y <= 2030;
    }, "Tanggal meeting di luar rentang yang wajar."),
  meetingType: z.enum(MEETING_TYPES, { errorMap: () => ({ message: "Tipe meeting tidak dikenal." }) }),
  status: z.enum(MEETING_STATUSES, { errorMap: () => ({ message: "Status meeting tidak dikenal." }) }).default("COMPLETED"),
  locationOrLink: z
    .string()
    .trim()
    .max(500, "Lokasi / link maksimal 500 karakter.")
    .nullish()
    .refine((v) => !v || !/^[a-z][\w+.-]*:/i.test(v) || /^https?:\/\//i.test(v), "Link harus diawali https:// (mis. Google Meet atau Drive)."),
  attendeeIds: z.array(z.string().trim().min(1).max(40)).max(60, "Peserta terlalu banyak.").default([]),
  agendaSummary: z.string().trim().max(20000, "Ringkasan pembahasan terlalu panjang.").default(""),
  decisions: z.string().trim().max(10000, "Keputusan terlalu panjang.").default(""),
  actionItems: z.array(actionItemInput).max(50, "Maksimal 50 tindak lanjut per meeting.").default([]),
  proofPhotos: z
    .array(z.string().trim().regex(MEETING_PHOTO_RE, "Foto bukti harus diunggah lewat Hub."))
    .max(MEETING_PHOTO_MAX, `Maksimal ${MEETING_PHOTO_MAX} foto bukti per meeting.`)
    .default([]),
});
export type MeetingInput = z.input<typeof meetingInputSchema>;

/** PATCH: edit penuh (opsional per kolom) atau centang satu tindak lanjut. */
export const meetingPatchSchema = z.union([
  z.object({ toggleActionItem: z.object({ id: z.string().trim().min(1).max(40), done: z.boolean() }) }).strict(),
  meetingInputSchema.partial().strict(),
]);

export const isMeetingLink = (v: string | null | undefined): v is string => !!v && /^https?:\/\//i.test(v);

const WIB_DATE = new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta" });
const WIB_TIME = new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Jakarta" });
const SHORT_DATE = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** "Rabu, 24 Desember 2026 · 19.30 WIB" */
export const meetingWhen = (iso: string) => `${WIB_DATE.format(new Date(iso))} · ${WIB_TIME.format(new Date(iso)).replace(":", ".")} WIB`;
export const shortYmd = (v: string) => SHORT_DATE.format(new Date(`${v}T00:00:00Z`));

const WA_PARTS = new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Jakarta" });
/** "Kamis, 24 Des 2026 · 19.30 WIB" (format pesan WhatsApp). */
export function meetingWhenShort(iso: string) {
  const p = Object.fromEntries(WA_PARTS.formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return `${p.weekday}, ${p.day} ${String(p.month).replace(".", "")} ${p.year} · ${WIB_TIME.format(new Date(iso)).replace(":", ".")} WIB`;
}

/**
 * Undangan rapat untuk Grup WA (rencana Monev berstatus PLANNED).
 */
export function formatMeetingInviteWhatsApp(m: MeetingDTO, origin: string): string {
  const one = (t: string) => t.replace(/\s+/g, " ").trim();
  const link = isMeetingLink(m.locationOrLink) ? m.locationOrLink : null;
  const place = !link && m.locationOrLink?.trim() ? one(m.locationOrLink) : null;
  const agenda = m.agendaSummary.trim().replace(/\n{3,}/g, "\n\n");
  const lines: string[][] = [
    ["*UNDANGAN MEETING MONEV — KARYAKITA*"],
    [
      `*Agenda:* ${one(m.title)}`,
      `*Tipe:* ${MEETING_TYPE_LABEL[m.meetingType]}`,
      `*Waktu:* ${meetingWhenShort(m.meetingDate)}`,
      ...(link ? [`*Link Meet:* ${link}`] : []),
      ...(place ? [`*Lokasi:* ${place}`] : []),
      ...(m.attendees.length ? [`*Peserta:* ${m.attendees.map((a) => a.name).join(", ")}`] : []),
    ],
  ];
  if (agenda) lines.push(["*Catatan Agenda:*", agenda.length > 700 ? `${agenda.slice(0, 699).trimEnd()}…` : agenda]);
  lines.push([
    "Mohon hadir tepat waktu dan siapkan progres masing-masing.",
    `Detail di KaryaKita Hub: ${origin.replace(/\/+$/, "")}/monev?tab=meeting&meetingId=${encodeURIComponent(m.id)}`,
  ]);
  return lines.map((s) => s.join("\n")).join("\n\n");
}

export const actionProgress = (items: MeetingActionItem[]) => ({ done: items.filter((i) => i.done).length, total: items.length });

/**
 * Notulensi resmi untuk Grup WA Tim KaryaKita (wa.me/?text=). Bagian kosong dihilangkan agar
 * pesan tetap bersih. Tautan menuju Hub (hanya anggota yang login bisa membuka).
 */
export function formatMeetingWhatsApp(m: MeetingDTO, origin: string): string {
  const clip = (t: string, max: number) => {
    const clean = t.trim().replace(/\n{3,}/g, "\n\n");
    return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean;
  };
  const one = (t: string) => t.replace(/\s+/g, " ").trim();
  const link = isMeetingLink(m.locationOrLink) ? m.locationOrLink : null;
  const place = !link && m.locationOrLink?.trim() ? one(m.locationOrLink) : null;
  const photos = m.proofPhotos?.length ?? 0;
  const sections: string[][] = [
    ["*NOTULENSI MEETING MONEV — KARYAKITA*"],
    [
      `*Agenda:* ${one(m.title)}`,
      `*Tipe:* ${MEETING_TYPE_LABEL[m.meetingType]}`,
      `*Waktu:* ${meetingWhenShort(m.meetingDate)}`,
      ...(place ? [`*Lokasi:* ${place}`] : []),
      ...(m.attendees.length ? [`*Peserta Hadir:* ${m.attendees.map((a) => a.name).join(", ")}`] : []),
    ],
  ];
  if (m.agendaSummary.trim()) sections.push(["*Ringkasan Pembahasan:*", clip(m.agendaSummary, 900)]);
  if (m.decisions.trim()) sections.push(["*Keputusan Utama:*", clip(m.decisions, 900)]);
  if (m.actionItems.length) {
    sections.push([
      "*Tindak Lanjut (Action Items):*",
      ...m.actionItems.map(
        (a) => `- [${a.done ? "x" : " "}] ${one(a.task)}${a.picName ? ` — PIC: ${a.picName}` : ""}${a.dueDate ? ` (Tenggat: ${shortYmd(a.dueDate)})` : ""}`
      ),
    ]);
  }
  sections.push([
    "*Dokumentasi & Detail:*",
    ...(photos ? [`Foto bukti meeting tersimpan di Hub (${photos} foto)`] : []),
    ...(link ? [`Link Meet/Rekaman: ${link}`] : []),
    `Buka di KaryaKita Hub: ${origin.replace(/\/+$/, "")}/monev?tab=meeting&meetingId=${encodeURIComponent(m.id)}`,
  ]);
  return sections.map((s) => s.join("\n")).join("\n\n");
}
