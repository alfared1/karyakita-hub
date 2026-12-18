import * as React from "react";
import { cn } from "@/lib/utils";

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, type, ...props }, ref) => {
  return (
    <input
      type={type}
      className={cn(
        "flex h-11 w-full rounded-[12px] border border-transparent bg-[#F5F5F7]/90 px-3.5 py-2 text-[14px] text-[#1D1D1F] placeholder:text-[#6E6E73]/75 transition-all focus-visible:border-[#0F4C3A]/35 focus-visible:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/15 disabled:cursor-not-allowed disabled:opacity-60",
        className
      )}
      ref={ref}
      {...props}
    />
  );
});
Input.displayName = "Input";
