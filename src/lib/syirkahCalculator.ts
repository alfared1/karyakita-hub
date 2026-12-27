/**
 * Mesin hitung Bagi Hasil Syirkah 'Abdan per proyek (Opsi B 40 / 20 / 20 / 20).
 * Murni (tanpa I/O) sehingga dipakai bersama oleh server (sumber kebenaran) dan Simulator di peramban.
 *
 * Seluruh nominal adalah bilangan bulat Rupiah. Persentase diubah ke basis poin (1% = 100 bp) agar
 * perkalian tidak terkena galat floating point. Setiap sisa pembulatan masuk Kas Studio, sehingga
 * SUM(seluruh alokasi) === netProfit tepat hingga Rp1.
 */

export const SERVICE_UNITS = ["Design", "WebTech", "Assist & Data", "Media & Affiliate", "AI Academy"] as const;
export type ServiceUnit = (typeof SERVICE_UNITS)[number];

export type ProjectType = "SINGLE" | "BUNDLING" | "RECURRING_SETUP" | "RECURRING_MONTHLY";
export type PaymentStage = "DP_50" | "FINAL_SETTLEMENT" | "FULL_PAID";
export type PoolMode = "NON_PARTICIPANTS" | "ALL_ACTIVE_FOUNDERS";
export type RecipientType = "FOUNDER" | "ZAKAT" | "STUDIO_KAS";
export type RoleCategory = "EXECUTOR" | "CLOSER" | "COFOUNDER_POOL" | "ZAKAT" | "STUDIO_KAS";

export const PROJECT_TYPE_LABEL: Record<ProjectType, string> = {
  SINGLE: "Proyek Tunggal",
  BUNDLING: "Bundling Lintas Layanan",
  RECURRING_SETUP: "Sewa Terkelola · Setup (Bulan 1)",
  RECURRING_MONTHLY: "Sewa Terkelola · Bulanan",
};
export const PAYMENT_STAGE_LABEL: Record<PaymentStage, string> = {
  DP_50: "DP 50%",
  FINAL_SETTLEMENT: "Pelunasan 50%",
  FULL_PAID: "Lunas Penuh",
};
export const ROLE_LABEL: Record<RoleCategory, string> = {
  EXECUTOR: "Eksekutor",
  CLOSER: "Closer",
  COFOUNDER_POOL: "Pool Co-Founder",
  ZAKAT: "Zakat",
  STUDIO_KAS: "Kas Studio",
};
export const POOL_MODE_LABEL: Record<PoolMode, string> = {
  NON_PARTICIPANTS: "Hanya Co-Founder non-Eksekutor/Closer",
  ALL_ACTIVE_FOUNDERS: "Semua Co-Founder aktif",
};

export interface SyirkahConfigValues {
  executorPct: number;
  closerPct: number;
  cofounderPoolPct: number;
  zakatPct: number;
  studioReservePct: number;
  recurringCloserPct: number;
  recurringCloserMonths: number;
  poolDistributionMode: PoolMode;
}

export const DEFAULT_SYIRKAH_CONFIG: SyirkahConfigValues = {
  executorPct: 40,
  closerPct: 20,
  cofounderPoolPct: 20,
  zakatPct: 2.5,
  studioReservePct: 17.5,
  recurringCloserPct: 10,
  recurringCloserMonths: 12,
  poolDistributionMode: "NON_PARTICIPANTS",
};

/** Target Kas Studio (dana cadangan) — sama dengan Graduation Rule di Pembukuan. */
export const STUDIO_CASH_TARGET_IDR = 3_500_000;

const BP = 10_000; // 100% dalam basis poin
export const MAX_IDR = 10_000_000_000; // batas wajar satu proyek: Rp10 miliar

/** Persen (maks. 2 desimal) → basis poin bulat. Mengembalikan null bila bukan angka valid. */
export function toBp(pct: number): number | null {
  if (typeof pct !== "number" || !Number.isFinite(pct)) return null;
  const bp = Math.round(pct * 100);
  if (Math.abs(bp - pct * 100) > 1e-6) return null; // lebih dari 2 desimal
  return bp;
}

