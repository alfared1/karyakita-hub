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
        "group inline-flex items-center gap-2.5 rounded-full border px-3 py-1.5 text-[13px] font-medium transition-all active:scale-[0.975]",
        checked
          ? "border-[#F59E0B]/40 bg-[#FEF3C7] text-[#B45309]"
          : "border-black/[0.08] bg-white text-[#6E6E73] hover:text-[#1D1D1F]",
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
          "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors duration-200",
          checked ? "bg-[#F59E0B]" : "bg-black/[0.15]"
        )}
      >
        <span
          className={cn(
            "spring-knob inline-block h-4 w-4 rounded-full bg-white shadow-sm",
            checked ? "translate-x-4" : "translate-x-0"
          )}
        />
      </span>
    </button>
  );
}
