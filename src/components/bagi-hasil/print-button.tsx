"use client";

import { Printer } from "lucide-react";

export function PrintButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      data-slip-print=""
      className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl bg-[#0F4C3A] px-4 text-[14px] font-semibold text-white hover:bg-[#15634D] sm:flex-none"
    >
      <Printer className="h-4 w-4" aria-hidden /> Cetak / Simpan PDF
    </button>
  );
}
