"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowLeft,
  BriefcaseBusiness,
  CheckSquare,
  ChevronRight,
  CircleUserRound,
  Compass,
  ExternalLink,
  FileBarChart2,
  Home,
  Loader2,
  LogOut,
  Plus,
  Search,
  Sheet,
  Trash2,
} from "lucide-react";
import { Role } from "@prisma/client";
import { cn } from "@/lib/utils";
import { KaryaKitaAIIcon } from "@/components/KaryaKitaAIIcon";
import { toggleAIAssistant } from "@/components/FloatingAIAssistant";
import { ROLE_META } from "@/lib/constants";
import { UserAvatar } from "@/components/shared/user-avatar";
import { ExamModeSwitch } from "@/components/shared/exam-mode-switch";
import { MobileSheet } from "@/components/shared/mobile-sheet";

/**
 * Navigasi mobile (< 768px) yang ramah ibu jari: Top App Bar, Bottom Navigation 5 tab,
 * FAB kontekstual, dan sheet Akun. Semua komponen di sini `md:hidden`; tablet & desktop
 * tetap memakai header, drawer, dan sidebar yang sudah ada.
 */

type NavItem = { href: string; label: string; icon: React.ElementType; roles?: Role[] };

const isActive = (pathname: string, href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

export function mobileTabsFor(role: Role): NavItem[] {
  const ledger = role === Role.SUPER_ADMIN || role === Role.FINANCE_ADMIN;
  return [
    { href: "/", label: "Beranda", icon: Home },
    { href: "/laporan-keuangan", label: "Laporan", icon: FileBarChart2 },
    ledger ? { href: "/spreadsheets", label: "Pembukuan", icon: Sheet } : { href: "/tugas", label: "Tugas", icon: CheckSquare },
    { href: "/klien", label: "Klien", icon: BriefcaseBusiness },
  ];
}

export function MobileTopBar({
  title,
  user,
  onSearch,
  onAccount,
  loading,
}: {
  title: string;
  user: { name: string; avatarColor: string };
  onSearch: () => void;
  onAccount: () => void;
  loading: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const sub = pathname === "/sampah" || pathname.split("/").filter(Boolean).length > 1;
  // Lingkaran kaca terpisah: kanvas halaman tetap terlihat di sela-selanya saat di-scroll.
  const orb =
    "pointer-events-auto inline-flex h-11 w-11 items-center justify-center rounded-full liquid-glass text-[#0F4C3A] transition active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/35 dark:text-emerald-200";

  return (
    <header
      data-mobile-topbar=""
      className="pointer-events-none fixed inset-x-0 top-0 z-40 grid grid-cols-[1fr_auto_1fr] items-center gap-2 px-3 pt-[calc(0.65rem+env(safe-area-inset-top))] md:hidden print:hidden"
    >
      {sub ? (
        <button
          type="button"
          aria-label="Kembali"
          onClick={() => (window.history.length > 1 ? router.back() : router.push("/"))}
          className={cn(orb, "justify-self-start")}
        >
          <ArrowLeft className="h-[19px] w-[19px]" strokeWidth={2} />
        </button>
      ) : (
        <button type="button" aria-label="Pencarian Cepat" onClick={onSearch} className={cn(orb, "justify-self-start")}>
          <Search className="h-[19px] w-[19px]" strokeWidth={2} />
        </button>
      )}
      <h1
        data-topbar-title=""
        className="liquid-glass pointer-events-auto flex min-w-0 max-w-[44vw] items-center justify-center gap-1.5 justify-self-center rounded-full px-4 py-2 text-center font-heading text-[15px] font-semibold tracking-tight !text-[#0F4C3A] dark:!text-emerald-50"
      >
        <span className="truncate">{title}</span>
        {loading && <Loader2 aria-label="Memuat" className="h-3.5 w-3.5 shrink-0 animate-spin" strokeWidth={2} />}
      </h1>
      <div className="pointer-events-auto flex items-center gap-2 justify-self-end">
        {!pathname.startsWith("/asisten") && (
          <button
            type="button"
            aria-label="Buka KaryaKita AI Asisten"
            aria-haspopup="dialog"
            onClick={toggleAIAssistant}
            data-topbar-ai=""
            className={orb}
          >
            <KaryaKitaAIIcon size={28} className="dark:hidden" />
            <KaryaKitaAIIcon size={28} variant="inverse" className="hidden dark:block" />
          </button>
        )}
        <button
          type="button"
          aria-label="Buka akun & menu lainnya"
          onClick={onAccount}
          data-topbar-avatar=""
          className="liquid-glass pointer-events-auto h-11 w-11 overflow-hidden rounded-full p-0.5 transition active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/35"
        >
          <UserAvatar name={user.name} avatarColor={user.avatarColor} size="sm" className="h-full w-full text-[13px] ring-0" />
        </button>
      </div>
    </header>
  );
}

export function MobileBottomNav({
  role,
  badges,
  accountOpen,
  onAccount,
  navigatingHref,
  onNavigate,
}: {
  role: Role;
  /** Angka kecil di pojok ikon tab (mis. pengajuan kas menunggu di tab Pembukuan). */
  badges?: Record<string, number>;
  accountOpen: boolean;
  onAccount: () => void;
  navigatingHref: string | null;
  onNavigate: (href: string) => void;
}) {
  const pathname = usePathname();
  const tabs = mobileTabsFor(role);
  const anyTab = tabs.some((t) => isActive(pathname, t.href));
  // Tab = pil fleksibel (tidak pernah lebih sempit dari labelnya); tab aktif dibungkus pil kaca Deep Emerald selebar tabnya sendiri.
  const cell = (on: boolean) =>
    cn(
      "relative flex min-h-[48px] min-w-fit flex-1 flex-col items-center justify-center gap-0.5 rounded-full px-1.5 text-[11px] leading-none transition-all duration-300 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/35 active:scale-[0.96]",
      on
        ? "bg-[#0F4C3A]/[0.14] font-semibold text-[#0F4C3A] shadow-[inset_0_1px_1px_rgba(255,255,255,0.65)] dark:bg-emerald-400/20 dark:text-emerald-200"
        : "font-medium text-slate-600 dark:text-slate-300/80",
    );

  return (
    <nav
      aria-label="Navigasi Bawah Seluler"
      data-mobile-bottom-nav=""
      className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-3 pb-[calc(0.65rem+env(safe-area-inset-bottom))] md:hidden print:hidden"
    >
      <div data-tab-capsule="" className="liquid-glass pointer-events-auto mx-auto flex max-w-md items-center justify-between gap-1 rounded-full px-1.5 py-1.5">
        {tabs.map((t) => {
          const Icon = t.icon;
          const on = !accountOpen && isActive(pathname, t.href);
          const pending = navigatingHref === t.href;
          return (
            <Link
              key={t.href}
              href={t.href}
              aria-current={on ? "page" : undefined}
              data-tab-active={on ? "true" : undefined}
              onClick={() => onNavigate(t.href)}
              className={cn(cell(on), pending && !on && "text-[#0F4C3A]")}
            >
              <span className="relative">
                {pending ? <Loader2 className="h-5 w-5 animate-spin" strokeWidth={2} /> : <Icon className="h-5 w-5" strokeWidth={on ? 2.2 : 1.8} />}
                {(badges?.[t.href] ?? 0) > 0 && (
                  <span
                    data-nav-badge={t.href}
                    className="absolute -right-2.5 -top-1.5 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#B45309] px-1 text-[10px] font-bold leading-none tabular-nums text-white ring-2 ring-white dark:ring-[#0B1C16]"
                  >
                    {badges![t.href] > 99 ? "99+" : badges![t.href]}
                    <span className="sr-only"> pengajuan menunggu verifikasi</span>
                  </span>
                )}
              </span>
              <span className="max-w-full truncate">{t.label}</span>
            </Link>
          );
        })}
        <button
          type="button"
          onClick={onAccount}
          aria-haspopup="dialog"
          aria-expanded={accountOpen}
          data-mobile-account-tab=""
          data-tab-active={accountOpen || !anyTab ? "true" : undefined}
          className={cell(accountOpen || !anyTab)}
        >
          <CircleUserRound className="h-5 w-5" strokeWidth={accountOpen || !anyTab ? 2.2 : 1.8} />
          <span className="max-w-full truncate">Akun</span>
        </button>
      </div>
    </nav>
  );
}

/** Halaman tanpa aksi tambah: FAB disembunyikan. (/tim: FAB hanya muncul untuk Super Admin lewat `data-fab-action`.) */
const FAB_HIDDEN = ["/sampah"];

/**
 * FAB `+` kontekstual: memicu tombol tambah utama halaman aktif (penanda `data-fab-action`).
 * Di Beranda tanpa penanda, FAB membuka form Tambah Tugas cepat dari shell.
 */
export function MobileFab({
  mainRef,
  onDefault,
  onPresenceChange,
}: {
  mainRef: React.RefObject<HTMLElement | null>;
  onDefault: (() => void) | null;
  /** Dipakai tombol AI melayang agar bergeser ke atas saat FAB `+` tampil. */
  onPresenceChange?: (visible: boolean) => void;
}) {
  const pathname = usePathname();
  const [label, setLabel] = useState<string | null>(null);
  const hidden = FAB_HIDDEN.some((p) => pathname.startsWith(p));

  useEffect(() => {
    const main = mainRef.current;
    if (hidden || !main) {
      setLabel(null);
      return;
    }
    let raf = 0;
    const scan = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const el = main.querySelector<HTMLElement>("[data-fab-action]");
        const usable = el && !el.matches(":disabled");
        setLabel(usable ? el.dataset.fabLabel || el.textContent?.trim() || "Tambah" : onDefault ? "Tambah Tugas" : null);
      });
    };
    scan();
    const mo = new MutationObserver(scan);
    mo.observe(main, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-fab-action", "disabled"] });
    return () => {
      mo.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [pathname, hidden, mainRef, onDefault]);

  useEffect(() => {
    onPresenceChange?.(Boolean(label));
  }, [label, onPresenceChange]);

  if (!label) return null;
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      data-mobile-fab=""
      onClick={() => {
        const el = mainRef.current?.querySelector<HTMLElement>("[data-fab-action]");
        if (el) el.click();
        else onDefault?.();
      }}
      className="fixed bottom-[calc(5.75rem+env(safe-area-inset-bottom))] right-4 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-[#0F4C3A] to-[#15634D] text-white shadow-[0_8px_24px_-6px_rgba(15,76,58,0.45)] transition active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/40 focus-visible:ring-offset-2 md:hidden print:hidden"
    >
      <Plus className="h-6 w-6" strokeWidth={2.2} />
    </button>
  );
}

export function MobileAccountSheet({
  open,
  onOpenChange,
  user,
  displayName,
  navItems,
  trashCount,
  exam,
  onNavigate,
  onGuide,
  onLogout,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user: { name: string; email: string; role: Role; avatarColor: string; division: string };
  displayName: string;
  navItems: NavItem[];
  trashCount: number;
  exam: null | { checked: boolean; disabled: boolean; loading: boolean; onToggle: (v: boolean) => void };
  onNavigate: (href: string) => void;
  onGuide: () => void;
  onLogout: () => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const tabHrefs = new Set(mobileTabsFor(user.role).map((t) => t.href));
  const rest = navItems.filter((i) => !tabHrefs.has(i.href));
  const row = "flex min-h-[52px] w-full items-center gap-3 px-3.5 py-2.5 text-left transition-colors active:bg-[#F8FAF9] focus-visible:bg-[#F8FAF9] focus-visible:outline-none";
  const chip = (on: boolean) => cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-full", on ? "bg-[#0F4C3A] text-white" : "bg-[#EEF5F2] text-[#0F4C3A]");
  const go = (href: string) => {
    onOpenChange(false);
    onNavigate(href);
    router.push(href);
  };

  return (
    <MobileSheet open={open} onOpenChange={onOpenChange} title="Akun & Menu" dataSheet="account">
      <div className="flex items-center gap-3 rounded-2xl border border-[#0F4C3A]/10 bg-[#F8FAF9] p-3.5">
        <UserAvatar name={user.name} avatarColor={user.avatarColor} size="md" />
        <div className="min-w-0">
          <p className="truncate font-heading text-[15px] font-bold text-[#0F172A]">{displayName}</p>
          <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[12px] text-[#64748B]">
            <span className={cn("inline-flex rounded-full px-1.5 py-0.5 text-[10.5px] font-semibold leading-none", ROLE_META[user.role]?.badgeClass ?? "bg-[#EEF5F2] text-[#0F4C3A]")}>
              {ROLE_META[user.role]?.label ?? user.role}
            </span>
            <span className="truncate">{user.division}</span>
          </p>
          <p className="mt-0.5 truncate text-[12px] text-[#64748B]">{user.email}</p>
        </div>
      </div>

      {exam && (
        <div className="mt-3">
          <ExamModeSwitch checked={exam.checked} disabled={exam.disabled} loading={exam.loading} onToggle={exam.onToggle} className="w-full" />
        </div>
      )}

      <p className="mb-1.5 mt-4 px-1 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">Menu Lainnya</p>
      <ul className="divide-y divide-[#0F4C3A]/[0.06] overflow-hidden rounded-2xl border border-[#0F4C3A]/10 bg-white">
        {rest.map((item) => {
          const Icon = item.icon;
          const on = isActive(pathname, item.href);
          return (
            <li key={item.href}>
              <button type="button" onClick={() => go(item.href)} aria-current={on ? "page" : undefined} className={row} data-account-link={item.href}>
                <span className={chip(on)}><Icon className="h-[18px] w-[18px]" strokeWidth={1.8} /></span>
                <span className={cn("min-w-0 flex-1 text-[14px]", on ? "font-semibold text-[#0F4C3A]" : "font-medium text-[#0F172A]")}>{item.label}</span>
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
              </button>
            </li>
          );
        })}
        <li>
          <button type="button" onClick={() => go("/sampah")} className={row} data-account-link="/sampah">
            <span className={chip(pathname.startsWith("/sampah"))}><Trash2 className="h-[18px] w-[18px]" strokeWidth={1.8} /></span>
            <span className="min-w-0 flex-1 text-[14px] font-medium text-[#0F172A]">Sampah &amp; Arsip</span>
            {trashCount > 0 && <span className="rounded-full bg-[#F1F5F9] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[#475569]">{trashCount}</span>}
            <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
          </button>
        </li>
      </ul>

      <ul className="mt-3 divide-y divide-[#0F4C3A]/[0.06] overflow-hidden rounded-2xl border border-[#0F4C3A]/10 bg-white">
        <li>
          <button type="button" onClick={() => { onOpenChange(false); onGuide(); }} className={row}>
            <span className={chip(false)}><Compass className="h-[18px] w-[18px]" strokeWidth={1.8} /></span>
            <span className="min-w-0 flex-1 text-[14px] font-medium text-[#0F172A]">Panduan Singkat</span>
            <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
          </button>
        </li>
        <li>
          <button type="button" onClick={() => go("/tentang")} className={row}>
            <span className={chip(false)}><ExternalLink className="h-[18px] w-[18px]" strokeWidth={1.8} /></span>
            <span className="min-w-0 flex-1 text-[14px] font-medium text-[#0F172A]">Halaman Publik</span>
            <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
          </button>
        </li>
        <li>
          <button type="button" onClick={() => { onOpenChange(false); onLogout(); }} className={row}>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#FEF6E7] text-[#B45309]"><LogOut className="h-[18px] w-[18px]" strokeWidth={1.8} /></span>
            <span className="min-w-0 flex-1 text-[14px] font-semibold text-[#B45309]">Keluar dari Akun</span>
          </button>
        </li>
      </ul>
    </MobileSheet>
  );
}
