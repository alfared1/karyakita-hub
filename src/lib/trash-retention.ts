import "server-only";
import { prisma } from "@/lib/prisma";
import { TRASH_RETENTION_DAYS, getRemainingTrashDays, getTrashCutoffDate } from "@/lib/trash-retention-shared";

export { TRASH_RETENTION_DAYS, getRemainingTrashDays, getTrashCutoffDate };

export interface TrashPurgeSummary {
  ok: true;
  retentionDays: number;
  cutoffDate: string;
  purged: { tasks: number; leads: number; studioReports: number; sheetWorkbooks: number; profitShareDrafts: number };
  total: number;
  /** Sampah Keuangan (transaksi & kontrak sewa) sengaja tidak ikut dihapus otomatis. */
  financeExcluded: true;
}

/**
 * Hapus permanen Tugas, Prospek Klien, laporan Studio Data, dan Lembar Kerja yang sudah lebih dari 30 hari di Sampah.
 * Hanya menyasar baris dengan deletedAt IS NOT NULL AND deletedAt <= cutoff, sehingga data aktif
 * dan data Arsip (deletedAt IS NULL) tidak pernah tersentuh. Keuangan tidak termasuk.
 */
export async function purgeExpiredTrash(now: Date = new Date()): Promise<TrashPurgeSummary> {
  const cutoff = getTrashCutoffDate(now);
  const expired = { deletedAt: { not: null, lte: cutoff } };
  // Arsip (deletedAt IS NULL) tidak pernah cocok dengan filter ini. Halaman & komponen laporan ikut terhapus (Cascade).
  // Tab, riwayat versi, dan kehadiran Lembar Kerja juga ikut terhapus (Cascade).
  // Draf Bagi Hasil Syirkah yang dihapus (hanya status DRAFT; rincian & alokasi ikut terhapus lewat Cascade).
  const [tasks, leads, studioReports, sheetWorkbooks, profitShareDrafts] = await prisma.$transaction([
    prisma.task.deleteMany({ where: expired }),
    prisma.clientLead.deleteMany({ where: expired }),
    prisma.biReport.deleteMany({ where: expired }),
    prisma.sheetWorkbook.deleteMany({ where: expired }),
    prisma.profitShareRecord.deleteMany({ where: { ...expired, status: "DRAFT" } }),
  ]);
  return {
    ok: true,
    retentionDays: TRASH_RETENTION_DAYS,
    cutoffDate: cutoff.toISOString(),
    purged: { tasks: tasks.count, leads: leads.count, studioReports: studioReports.count, sheetWorkbooks: sheetWorkbooks.count, profitShareDrafts: profitShareDrafts.count },
    total: tasks.count + leads.count + studioReports.count + sheetWorkbooks.count + profitShareDrafts.count,
    financeExcluded: true,
  };
}

let lastPurgeAt = 0;

/**
 * Penghapusan "malas" saat halaman Sampah dibuka: maksimal sekali per interval per instans,
 * dan tidak pernah menggagalkan pemanggil (kesalahan hanya dicatat).
 */
export async function purgeExpiredTrashIfStale(minIntervalMs = 10 * 60 * 1000): Promise<TrashPurgeSummary | null> {
  const now = Date.now();
  if (now - lastPurgeAt < minIntervalMs) return null;
  lastPurgeAt = now;
  try {
    return await purgeExpiredTrash(new Date(now));
  } catch (err) {
    console.error("[trash-retention] purge malas gagal", err instanceof Error ? err.message : err);
    return null;
  }
}
