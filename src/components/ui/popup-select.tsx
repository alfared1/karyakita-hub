"use client";

import * as React from "react";
import * as SelectPrimitive from "@radix-ui/react-select";
import { Check, ChevronsUpDown } from "lucide-react";
import { cn } from "@/lib/utils";

export interface PopUpOption {
  value: string;
  label: string;
}

interface PopUpSelectProps {
  value: string;
  onValueChange: (value: string) => void;
  options: PopUpOption[];
  placeholder?: string;
  ariaLabel?: string;
  disabled?: boolean;
  shape?: "capsule" | "roundedRect";
  variant?: "gray" | "tinted" | "field";
  className?: string;
}

/**
 * iOS Pop-up Button (pengganti <select> bawaan browser):
 * Menampilkan daftar opsi eksklusif dalam menu Liquid Glass dan memperbarui label tombol otomatis.
 */
export function PopUpSelect({
  value,
  onValueChange,
  options,
  placeholder = "Pilih opsi",
  ariaLabel,
  disabled = false,
  shape = "capsule",
  variant = "gray",
  className,
}: PopUpSelectProps) {
  const activeOption = options.find((o) => o.value === value);

  const variantClass =
    variant === "tinted"
      ? "bg-[#0F4C3A]/[0.1] text-[#0F4C3A] hover:bg-[#0F4C3A]/[0.15]"
      : variant === "field"
      ? "bg-[#F5F5F7]/90 text-[#1D1D1F] hover:bg-[#F0F0F4] focus:bg-white focus:ring-2 focus:ring-[#0F4C3A]/15"
      : "bg-[#767680]/[0.11] text-[#1D1D1F] hover:bg-[#767680]/[0.17]";

  return (
    <SelectPrimitive.Root value={value} onValueChange={onValueChange} disabled={disabled}>
      <SelectPrimitive.Trigger
        aria-label={ariaLabel}
        className={cn(
          "inline-flex items-center justify-between gap-2 whitespace-nowrap text-[13.5px] font-medium transition-all focus:outline-none disabled:cursor-not-allowed disabled:opacity-55 active:scale-[0.98]",
          shape === "capsule"
            ? "min-h-[44px] sm:min-h-0 sm:h-9 rounded-full px-3.5"
            : "h-11 w-full rounded-[12px] px-3.5",
          variantClass,
          className
        )}
      >
        {/* Label kiri (terpotong rapi bila sempit), chevron menempel di sisi kanan saat tombol melebar */}
        <span className="min-w-0 flex-1 truncate text-left">
          <SelectPrimitive.Value placeholder={placeholder}>
            <span className="truncate">{activeOption?.label ?? placeholder}</span>
          </SelectPrimitive.Value>
        </span>
        <SelectPrimitive.Icon asChild>
          <ChevronsUpDown
            className="h-3.5 w-3.5 shrink-0 opacity-65"
            strokeWidth={1.75}
          />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>

      <SelectPrimitive.Portal>
        <SelectPrimitive.Content
          position="popper"
          sideOffset={6}
          className="ios-liquid-glass z-[60] max-h-72 min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-[16px] p-1.5 shadow-xl data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95"
        >
          <SelectPrimitive.Viewport className="space-y-0.5">
            {options.map((opt) => (
              <SelectPrimitive.Item
                key={opt.value}
                value={opt.value}
                className="relative flex cursor-pointer select-none items-center justify-between gap-3 rounded-[10px] py-2 pl-3 pr-8 text-[13.5px] font-medium text-[#1D1D1F] outline-none transition-colors data-[highlighted]:bg-[#0F4C3A]/[0.1] data-[highlighted]:text-[#0F4C3A] data-[state=checked]:font-semibold"
              >
                <SelectPrimitive.ItemText>{opt.label}</SelectPrimitive.ItemText>
                <SelectPrimitive.ItemIndicator className="absolute right-2.5 flex items-center justify-center text-[#0F4C3A]">
                  <Check className="h-3.5 w-3.5" strokeWidth={2.25} />
                </SelectPrimitive.ItemIndicator>
              </SelectPrimitive.Item>
            ))}
          </SelectPrimitive.Viewport>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}
