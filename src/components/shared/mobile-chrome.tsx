"use client";

import React, { useEffect, useState } from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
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
import { ThemePreviewSwatches, ThemeSegmentedControl } from "@/components/shared/theme-control";
import { MobileSheet } from "@/components/shared/mobile-sheet";
import { InstallAppButton } from "@/components/pwa/install-app-button";
import { lensMemory } from "@/components/shared/mobile-chrome-store";
import { HelpTriggerButton } from "@/components/onboarding/HelpTriggerButton";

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
  onLogout,
  loading,
}: {
  title: string;
  user: { name: string; avatarColor: string; displayName: string; role: Role };
  onSearch: () => void;
  onAccount: () => void;
  onLogout: () => void;
  loading: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const sub = pathname === "/sampah" || pathname.split("/").filter(Boolean).length > 1;
  // Lingkaran kaca terpisah: kanvas halaman tetap terlihat di sela-selanya saat di-scroll.
  const orb =
    "pointer-events-auto inline-flex h-11 w-11 items-center justify-center rounded-full liquid-glass text-[#0F4C3A] transition active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/35 dark:text-emerald-200";

  return (
    <>
      {/* Scrim di belakang kapsul kaca: pekat sampai batas bawah kapsul (teks tergulir tidak tembus), lalu memudar singkat. */}
      <div
        aria-hidden
        data-topbar-scrim=""
        className="topbar-scrim pointer-events-none fixed inset-x-0 top-0 z-30 h-[calc(78px+env(safe-area-inset-top))] md:hidden print:hidden"
      />
      <header
        data-mobile-topbar=""
        className="pointer-events-none fixed inset-x-0 top-0 z-40 grid grid-cols-[1fr_auto_1fr] items-center gap-2 px-3 pt-[calc(0.65rem+env(safe-area-inset-top))] md:hidden print:hidden"
      >
        <div className="pointer-events-none flex items-center gap-2 justify-self-start">
          {sub ? (
            <button
              type="button"
              aria-label="Kembali"
              onClick={() => (window.history.length > 1 ? router.back() : router.push("/"))}
              className={orb}
            >
              <ArrowLeft className="h-[19px] w-[19px]" strokeWidth={2} />
            </button>
          ) : (
            <button type="button" aria-label="Pencarian Cepat" onClick={onSearch} className={orb} data-tour="shell-search">
              <Search className="h-[19px] w-[19px]" strokeWidth={2} />
            </button>
          )}
          <HelpTriggerButton variant="orb" />
        </div>
        <h1
          data-topbar-title=""
          className="liquid-glass pointer-events-auto flex min-w-0 max-w-[36vw] items-center justify-center gap-1.5 justify-self-center rounded-full px-4 py-2 text-center font-heading text-[15px] font-semibold tracking-tight !text-[#0F4C3A] dark:!text-emerald-50"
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
              <KaryaKitaAIIcon size={28} />
            </button>
          )}
          <AvatarQuickMenu user={user} onAccount={onAccount} onLogout={onLogout} />
        </div>
      </header>
    </>
  );
}

/**
 * Menu avatar Top Bar (1 ketuk): tema Terang | Gelap | Otomatis langsung di atas pintasan Akun & Keluar.
 * Top Bar tetap 4 elemen; tidak ada tombol tema tambahan di kapsul kaca.
 */
