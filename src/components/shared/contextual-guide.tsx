"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Lightbulb, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface ContextualEmptyGuideProps {
  icon: React.ReactNode;
  badgeLabel?: string;
  title: string;
  description: string;
  steps?: string[];
  actionLabel?: string;
  onAction?: () => void;
  actionHref?: string;
  className?: string;
}

/**
 * Kartu panduan kontekstual untuk kondisi halaman/daftar yang masih kosong.
 */
export function ContextualEmptyGuide({
  icon,
  badgeLabel = "Panduan Kontekstual",
  title,
  description,
  steps,
  actionLabel,
  onAction,
  actionHref,
  className,
}: ContextualEmptyGuideProps) {
  return (
    <div
      className={cn(
        "rounded-[18px] border border-black/[0.06] bg-gradient-to-br from-[#EEF5F2]/65 via-white to-[#FEF3C7]/35 p-6 text-left",
        className
      )}
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3.5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#EEF5F2] text-[#0F4C3A] ring-1 ring-inset ring-[#0F4C3A]/15">
            {icon}
          </span>
          <div className="space-y-1.5">
            <Badge
              shape="square"
              className="bg-[#EEF5F2] text-[#0F4C3A] ring-1 ring-inset ring-[#0F4C3A]/20 text-[11px]"
            >
              {badgeLabel}
            </Badge>
            <h4 className="font-heading text-[16px] font-semibold text-[#1D1D1F]">
              {title}
            </h4>
            <p className="max-w-xl text-[13.5px] leading-relaxed text-[#6E6E73]">
              {description}
            </p>
          </div>
        </div>

        {actionLabel && (onAction || actionHref) && (
          <div className="shrink-0 max-sm:w-full" data-guide-action="">
            {actionHref ? (
              <Button asChild variant="filled" shape="capsule" size="sm" className="max-sm:h-11 max-sm:w-full max-sm:justify-center max-sm:rounded-2xl max-sm:text-sm">
                <Link href={actionHref}>
                  {actionLabel}
                  <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
                </Link>
              </Button>
            ) : (
              <Button type="button" variant="filled" shape="capsule" size="sm" onClick={onAction} className="max-sm:h-11 max-sm:w-full max-sm:justify-center max-sm:rounded-2xl max-sm:text-sm">
                {actionLabel}
                <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
              </Button>
            )}
          </div>
        )}
      </div>

      {steps && steps.length > 0 && (
        <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          {steps.map((stepText, idx) => (
            <div
              key={stepText}
              className="flex items-start gap-2.5 rounded-2xl border border-black/[0.05] bg-white/85 px-3.5 py-2.5"
            >
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0F4C3A] text-[11px] font-semibold text-white tabular-nums">
                {idx + 1}
              </span>
              <span className="text-[12.5px] leading-snug text-[#1D1D1F]">{stepText}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

interface ContextualTipBannerProps {
  tipId: string;
  tone?: "emerald" | "amber" | "slate";
  icon?: React.ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  actionHref?: string;
  onAction?: () => void;
  dismissible?: boolean;
  className?: string;
}

const TONE_MAP = {
  emerald: {
    wrap: "border-[#0F4C3A]/15 bg-[#EEF5F2]/80",
    icon: "bg-white text-[#0F4C3A] ring-1 ring-inset ring-[#0F4C3A]/15",
    title: "text-[#0F4C3A]",
  },
  amber: {
    wrap: "border-[#B45309]/20 bg-[#FEF3C7]/75",
    icon: "bg-white text-[#B45309] ring-1 ring-inset ring-[#B45309]/20",
    title: "text-[#B45309]",
  },
  slate: {
    wrap: "border-[#475569]/15 bg-[#F8FAF9]",
    icon: "bg-white text-[#475569] ring-1 ring-inset ring-[#475569]/15",
    title: "text-[#0F172A]",
  },
} as const;

/**
 * Bantuan kontekstual non-mengganggu yang muncul otomatis saat kondisi tertentu terpenuhi.
 */
export function ContextualTipBanner({
  tipId,
  tone = "emerald",
  icon,
  title,
  description,
  actionLabel,
  actionHref,
  onAction,
  dismissible = true,
  className,
}: ContextualTipBannerProps) {
  const storageKey = `karyakita:contextual-tip:${tipId}`;
  const [mounted, setMounted] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    setMounted(true);
    if (!dismissible) return;
    try {
      if (window.localStorage.getItem(storageKey) === "1") {
        setDismissed(true);
      }
    } catch {
      // Abaikan bila localStorage tidak tersedia
    }
  }, [dismissible, storageKey]);

  function handleDismiss() {
    setDismissed(true);
    try {
      window.localStorage.setItem(storageKey, "1");
    } catch {
      // Abaikan bila localStorage tidak tersedia
    }
  }

  if (dismissible && (!mounted || dismissed)) {
    return null;
  }

  const palette = TONE_MAP[tone];

  return (
    <div
      className={cn(
        "flex flex-col gap-3 rounded-2xl border px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between",
        palette.wrap,
        className
      )}
    >
      <div className="flex items-start gap-3">
        <span
          className={cn(
            "flex h-8 w-8 shrink-0 items-center justify-center rounded-xl",
            palette.icon
          )}
        >
          {icon ?? <Lightbulb className="h-4 w-4" strokeWidth={1.75} />}
        </span>
        <div className="min-w-0">
          <p className={cn("text-[13px] font-semibold leading-snug", palette.title)}>
            {title}
          </p>
          <p className="mt-0.5 text-[12.5px] leading-relaxed text-[#1D1D1F]/80">
            {description}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
        {actionLabel && actionHref && (
          <Button asChild size="sm" variant="tinted" shape="capsule">
            <Link href={actionHref}>{actionLabel}</Link>
          </Button>
        )}
        {actionLabel && onAction && !actionHref && (
          <Button type="button" size="sm" variant="tinted" shape="capsule" onClick={onAction}>
            {actionLabel}
          </Button>
        )}
        {dismissible && (
          <Button
            type="button"
            variant="plain"
            size="icon"
            shape="circular"
            aria-label="Tutup panduan kontekstual"
            onClick={handleDismiss}
            className="h-8 w-8 min-h-[36px] min-w-[36px] text-[#6E6E73] hover:bg-black/[0.06] hover:text-[#1D1D1F]"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </Button>
        )}
      </div>
    </div>
  );
}
