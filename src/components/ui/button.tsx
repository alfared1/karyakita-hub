import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-[14px] font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/35 disabled:pointer-events-none disabled:opacity-50 active:scale-[0.975]",
  {
    variants: {
      variant: {
        default: "bg-[#0F4C3A] text-white hover:bg-[#0B3B2D] shadow-sm",
        secondary: "bg-[#EEF5F2] text-[#0F4C3A] hover:bg-[#E1EFE9]",
        outline:
          "border border-black/[0.09] bg-white text-[#1D1D1F] hover:bg-[#F5F5F7]",
        ghost: "text-[#6E6E73] hover:bg-black/[0.04] hover:text-[#1D1D1F]",
        amber: "bg-[#FEF3C7] text-[#B45309] hover:bg-[#FDE68A]",
        destructive: "bg-rose-600 text-white hover:bg-rose-700",
      },
      size: {
        default: "h-10 px-4 py-2",
        sm: "h-8.5 rounded-lg px-3 text-[13px]",
        lg: "h-11 rounded-xl px-5 text-[15px]",
        icon: "h-9 w-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";

export { Button, buttonVariants };
