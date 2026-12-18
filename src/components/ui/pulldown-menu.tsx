"use client";

import * as React from "react";
import * as DropdownMenuPrimitive from "@radix-ui/react-dropdown-menu";
import { cn } from "@/lib/utils";

export interface PullDownAction {
  label: string;
  icon?: React.ReactNode;
  onSelect: () => void;
  destructive?: boolean;
  separatorBefore?: boolean;
}

interface PullDownMenuProps {
  trigger: React.ReactNode;
  items: PullDownAction[];
  align?: "start" | "center" | "end";
  side?: "top" | "bottom";
}

/**
 * iOS Pull-down Button:
 * Memunculkan daftar menu perintah terkait dalam permukaan Liquid Glass.
 */
export function PullDownMenu({
  trigger,
  items,
  align = "end",
  side = "bottom",
}: PullDownMenuProps) {
  return (
    <DropdownMenuPrimitive.Root>
      <DropdownMenuPrimitive.Trigger asChild>{trigger}</DropdownMenuPrimitive.Trigger>
      <DropdownMenuPrimitive.Portal>
        <DropdownMenuPrimitive.Content
          align={align}
          side={side}
          sideOffset={8}
          className="ios-liquid-glass z-[60] min-w-[210px] overflow-hidden rounded-[16px] p-1.5 shadow-xl data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95"
        >
          {items.map((item, idx) => (
            <React.Fragment key={item.label}>
              {item.separatorBefore && idx > 0 && (
                <DropdownMenuPrimitive.Separator className="my-1 h-px bg-black/[0.07]" />
              )}
              <DropdownMenuPrimitive.Item
                onSelect={item.onSelect}
                className={cn(
                  "flex cursor-pointer select-none items-center gap-2.5 rounded-[10px] px-3 py-2 text-[13.5px] font-medium outline-none transition-colors",
                  item.destructive
                    ? "text-rose-600 data-[highlighted]:bg-rose-500/[0.12] data-[highlighted]:text-rose-700"
                    : "text-[#1D1D1F] data-[highlighted]:bg-[#0F4C3A]/[0.1] data-[highlighted]:text-[#0F4C3A]"
                )}
              >
                {item.icon && <span className="shrink-0">{item.icon}</span>}
                <span>{item.label}</span>
              </DropdownMenuPrimitive.Item>
            </React.Fragment>
          ))}
        </DropdownMenuPrimitive.Content>
      </DropdownMenuPrimitive.Portal>
    </DropdownMenuPrimitive.Root>
  );
}
