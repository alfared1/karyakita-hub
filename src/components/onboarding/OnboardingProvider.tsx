"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { guideForPath, stepsFor, type PageGuide, type TourStep } from "@/config/page-guides";
import { applyOnboardingPatch, EMPTY_ONBOARDING, parseOnboardingState, type OnboardingPatch, type OnboardingState } from "@/lib/onboarding-state";
import { SpotlightTourOverlay } from "./SpotlightTourOverlay";
import { PageHelpDrawer } from "./PageHelpDrawer";

interface OnboardingCtx {
  state: OnboardingState;
  guide: PageGuide | null;
  steps: TourStep[];
  role: string;
  isCoFounder: boolean;
  /** Strip sambutan tampil untuk halaman aktif. */
  showWelcome: boolean;
  tourActive: boolean;
  drawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
  startTour: () => void;
  dismissWelcome: () => void;
  setQuietMode: (value: boolean) => void;
  resetGuides: () => Promise<boolean>;
  onReplayWelcome?: () => void;
}

const Ctx = createContext<OnboardingCtx | null>(null);

export function useOnboarding(): OnboardingCtx | null {
  return useContext(Ctx);
}

const cacheKey = (userId: string) => `kk_hub_onboarding_${userId}`;
/** Dikirim menu akun / sidebar untuk membuka Pusat Panduan dari luar konteks. */
export const OPEN_GUIDE_EVENT = "kk-open-guide";

export function OnboardingProvider({
  userId,
  role,
  isCoFounder,
  initialState,
  onReplayWelcome,
  children,
}: {
  userId: string;
  role: string;
  isCoFounder: boolean;
  initialState?: OnboardingState | null;
  onReplayWelcome?: () => void;
  children: React.ReactNode;
}) {
  const pathname = usePathname() || "/";
  // Status dari server (SSR) → render pertama identik di server & browser, strip tidak berkedip.
  const [state, setState] = useState<OnboardingState>(() => parseOnboardingState(initialState ?? EMPTY_ONBOARDING));
  const [tourActive, setTourActive] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const stateRef = useRef(state);
  stateRef.current = state;

  // Cache lokal: bila perubahan terakhir di perangkat ini lebih baru dari data server (mis. PATCH belum sempat
  // selesai sebelum pindah halaman), pakai cache agar strip yang sudah ditutup tidak muncul lagi.
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(cacheKey(userId));
      if (!raw) return;
      const local = parseOnboardingState(JSON.parse(raw));
      const server = stateRef.current;
      if (local.updatedAt && (!server.updatedAt || local.updatedAt > server.updatedAt)) setState(local);
    } catch {
      /* cache opsional */
    }
  }, [userId]);

  useEffect(() => {
    try {
      window.localStorage.setItem(cacheKey(userId), JSON.stringify(state));
    } catch {
      /* cache opsional */
    }
  }, [state, userId]);

  const send = useCallback(async (patch: OnboardingPatch): Promise<boolean> => {
    setState((s) => applyOnboardingPatch(s, patch));
    try {
      const res = await fetch("/api/onboarding/state", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch) });
      if (!res.ok) return false;
      const body = (await res.json()) as { state?: unknown };
      if (body.state) setState(parseOnboardingState(body.state));
      return true;
    } catch {
      return false;
    }
  }, []);

  const guide = useMemo(() => guideForPath(pathname), [pathname]);
  const steps = useMemo(() => (guide && guide.inShell !== false ? stepsFor(guide, role) : []), [guide, role]);

  useEffect(() => {
    const open = () => setDrawerOpen(true);
    window.addEventListener(OPEN_GUIDE_EVENT, open);
    return () => window.removeEventListener(OPEN_GUIDE_EVENT, open);
  }, []);

  // Tur & drawer ditutup saat pindah halaman.
  useEffect(() => {
    setTourActive(false);
  }, [pathname]);

  // Selama tur: sembunyikan tombol mengambang (AI Asisten, FAB) agar tidak menimpa sorotan.
  useEffect(() => {
    const el = document.documentElement;
    if (tourActive) el.setAttribute("data-kk-tour", "on");
    else el.removeAttribute("data-kk-tour");
    return () => el.removeAttribute("data-kk-tour");
  }, [tourActive]);

  const showWelcome =
    !!guide &&
    guide.inShell !== false &&
    !!guide.welcome &&
    !state.quietMode &&
    !tourActive &&
    !state.dismissedBanners.includes(guide.key) &&
    !state.completedTours.includes(guide.key);

  const startTour = useCallback(() => {
    if (!guide) return;
    setDrawerOpen(false);
    if (!stateRef.current.dismissedBanners.includes(guide.key)) void send({ action: "dismiss", pageKey: guide.key });
    // Beri waktu drawer menutup sebelum mengukur elemen sasaran.
    window.setTimeout(() => setTourActive(true), 60);
  }, [guide, send]);

  const finishTour = useCallback(
    (reason: "done" | "skip" | "empty") => {
      setTourActive(false);
      if (!guide) return;
      if (reason === "empty") {
        setDrawerOpen(true);
        return;
      }
      void send({ action: "complete", pageKey: guide.key });
    },
    [guide, send]
  );

  const value: OnboardingCtx = {
    state,
    guide,
    steps,
    role,
    isCoFounder,
    showWelcome,
    tourActive,
    drawerOpen,
    setDrawerOpen,
    startTour,
    dismissWelcome: () => guide && void send({ action: "dismiss", pageKey: guide.key }),
    setQuietMode: (v) => void send({ action: "quiet", value: v }),
    resetGuides: () => send({ action: "reset" }),
    onReplayWelcome,
  };

  return (
    <Ctx.Provider value={value}>
      {children}
      {tourActive && guide && <SpotlightTourOverlay key={guide.key} steps={steps} pageTitle={guide.title} onClose={finishTour} />}
      <PageHelpDrawer />
    </Ctx.Provider>
  );
}
