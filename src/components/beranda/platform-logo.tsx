import React from "react";
import type { ToolLogo } from "@/lib/role-tools";
import { SIMPLE_LOGOS } from "@/components/beranda/simple-logos";
import { cn } from "@/lib/utils";

/**
 * Logo vektor inline (tanpa gambar eksternal → tidak ada broken image).
 * Logo monokrom (GitHub, Vercel, CapCut, TikTok) memakai currentColor agar kontras di Light & Dark Mode.
 */
export function PlatformLogo({ logo, className }: { logo: ToolLogo; className?: string }) {
  const cls = cn("h-7 w-7 shrink-0 sm:h-8 sm:w-8", className);
  const mono = "text-[#0F172A] dark:text-white";

  if (logo === "karyakita") {
    return (
      <svg viewBox="0 0 100 100" className={cls} aria-hidden="true" data-logo={logo}>
        <rect width="100" height="100" rx="24" fill="#0F4C3A" className="kk-logo-tile" />
        <g fill="#FFFFFF" className="kk-logo-k">
          <path d="M19 19 H34 V38 L19 54 Z" />
          <path d="M60.5 19 H81 L24.5 81 H19 V65 Z" />
          <path d="M57.5 55 L47.5 66.5 L60.5 81 H81 Z" />
        </g>
      </svg>
    );
  }
  if (logo === "capcut") {
    // Emblem sederhana CapCut (monokrom): bingkai atas-bawah + pita silang.
    return (
      <svg viewBox="0 0 24 24" className={cn(cls, mono)} aria-hidden="true" data-logo={logo} fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3.5 8V6.2A2.2 2.2 0 0 1 5.7 4h12.6a2.2 2.2 0 0 1 2.2 2.2V8" />
        <path d="M3.5 16v1.8A2.2 2.2 0 0 0 5.7 20h12.6a2.2 2.2 0 0 0 2.2-2.2V16" />
        <path d="M4.5 9.2 19.5 14.8M19.5 9.2 4.5 14.8" />
      </svg>
    );
  }
  if (logo === "coolors") {
    // Emblem palet warna (empat swatch).
    return (
      <svg viewBox="0 0 24 24" className={cls} aria-hidden="true" data-logo={logo}>
        <defs>
          <clipPath id="kk-coolors-clip">
            <rect x="2.5" y="2.5" width="19" height="19" rx="5" />
          </clipPath>
        </defs>
        <g clipPath="url(#kk-coolors-clip)">
          <rect x="2.5" y="2.5" width="4.75" height="19" fill="#0066FF" />
          <rect x="7.25" y="2.5" width="4.75" height="19" fill="#2EC4B6" />
          <rect x="12" y="2.5" width="4.75" height="19" fill="#F9C74F" />
          <rect x="16.75" y="2.5" width="4.75" height="19" fill="#F25C54" />
        </g>
      </svg>
    );
  }
  if (logo === "aistudio") {
    // Emblem Google AI Studio: kurung kode.
    return (
      <svg viewBox="0 0 24 24" className={cls} aria-hidden="true" data-logo={logo} fill="none" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="2.5" y="3.5" width="19" height="17" rx="4.5" stroke="#4285F4" />
        <path d="M9.2 9 6.4 12l2.8 3" stroke="#4285F4" />
        <path d="M14.8 9l2.8 3-2.8 3" stroke="#34A853" />
        <path d="M12.9 8.2 11.1 15.8" stroke="#EA4335" />
      </svg>
    );
  }

  const icon = SIMPLE_LOGOS[logo];
  if (!icon) return null;
  return (
    <svg viewBox="0 0 24 24" className={cn(cls, !icon.fill && mono)} aria-hidden="true" data-logo={logo}>
      <path d={icon.path} fill={icon.fill ?? "currentColor"} />
    </svg>
  );
}
