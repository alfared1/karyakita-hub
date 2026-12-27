"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  BriefcaseBusiness,
  CheckCircle2,
  CheckSquare,
  ChevronUp,
  Compass,
  ExternalLink,
  FileBarChart2,
  HandCoins,
  QrCode,
  GraduationCap,
  Sheet,
  Newspaper,
  Home,
  Loader2,
  LogOut,
  Menu,
  MessageSquareText,
  Plus,
  Search,
  Trash2,
  Users,
  X,
  PieChart as PieChartIcon,
  Table2,
} from "lucide-react";
import { Role } from "@prisma/client";
import { ScrollFadeArea } from "@/components/shared/scroll-fade";
import { MobileAccountSheet, MobileBottomNav, MobileFab, MobileTopBar } from "@/components/shared/mobile-chrome";
import { publishMobileChrome } from "@/components/shared/mobile-chrome-store";
import { TaskCreatedToast, announceTaskCreated } from "@/components/tugas/task-created-toast";
import type { ShareableTask } from "@/lib/shareTaskToWhatsApp";
import { KaryaLogo } from "@/components/shared/karya-logo";
import { FirstRunOnboarding } from "@/components/FirstRunOnboarding";
import { OPEN_GUIDE_EVENT, OnboardingProvider } from "@/components/onboarding/OnboardingProvider";
import { PageWelcomeStrip } from "@/components/onboarding/PageWelcomeStrip";
import { HelpTriggerButton } from "@/components/onboarding/HelpTriggerButton";
import type { OnboardingState } from "@/lib/onboarding-state";
import { LogoutConfirmDialog } from "@/components/auth/logout-dialog";
import { TaskCreateDialog, type TaskComposerPrefill } from "@/components/tugas/task-create-dialog";
import { QUICK_TASK_EVENT, type QuickTaskRequest } from "@/lib/quick-task-event";
import { getSprintWeekFromDate } from "@/lib/sprint-week";
import { FloatingAIAssistant } from "@/components/FloatingAIAssistant";
import { UserAvatar } from "@/components/shared/user-avatar";
import { CommandSearch } from "@/components/shared/command-search";
import { AutoLiveSync, notifyWorkspaceMutation } from "@/components/shared/auto-live-sync";
import { ExamModeSwitch } from "@/components/shared/exam-mode-switch";
import { ThemeSegmentedControl } from "@/components/shared/theme-control";
import { InstallAppButton } from "@/components/pwa/install-app-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PullDownMenu } from "@/components/ui/pulldown-menu";
import { getCoFounderProfile } from "@/lib/team-profiles";
import { ROLE_META } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { FINANCE_PENDING_EVENT } from "@/lib/finance-events";

interface AppShellProps {
  children: React.ReactNode;
  user: {
    id: string;
    hasCompletedOnboarding: boolean;
    name: string;
    fullName: string;
    email: string;
    role: Role;
    division: string;
    avatarColor: string;
    isCoFounder?: boolean;
    onboardingState?: OnboardingState;
  };
  activeSprint?: {
    id: string;
    title: string;
    isAcademicFreeze: boolean;
  } | null;
  sprints?: Array<{ id: string; title: string }>;
  teamMembers?: Array<{ id: string; name: string; division: string }>;
  trashCount?: number;
  /** Jumlah pengajuan Maker-Checker PENDING (badge menu Pembukuan, hanya CEO & CFO). */
  financePendingCount?: number;
}

