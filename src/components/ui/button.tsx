import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

/**
 * Gaya & Bentuk Tombol iOS 26/27 (UIKit / SwiftUI + Apple HIG):
 * - Shapes: capsule | roundedRect | circular | square
 * - Styles: filled | tinted | gray | plain | liquidGlass | amber | destructive
 *   (dengan alias kompatibilitas: default->filled, secondary->tinted, outline->gray, ghost->plain, glass->liquidGlass)
 */
const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap text-[14px] font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/35 disabled:pointer-events-none disabled:opacity-50 active:scale-[0.96]",
  {
    variants: {
      variant: {
        // Filled (Primary CTA)
        filled:
          "bg-[#0F4C3A] text-white shadow-[0_2px_10px_rgba(15,76,58,0.22),inset_0_1px_0_rgba(255,255,255,0.16)] hover:bg-[#0B3B2D]",
        default:
          "bg-[#0F4C3A] text-white shadow-[0_2px_10px_rgba(15,76,58,0.22),inset_0_1px_0_rgba(255,255,255,0.16)] hover:bg-[#0B3B2D]",

        // Tinted (Latar transparan diwarnai aksen tipis, tanpa border kasar)
        tinted:
          "bg-[#0F4C3A]/[0.11] text-[#0F4C3A] hover:bg-[#0F4C3A]/[0.17]",
        secondary:
          "bg-[#0F4C3A]/[0.11] text-[#0F4C3A] hover:bg-[#0F4C3A]/[0.17]",

        // Gray (Latar abu-abu netral lembut khas iOS)
        gray:
          "bg-[#767680]/[0.12] text-[#1D1D1F] hover:bg-[#767680]/[0.18]",
        outline:
          "bg-[#767680]/[0.11] text-[#1D1D1F] hover:bg-[#767680]/[0.17]",
        bordered:
          "border border-black/[0.08] bg-white/95 text-[#1D1D1F] shadow-[0_1px_2px_rgba(0,0,0,0.03)] hover:bg-[#F5F5F7]",

        // Liquid Glass (iOS 26 & 27 Material Kaca Dinamis)
        liquidGlass:
          "ios-liquid-glass text-[#1D1D1F] hover:bg-white/85",
        glass:
          "ios-liquid-glass text-[#1D1D1F] hover:bg-white/85",

        // Plain / Borderless
        plain:
          "bg-transparent text-[#0F4C3A] hover:bg-[#0F4C3A]/[0.07]",
        ghost:
          "bg-transparent text-[#6E6E73] hover:bg-[#767680]/[0.1] hover:text-[#1D1D1F]",

        // Amber Tinted
        amber:
          "bg-[#F59E0B]/[0.15] text-[#B45309] hover:bg-[#F59E0B]/[0.24]",

        // Destructive
        destructive:
          "bg-rose-500/[0.11] text-rose-600 hover:bg-rose-600 hover:text-white",
      },
      shape: {
        capsule: "rounded-full",
        roundedRect: "rounded-[12px]",
        circular: "rounded-full",
        square: "rounded-[10px]",
      },
      size: {
        default: "min-h-[44px] sm:min-h-0 sm:h-10 px-5 py-2",
        sm: "min-h-[44px] sm:min-h-0 sm:h-9 px-3.5 text-[13px]",
        lg: "h-11 px-6 text-[15px]",
        icon: "h-11 w-11 sm:h-9 sm:w-9 shrink-0 p-0",
        "icon-sm": "h-9 w-9 sm:h-8 sm:w-8 shrink-0 p-0",
      },
    },
    defaultVariants: {
      variant: "filled",
      shape: "capsule",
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
  ({ className, variant, shape, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        className={cn(buttonVariants({ variant, shape, size, className }))}
        ref={ref}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";

export { Button, buttonVariants };
