import "server-only";
import { z } from "zod";
import { CATALOG_PACKAGES, DOMAIN_AT_COST_IDR, type CatalogCost } from "@/lib/finance-catalog";

export type { CatalogCost };

/**
 * HPP Jasa internal per paket, khusus CEO & CFO.
 * Angka biaya TIDAK disimpan di kode (repo publik). Isinya dibaca dari env `KK_CATALOG_HPP_JSON`, contoh:
 *   {"design-starter":250000,"academy-batch1":{"hppIdr":400000,"per":"batch"}}
 * Kunci = id paket di finance-catalog.ts. Bila env kosong/tidak valid, kolom HPP & margin tampil "–".
 */
const entrySchema = z.union([
  z.number().int().nonnegative(),
  z.object({ hppIdr: z.number().int().nonnegative(), per: z.string().trim().min(1).max(20).optional() }),
]);
const hppSchema = z.record(z.string(), entrySchema);

function readHpp(): Record<string, { hppIdr: number; per?: string }> {
  const raw = process.env.KK_CATALOG_HPP_JSON;
  if (!raw) return {};
  try {
    const parsed = hppSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) return {};
    return Object.fromEntries(Object.entries(parsed.data).map(([id, v]) => [id, typeof v === "number" ? { hppIdr: v } : v]));
  } catch {
    return {};
  }
}

export function buildCatalogCosts(): CatalogCost[] {
  const hpp = readHpp();
  return CATALOG_PACKAGES.map((p) => {
    const c = hpp[p.id];
    const domainIncludedIdr = p.domain === "included" ? DOMAIN_AT_COST_IDR : 0;
    const domainOptionalIdr = p.domain === "optional" ? DOMAIN_AT_COST_IDR : 0;
    const serviceRevenue = p.priceIdr === null ? null : p.priceIdr - domainIncludedIdr;
    const marginRate = c && !c.per && serviceRevenue ? (serviceRevenue - c.hppIdr) / serviceRevenue : null;
    return { id: p.id, hppIdr: c?.hppIdr ?? null, hppPer: c?.per ?? null, domainIncludedIdr, domainOptionalIdr, marginRate };
  });
}
