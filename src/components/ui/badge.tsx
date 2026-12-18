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
        "inline-flex items-center gap-1.5 border-0 px-2.5 py-0.5 text-[12px] font-medium leading-5 transition-colors",
        shape === "square" ? "rounded-[8px]" : "rounded-full",
        pop && "animate-pill-pop",
        className
      )}
      {...props}
    />
  );
}
