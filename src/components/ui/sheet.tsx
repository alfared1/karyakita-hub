"use client";

import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

interface SlideOverSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  /** Tambahan kelas panel (mis. lebar `max-w-4xl`). */
  className?: string;
  dataSheet?: string;
}

export function SlideOverSheet({
  open,
  onOpenChange,
  title,
  subtitle,
  children,
  footer,
  className,
  dataSheet,
}: SlideOverSheetProps) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/20 backdrop-blur-[2px] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content
          className={cn(
            "slide-over-panel fixed inset-y-0 right-0 z-50 flex h-full w-full max-w-[480px] flex-col border-l border-black/[0.08] bg-white shadow-sheet focus:outline-none",
            "data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:slide-out-to-right data-[state=open]:slide-in-from-right duration-300",
            className
          )}
          data-slide-sheet={dataSheet}
          style={{ transitionTimingFunction: "cubic-bezier(0.22, 1, 0.36, 1)" }}
        >
          <div className="flex items-start justify-between gap-3 border-b border-black/[0.06] px-6 py-5">
            <div className="min-w-0">
              <DialogPrimitive.Title className="font-heading text-[18px] font-semibold tracking-[-0.02em] text-[#1D1D1F]">
                {title}
              </DialogPrimitive.Title>
              {subtitle && (
                <DialogPrimitive.Description className="mt-1 text-[13px] text-[#6E6E73]">
                  {subtitle}
                </DialogPrimitive.Description>
              )}
            </div>
            <DialogPrimitive.Close
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#F5F5F7] text-[#6E6E73] transition-all hover:bg-black/[0.08] hover:text-[#1D1D1F] active:scale-[0.94]"
              aria-label="Tutup panel"
            >
              <X className="h-4 w-4" strokeWidth={1.75} />
            </DialogPrimitive.Close>
          </div>

          <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>

          {footer && (
            <div className="border-t border-black/[0.06] bg-[#FAFAFB] px-6 py-4">
              {footer}
            </div>
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
