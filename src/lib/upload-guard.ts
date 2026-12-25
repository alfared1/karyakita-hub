import { Prisma } from "@prisma/client";
import { after } from "next/server";
import { prisma } from "@/lib/prisma";

/**
 * Pengaman unggahan bersama untuk lampiran tugas, foto bukti meeting, dan bukti transaksi.
 * 1) Kuota per akun (gabungan ketiga jenis), dicek di dalam transaksi dengan advisory lock
 *    per pengguna sehingga unggahan paralel tidak bisa melewati batas.
 * 2) Penyapu berkas yatim: berkas yang tidak dirujuk data mana pun setelah masa tenggang dihapus.
 */
export const UPLOAD_QUOTA = {
  burstCount: 40, // berkas per 10 menit
  burstWindowMs: 10 * 60 * 1000,
  dailyCount: 150, // berkas per 24 jam
  dailyBytes: 100 * 1024 * 1024, // 100 MB per 24 jam
  dayMs: 24 * 60 * 60 * 1000,
} as const;

export class UploadQuotaError extends Error {
  status = 429;
}

type Tx = Prisma.TransactionClient;

/**
 * Batas waktu sebagai timestamp UTC tanpa zona (sesuai kolom Prisma `timestamp(3)`), dihitung di SQL
 * dari epoch ms supaya tidak bergeser oleh zona waktu sesi Postgres.
 */
const utcCut = (ms: number) => Prisma.sql`(to_timestamp(${ms}::double precision / 1000) AT TIME ZONE 'UTC')`;

async function usageSince(tx: Tx, userId: string, sinceMs: number) {
  const since = utcCut(sinceMs);
  const rows = await tx.$queryRaw<{ n: bigint; bytes: bigint | null }[]>`
    SELECT COUNT(*)::bigint AS n, COALESCE(SUM(size), 0)::bigint AS bytes FROM (
      SELECT size FROM "TaskAttachment" WHERE "uploadedById" = ${userId} AND "createdAt" >= ${since}
      UNION ALL
      SELECT size FROM "MonevMeetingPhoto" WHERE "uploadedById" = ${userId} AND "createdAt" >= ${since}
      UNION ALL
      SELECT size FROM "FinanceProof" WHERE "uploadedById" = ${userId} AND "createdAt" >= ${since}
    ) u`;
  return { count: Number(rows[0]?.n ?? 0), bytes: Number(rows[0]?.bytes ?? 0) };
}

/**
 * Jalankan penyimpanan berkas di bawah kuota. `store` menerima client transaksi dan wajib
 * menulis lewat client itu agar pengecekan + penulisan atomik per pengguna.
 */
export async function withUploadQuota<T>(userId: string, incomingBytes: number, store: (tx: Tx) => Promise<T>): Promise<T> {
  const result = await prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"upload:" + userId}))`;
      const now = Date.now();
      const burst = await usageSince(tx, userId, now - UPLOAD_QUOTA.burstWindowMs);
      if (burst.count >= UPLOAD_QUOTA.burstCount) {
        throw new UploadQuotaError(`Batas unggah tercapai: maksimal ${UPLOAD_QUOTA.burstCount} berkas per 10 menit. Coba lagi beberapa menit lagi.`);
      }
      const day = await usageSince(tx, userId, now - UPLOAD_QUOTA.dayMs);
      if (day.count >= UPLOAD_QUOTA.dailyCount) {
        throw new UploadQuotaError(`Batas unggah harian tercapai: maksimal ${UPLOAD_QUOTA.dailyCount} berkas per 24 jam.`);
      }
      if (day.bytes + incomingBytes > UPLOAD_QUOTA.dailyBytes) {
        throw new UploadQuotaError("Batas unggah harian tercapai: maksimal 100 MB per 24 jam.");
      }
      return store(tx);
    },
    { timeout: 20_000, maxWait: 10_000 }
  );
  scheduleOrphanSweep();
  return result;
}

/** Masa tenggang sebelum berkas yang tidak dirujuk dianggap yatim. Bukti keuangan diberi lebih lama. */
export const ORPHAN_GRACE = {
  taskMs: 48 * 60 * 60 * 1000,
  meetingMs: 48 * 60 * 60 * 1000,
  financeMs: 7 * 24 * 60 * 60 * 1000,
} as const;
const SWEEP_BATCH = 50;

/**
 * Hapus berkas yatim. Rujukan dicek secara konservatif (pencocokan teks id UUID di kolom rujukan,
 * termasuk tugas & transaksi yang ada di Sampah/Arsip), jadi berkas yang masih dipakai tidak tersentuh.
 */
export async function sweepOrphanUploads(now = new Date()) {
  const taskCut = utcCut(now.getTime() - ORPHAN_GRACE.taskMs);
  const meetCut = utcCut(now.getTime() - ORPHAN_GRACE.meetingMs);
  const finCut = utcCut(now.getTime() - ORPHAN_GRACE.financeMs);
  const task = await prisma.$executeRaw`
    DELETE FROM "TaskAttachment" a WHERE a.id IN (
      SELECT x.id FROM "TaskAttachment" x
      WHERE x."createdAt" < ${taskCut}
        AND NOT EXISTS (SELECT 1 FROM "Task" t WHERE t."submissionAttachments"::text LIKE '%' || x.id || '%')
        AND NOT EXISTS (SELECT 1 FROM "TaskMemberSubmission" m WHERE m."submissionAttachments"::text LIKE '%' || x.id || '%')
      LIMIT ${SWEEP_BATCH})`;
  const meeting = await prisma.$executeRaw`
    DELETE FROM "MonevMeetingPhoto" p WHERE p.id IN (
      SELECT x.id FROM "MonevMeetingPhoto" x
      WHERE x."createdAt" < ${meetCut}
        AND NOT EXISTS (SELECT 1 FROM "MonevMeetingNote" m WHERE m."proofPhotos"::text LIKE '%' || x.id || '%')
      LIMIT ${SWEEP_BATCH})`;
  const finance = await prisma.$executeRaw`
    DELETE FROM "FinanceProof" f WHERE f.id IN (
      SELECT x.id FROM "FinanceProof" x
      WHERE x."createdAt" < ${finCut}
        AND NOT EXISTS (SELECT 1 FROM "FinanceRecord" r WHERE r."proofUrl" LIKE '%' || x.id || '%')
        AND NOT EXISTS (SELECT 1 FROM "FinanceTransaction" t WHERE t."proofUrl" LIKE '%' || x.id || '%')
      LIMIT ${SWEEP_BATCH})`;
  return { task, meeting, finance };
}

const SWEEP_INTERVAL_MS = Number(process.env.UPLOAD_SWEEP_INTERVAL_MS ?? 10 * 60 * 1000);
let lastSweep = 0;

/** Penyapuan oportunistis setelah unggahan sukses: maks. sekali per 10 menit per instans, di luar jalur respons. */
function scheduleOrphanSweep() {
  const now = Date.now();
  if (now - lastSweep < SWEEP_INTERVAL_MS) return;
  lastSweep = now;
  const run = () => sweepOrphanUploads().catch((err) => console.error("[upload-guard] sweep gagal", err));
  try {
    after(run);
  } catch {
    void run();
  }
}
