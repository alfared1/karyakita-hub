import { FinanceStatus, FinanceType, LeadStage, Role, TaskStatus } from "@prisma/client";

export const ROLE_META: Record<Role, { label: string; description: string; badgeClass: string }> = {
  SUPER_ADMIN: {
    label: "Super Admin",
    description: "Akses penuh seluruh modul, peran tim, dan persetujuan akhir",
    badgeClass: "bg-[#EEF5F2] text-[#0F4C3A] ring-1 ring-inset ring-[#0F4C3A]/20",
  },
  OPS_ADMIN: {
    label: "Admin Operasional",
    description: "Kelola sprint, Mode Ujian, tinjau tugas, dan laporan monev",
    badgeClass: "bg-[#EEF5F2] text-[#0F4C3A] ring-1 ring-inset ring-[#0F4C3A]/20",
  },
  FINANCE_ADMIN: {
    label: "Admin Keuangan",
    description: "Verifikasi Maker-Checker transaksi kas dan zakat/infaq studio",
    badgeClass: "bg-[#EEF5F2] text-[#0F4C3A] ring-1 ring-inset ring-[#0F4C3A]/20",
  },
  TECH_CRM: {
    label: "Teknologi & CRM",
    description: "Kelola pipeline prospek klien, demo produk, dan tugas teknis",
    badgeClass: "bg-[#EEF5F2] text-[#0F4C3A] ring-1 ring-inset ring-[#0F4C3A]/20",
  },
  MEMBER: {
    label: "Co-Founder",
    description: "Eksekusi tugas divisi, catat metrik media, dan ajukan kas",
    badgeClass: "bg-[#EEF5F2] text-[#0F4C3A] ring-1 ring-inset ring-[#0F4C3A]/20",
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
    label: "Belum Mulai",
    shortLabel: "Belum",
    badgeClass: "bg-[#F4F4F6] text-[#3A3A3C] ring-1 ring-inset ring-black/[0.08]",
    dotClass: "bg-[#8E8E93]",
  },
  IN_PROGRESS: {
    label: "Dikerjakan",
    shortLabel: "Dikerjakan",
    badgeClass: "bg-white text-[#15634D] ring-1 ring-inset ring-[#15634D]/35",
    dotClass: "bg-[#15634D]/45",
  },
  // Netral tegas (bukan amber) agar tidak tertukar dengan Terkendala.
  IN_REVIEW: {
    label: "Menunggu Review",
    shortLabel: "Review",
    badgeClass: "bg-[#E4EFEA] text-[#0B3B2D] ring-1 ring-inset ring-[#0F4C3A]/30",
    dotClass: "bg-[#2F7D64]",
  },
  DONE: {
    label: "Selesai",
    shortLabel: "Selesai",
    badgeClass: "bg-[#0F4C3A] text-white ring-1 ring-inset ring-[#0F4C3A]",
    dotClass: "bg-[#0F4C3A]",
  },
};

/** Penanda "Terkendala" (melengkapi status, bukan bagian enum TaskStatus). */
export const BLOCKED_BADGE = "bg-[#B45309] text-white ring-1 ring-inset ring-[#B45309]";

export const LEAD_STAGE_META: Record<
  LeadStage,
  { label: string; badgeClass: string; order: number }
> = {
  RISET: {
    label: "Riset",
    badgeClass: "bg-[#F4F4F6] text-[#3A3A3C] ring-1 ring-inset ring-black/[0.08]",
    order: 1,
  },
  DEMO_SIAP: {
    label: "Demo Siap",
    badgeClass: "bg-[#F1F5F9] text-[#475569] ring-1 ring-inset ring-[#475569]/20",
    order: 2,
  },
  OUTREACH: {
    label: "Menunggu Feedback",
    badgeClass: "bg-white text-[#15634D] ring-1 ring-inset ring-[#15634D]/35",
    order: 3,
  },
  DISKUSI: {
    label: "Diskusi Konsep",
    badgeClass: "bg-[#FEF3C7] text-[#B45309] ring-1 ring-inset ring-[#B45309]/20",
    order: 4,
  },
  DEAL: {
    label: "Deal",
    badgeClass: "bg-[#EEF5F2] text-[#0F4C3A] ring-1 ring-inset ring-[#0F4C3A]/20",
    order: 5,
  },
  BATAL: {
    label: "Batal",
    badgeClass: "bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-600/20",
    order: 6,
  },
};

export const FINANCE_TYPE_META: Record<
  FinanceType,
  { label: string; badgeClass: string; sign: "+" | "-" }
> = {
  INCOME: {
    label: "Pemasukan",
    badgeClass: "bg-[#EEF5F2] text-[#0F4C3A] ring-1 ring-inset ring-[#0F4C3A]/20",
    sign: "+",
  },
  EXPENSE: {
    label: "Pengeluaran",
    badgeClass: "bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-600/20",
    sign: "-",
  },
  ZAKAT_INFAQ: {
    label: "Zakat & Infaq",
    badgeClass: "bg-[#FEF3C7] text-[#B45309] ring-1 ring-inset ring-[#B45309]/20",
    sign: "-",
  },
};

export const FINANCE_STATUS_META: Record<
  FinanceStatus,
  { label: string; badgeClass: string }
> = {
  PENDING: {
    label: "Menunggu Cek",
    badgeClass: "bg-[#FEF3C7] text-[#B45309] ring-1 ring-inset ring-[#B45309]/20",
  },
  APPROVED: {
    label: "Disetujui",
    badgeClass: "bg-[#EEF5F2] text-[#0F4C3A] ring-1 ring-inset ring-[#0F4C3A]/20",
  },
  REJECTED: {
    label: "Ditolak",
    badgeClass: "bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-600/20",
  },
};

export const MEDIA_CHANNELS = ["Instagram", "TikTok", "Media Eksternal"] as const;

export const GRADUATION_CASH_TARGET_IDR = 3_500_000;

export const AUTH_AUDIT_EVENT_LABELS: Record<string, string> = {
  LOGIN_SUCCESS: "Masuk berhasil",
  LOGIN_FAILED: "Gagal masuk",
  LOGOUT: "Keluar",
  FORCE_LOGOUT: "Dipaksa keluar",
  PASSWORD_CHANGED: "Kredensial direset",
};
