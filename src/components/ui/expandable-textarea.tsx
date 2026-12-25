"use client";

import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Maximize2, Minimize2 } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Kolom teks panjang bersama untuk seluruh Hub:
 * - tumbuh otomatis mengikuti isi (tanpa scrollbar sempit di dalam kotak),
 * - tombol "Perluas" membuka Mode Fokus Menulis (desktop max-w-3xl, HP sheet 90dvh),
 * - Esc hanya keluar dari Mode Fokus, tidak menutup modal induk (lapisan Radix bertumpuk).
 * Atribut lain (data-*, aria-*, name, required) diteruskan ke <textarea> utama.
 */
export interface ExpandableTextareaProps
  extends Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, "value" | "onChange" | "children" | "className"> {
  id: string;
  value: string;
  onValueChange: (value: string) => void;
  label: React.ReactNode;
  /** Judul Mode Fokus bila label bukan teks biasa. */
  focusTitle?: string;
  helper?: React.ReactNode;
  /** Penghitung karakter; default tampil bila maxLength diisi. */
  showCount?: boolean;
  /** Tinggi minimum (kelas Tailwind). Default lega: 120px di HP, 150px di desktop. */
  minHeightClassName?: string;
  className?: string;
  labelClassName?: string;
  textareaClassName?: string;
  /** Sembunyikan tombol Perluas (mis. kolom sangat pendek). */
  hideExpand?: boolean;
}

const BASE =
  "block w-full resize-none overflow-hidden rounded-2xl border border-[#0F4C3A]/15 bg-white px-4 py-3 text-base leading-relaxed text-[#0F172A] outline-none transition placeholder:text-[#94A3B8] focus:border-[#0F4C3A]/40 focus:ring-2 focus:ring-[#0F4C3A]/15 read-only:cursor-default read-only:bg-[#F8FAF9] read-only:focus:ring-0 disabled:cursor-not-allowed disabled:opacity-60 md:text-sm dark:border-white/10 dark:bg-white/[0.04] dark:text-white dark:placeholder:text-white/35 dark:read-only:bg-white/[0.03]";
const LABEL = "text-[12.5px] font-semibold text-[#334155] dark:text-white/70";

function useAutoGrow(ref: React.RefObject<HTMLTextAreaElement | null>, deps: unknown[]) {
  const grow = React.useCallback(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [ref]);
  React.useLayoutEffect(grow, [grow, ...deps]);
  React.useEffect(() => {
    // Panel/sheet induk sering masuk dengan animasi transform; ukur ulang setelah tampil & saat lebar berubah.
    const t = window.setTimeout(grow, 80);
    const el = ref.current;
    const ro = el && typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => grow()) : null;
    if (el && ro) ro.observe(el.parentElement ?? el);
    return () => {
      window.clearTimeout(t);
      ro?.disconnect();
    };
  }, [grow, ref]);
}

