import React from "react";
import { Database } from "lucide-react";

export function LedgerNotReady() {
  return (
    <div className="mx-auto max-w-lg rounded-[20px] border border-[rgba(15,76,58,0.10)] bg-white p-8 text-center">
      <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-[14px] bg-[#EEF5F2] text-[#0F4C3A]">
        <Database className="h-5 w-5" strokeWidth={1.8} />
      </span>
      <h2 className="mt-4 font-heading text-[18px] font-bold text-[#18221F]">Pembukuan 2026 belum aktif</h2>
      <p className="mt-2 text-[13.5px] leading-relaxed text-[#5F6B66]">
        Tabel pembukuan resmi belum tersedia di database. Hubungi Super Admin untuk menyinkronkan skema terlebih dahulu.
      </p>
    </div>
  );
}
