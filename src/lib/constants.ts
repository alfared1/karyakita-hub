import { FinanceStatus, FinanceType, LeadStage, Role, TaskStatus } from "@prisma/client";

export const ROLE_META: Record<Role, { label: string; description: string; badgeClass: string }> = {
  SUPER_ADMIN: {
    label: "Super Admin",
    description: "Akses penuh seluruh modul, peran tim, dan persetujuan akhir",
    badgeClass: "bg-[#0F4C3A]/[0.11] text-[#0F4C3A]",
  },
  OPS_ADMIN: {
    label: "Admin Operasional",
    description: "Kelola sprint, Mode Ujian, tinjau tugas, dan laporan monev",
    badgeClass: "bg-sky-500/[0.12] text-sky-700",
  },
  FINANCE_ADMIN: {
    label: "Admin Keuangan",
    description: "Verifikasi Maker-Checker transaksi kas dan zakat/infaq studio",
    badgeClass: "bg-[#F59E0B]/[0.15] text-[#B45309]",
  },
  TECH_CRM: {
    label: "Teknologi & CRM",
    description: "Kelola pipeline prospek klien, demo produk, dan tugas teknis",
    badgeClass: "bg-indigo-500/[0.12] text-indigo-700",
  },
  MEMBER: {
    label: "Co-Founder",
    description: "Eksekusi tugas divisi, catat metrik media, dan ajukan kas",
    badgeClass: "bg-[#767680]/[0.12] text-[#3A3A3C]",
  },
};

export const DIVISIONS = [
  "PIC",
  "Manajemen",
  "Dashboard",
  "Keuangan",
  "Affiliate",
  "Media Sosial",
  "Editing",
] as const;

export const TASK_STATUS_META: Record<
  TaskStatus,
  { label: string; shortLabel: string; badgeClass: string; dotClass: string }
> = {
  TODO: {
    label: "Belum Dikerjakan",
    shortLabel: "Belum",
    badgeClass: "bg-[#767680]/[0.12] text-[#3A3A3C]",
    dotClass: "bg-[#8E8E93]",
  },
  IN_PROGRESS: {
    label: "Sedang Dikerjakan",
    shortLabel: "Dikerjakan",
    badgeClass: "bg-sky-500/[0.12] text-sky-700",
    dotClass: "bg-sky-500",
  },
  IN_REVIEW: {
    label: "Menunggu Cek",
    shortLabel: "Menunggu Cek",
    badgeClass: "bg-[#F59E0B]/[0.15] text-[#B45309]",
    dotClass: "bg-amber-500",
  },
  DONE: {
    label: "Selesai",
    shortLabel: "Selesai",
    badgeClass: "bg-[#0F4C3A]/[0.11] text-[#0F4C3A]",
    dotClass: "bg-[#0F4C3A]",
  },
};

export const LEAD_STAGE_META: Record<
  LeadStage,
  { label: string; badgeClass: string; order: number }
> = {
  RISET: {
    label: "Riset",
    badgeClass: "bg-[#767680]/[0.12] text-[#3A3A3C]",
    order: 1,
  },
  DEMO_SIAP: {
    label: "Demo Siap",
    badgeClass: "bg-indigo-500/[0.12] text-indigo-700",
    order: 2,
  },
  OUTREACH: {
    label: "Menunggu Feedback",
    badgeClass: "bg-sky-500/[0.12] text-sky-700",
    order: 3,
  },
  DISKUSI: {
    label: "Diskusi Konsep",
    badgeClass: "bg-[#F59E0B]/[0.15] text-[#B45309]",
    order: 4,
  },
  DEAL: {
    label: "Deal",
    badgeClass: "bg-[#0F4C3A]/[0.11] text-[#0F4C3A]",
    order: 5,
  },
  BATAL: {
    label: "Batal",
    badgeClass: "bg-rose-500/[0.12] text-rose-700",
    order: 6,
  },
};

export const FINANCE_TYPE_META: Record<
  FinanceType,
  { label: string; badgeClass: string; sign: "+" | "-" }
> = {
  INCOME: {
    label: "Pemasukan",
    badgeClass: "bg-[#0F4C3A]/[0.11] text-[#0F4C3A]",
    sign: "+",
  },
  EXPENSE: {
    label: "Pengeluaran",
    badgeClass: "bg-rose-500/[0.12] text-rose-700",
    sign: "-",
  },
  ZAKAT_INFAQ: {
    label: "Zakat & Infaq",
    badgeClass: "bg-[#F59E0B]/[0.15] text-[#B45309]",
    sign: "-",
  },
};

export const FINANCE_STATUS_META: Record<
  FinanceStatus,
  { label: string; badgeClass: string }
> = {
  PENDING: {
    label: "Menunggu Cek",
    badgeClass: "bg-[#F59E0B]/[0.15] text-[#B45309]",
  },
  APPROVED: {
    label: "Disetujui",
    badgeClass: "bg-[#0F4C3A]/[0.11] text-[#0F4C3A]",
  },
  REJECTED: {
    label: "Ditolak",
    badgeClass: "bg-rose-500/[0.12] text-rose-700",
  },
};

export const MEDIA_CHANNELS = ["Instagram", "TikTok", "Media Eksternal"] as const;

export const GRADUATION_CASH_TARGET_IDR = 3_500_000;
