"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { EllipsisVertical, Share, SquarePlus } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { MobileSheet, useIsMobile } from "@/components/shared/mobile-sheet";

/** Event non-standar Chromium (Android Chrome, Edge, desktop Chrome). */
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform?: string }>;
}

type GuideKind = "ios" | "browser";

interface PwaInstallState {
  /** false sampai komponen terpasang di browser (hindari beda render server/klien). */
  ready: boolean;
  isStandalone: boolean;
  isIos: boolean;
  canPrompt: boolean;
  install: () => Promise<void>;
}

const PwaInstallContext = createContext<PwaInstallState | null>(null);

export function usePwaInstall() {
  return useContext(PwaInstallContext);
}

function detectStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone)
  );
}

function detectIos() {
  const ua = window.navigator.userAgent;
  // iPadOS 13+ melapor sebagai Mac; bedakan lewat layar sentuh.
  return /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && window.navigator.maxTouchPoints > 1);
}

/**
 * Mendaftarkan /sw.js dan menahan banner instal otomatis Chrome (zero pop-up). Dialog instal hanya
 * muncul saat pengguna menekan tombol "Pasang Aplikasi" di menu Akun.
 */
export function PwaInstallProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [guide, setGuide] = useState<GuideKind | null>(null);

  useEffect(() => {
    setIsStandalone(detectStandalone());
    setIsIos(detectIos());
    setReady(true);

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch((err: unknown) => {
        console.warn("[PWA] Service Worker gagal didaftarkan:", err instanceof Error ? err.message : err);
      });
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault(); // WAJIB: tahan pop-up/banner otomatis Chrome
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setIsStandalone(true);
      setDeferredPrompt(null);
      setGuide(null);
    };
    const mq = window.matchMedia("(display-mode: standalone)");
    const onDisplayMode = () => setIsStandalone(detectStandalone());

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    mq.addEventListener("change", onDisplayMode);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
      mq.removeEventListener("change", onDisplayMode);
    };
  }, []);

  const install = useCallback(async () => {
    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        await deferredPrompt.userChoice;
      } catch {
        /* prompt hanya bisa dipakai sekali; abaikan */
      }
      setDeferredPrompt(null);
      return;
    }
    setGuide(isIos ? "ios" : "browser");
  }, [deferredPrompt, isIos]);

  const value = useMemo<PwaInstallState>(
    () => ({ ready, isStandalone, isIos, canPrompt: Boolean(deferredPrompt), install }),
    [ready, isStandalone, isIos, deferredPrompt, install]
  );

  return (
    <PwaInstallContext.Provider value={value}>
      {children}
      <InstallGuide kind={guide} onClose={() => setGuide(null)} />
    </PwaInstallContext.Provider>
  );
}

const GUIDE_TITLE = "Pasang KaryaKita Hub";

function GuideBody({ kind }: { kind: GuideKind }) {
  if (kind === "browser") {
    return (
      <p className="flex items-start gap-3 rounded-2xl border border-[#0F4C3A]/10 bg-[#F8FAF9] p-3.5 text-[14px] leading-relaxed text-[#0F172A]" data-install-guide-browser="">
        <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white text-[#0F4C3A] ring-1 ring-[#0F4C3A]/10">
          <EllipsisVertical className="h-4 w-4" strokeWidth={1.9} />
        </span>
        <span>
          Buka menu browser, lalu pilih <strong className="font-semibold">&ldquo;Tambahkan ke layar utama&rdquo;</strong> atau{" "}
          <strong className="font-semibold">&ldquo;Install app&rdquo;</strong>.
        </span>
      </p>
    );
  }
  const steps = [
    {
      icon: <Share className="h-[18px] w-[18px]" strokeWidth={1.9} />,
      text: (
        <>
          Ketuk ikon <strong className="font-semibold">Bagikan</strong> (kotak dengan panah ke atas) di bilah bawah Safari.
        </>
      ),
    },
    {
      icon: <SquarePlus className="h-[18px] w-[18px]" strokeWidth={1.9} />,
      text: (
        <>
          Pilih <strong className="font-semibold">&ldquo;Tambah ke Layar Utama&rdquo;</strong>, lalu ketuk <strong className="font-semibold">Tambah</strong>.
        </>
      ),
    },
  ];
  return (
    <ol className="space-y-2.5" data-install-guide-ios="">
      {steps.map((step, i) => (
        <li key={i} className="flex items-start gap-3 rounded-2xl border border-[#0F4C3A]/10 bg-[#F8FAF9] p-3.5">
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white text-[#0F4C3A] ring-1 ring-[#0F4C3A]/10">
            {step.icon}
          </span>
          <span className="min-w-0 pt-1 text-[14px] leading-relaxed text-[#0F172A]">
            <span className="mr-1 font-semibold text-[#0F4C3A]">{i + 1}.</span>
            {step.text}
          </span>
        </li>
      ))}
    </ol>
  );
}

function InstallGuide({ kind, onClose }: { kind: GuideKind | null; onClose: () => void }) {
  const isMobile = useIsMobile();
  const open = kind !== null;
  const description =
    kind === "ios" ? "Dua langkah di Safari, gratis tanpa App Store." : "Pasang gratis ke layar utama perangkat Anda.";
  // Simpan isi terakhir agar tidak berkedip kosong saat animasi tutup.
  const [lastKind, setLastKind] = useState<GuideKind>("ios");
  useEffect(() => {
    if (kind) setLastKind(kind);
  }, [kind]);
  const body = <GuideBody kind={kind ?? lastKind} />;
  const onOpenChange = (next: boolean) => {
    if (!next) onClose();
  };

  if (isMobile) {
    return (
      <MobileSheet open={open} onOpenChange={onOpenChange} title={GUIDE_TITLE} description={description} dataSheet="install-guide">
        <div className="pb-2">{body}</div>
      </MobileSheet>
    );
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[420px]" data-install-guide="">
        <DialogHeader>
          <DialogTitle>{GUIDE_TITLE}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {body}
      </DialogContent>
    </Dialog>
  );
}
