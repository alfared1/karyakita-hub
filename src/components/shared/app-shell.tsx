"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import {
  BarChart3,
  BriefcaseBusiness,
  CheckCircle2,
  CheckSquare,
  Compass,
  GraduationCap,
  Home,
  Loader2,
  LogOut,
  Menu,
  Plus,
  Search,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { Role, TaskStatus } from "@prisma/client";
import { KaryaLogo } from "@/components/shared/karya-logo";
import { FirstRunOnboarding } from "@/components/FirstRunOnboarding";
import { UserAvatar } from "@/components/shared/user-avatar";
import { CommandSearch } from "@/components/shared/command-search";
import { ExamModeSwitch } from "@/components/shared/exam-mode-switch";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
}

const NAV_ITEMS = [
  { href: "/", label: "Beranda", mobileLabel: "Beranda", icon: Home },
  { href: "/tugas", label: "Papan Tugas", mobileLabel: "Tugas", icon: CheckSquare },
  { href: "/tim", label: "Program Kerja Tim", mobileLabel: "Tim", icon: Users },
  { href: "/klien", label: "Prospek Klien", mobileLabel: "Prospek", icon: BriefcaseBusiness },
  { href: "/keuangan", label: "Keuangan & Kas", mobileLabel: "Kas", icon: Wallet },
  { href: "/monev", label: "Media & Monev", mobileLabel: "Monev", icon: BarChart3 },
];