const NAV_ITEMS: Array<{ href: string; label: string; mobileLabel: string; icon: React.ElementType; roles?: Role[]; coFounderOnly?: boolean }> = [
  { href: "/", label: "Beranda", mobileLabel: "Beranda", icon: Home },
  { href: "/tugas", label: "Papan Tugas", mobileLabel: "Tugas", icon: CheckSquare },
  { href: "/tim", label: "Program Kerja Tim", mobileLabel: "Tim", icon: Users },
  { href: "/klien", label: "Prospek Klien", mobileLabel: "Prospek", icon: BriefcaseBusiness },
  // Satu alur keuangan: Pembukuan (baca-tulis + Persetujuan Kas, khusus CEO & CFO) dan Laporan Keuangan (semua Co-Founder).
  { href: "/spreadsheets", label: "Pembukuan", mobileLabel: "Pembukuan", icon: Sheet, roles: [Role.SUPER_ADMIN, Role.FINANCE_ADMIN] },
  { href: "/laporan-keuangan", label: "Laporan Keuangan", mobileLabel: "Laporan", icon: FileBarChart2 },
  // Bagi Hasil Syirkah: 7 Co-Founder (slip & ledger transparan) + CEO & CFO (Maker-Checker).
  { href: "/bagi-hasil", label: "Bagi Hasil Syirkah", mobileLabel: "Bagi Hasil", icon: HandCoins, coFounderOnly: true },
  { href: "/studio-data", label: "Studio Data", mobileLabel: "Studio", icon: PieChartIcon },
  { href: "/lembar-kerja", label: "Lembar Kerja", mobileLabel: "Lembar", icon: Table2 },
  { href: "/pengaturan-pembayaran", label: "Pengaturan Pembayaran", mobileLabel: "Pembayaran", icon: QrCode },
  { href: "/monev", label: "Media & Monev", mobileLabel: "Monev", icon: BarChart3 },
  { href: "/asisten", label: "Asisten AI", mobileLabel: "Asisten", icon: MessageSquareText },
  { href: "/ai-academy-cms", label: "AI Academy CMS", mobileLabel: "Academy", icon: GraduationCap },
  { href: "/articles", label: "Artikel & Rilis", mobileLabel: "Artikel", icon: Newspaper },
];

