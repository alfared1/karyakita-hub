import { PrismaClient, Role } from "@prisma/client";

const prisma = new PrismaClient();

/**
 * 7 Slot Profil Co-Founder KaryaKita (Self-Onboarding).
 * Semua slot dimulai dengan `email: null` dan akan diklaim sendiri oleh
 * masing-masing Co-Founder saat masuk pertama kali menggunakan Google + TEAM_INVITE_CODE.
 * Catatan: Seed ini sengaja TIDAK mengisi data contoh Tugas, Prospek, Keuangan, maupun Media
 * agar ruang kerja mulai dalam keadaan bersih.
 */
const CO_FOUNDER_SLOTS = [
  {
    name: "Alfatih",
    fullName: "Syauqi Muhammad Al Fatih",
    role: Role.SUPER_ADMIN,
    division: "PIC",
    avatarColor: "#0F4C3A",
  },
  {
    name: "Hilwa",
    fullName: "Hilwa Mufida",
    role: Role.OPS_ADMIN,
    division: "Manajemen",
    avatarColor: "#14532D",
  },
  {
    name: "Ilham",
    fullName: "Ilham Akbar",
    role: Role.TECH_CRM,
    division: "Dashboard",
    avatarColor: "#0369A1",
  },
  {
    name: "Novita",
    fullName: "Novita Rani",
    role: Role.FINANCE_ADMIN,
    division: "Keuangan",
    avatarColor: "#B45309",
  },
  {
    name: "Nazwa",
    fullName: "Nazwa Azahra",
    role: Role.MEMBER,
    division: "Affiliate",
    avatarColor: "#4338CA",
  },
  {
    name: "Syarah",
    fullName: "Syarah Fauziah",
    role: Role.MEMBER,
    division: "Media Sosial",
    avatarColor: "#BE185D",
  },
  {
    name: "Maul",
    fullName: "Ahmad Maulana",
    role: Role.MEMBER,
    division: "Editing",
    avatarColor: "#0F766E",
  },
];

async function main() {
  console.log("Menyiapkan 7 slot Co-Founder & 1 sprint aktif bersih...");

  for (const cf of CO_FOUNDER_SLOTS) {
    const existing = await prisma.user.findFirst({
      where: { name: cf.name },
    });

    if (existing) {
      await prisma.user.update({
        where: { id: existing.id },
        data: {
          fullName: cf.fullName,
          role: cf.role,
          division: cf.division,
          avatarColor: cf.avatarColor,
          isActive: true,
        },
      });
    } else {
      await prisma.user.create({
        data: {
          name: cf.name,
          fullName: cf.fullName,
          email: null,
          role: cf.role,
          division: cf.division,
          avatarColor: cf.avatarColor,
          isActive: true,
        },
      });
    }
  }

  // Pastikan minimal ada 1 sprint aktif kosong agar fitur Tambah Tugas & Monev siap pakai
  const sprintCount = await prisma.weeklySprint.count();
  if (sprintCount === 0) {
    await prisma.weeklySprint.create({
      data: {
        title: "Pekan 3 · Des 2026",
        startDate: new Date("2026-12-14T00:00:00+07:00"),
        endDate: new Date("2026-12-20T23:59:59+07:00"),
        isAcademicFreeze: false,
        monevNotes: null,
      },
    });
  }

  console.log("Seed bersih selesai (7 Co-Founder + sprint aktif tanpa data dummy).");
}

main()
  .catch((error) => {
    console.error("Gagal menjalankan seed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
