"use client";

import React, { useEffect, useRef, useState } from "react";
import { TOAST_EVENT } from "./ai-bridge";

/** Notifikasi singkat (mis. "Mengarahkan ke Studio Data…"); dipasang sekali di root layout. */
export function Toaster() {
  const [msg, setMsg] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const on = (e: Event) => {
      const text = (e as CustomEvent<string>).detail;
      if (!text) return;
      setMsg(text);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setMsg(null), 2600);
    };
    window.addEventListener(TOAST_EVENT, on);
    return () => {
      window.removeEventListener(TOAST_EVENT, on);
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  return (
    <div aria-live="polite" role="status" className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+12px)] z-[80] flex justify-center px-4 print:hidden">
      {msg && (
        <p
          data-kk-toast=""
          className="kk-keep-light max-w-[92vw] rounded-full bg-[#0F172A] px-4 py-2.5 text-[13.5px] font-medium text-white shadow-lg motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-top-2 motion-safe:duration-200"
        >
          {msg}
        </p>
      )}
    </div>
  );
}