export function AppShell({
  children,
  user,
  activeSprint,
  teamMembers = [],
  trashCount = 0,
  financePendingCount = 0,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [navigatingHref, setNavigatingHref] = useState<string | null>(null);
  const [onboardingOpen, setOnboardingOpen] = useState(
    user.hasCompletedOnboarding === false
  );
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [examMode, setExamMode] = useState(activeSprint?.isAcademicFreeze ?? false);
  const [togglingExam, setTogglingExam] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const mainRef = useRef<HTMLElement>(null);
  const [pendingFinance, setPendingFinance] = useState(financePendingCount);

  useEffect(() => setPendingFinance(financePendingCount), [financePendingCount]);
  useEffect(() => {
    // Antrean Persetujuan Kas / form pengajuan mengabarkan jumlah PENDING terbaru tanpa muat ulang halaman.
    const onPending = (e: Event) => {
      const n = (e as CustomEvent<number>).detail;
      if (typeof n === "number" && Number.isFinite(n)) setPendingFinance(Math.max(0, n));
    };
    window.addEventListener(FINANCE_PENDING_EVENT, onPending);
    return () => window.removeEventListener(FINANCE_PENDING_EVENT, onPending);
  }, []);
  // Snapshot chrome mobile untuk skeleton loading: Top Bar & Bottom Nav tetap tampil saat pindah halaman.
  useEffect(() => {
    publishMobileChrome({
      role: user.role,
      user: { name: user.name, avatarColor: user.avatarColor },
      badges: { "/spreadsheets": pendingFinance },
    });
  }, [user.role, user.name, user.avatarColor, pendingFinance]);
  const navBadge = (href: string) => (href === "/spreadsheets" && pendingFinance > 0 ? pendingFinance : 0);

  // Quick Add Task modal state
  const [quickTaskOpen, setQuickTaskOpen] = useState(false);
  const [fabVisible, setFabVisible] = useState(false);

  const canToggleExam = user.role === "SUPER_ADMIN" || user.role === "OPS_ADMIN";
  const activeProfile = getCoFounderProfile(user.name, user.division);

  useEffect(() => {
    setNavigatingHref(null);
  }, [pathname]);

  useEffect(() => {
    setExamMode(activeSprint?.isAcademicFreeze ?? false);
  }, [activeSprint?.isAcademicFreeze]);

  const [quickPrefill, setQuickPrefill] = useState<(TaskComposerPrefill & { stay?: boolean }) | null>(null);
  const openQuickTask = useCallback(() => {
    setQuickPrefill(null);
    setQuickTaskOpen(true);
  }, []);

  // Kalender Beranda → "+ Tambah Tugas": tenggat & Pekan Sprint terisi dari tanggal terpilih.
  useEffect(() => {
    const onRequest = (e: Event) => {
      const { dueDate, stay } = (e as CustomEvent<QuickTaskRequest>).detail;
      setQuickPrefill({ title: "", description: "", assignScope: "INDIVIDUAL", assigneeId: null, dueDate, week: getSprintWeekFromDate(dueDate), stay });
      setQuickTaskOpen(true);
    };
    window.addEventListener(QUICK_TASK_EVENT, onRequest);
    return () => window.removeEventListener(QUICK_TASK_EVENT, onRequest);
  }, []);

  function startRouteFeedback(href: string) {
    const targetPath = href.split("?")[0];
    if (targetPath !== pathname) {
      setNavigatingHref(targetPath);
    }
  }

  function showToast(message: string) {
    setToastMessage(message);
    setTimeout(() => {
      setToastMessage((prev) => (prev === message ? null : prev));
    }, 3600);
  }

  function openGuideDrawer() {
    setMobileMenuOpen(false);
    window.dispatchEvent(new Event(OPEN_GUIDE_EVENT));
  }

  function handleReplayGuide() {
    setMobileMenuOpen(false);
    setOnboardingOpen(true);
    fetch("/api/user/onboarding-complete", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ completed: false }),
    }).catch(() => null);
  }

  async function handleToggleExam(nextValue: boolean) {
    if (!activeSprint || !canToggleExam) return;
    setTogglingExam(true);
    setExamMode(nextValue);
    try {
      const res = await fetch(`/api/sprints/${activeSprint.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isAcademicFreeze: nextValue }),
      });
      if (!res.ok) {
        setExamMode(!nextValue);
        return;
      }
      notifyWorkspaceMutation();
      router.refresh();
    } catch {
      setExamMode(!nextValue);
    } finally {
      setTogglingExam(false);
    }
  }

  function handleQuickCreated(task: ShareableTask) {
    setQuickTaskOpen(false);
    notifyWorkspaceMutation();
    if (quickPrefill?.stay) {
      // Dari Kalender Beranda: tetap di halaman; titik tugas baru muncul lewat refresh data server.
      setQuickPrefill(null);
      announceTaskCreated(task, { persist: false });
      router.refresh();
      return;
    }
    // Toast "Tugas dibuat · Bagikan ke WA": ikut pindah halaman lewat sessionStorage bila perlu.
    announceTaskCreated(task, { persist: pathname !== "/tugas" });
    if (pathname !== "/tugas") {
      router.push(`/tugas?taskId=${task.id}`);
    } else {
      router.refresh();
    }
  }

  const visibleNav = NAV_ITEMS.filter(
    (item) =>
      (!item.roles || item.roles.includes(user.role)) &&
      (!item.coFounderOnly || user.isCoFounder || user.role === Role.SUPER_ADMIN || user.role === Role.FINANCE_ADMIN)
  );
  const currentNav = pathname.startsWith("/sampah")
    ? { label: "Sampah & Arsip" }
    : visibleNav.find((item) =>
        item.href === "/" ? pathname === "/" : pathname.startsWith(item.href)
      ) ?? visibleNav[0];

  const SidebarContent = (
    <div className="flex h-full flex-col px-3.5 py-5">
      <Link
        href="/"
        onClick={() => setMobileMenuOpen(false)}
        className="mb-6 flex shrink-0 items-center gap-3 px-2.5"
      >
        <KaryaLogo size={36} className="shrink-0 shadow-sm" />
        <div className="min-w-0">
          <p className="font-heading text-[15px] font-bold tracking-[-0.02em] text-[#1D1D1F]">
            KaryaKita Hub
          </p>
          <p className="text-[11.5px] text-[#6E6E73]">Venture Studio · v2.0</p>
        </div>
      </Link>

      <div className="mb-1.5 shrink-0 px-2.5">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73]">
          Navigasi Utama
        </p>
      </div>

      <ScrollFadeArea className="-mx-1.5 min-h-0 flex-1 px-1.5 py-1">
        <nav className="space-y-1" aria-label="Menu Utama">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            const isPending = navigatingHref === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => {
                  setMobileMenuOpen(false);
                  startRouteFeedback(item.href);
                }}
                className={cn(
                  "flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-[14px] font-medium transition-all active:scale-[0.985]",
                  active
                    ? "bg-[#0F4C3A] text-white shadow-sm"
                    : isPending
                    ? "bg-[#EEF5F2] text-[#0F4C3A]"
                    : "text-[#1D1D1F]/80 hover:bg-black/[0.045] hover:text-[#1D1D1F]"
                )}
              >
                <span className="flex min-w-0 items-center gap-3">
                  <Icon
                    className={cn(
                      "h-[18px] w-[18px] shrink-0",
                      active ? "text-white" : isPending ? "text-[#0F4C3A]" : "text-[#6E6E73]"
                    )}
                    strokeWidth={1.75}
                  />
                  <span className="line-clamp-2 leading-snug">{item.label}</span>
                </span>
                {isPending ? (
                  <Loader2
                    className="h-3.5 w-3.5 shrink-0 animate-spin text-[#0F4C3A]"
                    strokeWidth={2}
                  />
                ) : navBadge(item.href) > 0 ? (
                  <span
                    data-nav-badge={item.href}
                    className="inline-flex min-w-[20px] shrink-0 items-center justify-center rounded-full bg-[#B45309] px-1.5 py-0.5 text-[11px] font-bold leading-none tabular-nums text-white"
                  >
                    <span className="sr-only">, </span>
                    {navBadge(item.href)}
                    <span className="sr-only"> pengajuan menunggu verifikasi</span>
                  </span>
                ) : null}
              </Link>
            );
          })}
        </nav>
      </ScrollFadeArea>

      <div className="mt-3 shrink-0 space-y-2.5 border-t border-[var(--ios-hairline)] pt-4">
        <Link
          href="/sampah"
          onClick={() => {
            setMobileMenuOpen(false);
            startRouteFeedback("/sampah");
          }}
          className={cn(
            "flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-[13.5px] font-medium transition-all active:scale-[0.985]",
            pathname.startsWith("/sampah")
              ? "bg-[#0F4C3A] text-white shadow-sm"
              : "text-[#6E6E73] hover:bg-black/[0.045] hover:text-[#1D1D1F]"
          )}
        >
          <span className="flex items-center gap-2.5">
            <Trash2 className="h-4 w-4 shrink-0" strokeWidth={1.75} />
            <span>Sampah &amp; Arsip</span>
          </span>
          {trashCount > 0 && (
            <span
              data-sidebar-trash-count={trashCount}
              className={cn(
                "rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums",
                pathname.startsWith("/sampah")
                  ? "bg-white/20 text-white"
                  : "bg-[#767680]/[0.14] text-[#3A3A3C]"
              )}
            >
              {trashCount}
            </span>
          )}
        </Link>

        {activeSprint && (
          <ExamModeSwitch
            checked={examMode}
            disabled={!canToggleExam}
            loading={togglingExam}
            onToggle={handleToggleExam}
            className="w-full"
          />
        )}

        <div data-sidebar-theme="">
          <p className="mb-1.5 px-1 text-[10.5px] font-semibold uppercase tracking-wider text-[#6E6E73]">Tema</p>
          <ThemeSegmentedControl size="sm" />
          <InstallAppButton variant="desktop" className="mt-2" />
        </div>

        <PullDownMenu
          side="top"
          align="start"
          trigger={
            <button
              type="button"
              className="flex min-h-[48px] w-full items-center justify-between gap-2 rounded-[14px] bg-white/85 px-2.5 py-2 text-left transition-all hover:bg-white active:scale-[0.98]"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <UserAvatar
                  name={user.name}
                  avatarColor={user.avatarColor}
                  size="md"
                />
                <div className="min-w-0">
                  <p className="truncate text-[13.5px] font-semibold text-[#1D1D1F]">
                    {user.fullName || activeProfile?.displayName || user.name}
                  </p>
                  <div className="mt-0.5 flex items-center gap-1.5">
                    <span
                      className={cn(
                        "inline-flex shrink-0 items-center rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-none",
                        ROLE_META[user.role]?.badgeClass ?? "bg-[#EEF5F2] text-[#0F4C3A]"
                      )}
                    >
                      {ROLE_META[user.role]?.label ?? user.role}
                    </span>
                    <span className="truncate text-[11px] text-[#6E6E73]">
                      {user.email}
                    </span>
                  </div>
                </div>
              </div>
              <ChevronUp className="h-4 w-4 shrink-0 text-[#6E6E73]" strokeWidth={1.75} />
            </button>
          }
          items={[
            {
              label: "Panduan Halaman",
              icon: <Compass className="h-4 w-4 text-[#0F4C3A]" strokeWidth={1.75} />,
              onSelect: openGuideDrawer,
            },
            {
              label: "Halaman Publik",
              icon: <ExternalLink className="h-4 w-4 text-[#6E6E73]" strokeWidth={1.75} />,
              onSelect: () => {
                setMobileMenuOpen(false);
                router.push("/tentang");
              },
            },
            {
              label: "Keluar dari Akun",
              icon: <LogOut className="h-4 w-4" strokeWidth={1.75} />,
              destructive: true,
              separatorBefore: true,
              onSelect: () => {
                setMobileMenuOpen(false);
                setLogoutOpen(true);
              },
            },
          ]}
        />
      </div>
    </div>
  );

  return (
    <OnboardingProvider
      userId={user.id}
      role={user.role}
      isCoFounder={!!user.isCoFounder}
      initialState={user.onboardingState}
      onReplayWelcome={handleReplayGuide}
    >
    <div className="min-h-screen overflow-x-hidden supports-[overflow:clip]:overflow-x-clip">
      <AutoLiveSync />
      {navigatingHref && (
        <div
          aria-live="polite"
          className="fixed inset-x-0 top-0 z-50 h-[2.5px] overflow-hidden bg-[#0F4C3A]/15"
        >
          <div className="animate-apple-progress h-full w-full bg-[#0F4C3A]" />
        </div>
      )}
      <CommandSearch open={searchOpen} onOpenChange={setSearchOpen} viewer={{ role: user.role, isCoFounder: !!user.isCoFounder }} />
      <LogoutConfirmDialog
        open={logoutOpen}
        onOpenChange={setLogoutOpen}
        name={user.name}
        fullName={user.fullName}
        email={user.email}
        avatarColor={user.avatarColor}
        roleLabel={ROLE_META[user.role]?.label}
      />
      <FirstRunOnboarding
        open={onboardingOpen}
        onOpenChange={setOnboardingOpen}
        user={{
          name: user.name,
          fullName: user.fullName,
          division: user.division,
        }}
        onShowToast={showToast}
      />

      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-20 right-4 z-50 flex items-center gap-2 rounded-full border border-[#0F4C3A]/15 bg-white px-4 py-2.5 max-md:bottom-[calc(13rem+env(safe-area-inset-bottom))] max-md:left-4 text-[13.5px] font-medium text-[#1D1D1F] shadow-xl lg:bottom-24 lg:right-6 animate-in fade-in-0 slide-in-from-bottom-3"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0F4C3A]" strokeWidth={1.75} />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Sidebar Desktop (w-60, frosted glass) */}
      <aside className="apple-glass fixed inset-y-0 left-0 z-30 hidden w-60 border-r border-black/[0.06] lg:block print:hidden">
        {SidebarContent}
      </aside>

      {/* Drawer Sidebar Mobile */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-black/25 backdrop-blur-sm"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="apple-glass relative z-10 h-full w-72 border-r border-black/[0.08] shadow-xl">
            <Button
              type="button"
              variant="glass"
              size="icon-sm"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Tutup menu"
              className="absolute right-3 top-4"
            >
              <X className="h-4 w-4" strokeWidth={1.75} />
            </Button>
            {SidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-h-screen flex-col lg:pl-60 print:pl-0">
        <MobileTopBar
          title={("mobileLabel" in currentNav && currentNav.mobileLabel) || currentNav.label}
          user={{ name: user.name, avatarColor: user.avatarColor, role: user.role, displayName: user.fullName || activeProfile?.displayName || user.name }}
          loading={Boolean(navigatingHref)}
          onSearch={() => setSearchOpen(true)}
          onAccount={() => setAccountOpen(true)}
          onLogout={() => setLogoutOpen(true)}
        />

        {/* Mobile: Top Bar kaca melayang (fixed). Ruang ini + pt-6 main = 4.75rem + safe-area,
            sehingga kartu teratas & banner Mode Ujian tidak tertutup saat posisi scroll di atas. */}
        <div aria-hidden data-topbar-spacer="" className="h-[calc(3.25rem+env(safe-area-inset-top))] shrink-0 md:hidden print:hidden" />

        {/* Sticky Header h-14, frosted glass (tablet & desktop) */}
        <header className="apple-glass sticky top-0 z-20 hidden h-14 items-center justify-between gap-2.5 border-b border-black/[0.06] px-4 sm:px-6 md:flex lg:px-8 print:hidden">
          <div className="flex items-center gap-2.5 min-w-0">
            <Button
              type="button"
              variant="liquidGlass"
              shape="circular"
              size="icon"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka menu navigasi"
              className="lg:hidden"
            >
              <Menu className="h-4 w-4" strokeWidth={1.75} />
            </Button>
            <h1 className="truncate font-heading text-[16px] font-semibold tracking-[-0.02em] text-[#1D1D1F]">
              {currentNav.label}
            </h1>
            {navigatingHref && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EEF5F2] px-2.5 py-0.5 text-[11.5px] font-medium text-[#0F4C3A]">
                <Loader2 className="h-3 w-3 animate-spin" strokeWidth={2} />
                Memuat...
              </span>
            )}
            {activeSprint && !navigatingHref && (
              <Badge
                shape="capsule"
                className="hidden bg-[#F5F5F7] text-[#3A3A3C] ring-1 ring-inset ring-black/[0.08] sm:inline-flex"
              >
                {activeSprint.title}
              </Badge>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Indikator akun aktif permanen (terlihat di layar kecil saat sidebar tersembunyi) */}
            <div className="flex items-center gap-1.5 rounded-full bg-white/80 py-1 pl-1 pr-2.5 ring-1 ring-black/[0.06] lg:hidden">
              <UserAvatar name={user.name} avatarColor={user.avatarColor} size="sm" />
              <span className="max-w-[110px] truncate text-[12px] font-semibold text-[#1D1D1F] sm:max-w-[160px]">
                {user.name}
              </span>
              <span
                className={cn(
                  "hidden shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-none sm:inline-flex",
                  ROLE_META[user.role]?.badgeClass ?? "bg-[#EEF5F2] text-[#0F4C3A]"
                )}
              >
                {ROLE_META[user.role]?.label ?? user.role}
              </span>
            </div>
            <HelpTriggerButton />
            <Button
              type="button"
              variant="liquidGlass"
              shape="capsule"
              size="sm"
              onClick={() => setSearchOpen(true)}
              aria-label="Pencarian Cepat"
              data-tour="shell-search"
              className="px-3 text-[#6E6E73] hover:text-[#1D1D1F]"
            >
              <Search className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span className="hidden md:inline">Cari cepat...</span>
              <kbd className="hidden rounded-full bg-black/[0.05] px-1.5 py-0.5 text-[11px] font-medium text-[#6E6E73] md:inline-block">
                ⌘K
              </kbd>
            </Button>

            <Button
              type="button"
              variant="filled"
              shape="capsule"
              size="sm"
              onClick={() => {
                const boardNew = pathname.startsWith("/tugas") ? document.querySelector<HTMLElement>("[data-task-new]") : null;
                if (boardNew) boardNew.click();
                else openQuickTask();
              }}
              className="px-3.5"
              data-header-new-task=""
              data-tour="tugas-new"
            >
              <Plus className="h-4 w-4" strokeWidth={1.75} />
              <span className="hidden sm:inline">Tambah Tugas</span>
            </Button>
          </div>
        </header>

        {/* Banner Mode Ujian Global ketika aktif */}
        {examMode && (
          <div className="border-b border-[#B45309]/20 bg-[#FEF3C7]/90 px-4 py-2.5 sm:px-6 lg:px-8">
            <div className="mx-auto flex max-w-6xl items-center gap-2.5 text-[13px] text-[#B45309]">
              <GraduationCap className="h-4 w-4 shrink-0" strokeWidth={1.75} />
              <p className="font-medium">
                Mode Ujian Aktif — Fokus kuliah UTS/UAS STMIK Tazkia diprioritaskan. Hanya tugas klien mendesak yang dijalankan pekan ini.
              </p>
            </div>
          </div>
        )}

        <main ref={mainRef} className="mx-auto w-full max-w-6xl flex-1 px-4 pb-[calc(7rem+env(safe-area-inset-bottom))] pt-5 sm:px-6 md:pt-6 md:pb-24 lg:px-8 lg:pb-10 print:max-w-none print:p-0">
          <PageWelcomeStrip />
          {children}
        </main>
      </div>

      {/* Navigasi mobile < 768px: bottom bar 5 tab, FAB kontekstual, sheet Akun */}
      <MobileBottomNav
        role={user.role}
        user={user}
        badges={{ "/spreadsheets": pendingFinance }}
        accountOpen={accountOpen}
        onAccount={() => setAccountOpen(true)}
        navigatingHref={navigatingHref}
        onNavigate={startRouteFeedback}
      />
      <TaskCreatedToast />
      <MobileFab mainRef={mainRef} onDefault={pathname === "/" ? openQuickTask : null} onPresenceChange={setFabVisible} />
      <MobileAccountSheet
        open={accountOpen}
        onOpenChange={setAccountOpen}
        user={user}
        displayName={user.fullName || activeProfile?.displayName || user.name}
        navItems={visibleNav}
        trashCount={trashCount}
        exam={activeSprint ? { checked: examMode, disabled: !canToggleExam, loading: togglingExam, onToggle: handleToggleExam } : null}
        onNavigate={startRouteFeedback}
        onGuide={openGuideDrawer}
        onLogout={() => setLogoutOpen(true)}
      />

      {/* Bottom Navigation Bar 5 tab untuk Tablet (768–1023px) */}
      <nav
        aria-label="Navigasi Bawah Tablet"
        className="apple-glass fixed inset-x-0 bottom-0 z-20 hidden grid-cols-5 border-t border-black/[0.08] px-1 py-1.5 md:grid lg:hidden print:hidden"
      >
        {visibleNav.slice(0, 5).map((item) => {
          const Icon = item.icon;
          const active =
            item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
          const isPending = navigatingHref === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => startRouteFeedback(item.href)}
              className={cn(
                "flex flex-col items-center justify-center gap-0.5 rounded-xl py-1 text-[11px] font-medium transition-colors active:scale-[0.95]",
                active || isPending ? "text-[#0F4C3A]" : "text-[#6E6E73]"
              )}
            >
              {isPending ? (
                <Loader2 className="h-[18px] w-[18px] animate-spin" strokeWidth={2} />
              ) : (
                <Icon className="h-[18px] w-[18px]" strokeWidth={active ? 2.1 : 1.75} />
              )}
              <span className="truncate">{item.mobileLabel}</span>
            </Link>
          );
        })}
      </nav>

      {/* Modal + Tambah Tugas dari Sticky Header */}
      <TaskCreateDialog
        open={quickTaskOpen}
        onOpenChange={setQuickTaskOpen}
        members={teamMembers}
        currentUser={{ id: user.id, role: user.role, name: user.name, division: user.division }}
        title="Tambah Tugas Baru"
        description="Buat tugas baru untuk sprint tanpa meninggalkan halaman ini."
        onCreated={handleQuickCreated}
        prefill={quickPrefill}
      />

      <FloatingAIAssistant fabVisible={fabVisible} viewer={{ role: user.role, isCoFounder: !!user.isCoFounder }} />
    </div>
    </OnboardingProvider>
  );
}
