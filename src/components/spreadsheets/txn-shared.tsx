"use client";

import React from "react";
import type { FinanceCategory, FinancePaymentMethod, FinanceTxnType } from "@prisma/client";
import { cn } from "@/lib/utils";
import { toYmd } from "@/lib/finance-ledger";
import { CATALOG_PACKAGES, SERVICE_UNITS } from "@/lib/finance-catalog";

export const todayWib = () => toYmd(new Date());

/** Pilihan "Master Harga 2026" untuk mengisi keterangan, kategori, dan nominal resmi. */
export function MasterPicker({ onPick, className }: { onPick: (p: { description: string; category: FinanceCategory; amountIdr: number }) => void; className?: string }) {
  return (
    <select
      aria-label="Pilih dari Master Harga 2026"
      data-master-picker=""
      value=""
      onChange={(e) => {
        const p = CATALOG_PACKAGES.find((x) => x.id === e.target.value);
        if (!p || p.priceIdr === null) return;
        const unit = SERVICE_UNITS.find((u) => u.id === p.unit)!;
        onPick({ description: `${unit.name} · ${p.name}`, category: unit.category, amountIdr: p.priceIdr });
      }}
      className={cn("h-8 rounded-[8px] border border-[rgba(15,76,58,0.14)] bg-[#F8FAF9] px-1.5 text-[12px] font-medium text-[#0F4C3A] outline-none focus:ring-2 focus:ring-[#0F4C3A]/20", className)}
    >
      <option value="">Pilih dari Master Harga 2026</option>
      {SERVICE_UNITS.map((u) => (
        <optgroup key={u.id} label={u.name}>
          {CATALOG_PACKAGES.filter((p) => p.unit === u.id && p.priceIdr !== null).map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} · {p.priceLabel}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}

export interface Draft {
  date: string;
  type: FinanceTxnType;
  category: FinanceCategory;
  description: string;
  counterparty: string;
  paymentMethod: FinancePaymentMethod;
  amountIdr: string;
  status: "SELESAI" | "DP_50";
  proofUrl: string;
}
export const emptyDraft = (): Draft => ({
  date: todayWib(),
  type: "PEMASUKAN",
  category: "WEBTECH",
  description: "",
  counterparty: "",
  paymentMethod: "BSI_7350300672",
  amountIdr: "",
  status: "SELESAI",
  proofUrl: "",
});

