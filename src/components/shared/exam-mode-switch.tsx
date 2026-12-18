"use client";

import React from "react";
import { GraduationCap } from "lucide-react";
import { cn } from "@/lib/utils";

interface ExamModeSwitchProps {
  checked: boolean;
  disabled?: boolean;
  loading?: boolean;
  onToggle: (nextValue: boolean) => void;
  compact?: boolean;
  className?: string;
}

/**
 * iOS Toggle / Switch (UISwitch):
 * Sakelar Mode Ujian dengan proporsi 48x28px dan animasi spring knob.
 */
export function ExamModeSwitch({
  checked,
  disabled = false,
  loading = false,
  onToggle,
  compact = false,
  className,
}: ExamModeSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label="Sakelar Mode Ujian"
      disabled={disabled || loading}
      onClick={() => onToggle(!checked)}
      title={
        disabled
          ? "Hanya Super Admin atau Admin Operasional yang dapat mengubah Mode Ujian"
          : checked
          ? "Nonaktifkan Mode Ujian"
          : "Aktifkan Mode Ujian (Jeda Akademik UTS/UAS)"
      }
      className={cn(
        "group inline-flex min-h-[44px] sm:min-h-0 items-center justify-between gap-3 rounded-full px-3.5 py-2 text-[13px] font-medium transition-all active:scale-[0.98]",
        checked
          ? "bg-[#F59E0B]/[0.16] text-[#B45309]"
          : "bg-[#767680]/[0.1] text-[#3A3A3C] hover:bg-[#767680]/[0.16]",
        (disabled || loading) && "cursor-not-allowed opacity-70",
        className
      )}
    >
      <span className="inline-flex items-center gap-2">
        <GraduationCap className="h-4 w-4 shrink-0" strokeWidth={1.75} />
        {!compact && <span>Mode Ujian</span>}
      </span>
      <span
        className={cn(
          "relative inline-flex h-[28px] w-[48px] shrink-0 items-center rounded-full p-[2px] transition-colors duration-200",
          checked ? "bg-[#F59E0B]" : "bg-[#767680]/[0.28]"
        )}
      >
        <span
          className={cn(
            "spring-knob inline-block h-6 w-6 rounded-full bg-white shadow-[0_2px_6px_rgba(0,0,0,0.18)]",
            checked ? "translate-x-5" : "translate-x-0"
          )}
        />
      </span>
    </button>
  );
}
