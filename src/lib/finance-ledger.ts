/**
 * Rumus Pembukuan Resmi KaryaKita 2026 (Proposal Bisnis & Cetak Biru Operasional).
 * Murni fungsi (tanpa Prisma) agar dipakai bersama oleh /spreadsheets, /laporan-keuangan, dan API.
 * Seluruh rumus mengecualikan transaksi berstatus DIBATALKAN.
 */
import type {
  FinanceCategory,
  FinancePaymentMethod,
  FinanceTxnStatus,
  FinanceTxnType,
  IjarahBillingCycle,
  IjarahPackage,
  IjarahStatus,
} from "@prisma/client";

export const REPORT_YEAR = 2026;
export const REPORT_MONTHS = Array.from({ length: 12 }, (_, i) => `${REPORT_YEAR}-${String(i + 1).padStart(2, "0")}`);

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
export const monthShort = (month: string) => `${MONTH_NAMES[Number(month.slice(5, 7)) - 1] ?? month} ${month.slice(0, 4)}`;

/* ── Label resmi (identik Google Sheet "Pembukuan Resmi KaryaKita 2026") ── */

export const TYPE_LABEL: Record<FinanceTxnType, string> = { PEMASUKAN: "Pemasukan", PENGELUARAN: "Pengeluaran" };

export const CATEGORY_ORDER: FinanceCategory[] = ["WEBTECH", "DESIGN", "ASSIST_DATA", "MEDIA_AFFILIATE", "AI_ACADEMY", "OPERASIONAL"];
export const CATEGORY_LABEL: Record<FinanceCategory, string> = {
  WEBTECH: "WebTech",
  DESIGN: "Design",
  ASSIST_DATA: "Assist & Data",
  MEDIA_AFFILIATE: "Media & Affiliate",
  AI_ACADEMY: "AI Academy",
  OPERASIONAL: "Operasional",
};

/** Metode pembayaran yang boleh dipilih untuk transaksi baru. */
export const PAYMENT_METHODS_ACTIVE = ["BSI_7350300672", "QRIS", "KAS_TUNAI"] as const satisfies readonly FinancePaymentMethod[];
export const LEGACY_PAYMENT_METHODS = ["MAYAR"] as const satisfies readonly FinancePaymentMethod[];
export const PAYMENT_ORDER: FinancePaymentMethod[] = [...PAYMENT_METHODS_ACTIVE];
export const PAYMENT_LABEL: Record<FinancePaymentMethod, string> = {
  BSI_7350300672: "Transfer BSI (7350300672)",
  QRIS: "QRIS Resmi KaryaKita (0% Admin)",
  KAS_TUNAI: "Tunai / Kas Operasional",
  // Metode lama: hanya untuk menampilkan baris historis, tidak pernah ditawarkan sebagai pilihan.
  MAYAR: "Payment Gateway (lama)",
};
export const isActivePayment = (m: string) => (PAYMENT_METHODS_ACTIVE as readonly string[]).includes(m);
/** Pilihan dropdown; nilai lama milik baris historis ikut tampil (nonaktif) agar select tidak salah tampil. */
export const paymentChoices = (current?: FinancePaymentMethod | string | null) =>
  PAYMENT_ORDER.map((m) => ({ value: m, label: PAYMENT_LABEL[m], legacy: false })).concat(
    current && !PAYMENT_ORDER.includes(current as FinancePaymentMethod) && current in PAYMENT_LABEL
      ? [{ value: current as FinancePaymentMethod, label: PAYMENT_LABEL[current as FinancePaymentMethod], legacy: true }]
      : [],
  );

export const STATUS_LABEL: Record<FinanceTxnStatus, string> = { SELESAI: "Selesai", DP_50: "DP 50%", DIBATALKAN: "Dibatalkan" };

/* ── Sewa Terkelola (Akad Ijarah WebTech, BAB 3.2) ── */

