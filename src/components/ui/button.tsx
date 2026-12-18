import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

/**
 * Gaya Tombol UI (iOS HIG Button Styles):
 * - filled / default : Bordered Prominent (aksi utama penuh kontras)
 * - tinted / secondary: Bordered / Tinted (latar tint & batas tipis)
 * - bordered / outline: Bordered netral (permukaan putih berbingkai halus)
 * - glass            : Liquid Glass (efek kaca transparan di atas latar/aurora)
 * - plain / ghost    : Borderless / Plain (tanpa bingkai untuk Cancel/Lewati)
 * - destructive      : Destructive (peran merah untuk Hapus / Tolak / Keluar)
 * - size="icon"      : Icon / Symbol Button (bulat ringkas untuk toolbar)
 */
const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap text-[14px] font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/35 disabled:pointer-events-none disabled:opacity-50 active:scale-[0.96]",
  {
    variants: {
      variant: {
        // iOS Bordered Prominent / Filled
        default:
          "rounded-full bg-[#0F4C3A] text-white shadow-[0_2px_8px_rgba(15,76,58,0.22),inset_0_1px_0_rgba(255,255,255,0.16)] hover:bg-[#0B3B2D]",
        filled:
          "rounded-full bg-[#0F4C3A] text-white shadow-[0_2px_8px_rgba(15,76,58,0.22),inset_0_1px_0_rgba(255,255,255,0.16)] hover:bg-[#0B3B2D]",

        // iOS Bordered / Tinted
        secondary:
          "rounded-full border border-[#0F4C3A]/15 bg-[#0F4C3A]/[0.09] text-[#0F4C3A] hover:bg-[#0F4C3A]/[0.15]",
        tinted:
          "rounded-full border border-[#0F4C3A]/15 bg-[#0F4C3A]/[0.09] text-[#0F4C3A] hover:bg-[#0F4C3A]/[0.15]",

        // iOS Bordered Netral
        outline:
          "rounded-full border border-black/[0.1] bg-white/95 text-[#1D1D1F] shadow-[0_1px_2px_rgba(0,0,0,0.03)] hover:bg-[#F5F5F7]",
        bordered:
          "rounded-full border border-black/[0.1] bg-white/95 text-[#1D1D1F] shadow-[0_1px_2px_rgba(0,0,0,0.03)] hover:bg-[#F5F5F7]",

        // iOS Liquid Glass
        glass:
          "rounded-full border border-white/80 bg-white/65 text-[#1D1D1F] backdrop-blur-xl shadow-[0_2px_12px_rgba(0,0,0,0.06),inset_0_1px_0_rgba(255,255,255,0.9)] hover:bg-white/85",

        // iOS Borderless / Plain
        ghost:
          "rounded-full bg-transparent text-[#6E6E73] hover:bg-black/[0.045] hover:text-[#1D1D1F]",
        plain:
          "rounded-full bg-transparent text-[#0F4C3A] hover:bg-[#0F4C3A]/[0.07]",

        // iOS Amber Tinted
        amber:
          "rounded-full border border-[#F59E0B]/25 bg-[#FEF3C7]/85 text-[#B45309] hover:bg-[#FDE68A]/90",

        // iOS Destructive
        destructive:
          "rounded-full border border-rose-500/20 bg-rose-500/[0.09] text-rose-600 hover:bg-rose-600 hover:text-white hover:border-rose-600",
      },
      size: {
        default: "h-10 px-5 py-2",
        sm: "h-9 px-3.5 text-[13px]",
        lg: "h-11 px-6 text-[15px]",
        icon: "h-9 w-9 shrink-0 rounded-full p-0",
        "icon-sm": "h-8 w-8 shrink-0 rounded-full p-0",
      },
    },
    defaultVariants: {
      variant: "filled",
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
