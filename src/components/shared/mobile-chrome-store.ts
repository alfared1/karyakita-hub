"use client";

import { useSyncExternalStore } from "react";
import type { Role } from "@prisma/client";

/**
 * Snapshot chrome mobile (< 768px) terakhir dari AppShell.
 *
 * Setiap halaman Hub merender AppShell-nya sendiri, sehingga saat `loading.tsx` tampil shell
 * ikut terlepas. Snapshot ini dipakai skeleton untuk merender Top Bar & Bottom Nav yang sama
 * di posisi yang sama, jadi keduanya tidak pernah hilang atau berkedip saat pindah halaman.
 * Hanya petunjuk tampilan (peran menentukan tab tengah); tidak dipakai untuk otorisasi.
 * Ikut terhapus saat logout (performCleanLogout membersihkan sessionStorage + hard redirect).
 */
export interface MobileChromeSnapshot {
  role: Role;
  user: { name: string; avatarColor: string };
  badges: Record<string, number>;
}

const STORAGE_KEY = "kk-mobile-chrome";
let snapshot: MobileChromeSnapshot | null = null;
let loaded = false;
const listeners = new Set<() => void>();

function readStored(): MobileChromeSnapshot | null {
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as MobileChromeSnapshot) : null;
    return parsed && typeof parsed.role === "string" && parsed.user?.name ? parsed : null;
  } catch {
    return null;
  }
}

function getSnapshot() {
  if (!loaded) {
    loaded = true;
    snapshot = readStored();
  }
  return snapshot;
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function publishMobileChrome(next: MobileChromeSnapshot) {
  const same = snapshot && JSON.stringify(snapshot) === JSON.stringify(next);
  loaded = true;
  if (same) return;
  snapshot = next;
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    /* mode privat: cukup di memori */
  }
  listeners.forEach((l) => l());
}

/** Server & hidrasi selalu `null` (cocok dengan HTML server); setelah itu snapshot klien. */
export function useMobileChromeSnapshot() {
  return useSyncExternalStore(subscribe, getSnapshot, () => null);
}

/**
 * Gerak lensa tab terakhir (memori saja). Shell mobile dipasang ulang tiap pindah halaman,
 * jadi lensa baru melanjutkan dari posisi visual lensa lama (termasuk di tengah luncuran)
 * dan meluncur ke tab tujuan, bukan melompat.
 */
const LENS_MS = 520;
let lensMove: { from: number; to: number; at: number } | null = null;
const easeOut = (p: number) => 1 - Math.pow(1 - p, 4); // ≈ cubic-bezier(0.22, 1, 0.36, 1)
export const lensMemory = {
  /** Posisi visual saat ini (indeks pecahan), atau null bila belum pernah tampil. */
  visual(): number | null {
    if (!lensMove) return null;
    const p = Math.min(1, Math.max(0, (performance.now() - lensMove.at) / LENS_MS));
    return lensMove.from + (lensMove.to - lensMove.from) * easeOut(p);
  },
  moveTo(to: number) {
    const from = lensMemory.visual() ?? to;
    lensMove = { from, to, at: performance.now() };
  },
};

/** Rute yang memakai AppShell (hanya halaman utama, bukan sub-halaman editor). */
export const SHELL_ROUTE_TITLES: Record<string, string> = {
  "/": "Beranda",
  "/tugas": "Tugas",
  "/tim": "Tim",
  "/klien": "Prospek",
  "/spreadsheets": "Pembukuan",
  "/laporan-keuangan": "Laporan",
  "/pengaturan-pembayaran": "Pembayaran",
  "/monev": "Monev",
  "/ai-academy-cms": "Academy",
  "/articles": "Artikel",
  "/sampah": "Sampah & Arsip",
};