export const IJARAH_ORDER: IjarahPackage[] = ["S1_LANDING_PAGE_TERKELOLA", "S2_CORPORATE_WEB_TERKELOLA", "S3_KATALOG_WEBAPP_TERKELOLA"];
export const IJARAH_PACKAGES: Record<IjarahPackage, { code: string; name: string; setupIdr: number; monthlyIdr: number; yearlyIdr: number; includes: string | null }> = {
  S1_LANDING_PAGE_TERKELOLA: { code: "S1", name: "S1. Landing Page Terkelola", setupIdr: 700_000, monthlyIdr: 299_000, yearlyIdr: 2_990_000, includes: null },
  S2_CORPORATE_WEB_TERKELOLA: { code: "S2", name: "S2. Corporate Website Terkelola", setupIdr: 1_100_000, monthlyIdr: 549_000, yearlyIdr: 5_490_000, includes: "Include Domain Hostinger" },
  S3_KATALOG_WEBAPP_TERKELOLA: { code: "S3", name: "S3. Katalog / Web App Standar Terkelola", setupIdr: 1_800_000, monthlyIdr: 899_000, yearlyIdr: 8_990_000, includes: "Include Domain + Neon DB" },
};
export const CYCLE_LABEL: Record<IjarahBillingCycle, string> = { BULANAN: "Bulanan", TAHUNAN: "Tahunan" };
export const LEASE_STATUS_LABEL: Record<IjarahStatus, string> = { AKTIF: "Aktif", JATUH_TEMPO: "Jatuh Tempo", BERHENTI: "Berhenti" };

export const recurringFee = (pkg: IjarahPackage, cycle: IjarahBillingCycle) =>
  cycle === "BULANAN" ? IJARAH_PACKAGES[pkg].monthlyIdr : IJARAH_PACKAGES[pkg].yearlyIdr;

/** Jatuh tempo berikutnya: +1 bulan atau +1 tahun (tanggal 31 dipangkas ke akhir bulan). */
export function advanceDueDate(from: Date, cycle: IjarahBillingCycle): Date {
  const d = new Date(from);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  if (cycle === "BULANAN") d.setUTCMonth(d.getUTCMonth() + 1);
  else d.setUTCFullYear(d.getUTCFullYear() + 1);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d;
}

/* ── Format angka (selalu dipakai bersama kelas tabular-nums) ── */

const NUM = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 });
export const rp = (n: number) => `${n < 0 ? "−" : ""}Rp${NUM.format(Math.abs(Math.round(n)))}`;
export const pct = (ratio: number | null, digits = 1) =>
  ratio === null ? "–" : `${new Intl.NumberFormat("id-ID", { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(ratio * 100)}%`;

/** Tanggal transaksi disimpan pukul 12.00 WIB agar tidak bergeser hari. */
export const dateFromInput = (ymd: string) => new Date(`${ymd}T12:00:00+07:00`);
export const toYmd = (d: Date | string) => {
  const date = typeof d === "string" ? new Date(d) : d;
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
};
export const wibStamp = (d: Date | string) =>
  `${new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(typeof d === "string" ? new Date(d) : d)} WIB`;

/* ── Rekap Arus Kas & Laba Rugi ── */

export interface LedgerRow {
  month: string;
  type: FinanceTxnType;
  category: FinanceCategory;
  amountIdr: number;
  status: FinanceTxnStatus;
}

export const isActive = (r: { status: FinanceTxnStatus }) => r.status !== "DIBATALKAN";
const inYear = (r: LedgerRow) => r.month.startsWith(`${REPORT_YEAR}-`);

export interface Totals {
  income: number;
  expense: number;
  profit: number;
  margin: number | null;
  incomeCount: number;
}

function totals(rows: LedgerRow[]): Totals {
  let income = 0;
  let expense = 0;
  let incomeCount = 0;
  for (const r of rows) {
    if (r.type === "PEMASUKAN") {
      income += r.amountIdr;
      incomeCount += 1;
    } else expense += r.amountIdr;
  }
  const profit = income - expense;
  return { income, expense, profit, margin: income > 0 ? profit / income : null, incomeCount };
}

export interface MonthRow {
  month: string;
  income: number;
  expense: number;
  net: number;
}
export interface CategoryRow {
  category: FinanceCategory;
  income: number;
  expense: number;
  net: number;
  share: number | null;
}

export interface BepStatus {
  phase: 1 | 2;
  reached: boolean;
  label: string;
  detail: string;
}

