"use client";

import React, { useState } from "react";
import { ArrowRight } from "lucide-react";
import type { FinanceCategory } from "@prisma/client";
import { cn } from "@/lib/utils";
import { IJARAH_ORDER, IJARAH_PACKAGES, pct, rp } from "@/lib/finance-ledger";
import {
  BUNDLE_DISCOUNT_TIERS,
  CATALOG_PACKAGES,
  DOMAIN_AT_COST_IDR,
  ENTERPRISE_TRACK,
  MIN_SERVICE_MARGIN,
  SERVICE_UNITS,
  domainLabel,
  hppLabel,
  marginLabel,
  quoteBundle,
  unitOf,
  type CatalogCost,
  type ServiceUnit,
} from "@/lib/finance-catalog";
import { CARD, NUM, SectionTitle, TD, TH } from "@/components/finance-report/report-ui";

/** Sheet 5 — Master_Harga_&_Bundling (katalog resmi BAB 3 & BAB 4). */
const marginTone = (c?: CatalogCost) =>
  !c || c.marginRate === null ? "text-[#8A9792]" : c.marginRate >= MIN_SERVICE_MARGIN ? "text-[#0F4C3A]" : "text-[#B45309]";

export function SheetCatalog({
  costs,
  onRecordBundle,
}: {
  costs: CatalogCost[];
  onRecordBundle: (d: { description: string; category: FinanceCategory; amountIdr: string }) => void;
}) {
  const cost = (id: string) => costs.find((c) => c.id === id);
  const [picked, setPicked] = useState<Partial<Record<ServiceUnit, string>>>({});
  const quote = quoteBundle(Object.values(picked).filter(Boolean) as string[]);
  const lead = [...quote.items].sort((a, b) => (b.priceIdr ?? 0) - (a.priceIdr ?? 0))[0];

  return (
    <div className="space-y-4" data-sheet-catalog="">
      <div className={cn(CARD, "p-5 max-md:p-4")}>
        <SectionTitle title="17 Paket Satuan · 5 Unit Layanan" desc="Harga jual resmi Proposal 2026 · HPP Jasa & Margin internal khusus CEO/CFO" />
        <p className="mt-2 text-[12px] text-[#5F6B66]">
          Margin jasa = (harga − domain at-cost − HPP) ÷ (harga − domain at-cost). Domain Hostinger dibebankan at-cost {rp(DOMAIN_AT_COST_IDR)} tanpa margin.
        </p>

        {costs.length > 0 && costs.every((c) => c.hppIdr === null) && (
          <p data-hpp-missing="" className="mt-2 rounded-[10px] bg-[#B45309]/[0.08] px-3 py-2 text-[12px] font-medium text-[#B45309]">
            HPP internal belum diatur di server (env KK_CATALOG_HPP_JSON), jadi kolom HPP & margin tampil “–”.
          </p>
        )}

        <div className="mt-3 hidden md:block">
          <table className="w-full" data-catalog-table="">
            <thead className="border-b border-[rgba(15,76,58,0.10)]">
              <tr>
                <th className={TH}>Unit Layanan</th>
                <th className={TH}>Paket</th>
                <th className={cn(TH, "text-right")}>Harga Jual</th>
                <th className={cn(TH, "text-right")}>HPP Jasa</th>
                <th className={cn(TH, "text-right")}>Domain Hostinger</th>
                <th className={cn(TH, "text-right")}>Margin Jasa</th>
                <th className={TH}>Bundling</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[rgba(15,76,58,0.06)]">
              {CATALOG_PACKAGES.map((p, i) => {
                const first = i === 0 || CATALOG_PACKAGES[i - 1].unit !== p.unit;
                const c = cost(p.id);
                return (
                  <tr key={p.id} data-package={p.id} className={first ? "border-t border-[rgba(15,76,58,0.10)]" : ""}>
                    <td className={cn(TD, "text-[12.5px] font-semibold text-[#0F4C3A]")}>{first ? unitOf(p.unit).name : ""}</td>
                    <td className={TD}>
                      {p.name}
                      {p.note && <span className="block text-[11.5px] text-[#8A9792]">{p.note}</span>}
                    </td>
                    <td className={cn(TD, NUM, "font-medium")} data-package-price="">{p.priceLabel}</td>
                    <td className={cn(TD, NUM, "text-[#5F6B66]")} data-package-hpp="">{hppLabel(c)}</td>
                    <td className={cn(TD, NUM, "text-[12.5px] text-[#5F6B66]")}>{domainLabel(c)}</td>
                    <td className={cn(TD, NUM, "font-semibold", marginTone(c))} data-package-margin="">{marginLabel(c)}</td>
                    <td className={cn(TD, "text-[12.5px]", p.bundleEligible ? "text-[#0F4C3A]" : "text-[#8A9792]")}>{p.bundleEligible ? "Bisa" : "Tidak"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="mt-3 space-y-4 md:hidden" data-catalog-cards="">
          {SERVICE_UNITS.map((u) => (
            <section key={u.id} aria-label={u.name}>
              <h3 className="text-[12px] font-semibold uppercase tracking-[0.04em] text-[#0F4C3A]">{u.name}</h3>
              <ul className="mt-1.5 divide-y divide-[rgba(15,76,58,0.06)] overflow-hidden rounded-[14px] border border-[rgba(15,76,58,0.10)]">
                {CATALOG_PACKAGES.filter((p) => p.unit === u.id).map((p) => {
                  const c = cost(p.id);
                  return (
                    <li key={p.id} data-package-card={p.id} className="px-3.5 py-3">
                      <div className="flex items-start justify-between gap-3">
                        <p className="min-w-0 text-[14px] font-semibold leading-snug text-[#18221F]">{p.name}</p>
                        <p className="shrink-0 text-right text-[14px] font-bold tabular-nums text-[#0F4C3A]">{p.priceLabel}</p>
                      </div>
                      {p.note && <p className="mt-0.5 text-[12px] text-[#8A9792]">{p.note}</p>}
                      <dl className="mt-2 grid grid-cols-3 gap-2 text-[11.5px]">
                        <div className="min-w-0"><dt className="text-[#8A9792]">HPP Jasa</dt><dd className="break-words font-medium tabular-nums text-[#334155]">{hppLabel(c)}</dd></div>
                        <div className="min-w-0"><dt className="text-[#8A9792]">Domain</dt><dd className="truncate font-medium tabular-nums text-[#334155]">{c?.domainIncludedIdr ? "Termasuk" : c?.domainOptionalIdr ? "+Opsional" : "–"}</dd></div>
                        <div className="min-w-0 text-right"><dt className="text-[#8A9792]">Margin</dt><dd className={cn("font-semibold tabular-nums", marginTone(c))}>{marginLabel(c)}</dd></div>
                      </dl>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <div className={cn(CARD, "p-5 max-md:p-4")} data-lease-presets="">
          <SectionTitle title="3 Paket Sewa Terkelola (Akad Ijarah)" desc="WebTech · tarif berlaku untuk kontrak baru" />
          <div className="mt-3 hidden md:block">
            <table className="w-full">
              <thead className="border-b border-[rgba(15,76,58,0.10)]">
                <tr>
                  <th className={TH}>Paket</th>
                  <th className={cn(TH, "text-right")}>Setup</th>
                  <th className={cn(TH, "text-right")}>Bulanan</th>
                  <th className={cn(TH, "text-right")}>Tahunan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[rgba(15,76,58,0.06)]">
                {IJARAH_ORDER.map((k) => (
                  <tr key={k} data-lease-preset={k}>
                    <td className={cn(TD, "min-w-[150px]")}>
                      {IJARAH_PACKAGES[k].name}
                      {IJARAH_PACKAGES[k].includes && <span className="block text-[11.5px] text-[#8A9792]">{IJARAH_PACKAGES[k].includes}</span>}
                    </td>
                    <td className={cn(TD, NUM, "whitespace-nowrap")}>{rp(IJARAH_PACKAGES[k].setupIdr)}</td>
                    <td className={cn(TD, NUM, "whitespace-nowrap")}>{rp(IJARAH_PACKAGES[k].monthlyIdr)}/bln</td>
                    <td className={cn(TD, NUM, "whitespace-nowrap")}>{rp(IJARAH_PACKAGES[k].yearlyIdr)}/thn</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="mt-3 divide-y divide-[rgba(15,76,58,0.06)] overflow-hidden rounded-[14px] border border-[rgba(15,76,58,0.10)] md:hidden">
            {IJARAH_ORDER.map((k) => (
              <li key={k} data-lease-preset-card={k} className="px-3.5 py-3">
                <p className="text-[14px] font-semibold text-[#18221F]">{IJARAH_PACKAGES[k].name}</p>
                {IJARAH_PACKAGES[k].includes && <p className="text-[12px] text-[#8A9792]">{IJARAH_PACKAGES[k].includes}</p>}
                <dl className="mt-2 grid grid-cols-3 gap-2 text-[11.5px]">
                  <div><dt className="text-[#8A9792]">Setup</dt><dd className="font-medium tabular-nums text-[#334155]">{rp(IJARAH_PACKAGES[k].setupIdr)}</dd></div>
                  <div><dt className="text-[#8A9792]">Bulanan</dt><dd className="font-semibold tabular-nums text-[#0F4C3A]">{rp(IJARAH_PACKAGES[k].monthlyIdr)}</dd></div>
                  <div className="text-right"><dt className="text-[#8A9792]">Tahunan</dt><dd className="font-medium tabular-nums text-[#334155]">{rp(IJARAH_PACKAGES[k].yearlyIdr)}</dd></div>
                </dl>
              </li>
            ))}
          </ul>
          <div className="mt-4 rounded-[14px] bg-[#F8FAF9] p-4" data-enterprise-track="">
            <p className="font-heading text-[14px] font-bold text-[#18221F]">{ENTERPRISE_TRACK.name}</p>
            <p className="mt-0.5 text-[13px] font-semibold tabular-nums text-[#0F4C3A]">{ENTERPRISE_TRACK.priceLabel}</p>
            <p className="mt-1 text-[12.5px] text-[#5F6B66]">{ENTERPRISE_TRACK.note}</p>
          </div>
        </div>

        <div className={cn(CARD, "p-5")} data-bundle-calculator="">
          <SectionTitle title="Kalkulator Mini Bundling" desc="Pilih maks. 1 paket per unit · diskon 10% / 15% / 20% / 25% untuk 2–5 layanan" />
          <div className="mt-3 space-y-2">
            {SERVICE_UNITS.map((u) => (
              <label key={u.id} className="grid grid-cols-[130px_1fr] items-center gap-2 text-[13px] sm:grid-cols-[180px_1fr]">
                <span className="font-medium text-[#18221F]">{u.name.replace("KaryaKita ", "")}</span>
                <select
                  data-bundle-unit={u.id}
                  value={picked[u.id] ?? ""}
                  onChange={(e) => setPicked((p) => ({ ...p, [u.id]: e.target.value || undefined }))}
                  className="h-9 min-w-0 rounded-[10px] border border-[rgba(15,76,58,0.14)] bg-white px-2 text-[13px] outline-none focus:ring-2 focus:ring-[#0F4C3A]/20"
                >
                  <option value="">Tidak dipilih</option>
                  {CATALOG_PACKAGES.filter((p) => p.unit === u.id && p.bundleEligible && p.priceIdr !== null).map((p) => (
                    <option key={p.id} value={p.id}>{p.name} · {p.priceLabel}</option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          <dl className="mt-4 space-y-1.5 rounded-[14px] bg-[#F8FAF9] p-4 text-[13px] tabular-nums">
            <div className="flex justify-between"><dt className="text-[#5F6B66]">Harga normal ({quote.units} layanan)</dt><dd>{rp(quote.normalIdr)}</dd></div>
            <div className="flex justify-between"><dt className="text-[#5F6B66]">Diskon bundling {quote.discountRate ? pct(quote.discountRate, 0) : ""}</dt><dd className="text-[#B45309]">{quote.discountIdr ? `−${rp(quote.discountIdr)}` : rp(0)}</dd></div>
            <div className="flex justify-between border-t border-[rgba(15,76,58,0.10)] pt-1.5 font-semibold"><dt>Total bundling</dt><dd className="font-heading text-[16px] font-bold text-[#0F4C3A]" data-bundle-total="">{rp(quote.totalIdr)}</dd></div>
          </dl>
          <p className="mt-2 text-[12px] text-[#8A9792]">
            Tingkat diskon: {Object.entries(BUNDLE_DISCOUNT_TIERS).map(([n, r]) => `${n} layanan ${pct(r, 0)}`).join(" · ")}
          </p>
          <button
            type="button"
            data-bundle-record=""
            disabled={quote.units < 2}
            onClick={() =>
              lead &&
              onRecordBundle({
                description: `Bundling ${quote.units} Layanan (diskon ${pct(quote.discountRate, 0)}): ${quote.items.map((p) => p.name).join(" + ")}`,
                category: unitOf(lead.unit).category,
                amountIdr: String(quote.totalIdr),
              })
            }
            className="mt-3 inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-[12px] bg-[#0F4C3A] px-4 text-[13.5px] font-semibold text-white hover:bg-[#0B3B2D] disabled:bg-[#0F4C3A]/30"
          >
            Catat Transaksi Bundling <ArrowRight className="h-4 w-4" />
          </button>
          {quote.units < 2 && <p className="mt-1.5 text-center text-[12px] text-[#8A9792]">Pilih minimal 2 unit layanan untuk mendapat diskon bundling.</p>}
        </div>
      </div>
    </div>
  );
}
