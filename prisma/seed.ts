import { PrismaClient, Role, TaskStatus, LeadStage, FinanceType, FinanceStatus } from "@prisma/client";

const prisma = new PrismaClient();

/**
 * 7 Slot Profil Co-Founder KaryaKita (Self-Onboarding).
 * Semua slot dimulai dengan `email: null` dan akan diklaim sendiri oleh
 * masing-masing Co-Founder saat masuk pertama kali menggunakan Google + TEAM_INVITE_CODE.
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
  console.log("Menyiapkan seed data KaryaKita Hub v2.0 (Self-Onboarding)...");

  const users = [];
  for (const cf of CO_FOUNDER_SLOTS) {
    const existing = await prisma.user.findFirst({
      where: { name: cf.name },
    });

    const user = existing
      ? await prisma.user.update({
          where: { id: existing.id },
          data: {
            fullName: cf.fullName,
            role: cf.role,
            division: cf.division,
            avatarColor: cf.avatarColor,
            isActive: true,
          },
        })
      : await prisma.user.create({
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

    users.push(user);
  }

  const [alfatih, hilwa, ilham, novita, nazwa, syarah, maul] = users;

  // Sprint aktif & sprint sebelumnya
  const existingSprints = await prisma.weeklySprint.findMany({
    orderBy: { startDate: "asc" },
  });

  let sprintActive = existingSprints.find((s) => s.title === "Pekan 3 · Des 2026");
  if (!sprintActive) {
    sprintActive = await prisma.weeklySprint.create({
      data: {
        title: "Pekan 3 · Des 2026",
        startDate: new Date("2026-12-14T00:00:00+07:00"),
        endDate: new Date("2026-12-20T23:59:59+07:00"),
        isAcademicFreeze: false,
        monevNotes:
          "Fokus pekan ini: finalisasi demo website prospek Sentul, peninjauan laporan keuangan Desember, dan publikasi 3 konten Reels studi kasus.",
      },
    });
  }

  let sprintPrev = existingSprints.find((s) => s.title === "Pekan 2 · Des 2026");
  if (!sprintPrev) {
    sprintPrev = await prisma.weeklySprint.create({
      data: {
        title: "Pekan 2 · Des 2026",
        startDate: new Date("2026-12-07T00:00:00+07:00"),
        endDate: new Date("2026-12-13T23:59:59+07:00"),
        isAcademicFreeze: false,
        monevNotes:
          "Sprint berjalan stabil. 1 klien baru masuk tahap Diskusi dan kas studio bertambah dari DP 50% proyek.",
      },
    });
  }

  const taskCount = await prisma.task.count({ where: { sprintId: sprintActive.id } });
  if (taskCount === 0) {
    await prisma.task.createMany({
      data: [
        {
          sprintId: sprintActive.id,
          assigneeId: ilham.id,
          title: "Deploy demo website Kopi Lembah Sentul",
          description: "Siapkan preview halaman depan & menu QR interaktif untuk presentasi ke pemilik usaha.",
          status: TaskStatus.DONE,
          driveLink: "https://drive.google.com/drive/folders/1demo-kopi-lembah",
          reviewNote: "Tampilan di ponsel dan desktop sudah rapi serta cepat dimuat.",
          reviewedById: alfatih.id,
          dueDate: new Date("2026-12-17T20:00:00+07:00"),
        },
        {
          sprintId: sprintActive.id,
          assigneeId: maul.id,
          title: "Editing Reels studi kasus website UMKM",
          description: "Finalisasi video durasi 32 detik dengan takarir Bahasa Indonesia yang jelas.",
          status: TaskStatus.IN_REVIEW,
          driveLink: "https://drive.google.com/file/d/1reels-umkm-final/view",
          dueDate: new Date("2026-12-19T18:00:00+07:00"),
        },
        {
          sprintId: sprintActive.id,
          assigneeId: syarah.id,
          title: "Jadwalkan 3 konten edukasi AI untuk UMKM",
          description: "Siapkan naskah singkat dan desain carousel Instagram untuk jam tayang malam.",
          status: TaskStatus.IN_PROGRESS,
          dueDate: new Date("2026-12-19T21:00:00+07:00"),
        },
        {
          sprintId: sprintActive.id,
          assigneeId: nazwa.id,
          title: "Follow-up 5 prospek mitra sekitar kampus Tazkia",
          description: "Kirim pesan perkenalan sopan beserta tautan portofolio KaryaKita Studio.",
          status: TaskStatus.TODO,
          dueDate: new Date("2026-12-20T16:00:00+07:00"),
        },
        {
          sprintId: sprintActive.id,
          assigneeId: hilwa.id,
          title: "Rekap progres sprint & kesiapan Mode Ujian",
          description: "Pastikan seluruh divisi melengkapi link Drive sebelum evaluasi Ahad malam.",
          status: TaskStatus.IN_PROGRESS,
          dueDate: new Date("2026-12-20T19:00:00+07:00"),
        },
        {
          sprintId: sprintActive.id,
          assigneeId: novita.id,
          title: "Rekonsiliasi nota domain & kas studio Desember",
          description: "Cocokkan bukti transfer pemasukan dan pengeluaran untuk persetujuan Maker-Checker.",
          status: TaskStatus.DONE,
          driveLink: "https://drive.google.com/file/d/1nota-kas-des/view",
          reviewNote: "Nominal sesuai mutasi rekening studio.",
          reviewedById: alfatih.id,
          dueDate: new Date("2026-12-16T20:00:00+07:00"),
        },
      ],
    });
  }

  const leadCount = await prisma.clientLead.count();
  if (leadCount === 0) {
    await prisma.clientLead.createMany({
      data: [
        {
          businessName: "Kopi Lembah Sentul",
          category: "Kuliner & Kafe",
          contactChannel: "WhatsApp · 0812-8890-1122",
          demoUrl: "https://demo-kopi-lembah.karyakita.id",
          stage: LeadStage.DISKUSI,
          picId: nazwa.id,
          notes: "Pemilik tertarik paket website + menu QR, sedang meninjau penawaran DP 50%.",
          nextFollowUp: new Date("2026-12-19T14:00:00+07:00"),
        },
        {
          businessName: "Klinik Gigi Tazkia Care",
          category: "Kesehatan",
          contactChannel: "Instagram · @tazkiacare",
          demoUrl: "https://demo-klinik.karyakita.id",
          stage: LeadStage.DEMO_SIAP,
          picId: ilham.id,
          notes: "Mockup sistem reservasi pasien sudah siap dikirim lewat WhatsApp.",
          nextFollowUp: new Date("2026-12-20T10:00:00+07:00"),
        },
        {
          businessName: "Batik Bogor Heritage",
          category: "Fashion & Retail",
          contactChannel: "WhatsApp · 0813-4421-9001",
          stage: LeadStage.OUTREACH,
          picId: alfatih.id,
          notes: "Sudah mengirim profil studio, menunggu jadwal pertemuan daring.",
          nextFollowUp: new Date("2026-12-21T11:00:00+07:00"),
        },
        {
          businessName: "Bimbel Cendekia Muda",
          category: "Pendidikan",
          contactChannel: "Email · halo@cendekiamuda.id",
          demoUrl: "https://demo-bimbel.karyakita.id",
          stage: LeadStage.DEAL,
          picId: hilwa.id,
          notes: "Sepakat paket Landing Page + Pendaftaran Siswa, DP 50% telah diverifikasi.",
        },
        {
          businessName: "Laundry Kilat Babakan Madang",
          category: "Jasa Lokal",
          contactChannel: "Kunjungan Langsung",
          stage: LeadStage.RISET,
          picId: nazwa.id,
          notes: "Membutuhkan sistem cek status cucian sederhana via WhatsApp.",
          nextFollowUp: new Date("2026-12-22T15:00:00+07:00"),
        },
      ],
    });
  }

  const financeCount = await prisma.financeRecord.count();
  if (financeCount === 0) {
    await prisma.financeRecord.createMany({
      data: [
        {
          type: FinanceType.INCOME,
          amount: 1750000,
          description: "DP 50% Pembuatan Website Bimbel Cendekia Muda",
          proofUrl: "https://drive.google.com/file/d/1bukti-dp-bimbel/view",
          createdById: novita.id,
          approvedById: alfatih.id,
          status: FinanceStatus.APPROVED,
        },
        {
          type: FinanceType.INCOME,
          amount: 1200000,
          description: "Pelunasan Jasa Otomasi Kasir Warung Sehat",
          proofUrl: "https://drive.google.com/file/d/1bukti-lunas-warung/view",
          createdById: novita.id,
          approvedById: alfatih.id,
          status: FinanceStatus.APPROVED,
        },
        {
          type: FinanceType.EXPENSE,
          amount: 320000,
          description: "Perpanjangan Domain .id & Hosting Bulanan Studio",
          proofUrl: "https://drive.google.com/file/d/1nota-hosting-des/view",
          createdById: ilham.id,
          approvedById: novita.id,
          status: FinanceStatus.APPROVED,
        },
        {
          type: FinanceType.ZAKAT_INFAQ,
          amount: 150000,
          description: "Infaq Operasional Jumat Berkah Studio",
          proofUrl: "https://drive.google.com/file/d/1bukti-infaq-des/view",
          createdById: novita.id,
          approvedById: alfatih.id,
          status: FinanceStatus.APPROVED,
        },
        {
          type: FinanceType.EXPENSE,
          amount: 185000,
          description: "Pembelian Paket Aset Desain & Lisensi Font Presentasi",
          proofUrl: "https://drive.google.com/file/d/1nota-aset-desain/view",
          createdById: maul.id,
          status: FinanceStatus.PENDING,
        },
      ],
    });
  }

  const mediaCount = await prisma.mediaMetric.count({ where: { sprintId: sprintActive.id } });
  if (mediaCount === 0) {
    await prisma.mediaMetric.createMany({
      data: [
        {
          sprintId: sprintActive.id,
          channel: "Instagram",
          title: "Reels: Cara UMKM Sentul Naik Omzet Lewat Menu Digital",
          url: "https://instagram.com/p/karyakita-demo-1",
          viewsCount: 2840,
          status: "Terbit",
          note: "Mendapat 14 simpanan dan 2 DM menanyakan paket website.",
          recordedById: syarah.id,
        },
        {
          sprintId: sprintActive.id,
          channel: "TikTok",
          title: "Di Balik Layar 7 Mahasiswa Membangun AI & Venture Studio",
          url: "https://tiktok.com/@karyakita/video/1",
          viewsCount: 4120,
          status: "Terbit",
          note: "Performa baik saat diunggah pukul 19:30 WIB.",
          recordedById: maul.id,
        },
        {
          sprintId: sprintActive.id,
          channel: "Media Eksternal",
          title: "Liputan Buletin Kampus STMIK Tazkia Edisi Inovasi Digital",
          url: "https://tazkia.ac.id/berita/karyakita",
          viewsCount: 650,
          status: "Terbit",
          note: "Menambah kredibilitas saat outreach ke calon klien lokal.",
          recordedById: alfatih.id,
        },
      ],
    });
  }

  console.log("Seed 7 slot Co-Founder KaryaKita Hub v2.0 selesai!");
}

main()
  .catch((error) => {
    console.error("Gagal menjalankan seed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
