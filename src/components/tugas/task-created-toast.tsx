"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, Share2, X } from "lucide-react";
import { openWhatsAppShare, type ShareableTask } from "@/lib/shareTaskToWhatsApp";

const EVENT = "kk:task-created";
const STORAGE_KEY = "kk-task-created";
const SHOW_MS = 6000;
/** Data tersimpan hanya berlaku sebentar: cukup untuk pindah halaman setelah Tambah Tugas cepat. */
const STORAGE_TTL_MS = 15000;

/**
 * Umumkan tugas baru agar toast "Tugas dibuat · Bagikan ke WA" muncul.
 * `persist` dipakai saat langsung pindah halaman (AppShell halaman tujuan membaca sessionStorage).
 */
export function announceTaskCreated(task: ShareableTask, opts: { persist?: boolean } = {}) {
  if (typeof window === "undefined") return;
  if (opts.persist) {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ at: Date.now(), task }));
    } catch {
      // penyimpanan tidak tersedia: toast dilewati, tugas tetap tersimpan
    }
    return;
  }
  window.dispatchEvent(new CustomEvent<ShareableTask>(EVENT, { detail: task }));
}

export function TaskCreatedToast() {
  const [task, setTask] = useState<ShareableTask | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const show = useCallback((t: ShareableTask) => {
    setTask(t);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setTask(null), SHOW_MS);
  }, []);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      if (raw) {
        sessionStorage.removeItem(STORAGE_KEY);
        const saved = JSON.parse(raw) as { at: number; task: ShareableTask };
        if (saved?.task?.id && Date.now() - saved.at < STORAGE_TTL_MS) show(saved.task);
      }
    } catch {
      // abaikan data rusak
    }
    const onCreated = (e: Event) => show((e as CustomEvent<ShareableTask>).detail);
    window.addEventListener(EVENT, onCreated);
    return () => {
      window.removeEventListener(EVENT, onCreated);
      if (timer.current) clearTimeout(timer.current);
    };
  }, [show]);

  if (!task) return null;
  return (
    // Pembungkus luar memegang posisi (termasuk translate desktop); kapsul dalam memegang animasi.
    <div className="pointer-events-none fixed inset-x-3 top-[calc(4.75rem+env(safe-area-inset-top))] z-[60] md:inset-x-auto md:bottom-6 md:left-1/2 md:top-auto md:-translate-x-1/2 print:hidden">
    <div
      role="status"
      data-task-created-toast=""
      className="liquid-glass pointer-events-auto mx-auto flex max-w-md items-center gap-2 rounded-full py-1.5 pl-3.5 pr-1.5 text-[13.5px] text-[#18221F] animate-in fade-in-0 slide-in-from-top-2 dark:text-emerald-50 md:bg-white md:shadow-xl md:slide-in-from-bottom-2"
    >
      <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0F4C3A] dark:text-emerald-300" strokeWidth={2} />
      <span className="min-w-0 flex-1 truncate font-medium md:max-w-[260px]">Tugas dibuat</span>
      <button
        type="button"
        data-toast-share=""
        onClick={() => {
          openWhatsAppShare(task);
          setTask(null);
        }}
        className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full bg-[#0F4C3A] px-3.5 text-[13px] font-semibold text-white transition hover:bg-[#0B3B2D] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/40"
      >
        <Share2 className="h-3.5 w-3.5" strokeWidth={2} />
        Bagikan ke WA
      </button>
      <button
        type="button"
        aria-label="Tutup notifikasi"
        onClick={() => setTask(null)}
        className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#475569] transition hover:bg-black/[0.05] active:scale-95 dark:text-slate-300"
      >
        <X className="h-4 w-4" strokeWidth={2} />
      </button>
    </div>
    </div>
  );
}