function AvatarQuickMenu({
  user,
  onAccount,
  onLogout,
}: {
  user: { name: string; avatarColor: string; displayName: string; role: Role };
  onAccount: () => void;
  onLogout: () => void;
}) {
  const item =
    "flex min-h-[46px] cursor-pointer select-none items-center gap-3 rounded-[14px] px-3 text-[14px] font-medium outline-none transition-colors data-[highlighted]:bg-[#0F4C3A]/[0.08] dark:data-[highlighted]:bg-white/[0.07]";
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          aria-label="Buka menu akun & tema"
          data-topbar-avatar=""
          className="liquid-glass pointer-events-auto h-11 w-11 overflow-hidden rounded-full p-0.5 transition active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/35"
        >
          <UserAvatar name={user.name} avatarColor={user.avatarColor} size="sm" className="h-full w-full text-[13px] ring-0" />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={10}
          collisionPadding={12}
          data-avatar-menu=""
          className="liquid-glass z-[60] w-[min(300px,calc(100vw-24px))] rounded-[22px] p-2 text-[#1D1D1F] data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 dark:text-[#F1F5F9]"
        >
          <div className="flex items-center gap-2.5 px-2 pb-2.5 pt-1.5">
            <UserAvatar name={user.name} avatarColor={user.avatarColor} size="sm" />
            <div className="min-w-0">
              <p className="truncate text-[14px] font-semibold">{user.displayName}</p>
              <p className="truncate text-[11.5px] text-[#64748B]">{ROLE_META[user.role]?.label ?? user.role}</p>
            </div>
          </div>
          <div className="px-1 pb-2">
            <p className="mb-1.5 px-1 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">Tema Tampilan</p>
            <ThemeSegmentedControl size="sm" />
          </div>
          <DropdownMenu.Separator className="mx-1 my-1 h-px bg-black/[0.07] dark:bg-white/10" />
          <DropdownMenu.Item onSelect={onAccount} className={item} data-avatar-menu-account="">
            <CircleUserRound className="h-[18px] w-[18px] text-[#0F4C3A] dark:text-[#34D399]" strokeWidth={1.8} />
            <span className="flex-1">Akun &amp; Menu</span>
            <ChevronRight className="h-4 w-4 text-slate-400" />
          </DropdownMenu.Item>
          <DropdownMenu.Item onSelect={onLogout} className={cn(item, "text-[#B45309]")} data-avatar-menu-logout="">
            <LogOut className="h-[18px] w-[18px]" strokeWidth={1.8} />
            <span className="flex-1 font-semibold">Keluar dari Akun</span>
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

export function MobileBottomNav({
  role,
  user,
  badges,
  accountOpen,
  onAccount,
  navigatingHref,
  onNavigate,
}: {
  role: Role;
  /** Foto/inisial mini di tab Akun. */
  user?: { name: string; avatarColor: string };
  /** Angka kecil di pojok ikon tab (mis. pengajuan kas menunggu di tab Pembukuan). */
  badges?: Record<string, number>;
  accountOpen: boolean;
  onAccount: () => void;
  navigatingHref: string | null;
  onNavigate: (href: string) => void;
}) {
  const pathname = usePathname();
  const tabs = mobileTabsFor(role);
  const routeIndex = tabs.findIndex((t) => isActive(pathname, t.href));
  const pendingIndex = navigatingHref ? tabs.findIndex((t) => t.href === navigatingHref) : -1;
  const accountOn = accountOpen || routeIndex < 0;
  // Lensa mengikuti tab yang baru diketuk (optimistis), lalu tab rute aktif; Akun = indeks 4.
  const target = accountOpen ? 4 : pendingIndex >= 0 ? pendingIndex : routeIndex >= 0 ? routeIndex : 4;

  // Lensa mulai dari posisi tab sebelumnya (diingat lintas pasang-ulang shell), lalu meluncur ke target.
  const [lens, setLens] = useState<number>(() => lensMemory.visual() ?? target);
  const [pressed, setPressed] = useState(false);
  useEffect(() => {
    if (lens === target) {
      if (lensMemory.visual() === null) lensMemory.moveTo(target);
      return;
    }
    const raf = requestAnimationFrame(() => {
      lensMemory.moveTo(target);
      setLens(target);
    });
    return () => cancelAnimationFrame(raf);
  }, [target, lens]);

  const press = {
    onPointerDown: () => setPressed(true),
    onPointerUp: () => setPressed(false),
    onPointerCancel: () => setPressed(false),
    onPointerLeave: () => setPressed(false),
  };
  const cell = (on: boolean) =>
    cn(
      "relative z-10 flex h-full min-w-0 flex-col items-center justify-center gap-1 rounded-full text-[10.5px] leading-tight tracking-[-0.01em] whitespace-nowrap transition-colors duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/35 dark:focus-visible:ring-[#34D399]/40",
      on ? "font-semibold text-[#0F4C3A] dark:text-white" : "font-medium text-[#64748B] dark:text-[#94A3B8]",
    );
  const iconTone = (on: boolean) => (on ? "dark:text-[#34D399]" : "");

  return (
    <nav
      aria-label="Navigasi Bawah Seluler"
      data-mobile-bottom-nav=""
      className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+10px)] z-40 md:hidden print:hidden"
    >
      <div
        data-tab-capsule=""
        className="kk-dock relative mx-auto grid h-[66px] max-w-md grid-cols-5 items-center rounded-full px-1.5 py-1.5"
      >
        {/* Lensa kaca cembung: satu elemen yang meluncur antar tab (transform berbasis indeks). */}
        <span
          aria-hidden
          data-tab-lens=""
          data-lens-index={lens}
          data-lens-pressed={pressed ? "true" : undefined}
          className="kk-lens pointer-events-none absolute bottom-1.5 left-1.5 top-1.5 rounded-full"
          style={{
            width: "calc((100% - 0.75rem) / 5)",
            transform: `translateX(${lens * 100}%) scale(${pressed ? 1.06 : 1})`,
          }}
        />
        {tabs.map((t, i) => {
          const Icon = t.icon;
          const on = !accountOpen && routeIndex === i;
          const pending = pendingIndex === i && !on;
          const badge = badges?.[t.href] ?? 0;
          return (
            <Link
              key={t.href}
              href={t.href}
              aria-current={on ? "page" : undefined}
              data-tab-active={on ? "true" : undefined}
              onClick={() => onNavigate(t.href)}
              {...press}
              className={cn(cell(on || pending))}
            >
              <span className={cn("relative", iconTone(on || pending))}>
                {pending ? (
                  <Loader2 className="h-[21px] w-[21px] animate-spin" strokeWidth={2.2} />
                ) : (
                  <Icon className="h-[21px] w-[21px]" strokeWidth={on ? 2.2 : 1.8} />
                )}
                {badge > 0 && (
                  <span
                    data-nav-badge={t.href}
                    className="absolute -right-3 -top-1.5 inline-flex h-[16px] min-w-[16px] items-center justify-center rounded-full bg-[#0F4C3A] px-1.5 text-[9.5px] font-bold leading-none tabular-nums text-white ring-2 ring-white dark:bg-[#10B981] dark:ring-[#0C1714]"
                  >
                    {badge > 99 ? "99+" : badge}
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
          {...press}
          aria-haspopup="dialog"
          aria-expanded={accountOpen}
          data-mobile-account-tab=""
          data-tab-active={accountOn ? "true" : undefined}
          className={cell(accountOn)}
        >
          {user ? (
            <span
              data-account-avatar=""
              className={cn(
                "inline-flex h-[22px] w-[22px] overflow-hidden rounded-full ring-[1.5px]",
                accountOn ? "ring-[#0F4C3A] dark:ring-[#34D399]" : "ring-white/90 dark:ring-white/25",
              )}
            >
              <UserAvatar name={user.name} avatarColor={user.avatarColor} size="sm" className="h-full w-full object-cover text-[9px] ring-0" />
            </span>
          ) : (
            <CircleUserRound className={cn("h-[21px] w-[21px]", iconTone(accountOn))} strokeWidth={accountOn ? 2.2 : 1.8} />
          )}
          <span>Akun</span>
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
  // Tombol tambah berlabel penuh di halaman (data-fab-inline) yang masih terlihat → FAB disembunyikan
  // agar tidak pernah ada dua tombol tambah sekaligus di layar.
  const [inlineVisible, setInlineVisible] = useState(false);
  const hidden = FAB_HIDDEN.some((p) => pathname.startsWith(p));

  useEffect(() => {
    const main = mainRef.current;
    if (hidden || !main) {
      setLabel(null);
      return;
    }
    let raf = 0;
    let watched: HTMLElement | null = null;
    setInlineVisible(false); // status halaman sebelumnya tidak boleh terbawa saat pindah halaman
    const io = new IntersectionObserver((entries) => setInlineVisible(entries.some((e) => e.isIntersecting)));
    const scan = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const el = main.querySelector<HTMLElement>("[data-fab-action]");
        const usable = el && !el.matches(":disabled");
        setLabel(usable ? el.dataset.fabLabel || el.textContent?.trim() || "Tambah" : onDefault ? "Tambah Tugas" : null);
        const inline = el && el.hasAttribute("data-fab-inline") ? el : null;
        if (inline !== watched) {
          if (watched) io.unobserve(watched);
          watched = inline;
          if (inline) io.observe(inline);
          else setInlineVisible(false);
        }
      });
    };
    scan();
    const mo = new MutationObserver(scan);
    mo.observe(main, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-fab-action", "disabled"] });
    return () => {
      mo.disconnect();
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [pathname, hidden, mainRef, onDefault]);

  const show = Boolean(label) && !inlineVisible;
  useEffect(() => {
    onPresenceChange?.(show);
  }, [show, onPresenceChange]);

  if (!show || !label) return null;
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
      className="fixed bottom-[calc(env(safe-area-inset-bottom)+84px)] right-4 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-[#0F4C3A] to-[#15634D] text-white shadow-[0_8px_24px_-6px_rgba(15,76,58,0.45)] transition active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/40 focus-visible:ring-offset-2 md:hidden print:hidden"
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

      <section className="mt-3 rounded-2xl border border-[#0F4C3A]/10 bg-white p-3.5" data-account-theme="">
        <div className="mb-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="font-heading text-[14.5px] font-semibold text-[#0F172A]">Tampilan &amp; Tema</p>
            <p className="mt-0.5 text-[12px] leading-snug text-[#64748B]">Otomatis mengikuti pengaturan terang/gelap perangkat Anda.</p>
          </div>
        </div>
        <ThemePreviewSwatches />
        <ThemeSegmentedControl className="mt-3" />
        <InstallAppButton variant="mobile" className="mt-3" />
      </section>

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
