import { z } from "zod";
import { GUIDE_KEYS } from "@/config/page-guides";

/** Status Panduan Halaman per pengguna (kolom JSON User.onboardingState). */
export interface OnboardingState {
  dismissedBanners: string[];
  completedTours: string[];
  quietMode: boolean;
  updatedAt: string | null;
}

export const EMPTY_ONBOARDING: OnboardingState = { dismissedBanners: [], completedTours: [], quietMode: false, updatedAt: null };

const known = new Set(GUIDE_KEYS);
const keyList = (v: unknown) => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string" && known.has(x)))] : []);

/** Normalisasi nilai JSON apa pun (termasuk `{}` lama atau rusak) menjadi status yang valid. */
export function parseOnboardingState(raw: unknown): OnboardingState {
  const o = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  return {
    dismissedBanners: keyList(o.dismissedBanners),
    completedTours: keyList(o.completedTours),
    quietMode: o.quietMode === true,
    updatedAt: typeof o.updatedAt === "string" ? o.updatedAt : null,
  };
}

const pageKey = z.string().refine((k) => known.has(k), "Halaman panduan tidak dikenal.");
export const onboardingPatchSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("dismiss"), pageKey }).strict(),
  z.object({ action: z.literal("complete"), pageKey }).strict(),
  z.object({ action: z.literal("quiet"), value: z.boolean() }).strict(),
  z.object({ action: z.literal("reset") }).strict(),
]);
export type OnboardingPatch = z.infer<typeof onboardingPatchSchema>;

/** Terapkan satu perubahan (dipakai server & klien agar hasil optimistis identik). */
export function applyOnboardingPatch(s: OnboardingState, p: OnboardingPatch, now = new Date().toISOString()): OnboardingState {
  const add = (list: string[], k: string) => (list.includes(k) ? list : [...list, k]);
  switch (p.action) {
    case "dismiss":
      return { ...s, dismissedBanners: add(s.dismissedBanners, p.pageKey), updatedAt: now };
    case "complete":
      return { ...s, completedTours: add(s.completedTours, p.pageKey), dismissedBanners: add(s.dismissedBanners, p.pageKey), updatedAt: now };
    case "quiet":
      return { ...s, quietMode: p.value, updatedAt: now };
    case "reset":
      return { dismissedBanners: [], completedTours: [], quietMode: false, updatedAt: now };
  }
}