/** Bagian bulat dari `amount` sebesar `bp` basis poin, dibulatkan setengah ke atas (105.187,5 → 105.188). */
export function portion(amount: number, bp: number): number {
  return Math.floor((amount * bp + BP / 2) / BP);
}

/** Validasi konfigurasi: lima porsi wajib tepat 100%, rasio recurring tidak melebihi porsi Closer. */
export function validateConfig(c: SyirkahConfigValues): string | null {
  const parts = [c.executorPct, c.closerPct, c.cofounderPoolPct, c.zakatPct, c.studioReservePct].map(toBp);
  if (parts.some((p) => p === null || p < 0)) return "Persentase harus angka 0–100 dengan maksimal 2 desimal.";
  const total = (parts as number[]).reduce((a, b) => a + b, 0);
  if (total !== BP) return `Total porsi harus tepat 100% (sekarang ${(total / 100).toLocaleString("id-ID")}%).`;
  const rec = toBp(c.recurringCloserPct);
  if (rec === null || rec < 0) return "Rasio Closer recurring tidak valid.";
  if (rec > (parts[1] as number)) return "Rasio Closer recurring tidak boleh melebihi porsi Closer normal.";
  if (!Number.isInteger(c.recurringCloserMonths) || c.recurringCloserMonths < 1 || c.recurringCloserMonths > 60) return "Batas bulan komisi recurring harus 1–60.";
  if (c.poolDistributionMode !== "NON_PARTICIPANTS" && c.poolDistributionMode !== "ALL_ACTIVE_FOUNDERS") return "Mode Pool Co-Founder tidak dikenal.";
  return null;
}

export interface FounderInput {
  userId: string;
  name: string;
  active: boolean;
  inactiveReason?: string | null;
}
export interface WeightedPerson {
  userId: string;
  weightPct: number;
}
export interface LineItemInput {
  serviceUnit: ServiceUnit;
  grossAfterDiscount: number;
  atCostAmount: number;
  /** Pelaksana layanan ini (bobot realisasi kerja, total 100%). */
  executors: WeightedPerson[];
}

export interface SyirkahInput {
  projectType: ProjectType;
  paymentStage: PaymentStage;
  grossRevenue: number;
  atCostExpense: number;
  isOrganicClient: boolean;
  recurringMonthNumber?: number | null;
  /** Layanan utama (non-bundling). */
  serviceUnit?: ServiceUnit | null;
  /** Pelaksana untuk proyek non-bundling. */
  executors?: WeightedPerson[];
  /** Rincian per layanan untuk BUNDLING. */
  lineItems?: LineItemInput[];
  /** Closer / Co-Closing (bobot total 100%). Diabaikan bila klien organik atau komisi recurring habis. */
  closers?: WeightedPerson[];
  /** Daftar 7 Co-Founder beserta status keaktifan Syirkah. */
  founders: FounderInput[];
  handoverNotes?: string | null;
  /** Pelepasan porsi tim pada tahap DP 50% (override, tetap lewat persetujuan CEO). */
  payoutReleased?: boolean;
}

export interface AllocationResult {
  recipientType: RecipientType;
  userId: string | null;
  name: string;
  roleCategory: RoleCategory;
  serviceUnit: string | null;
  weightPct: number;
  effectivePct: number;
  amountIdr: number;
  isActiveSyirkah: boolean;
  inactiveReason: string | null;
  note: string | null;
  held: boolean;
}

export interface LineItemResult {
  serviceUnit: ServiceUnit;
  grossAfterDiscount: number;
  atCostAmount: number;
  netAmount: number;
  executorAmount: number;
}

export interface SyirkahRates {
  executorPct: number;
  closerPct: number;
  cofounderPoolPct: number;
  zakatPct: number;
  studioReservePct: number;
  /** Porsi Closer yang dialihkan ke Kas Studio (organik / recurring). */
  closerToStudioPct: number;
}

