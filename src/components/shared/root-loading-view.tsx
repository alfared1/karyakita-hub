"use client";

import React from "react";
import { usePathname } from "next/navigation";
import { MobileRouteChrome, MobileRouteSkeleton, useHasMobileChrome } from "@/components/shared/mobile-route-skeleton";
import { TopProgressLine, WorkspaceSplash } from "@/components/shared/workspace-splash";

/**
 * Loading global. Di HP yang sudah berada di ruang kerja (mis. kembali ke Beranda), Top Bar &
 * Bottom Nav tetap tampil dengan skeleton ringkas; selain itu (desktop, login, muat pertama)
 * tetap layar "Menyiapkan Ruang Kerja..." seperti semula.
 */
export function RootLoadingView() {
  const pathname = usePathname();
  const withChrome = useHasMobileChrome();
  return (
    <>
      <TopProgressLine />
      {withChrome ? (
        <div className="min-h-screen bg-[#F5F5F7] dark:bg-[#08110E] md:bg-transparent">
          <MobileRouteChrome />
          <MobileRouteSkeleton variant={pathname === "/" ? "home" : "list"} label="Ruang Kerja" />
          <WorkspaceSplash className="hidden md:flex" />
        </div>
      ) : (
        <WorkspaceSplash />
      )}
    </>
  );
}
