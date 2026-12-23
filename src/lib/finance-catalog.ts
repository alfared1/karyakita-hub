/**
 * Master Harga & Bundling resmi KaryaKita 2026 (BAB 3 & BAB 4 Proposal).
 * Sumber kebenaran harga publik: karyakita-web src/data/pricing.ts — ubah keduanya bersamaan.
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
  bundleEligible: boolean;
}

export const CATALOG_PACKAGES: CatalogPackage[] = [
  { id: "design-starter", unit: "design", name: "Starter Brand Asset", priceIdr: 500_000, priceLabel: "Rp500.000", bundleEligible: true },
  { id: "design-corporate", unit: "design", name: "Corporate Brand Guidelines", priceIdr: 1_250_000, priceLabel: "Rp1.250.000", bundleEligible: true },
  { id: "design-uiux", unit: "design", name: "UI/UX Prototype Studio", priceIdr: 1_500_000, priceLabel: "Rp1.500.000", bundleEligible: true },
  { id: "web-landing", unit: "webtech", name: "High-Converting Landing Page", priceIdr: 2_000_000, priceLabel: "Rp2.000.000", bundleEligible: true },
  { id: "web-company", unit: "webtech", name: "Modern Corporate Website", priceIdr: 4_000_000, priceLabel: "Rp4.000.000", bundleEligible: true },
  { id: "web-app", unit: "webtech", name: "Custom Web App & Dashboard", priceIdr: 6_000_000, priceLabel: "Rp6.000.000", bundleEligible: true },
  { id: "web-fasttrack-growth", unit: "webtech", name: "Fast-Track Dashboard Growth", priceIdr: 7_500_000, priceLabel: "Rp7.500.000", bundleEligible: true },
  { id: "web-fasttrack-scaleup", unit: "webtech", name: "Fast-Track Dashboard Scale-Up", priceIdr: 9_500_000, priceLabel: "Rp9.500.000", bundleEligible: true },
  { id: "data-analysis", unit: "data", name: "Data Cleaning & Statistical Analysis", priceIdr: 500_000, priceLabel: "Rp500.000", bundleEligible: true },
  { id: "data-pitchdeck", unit: "data", name: "Executive Pitch Deck & SOP", priceIdr: 850_000, priceLabel: "Rp850.000", bundleEligible: true },
  { id: "data-feasibility", unit: "data", name: "Feasibility Study & Market Research", priceIdr: 1_500_000, priceLabel: "Rp1.500.000", bundleEligible: true },
  { id: "media-single", unit: "media", name: "Single Performance Video", priceIdr: 150_000, priceLabel: "Rp150.000", bundleEligible: true },
  { id: "media-retainer", unit: "media", name: "Monthly Growth (10 Video)", priceIdr: 1_250_000, priceLabel: "Rp1.250.000", bundleEligible: true },
  { id: "media-affiliate", unit: "media", name: "Dedicated Affiliate Co-Selling", priceIdr: null, priceLabel: "Bagi Hasil 10%–25%", bundleEligible: false },
  { id: "academy-batch1", unit: "academy", name: "Workshop Publik AI One-to-Many", priceIdr: 25_000, priceLabel: "Rp25.000", bundleEligible: false },
  { id: "academy-advisory", unit: "academy", name: "Executive AI Advisory (1-on-1)", priceIdr: 750_000, priceLabel: "Rp750.000", bundleEligible: true },
  { id: "academy-corporate", unit: "academy", name: "In-House Corporate AI Training", priceIdr: 1_500_000, priceLabel: "Rp1.500.000", bundleEligible: true },
];

/** Diskon bundling berdasarkan jumlah unit layanan berbeda (2–5 unit). */
export const BUNDLE_DISCOUNT_TIERS: Record<number, number> = { 2: 0.1, 3: 0.15, 4: 0.2, 5: 0.25 };

export const ENTERPRISE_TRACK = {
  name: "Jalur Enterprise & PT Custom",
  priceLabel: "Mulai Rp12.000.000–Rp25.000.000+",
  note: "Ruang lingkup, termin, dan SLA disepakati per proyek melalui proposal resmi.",
};

export const unitOf = (id: ServiceUnit) => SERVICE_UNITS.find((u) => u.id === id)!;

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