/** Status BEP 2-Fase (BAB 9): Fase 1 Zero-Cash biaya Rp0–Rp100.000/bln; Fase 2 biaya Rp1.500.000/bln. */
export function bepStatus(rows: LedgerRow[], month: string | null): BepStatus {
  const t = totals(rows);
  const months = month ? 1 : Math.max(1, new Set(rows.map((r) => r.month)).size);
  const avgExpense = t.expense / months;
  const avgIncome = t.income / months;
  const projectsPerMonth = t.incomeCount / months;
  if (avgExpense <= 100_000) {
    const reached = t.incomeCount >= 1;
    return {
      phase: 1,
      reached,
      label: reached ? "Fase 1 Zero-Cash · BEP tercapai" : "Fase 1 Zero-Cash · menunggu transaksi perdana",
      detail: "Biaya Rp0–Rp100.000/bln · BEP = 1 transaksi perdana",
    };
  }
  const reached = avgIncome >= 2_250_000 || projectsPerMonth >= 2;
  return {
    phase: 2,
    reached,
    label: reached ? "Fase 2 · BEP tercapai" : "Fase 2 · di bawah BEP",
    detail: "Biaya Rp1.500.000/bln · BEP = 2 proyek/bln atau Rp2.250.000/bln",
  };
}

export interface LedgerSummary {
  month: string | null;
  kpi: Totals;
  bep: BepStatus;
  monthly: MonthRow[];
  monthlyTotal: MonthRow;
  categories: CategoryRow[];
  /** Kas cadangan studio = saldo kas bersih seluruh tahun berjalan (tanpa filter bulan). */
  cash: number;
}

export function summarize(all: LedgerRow[], month: string | null = null): LedgerSummary {
  const year = all.filter((r) => isActive(r) && inYear(r));
  const scoped = month ? year.filter((r) => r.month === month) : year;
  const monthly = REPORT_MONTHS.map((m) => {
    const t = totals(year.filter((r) => r.month === m));
    return { month: m, income: t.income, expense: t.expense, net: t.profit };
  });
  const yearTotals = totals(year);
  const kpi = totals(scoped);
  const categories = CATEGORY_ORDER.map((category) => {
    const t = totals(scoped.filter((r) => r.category === category));
    return { category, income: t.income, expense: t.expense, net: t.profit, share: kpi.income > 0 ? t.income / kpi.income : null };
  });
  return {
    month,
    kpi,
    bep: bepStatus(scoped, month),
    monthly,
    monthlyTotal: { month: "Total", income: yearTotals.income, expense: yearTotals.expense, net: yearTotals.profit },
    categories,
    cash: yearTotals.profit,
  };
}

/* ── Bagi Hasil Syirkah 'Abdan (BAB 1 & BAB 7 · 100% Zero-Cash Bootstrapping) ── */

export const CASH_RESERVE_TARGET_IDR = 3_500_000;
export const ZAKAT_RATE = 0.025;
export const INITIAL_CASH_CAPITAL_IDR = 0;
export const FOUNDER_ASSET_VALUATION_IDR = 21_000_000;
export const POOL_EXECUTOR_RATE = 0.4;
export const POOL_FOUNDER_RATE = 0.6;

/**
 * Daftar akad Syirkah 'Abdan (tetap). Sengaja TIDAK dibaca dari tabel User: anggota tim,
 * kontributor, atau intern baru (isCoFounder = false) tidak pernah menggeser porsi 1/7.
 * Selaras dengan User.isCoFounder (7 baris true) dan CO_FOUNDER_QUOTA di team-admin-shared.
 */
export const FOUNDERS = [
  { name: "Syauqi Muhammad Al Fatih", title: "Founder, CEO & CTO", role: "SUPER_ADMIN" },
  { name: "Hilwa Mufida", title: "COO & Head of PM", role: "OPS_ADMIN" },
  { name: "Novita Rani", title: "CFO & VP Growth Systems", role: "FINANCE_ADMIN" },
  { name: "Syarah Fauziah", title: "CMO", role: "UNIT_LEAD" },
  { name: "Nazwa Azahra", title: "CRO", role: "UNIT_LEAD" },
  { name: "Ilham Akbar", title: "CBDO & CDO", role: "UNIT_LEAD" },
  { name: "Ahmad Maulana", title: "Creative Director & Lead Multimedia Producer", role: "UNIT_LEAD" },
] as const;

/** Bobot dasar 1/7 per pendiri, dalam basis poin (total 10.000 = 100%). */
export const defaultFounderWeights = () => {
  const base = Math.floor(10_000 / FOUNDERS.length);
  const rest = 10_000 - base * FOUNDERS.length;
  return FOUNDERS.map((_, i) => base + (i < rest ? 1 : 0));
};

export type SyirkahMode = "auto" | 1 | 2;

