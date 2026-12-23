"use client";

import React, { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

export type ScrollEdges = { start: boolean; end: boolean };

/**
 * Melacak apakah area gulir masih punya konten di awal/akhir sumbu, dan menandai
 * `data-scrolling` selama digulir supaya scrollbar tipis ikut muncul.
 */
export function useScrollEdges<T extends HTMLElement>(axis: "x" | "y") {
  const ref = useRef<T>(null);
  const [edges, setEdges] = useState<ScrollEdges>({ start: false, end: false });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let idle: number | undefined;

    const measure = () => {
      const pos = Math.ceil(axis === "x" ? el.scrollLeft : el.scrollTop);
      const max = axis === "x" ? el.scrollWidth - el.clientWidth : el.scrollHeight - el.clientHeight;
      const next = { start: pos > 1, end: pos < max - 1 };
      setEdges((prev) => (prev.start === next.start && prev.end === next.end ? prev : next));
    };
    const onScroll = () => {
      measure();
      el.dataset.scrolling = "";
      window.clearTimeout(idle);
      idle = window.setTimeout(() => delete el.dataset.scrolling, 700);
    };

    measure();
    el.addEventListener("scroll", onScroll, { passive: true });
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    Array.from(el.children).forEach((c) => ro.observe(c));
    return () => {
      el.removeEventListener("scroll", onScroll);
      ro.disconnect();
      window.clearTimeout(idle);
    };
  }, [axis]);

  return { ref, edges };
}

/** Variabel CSS yang dibaca `.kk-edge-fade-*` untuk memudarkan tepi yang masih bisa digulir. */
export const fadeStyle = (edges: ScrollEdges, size = 20): React.CSSProperties =>
  ({ "--kk-fade-start": edges.start ? `${size}px` : "0px", "--kk-fade-end": edges.end ? `${size}px` : "0px" }) as React.CSSProperties;

/** Area gulir vertikal dengan scrollbar tipis dan tepi memudar (sidebar, drawer). */
export function ScrollFadeArea({ className, children }: { className?: string; children: React.ReactNode }) {
  const { ref, edges } = useScrollEdges<HTMLDivElement>("y");
  return (
    <div ref={ref} data-scroll-fade="" data-fade-start={edges.start || undefined} data-fade-end={edges.end || undefined} style={fadeStyle(edges)} className={cn("kk-thin-scroll kk-edge-fade-y overflow-y-auto overscroll-contain", className)}>
      {children}
    </div>
  );
}
