import * as React from "react";
import { cn } from "@/lib/utils";

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  pop?: boolean;
  shape?: "capsule" | "square";
}

export function Badge({
  className,
  pop = false,
  shape = "capsule",
  ...props
}: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap border-0 text-[11.5px] font-semibold leading-none tracking-[-0.01em] transition-colors",
        shape === "square" ? "rounded-[8px] px-2.5 py-1.5" : "rounded-full px-3 py-1.5",
        pop && "animate-pill-pop",
        className
      )}
      {...props}
    />
  );
}