export interface SyirkahResult {
  profit: number;
  zakat: number;
  netAllocable: number;
  cash: number;
  cashProgress: number;
  autoPhase: 1 | 2;
  phase: 1 | 2;
  retainRate: number;
  poolRate: number;
  retained: number;
  pool: number;
  poolExecutor: number;
  poolFounders: number;
  founders: { name: string; title: string; weight: number; amount: number }[];
}

/** Bagi rata sisa pembulatan ke baris terakhir agar total selalu sama persis. */
function splitByWeights(total: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0) || 1;
  const parts = weights.map((w) => Math.floor((total * w) / sum));
  const rest = total - parts.reduce((a, b) => a + b, 0);
  if (parts.length) parts[parts.length - 1] += rest;
  return parts;
}

export function computeSyirkah(profit: number, cash: number, mode: SyirkahMode = "auto", weights = defaultFounderWeights()): SyirkahResult {
  const zakat = Math.round(Math.max(0, profit) * ZAKAT_RATE);
  const netAllocable = Math.max(0, profit - zakat);
  const autoPhase: 1 | 2 = cash >= CASH_RESERVE_TARGET_IDR ? 2 : 1;
  const phase = mode === "auto" ? autoPhase : mode;
  const retainRate = phase === 1 ? 0.7 : 0.3;
  const retained = Math.round(netAllocable * retainRate);
  const pool = netAllocable - retained;
  const poolExecutor = Math.round(pool * POOL_EXECUTOR_RATE);
  const poolFounders = pool - poolExecutor;
  const amounts = splitByWeights(poolFounders, weights);
  return {
    profit,
    zakat,
    netAllocable,
    cash,
    cashProgress: Math.max(0, Math.min(1, cash / CASH_RESERVE_TARGET_IDR)),
    autoPhase,
    phase,
    retainRate,
    poolRate: 1 - retainRate,
    retained,
    pool,
    poolExecutor,
    poolFounders,
    founders: FOUNDERS.map((f, i) => ({ name: f.name, title: f.title, weight: weights[i] ?? 0, amount: amounts[i] ?? 0 })),
  };
}

/* ── Target Proyeksi 3 Bulan Pertama (BAB 9) ── */

export const PROJECTION_TARGETS = {
  grossByMonth: [7_000_000, 13_500_000, 20_000_000],
  grossTotal: 40_500_000,
  zakat: 635_000,
  netProfit: 24_765_000,
  cashEnd: 9_518_500,
} as const;

export interface ProjectionComparison {
  months: string[];
  gross: number[];
  grossTotal: number;
  zakat: number;
  netProfit: number;
  cashEnd: number;
}

/** Bulan 1 = bulan pertama yang memiliki transaksi aktif di tahun berjalan (Januari bila belum ada). */
export function compareProjection(all: LedgerRow[]): ProjectionComparison {
  const year = all.filter((r) => isActive(r) && inYear(r));
  const first = year.map((r) => r.month).sort()[0] ?? REPORT_MONTHS[0];
  const start = Math.max(0, REPORT_MONTHS.indexOf(first));
  const months = REPORT_MONTHS.slice(start, start + 3);
  const window = year.filter((r) => months.includes(r.month));
  const gross = months.map((m) => totals(window.filter((r) => r.month === m)).income);
  const t = totals(window);
  const zakat = Math.round(Math.max(0, t.profit) * ZAKAT_RATE);
  return { months, gross, grossTotal: t.income, zakat, netProfit: Math.max(0, t.profit - zakat), cashEnd: t.profit };
}

/* ── Agregat Sewa Terkelola ── */

export interface LeaseRow {
  billingCycle: IjarahBillingCycle;
  recurringFeeIdr: number;
  status: IjarahStatus;
  nextDueDate: Date | string;
}

export interface LeaseAggregate {
  activeClients: number;
  mrr: number;
  arr: number;
  dueSoon: number;
}

export function aggregateLeases(leases: LeaseRow[], now = new Date()): LeaseAggregate {
  const live = leases.filter((l) => l.status !== "BERHENTI");
  const mrr = live.reduce((sum, l) => sum + (l.billingCycle === "BULANAN" ? l.recurringFeeIdr : Math.round(l.recurringFeeIdr / 12)), 0);
  const limit = now.getTime() + 7 * 24 * 60 * 60 * 1000;
  return {
    activeClients: live.length,
    mrr,
    arr: mrr * 12,
    dueSoon: live.filter((l) => new Date(l.nextDueDate).getTime() <= limit).length,
  };
}
