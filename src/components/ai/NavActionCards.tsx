"use client";

import React, { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Compass, Lock } from "lucide-react";
import { cn } from "@/lib/utils";
import type { NavAction } from "@/lib/ai/nav-action";
import type { CommandViewer } from "@/config/command-registry";
import { showToast } from "./ai-bridge";

/** Peran pengguna untuk validasi navigasi AI di ruang Asisten layar penuh (/asisten). */
export const NavViewerContext = React.createContext<CommandViewer>({ role: "MEMBER", isCoFounder: false });

/** Menyimpan id pesan yang navigasi otomatisnya sudah dijalankan, agar tidak berulang saat render ulang. */
const ranAuto = new Set<string>();

/**
 * Kartu navigasi 1-klik dari jawaban AI Asisten. Blok dengan auto=true (perintah eksplisit) langsung
 * berpindah halaman sekali setelah jawaban selesai; rute & RBAC sudah divalidasi di extractNavActions.
 */
export function NavActionCards({
  messageId,
  actions,
  streaming,
  onNavigate,
  variant = "panel",
  allowAuto,
}: {
  messageId: string;
  actions: NavAction[];
  streaming: boolean;
  /** true hanya untuk jawaban yang ditulis di sesi ini (bukan riwayat yang dimuat ulang). */
  allowAuto: boolean;
  onNavigate?: () => void;
  variant?: "panel" | "workspace";
}) {
  const router = useRouter();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (streaming || !allowAuto || ranAuto.has(messageId)) return;
    const auto = actions.find((a) => a.ok && a.auto);
    if (!auto || !auto.ok) return;
    ranAuto.add(messageId);
    showToast(`Mengarahkan ke ${auto.route.title}…`);
    timer.current = setTimeout(() => {
      onNavigate?.();
      router.push(auto.route.href);
    }, 700);
  }, [actions, allowAuto, messageId, onNavigate, router, streaming]);

  // actions dibuat ulang tiap render; timer hanya dibatalkan saat kartu benar-benar dilepas.
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  if (actions.length === 0) return null;
  return (
    <div className="flex flex-col gap-2" data-ai-nav-actions="">
      {actions.map((a, i) =>
        a.ok ? (
          <button
            key={`${a.route.href}-${i}`}
            type="button"
            data-ai-nav={a.route.href}
            data-ai-nav-auto={a.auto ? "true" : "false"}
            onClick={() => {
              onNavigate?.();
              router.push(a.route.href);
            }}
            className={cn(
              "flex min-h-[44px] w-full items-center gap-2.5 rounded-2xl border px-3.5 py-2 text-left text-[13.5px] font-semibold transition active:scale-[0.99]",
              variant === "workspace"
                ? "border-[var(--ai-border)] bg-[var(--ai-input)] text-[var(--ai-accent)] hover:border-[var(--ai-accent)]"
                : "border-[#0F4C3A]/15 bg-white text-[#0F4C3A] hover:bg-[#EEF5F2]"
            )}
          >
            <Compass className="h-4 w-4 shrink-0" strokeWidth={1.9} aria-hidden />
            <span className="min-w-0 flex-1 truncate">{a.label}</span>
            <ArrowUpRight className="h-4 w-4 shrink-0 opacity-70" strokeWidth={1.9} aria-hidden />
          </button>
        ) : (
          <p
            key={`blocked-${i}`}
            data-ai-nav-blocked=""
            className="flex items-start gap-2 rounded-2xl border border-[#B45309]/20 bg-[#FEF6E7] px-3.5 py-2.5 text-[13px] leading-snug text-[#92400E]"
          >
            <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
            <span>{a.message}</span>
          </p>
        )
      )}
    </div>
  );
}
