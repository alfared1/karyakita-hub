"use client";

import React from "react";
import { HelpCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { useOnboarding } from "./OnboardingProvider";

/** Tombol "Panduan" di header (desktop: ikon + label; ponsel: orb ikon 44px di Top Bar). */
export function HelpTriggerButton({ variant = "header", className }: { variant?: "header" | "orb"; className?: string }) {
  const ctx = useOnboarding();
  if (!ctx) return null;
  return (
    <button
      type="button"
      onClick={() => ctx.setDrawerOpen(true)}
      aria-label="Buka Panduan halaman ini"
      aria-haspopup="dialog"
      data-tour="shell-help"
      data-help-trigger={variant}
      className={cn(
        variant === "header"
          ? "liquid-glass inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium text-[#3A3A3C] transition-colors hover:text-[#0F4C3A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/35"
          : "pointer-events-auto inline-flex h-11 w-11 items-center justify-center rounded-full liquid-glass text-[#0F4C3A] transition active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/35 dark:text-emerald-200",
        className
      )}
    >
      <HelpCircle className={variant === "header" ? "h-4 w-4" : "h-[19px] w-[19px]"} strokeWidth={variant === "header" ? 1.75 : 2} aria-hidden />
      {variant === "header" && <span className="hidden lg:inline">Panduan</span>}
    </button>
  );
}
