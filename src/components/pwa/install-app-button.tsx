"use client";

import { Smartphone } from "lucide-react";
import { cn } from "@/lib/utils";
import { usePwaInstall } from "@/components/pwa/pwa-install-provider";

/**
 * Tombol "Pasang Aplikasi" on-demand untuk menu Akun. Tersembunyi saat Hub sudah dibuka sebagai
 * aplikasi terpasang (mode standalone).
 */
export function InstallAppButton({ variant, className }: { variant: "mobile" | "desktop"; className?: string }) {
  const pwa = usePwaInstall();
  if (!pwa || !pwa.ready || pwa.isStandalone) return null;

  return (
    <button
      type="button"
      onClick={() => void pwa.install()}
      data-install-app={variant}
      className={cn(
        "inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#0F4C3A]/15 bg-white font-semibold text-[#0F4C3A] transition-all hover:bg-[#F8FAF9] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/25",
        variant === "mobile" ? "h-11 text-[14px]" : "h-9 text-[13px]",
        className
      )}
    >
      <Smartphone className={variant === "mobile" ? "h-[18px] w-[18px]" : "h-4 w-4"} strokeWidth={1.8} />
      Pasang Aplikasi
    </button>
  );
}
