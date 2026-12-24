/**
 * Master Harga & Bundling resmi KaryaKita 2026 (BAB 3 & BAB 4 Proposal).
 * Harga jual publik (berbasis HPP, margin jasa ≥ 65%). Sumber yang sama dengan karyakita-web src/data/pricing.ts — ubah keduanya bersamaan.
 * HPP internal TIDAK di sini (file ini ikut ke browser); lihat finance-catalog-cost.ts (server-only).
 */
import type { FinanceCategory } from "@prisma/client";

export type ServiceUnit = "design" | "webtech" | "data" | "media" | "academy";

export const SERVICE_UNITS: { id: ServiceUnit; name: string; category: FinanceCategory }[] = [
  { id: "design", name: "KaryaKita Design", category: "DESIGN" },
  { id: "webtech", name: "KaryaKita WebTech", category: "WEBTECH" },
  { id: "data", name: "KaryaKita Assist & Data", category: "ASSIST_DATA" },
  { id: "media", name: "KaryaKita Media & Affiliate", category: "MEDIA_AFFILIATE" },
  { id: "academy", name: "KaryaKita AI Academy", category: "AI_ACADEMY" },
];

export interface CatalogPackage {
  id: string;
  unit: ServiceUnit;
  name: string;
  /** null untuk skema bagi hasil (tanpa harga tetap). */
  priceIdr: number | null;
  priceLabel: string;
  /** Keterangan harga singkat (akad, early bird, kapasitas). */
  note?: string;
  /** Domain Hostinger: "included" = sudah termasuk harga, "optional" = add-on terpisah. */
  domain?: "included" | "optional";
  bundleEligible: boolean;
}

/** Domain Hostinger dibebankan at-cost (tanpa margin). */
export const DOMAIN_AT_COST_IDR = 750_000;
/** Batas bawah margin jasa kebijakan harga 2026. */
export const MIN_SERVICE_MARGIN = 0.65;

export const CATALOG_PACKAGES: CatalogPackage[] = [
  { id: "design-starter", unit: "design", name: "Starter Brand Asset", priceIdr: 750_000, priceLabel: "Rp750.000", bundleEligible: true },
  { id: "design-corporate", unit: "design", name: "Corporate Brand Guidelines", priceIdr: 1_650_000, priceLabel: "Rp1.650.000", bundleEligible: true },
  { id: "design-uiux", unit: "design", name: "UI/UX Prototype Studio", priceIdr: 2_200_000, priceLabel: "Rp2.200.000", bundleEligible: true },
  { id: "web-landing", unit: "webtech", name: "High-Converting Landing Page", priceIdr: 2_700_000, priceLabel: "Rp2.700.000", bundleEligible: true, domain: "optional" },
  { id: "web-company", unit: "webtech", name: "Modern Corporate Website", priceIdr: 5_100_000, priceLabel: "Rp5.100.000", bundleEligible: true, domain: "included" },
  { id: "web-app", unit: "webtech", name: "Custom Web App & Dashboard", priceIdr: 7_900_000, priceLabel: "Mulai Rp7.900.000", bundleEligible: true, domain: "included" },
  { id: "web-fasttrack-growth", unit: "webtech", name: "Fast-Track Dashboard Growth", priceIdr: 9_200_000, priceLabel: "Rp9.200.000", bundleEligible: true, domain: "included" },
  { id: "web-fasttrack-scaleup", unit: "webtech", name: "Fast-Track Dashboard Scale-Up", priceIdr: 11_800_000, priceLabel: "Rp11.800.000", bundleEligible: true, domain: "included" },
  { id: "data-analysis", unit: "data", name: "Data Cleaning & Statistical Analysis", priceIdr: 750_000, priceLabel: "Mulai Rp750.000", bundleEligible: true },
  { id: "data-pitchdeck", unit: "data", name: "Executive Pitch Deck & SOP", priceIdr: 1_300_000, priceLabel: "Rp1.300.000", bundleEligible: true },
  { id: "data-feasibility", unit: "data", name: "Feasibility Study & Market Research", priceIdr: 2_200_000, priceLabel: "Rp2.200.000", bundleEligible: true },
  { id: "media-single", unit: "media", name: "Single Performance Video", priceIdr: 300_000, priceLabel: "Rp300.000", bundleEligible: true },
  { id: "media-retainer", unit: "media", name: "Monthly Growth (10 Video)", priceIdr: 2_200_000, priceLabel: "Rp2.200.000/bln", bundleEligible: true },
  { id: "media-affiliate", unit: "media", name: "Dedicated Affiliate Co-Selling", priceIdr: null, priceLabel: "Bagi Hasil 10%–25%", note: "Akad Ju'alah", bundleEligible: false },
  { id: "academy-batch1", unit: "academy", name: "Workshop Publik AI One-to-Many", priceIdr: 55_000, priceLabel: "Rp55.000/peserta", note: "Early Bird 30 kursi: Rp45.000", bundleEligible: false },
  { id: "academy-advisory", unit: "academy", name: "Executive AI Advisory (1-on-1)", priceIdr: 1_300_000, priceLabel: "Rp1.300.000", bundleEligible: true },
  { id: "academy-corporate", unit: "academy", name: "In-House Corporate AI Training", priceIdr: 3_000_000, priceLabel: "Rp3.000.000/sesi", note: "Maks. 15 orang per sesi", bundleEligible: true },
];

