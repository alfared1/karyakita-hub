import * as React from "react";
import { cn } from "@/lib/utils";

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  pop?: boolean;
}

export function Badge({ className, pop = false, ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[12px] font-medium leading-5 transition-colors",
        pop && "animate-pill-pop",
        className
      )}
      {...props}
    />
  );
}
