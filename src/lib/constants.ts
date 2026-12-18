import { FinanceStatus, FinanceType, LeadStage, Role, TaskStatus } from "@prisma/client";

export const ROLE_META: Record<Role, { label: string; description: string; badgeClass: string }> = {
  SUPER_ADMIN: {
    label: "Super Admin",
    description: "Akses penuh seluruh modul, peran tim, dan persetujuan akhir",
    badgeClass: "bg-[#EEF5F2] text-[#0F4C3A] border-[#0F4C3A]/15",
  },
  OPS_ADMIN: {
    label: "Admin Operasional",
    description: "Kelola sprint, Mode Ujian, tinjau tugas, dan laporan monev",
    badgeClass: "bg-sky-50 text-sky-800 border-sky-200",
  },
  FINANCE_ADMIN: {
    label: "Admin Keuangan",
    description: "Verifikasi Maker-Checker transaksi kas dan zakat/infaq studio",
    badgeClass: "bg-[#FEF3C7] text-[#B45309] border-[#F59E0B]/30",
  },
  TECH_CRM: {
    label: "Teknologi & CRM",
    description: "Kelola pipeline prospek klien, demo produk, dan tugas teknis",
    badgeClass: "bg-indigo-50 text-indigo-800 border-indigo-200",
  },
  MEMBER: {
    label: "Co-Founder",
    description: "Eksekusi tugas divisi, catat metrik media, dan ajukan kas",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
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
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200/80",
    dotClass: "bg-slate-400",
  },
  IN_PROGRESS: {
    label: "Sedang Dikerjakan",
    shortLabel: "Dikerjakan",
    badgeClass: "bg-sky-50 text-sky-700 border-sky-200/80",
    dotClass: "bg-sky-500",
  },
  IN_REVIEW: {
    label: "Menunggu Cek",
    shortLabel: "Menunggu Cek",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200/90",
    dotClass: "bg-amber-500",
  },
  DONE: {
    label: "Selesai",
    shortLabel: "Selesai",
    badgeClass: "bg-emerald-50 text-[#0F4C3A] border-emerald-200/90",
    dotClass: "bg-[#0F4C3A]",
  },
};

export const LEAD_STAGE_META: Record<
  LeadStage,
  { label: string; badgeClass: string; order: number }
> = {
  RISET: {
    label: "Riset",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
    order: 1,
  },
  DEMO_SIAP: {
    label: "Demo Siap",
    badgeClass: "bg-indigo-50 text-indigo-700 border-indigo-200",
    order: 2,
  },
  OUTREACH: {
    label: "Menunggu Feedback",
    badgeClass: "bg-sky-50 text-sky-700 border-sky-200",
    order: 3,
  },
  DISKUSI: {
    label: "Diskusi Konsep",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
    order: 4,
  },
  DEAL: {
    label: "Deal",
    badgeClass: "bg-emerald-50 text-[#0F4C3A] border-emerald-200",
    order: 5,
  },
  BATAL: {
    label: "Batal",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
    order: 6,
  },
};

export const FINANCE_TYPE_META: Record<
  FinanceType,
  { label: string; badgeClass: string; sign: "+" | "-" }
> = {
  INCOME: {
    label: "Pemasukan",
    badgeClass: "bg-emerald-50 text-[#0F4C3A] border-emerald-200",
    sign: "+",
  },
  EXPENSE: {
    label: "Pengeluaran",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
    sign: "-",
  },
  ZAKAT_INFAQ: {
    label: "Zakat & Infaq",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
    sign: "-",
  },
};

export const FINANCE_STATUS_META: Record<
  FinanceStatus,
  { label: string; badgeClass: string }
> = {
  PENDING: {
    label: "Menunggu Cek",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
  },
  APPROVED: {
    label: "Disetujui",
    badgeClass: "bg-emerald-50 text-[#0F4C3A] border-emerald-200",
  },
  REJECTED: {
    label: "Ditolak",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
  },
};

export const MEDIA_CHANNELS = ["Instagram", "TikTok", "Media Eksternal"] as const;

export const GRADUATION_CASH_TARGET_IDR = 3_500_000;
