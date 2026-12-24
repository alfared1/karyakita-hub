import { z } from "zod";

/** Catatan Meeting Monev: tipe, validasi, dan format pesan WhatsApp (dipakai server & browser). */

export const MEETING_TYPES = ["MINGGUAN", "BULANAN", "SPRINT_REVIEW", "ADHOC"] as const;
export type MeetingType = (typeof MEETING_TYPES)[number];

export const MEETING_TYPE_LABEL: Record<MeetingType, string> = {
  MINGGUAN: "Mingguan",
  BULANAN: "Bulanan",
  SPRINT_REVIEW: "Sprint Review",
  ADHOC: "Ad-hoc",
};

export const MEETING_FILTERS: { id: "ALL" | MeetingType; label: string }[] = [
  { id: "ALL", label: "Semua" },
  { id: "MINGGUAN", label: "Mingguan" },
  { id: "BULANAN", label: "Bulanan" },
  { id: "SPRINT_REVIEW", label: "Sprint" },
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
  locationOrLink: string | null;
  attendees: MeetingAttendee[];
  agendaSummary: string;
  decisions: string;
  actionItems: MeetingActionItem[];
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

export const actionProgress = (items: MeetingActionItem[]) => ({ done: items.filter((i) => i.done).length, total: items.length });

/** Ringkasan notulensi untuk Grup WhatsApp (wa.me/?text=). Tautan menuju Hub (hanya anggota yang login). */
export function formatMeetingWhatsApp(m: MeetingDTO, origin: string): string {
  const p = actionProgress(m.actionItems);
  const clip = (t: string, max: number) => {
    const clean = t.trim();
    return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean;
  };
  const lines = [
    "*Notulensi Meeting Monev — KaryaKita Hub*",
    "",
    `*${m.title.replace(/\s+/g, " ").trim()}*`,
    `${MEETING_TYPE_LABEL[m.meetingType]} · ${meetingWhen(m.meetingDate)}`,
    ...(m.locationOrLink ? [`Lokasi/Link: ${m.locationOrLink}`] : []),
    ...(m.attendees.length ? [`Peserta (${m.attendees.length}): ${m.attendees.map((a) => a.name).join(", ")}`] : []),
    ...(m.agendaSummary.trim() ? ["", "*Pembahasan:*", clip(m.agendaSummary, 700)] : []),
    ...(m.decisions.trim() ? ["", "*Keputusan Utama:*", clip(m.decisions, 700)] : []),
    ...(m.actionItems.length
      ? [
          "",
          `*Tindak Lanjut (${p.done}/${p.total} selesai):*`,
          ...m.actionItems.map(
            (a, i) => `${i + 1}. ${a.done ? "[Selesai]" : "[  ]"} ${a.task}${a.picName ? ` — PIC: ${a.picName}` : ""}${a.dueDate ? ` · Tenggat ${shortYmd(a.dueDate)}` : ""}`
          ),
        ]
      : []),
    "",
    "Buka di KaryaKita Hub:",
    `${origin.replace(/\/+$/, "")}/monev?tab=meeting&meetingId=${encodeURIComponent(m.id)}`,
  ];
  return lines.join("\n");
}
