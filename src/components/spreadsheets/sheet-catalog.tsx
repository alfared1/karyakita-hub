"use client";

import React, { useState } from "react";
import { ArrowRight } from "lucide-react";
import type { FinanceCategory } from "@prisma/client";
import { cn } from "@/lib/utils";
import { IJARAH_ORDER, IJARAH_PACKAGES, pct, rp } from "@/lib/finance-ledger";
import { BUNDLE_DISCOUNT_TIERS, CATALOG_PACKAGES, ENTERPRISE_TRACK, SERVICE_UNITS, quoteBundle, unitOf, type ServiceUnit } from "@/lib/finance-catalog";
import { CARD, NUM, SectionTitle, TD, TH } from "@/components/finance-report/report-ui";

/** Sheet 5 — Master_Harga_&_Bundling (katalog resmi BAB 3 & BAB 4). */
export function SheetCatalog({ onRecordBundle }: { onRecordBundle: (d: { description: string; category: FinanceCategory; amountIdr: string }) => void }) {
  const [picked, setPicked] = useState<Partial<Record<ServiceUnit, string>>>({});
  const quote = quoteBundle(Object.values(picked).filter(Boolean) as string[]);
  const lead = [...quote.items].sort((a, b) => (b.priceIdr ?? 0) - (a.priceIdr ?? 0))[0];

  return (
    <div className="space-y-4" data-sheet-catalog="">
      <div className={cn(CARD, "p-5")}>
        <SectionTitle title="17 Paket Satuan · 5 Unit Layanan" desc="Harga resmi Proposal 2026 (sama dengan halaman /harga website)" />
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[620px]" data-catalog-table="">
            <thead className="border-b border-[rgba(15,76,58,0.10)]">
              <tr>
                <th className={TH}>Unit Layanan</th>
                <th className={TH}>Paket</th>
                <th className={cn(TH, "text-right")}>Harga</th>
                <th className={TH}>Bundling</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[rgba(15,76,58,0.06)]">
              {CATALOG_PACKAGES.map((p, i) => {
                const first = i === 0 || CATALOG_PACKAGES[i - 1].unit !== p.unit;
                return (
                  <tr key={p.id} data-package={p.id} className={first ? "border-t border-[rgba(15,76,58,0.10)]" : ""}>
                    <td className={cn(TD, "text-[12.5px] font-semibold text-[#0F4C3A]")}>{first ? unitOf(p.unit).name : ""}</td>
                    <td className={TD}>{p.name}</td>
                    <td className={cn(TD, NUM, "font-medium")}>{p.priceIdr === null ? p.priceLabel : rp(p.priceIdr)}</td>
                    <td className={cn(TD, "text-[12.5px]", p.bundleEligible ? "text-[#0F4C3A]" : "text-[#8A9792]")}>{p.bundleEligible ? "Bisa" : "Tidak"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <div className={cn(CARD, "p-5")}>
          <SectionTitle title="3 Paket Sewa Terkelola (Akad Ijarah)" desc="WebTech · BAB 3.2" />
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[460px]">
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
                  <tr key={k}>
                    <td className={TD}>{IJARAH_PACKAGES[k].name}</td>
                    <td className={cn(TD, NUM)}>{rp(IJARAH_PACKAGES[k].setupIdr)}</td>
                    <td className={cn(TD, NUM)}>{rp(IJARAH_PACKAGES[k].monthlyIdr)}</td>
                    <td className={cn(TD, NUM)}>{rp(IJARAH_PACKAGES[k].yearlyIdr)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-4 rounded-[14px] bg-[#F8FAF9] p-4">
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
