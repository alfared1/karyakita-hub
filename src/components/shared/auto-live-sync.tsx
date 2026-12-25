"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

const POLL_INTERVAL_MS = 5000;
const REFRESH_NUDGE_MS = 1000;

/**
 * Sinkronisasi otomatis lintas perangkat:
 * memeriksa versi data di server secara ringan setiap 5 detik (hanya saat tab aktif)
 * serta saat jendela/tab kembali difokuskan, lalu menyegarkan Server Components tanpa full reload.
 */
export function AutoLiveSync() {
  const router = useRouter();
  const lastVersionRef = useRef<string | null>(null);
  const checkingRef = useRef(false);
  const [refreshing, startTransition] = useTransition();
  const [, setNudge] = useState(0);

  // Di Beranda React bisa kehilangan sinyal "data siap" sehingga router.refresh() tertahan sampai ada
  // interaksi. Pembaruan state kecil selama refresh berjalan membuat React mencobanya lagi.
  useEffect(() => {
    if (!refreshing) return;
    const timer = window.setInterval(() => setNudge((n) => n + 1), REFRESH_NUDGE_MS);
    return () => window.clearInterval(timer);
  }, [refreshing]);

  const checkForUpdates = useCallback(
    async (refreshOnChange = true) => {
      if (checkingRef.current) return;
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;

      checkingRef.current = true;
      try {
        const res = await fetch("/api/sync/version", {
          cache: "no-store",
        });
        if (res.status === 401 && lastVersionRef.current !== null) {
          // Sesi diputus server (Paksa Logout / kedaluwarsa) -> tendang ke /login.
          window.dispatchEvent(new CustomEvent("karyakita:session-invalid"));
          return;
        }
        if (!res.ok) return;
        const data = (await res.json()) as { version?: string };
        if (!data.version) return;

        if (lastVersionRef.current === null) {
          lastVersionRef.current = data.version;
          return;
        }

        if (data.version !== lastVersionRef.current) {
          lastVersionRef.current = data.version;
          if (refreshOnChange) {
            startTransition(() => {
              router.refresh();
            });
          }
        }
      } catch {
        // Abaikan gangguan jaringan sesaat saat polling latar belakang
      } finally {
        checkingRef.current = false;
      }
    },
    [router]
  );

  useEffect(() => {
    void checkForUpdates(false);

    const timer = window.setInterval(() => {
      void checkForUpdates(true);
    }, POLL_INTERVAL_MS);

    const onFocus = () => {
      void checkForUpdates(true);
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void checkForUpdates(true);
      }
    };

    const onLocalMutation = () => {
      // Perbarui baseline versi setelah mutasi lokal agar tidak memicu refresh ganda
      void checkForUpdates(false);
    };

    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("karyakita:mutated", onLocalMutation);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("karyakita:mutated", onLocalMutation);
    };
  }, [checkForUpdates]);

  return null;
}

export function notifyWorkspaceMutation() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("karyakita:mutated"));
  }
}
