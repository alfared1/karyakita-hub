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
  Wallet,
  X,
} from "lucide-react";
import { Role, TaskStatus } from "@prisma/client";
import { ScrollFadeArea } from "@/components/shared/scroll-fade";
import { MobileAccountSheet, MobileBottomNav, MobileFab, MobileTopBar } from "@/components/shared/mobile-chrome";
import { KaryaLogo } from "@/components/shared/karya-logo";
import { FirstRunOnboarding } from "@/components/FirstRunOnboarding";
import { LogoutConfirmDialog } from "@/components/auth/logout-dialog";
import { UserAvatar } from "@/components/shared/user-avatar";
import { CommandSearch } from "@/components/shared/command-search";
import { AutoLiveSync, notifyWorkspaceMutation } from "@/components/shared/auto-live-sync";
import { ExamModeSwitch } from "@/components/shared/exam-mode-switch";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PopUpSelect } from "@/components/ui/popup-select";
import { PullDownMenu } from "@/components/ui/pulldown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { getCoFounderProfile } from "@/lib/team-profiles";
import { ROLE_META } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { createTaskSchema } from "@/lib/validators";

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
  };
  activeSprint?: {
    id: string;
    title: string;
    isAcademicFreeze: boolean;
  } | null;
  sprints?: Array<{ id: string; title: string }>;
  teamMembers?: Array<{ id: string; name: string; division: string }>;
  trashCount?: number;
}

const NAV_ITEMS: Array<{ href: string; label: string; mobileLabel: string; icon: React.ElementType; roles?: Role[] }> = [
  { href: "/", label: "Beranda", mobileLabel: "Beranda", icon: Home },
  { href: "/tugas", label: "Papan Tugas", mobileLabel: "Tugas", icon: CheckSquare },
  { href: "/tim", label: "Program Kerja Tim", mobileLabel: "Tim", icon: Users },
  { href: "/klien", label: "Prospek Klien", mobileLabel: "Prospek", icon: BriefcaseBusiness },
  { href: "/keuangan", label: "Keuangan & Kas", mobileLabel: "Kas", icon: Wallet },
  // Tingkat 1: workspace baca-tulis khusus CEO & CFO. Tingkat 2: ringkasan baca saja untuk seluruh Co-Founder.
  { href: "/spreadsheets", label: "Pembukuan & Spreadsheets", mobileLabel: "Pembukuan", icon: Sheet, roles: [Role.SUPER_ADMIN, Role.FINANCE_ADMIN] },
  { href: "/laporan-keuangan", label: "Laporan Keuangan", mobileLabel: "Laporan", icon: FileBarChart2 },
  { href: "/monev", label: "Media & Monev", mobileLabel: "Monev", icon: BarChart3 },
  { href: "/asisten", label: "Asisten AI", mobileLabel: "Asisten", icon: MessageSquareText },
  { href: "/ai-academy-cms", label: "AI Academy CMS", mobileLabel: "Academy", icon: GraduationCap },
  { href: "/articles", label: "Artikel & Rilis", mobileLabel: "Artikel", icon: Newspaper },
];

