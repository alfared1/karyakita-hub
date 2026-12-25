"use client";

import { useSyncExternalStore } from "react";
import { THEME_COLOR, readThemePref, resolveTheme, subscribeTheme } from "@/lib/theme";

/**
 * Meta theme-color (bilah status HP & mode standalone) yang dikendalikan React, sehingga tidak
 * digandakan/dibuang saat hidrasi atau navigasi. Render server: adaptif mengikuti tema perangkat
 * (cadangan tanpa JS). Di browser: kedua meta memakai warna tema pilihan (toggle Terang/Gelap).
 */
export function ThemeColorMeta() {
  const mode = useSyncExternalStore(
    subscribeTheme,
    () => resolveTheme(readThemePref()),
    () => null
  );
  const light = mode ? THEME_COLOR[mode] : THEME_COLOR.light;
  const dark = mode ? THEME_COLOR[mode] : THEME_COLOR.dark;
  return (
    <>
      <meta name="theme-color" media="(prefers-color-scheme: light)" content={light} />
      <meta name="theme-color" media="(prefers-color-scheme: dark)" content={dark} />
    </>
  );
}
