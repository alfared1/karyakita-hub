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
  const btn = "inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white transition active:scale-95 active:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60";

  return (
    <header
      data-mobile-topbar=""
      className="sticky top-0 z-30 grid grid-cols-[1fr_auto_1fr] items-center gap-1 bg-gradient-to-r from-[#0F4C3A] to-[#15634D] px-3 pb-2 pt-[calc(0.5rem+env(safe-area-inset-top))] text-white md:hidden print:hidden"
    >
      {sub ? (
        <button
          type="button"
          aria-label="Kembali"
          onClick={() => (window.history.length > 1 ? router.back() : router.push("/"))}
          className={cn(btn, "justify-self-start")}
        >
          <ArrowLeft className="h-[18px] w-[18px]" strokeWidth={2} />
        </button>
      ) : (
        <button type="button" aria-label="Pencarian Cepat" onClick={onSearch} className={cn(btn, "justify-self-start")}>
          <Search className="h-[18px] w-[18px]" strokeWidth={2} />
        </button>
      )}
      <h1 data-topbar-title="" className="flex min-w-0 max-w-[48vw] items-center justify-center gap-1.5 text-center font-heading text-[16px] font-semibold tracking-[-0.01em] !text-white">
        <span className="truncate">{title}</span>
        {loading && <Loader2 aria-label="Memuat" className="h-3.5 w-3.5 shrink-0 animate-spin text-white/80" strokeWidth={2} />}
      </h1>
      <div className="flex items-center justify-end gap-2">
        {!pathname.startsWith("/asisten") && (
          <button
            type="button"
            aria-label="Buka KaryaKita AI Asisten"
            aria-haspopup="dialog"
            onClick={toggleAIAssistant}
            data-topbar-ai=""
            className="inline-flex h-10 min-h-[40px] w-10 min-w-[40px] items-center justify-center rounded-full bg-white/15 transition hover:bg-white/25 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
          >
            <KaryaKitaAIIcon size={26} variant="inverse" />
          </button>
        )}
        <button type="button" aria-label="Buka akun & menu lainnya" onClick={onAccount} className="rounded-full ring-2 ring-white/30 transition active:scale-95 focus-visible:outline-none focus-visible:ring-white/70">
          <UserAvatar name={user.name} avatarColor={user.avatarColor} size="sm" />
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
  const cell = "relative flex h-14 flex-col items-center justify-center gap-0.5 text-[11px] transition-colors active:bg-[#F8FAF9] focus-visible:outline-none focus-visible:bg-[#F8FAF9]";
  const bar = (on: boolean) => <span aria-hidden className={cn("absolute inset-x-4 top-0 h-[2px] rounded-full", on ? "bg-[#0F4C3A]" : "bg-transparent")} />;

  return (
    <nav
      aria-label="Navigasi Bawah Seluler"
      data-mobile-bottom-nav=""
      className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-[#0F4C3A]/10 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden print:hidden"
    >
      {tabs.map((t) => {
        const Icon = t.icon;
        const on = !accountOpen && isActive(pathname, t.href);
        const pending = navigatingHref === t.href;
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={on ? "page" : undefined}
            onClick={() => onNavigate(t.href)}
            className={cn(cell, on || pending ? "font-semibold text-[#0F4C3A]" : "font-medium text-[#64748B]")}
          >
            {bar(on)}
            <span className="relative">
              {pending ? <Loader2 className="h-5 w-5 animate-spin" strokeWidth={2} /> : <Icon className="h-5 w-5" strokeWidth={on ? 2.2 : 1.8} />}
              {(badges?.[t.href] ?? 0) > 0 && (
                <span
                  data-nav-badge={t.href}
                  className="absolute -right-2.5 -top-1.5 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#B45309] px-1 text-[10px] font-bold leading-none tabular-nums text-white ring-2 ring-white"
                >
                  {badges![t.href] > 99 ? "99+" : badges![t.href]}
                  <span className="sr-only"> pengajuan menunggu verifikasi</span>
                </span>
              )}
            </span>
            <span>{t.label}</span>
          </Link>
        );
      })}
      <button
        type="button"
        onClick={onAccount}
        aria-haspopup="dialog"
        aria-expanded={accountOpen}
        data-mobile-account-tab=""
        className={cn(cell, accountOpen || !anyTab ? "font-semibold text-[#0F4C3A]" : "font-medium text-[#64748B]")}
      >
        {bar(accountOpen || !anyTab)}
        <CircleUserRound className="h-5 w-5" strokeWidth={accountOpen || !anyTab ? 2.2 : 1.8} />
        <span>Akun</span>
      </button>
    </nav>
  );
}

/** Halaman baca saja atau tanpa aksi tambah: FAB disembunyikan. */
const FAB_HIDDEN = ["/tim", "/sampah"];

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
      className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] right-4 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-[#0F4C3A] to-[#15634D] text-white shadow-[0_8px_24px_-6px_rgba(15,76,58,0.45)] transition active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/40 focus-visible:ring-offset-2 md:hidden print:hidden"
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
