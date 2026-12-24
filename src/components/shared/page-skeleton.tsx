import React from "react";
import { KaryaLogo } from "@/components/shared/karya-logo";
import { WorkspaceSplash } from "@/components/shared/workspace-splash";
import { MobileRouteChrome, MobileRouteSkeleton, type MobileSkeletonVariant } from "@/components/shared/mobile-route-skeleton";

export type SkeletonVariant = "split" | "grid" | "finance" | "monev";

interface PageSkeletonProps {
  title: string;
  variant: SkeletonVariant;
  /** Anatomi skeleton mobile (< 768px) yang mencerminkan halaman aslinya. */
  mobile: MobileSkeletonVariant;
  /** Tampilan >= 768px: skeleton ruang kerja (bawaan) atau layar "Menyiapkan Ruang Kerja..." semula. */
  desktop?: "skeleton" | "splash";
}

export function WorkspaceRouteSkeleton({ title, variant, mobile, desktop = "skeleton" }: PageSkeletonProps) {
  return (
    <div className="min-h-screen bg-[#F5F5F7] dark:bg-[#08110E]">
      {/* Top Progress Line */}
      <div className="fixed inset-x-0 top-0 z-50 h-[2.5px] overflow-hidden bg-[#0F4C3A]/10">
        <div className="animate-apple-progress h-full w-full bg-[#0F4C3A]" />
      </div>

      {/* Mobile (< 768px): Top Bar & Bottom Nav tetap di tempat; hanya konten yang berupa skeleton. */}
      <MobileRouteChrome />
      <MobileRouteSkeleton variant={mobile} label={title} />

      {desktop === "splash" && <WorkspaceSplash className="hidden md:flex" />}

      {/* Tablet & desktop (>= 768px): skeleton lama tanpa perubahan. */}
      <div className={desktop === "splash" ? "hidden" : "hidden md:block"} data-desktop-skeleton="">

      {/* Skeleton Sidebar Desktop */}
      <aside className="apple-glass fixed inset-y-0 left-0 z-30 hidden w-60 border-r border-black/[0.06] px-3.5 py-5 lg:flex lg:flex-col lg:justify-between">
        <div>
          <div className="mb-6 flex items-center gap-3 px-2.5">
            <KaryaLogo size={36} className="shrink-0 opacity-90" />
            <div className="space-y-1.5">
              <div className="skeleton-bar h-3.5 w-24 rounded-full" />
              <div className="skeleton-bar h-2.5 w-16 rounded-full" />
            </div>
          </div>
          <div className="space-y-2 px-1">
            {[1, 2, 3, 4, 5, 6].map((idx) => (
              <div key={idx} className="skeleton-bar h-10 w-full rounded-xl" />
            ))}
          </div>
        </div>

        <div className="space-y-2.5 border-t border-black/[0.06] pt-4">
          <div className="skeleton-bar h-10 w-full rounded-2xl" />
          <div className="skeleton-bar h-12 w-full rounded-2xl" />
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-h-screen flex-col lg:pl-60">
        <header className="apple-glass sticky top-0 z-20 flex h-14 items-center justify-between border-b border-black/[0.06] px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <span className="font-heading text-[16px] font-semibold tracking-[-0.02em] text-[#1D1D1F]">
              {title}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EEF5F2] px-2.5 py-0.5 text-[11.5px] font-medium text-[#0F4C3A]">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#0F4C3A]" />
              Memuat...
            </span>
          </div>
          <div className="flex items-center gap-2">
            <div className="skeleton-bar h-9 w-28 rounded-full" />
            <div className="skeleton-bar h-9 w-28 rounded-full" />
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 space-y-5 px-4 py-6 sm:px-6 lg:px-8">
          {/* Header Skeleton */}
          <div className="space-y-2">
            <div className="skeleton-bar h-6 w-52 rounded-lg" />
            <div className="skeleton-bar h-4 w-80 max-w-full rounded-lg" />
          </div>

          {variant === "split" && (
            <>
              <div className="apple-card p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex gap-2">
                    <div className="skeleton-bar h-9 w-40 rounded-xl" />
                    <div className="skeleton-bar h-9 w-28 rounded-xl" />
                  </div>
                  <div className="skeleton-bar h-9 w-56 rounded-xl" />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                <div className="apple-card p-5 space-y-3 lg:col-span-6">
                  {[1, 2, 3, 4, 5].map((row) => (
                    <div key={row} className="skeleton-bar h-16 w-full rounded-2xl" />
                  ))}
                </div>
                <div className="apple-card hidden p-6 space-y-4 lg:block lg:col-span-6">
                  <div className="skeleton-bar h-24 w-full rounded-2xl" />
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="skeleton-bar h-10 rounded-xl" />
                    <div className="skeleton-bar h-10 rounded-xl" />
                    <div className="skeleton-bar h-10 rounded-xl" />
                    <div className="skeleton-bar h-10 rounded-xl" />
                  </div>
                  <div className="skeleton-bar h-10 w-full rounded-xl" />
                </div>
              </div>
            </>
          )}

          {variant === "grid" && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {[1, 2, 3, 4, 5, 6].map((card) => (
                <div key={card} className="apple-card p-5 space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="skeleton-bar h-12 w-12 rounded-full" />
                    <div className="space-y-2 flex-1">
                      <div className="skeleton-bar h-4 w-28 rounded-md" />
                      <div className="skeleton-bar h-3 w-36 rounded-md" />
                    </div>
                  </div>
                  <div className="skeleton-bar h-16 w-full rounded-2xl" />
                  <div className="skeleton-bar h-9 w-full rounded-xl" />
                </div>
              ))}
            </div>
          )}

          {variant === "finance" && (
            <>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                {[1, 2, 3].map((k) => (
                  <div key={k} className="apple-card p-5 space-y-3">
                    <div className="skeleton-bar h-4 w-32 rounded-md" />
                    <div className="skeleton-bar h-8 w-40 rounded-lg" />
                    <div className="skeleton-bar h-2 w-full rounded-full" />
                  </div>
                ))}
              </div>
              <div className="apple-card p-5 space-y-3">
                {[1, 2, 3, 4, 5].map((r) => (
                  <div key={r} className="skeleton-bar h-14 w-full rounded-xl" />
                ))}
              </div>
            </>
          )}

          {variant === "monev" && (
            <>
              <div className="aurora-card p-6 sm:p-7 space-y-3">
                <div className="skeleton-bar h-5 w-44 rounded-lg" />
                <div className="skeleton-bar h-8 w-72 max-w-full rounded-lg" />
                <div className="skeleton-bar h-4 w-96 max-w-full rounded-lg" />
              </div>
              <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                {[1, 2, 3, 4].map((k) => (
                  <div key={k} className="apple-card p-5 space-y-2.5">
                    <div className="skeleton-bar h-4 w-24 rounded-md" />
                    <div className="skeleton-bar h-7 w-20 rounded-lg" />
                  </div>
                ))}
              </div>
              <div className="apple-card p-6 space-y-3">
                <div className="skeleton-bar h-40 w-full rounded-2xl" />
              </div>
            </>
          )}
        </main>
      </div>
      </div>
    </div>
  );
}
