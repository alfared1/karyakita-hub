"use client";

import React, { useCallback, useState } from "react";
import { User, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  SPRINT_WEEKS,
  alignDueDateToWeek,
  getSprintWeekFromDate,
  parseYmd,
  weekRangeLabel,
  type SprintWeek,
} from "@/lib/sprint-week";

export type AssignScope = "INDIVIDUAL" | "ALL_TEAM";

export const ALL_TEAM_INFO = "Tugas ini akan tampil dan ditugaskan ke seluruh anggota tim KaryaKita.";
export const WEEK_AUTO_HINT = "Otomatis menyesuaikan tanggal tenggat — bisa diubah manual";

/** Ukuran teks 16px di HP agar Safari iOS tidak memperbesar layar saat input difokuskan. */
export const MOBILE_TEXT = "max-md:text-base";

export function AllTeamBadge({ className }: { className?: string }) {
  return (
    <span
      data-all-team-badge=""
      className={cn(
        "inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-[#0F4C3A]/10 px-2 py-0.5 text-[11.5px] font-semibold text-[#0F4C3A] dark:bg-emerald-500/15 dark:text-emerald-300",
        className
      )}
    >
      <Users className="h-3 w-3" strokeWidth={2} aria-hidden />
      Seluruh Tim
    </span>
  );
}

/** Pemilih cakupan penugasan (khusus Super Admin): Anggota Tertentu | Seluruh Tim. */
export function AssignScopeControl({ value, onChange }: { value: AssignScope; onChange: (v: AssignScope) => void }) {
  const opts: Array<{ v: AssignScope; label: string; icon: React.ElementType }> = [
    { v: "INDIVIDUAL", label: "Anggota Tertentu", icon: User },
    { v: "ALL_TEAM", label: "Seluruh Tim", icon: Users },
  ];
  return (
    <div role="radiogroup" aria-label="Cakupan penugasan" data-assign-scope="" className="grid w-full grid-cols-2 gap-1 rounded-[14px] bg-[#767680]/[0.12] p-1">
      {opts.map(({ v, label, icon: Icon }) => {
        const on = value === v;
        return (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={on}
            data-scope-option={v}
            onClick={() => onChange(v)}
            className={cn(
              "inline-flex min-h-[44px] min-w-0 items-center justify-center gap-1 rounded-[11px] px-1.5 text-[13px] font-semibold leading-tight transition-all active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/30 md:min-h-[38px]",
              on ? "bg-white text-[#0F4C3A] shadow-[0_1px_4px_rgba(0,0,0,0.08)]" : "text-[#6E6E73] hover:text-[#1D1D1F]"
            )}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={1.9} aria-hidden />
            <span className="text-center">{label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function AllTeamInfoPill() {
  return (
    <p data-all-team-info="" className="flex items-start gap-2 rounded-xl bg-[#0F4C3A]/[0.07] px-3 py-2.5 text-[12.5px] leading-snug text-[#0F4C3A]">
      <Users className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={2} aria-hidden />
      {ALL_TEAM_INFO}
    </p>
  );
}

/** Empat tombol Pekan 1–4: grid 2×2 di HP, 4 kolom di desktop, tinggi sentuh minimal 44px. */
export function SprintWeekPicker({
  value,
  onChange,
  dueYmd,
  name = "sprint-week",
  compact = false,
}: {
  value: SprintWeek;
  onChange: (w: SprintWeek) => void;
  dueYmd: string;
  name?: string;
  /** Panel sempit (mis. kolom pengaturan Split Composer): selalu 2 kolom. */
  compact?: boolean;
}) {
  const d = parseYmd(dueYmd);
  return (
    <div role="radiogroup" aria-label="Pekan Sprint" data-sprint-week-picker={name} className={cn("grid grid-cols-2 gap-2", !compact && "sm:grid-cols-4")}>
      {SPRINT_WEEKS.map((w) => {
        const on = value === w;
        return (
          <button
            key={w}
            type="button"
            role="radio"
            aria-checked={on}
            data-week-option={w}
            onClick={() => onChange(w)}
            className={cn(
              "flex min-h-[44px] flex-col items-center justify-center rounded-[12px] px-2 py-1.5 leading-tight transition-all active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/30",
              on ? "bg-[#0F4C3A] text-white shadow-[0_4px_12px_-4px_rgba(15,76,58,0.5)]" : "bg-[#F5F5F7] text-[#1D1D1F] hover:bg-[#ECECF0]"
            )}
          >
            <span className="text-[13.5px] font-semibold">Pekan {w}</span>
            <span className={cn("text-[11px] tabular-nums", on ? "text-white/80" : "text-[#6E6E73]")}>
              {weekRangeLabel(w, d?.year, d?.month0)}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/**
 * Sinkronisasi 2 arah Tanggal Tenggat ↔ Pekan Sprint.
 * Ubah tanggal → pekan ikut; pilih pekan → tanggal pindah ke hari terakhir pekan itu bila berbeda.
 */
export function useSprintWeekSync(initialDue: string, initialWeek?: SprintWeek) {
  const [dueDate, setDue] = useState(initialDue);
  const [week, setWeekState] = useState<SprintWeek>(initialWeek ?? getSprintWeekFromDate(initialDue));
  const [touched, setTouched] = useState(false);

  const setDueDate = useCallback((v: string) => {
    setDue(v);
    setTouched(true);
    if (parseYmd(v)) setWeekState(getSprintWeekFromDate(v));
  }, []);

  const setWeek = useCallback((w: SprintWeek) => {
    setWeekState(w);
    setTouched(true);
    setDue((prev) => alignDueDateToWeek(w, prev));
  }, []);

  const reset = useCallback((due: string, w?: SprintWeek) => {
    setDue(due);
    setWeekState(w ?? getSprintWeekFromDate(due));
    setTouched(false);
  }, []);

  return { dueDate, week, touched, setDueDate, setWeek, reset };
}
