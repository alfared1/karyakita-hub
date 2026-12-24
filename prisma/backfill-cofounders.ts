/**
 * Sekali jalan setelah `prisma db push` menambah kolom User.isCoFounder (default false):
 * tandai 7 Mitra Pendiri Syirkah 'Abdan. Idempoten, hanya menyentuh 7 slot pendiri,
 * dan tidak mengubah kolom lain. Jalankan: npx tsx prisma/backfill-cofounders.ts
 */
import { PrismaClient } from "@prisma/client";

const FOUNDER_SLOT_NAMES = ["Alfatih", "Hilwa", "Ilham", "Novita", "Aywa", "Syarah", "Ahmad"];

async function main() {
  const prisma = new PrismaClient();
  try {
    const found = await prisma.user.findMany({
      where: { name: { in: FOUNDER_SLOT_NAMES } },
      select: { id: true, name: true, isCoFounder: true },
    });
    const missing = FOUNDER_SLOT_NAMES.filter((n) => !found.some((u) => u.name === n));
    if (found.length !== FOUNDER_SLOT_NAMES.length) {
      throw new Error(`Slot pendiri tidak lengkap (${found.length}/7). Tidak ada yang diubah. Hilang: ${missing.join(", ")}`);
    }
    const res = await prisma.user.updateMany({
      where: { name: { in: FOUNDER_SLOT_NAMES }, isCoFounder: false },
      data: { isCoFounder: true },
    });
    const total = await prisma.user.count({ where: { isCoFounder: true } });
    console.log(`Ditandai sekarang: ${res.count}. Total Mitra Pendiri: ${total}/7.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