/** Diskon bundling berdasarkan jumlah unit layanan berbeda (2–5 unit). */
export const BUNDLE_DISCOUNT_TIERS: Record<number, number> = { 2: 0.1, 3: 0.15, 4: 0.2, 5: 0.25 };

export const ENTERPRISE_TRACK = {
  name: "Jalur Enterprise & PT Custom",
  priceLabel: "Mulai Rp15.000.000–Rp30.000.000+",
  note: "Ruang lingkup, termin, dan SLA disepakati per proyek melalui proposal resmi.",
};

export const unitOf = (id: ServiceUnit) => SERVICE_UNITS.find((u) => u.id === id)!;

/** HPP & margin internal per paket. Nilainya hanya dikirim server ke CEO/CFO (lihat finance-catalog-cost.ts). */
export interface CatalogCost {
  id: string;
  /** null = tanpa HPP tetap (skema bagi hasil). */
  hppIdr: number | null;
  /** "batch" bila HPP dihitung per penyelenggaraan, bukan per unit harga. */
  hppPer: string | null;
  /** Domain Hostinger at-cost yang sudah termasuk harga jual (0 bila tidak termasuk). */
  domainIncludedIdr: number;
  /** Add-on domain opsional di luar harga jual (0 bila tidak ada). */
  domainOptionalIdr: number;
  /** Margin jasa = (harga − domain at-cost − HPP) ÷ (harga − domain at-cost); null bila tidak sebanding. */
  marginRate: number | null;
}

const IDR = new Intl.NumberFormat("id-ID");
const idr = (n: number) => `Rp${IDR.format(n)}`;
export const hppLabel = (c?: CatalogCost) => (!c || c.hppIdr === null ? "–" : `${idr(c.hppIdr)}${c.hppPer ? `/${c.hppPer}` : ""}`);
export const domainLabel = (c?: CatalogCost) =>
  !c ? "–" : c.domainIncludedIdr ? `${idr(c.domainIncludedIdr)} (termasuk)` : c.domainOptionalIdr ? `+${idr(c.domainOptionalIdr)} (opsional)` : "–";
export const marginLabel = (c?: CatalogCost) =>
  !c || c.marginRate === null ? "–" : `${new Intl.NumberFormat("id-ID", { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(c.marginRate * 100)}%`;

export interface BundleQuote {
  items: CatalogPackage[];
  units: number;
  normalIdr: number;
  discountRate: number;
  discountIdr: number;
  totalIdr: number;
}

export function quoteBundle(packageIds: string[]): BundleQuote {
  const items = CATALOG_PACKAGES.filter((p) => packageIds.includes(p.id) && p.bundleEligible && p.priceIdr !== null);
  const units = new Set(items.map((p) => p.unit)).size;
  const normalIdr = items.reduce((s, p) => s + (p.priceIdr ?? 0), 0);
  const discountRate = BUNDLE_DISCOUNT_TIERS[units] ?? 0;
  const discountIdr = Math.round(normalIdr * discountRate);
  return { items, units, normalIdr, discountRate, discountIdr, totalIdr: normalIdr - discountIdr };
}
