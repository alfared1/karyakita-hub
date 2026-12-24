/**
 * Pekan Sprint bulanan KaryaKita: Pekan 1 (tgl 1–7), 2 (8–14), 3 (15–21), 4 (22–akhir bulan).
 * Fungsi murni tanpa Prisma, aman dipakai di klien maupun server.
 */

export type SprintWeek = 1 | 2 | 3 | 4;
export const SPRINT_WEEKS: SprintWeek[] = [1, 2, 3, 4];

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const YMD = /^(\d{4})-(\d{2})-(\d{2})/;

export function daysInMonth(year: number, month0: number) {
  return new Date(Date.UTC(year, month0 + 1, 0)).getUTCDate();
}

export function weekFromDay(day: number): SprintWeek {
  if (day <= 7) return 1;
  if (day <= 14) return 2;
  if (day <= 21) return 3;
  return 4;
}

/** Tanggal string `YYYY-MM-DD` dibaca apa adanya (tanpa geser zona waktu); objek Date memakai tanggal lokal. */
export function getSprintWeekFromDate(date: Date | string): SprintWeek {
  if (typeof date === "string") {
    const m = YMD.exec(date);
    if (m) return weekFromDay(Number(m[3]));
    return weekFromDay(new Date(date).getDate());
  }
  return weekFromDay(date.getDate());
}

export function weekDayRange(year: number, month0: number, week: SprintWeek) {
  const start = (week - 1) * 7 + 1;
  const end = week === 4 ? daysInMonth(year, month0) : week * 7;
  return { start, end };
}

/** Label rentang untuk pemilih: "Tgl 1–7", "Tgl 22–31". */
export function weekRangeLabel(week: SprintWeek, year?: number, month0?: number) {
  if (week === 4) {
    return year !== undefined && month0 !== undefined
      ? `Tgl 22–${daysInMonth(year, month0)}`
      : "Tgl 22–akhir bulan";
  }
  const { start, end } = weekDayRange(2000, 0, week);
  return `Tgl ${start}–${end}`;
}

export function parseYmd(value: string): { year: number; month0: number; day: number } | null {
  const m = YMD.exec(value);
  if (!m) return null;
  const year = Number(m[1]);
  const month0 = Number(m[2]) - 1;
  const day = Number(m[3]);
  if (month0 < 0 || month0 > 11 || day < 1 || day > daysInMonth(year, month0)) return null;
  return { year, month0, day };
}

const pad = (n: number) => String(n).padStart(2, "0");
export const toYmd = (year: number, month0: number, day: number) => `${year}-${pad(month0 + 1)}-${pad(day)}`;

/** Hari terakhir pekan terpilih di bulan yang sama dengan `baseYmd` (atau bulan berjalan). */
export function lastDayOfWeekYmd(week: SprintWeek, baseYmd?: string) {
  const base = (baseYmd && parseYmd(baseYmd)) || todayParts();
  return toYmd(base.year, base.month0, weekDayRange(base.year, base.month0, week).end);
}

/**
 * Sinkronisasi pilihan Pekan manual → Tanggal Tenggat: bila tanggal kosong atau berada di pekan lain,
 * pindahkan ke hari terakhir pekan terpilih; bila sudah di pekan yang sama, biarkan.
 */
export function alignDueDateToWeek(week: SprintWeek, dueYmd: string) {
  const parsed = parseYmd(dueYmd);
  if (parsed && weekFromDay(parsed.day) === week) return dueYmd;
  return lastDayOfWeekYmd(week, parsed ? dueYmd : undefined);
}

/** Bagian tanggal hari ini menurut Asia/Jakarta (WIB). */
export function todayParts() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  return parseYmd(parts)!;
}

export function sprintTitle(year: number, month0: number, week: SprintWeek) {
  return `Pekan ${week} · ${MONTHS[month0]} ${year}`;
}

export function monthLabel(year: number, month0: number) {
  return `${MONTHS[month0]} ${year}`;
}

export const monthKey = (year: number, month0: number) => `${year}-${pad(month0 + 1)}`;

/** Baca judul baku "Pekan 3 · Des 2026". */
export function parseSprintTitle(title: string): { year: number; month0: number; week: SprintWeek } | null {
  const m = /^Pekan\s+([1-4])\s+·\s+([A-Za-z]{3})\s+(\d{4})$/.exec(title.trim());
  if (!m) return null;
  const month0 = MONTHS.findIndex((x) => x.toLowerCase() === m[2].toLowerCase());
  if (month0 < 0) return null;
  return { year: Number(m[3]), month0, week: Number(m[1]) as SprintWeek };
}

/** Slot (bulan + pekan) sebuah tugas: dari judul sprint baku, atau dari tanggal tenggat bila judulnya bebas. */
export function taskSprintSlot(task: { dueDate: string; sprint: { title: string } }) {
  const fromTitle = parseSprintTitle(task.sprint.title);
  if (fromTitle) return fromTitle;
  const d = parseYmd(task.dueDate.slice(0, 10));
  if (!d) return null;
  return { year: d.year, month0: d.month0, week: weekFromDay(d.day) };
}
