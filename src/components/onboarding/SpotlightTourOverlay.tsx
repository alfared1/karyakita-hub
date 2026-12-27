"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, ArrowRight, Check, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { TourStep } from "@/config/page-guides";

const MOBILE_MQ = "(max-width: 767px)";
const PAD = 6;
const CARD_W = 340;

/** Elemen sasaran pertama yang benar-benar terlihat (bukan display:none / ukuran nol / breakpoint lain). */
function findTarget(key: string): HTMLElement | null {
  const els = document.querySelectorAll<HTMLElement>(`[data-tour="${CSS.escape(key)}"]`);
  for (const el of els) {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === "hidden" || cs.display === "none" || Number(cs.opacity) === 0) continue;
    return el;
  }
  return null;
}

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Tur sorotan on-demand (3–5 langkah). Desktop: kartu popover adaptif di dekat sasaran.
 * Ponsel (< 768px): kartu menempel di bawah layar. Langkah tanpa elemen sasaran dilewati otomatis.
 */
export function SpotlightTourOverlay({
  steps,
  pageTitle,
  onClose,
}: {
  steps: TourStep[];
  pageTitle: string;
  onClose: (reason: "done" | "skip" | "empty") => void;
}) {
  const [avail, setAvail] = useState<number[] | null>(null);
  const [pos, setPos] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [mobile, setMobile] = useState(false);
  const [cardH, setCardH] = useState(220);
  const cardRef = useRef<HTMLDivElement>(null);
  const primaryRef = useRef<HTMLButtonElement>(null);
  const targetRef = useRef<HTMLElement | null>(null);
  const closedRef = useRef(false);

  const close = useCallback(
    (reason: "done" | "skip" | "empty") => {
      if (closedRef.current) return;
      closedRef.current = true;
      onClose(reason);
    },
    [onClose]
  );

  // Daftar langkah yang sasarannya ada saat tur dimulai.
  useEffect(() => {
    const mq = window.matchMedia(MOBILE_MQ);
    setMobile(mq.matches);
    const sync = () => setMobile(mq.matches);
    mq.addEventListener("change", sync);
    const list = steps.map((s, i) => (findTarget(s.target) ? i : -1)).filter((i) => i >= 0);
    if (list.length === 0) close("empty");
    else setAvail(list);
    return () => mq.removeEventListener("change", sync);
  }, [steps, close]);

  const step = avail ? steps[avail[pos]] : null;

  const measure = useCallback(() => {
    const el = targetRef.current;
    if (!el || !el.isConnected) return;
    setRect(el.getBoundingClientRect());
    if (cardRef.current) setCardH(cardRef.current.offsetHeight);
  }, []);

  // Ganti langkah: cari sasaran, gulir ke area pandang yang tidak tertutup kartu/top bar, lalu ukur.
  useLayoutEffect(() => {
    if (!avail || !step) return;
    const el = findTarget(step.target);
    if (!el) {
      // Sasaran hilang di tengah tur (mis. data berubah) → lompat ke langkah berikutnya yang ada.
      const next = avail.findIndex((idx, i) => i > pos && findTarget(steps[idx].target));
      if (next >= 0) setPos(next);
      else close("done");
      return;
    }
    targetRef.current = el;
    const isMobile = window.matchMedia(MOBILE_MQ).matches;
    el.scrollIntoView({ block: "nearest", inline: "nearest" });
    const r = el.getBoundingClientRect();
    const topInset = isMobile ? 84 : 76;
    const bottomInset = isMobile ? (cardRef.current?.offsetHeight ?? 220) + 28 : 24;
    const room = window.innerHeight - topInset - bottomInset;
    const desired = r.height <= room ? topInset + (room - r.height) / 2 : topInset;
    window.scrollTo({ top: Math.max(0, window.scrollY + r.top - desired), behavior: reducedMotion() ? "auto" : "smooth" });
    setRect(el.getBoundingClientRect());
    const t = window.setTimeout(measure, reducedMotion() ? 0 : 380);
    return () => window.clearTimeout(t);
  }, [avail, pos, step, steps, close, measure]);

  // Lacak posisi sasaran saat scroll/resize/perubahan ukuran.
  useEffect(() => {
    if (!step) return;
    let raf = 0;
    const onChange = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(measure);
    };
    const ro = new ResizeObserver(onChange);
    if (targetRef.current) ro.observe(targetRef.current);
    if (cardRef.current) ro.observe(cardRef.current);
    window.addEventListener("scroll", onChange, { passive: true, capture: true });
    window.addEventListener("resize", onChange);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("scroll", onChange, { capture: true });
      window.removeEventListener("resize", onChange);
    };
  }, [step, measure]);

  const total = avail?.length ?? 0;
  const isLast = pos >= total - 1;
  const next = useCallback(() => (isLast ? close("done") : setPos((p) => p + 1)), [isLast, close]);
  const back = useCallback(() => setPos((p) => Math.max(0, p - 1)), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        close("skip");
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        next();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        back();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close, next, back]);

  useEffect(() => {
    primaryRef.current?.focus({ preventScroll: true });
  }, [pos, avail]);

  if (!avail || !step || typeof document === "undefined") return null;

  // Posisi kartu desktop: di bawah sasaran → di atas → di samping → tengah bawah.
  let cardStyle: React.CSSProperties | undefined;
  if (!mobile && rect) {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const left = Math.min(Math.max(12, rect.left + rect.width / 2 - CARD_W / 2), vw - CARD_W - 12);
    if (rect.bottom + 14 + cardH <= vh - 12) cardStyle = { top: rect.bottom + PAD + 10, left };
    else if (rect.top - 14 - cardH >= 12) cardStyle = { top: rect.top - PAD - 10 - cardH, left };
    else if (rect.right + 16 + CARD_W <= vw - 12) cardStyle = { top: Math.min(Math.max(12, rect.top), vh - cardH - 12), left: rect.right + 16 };
    else if (rect.left - 16 - CARD_W >= 12) cardStyle = { top: Math.min(Math.max(12, rect.top), vh - cardH - 12), left: rect.left - 16 - CARD_W };
    else cardStyle = { bottom: 24, left: Math.max(12, vw / 2 - CARD_W / 2) };
  }

  // Ponsel: kartu menempel di bawah; bila sasaran tak bisa digulir keluar dari area kartu
  // (mis. footer/tab di dasar layar), kartu pindah menempel di atas agar sasaran tetap terlihat.
  const dockTop =
    mobile && !!rect && typeof window !== "undefined" && rect.bottom > window.innerHeight - cardH - 24 && rect.top >= cardH + 36;

  const btn =
    "inline-flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 text-[14px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/40 focus-visible:ring-offset-2 md:min-h-[40px] md:text-[13.5px]";
  const motion = "motion-safe:transition-all motion-safe:duration-200 motion-safe:ease-out";

  return createPortal(
    <div className="fixed inset-0 z-[70]" data-tour-overlay="" onClick={() => close("skip")} role="presentation">
      {rect ? (
        <div
          aria-hidden
          data-tour-highlight=""
          className={cn("pointer-events-none fixed rounded-[14px]", motion)}
          style={{
            left: rect.left - PAD,
            top: rect.top - PAD,
            width: rect.width + PAD * 2,
            height: rect.height + PAD * 2,
            boxShadow: "0 0 0 4px rgba(255,255,255,0.95), 0 0 0 6px #0F4C3A, 0 0 0 200vmax rgba(2,6,23,0.38)",
          }}
        />
      ) : (
        <div aria-hidden className="fixed inset-0 bg-slate-950/35" />
      )}
      <div
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="kk-tour-title"
        aria-describedby="kk-tour-body"
        data-tour-card={mobile ? "docked" : "popover"}
        data-tour-dock={mobile ? (dockTop ? "top" : "bottom") : undefined}
        data-tour-step={step.target}
        onClick={(e) => e.stopPropagation()}
        className={cn(
          "kk-keep-light fixed z-[71] rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-[0_18px_48px_-16px_rgba(15,23,42,0.35)] dark:border-white/10",
          mobile
            ? dockTop
              ? "inset-x-3 top-[calc(env(safe-area-inset-top)+12px)]"
              : "inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+12px)]"
            : cn("w-[340px]", motion)
        )}
        style={mobile ? undefined : cardStyle ?? { bottom: 24, left: 24 }}
      >
        <div className="flex items-start gap-2">
          <span className="inline-flex shrink-0 items-center rounded-full bg-[#FDF1DC] px-2.5 py-0.5 text-[12px] font-semibold text-[#92400E]" data-tour-progress="">
            Langkah {pos + 1} dari {total}
          </span>
          <span className="min-w-0 flex-1 truncate pt-0.5 text-[12px] text-[#64748B]">{pageTitle}</span>
          <button
            type="button"
            onClick={() => close("skip")}
            aria-label="Tutup tur"
            className="-mr-2 -mt-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#475569] hover:bg-black/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/40"
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>
        <h2 id="kk-tour-title" className="mt-1 font-heading text-[16px] font-bold leading-snug text-[#0F172A]">
          {step.title}
        </h2>
        <p id="kk-tour-body" className="mt-1 text-[13.5px] leading-relaxed text-[#475569]">
          {step.body}
        </p>
        <div className="mt-3.5 grid grid-cols-3 gap-2.5 md:flex md:items-center md:gap-2" data-tour-actions="">
          <button type="button" onClick={() => close("skip")} className={cn(btn, "text-[#475569] hover:bg-black/[0.04] md:mr-auto md:px-2")} data-tour-skip="">
            Lewati
          </button>
          <button
            type="button"
            onClick={back}
            disabled={pos === 0}
            className={cn(btn, "border border-[#0F4C3A]/20 bg-white text-[#0F4C3A] hover:bg-[#EEF5F2] disabled:cursor-not-allowed disabled:opacity-40")}
            data-tour-back=""
          >
            <ArrowLeft className="h-4 w-4" aria-hidden /> Kembali
          </button>
          <button ref={primaryRef} type="button" onClick={next} className={cn(btn, "bg-[#0F4C3A] text-white hover:bg-[#15634D]")} data-tour-next="">
            {isLast ? (
              <>
                Selesai <Check className="h-4 w-4" aria-hidden />
              </>
            ) : (
              <>
                Lanjut <ArrowRight className="h-4 w-4" aria-hidden />
              </>
            )}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
