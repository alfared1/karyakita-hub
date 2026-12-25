/**
 * Tanda "Terlambat" (fungsi murni, aman untuk klien & server). Bukan status tersimpan:
 * dihitung dari tanggal tenggat (WIB) dan status pengerjaan, jadi tidak mengubah data apa pun.
 */
const WIB_YMD = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" });

/** Hari ini menurut WIB, `YYYY-MM-DD`. */
export const todayWibYmd = (now: Date = new Date()) => WIB_YMD.format(now);

/** Tenggat disimpan sebagai tanggal (00.00 UTC): string ISO cukup dipotong, Date diformat WIB. */
const dueYmdOf = (due: Date | string) => (typeof due === "string" ? due.slice(0, 10) : WIB_YMD.format(due));

/**
 * Terlambat = tenggat sudah lewat DAN hasil belum dikumpulkan (Belum Mulai / Dikerjakan, termasuk
 * Terkendala). Hasil yang sudah Menunggu Review atau Selesai tidak dihitung terlambat.
 */
export function isTaskLate(due: Date | string, status: string, today: string = todayWibYmd()) {
  if (status === "DONE" || status === "IN_REVIEW") return false;
  return dueYmdOf(due) < today;
}

/** Jumlah hari lewat tenggat (0 bila belum lewat). */
export function lateDays(due: Date | string, today: string = todayWibYmd()) {
  const d = Date.parse(`${dueYmdOf(due)}T00:00:00Z`);
  const t = Date.parse(`${today}T00:00:00Z`);
  return Math.max(0, Math.round((t - d) / 86_400_000));
}
