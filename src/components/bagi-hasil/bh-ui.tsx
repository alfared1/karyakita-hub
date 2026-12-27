"use client";

import React from "react";
import { cn } from "@/lib/utils";
import type { RoleCategory } from "@/lib/syirkahCalculator";
import type { FounderDTO, ProfitShareDTO, SyirkahSummary } from "@/lib/syirkah-server";
import type { SyirkahConfigValues } from "@/lib/syirkahCalculator";

export type { FounderDTO, ProfitShareDTO, SyirkahSummary };
export type ConfigDTO = SyirkahConfigValues & { updatedAt: string | null; updatedByName: string | null };
export type RecordStatus = ProfitShareDTO["status"];

export const idr = (n: number) => `Rp${Math.round(n).toLocaleString("id-ID")}`;
export const pctText = (n: number) => `${n.toLocaleString("id-ID", { maximumFractionDigits: 2 })}%`;
const DATE = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" });
const DATETIME = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" });
export const fmtDate = (s: string | null) => (s ? DATE.format(new Date(s)) : "–");
export const fmtDateTime = (s: string | null) => (s ? DATETIME.format(new Date(s)) : "–");

/* ── Tombol: 1 baris, min 44px di ponsel ── */
const BTN_BASE =
  "inline-flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl px-4 text-[14px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/35 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 md:min-h-[40px] md:rounded-xl md:text-[13.5px]";
export const BTN_PRIMARY = cn(BTN_BASE, "bg-[#0F4C3A] text-white hover:bg-[#15634D]");
export const BTN_SECONDARY = cn(BTN_BASE, "border border-[#0F4C3A]/20 bg-white text-[#0F4C3A] hover:bg-[#EEF5F2]");
export const BTN_AMBER = cn(BTN_BASE, "bg-[#B45309] text-white hover:bg-[#92400E]");
export const BTN_DANGER = cn(BTN_BASE, "border border-rose-200 bg-white text-rose-700 hover:bg-rose-50");
export const INPUT =
  "h-11 w-full rounded-xl border border-[#0F4C3A]/15 bg-white px-3 text-[16px] text-[#0F172A] outline-none transition-colors placeholder:text-[#94A3B8] focus:border-[#0F4C3A]/40 focus:ring-2 focus:ring-[#0F4C3A]/15 disabled:bg-[#F8FAF9] disabled:text-[#64748B] md:h-10 md:text-[14px]";
export const CARD = "rounded-3xl border border-[#E2EAE6] bg-white p-4 md:p-5";
export const LABEL = "text-[12.5px] font-semibold text-[#475569]";

export const STATUS_META: Record<RecordStatus, { label: string; cls: string }> = {
  DRAFT: { label: "Draf", cls: "bg-[#F1F5F9] text-[#475569]" },
  PENDING_APPROVAL: { label: "Menunggu Persetujuan", cls: "bg-[#FDF1DC] text-[#92400E]" },
  APPROVED_LOCKED: { label: "Terkunci", cls: "border border-[#15634D] bg-white text-[#0F4C3A]" },
  DISBURSED: { label: "Sudah Dicairkan", cls: "bg-[#E3F4EA] text-[#14532D]" },
};

export function StatusBadge({ status, deleted }: { status: RecordStatus; deleted?: boolean }) {
  if (deleted) return <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full bg-rose-50 px-2.5 py-0.5 text-[12px] font-semibold text-rose-700">Di Sampah</span>;
  const m = STATUS_META[status];
  return (
    <span className={cn("inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-[12px] font-semibold", m.cls)} data-bh-status={status}>
      {m.label}
    </span>
  );
}

export const ROLE_META: Record<RoleCategory, { label: string; cls: string; bar: string }> = {
  EXECUTOR: { label: "Eksekutor", cls: "bg-[#EEF5F2] text-[#0F4C3A]", bar: "#0F4C3A" },
  CLOSER: { label: "Closer", cls: "bg-[#FDF1DC] text-[#92400E]", bar: "#B45309" },
  COFOUNDER_POOL: { label: "Pool Co-Founder", cls: "bg-[#E3F4EA] text-[#14532D]", bar: "#5FA58A" },
  ZAKAT: { label: "Zakat", cls: "bg-[#F5EEDF] text-[#6B4F1D]", bar: "#A07A3A" },
  STUDIO_KAS: { label: "Kas Studio", cls: "bg-[#F1F5F9] text-[#334155]", bar: "#64748B" },
};