export function AppShell({
  children,
  user,
  activeSprint,
  sprints = [],
  teamMembers = [],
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

  const currentNav =
    NAV_ITEMS.find((item) =>
      item.href === "/" ? pathname === "/" : pathname.startsWith(item.href)
    ) ?? NAV_ITEMS[0];

  const SidebarContent = (
    <div className="flex h-full flex-col justify-between px-3.5 py-5">
      <div>
        <Link
          href="/"
          onClick={() => setMobileMenuOpen(false)}
          className="mb-6 flex items-center gap-3 px-2.5"
        >
          <KaryaLogo size={36} className="shrink-0 shadow-sm" />
          <div className="min-w-0">
            <p className="font-heading text-[15px] font-bold tracking-[-0.02em] text-[#1D1D1F]">
              KaryaKita Hub
            </p>
            <p className="text-[11.5px] text-[#6E6E73]">Venture Studio · v2.0</p>
          </div>
        </Link>

        <div className="mb-2.5 px-2.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73]">
            Navigasi Utama
          </p>
        </div>

        <nav className="space-y-1" aria-label="Menu Utama">
          {NAV_ITEMS.map((item) => {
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
                  <span className="truncate">{item.label}</span>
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
      </div>

      <div className="space-y-3 border-t border-black/[0.06] pt-4">
        {activeSprint && (
          <div className="flex items-center justify-between rounded-2xl border border-black/[0.06] bg-white/85 px-3 py-2.5">
            <ExamModeSwitch
              checked={examMode}
              disabled={!canToggleExam}
              loading={togglingExam}
              onToggle={handleToggleExam}
              className="w-full justify-between border-0 bg-transparent p-0 hover:bg-transparent"
            />
          </div>
        )}

        <button
          type="button"
          onClick={handleReplayGuide}
          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium text-[#6E6E73] transition-colors hover:bg-black/[0.045] hover:text-[#1D1D1F] active:scale-[0.985]"
        >
          <Compass className="h-4 w-4 shrink-0 text-[#0F4C3A]" strokeWidth={1.75} />
          <span>Panduan Singkat</span>
        </button>

        <div className="flex items-center justify-between gap-2 rounded-2xl border border-black/[0.06] bg-white/85 p-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <UserAvatar name={user.name} avatarColor={user.avatarColor} size="md" />
            <div className="min-w-0">
              <p className="truncate text-[13.5px] font-semibold text-[#1D1D1F]">
                {activeProfile?.displayName ?? user.name}
              </p>
              <p className="truncate text-[11.5px] text-[#6E6E73]">
                {activeProfile?.shortTitle ?? user.division}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => signOut({ callbackUrl: "/login" })}
            title="Keluar dari akun"
            aria-label="Keluar dari akun"
            className="rounded-lg p-1.5 text-[#6E6E73] transition-colors hover:bg-rose-50 hover:text-rose-700 active:scale-[0.95]"
          >
            <LogOut className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen overflow-x-hidden">
      {navigatingHref && (
        <div
          aria-live="polite"
          className="fixed inset-x-0 top-0 z-50 h-[2.5px] overflow-hidden bg-[#0F4C3A]/15"
        >
          <div className="animate-apple-progress h-full w-full bg-[#0F4C3A]" />
        </div>
      )}
      <CommandSearch open={searchOpen} onOpenChange={setSearchOpen} />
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
          className="fixed bottom-20 right-4 z-50 flex items-center gap-2 rounded-full border border-[#0F4C3A]/15 bg-white px-4 py-2.5 text-[13.5px] font-medium text-[#1D1D1F] shadow-xl lg:bottom-6 lg:right-6 animate-in fade-in-0 slide-in-from-bottom-3"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0F4C3A]" strokeWidth={1.75} />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Sidebar Desktop (w-60, frosted glass) */}
      <aside className="apple-glass fixed inset-y-0 left-0 z-30 hidden w-60 border-r border-black/[0.06] lg:block">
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
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Tutup menu"
              className="absolute right-3 top-4 rounded-lg p-2 text-[#6E6E73] hover:bg-black/[0.05]"
            >
              <X className="h-4 w-4" strokeWidth={1.75} />
            </button>
            {SidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-h-screen flex-col lg:pl-60">
        {/* Sticky Header h-14, frosted glass */}
        <header className="apple-glass sticky top-0 z-20 flex h-14 items-center justify-between gap-2.5 border-b border-black/[0.06] px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka menu navigasi"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-black/[0.08] bg-white text-[#1D1D1F] lg:hidden active:scale-[0.975]"
            >
              <Menu className="h-4 w-4" strokeWidth={1.75} />
            </button>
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
              <Badge className="hidden bg-white/90 text-[#6E6E73] border-black/[0.08] sm:inline-flex">
                {activeSprint.title}
              </Badge>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Pencarian Cepat"
              className="inline-flex h-9 items-center gap-2 rounded-full border border-black/[0.08] bg-white px-3 text-[13px] text-[#6E6E73] transition-all hover:border-black/[0.15] hover:text-[#1D1D1F] active:scale-[0.975]"
            >
              <Search className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span className="hidden md:inline">Cari cepat...</span>
              <kbd className="hidden rounded bg-[#F5F5F7] px-1.5 py-0.5 text-[11px] font-medium text-[#6E6E73] md:inline-block">
                ⌘K
              </kbd>
            </button>

            <Button
              type="button"
              size="sm"
              onClick={() => {
                if (sprints.length === 0 && !activeSprint) {
                  router.push("/tugas");
                } else {
                  setQuickTaskOpen(true);
                }
              }}
              className="h-9 rounded-full px-3.5"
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

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 pb-24 sm:px-6 lg:px-8 lg:pb-10">
          {children}
        </main>
      </div>

      {/* Bottom Navigation Bar 5 tab untuk Mobile */}
      <nav
        aria-label="Navigasi Bawah Seluler"
        className="apple-glass fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-black/[0.08] px-1 py-1.5 lg:hidden"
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
                <Label htmlFor="quickTaskSprint">Pekan Sprint</Label>
                <select
                  id="quickTaskSprint"
                  value={qSprintId}
                  onChange={(e) => setQSprintId(e.target.value)}
                  className="flex h-10 w-full rounded-xl border border-black/[0.1] bg-white px-3 text-[14px] text-[#1D1D1F] focus:border-[#0F4C3A] focus:outline-none"
                >
                  {(sprints.length > 0 ? sprints : activeSprint ? [activeSprint] : []).map(
                    (sp) => (
                      <option key={sp.id} value={sp.id}>
                        {sp.title}
                      </option>
                    )
                  )}
                </select>
              </div>
              <div>
                <Label htmlFor="quickTaskAssignee">Penanggung Jawab</Label>
                <select
                  id="quickTaskAssignee"
                  value={qAssigneeId}
                  onChange={(e) => setQAssigneeId(e.target.value)}
                  className="flex h-10 w-full rounded-xl border border-black/[0.1] bg-white px-3 text-[14px] text-[#1D1D1F] focus:border-[#0F4C3A] focus:outline-none"
                >
                  {(teamMembers.length > 0
                    ? teamMembers
                    : [{ id: user.id, name: user.name, division: user.division }]
                  ).map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.division})
                    </option>
                  ))}
                </select>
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
              <Button type="button" variant="outline" onClick={() => setQuickTaskOpen(false)}>
                Batal
              </Button>
              <Button type="submit" disabled={qSaving}>
                {qSaving ? "Menyimpan..." : "Simpan Tugas"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
