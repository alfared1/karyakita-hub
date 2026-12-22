"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  AUTH_CHANNEL_NAME,
  LOGOUT_STORAGE_KEY,
  clearClientAuthState,
  type AuthBroadcastMessage,
} from "@/lib/client-auth";

const PUBLIC_ONLY_PATHS = new Set(["/login", "/onboarding", "/tentang"]);

function isProtectedPath(pathname: string): boolean {
  if (PUBLIC_ONLY_PATHS.has(pathname)) return false;
  if (pathname === "/") return true;
  return true;
}

/**
 * Pengawas sesi lintas tab:
 * - Mendengarkan BroadcastChannel("karyakita-hub-auth") + fallback event storage,
 *   sehingga logout di satu tab langsung mengeluarkan semua tab lain ke /login.
 * - Mendeteksi sesi yang diputus server (Paksa Logout / sessionVersion naik):
 *   ketika status SessionProvider berubah dari authenticated -> unauthenticated
 *   di halaman terproteksi, atau saat event "karyakita:session-invalid" terkirim
 *   dari 401 API, tab langsung diarahkan ke /login.
 */
export function AuthSessionGuard() {
  const pathname = usePathname();
  const { status } = useSession();
  const prevStatusRef = useRef<typeof status>("loading");
  const navigatingRef = useRef(false);

  // 1) Sinyal logout dari tab lain
  useEffect(() => {
    function handleRemoteLogout() {
      if (navigatingRef.current) return;
      if (window.location.pathname === "/login") return;
      navigatingRef.current = true;
      clearClientAuthState();
      window.location.assign("/login?logged_out=1");
    }

    let channel: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== "undefined") {
        channel = new BroadcastChannel(AUTH_CHANNEL_NAME);
        channel.onmessage = (event: MessageEvent<AuthBroadcastMessage>) => {
          if (event.data?.type === "signed-out" || event.data?.type === "session-invalidated") {
            handleRemoteLogout();
          }
        };
      }
    } catch {
      channel = null;
    }

    function onStorage(event: StorageEvent) {
      if (event.key === LOGOUT_STORAGE_KEY && event.newValue) {
        handleRemoteLogout();
      }
    }

    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("storage", onStorage);
      channel?.close();
    };
  }, []);

  // 2) Event 401 dari API (AutoLiveSync / fetch lain)
  useEffect(() => {
    function onSessionInvalid() {
      if (navigatingRef.current) return;
      if (!isProtectedPath(pathname)) return;
      navigatingRef.current = true;
      clearClientAuthState();
      window.location.assign("/login?session_ended=1");
    }
    window.addEventListener("karyakita:session-invalid", onSessionInvalid);
    return () => window.removeEventListener("karyakita:session-invalid", onSessionInvalid);
  }, [pathname]);

  // 3) Transisi authenticated -> unauthenticated di halaman terproteksi
  useEffect(() => {
    const prev = prevStatusRef.current;
    prevStatusRef.current = status;

    if (prev === "authenticated" && status === "unauthenticated") {
      if (navigatingRef.current) return;
      if (!isProtectedPath(pathname)) return;
      navigatingRef.current = true;
      clearClientAuthState();
      window.location.assign("/login?session_ended=1");
    }
  }, [status, pathname]);

  return null;
}