export function RoleBadge({ role }: { role: RoleCategory }) {
  const m = ROLE_META[role];
  return <span className={cn("inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2 py-0.5 text-[11.5px] font-semibold", m.cls)}>{m.label}</span>;
}

/** Input Rupiah bulat: keyboard angka di ponsel, tampilan bertitik ribuan. */
export function IdrInput({ value, onChange, id, disabled, label, ...rest }: { value: number; onChange: (n: number) => void; id?: string; disabled?: boolean; label: string } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange">) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[14px] font-medium text-[#64748B]">Rp</span>
      <input
        {...rest}
        id={id}
        aria-label={label}
        disabled={disabled}
        inputMode="numeric"
        autoComplete="off"
        className={cn(INPUT, "pl-10 tabular-nums")}
        value={value ? value.toLocaleString("id-ID") : ""}
        placeholder="0"
        onChange={(e) => {
          const digits = e.target.value.replace(/\D/g, "").slice(0, 11);
          onChange(digits ? Number(digits) : 0);
        }}
      />
    </div>
  );
}

/** Input persen (maks. 2 desimal, koma atau titik). */
export function PctInput({ value, onChange, label, disabled, ...rest }: { value: number; onChange: (n: number) => void; label: string; disabled?: boolean } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange">) {
  const [text, setText] = React.useState(String(value).replace(".", ","));
  React.useEffect(() => {
    const parsed = Number(text.replace(",", "."));
    if (!(Number.isFinite(parsed) && parsed === value)) setText(String(value).replace(".", ","));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <div className="relative">
      <input
        {...rest}
        aria-label={label}
        disabled={disabled}
        inputMode="decimal"
        autoComplete="off"
        className={cn(INPUT, "pr-8 text-right tabular-nums")}
        value={text}
        onChange={(e) => {
          const t = e.target.value.replace(/[^0-9.,]/g, "").slice(0, 6);
          setText(t);
          const n = Number(t.replace(",", "."));
          if (Number.isFinite(n)) onChange(Math.round(n * 100) / 100);
        }}
      />
      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[14px] text-[#64748B]">%</span>
    </div>
  );
}

export function Field({ label, hint, children, className }: { label: string; hint?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <label className={cn("block space-y-1.5", className)}>
      <span className={LABEL}>{label}</span>
      {children}
      {hint && <span className="block text-[12px] leading-snug text-[#64748B]">{hint}</span>}
    </label>
  );
}

export function Notice({ tone = "slate", children, className }: { tone?: "slate" | "amber" | "rose" | "emerald"; children: React.ReactNode; className?: string }) {
  const cls = {
    slate: "border-[#E2EAE6] bg-[#F8FAF9] text-[#334155]",
    amber: "border-[#B45309]/25 bg-[#FDF6EA] text-[#7C2D12]",
    rose: "border-rose-200 bg-rose-50 text-rose-800",
    emerald: "border-[#0F4C3A]/15 bg-[#EEF5F2] text-[#0F4C3A]",
  }[tone];
  return <div className={cn("rounded-2xl border px-3.5 py-2.5 text-[13px] leading-relaxed", cls, className)}>{children}</div>;
}

/** Batang proporsi alokasi (pengganti donut, ringan & terbaca di ponsel). */
export function ProportionBar({ parts }: { parts: Array<{ role: RoleCategory; amount: number }> }) {
  const total = parts.reduce((a, p) => a + p.amount, 0) || 1;
  return (
    <div className="space-y-2" data-bh-proportion="">
      <div className="flex h-3.5 w-full overflow-hidden rounded-full bg-[#EEF2F0]" role="img" aria-label="Proporsi alokasi laba bersih">
        {parts.filter((p) => p.amount > 0).map((p) => (
          <span key={p.role} style={{ width: `${(p.amount / total) * 100}%`, backgroundColor: ROLE_META[p.role].bar }} />
        ))}
      </div>
      <ul className="grid grid-cols-2 gap-x-3 gap-y-1 text-[12px] text-[#334155] sm:grid-cols-3">
        {parts.map((p) => (
          <li key={p.role} className="flex min-w-0 items-center gap-1.5">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: ROLE_META[p.role].bar }} aria-hidden />
            <span className="truncate">{ROLE_META[p.role].label}</span>
            <span className="ml-auto tabular-nums font-semibold">{pctText(Math.round((p.amount / total) * 10_000) / 100)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
