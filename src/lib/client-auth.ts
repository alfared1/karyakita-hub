"use client";

import { signOut } from "next-auth/react";

export const AUTH_CHANNEL_NAME = "karyakita-hub-auth";
export const LOGOUT_STORAGE_KEY = "karyakita-logout-at";
export const REMEMBER_COOKIE_NAME = "karyakita-remember";

/** Preferensi lokal yang boleh bertahan setelah logout (bukan data pribadi/token). */
const PRESERVED_LOCAL_STORAGE_KEYS = new Set(["kk_ai_theme"]);
/** Perubahan artikel tayang yang belum dikirim; tanpa ini tulisan hilang saat sesi berakhir. */
const ARTICLE_DRAFT_PREFIX = "kk_article_draft:";

export type AuthBroadcastMessage =
  | { type: "signed-out"; at: number }
  | { type: "session-invalidated"; at: number };

let loggingOut = false;

/** Bersihkan state client (sessionStorage + data aplikasi localStorage), pertahankan tema. */
export function clearClientAuthState(): void {
  try {
    window.sessionStorage.clear();
  } catch {
    // storage bisa dinonaktifkan browser
  }
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (!key) continue;
      if (PRESERVED_LOCAL_STORAGE_KEYS.has(key) || key.startsWith(ARTICLE_DRAFT_PREFIX)) continue;
      keysToRemove.push(key);
    }
    for (const key of keysToRemove) {
      window.localStorage.removeItem(key);
    }
  } catch {
    // abaikan
  }
}

/** Kirim sinyal logout ke tab lain (BroadcastChannel + fallback event storage). */
export function broadcastAuthMessage(message: AuthBroadcastMessage): void {
  try {
    if (typeof BroadcastChannel !== "undefined") {
      const channel = new BroadcastChannel(AUTH_CHANNEL_NAME);
      channel.postMessage(message);
      channel.close();
    }
  } catch {
    // fallback localStorage di bawah tetap jalan
  }
  if (message.type === "signed-out") {
    try {
      window.localStorage.setItem(LOGOUT_STORAGE_KEY, JSON.stringify({ at: message.at }));
    } catch {
      // abaikan
    }
  }
}

/** Simpan pilihan "Ingat saya" di cookie pendek yang dibaca server saat callback Google. */
export function setRememberMeCookie(rememberMe: boolean): void {
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${REMEMBER_COOKIE_NAME}=${rememberMe ? "1" : "0"}; path=/; max-age=900; SameSite=Lax${secure}`;
}

/**
 * Clean Logout 5-lapis:
 * 1) (konfirmasi dilakukan dialog UI sebelum fungsi ini dipanggil)
 * 2) endpoint server mencabut sesi + hapus cookie HttpOnly,
 * 3) bersihkan sessionStorage + data localStorage (tema dipertahankan),
 * 4) sinyal ke semua tab lain via BroadcastChannel + fallback localStorage,
 * 5) hard redirect ke /login?logged_out=1 agar cache Router Next.js hilang total.
 */
export async function performCleanLogout(): Promise<void> {
  if (loggingOut) return;
  loggingOut = true;

  try {
    await fetch("/api/auth/post-logout", {
      method: "POST",
      cache: "no-store",
      credentials: "same-origin",
      keepalive: true,
    }).catch(() => null);

    await signOut({ redirect: false }).catch(() => null);
  } catch {
    // tetap lanjut bersih-bersih client
  }

  clearClientAuthState();
  broadcastAuthMessage({ type: "signed-out", at: Date.now() });

  window.location.assign("/login?logged_out=1");
}
