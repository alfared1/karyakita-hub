"use client";

import React from "react";
import { BookOpen, PlayCircle, X } from "lucide-react";
import { useOnboarding } from "./OnboardingProvider";

/** Strip sambutan ramping untuk kunjungan pertama per halaman (bukan modal; bisa ditutup permanen). */
export function PageWelcomeStrip() {
  const ctx = useOnboarding();
  if (!ctx?.showWelcome || !ctx.guide) return null;
  const { guide, steps } = ctx;
  return (
    <section
      aria-label={`Panduan singkat ${guide.title}`}
      data-welcome-strip={guide.key}
      className="mb-4 flex flex-col gap-3 rounded-2xl border border-emerald-900/10 bg-[#EEF5F2] p-3.5 sm:flex-row sm:items-center sm:gap-4 sm:px-4 print:hidden"
    >
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white text-[#0F4C3A] ring-1 ring-[#0F4C3A]/10">
          <BookOpen className="h-4 w-4" aria-hidden />
        </span>
        <p className="min-w-0 text-[13.5px] leading-relaxed text-[#1E293B]">
          {(() => {
            const [head, ...rest] = guide.welcome.split(" — ");
            return rest.length ? (
              <>
                <span className="font-semibold text-[#0F4C3A]">{head}</span> — {rest.join(" — ")}
              </>
            ) : (
              guide.welcome
            );
          })()}
        </p>
      </div>
      <div className="grid shrink-0 grid-cols-[1fr_auto] gap-2.5 sm:flex sm:items-center sm:gap-2">
        {steps.length > 0 ? (
          <button
            type="button"
            onClick={ctx.startTour}
            data-welcome-tour=""
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-[#0F4C3A] px-4 text-[13.5px] font-semibold text-white hover:bg-[#15634D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/40 focus-visible:ring-offset-2 sm:min-h-[36px]"
          >
            <PlayCircle className="h-4 w-4" aria-hidden /> Tur Singkat (30 dtk)
          </button>
        ) : (
          <button
            type="button"
            onClick={() => ctx.setDrawerOpen(true)}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-[#0F4C3A] px-4 text-[13.5px] font-semibold text-white hover:bg-[#15634D] sm:min-h-[36px]"
          >
            Buka Panduan
          </button>
        )}
        <button
          type="button"
          onClick={ctx.dismissWelcome}
          data-welcome-close=""
          aria-label="Tutup strip panduan dan jangan tampilkan lagi di halaman ini"
          className="inline-flex min-h-[44px] items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-[#0F4C3A]/15 bg-white px-3.5 text-[13.5px] font-semibold text-[#0F4C3A] hover:bg-white/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/40 sm:min-h-[36px]"
        >
          <X className="h-4 w-4" aria-hidden /> Tutup
        </button>
      </div>
    </section>
  );
}
