import React from "react";

interface KaryaLogoProps {
  size?: number;
  className?: string;
}

export function KaryaLogo({ size = 36, className = "" }: KaryaLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="Logo KaryaKita"
      className={className}
      data-kk-logo=""
    >
      {/* Mode Gelap: kotak putih + K warna kanvas (logo putih resmi), diatur di globals.css. */}
      <rect x="0" y="0" width="100" height="100" rx="22" fill="#0F4C3A" className="kk-logo-tile" />
      <g fill="#FFFFFF" className="kk-logo-k">
        <path d="M19 19 H34 V38 L19 54 Z" />
        <path d="M60.5 19 H81 L24.5 81 H19 V65 Z" />
        <path d="M57.5 55 L47.5 66.5 L60.5 81 H81 Z" />
      </g>
    </svg>
  );
}
