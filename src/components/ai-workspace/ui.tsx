"use client";

import * as React from "react";
import * as Menu from "@radix-ui/react-dropdown-menu";
import { Check, Copy } from "lucide-react";
import { cn } from "@/lib/utils";

/** Wadah portal di dalam `.aiw` agar menu & dialog mewarisi token tema. */
export const PortalContext = React.createContext<HTMLElement | null>(null);

export const IconButton = React.forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement> & { label: string }
>(function IconButton({ label, className, ...props }, ref) {
  return (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      title={label}
      className={cn(
        "inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[var(--ai-muted)] transition-colors hover:bg-[var(--ai-hover)] hover:text-[var(--ai-text)] disabled:pointer-events-none disabled:opacity-45 [&_svg]:h-[18px] [&_svg]:w-[18px]",
        className
      )}
      {...props}
    />
  );
});

export function PopMenu({
  trigger,
  children,
  align = "start",
  side = "bottom",
}: {
  trigger: React.ReactNode;
  children: React.ReactNode;
  align?: "start" | "end";
  side?: "top" | "bottom";
}) {
  const container = React.useContext(PortalContext);
  return (
    <Menu.Root>
      <Menu.Trigger asChild>{trigger}</Menu.Trigger>
      <Menu.Portal container={container}>
        <Menu.Content
          align={align}
          side={side}
          sideOffset={8}
          collisionPadding={12}
          className="z-[80] min-w-[220px] max-w-[320px] rounded-[18px] border border-[var(--ai-border)] bg-[var(--ai-pop)] p-1.5 text-[var(--ai-text)] shadow-[var(--ai-shadow)] data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95"
        >
          {children}
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}

const itemClass =
  "flex min-h-[40px] cursor-pointer select-none items-center gap-2.5 rounded-xl px-3 py-2 text-[14px] outline-none data-[highlighted]:bg-[var(--ai-hover)] [&_svg]:h-4 [&_svg]:w-4 [&_svg]:shrink-0";

export function PopItem({ danger, className, ...props }: Menu.DropdownMenuItemProps & { danger?: boolean }) {
  return <Menu.Item className={cn(itemClass, danger && "text-[var(--ai-danger)]", className)} {...props} />;
}

export function PopCheck({ children, ...props }: Menu.DropdownMenuCheckboxItemProps) {
  return (
    <Menu.CheckboxItem className={cn(itemClass, "justify-between")} {...props}>
      {children}
      <Menu.ItemIndicator>
        <Check strokeWidth={2} className="text-[var(--ai-accent)]" />
      </Menu.ItemIndicator>
    </Menu.CheckboxItem>
  );
}

export function PopLabel({ children }: { children: React.ReactNode }) {
  return <Menu.Label className="px-3 pb-1 pt-2 text-[12px] font-medium text-[var(--ai-muted)]">{children}</Menu.Label>;
}

export function useCopy() {
  const [state, setState] = React.useState<"idle" | "ok" | "fail">("idle");
  const timer = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  React.useEffect(() => () => clearTimeout(timer.current), []);
  const copy = React.useCallback(async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setState("ok");
    } catch {
      setState("fail");
    }
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setState("idle"), 1800);
  }, []);
  return { state, copy };
}

export function CopyButton({ getText, label, className }: { getText: () => string; label: string; className?: string }) {
  const { state, copy } = useCopy();
  return (
    <button
      type="button"
      onClick={() => copy(getText())}
      className={cn(
        "inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3 text-[13px] transition-colors [&_svg]:h-4 [&_svg]:w-4",
        className
      )}
    >
      {state === "ok" ? <Check strokeWidth={2} /> : <Copy strokeWidth={1.75} />}
      <span aria-live="polite">{state === "ok" ? "Tersalin" : state === "fail" ? "Gagal menyalin" : label}</span>
    </button>
  );
}
