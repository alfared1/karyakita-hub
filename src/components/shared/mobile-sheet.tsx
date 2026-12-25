"use client";

import React, { useEffect, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { ScrollFadeArea } from "@/components/shared/scroll-fade";

/** true di bawah 768px (batas `md`). Default false agar render server = tampilan desktop. */
export function useIsMobile() {
  const [mobile, setMobile] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const sync = () => setMobile(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  return mobile;
}

export const M_INPUT =
  "h-11 w-full rounded-xl border border-[#0F4C3A]/15 bg-white px-3 text-[16px] text-[#0F172A] outline-none transition-colors placeholder:text-[#94A3B8] focus:border-[#0F4C3A]/40 focus:ring-2 focus:ring-[#0F4C3A]/15 disabled:bg-[#F8FAF9] disabled:text-[#64748B]";

export function MField({ label, hint, children }: { label: string; hint?: React.ReactNode; children: React.ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-[12.5px] font-semibold text-[#475569]">{label}</span>
      {children}
      {hint && <span className="block text-[12px] text-[#64748B]">{hint}</span>}
    </label>
  );
}

/** Tombol eksekusi utama di kaki sheet: lebar penuh, mudah dijangkau ibu jari. */
export function MobilePrimaryButton({ className, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...props}
      className={cn(
        "inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#0F4C3A] px-4 text-[15px] font-semibold text-white transition active:scale-[0.99] active:bg-[#0B3B2D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/40 focus-visible:ring-offset-2 disabled:bg-[#0F4C3A]/40",
        className
      )}
    />
  );
}

/** Aksi sekunder bulat yang melayang di atas tombol utama. */
export function RoundAction({ label, tone = "emerald", className, children, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { label: string; tone?: "emerald" | "amber" }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...props}
      className={cn(
        "inline-flex h-11 w-11 items-center justify-center rounded-full border bg-white shadow-md transition active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/40 disabled:opacity-50",
        tone === "amber" ? "border-[#B45309]/20 text-[#B45309]" : "border-[#0F4C3A]/15 text-[#0F4C3A]",
        className
      )}
    >
      {children}
    </button>
  );
}

/**
 * Bottom sheet mobile: isi bergulir dengan scrollbar tipis dan tepi memudar, `footer` menempel
 * di bawah (sticky), dan `floating` berisi tombol bulat sekunder tepat di atas footer sisi kanan.
 */
export function MobileSheet({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  floating,
  dataSheet,
  footerClassName,
  contentClassName,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  floating?: React.ReactNode;
  dataSheet?: string;
  /** Override padding kaki sheet (mis. jarak safe-area lebih lega). */
  footerClassName?: string;
  /** Tambahan kelas panel (mis. tinggi penuh `h-[92dvh]`). */
  contentClassName?: string;
}) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-[#0F172A]/30 backdrop-blur-[2px] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content
          data-mobile-sheet={dataSheet ?? ""}
          onOpenAutoFocus={(e) => {
            // Jangan langsung memunculkan keyboard HP: fokus ke panel, bukan ke input pertama.
            e.preventDefault();
            (e.currentTarget as HTMLElement).focus();
          }}
          className={cn(
            "fixed inset-x-0 bottom-0 z-50 flex max-h-[90dvh] flex-col rounded-t-[24px] bg-white shadow-[0_-12px_40px_-12px_rgba(15,23,42,0.25)] outline-none duration-300 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:slide-out-to-bottom data-[state=open]:slide-in-from-bottom motion-reduce:animate-none",
            contentClassName
          )}
          style={{ transitionTimingFunction: "cubic-bezier(0.22, 1, 0.36, 1)" }}
        >
          <div aria-hidden className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-[#0F4C3A]/15" />
          <div className="flex shrink-0 items-start justify-between gap-3 px-4 pb-3 pt-3">
            <div className="min-w-0">
              <DialogPrimitive.Title className="font-heading text-[17px] font-bold tracking-[-0.01em] text-[#0F172A]">{title}</DialogPrimitive.Title>
              {description ? (
                <DialogPrimitive.Description className="mt-0.5 text-[12.5px] leading-snug text-[#64748B]">{description}</DialogPrimitive.Description>
              ) : (
                <DialogPrimitive.Description className="sr-only">{title}</DialogPrimitive.Description>
              )}
            </div>
            <DialogPrimitive.Close aria-label="Tutup" className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F8FAF9] text-[#475569] transition active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/30">
              <X className="h-4 w-4" strokeWidth={2} />
            </DialogPrimitive.Close>
          </div>
          <ScrollFadeArea className={cn("min-h-0 flex-1 px-4 pb-4", floating && "pb-16")}>{children}</ScrollFadeArea>
          {footer && (
            <div className={cn("sticky bottom-0 shrink-0 border-t border-[#0F4C3A]/10 bg-white px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3", footerClassName)}>
              {floating && <div className="absolute -top-14 right-4 flex items-center gap-2">{floating}</div>}
              {footer}
            </div>
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

/** Baris sentuh ala daftar mobile: kiri judul + sub-info, kanan nominal/badge + panah. */
export const M_ROW = "flex min-h-[64px] w-full items-center gap-3 px-3.5 py-3 text-left transition-colors active:bg-[#F8FAF9] focus-visible:bg-[#F8FAF9] focus-visible:outline-none";

export const M_BADGE: Record<"emerald" | "amber" | "slate" | "rose", string> = {
  emerald: "bg-[#EEF5F2] text-[#0F4C3A]",
  amber: "bg-[#FEF6E7] text-[#B45309]",
  slate: "bg-[#F1F5F9] text-[#475569]",
  rose: "bg-[#FEF2F2] text-[#B91C1C]",
};

export function MBadge({ tone, children }: { tone: keyof typeof M_BADGE; children: React.ReactNode }) {
  return <span className={cn("inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold", M_BADGE[tone])}>{children}</span>;
}

/** Deret kapsul filter horizontal dengan scrollbar tipis interaktif. */
export function ChipRow({ children, label }: { children: React.ReactNode; label: string }) {
  return (
    <div role="group" aria-label={label} className="kk-thin-scroll -mx-4 flex gap-2 overflow-x-auto scroll-smooth px-4 pb-1.5">
      {children}
    </div>
  );
}

export function Chip({ active, onClick, children, className }: { active: boolean; onClick: () => void; children: React.ReactNode; className?: string }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-full border px-3 text-[12.5px] font-semibold transition-colors active:scale-[0.98]",
        active ? "border-[#0F4C3A] bg-[#0F4C3A] text-white" : "border-[#0F4C3A]/15 bg-white text-[#475569]",
        className
      )}
    >
      {children}
    </button>
  );
}