export interface SyirkahResult {
  ok: true;
  netProfit: number;
  rates: SyirkahRates;
  lineItems: LineItemResult[];
  allocations: AllocationResult[];
  totals: { executor: number; closer: number; pool: number; zakat: number; studio: number; founders: number; held: number; payable: number };
  perPerson: Array<{ userId: string; name: string; amountIdr: number; roles: RoleCategory[]; held: boolean }>;
  /** Rekomendasi pemotongan prioritas saat DP 50%: at-cost + Zakat + Kas Studio. */
  dpPriority: { atCost: number; zakat: number; studio: number; total: number } | null;
  warnings: string[];
}
export interface SyirkahFailure {
  ok: false;
  error: string;
}

const isInt = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n);

/** Bagi `pot` sesuai bobot (basis poin, total 10.000); sisa pembulatan dikembalikan terpisah. */
function splitWeighted(pot: number, weightsBp: number[]): { parts: number[]; rest: number } {
  const parts = weightsBp.map((w) => Math.floor((pot * w) / BP));
  return { parts, rest: pot - parts.reduce((a, b) => a + b, 0) };
}

function checkWeights(list: WeightedPerson[], label: string, founders: Map<string, FounderInput>): { bps: number[] } | string {
  if (!list.length) return `${label}: pilih minimal 1 orang.`;
  const seen = new Set<string>();
  const bps: number[] = [];
  for (const p of list) {
    const f = founders.get(p.userId);
    if (!f) return `${label}: penerima harus salah satu Co-Founder.`;
    if (!f.active) return `${label}: ${f.name} sedang Non-Aktif Syirkah dan tidak dapat menerima porsi ini.`;
    if (seen.has(p.userId)) return `${label}: ${f.name} tercantum lebih dari sekali.`;
    seen.add(p.userId);
    const bp = toBp(p.weightPct);
    if (bp === null || bp <= 0) return `${label}: bobot ${f.name} harus lebih dari 0% (maks. 2 desimal).`;
    bps.push(bp);
  }
  const total = bps.reduce((a, b) => a + b, 0);
  if (total !== BP) return `${label}: total bobot harus 100% (sekarang ${(total / 100).toLocaleString("id-ID")}%).`;
  return { bps };
}

const pctOf = (amount: number, net: number) => (net > 0 ? Math.round((amount / net) * 1_000_000) / 10_000 : 0);

