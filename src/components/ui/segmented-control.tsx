"use client";

import React from "react";
import { cn } from "@/lib/utils";

export interface SegmentedOption<T extends string> {
  value: T;
  label: React.ReactNode;
  /** Label ringkas untuk layar sangat sempit (< 400px), mis. "Split" untuk "Split Screen". */
  shortLabel?: string;
  icon?: React.ReactNode;
}

interface SegmentedControlProps<T extends string> {
  value: T;
  onChange: (value: T) => void;
  options: Array<SegmentedOption<T>>;
  className?: string;
  /** Kelas tambahan untuk tiap tombol segmen (mis. lebar rata di HP). */
  itemClassName?: string;
}

/**
 * iOS Segmented Control:
 * Deretan tombol menyatu dalam satu kapsul untuk berpindah antar-tampilan atau filter.
 */
export function SegmentedControl<T extends string>({
  value,
  onChange,
  options,
  className,
  itemClassName,
}: SegmentedControlProps<T>) {
  return (
    <div
      role="tablist"
      className={cn(
        "inline-flex flex-wrap items-center gap-0.5 rounded-full bg-[#767680]/[0.12] p-1",
        className
      )}
    >
      {options.map((opt) => {
        const active = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={cn(
              "inline-flex min-h-[36px] sm:min-h-0 sm:h-8 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium transition-all active:scale-[0.97] tabular-nums",
              active
                ? "bg-white text-[#1D1D1F] shadow-[0_1px_4px_rgba(0,0,0,0.08)]"
                : "text-[#6E6E73] hover:text-[#1D1D1F]",
              itemClassName
            )}
          >
            {opt.icon}
            {opt.shortLabel ? (
              <>
                <span className="min-[400px]:hidden">{opt.shortLabel}</span>
                <span className="hidden min-[400px]:inline">{opt.label}</span>
              </>
            ) : (
              <span>{opt.label}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
