"use client";

import React from "react";
import { usePathname } from "next/navigation";
import { MobileBottomNav, MobileTopBar } from "@/components/shared/mobile-chrome";
import { SHELL_ROUTE_TITLES, useMobileChromeSnapshot } from "@/components/shared/mobile-chrome-store";

export type MobileSkeletonVariant = "home" | "tasks" | "clients" | "finance" | "team" | "monev" | "list";

const noop = () => undefined;

/**
 * Top Bar & Bottom Nav mobile selama `loading.tsx` tampil, dirender dari snapshot AppShell
 * terakhir di posisi yang persis sama, sehingga keduanya tidak hilang/berkedip saat pindah halaman.
 * Tanpa snapshot (muat pertama / belum login) tidak merender apa pun.
 */
export function MobileRouteChrome() {
  const pathname = usePathname();
  const snap = useMobileChromeSnapshot();
  const title = SHELL_ROUTE_TITLES[pathname];
  if (!snap || !title) return null;
  return (
    <div data-route-chrome="">
      <MobileTopBar title={title} user={{ ...snap.user, displayName: snap.user.name, role: snap.role }} loading onSearch={noop} onAccount={noop} onLogout={noop} />
      <MobileBottomNav
        role={snap.role}
        user={snap.user}
        badges={snap.badges}
        accountOpen={false}
        onAccount={noop}
        navigatingHref={null}
        onNavigate={noop}
      />
    </div>
  );
}

/** true bila skeleton mobile boleh tampil dengan chrome (sudah pernah masuk ruang kerja). */
export function useHasMobileChrome() {
  const pathname = usePathname();
  const snap = useMobileChromeSnapshot();
  return Boolean(snap && SHELL_ROUTE_TITLES[pathname]);
}

const Bar = ({ className }: { className: string }) => <div className={`kk-skel ${className}`} />;

function KpiGrid() {
  return (
    <div className="grid grid-cols-2 gap-3" data-skel-kpi="">
      {[0, 1, 2, 3].map((k) => (
        <div key={k} className="kk-skel-card rounded-3xl p-4">
          <Bar className="h-9 w-9 rounded-full" />
          <Bar className="mt-3 h-3 w-16 rounded-full" />
          <Bar className="mt-2 h-5 w-24 max-w-full rounded-full" />
        </div>
      ))}
    </div>
  );
}

function FilterCard({ controls = 2 }: { controls?: number }) {
  return (
    <div className="kk-skel-card rounded-3xl p-4" data-skel-filter="">
      <div className="flex gap-2 overflow-hidden">
        {[0, 1, 2].map((c) => (
          <Bar key={c} className="h-9 w-20 shrink-0 rounded-full" />
        ))}
      </div>
      <div className="mt-3 space-y-3">
        {Array.from({ length: controls }, (_, i) => (
          <Bar key={i} className="h-11 w-full rounded-2xl" />
        ))}
      </div>
    </div>
  );
}

function ContentList({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-3" data-skel-list="">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="kk-skel-card flex items-center gap-3 rounded-2xl p-4">
          <Bar className="h-10 w-10 shrink-0 rounded-full" />
          <div className="min-w-0 flex-1 space-y-2">
            <Bar className="h-3.5 w-4/5 rounded-full" />
            <Bar className="h-3 w-1/2 rounded-full" />
          </div>
          <Bar className="h-5 w-12 shrink-0 rounded-full" />
        </div>
      ))}
    </div>
  );
}

/**
 * Skeleton konten mobile (< 768px): ruang Top Bar + kolom konten `px-4 pt-5` persis seperti
 * AppShell, tanpa header desktop "• Memuat..." dan tanpa overflow horizontal.
 */
export function MobileRouteSkeleton({ variant, label }: { variant: MobileSkeletonVariant; label: string }) {
  return (
    <div className="overflow-x-hidden md:hidden" data-mobile-skeleton={variant} role="status" aria-label={`Memuat ${label}`}>
      <div aria-hidden className="h-[calc(3.25rem+env(safe-area-inset-top))]" />
      <div className="space-y-4 px-4 pb-28 pt-5">
        <div className="space-y-2" data-skel-header="">
          <Bar className="h-6 w-40 rounded-full" />
          <Bar className="h-3.5 w-56 max-w-full rounded-full" />
        </div>

        {variant === "home" && (
          <>
            <KpiGrid />
            <ContentList rows={3} />
          </>
        )}
        {variant === "tasks" && (
          <>
            <FilterCard controls={2} />
            <ContentList rows={4} />
          </>
        )}
        {variant === "clients" && (
          <>
            <KpiGrid />
            <FilterCard controls={1} />
            <ContentList rows={3} />
          </>
        )}
        {variant === "finance" && (
          <>
            <KpiGrid />
            <FilterCard controls={1} />
            <ContentList rows={3} />
          </>
        )}
        {variant === "team" && <ContentList rows={4} />}
        {variant === "monev" && (
          <>
            <div className="kk-skel-card space-y-3 rounded-3xl p-4">
              <Bar className="h-4 w-32 rounded-full" />
              <Bar className="h-6 w-52 max-w-full rounded-full" />
            </div>
            <KpiGrid />
            <ContentList rows={2} />
          </>
        )}
        {variant === "list" && (
          <>
            <FilterCard controls={1} />
            <ContentList rows={4} />
          </>
        )}
      </div>
    </div>
  );
}