export function calculateSyirkah(input: SyirkahInput, config: SyirkahConfigValues): SyirkahResult | SyirkahFailure {
  const fail = (error: string): SyirkahFailure => ({ ok: false, error });
  const cfgErr = validateConfig(config);
  if (cfgErr) return fail(cfgErr);

  const founders = new Map(input.founders.map((f) => [f.userId, f]));
  if (founders.size !== input.founders.length) return fail("Daftar Co-Founder berisi duplikat.");
  if (!input.founders.length) return fail("Daftar Co-Founder kosong.");

  // ── 1. Basis laba bersih ──
  let gross = input.grossRevenue;
  let atCost = input.atCostExpense;
  const lineResults: LineItemResult[] = [];
  const executorRows: AllocationResult[] = [];
  let studioRest = 0; // sisa pembulatan
  const warnings: string[] = [];

  const execBp = toBp(config.executorPct)!;
  const closerBpBase = toBp(config.closerPct)!;
  const poolBp = toBp(config.cofounderPoolPct)!;
  const zakatBp = toBp(config.zakatPct)!;
  const studioBp = toBp(config.studioReservePct)!;

  if (input.projectType === "BUNDLING") {
    const items = input.lineItems ?? [];
    if (items.length < 2) return fail("Bundling membutuhkan minimal 2 layanan.");
    const units = new Set<string>();
    for (const it of items) {
      if (!SERVICE_UNITS.includes(it.serviceUnit)) return fail("Unit layanan bundling tidak dikenal.");
      if (units.has(it.serviceUnit)) return fail(`Layanan ${it.serviceUnit} tercantum lebih dari sekali.`);
      units.add(it.serviceUnit);
      if (!isInt(it.grossAfterDiscount) || !isInt(it.atCostAmount) || it.grossAfterDiscount < 0 || it.atCostAmount < 0) return fail(`Nominal layanan ${it.serviceUnit} harus bilangan bulat Rupiah ≥ 0.`);
      if (it.atCostAmount > it.grossAfterDiscount) return fail(`At-cost layanan ${it.serviceUnit} melebihi omzetnya.`);
    }
    gross = items.reduce((a, it) => a + it.grossAfterDiscount, 0);
    atCost = items.reduce((a, it) => a + it.atCostAmount, 0);
    if (input.grossRevenue !== gross || input.atCostExpense !== atCost) return fail("Total omzet & at-cost harus sama dengan jumlah rincian layanan bundling.");
  }
  if (!isInt(gross) || !isInt(atCost) || gross < 0 || atCost < 0) return fail("Omzet dan at-cost harus bilangan bulat Rupiah ≥ 0.");
  if (gross > MAX_IDR) return fail("Omzet melebihi batas Rp10 miliar per pencatatan.");
  const net = gross - atCost;
  if (net <= 0) return fail("Laba bersih harus lebih dari Rp0 — perhitungan bagi hasil ditolak.");

  // ── Rasio Closer (organik / recurring) ──
  let closerBp = closerBpBase;
  let closerNote: string | null = null;
  if (input.projectType === "RECURRING_MONTHLY") {
    const m = input.recurringMonthNumber;
    if (!isInt(m) || m < 2 || m > 600) return fail("Bulan ke- untuk Sewa Terkelola bulanan harus 2 atau lebih (Bulan 1 = Setup).");
    if (m <= config.recurringCloserMonths) {
      closerBp = toBp(config.recurringCloserPct)!;
      closerNote = `Komisi Closer recurring bulan ${m} (maks. bulan ${config.recurringCloserMonths}).`;
    } else {
      closerBp = 0;
      closerNote = `Komisi Closer recurring berakhir setelah bulan ${config.recurringCloserMonths}.`;
    }
  }
  if (input.isOrganicClient) {
    closerBp = 0;
    closerNote = "Klien organik — porsi Closer masuk Kas Studio.";
  }
  const closerToStudioBp = closerBpBase - closerBp;

  // ── 2. Eksekutor (per layanan) ──
  const executorIds = new Set<string>();
  const pushExecutors = (unit: string, base: number, people: WeightedPerson[], label: string): string | number => {
    const w = checkWeights(people, label, founders);
    if (typeof w === "string") return w;
    const pot = portion(base, execBp);
    const { parts, rest } = splitWeighted(pot, w.bps);
    studioRest += rest;
    people.forEach((p, i) => {
      executorIds.add(p.userId);
      executorRows.push({
        recipientType: "FOUNDER",
        userId: p.userId,
        name: founders.get(p.userId)!.name,
        roleCategory: "EXECUTOR",
        serviceUnit: unit,
        weightPct: w.bps[i] / 100,
        effectivePct: 0,
        amountIdr: parts[i],
        isActiveSyirkah: true,
        inactiveReason: null,
        note: null,
        held: false,
      });
    });
    return pot;
  };

  let executorTotal = 0;
  if (input.projectType === "BUNDLING") {
    for (const it of input.lineItems!) {
      const lineNet = it.grossAfterDiscount - it.atCostAmount;
      const r = pushExecutors(it.serviceUnit, lineNet, it.executors, `Eksekutor ${it.serviceUnit}`);
      if (typeof r === "string") return fail(r);
      executorTotal += r;
      lineResults.push({ serviceUnit: it.serviceUnit, grossAfterDiscount: it.grossAfterDiscount, atCostAmount: it.atCostAmount, netAmount: lineNet, executorAmount: r });
    }
  } else {
    const unit = input.serviceUnit;
    if (!unit || !SERVICE_UNITS.includes(unit)) return fail("Pilih unit layanan proyek.");
    const r = pushExecutors(unit, net, input.executors ?? [], "Eksekutor");
    if (typeof r === "string") return fail(r);
    executorTotal = r;
  }
  const multiExecutor = executorRows.some((r) => r.weightPct < 100);
  const handover = (input.handoverNotes ?? "").trim();
  if (multiExecutor && !handover) return fail("Kolaborasi / takeover Eksekutor wajib disertai catatan serah terima (referensi log Papan Tugas).");

  // ── 3. Closer / Co-Closing ──
  const closerRows: AllocationResult[] = [];
  const closerIds = new Set<string>();
  const closerTotal = portion(net, closerBp);
  if (closerBp > 0) {
    const people = input.closers ?? [];
    const w = checkWeights(people, "Closer", founders);
    if (typeof w === "string") return fail(w);
    const { parts, rest } = splitWeighted(closerTotal, w.bps);
    studioRest += rest;
    people.forEach((p, i) => {
      closerIds.add(p.userId);
      closerRows.push({
        recipientType: "FOUNDER",
        userId: p.userId,
        name: founders.get(p.userId)!.name,
        roleCategory: "CLOSER",
        serviceUnit: null,
        weightPct: w.bps[i] / 100,
        effectivePct: 0,
        amountIdr: parts[i],
        isActiveSyirkah: true,
        inactiveReason: null,
        note: closerNote,
        held: false,
      });
    });
  }

  // ── 4. Pool Co-Founder (klausa Active Syirkah) ──
  const poolTotal = portion(net, poolBp);
  const participants = new Set([...executorIds, ...closerIds]);
  // Penerima Pool: Non-Aktif tetap dihitung (porsinya dialihkan ke Kas Studio secara transparan).
  let eligible = config.poolDistributionMode === "ALL_ACTIVE_FOUNDERS" ? input.founders : input.founders.filter((f) => !participants.has(f.userId));
  let poolNote: string | null = null;
  if (!eligible.length) {
    eligible = input.founders;
    poolNote = "Semua Co-Founder terlibat sebagai pelaksana — Pool dibagi ke seluruh Co-Founder.";
    warnings.push(poolNote);
  }
  const poolRows: AllocationResult[] = [];
  const share = Math.floor(poolTotal / eligible.length);
  studioRest += poolTotal - share * eligible.length;
  let inactiveToStudio = 0;
  const inactiveNames: string[] = [];
  for (const f of eligible) {
    const active = f.active;
    if (!active) {
      inactiveToStudio += share;
      inactiveNames.push(f.name);
    }
    poolRows.push({
      recipientType: "FOUNDER",
      userId: f.userId,
      name: f.name,
      roleCategory: "COFOUNDER_POOL",
      serviceUnit: null,
      weightPct: Math.round((BP / eligible.length)) / 100,
      effectivePct: 0,
      amountIdr: active ? share : 0,
      isActiveSyirkah: active,
      inactiveReason: active ? null : (f.inactiveReason ?? "").trim() || "Non-Aktif Syirkah",
      note: active ? poolNote : `Porsi Rp${share.toLocaleString("id-ID")} dialihkan ke Kas Studio.`,
      held: false,
    });
  }

  // ── 5. Zakat & Kas Studio (+ rekonsiliasi pembulatan) ──
  const zakat = portion(net, zakatBp);
  const studioBase = portion(net, studioBp);
  const closerRedirect = portion(net, closerToStudioBp);
  const founderSum = [...executorRows, ...closerRows, ...poolRows].reduce((a, r) => a + r.amountIdr, 0);
  const studioTotal = net - founderSum - zakat;

  const studioRows: AllocationResult[] = [];
  const kas = (amount: number, note: string) => {
    if (amount === 0) return;
    studioRows.push({ recipientType: "STUDIO_KAS", userId: null, name: "Kas Studio", roleCategory: "STUDIO_KAS", serviceUnit: null, weightPct: 100, effectivePct: 0, amountIdr: amount, isActiveSyirkah: true, inactiveReason: null, note, held: false });
  };
  if (studioTotal < 0) return fail("Rasio menghasilkan total melebihi laba bersih. Periksa Pengaturan Syirkah.");
  // Baris cadangan menyerap selisih pembulatan (bisa ±Rp beberapa) agar tidak ada baris bernilai negatif.
  const studioMain = studioTotal - closerRedirect - inactiveToStudio;
  const rounding = studioMain - studioBase;
  void studioRest; // sisa pembagian per orang sudah tercakup dalam studioTotal
  const reserveNote = `Cadangan Kas Studio ${config.studioReservePct.toLocaleString("id-ID")}%${rounding !== 0 ? ` (termasuk rekonsiliasi pembulatan ${rounding > 0 ? "+" : "−"}Rp${Math.abs(rounding).toLocaleString("id-ID")})` : ""}`;
  if (studioMain >= 0) {
    kas(studioMain, reserveNote);
    if (closerToStudioBp > 0) kas(closerRedirect, closerNote ?? "Porsi Closer dialihkan ke Kas Studio.");
    if (inactiveToStudio > 0) kas(inactiveToStudio, `Pool Co-Founder Non-Aktif (${inactiveNames.join(", ")}) dialihkan ke Kas Studio.`);
  } else kas(studioTotal, `${reserveNote} — termasuk pengalihan Closer & Non-Aktif.`);

  const zakatRow: AllocationResult = { recipientType: "ZAKAT", userId: null, name: "Zakat", roleCategory: "ZAKAT", serviceUnit: null, weightPct: 100, effectivePct: 0, amountIdr: zakat, isActiveSyirkah: true, inactiveReason: null, note: `Zakat ${config.zakatPct.toLocaleString("id-ID")}% dari laba bersih`, held: false };

  // ── DP 50%: porsi tim ditahan ──
  const isDp = input.paymentStage === "DP_50";
  const holdTeam = isDp && !input.payoutReleased;
  const allocations = [...executorRows, ...closerRows, ...poolRows, zakatRow, ...studioRows].map((r) => ({
    ...r,
    effectivePct: pctOf(r.amountIdr, net),
    held: holdTeam && r.recipientType === "FOUNDER" && r.amountIdr > 0,
    note: holdTeam && r.recipientType === "FOUNDER" && r.amountIdr > 0 ? [r.note, "Menunggu Pelunasan & BAST."].filter(Boolean).join(" ") : r.note,
  }));

  const sum = allocations.reduce((a, r) => a + r.amountIdr, 0);
  if (sum !== net) return fail(`Internal: total alokasi Rp${sum} ≠ laba bersih Rp${net}.`);

  const persons = new Map<string, { userId: string; name: string; amountIdr: number; roles: RoleCategory[]; held: boolean }>();
  for (const r of allocations) {
    if (r.recipientType !== "FOUNDER" || !r.userId) continue;
    const p = persons.get(r.userId) ?? { userId: r.userId, name: r.name, amountIdr: 0, roles: [], held: false };
    p.amountIdr += r.amountIdr;
    if (r.amountIdr > 0 && !p.roles.includes(r.roleCategory)) p.roles.push(r.roleCategory);
    p.held = p.held || r.held;
    persons.set(r.userId, p);
  }
  const foundersTotal = founderSum;
  const heldTotal = allocations.filter((r) => r.held).reduce((a, r) => a + r.amountIdr, 0);
  if (isDp && input.payoutReleased) warnings.push("Override: porsi tim tahap DP dilepas untuk dicairkan parsial (wajib disetujui CEO).");

  return {
    ok: true,
    netProfit: net,
    rates: {
      executorPct: execBp / 100,
      closerPct: closerBp / 100,
      cofounderPoolPct: poolBp / 100,
      zakatPct: zakatBp / 100,
      studioReservePct: (studioBp + closerToStudioBp) / 100,
      closerToStudioPct: closerToStudioBp / 100,
    },
    lineItems: lineResults,
    allocations,
    totals: { executor: executorTotal, closer: closerRows.reduce((a, r) => a + r.amountIdr, 0), pool: poolRows.reduce((a, r) => a + r.amountIdr, 0), zakat, studio: studioTotal, founders: foundersTotal, held: heldTotal, payable: net - heldTotal - studioTotal },
    perPerson: [...persons.values()].filter((p) => p.amountIdr > 0).sort((a, b) => b.amountIdr - a.amountIdr),
    dpPriority: isDp ? { atCost, zakat, studio: studioTotal, total: atCost + zakat + studioTotal } : null,
    warnings,
  };
}

/** Format Rupiah bulat "Rp1.740.000". */
export const formatIdr = (n: number) => `Rp${Math.round(n).toLocaleString("id-ID")}`;
