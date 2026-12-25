import React, { useId } from "react";

/**
 * Ikon KaryaKita AI Asisten: gelembung chat squircle Deep Emerald dengan ekor di kanan bawah,
 * monogram "K" geometris putih, dan satu titik Warm Amber di luar pojok kanan atas
 * sebagai penanda AI aktif. Vektor murni tanpa latar, tajam di layar Retina.
 * Varian `inverse` (untuk Top App Bar hijau): gelembung putih solid, "K" Deep Emerald, titik amber terang.
 * Mode Gelap (.dark): kedua varian otomatis jadi gelembung putih bersih dengan "K" warna kanvas #08110E
 * dan titik amber terang — aturan .kk-ai-* di globals.css.
 */
export function KaryaKitaAIIcon({
  size = 56,
  className,
  title,
  variant = "default",
}: {
  size?: number;
  variant?: "default" | "inverse";
  className?: string;
  /** Isi bila ikon berdiri sendiri tanpa label teks di sebelahnya. */
  title?: string;
}) {
  const id = useId().replace(/:/g, "");
  const fill = `kkai-fill-${id}`;
  const shine = `kkai-shine-${id}`;
  const bubble =
    "M18 10 H36 A14 14 0 0 1 50 24 V41 C50 48 52.5 54 57.5 58.5 C51 58.8 45.5 56.8 41.5 54 H18 A14 14 0 0 1 4 40 V24 A14 14 0 0 1 18 10 Z";

  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      className={className}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
      data-kk-ai-icon=""
    >
      <defs>
        <linearGradient id={fill} x1="8" y1="10" x2="50" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#145C46" />
          <stop offset="1" stopColor="#0D4232" />
        </linearGradient>
        <linearGradient id={shine} x1="0" y1="10" x2="0" y2="34" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#FFFFFF" stopOpacity="0.08" />
          <stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
      </defs>
      {variant === "inverse" ? (
        <path d={bubble} fill="#FFFFFF" className="kk-ai-bubble" />
      ) : (
        <>
          <path d={bubble} fill={`url(#${fill})`} className="kk-ai-bubble" />
          <path d={bubble} fill={`url(#${shine})`} className="kk-ai-gloss" />
          <path d={bubble} fill="none" stroke="#FFFFFF" strokeOpacity="0.08" strokeWidth="1" className="kk-ai-gloss" />
        </>
      )}
      {/* Monogram K: batang kiri atas berpotongan miring, diagonal utama, dan kaki kanan bawah terpisah */}
      <g transform="translate(9 14) scale(0.36)" fill={variant === "inverse" ? "#0F4C3A" : "#FFFFFF"} className="kk-ai-k">
        <path d="M19 19 H34 V38 L19 54 Z" />
        <path d="M60.5 19 H81 L24.5 81 H19 V65 Z" />
        <path d="M57.5 55 L47.5 66.5 L60.5 81 H81 Z" />
      </g>
      <circle cx="56.5" cy="8" r="4.2" fill={variant === "inverse" ? "#F59E0B" : "#C2570A"} className="kk-ai-dot" />
    </svg>
  );
}
