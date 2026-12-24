import React from "react";
import { KaryaLogo } from "@/components/shared/karya-logo";

/** Layar "Menyiapkan Ruang Kerja..." (tampilan loading global lama, tidak diubah). */
export function WorkspaceSplash({ className = "flex" }: { className?: string }) {
  return (
    <div className={`relative min-h-screen flex-col items-center justify-center bg-[#F5F5F7] px-4 ${className}`} data-workspace-splash="">
      <div className="aurora-card flex flex-col items-center gap-4 px-8 py-7 text-center">
        <KaryaLogo size={46} className="animate-pulse shadow-md" />
        <div className="space-y-1">
          <p className="font-heading text-[15px] font-semibold text-[#1D1D1F]">
            Menyiapkan Ruang Kerja...
          </p>
          <p className="text-[12.5px] text-[#6E6E73]">
            KaryaKita Hub v2.0
          </p>
        </div>
      </div>
    </div>
  );
}

export function TopProgressLine() {
  return (
    <div className="fixed inset-x-0 top-0 z-50 h-[2.5px] overflow-hidden bg-[#0F4C3A]/10">
      <div className="animate-apple-progress h-full w-full bg-[#0F4C3A]" />
    </div>
  );
}
