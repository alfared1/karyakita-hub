"use client";

import React, { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Loader2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { CURRENT_ARTICLE_ONBOARDING_VERSION, type ArticleOnboardingStatus } from "@/lib/onboarding";

/** Elemen asli editor yang disorot; dipasang lewat atribut data-onboarding-target. */
export type TourTarget = "templates-sidebar" | "editor-canvas" | "brand-guard" | "seo-and-publish";
/** gate: wajib, tidak bisa dilewati. replay: pratinjau ulang dari tombol Panduan, bebas ditutup. */
export type TourMode = "gate" | "replay";

const BRAND_RULES = [
  "Saya paham untuk tidak menggunakan kata terlarang (\u201cLini\u201d) di artikel publik.",
  "Saya paham untuk tidak menyebut prospek atau klien internal yang belum dipublikasikan (seperti Semeja).",
  "Saya akan selalu memakai WhatsApp Bisnis resmi (+62 856-5950-6628) dan nada tulisan yang tenang, jelas, serta tanpa hiperbola.",
];

interface Step {
  target: TourTarget | null;
  title: string;
  body: React.ReactNode;
}

const Kbd = ({ keys, label }: { keys: string; label: string }) => (
  <span className="inline-flex items-center gap-1.5 rounded-[10px] border border-[rgba(15,76,58,0.10)] bg-[#F8FAF9] py-1 pl-1 pr-2.5 text-[12px] font-medium text-[#4A5D57]">
    <kbd className="rounded-[7px] border border-[rgba(15,76,58,0.12)] bg-white px-1.5 py-0.5 font-sans text-[11.5px] font-semibold text-[#0F4C3A] shadow-[0_1px_0_rgba(15,76,58,0.10)]">
      {keys}
    </kbd>
    {label}
  </span>
);

const STEPS: Step[] = [
  {
    target: null,
    title: "Selamat Datang di Editor Artikel KaryaKita",
    body: (
      <p>
        Panduan singkat ini terdiri dari 5 langkah dan selesai dalam sekitar 1 menit. Cukup dilewati sekali per akun, agar setiap tulisan tim
        selaras dengan standar editorial dan brand KaryaKita.
      </p>
    ),
  },
  {
    target: "templates-sidebar",
    title: "1. Mulai Cepat dengan Template Resmi",
    body: (
      <p>
        Pilih template siap pakai di panel kiri, seperti Press Release, Edukasi &amp; Insight AI, atau Studi Kasus dan Update. Struktur tulisan
        langsung rapi tanpa harus mulai dari kanvas kosong.
      </p>
    ),
  },
  {
    target: "editor-canvas",
    title: "2. Ketik \u201c/\u201d untuk Menambah Blok & Tarik \u201c\u22EE\u22EE\u201d",
    body: (
      <>
        <p>
          Ketik <strong className="font-semibold text-[#18221F]">/</strong> di baris kosong untuk menambah Heading, Callout, Kutipan, Tabel, atau
          Gambar. Blok teks untuk memunculkan menu format, lalu tarik ikon <strong className="font-semibold text-[#18221F]">⋮⋮</strong> di kiri
          paragraf untuk memindahkannya.
        </p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          <Kbd keys="/" label="Tambah Blok" />
          <Kbd keys="Ctrl/Cmd + B" label="Tebal" />
          <Kbd keys="⋮⋮" label="Geser Paragraf" />
        </div>
      </>
    ),
  },
  {
    target: "brand-guard",
    title: "3. Pahami Aturan Wajib Brand Copy Guard",
    body: <p>Brand Copy Guard memeriksa tulisan Anda secara otomatis. Centang ketiga aturan berikut untuk melanjutkan.</p>,
  },
  {
    target: "seo-and-publish",
    title: "4. Cek SEO, Pratinjau 1:1 & Kirim Review",
    body: (
      <p>
        Draf tersimpan otomatis. Buka <strong className="font-semibold text-[#18221F]">Pengaturan</strong> untuk slug SEO, ringkasan meta, gambar
        sampul, dan tab Review untuk catatan tim. Lihat hasilnya lewat <strong className="font-semibold text-[#18221F]">Pratinjau</strong> 1:1
        seperti di website sebelum menekan Publikasikan atau Jadwalkan.
      </p>
    ),
  },
];

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

const PAD = 6;
const GAP = 12;
const EDGE = 12;
const DIM = "fixed bg-[#0F1F1A]/45 backdrop-blur-[2px] motion-safe:transition-all motion-safe:duration-300 ease-out";

function viewport() {
  return { vw: document.documentElement.clientWidth, vh: window.innerHeight };
}

/** Lacak posisi elemen sorotan setiap frame: aman saat scroll halus, panel dibuka, atau layar diubah ukurannya. */
function useTargetBox(target: TourTarget | null) {
  const [box, setBox] = useState<Box | null>(null);
  const [vp, setVp] = useState({ vw: 0, vh: 0 });
  useEffect(() => {
    let raf = 0;
    let scrolled = false;
    let last = "";
    const tick = () => {
      const v = viewport();
      const el = target ? document.querySelector<HTMLElement>(`[data-onboarding-target="${target}"]`) : null;
      let next: Box | null = null;
      if (el) {
        const r = el.getBoundingClientRect();
        if (!scrolled && r.height > 0) {
          scrolled = true;
          const fullyVisible = r.top >= 56 && r.bottom <= v.vh;
          if (!fullyVisible) {
            if (r.height > v.vh * 0.7) window.scrollBy({ top: r.top - 72, behavior: "smooth" });
            else el.scrollIntoView({ behavior: "smooth", block: "center" });
          }
        }
        const x = Math.max(EDGE / 2, r.left - PAD);
        const y = Math.max(EDGE / 2, r.top - PAD);
        const right = Math.min(v.vw - EDGE / 2, r.right + PAD);
        const bottom = Math.min(v.vh - EDGE / 2, r.bottom + PAD);
        if (right > x && bottom > y) next = { x, y, w: right - x, h: bottom - y };
      }
      const key = `${v.vw}|${v.vh}|${next ? `${Math.round(next.x)},${Math.round(next.y)},${Math.round(next.w)},${Math.round(next.h)}` : "-"}`;
      if (key !== last) {
        last = key;
        setBox(next);
        setVp(v);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target]);
  return { box, ...vp };
}

/** Posisi popover: di bawah/atas/kanan/kiri sorotan bila muat, selain itu menempel di bawah layar. */
function placePopover(box: Box | null, vw: number, vh: number, w: number, h: number) {
  const clampX = (x: number) => Math.min(Math.max(x, EDGE), Math.max(EDGE, vw - w - EDGE));
  const clampY = (y: number) => Math.min(Math.max(y, EDGE), Math.max(EDGE, vh - h - EDGE));
  if (!box) return { left: clampX((vw - w) / 2), top: clampY((vh - h) / 2) };
  const below = { left: clampX(box.x + box.w / 2 - w / 2), top: box.y + box.h + GAP, fits: box.y + box.h + GAP + h <= vh - EDGE };
  const above = { left: clampX(box.x + box.w / 2 - w / 2), top: box.y - GAP - h, fits: box.y - GAP - h >= EDGE };
  const right = { left: box.x + box.w + GAP, top: clampY(box.y), fits: box.x + box.w + GAP + w <= vw - EDGE };
  const left = { left: box.x - GAP - w, top: clampY(box.y), fits: box.x - GAP - w >= EDGE };
  const order = box.h > vh * 0.5 ? [right, left, below, above] : [below, above, right, left];
  const pick = order.find((o) => o.fits);
  if (pick) return { left: pick.left, top: pick.top };
  return { left: clampX((vw - w) / 2), top: clampY(vh - h - EDGE) };
}

export function OnboardingTour({
  mode,
  isSuperAdmin,
  onStep,
  onCompleted,
  onClose,
  onResetSelf,
}: {
  mode: TourMode;
  isSuperAdmin: boolean;
  /** Editor membuka panel yang dibutuhkan langkah ini. */
  onStep: (target: TourTarget | null) => void;
  /** Mode gate: status terbaru setelah POST berhasil. */
  onCompleted: (status: ArticleOnboardingStatus) => void;
  /** Mode replay ditutup, atau Super Admin memilih Lewati. */
  onClose: () => void;
  /** Super Admin: reset status sendiri untuk menguji tampilan anggota baru. */
  onResetSelf?: () => Promise<boolean>;
}) {
  const [index, setIndex] = useState(0);
  const [checked, setChecked] = useState<boolean[]>(() => BRAND_RULES.map(() => false));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shown, setShown] = useState(false);
  const step = STEPS[index];
  const { box, vw, vh } = useTargetBox(step.target);
  const popRef = useRef<HTMLDivElement>(null);
  const primaryRef = useRef<HTMLButtonElement>(null);
  const [popH, setPopH] = useState(280);
  const last = index === STEPS.length - 1;
  const gate = mode === "gate";
  const allChecked = checked.every(Boolean);
  const blocked = step.target === "brand-guard" && !allChecked;

  const onStepRef = useRef(onStep);
  onStepRef.current = onStep;
  useEffect(() => {
    onStepRef.current(step.target);
  }, [step.target]);

  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(id);
  }, []);

  useEffect(() => {
    primaryRef.current?.focus({ preventScroll: true });
  }, [index]);

  useEffect(() => {
    const el = popRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setPopH(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Esc hanya menutup mode replay; Tab dikunci di dalam popover agar elemen editor di belakang tidak tersentuh.
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        if (!gate) closeRef.current();
        return;
      }
      if (e.key !== "Tab" || !popRef.current) return;
      const items = Array.from(popRef.current.querySelectorAll<HTMLElement>("button:not([disabled]), input:not([disabled]), [href]"));
      if (items.length === 0) return;
      const first = items[0];
      const end = items[items.length - 1];
      const active = document.activeElement as HTMLElement | null;
      if (!active || !popRef.current.contains(active)) {
        e.preventDefault();
        first.focus();
      } else if (e.shiftKey && active === first) {
        e.preventDefault();
        end.focus();
      } else if (!e.shiftKey && active === end) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [gate]);

  async function finish() {
    if (!gate) {
      onClose();
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/user/onboarding/article-editor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ acknowledgedBrandRules: true, version: CURRENT_ARTICLE_ONBOARDING_VERSION }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.completed) throw new Error(data?.error ?? "Status panduan belum tersimpan.");
      setShown(false);
      window.setTimeout(() => onCompleted(data as ArticleOnboardingStatus), 220);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Status panduan belum tersimpan.");
      setSaving(false);
    }
  }

  async function resetSelf() {
    if (!onResetSelf) return;
    setSaving(true);
    const ok = await onResetSelf();
    if (!ok) {
      setSaving(false);
      setError("Status panduan belum bisa direset. Coba lagi.");
    }
  }

  const width = Math.min(392, Math.max(0, vw - EDGE * 2));
  const pos = vw ? placePopover(box, vw, vh, width, popH) : { left: 0, top: 0 };
  const hole = box;

  return (
    <div data-onboarding={mode} className={cn("motion-safe:transition-opacity motion-safe:duration-200", shown ? "opacity-100" : "opacity-0")}>
      {/* Lapisan peredup dengan lubang sorotan; seluruh klik di luar popover ditahan. */}
      {hole ? (
        <>
          <div aria-hidden className={cn(DIM, "z-[80]")} style={{ left: 0, top: 0, width: vw, height: hole.y }} />
          <div aria-hidden className={cn(DIM, "z-[80]")} style={{ left: 0, top: hole.y + hole.h, width: vw, height: Math.max(0, vh - hole.y - hole.h) }} />
          <div aria-hidden className={cn(DIM, "z-[80]")} style={{ left: 0, top: hole.y, width: hole.x, height: hole.h }} />
          <div aria-hidden className={cn(DIM, "z-[80]")} style={{ left: hole.x + hole.w, top: hole.y, width: Math.max(0, vw - hole.x - hole.w), height: hole.h }} />
          <div
            aria-hidden
            data-onboarding-hole=""
            className="pointer-events-none fixed z-[81] rounded-[14px] ring-2 ring-white/90 motion-safe:transition-all motion-safe:duration-300 ease-out"
            style={{ left: hole.x, top: hole.y, width: hole.w, height: hole.h }}
          />
        </>
      ) : (
        <div aria-hidden className={cn(DIM, "inset-0 z-[80]")} />
      )}
      <div aria-hidden data-onboarding-shield="" className="fixed inset-0 z-[82]" onPointerDown={(e) => e.preventDefault()} />

      <div
        ref={popRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="kk-onb-title"
        aria-describedby="kk-onb-body"
        data-onboarding-popover={index + 1}
        className="fixed z-[90] flex max-h-[calc(100dvh-24px)] flex-col overflow-y-auto rounded-[20px] border border-[rgba(15,76,58,0.10)] bg-white p-5 text-left shadow-[0_24px_60px_-20px_rgba(15,31,26,0.35),0_2px_8px_rgba(15,31,26,0.06)] motion-safe:transition-[left,top] motion-safe:duration-300 ease-out sm:p-6"
        style={{ left: pos.left, top: pos.top, width }}
      >
        <div className="flex items-center gap-3">
          <p className="text-[12px] font-semibold tabular-nums text-[#0F4C3A]" data-onboarding-progress="">
            Langkah {index + 1} dari {STEPS.length}
          </p>
          {gate ? (
            <span className="ml-auto rounded-full bg-[#EEF5F2] px-2 py-0.5 text-[11px] font-semibold text-[#0F4C3A]">Wajib 1 kali</span>
          ) : (
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup panduan"
              data-onboarding-close=""
              className="-mr-2 ml-auto flex h-8 w-8 items-center justify-center rounded-[10px] text-[#5F6B66] hover:bg-[#EEF5F2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/40"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <div className="mt-2 h-1 overflow-hidden rounded-full bg-[#EEF5F2]" aria-hidden>
          <div className="h-full rounded-full bg-[#0F4C3A] motion-safe:transition-[width] motion-safe:duration-300" style={{ width: `${((index + 1) / STEPS.length) * 100}%` }} />
        </div>

        <h2 id="kk-onb-title" className="mt-4 font-heading text-[18px] font-bold leading-snug tracking-[-0.015em] text-[#18221F]">
          {step.title}
        </h2>
        <div id="kk-onb-body" className="mt-2 font-sans text-[13.5px] leading-relaxed text-[#4A5D57]">
          {step.body}
        </div>

        {step.target === "brand-guard" && (
          <fieldset className="mt-3 space-y-2" data-onboarding-rules="">
            <legend className="sr-only">Aturan wajib Brand Copy Guard</legend>
            {BRAND_RULES.map((rule, i) => (
              <label
                key={rule}
                className={cn(
                  "flex cursor-pointer items-start gap-2.5 rounded-[12px] border px-3 py-2.5 font-sans text-[12.5px] leading-relaxed transition-colors",
                  checked[i] ? "border-[#0F4C3A]/25 bg-[#EEF5F2] text-[#18221F]" : "border-[rgba(15,76,58,0.10)] text-[#4A5D57] hover:bg-[#F8FAF9]"
                )}
              >
                <input
                  type="checkbox"
                  checked={checked[i]}
                  onChange={(e) => setChecked((c) => c.map((v, j) => (j === i ? e.target.checked : v)))}
                  className="peer sr-only"
                />
                <span
                  aria-hidden
                  className={cn(
                    "mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[6px] border transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-[#0F4C3A]/40",
                    checked[i] ? "border-[#0F4C3A] bg-[#0F4C3A] text-white" : "border-[#B8C7C1] bg-white"
                  )}
                >
                  {checked[i] && <Check className="h-3 w-3" strokeWidth={3} />}
                </span>
                {rule}
              </label>
            ))}
            {!allChecked && (
              <p className="pt-0.5 text-[12px] font-medium text-[#B45309]">
                {checked.filter(Boolean).length} dari {BRAND_RULES.length} aturan disetujui
              </p>
            )}
          </fieldset>
        )}

        {error && (
          <p role="alert" className="mt-3 rounded-[10px] bg-[#FEF6E7] px-3 py-2 text-[12.5px] font-medium text-[#92400E]">
            {error}
          </p>
        )}

        <div className="mt-5 flex flex-wrap items-center gap-2">
          {index > 0 && (
            <button
              type="button"
              onClick={() => setIndex((i) => i - 1)}
              disabled={saving}
              className="inline-flex h-10 items-center gap-1.5 rounded-[12px] px-3 text-[13px] font-semibold text-[#4A5D57] hover:bg-[#EEF5F2] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/40"
            >
              <ArrowLeft className="h-4 w-4" /> Kembali
            </button>
          )}
          <button
            ref={primaryRef}
            type="button"
            data-onboarding-next=""
            disabled={blocked || saving}
            onClick={() => (last ? void finish() : setIndex((i) => i + 1))}
            className="ml-auto inline-flex h-10 items-center gap-1.5 rounded-[12px] bg-[#0F4C3A] px-4 text-[13.5px] font-semibold text-white transition-colors hover:bg-[#0B3B2D] disabled:cursor-not-allowed disabled:bg-[#0F4C3A]/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/40 focus-visible:ring-offset-2"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            {index === 0 ? (
              <>
                Mulai Panduan <ArrowRight className="h-4 w-4" />
              </>
            ) : last ? (
              gate ? (
                <>
                  Selesai &amp; Mulai Menulis <Check className="h-4 w-4" />
                </>
              ) : (
                <>
                  Selesai <Check className="h-4 w-4" />
                </>
              )
            ) : (
              <>
                Lanjut <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </div>

        {isSuperAdmin && (gate || (index === 0 && onResetSelf)) && (
          <div className="mt-3 border-t border-[rgba(15,76,58,0.08)] pt-3 text-right">
            {gate ? (
              <button type="button" data-onboarding-skip="" onClick={onClose} disabled={saving} className="text-[12px] font-semibold text-[#5F6B66] underline-offset-2 hover:text-[#0F4C3A] hover:underline">
                Lewati (Mode Super Admin)
              </button>
            ) : (
              <button type="button" data-onboarding-reset="" onClick={() => void resetSelf()} disabled={saving} className="text-[12px] font-semibold text-[#5F6B66] underline-offset-2 hover:text-[#0F4C3A] hover:underline">
                Uji sebagai anggota baru (reset status saya)
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
