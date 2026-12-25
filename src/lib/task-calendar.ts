/**
 * Kalender Tugas di Beranda: fungsi murni (aman untuk klien & server).
 * Sumber data tetap tabel Task; semua tanggal berupa string `YYYY-MM-DD` menurut Asia/Jakarta (WIB).
 */
import { parseYmd, toYmd } from "@/lib/sprint-week";

export type CalendarStatus = "TODO" | "IN_PROGRESS" | "IN_REVIEW" | "DONE";
export type CalendarScope = "MINE" | "TEAM";
export type CalendarTone = "overdue" | "urgent" | "normal";
/** Lapisan kalender: semua, hanya tenggat tugas, atau hanya agenda Monev. */
export type CalendarLayer = "ALL" | "TASK" | "MONEV";

export interface CalendarTask {
  id: string;
  title: string;
  /** Tanggal tenggat menurut WIB. */
  due: string;
  allTeam: boolean;
  /** Ditugaskan ke akun yang login, atau tugas Seluruh Tim. */
  mine: boolean;
  /** Status tugas; untuk Seluruh Tim = agregat seluruh anggota. */
  status: CalendarStatus;
  blocked: boolean;
  /** Status pribadi akun yang login (Seluruh Tim); tugas individu = sama dengan status tugas. */
  myStatus: CalendarStatus;
  myBlocked: boolean;
  assigneeName: string | null;
  /** Progres anggota aktif untuk tugas Seluruh Tim. */
  team: { done: number; total: number } | null;
}

const WIB_YMD = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" });

/** Date → `YYYY-MM-DD` menurut WIB (bukan potongan ISO/UTC). */
export const wibYmd = (date: Date) => WIB_YMD.format(date);

const utc = (ymd: string) => {
  const p = parseYmd(ymd)!;
  return new Date(Date.UTC(p.year, p.month0, p.day));
};
const fromUtc = (d: Date) => toYmd(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());

export function addDays(ymd: string, n: number) {
  const d = utc(ymd);
  d.setUTCDate(d.getUTCDate() + n);
  return fromUtc(d);
}

export const monthOf = (ymd: string) => ymd.slice(0, 7);

/** Tanggal 1 pada bulan yang digeser `n` bulan. */
export function shiftMonth(ymd: string, n: number) {
  const p = parseYmd(ymd)!;
  return fromUtc(new Date(Date.UTC(p.year, p.month0 + n, 1)));
}

/** Senin pada pekan yang memuat tanggal ini. */
export const weekStart = (ymd: string) => addDays(ymd, -((utc(ymd).getUTCDay() + 6) % 7));

/** Baris pekan (Sen–Min) yang menutup satu bulan penuh. */
export function monthWeeks(ymd: string) {
  const month = monthOf(ymd);
  const weeks: string[][] = [];
  for (let s = weekStart(`${month}-01`); s < shiftMonth(ymd, 1); s = addDays(s, 7)) {
    weeks.push(Array.from({ length: 7 }, (_, i) => addDays(s, i)));
  }
  return weeks;
}

const fmt = (opts: Intl.DateTimeFormatOptions) => {
  const f = new Intl.DateTimeFormat("id-ID", { timeZone: "UTC", ...opts });
  return (ymd: string) => f.format(utc(ymd));
};
/** "Jumat, 25 Desember 2026" */
export const longDate = fmt({ weekday: "long", day: "numeric", month: "long", year: "numeric" });
/** "Desember 2026" */
export const longMonth = fmt({ month: "long", year: "numeric" });
const shortMonth = fmt({ month: "short", year: "numeric" });
/** "28 Des" */
export const shortDate = fmt({ day: "numeric", month: "short" });

/** Judul strip pekan: "Desember 2026", atau "Des 2026 – Jan 2027" bila melintasi bulan. */
export function weekLabel(ymd: string) {
  const start = weekStart(ymd);
  const end = addDays(start, 6);
  return monthOf(start) === monthOf(end) ? longMonth(start) : `${shortMonth(start)} – ${shortMonth(end)}`;
}

/** Status yang berlaku pada filter aktif: "Tugas Saya" memakai status pribadi akun yang login. */
export function effective(task: CalendarTask, scope: CalendarScope) {
  const status = scope === "MINE" ? task.myStatus : task.status;
  const blocked = (scope === "MINE" ? task.myBlocked : task.blocked) && status !== "DONE";
  return { status, blocked };
}

/**
 * Satu warna per tugas: terlambat > mendesak (Terkendala / hari ini / H-1) > aktif atau selesai.
 * Terlambat = lewat tenggat & hasil belum dikumpulkan (sama dengan label "Terlambat" di Papan Tugas);
 * hasil yang sudah Menunggu Review tidak dihitung terlambat.
 */
export function taskTone(task: CalendarTask, scope: CalendarScope, today: string): CalendarTone {
  const { status, blocked } = effective(task, scope);
  if (status === "DONE") return "normal";
  if (task.due < today) return status === "IN_REVIEW" ? "normal" : "overdue";
  if (blocked || task.due <= addDays(today, 1)) return "urgent";
  return "normal";
}

const TONES: CalendarTone[] = ["overdue", "urgent", "normal"];

/** Titik penanda satu tanggal: paling banyak satu per warna (maks. 3). */
export function dayTones(tasks: CalendarTask[], scope: CalendarScope, today: string) {
  const found = new Set(tasks.map((t) => taskTone(t, scope, today)));
  return TONES.filter((t) => found.has(t));
}

/** Tenggat belum selesai yang paling dekat mulai hari ini, selain tanggal terpilih. */
export function nearestDue(tasks: CalendarTask[], scope: CalendarScope, today: string, selected: string) {
  return tasks.reduce<string | null>(
    (best, t) =>
      t.due >= today && t.due !== selected && effective(t, scope).status !== "DONE" && (!best || t.due < best) ? t.due : best,
    null
  );
}