export const ExpandableTextarea = React.forwardRef<HTMLTextAreaElement, ExpandableTextareaProps>(function ExpandableTextarea(
  {
    id,
    value,
    onValueChange,
    label,
    focusTitle,
    helper,
    showCount,
    minHeightClassName = "min-h-[120px] md:min-h-[150px]",
    className,
    labelClassName,
    textareaClassName,
    hideExpand,
    maxLength,
    readOnly,
    disabled,
    placeholder,
    ...rest
  },
  forwardedRef
) {
  const innerRef = React.useRef<HTMLTextAreaElement | null>(null);
  const focusRef = React.useRef<HTMLTextAreaElement | null>(null);
  const [focus, setFocus] = React.useState(false);
  useAutoGrow(innerRef, [value, focus]);

  const setRefs = (el: HTMLTextAreaElement | null) => {
    innerRef.current = el;
    if (typeof forwardedRef === "function") forwardedRef(el);
    else if (forwardedRef) forwardedRef.current = el;
  };

  const count = showCount ?? Boolean(maxLength);
  const editable = !readOnly && !disabled;
  const title = focusTitle ?? (typeof label === "string" ? label : "Mode Fokus Menulis");
  const nearLimit = !!maxLength && value.length > maxLength * 0.95;

  const counter = count && maxLength ? (
    <span className={cn("shrink-0 tabular-nums", nearLimit && "font-semibold text-[#B45309]")} data-expand-count="">
      {value.length.toLocaleString("id-ID")}/{maxLength.toLocaleString("id-ID")}
    </span>
  ) : null;

  return (
    <div className={cn("min-w-0", className)} data-expandable-textarea="">
      <div className="mb-1.5 flex min-h-8 items-center justify-between gap-2">
        <label htmlFor={id} className={cn(LABEL, labelClassName)}>
          {label}
        </label>
        {editable && !hideExpand && (
          <button
            type="button"
            onClick={() => setFocus(true)}
            aria-haspopup="dialog"
            aria-label={`Perluas: ${title}`}
            data-expand-open=""
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-[12.5px] font-medium text-[#0F4C3A] transition-colors hover:bg-[#0F4C3A]/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/30 dark:text-[#34D399] dark:hover:bg-white/[0.06]"
          >
            <Maximize2 className="h-3.5 w-3.5" strokeWidth={2} /> Perluas
          </button>
        )}
      </div>
      <textarea
        {...rest}
        ref={setRefs}
        id={id}
        value={value}
        rows={3}
        maxLength={maxLength}
        readOnly={readOnly}
        disabled={disabled}
        placeholder={placeholder}
        onChange={(e) => onValueChange(e.target.value)}
        className={cn(BASE, minHeightClassName, textareaClassName)}
      />
      {(helper || counter) && (
        <div className="mt-1.5 flex items-start justify-between gap-3 text-[12px] leading-snug text-[#64748B] dark:text-white/50">
          <span className="min-w-0">{helper}</span>
          {counter}
        </div>
      )}

      <DialogPrimitive.Root open={focus} onOpenChange={setFocus}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-[80] bg-[#0F172A]/40 backdrop-blur-[2px] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
          <DialogPrimitive.Content
            data-expand-focus=""
            onOpenAutoFocus={(e) => {
              e.preventDefault();
              const el = focusRef.current;
              if (!el) return;
              el.focus({ preventScroll: true });
              el.setSelectionRange(el.value.length, el.value.length);
            }}
            onCloseAutoFocus={(e) => {
              e.preventDefault();
              innerRef.current?.focus({ preventScroll: true });
            }}
            className={cn(
              "fixed z-[80] flex flex-col overflow-hidden bg-white outline-none dark:bg-[#0C1714]",
              "inset-x-0 bottom-0 h-[90dvh] rounded-t-3xl shadow-[0_-12px_40px_-12px_rgba(15,23,42,0.3)]",
              "md:inset-x-auto md:bottom-auto md:left-1/2 md:top-1/2 md:h-[min(82vh,760px)] md:w-[calc(100%-2rem)] md:max-w-3xl md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-3xl md:border md:border-black/[0.06] md:shadow-2xl",
              "duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 motion-reduce:animate-none"
            )}
          >
            <div aria-hidden className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-[#0F4C3A]/15 md:hidden dark:bg-white/20" />
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#0F4C3A]/10 px-4 py-3 md:px-6 md:py-4 dark:border-white/10">
              <div className="min-w-0">
                <DialogPrimitive.Title className="truncate font-heading text-[16px] font-bold tracking-[-0.01em] text-[#0F172A] md:text-[17px] dark:text-white">
                  {title}
                </DialogPrimitive.Title>
                <DialogPrimitive.Description className="mt-0.5 text-[12px] text-[#64748B] dark:text-white/55">
                  Mode Fokus Menulis · tekan Esc untuk kembali
                </DialogPrimitive.Description>
              </div>
              <DialogPrimitive.Close
                className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-2xl bg-[#0F4C3A] px-3.5 text-[13px] font-semibold text-white transition hover:bg-[#15634D] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/40"
                data-expand-close=""
              >
                <Minimize2 className="h-3.5 w-3.5" strokeWidth={2} />
                <span className="hidden sm:inline">Selesai Menulis / Perkecil</span>
                <span className="sm:hidden">Selesai</span>
              </DialogPrimitive.Close>
            </div>
            <div className="min-h-0 flex-1 p-4 md:p-6">
              <textarea
                ref={focusRef}
                aria-label={title}
                value={value}
                maxLength={maxLength}
                placeholder={placeholder}
                onChange={(e) => onValueChange(e.target.value)}
                className="kk-thin-scroll h-full w-full resize-none rounded-2xl border border-[#0F4C3A]/15 bg-[#F8FAF9] px-4 py-3.5 text-base leading-relaxed text-[#0F172A] outline-none placeholder:text-[#94A3B8] focus:border-[#0F4C3A]/40 focus:bg-white focus:ring-2 focus:ring-[#0F4C3A]/15 md:px-5 md:text-[15px] dark:border-white/10 dark:bg-white/[0.04] dark:text-white"
                data-expand-focus-input=""
              />
            </div>
            <div className="flex shrink-0 items-center justify-between gap-3 border-t border-[#0F4C3A]/10 px-4 pb-[calc(env(safe-area-inset-bottom)+12px)] pt-3 text-[12px] text-[#64748B] md:px-6 md:pb-4 dark:border-white/10 dark:text-white/50">
              <span>Mendukung paragraf dan poin berbaris baru</span>
              {counter}
            </div>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </div>
  );
});

/** Gaya tampilan baca-saja untuk teks panjang: paragraf & poin tampil utuh. */
export const LONG_TEXT_READ = "whitespace-pre-line break-words leading-relaxed";