export function AppShell({
  children,
  user,
  activeSprint,
  sprints = [],
  teamMembers = [],
  trashCount = 0,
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

  // Quick Add Task modal state
  const [quickTaskOpen, setQuickTaskOpen] = useState(false);
  const [qTitle, setQTitle] = useState("");
  const [qDesc, setQDesc] = useState("");
  const [qSprintId, setQSprintId] = useState(activeSprint?.id ?? sprints[0]?.id ?? "");
  const [qAssigneeId, setQAssigneeId] = useState(user.id);
  const [qDueDate, setQDueDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 3);
    return d.toISOString().slice(0, 10);
  });
  const [qDriveLink, setQDriveLink] = useState("");
  const [qError, setQError] = useState<string | null>(null);
  const [qSaving, setQSaving] = useState(false);

  const canToggleExam = user.role === "SUPER_ADMIN" || user.role === "OPS_ADMIN";
  const activeProfile = getCoFounderProfile(user.name, user.division);

  useEffect(() => {
    setNavigatingHref(null);
  }, [pathname]);

  useEffect(() => {
    setExamMode(activeSprint?.isAcademicFreeze ?? false);
  }, [activeSprint?.isAcademicFreeze]);

  const openQuickTask = useCallback(() => {
    if (sprints.length === 0 && !activeSprint) {
      router.push("/tugas");
    } else {
      setQuickTaskOpen(true);
    }
  }, [sprints.length, activeSprint, router]);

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

  async function handleQuickCreateTask(e: React.FormEvent) {
    e.preventDefault();
    const sprintTarget = qSprintId || activeSprint?.id || sprints[0]?.id || "";
    const payload = {
      sprintId: sprintTarget,
      assigneeId: qAssigneeId || user.id,
      title: qTitle,
      description: qDesc,
      status: TaskStatus.TODO,
      driveLink: qDriveLink.trim() || null,
      dueDate: qDueDate,
    };

    const parsed = createTaskSchema.safeParse(payload);
    if (!parsed.success) {
      setQError(parsed.error.issues[0]?.message ?? "Periksa kembali isian tugas.");
      return;
    }

    setQSaving(true);
    setQError(null);
    try {
      const res = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setQError(data.error ?? "Gagal menambah tugas.");
        return;
      }
      setQuickTaskOpen(false);
      setQTitle("");
      setQDesc("");
      setQDriveLink("");
      notifyWorkspaceMutation();
      if (pathname !== "/tugas") {
        router.push(`/tugas?taskId=${data.task.id}`);
      } else {
        router.refresh();
      }
    } catch {
      setQError("Gangguan jaringan saat menyimpan tugas.");
    } finally {
      setQSaving(false);
    }
  }

  const visibleNav = NAV_ITEMS.filter((item) => !item.roles || item.roles.includes(user.role));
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
                {isPending && (
                  <Loader2
                    className="h-3.5 w-3.5 shrink-0 animate-spin text-[#0F4C3A]"
                    strokeWidth={2}
                  />
                )}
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
              label: "Panduan Singkat",
              icon: <Compass className="h-4 w-4 text-[#0F4C3A]" strokeWidth={1.75} />,
              onSelect: handleReplayGuide,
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
    <div className="min-h-screen overflow-x-hidden">
      <AutoLiveSync />
      {navigatingHref && (
        <div
          aria-live="polite"
          className="fixed inset-x-0 top-0 z-50 h-[2.5px] overflow-hidden bg-[#0F4C3A]/15"
        >
          <div className="animate-apple-progress h-full w-full bg-[#0F4C3A]" />
        </div>
      )}
      <CommandSearch open={searchOpen} onOpenChange={setSearchOpen} />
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
          className="fixed bottom-20 right-4 z-50 flex items-center gap-2 rounded-full border border-[#0F4C3A]/15 bg-white px-4 py-2.5 max-md:bottom-[calc(9.5rem+env(safe-area-inset-bottom))] max-md:left-4 text-[13.5px] font-medium text-[#1D1D1F] shadow-xl lg:bottom-6 lg:right-6 animate-in fade-in-0 slide-in-from-bottom-3"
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
          title={currentNav.label}
          user={user}
          loading={Boolean(navigatingHref)}
          onSearch={() => setSearchOpen(true)}
          onAccount={() => setAccountOpen(true)}
        />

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
            <Button
              type="button"
              variant="liquidGlass"
              shape="capsule"
              size="sm"
              onClick={() => setSearchOpen(true)}
              aria-label="Pencarian Cepat"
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
              onClick={openQuickTask}
              className="px-3.5"
            >
              <Plus className="h-4 w-4" strokeWidth={1.75} />
              <span className="hidden sm:inline">Tambah Tugas</span>
            </Button>
          </div>
        </header>

        {/* Banner Mode Ujian Global ketika aktif */}
        {examMode && (
          <div className="border-b border-[#F59E0B]/25 bg-[#FEF3C7]/90 px-4 py-2.5 sm:px-6 lg:px-8">
            <div className="mx-auto flex max-w-6xl items-center gap-2.5 text-[13px] text-[#B45309]">
              <GraduationCap className="h-4 w-4 shrink-0" strokeWidth={1.75} />
              <p className="font-medium">
                Mode Ujian Aktif — Fokus kuliah UTS/UAS STMIK Tazkia diprioritaskan. Hanya tugas klien mendesak yang dijalankan pekan ini.
              </p>
            </div>
          </div>
        )}

        <main ref={mainRef} className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 pb-[calc(7rem+env(safe-area-inset-bottom))] sm:px-6 md:pb-24 lg:px-8 lg:pb-10 print:max-w-none print:p-0">
          {children}
        </main>
      </div>

      {/* Navigasi mobile < 768px: bottom bar 5 tab, FAB kontekstual, sheet Akun */}
      <MobileBottomNav
        role={user.role}
        accountOpen={accountOpen}
        onAccount={() => setAccountOpen(true)}
        navigatingHref={navigatingHref}
        onNavigate={startRouteFeedback}
      />
      <MobileFab mainRef={mainRef} onDefault={pathname === "/" ? openQuickTask : null} />
      <MobileAccountSheet
        open={accountOpen}
        onOpenChange={setAccountOpen}
        user={user}
        displayName={user.fullName || activeProfile?.displayName || user.name}
        navItems={visibleNav}
        trashCount={trashCount}
        exam={activeSprint ? { checked: examMode, disabled: !canToggleExam, loading: togglingExam, onToggle: handleToggleExam } : null}
        onNavigate={startRouteFeedback}
        onGuide={handleReplayGuide}
        onLogout={() => setLogoutOpen(true)}
      />

      {/* Bottom Navigation Bar 5 tab untuk Tablet (768–1023px) */}
      <nav
        aria-label="Navigasi Bawah Tablet"
        className="apple-glass fixed inset-x-0 bottom-0 z-20 hidden grid-cols-5 border-t border-black/[0.08] px-1 py-1.5 md:grid lg:hidden print:hidden"
      >
        {NAV_ITEMS.slice(0, 5).map((item) => {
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
      <Dialog open={quickTaskOpen} onOpenChange={setQuickTaskOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Tambah Tugas Baru</DialogTitle>
            <DialogDescription>
              Buat tugas baru untuk sprint berjalan tanpa meninggalkan halaman ini.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleQuickCreateTask} className="space-y-4">
            {qError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[13px] text-rose-700">
                {qError}
              </div>
            )}

            <div>
              <Label htmlFor="quickTaskTitle">Judul Tugas</Label>
              <Input
                id="quickTaskTitle"
                required
                value={qTitle}
                onChange={(e) => setQTitle(e.target.value)}
                placeholder="Contoh: Finalisasi proposal klien Sentul"
              />
            </div>

            <div>
              <Label htmlFor="quickTaskDesc">Deskripsi Tugas</Label>
              <Textarea
                id="quickTaskDesc"
                required
                value={qDesc}
                onChange={(e) => setQDesc(e.target.value)}
                placeholder="Jelaskan hasil akhir yang diharapkan..."
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <Label>Pekan Sprint</Label>
                <PopUpSelect
                  ariaLabel="Pekan Sprint"
                  value={qSprintId}
                  onValueChange={setQSprintId}
                  shape="roundedRect"
                  variant="field"
                  options={(sprints.length > 0
                    ? sprints
                    : activeSprint
                    ? [activeSprint]
                    : []
                  ).map((sp) => ({ value: sp.id, label: sp.title }))}
                />
              </div>
              <div>
                <Label>Penanggung Jawab</Label>
                <PopUpSelect
                  ariaLabel="Penanggung Jawab"
                  value={qAssigneeId}
                  onValueChange={setQAssigneeId}
                  shape="roundedRect"
                  variant="field"
                  options={(teamMembers.length > 0
                    ? teamMembers
                    : [{ id: user.id, name: user.name, division: user.division }]
                  ).map((m) => ({
                    value: m.id,
                    label: `${m.name} (${m.division})`,
                  }))}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="quickTaskDue">Tenggat Waktu</Label>
                <Input
                  id="quickTaskDue"
                  type="date"
                  required
                  value={qDueDate}
                  onChange={(e) => setQDueDate(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="quickTaskDrive">Link Google Drive (Opsional)</Label>
                <Input
                  id="quickTaskDrive"
                  type="url"
                  value={qDriveLink}
                  onChange={(e) => setQDriveLink(e.target.value)}
                  placeholder="https://drive.google.com/..."
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="plain"
                shape="roundedRect"
                onClick={() => setQuickTaskOpen(false)}
              >
                Batal
              </Button>
              <Button type="submit" variant="filled" shape="roundedRect" disabled={qSaving}>
                {qSaving ? "Menyimpan..." : "Simpan Tugas"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
