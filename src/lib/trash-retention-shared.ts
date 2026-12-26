/** Aturan retensi Sampah yang aman dipakai di klien maupun server (tanpa akses database). */
export const TRASH_RETENTION_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Batas waktu: item Sampah dengan deletedAt <= tanggal ini sudah lewat masa simpan. */
export function getTrashCutoffDate(now: Date = new Date()): Date {
  return new Date(now.getTime() - TRASH_RETENTION_DAYS * DAY_MS);
}

/** Sisa hari sebelum item Sampah terhapus otomatis (0 = terhapus hari ini). */
export function getRemainingTrashDays(deletedAt: Date | string, now: Date = new Date()): number {
  const expiresAt = new Date(deletedAt).getTime() + TRASH_RETENTION_DAYS * DAY_MS;
  return Math.max(0, Math.ceil((expiresAt - now.getTime()) / DAY_MS));
}
