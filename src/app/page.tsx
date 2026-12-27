import React from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  BriefcaseBusiness,
  CheckCircle2,
  Clock,
  GraduationCap,
  Layers,
  Lightbulb,
  Users,
  Wallet,
} from "lucide-react";
import { FinanceStatus, LeadStage, TaskStatus } from "@prisma/client";
import { ACTIVE_ONLY } from "@/lib/finance-server";
import { computeSyirkah, summarize } from "@/lib/finance-ledger";
import { canReviewSubmissions } from "@/lib/finance-submissions";
import { auth } from "@/auth";
import { PublicShowcase } from "@/components/public/public-showcase";
import { AppShell } from "@/components/shared/app-shell";
import {
  ContextualEmptyGuide,
  ContextualTipBanner,
} from "@/components/shared/contextual-guide";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { UserAvatar } from "@/components/shared/user-avatar";
import { AllTeamBadge } from "@/components/tugas/task-fields";
import { backfillLegacyTeamSubmissions, visibleToMember } from "@/lib/task-server";
import { isAllTeamTask, isAwaitingReview, isMemberAwaitingReview, teamProgress } from "@/lib/task-permissions";
import {
  GRADUATION_CASH_TARGET_IDR,
  ROLE_META,
  TASK_STATUS_META,
} from "@/lib/constants";
import { prisma } from "@/lib/prisma";
import { requirePageContext } from "@/lib/server-shell";
import { HomeCommandBar } from "@/components/command/HomeCommandBar";
import { resolveToolAudience } from "@/lib/role-tools";
import { QuickToolsDock } from "@/components/beranda/quick-tools-dock";
import { TaskCalendarCard } from "@/components/beranda/task-calendar-card";
import { wibYmd, type CalendarTask } from "@/lib/task-calendar";
import { isTaskLate, lateDays, todayWibYmd } from "@/lib/task-deadline";
import { hasEvidence, readAttachments, readLinks } from "@/lib/task-submission-shared";
import { LateBadge } from "@/components/tugas/late-badge";
import { listMeetingMembers, serializeMeeting } from "@/lib/monev-meeting-server";
import { canCreateMeeting } from "@/lib/monev-meeting-shared";
import { BUSINESS_LINES, getCoFounderProfile } from "@/lib/team-profiles";
import { formatRupiah, formatTanggalSingkat } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const session = await auth();

  // Pengunjung publik (belum login) melihat halaman showcase portofolio KaryaKita Hub
  if (!session?.user?.email) {
    return <PublicShowcase isAuthenticated={false} />;
  }

  // Sudah login Google namun belum mengklaim slot Co-Founder
  if (!session.user.claimed || !session.user.id) {
    redirect("/onboarding");
  }

  const { user, activeSprint, sprints, teamMembers, trashCount, financePendingCount } = await requirePageContext();
  await backfillLegacyTeamSubmissions();

  const canPlanMonev = canCreateMeeting(user.role);
  const [sprintTasks, myTasksRaw, leads, ledgerRows, coFounders, calendarRows, calendarMeetingRows, meetingMembers] = await Promise.all([
    activeSprint
      ? prisma.task.findMany({
          where: { sprintId: activeSprint.id, deletedAt: null },
          select: { id: true, status: true },
        })
      : Promise.resolve([]),
    prisma.task.findMany({
      where: {
        ...visibleToMember(user.id),
        status: { not: TaskStatus.DONE },
        deletedAt: null,
      },
      take: 12,
      orderBy: { dueDate: "asc" },
      include: {
        sprint: { select: { title: true } },
        memberSubmissions: { where: { userId: user.id }, select: { status: true, driveLink: true, submissionLinks: true, submissionAttachments: true } },
      },
    }),
    prisma.clientLead.findMany({
      where: { deletedAt: null },
      select: { id: true, stage: true },
    }),
    // Satu sumber angka: baris aktif Pembukuan (tanpa Sampah, Arsip, maupun transaksi Dibatalkan)
    prisma.financeTransaction.findMany({
      where: { status: { not: "DIBATALKAN" }, ...ACTIVE_ONLY },
      select: { month: true, type: true, category: true, amountIdr: true, status: true },
    }),
    prisma.user.findMany({
      where: { isActive: true },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        name: true,
        fullName: true,
        email: true,
        division: true,
        avatarColor: true,
        tasks: {
          where: { deletedAt: null },
          select: { status: true },
        },
      },
    }),
    // Kalender Tugas: tabel Task yang sama dengan Papan Tugas; isi hasil kerja sengaja tidak ikut dikirim ke klien.
    prisma.task.findMany({
      where: { deletedAt: null },
      orderBy: [{ dueDate: "asc" }, { createdAt: "desc" }],
      select: {
        id: true, title: true, dueDate: true, status: true, isBlocked: true, assignScope: true, assigneeId: true,
        assignee: { select: { name: true } },
        memberSubmissions: { select: { userId: true, status: true, isBlocked: true } },
      },
    }),
    // Agenda Monev di kalender: rencana (PLANNED) & meeting terdokumentasi, 6 bulan terakhir ke depan.
    prisma.monevMeetingNote.findMany({
      where: { meetingDate: { gte: new Date(Date.now() - 183 * 24 * 3600 * 1000) } },
      orderBy: { meetingDate: "asc" },
      take: 300,
    }),
    canPlanMonev ? listMeetingMembers() : Promise.resolve([]),
  ]);

  // Progres Seluruh Tim: hanya anggota yang sudah mengklaim akun (sama dengan perhitungan API).
  const activeIds = coFounders.filter((m) => m.email).map((m) => m.id);
  const calendarTasks: CalendarTask[] = calendarRows.map((t) => {
    const allTeam = isAllTeamTask(t);
    const own = t.memberSubmissions.find((m) => m.userId === user.id);
    const progress = allTeam ? teamProgress(t.memberSubmissions, activeIds) : null;
    return {
      id: t.id,
      title: t.title,
      due: wibYmd(t.dueDate),
      allTeam,
      mine: allTeam || t.assigneeId === user.id,
      status: t.status,
      blocked: t.isBlocked,
      myStatus: allTeam ? own?.status ?? TaskStatus.TODO : t.status,
      myBlocked: allTeam ? own?.isBlocked ?? false : t.isBlocked,
      assigneeName: t.assignee?.name ?? null,
      team: progress && { done: progress.done, total: progress.total },
    };
  });

  // Tugas Seluruh Tim memakai status pribadi akun ini (bagian Anda yang sudah Selesai tidak dihitung "masih berjalan").
  const todayYmd = todayWibYmd();
  const myTasks = myTasksRaw
    .map((t) => {
      // Seluruh Tim: status & bukti pribadi akun ini.
      const own = isAllTeamTask(t) ? t.memberSubmissions[0] : null;
      const src = isAllTeamTask(t) ? own : t;
      return {
        ...t,
        status: isAllTeamTask(t) ? own?.status ?? TaskStatus.TODO : t.status,
        evidence: !!src && hasEvidence(src.driveLink, readLinks(src.submissionLinks), readAttachments(src.submissionAttachments)),
      };
    })
    .filter((t) => t.status !== TaskStatus.DONE)
    .slice(0, 6);

  const totalTasks = sprintTasks.length;
  const doneTasks = sprintTasks.filter((t) => t.status === TaskStatus.DONE).length;
  const reviewTasks = sprintTasks.filter((t) => t.status === TaskStatus.IN_REVIEW).length;
  const taskProgressPct = totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0;

  const activeLeads = leads.filter(
    (l) => l.stage !== LeadStage.DEAL && l.stage !== LeadStage.BATAL
  ).length;
  const dealLeads = leads.filter((l) => l.stage === LeadStage.DEAL).length;

  // Kas & zakat memakai rumus yang sama dengan Laporan Keuangan (Pembukuan = Single Source of Truth).
  const ledgerSummary = summarize(ledgerRows);
  const netCash = ledgerSummary.cash;
  const zakatAllowance = computeSyirkah(ledgerSummary.kpi.profit, ledgerSummary.cash, "auto").zakat;
  const reviewer = canReviewSubmissions(user.role);
  // CEO/CFO: seluruh antrean; anggota lain: hanya pengajuan miliknya yang belum diverifikasi.
  const pendingFinanceCount = await prisma.financeRecord.count({
    where: { status: FinanceStatus.PENDING, ...(reviewer ? {} : { createdById: user.id }) },
  });
  const cashProgressPct = Math.min(
    100,
    Math.max(0, Math.round((netCash / GRADUATION_CASH_TARGET_IDR) * 100))
  );

  // Antrean "Perlu Review": hasil kerja tim pada tugas buatan akun ini (tugas lama tanpa pembuat: CEO/COO).
  const legacyDecider = user.role === "SUPER_ADMIN" || user.role === "OPS_ADMIN";
  // Individu: 1 per tugas; Seluruh Tim: 1 per anggota yang pengumpulannya menunggu review.
  const reviewCandidates = await prisma.task.findMany({
    where: {
      deletedAt: null,
      status: { not: TaskStatus.DONE },
      AND: [{ OR: [{ createdById: user.id }, ...(legacyDecider ? [{ createdById: null }] : [])] }],
    },
    select: {
      status: true, submittedAt: true, reviewedAt: true, assignScope: true, assigneeId: true,
      memberSubmissions: { select: { status: true, submittedAt: true, reviewedAt: true } },
    },
  });
  const myReviewQueue = reviewCandidates.reduce(
    (n, t) => n + (isAllTeamTask(t) ? t.memberSubmissions.filter(isMemberAwaitingReview).length : isAwaitingReview(t) ? 1 : 0),
    0
  );

  const attentionItems: string[] = [];
  if (myTasks.length > 0) attentionItems.push(`${myTasks.length} tugas Anda masih berjalan`);
  if (reviewTasks > 0) attentionItems.push(`${reviewTasks} tugas menunggu pengecekan`);
  if (pendingFinanceCount > 0)
    attentionItems.push(
      reviewer
        ? `${pendingFinanceCount} pengajuan kas menunggu verifikasi Anda`
        : `${pendingFinanceCount} pengajuan kas Anda menunggu verifikasi CFO/CEO`
    );

  const activeUserProfile = getCoFounderProfile(user.name, user.division);
  const isWorkspaceEmpty =
    totalTasks === 0 && leads.length === 0 && ledgerRows.length === 0;

  return (
      <AppShell
        user={user}
        activeSprint={activeSprint}
        sprints={sprints}
        teamMembers={teamMembers}
        trashCount={trashCount} financePendingCount={financePendingCount}
      >
      <div className="space-y-6">
        {/* Banner Sambutan (.aurora-card) */}
        <section className="aurora-card p-6 sm:p-7" data-tour="home-hero">
          <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
            <div className="min-w-0 max-w-2xl space-y-2">
              {/* Mobile: satu baris badge yang bisa digeser; desktop: membungkus seperti semula */}
              <div data-hero-badges="" className="-mx-1 flex items-center gap-1.5 overflow-x-auto px-1 py-0.5 [scrollbar-width:none] md:mx-0 md:flex-wrap md:gap-2 md:overflow-visible md:px-0 md:py-0 [&::-webkit-scrollbar]:hidden [&>*]:shrink-0 [&>*]:whitespace-nowrap">
                <Badge shape="square" className="bg-[#EEF5F2] text-[#0F4C3A] ring-1 ring-inset ring-[#0F4C3A]/20">
                  {activeUserProfile?.shortTitle ?? user.division}
                </Badge>
                <Badge shape="square" className={ROLE_META[user.role]?.badgeClass}>
                  {ROLE_META[user.role]?.label}
                </Badge>
                {activeUserProfile?.businessLines.map((line) => (
                  <Badge
                    key={line}
                    shape="square"
                    className="bg-[#F5F5F7] text-[#3A3A3C] ring-1 ring-inset ring-black/[0.08]"
                  >
                    {line}
                  </Badge>
                ))}
                {activeSprint && (
                  <Badge shape="capsule" className="bg-[#F5F5F7] text-[#3A3A3C] ring-1 ring-inset ring-black/[0.08]">
                    {activeSprint.title}
                  </Badge>
                )}
                {activeSprint?.isAcademicFreeze && (
                  <Badge shape="capsule" className="bg-[#FEF3C7] text-[#B45309] ring-1 ring-inset ring-[#B45309]/20">
                    <GraduationCap className="h-3.5 w-3.5" strokeWidth={1.75} />
                    Mode Ujian Aktif
                  </Badge>
                )}
              </div>

              <h2 className="font-heading text-[24px] sm:text-[28px] font-bold tracking-[-0.025em] text-[#1D1D1F]">
                Assalamu&apos;alaikum, {activeUserProfile?.displayName ?? user.name}
              </h2>
              {activeUserProfile && (
                <p className="text-[13px] font-medium text-[#0F4C3A]">
                  {activeUserProfile.fullTitle}
                </p>
              )}
              <p className="text-[14px] leading-relaxed text-[#6E6E73]">
                {attentionItems.length > 0 || myReviewQueue > 0 ? (
                  <>
                    Ringkasan perhatian hari ini: {attentionItems.join(" · ")}
                    {myReviewQueue > 0 && (
                      <>
                        {attentionItems.length > 0 ? " · " : ""}
                        <Link
                          href="/tugas?tab=review"
                          className="font-semibold text-[#0F4C3A] underline decoration-[#0F4C3A]/30 underline-offset-2 transition hover:decoration-[#0F4C3A]"
                          data-home-review-queue={myReviewQueue}
                        >
                          {myReviewQueue} tugas menunggu review Anda
                        </Link>
                      </>
                    )}
                    .
                  </>
                ) : (
                  "Seluruh pekerjaan pekanan dan pencatatan kas dalam kondisi rapi dan terkendali."
                )}
              </p>
            </div>

            {/* Mobile: 2 tombol simetris 50/50 (h-11, rounded-2xl); desktop: kapsul ringkas seperti semula */}
            <div data-hero-actions="" className="grid w-full grid-cols-2 gap-2.5 md:flex md:w-auto md:flex-wrap md:items-center">
              <Button asChild variant="filled" shape="capsule" className="max-md:h-11 max-md:w-full max-md:justify-center max-md:rounded-2xl max-md:px-3 max-md:text-sm max-md:font-semibold">
                <Link href="/tugas" data-hero-primary="">
                  <span className="whitespace-nowrap md:hidden">Papan Tugas</span>
                  <span className="hidden whitespace-nowrap md:inline">Buka Papan Tugas</span>
                  <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
                </Link>
              </Button>
              <Button
                asChild
                variant="liquidGlass"
                shape="capsule"
                className="max-md:h-11 max-md:w-full max-md:justify-center max-md:rounded-2xl max-md:border max-md:border-[#0F4C3A]/15 max-md:!bg-[#F2F7F5] max-md:px-3 max-md:text-sm max-md:font-semibold max-md:!text-[#0F4C3A] max-md:!shadow-none dark:max-md:!bg-white/[0.08] dark:max-md:!text-white"
              >
                <Link href="/monev" data-hero-secondary="">
                  <span className="whitespace-nowrap">Media &amp; Monev</span>
                </Link>
              </Button>
            </div>
          </div>
        </section>

        {/* AI Smart Search & Command Bar: cari halaman/data, navigasi langsung, atau kirim ke AI Assistant */}
        <HomeCommandBar viewer={{ role: user.role, isCoFounder: !!user.isCoFounder }} />

        {/* Bantuan Kontekstual: Muncul saat Mode Ujian aktif atau workspace masih kosong */}
        {activeSprint?.isAcademicFreeze && (
          <ContextualTipBanner
            tipId={`beranda-exam-${activeSprint.id}`}
            tone="amber"
            icon={<GraduationCap className="h-4 w-4" strokeWidth={1.75} />}
            title="Mode Ujian (H-7 UTS/UAS) Sedang Aktif"
            description="Ritme kerja pekan ini dilonggarkan sementara. Fokus pada tugas prioritas dan gunakan sakelar Mode Ujian di sidebar jika masa ujian berakhir."
            actionLabel="Lihat Status Sprint"
            actionHref="/monev"
          />
        )}

        {isWorkspaceEmpty && (
          <ContextualEmptyGuide
            icon={<Lightbulb className="h-5 w-5" strokeWidth={1.75} />}
            badgeLabel="Panduan Kontekstual · Workspace Baru"
            title="Mulai Isi Ruang Kerja KaryaKita Hub v2.0"
            description="Data tugas, prospek klien, dan kas studio masih bersih. Mulai dari satu tugas pekanan agar progres 7 Co-Founder langsung terpantau."
            steps={[
              "Tambahkan tugas pekanan beserta tenggat dan PIC Co-Founder",
              "Tempel Link Google Drive terbuka sebelum mengajukan Menunggu Review",
              "Catat prospek klien UMKM dan transaksi kas dengan Maker-Checker",
            ]}
            actionLabel="Buat Tugas Pertama"
            actionHref="/tugas?new=1"
          />
        )}

        {/* Bento Grid 3 Kartu KPI */}
        <section className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4" data-tour="home-kpi">
          <Link
            href="/tugas"
            className="apple-card group p-5 max-md:rounded-2xl max-md:p-3.5 max-md:shadow-[0_2px_10px_-4px_rgba(15,76,58,0.08)] transition-all hover:border-black/[0.12] active:scale-[0.99]"
          >
            <div className="flex items-center justify-between max-md:flex-row-reverse max-md:justify-end max-md:gap-2.5">
              <span className="text-[13px] font-medium text-[#6E6E73] max-md:text-xs max-md:font-normal max-md:leading-snug max-md:text-[#64748B]">
                Progres Tugas Tim
              </span>
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#EEF5F2] text-[#0F4C3A] max-md:h-9 max-md:w-9 max-md:rounded-full">
                <CheckCircle2 className="h-4 w-4" strokeWidth={1.75} />
              </span>
            </div>
            <div className="mt-3 flex items-baseline gap-2 max-md:mt-0 max-md:flex-wrap max-md:gap-x-1.5 max-md:gap-y-0">
              <p className="font-heading text-[30px] font-bold tracking-[-0.02em] text-[#1D1D1F] tabular-nums max-md:mt-2 max-md:text-base max-md:text-[#0F172A]">
                {taskProgressPct}%
              </p>
              <span className="text-[13px] text-[#6E6E73] tabular-nums max-md:text-[11.5px] max-md:leading-snug max-md:text-[#64748B]">
                ({doneTasks}/{totalTasks} selesai)
              </span>
            </div>
            <div className="mt-3 space-y-1.5">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#F0F0F3]">
                <div
                  className="h-full rounded-full bg-[#0F4C3A] transition-all"
                  style={{ width: `${taskProgressPct}%` }}
                />
              </div>
              <p className="text-[12.5px] text-[#6E6E73] tabular-nums max-md:text-[11.5px] max-md:leading-snug max-md:text-[#64748B]">
                {reviewTasks} tugas menunggu pengecekan bukti Drive
              </p>
            </div>
          </Link>

          <Link
            href="/klien"
            className="apple-card group p-5 max-md:rounded-2xl max-md:p-3.5 max-md:shadow-[0_2px_10px_-4px_rgba(15,76,58,0.08)] transition-all hover:border-black/[0.12] active:scale-[0.99]"
          >
            <div className="flex items-center justify-between max-md:flex-row-reverse max-md:justify-end max-md:gap-2.5">
              <span className="text-[13px] font-medium text-[#6E6E73] max-md:text-xs max-md:font-normal max-md:leading-snug max-md:text-[#64748B]">
                Prospek Klien Aktif
              </span>
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#EEF5F2] text-[#0F4C3A] max-md:h-9 max-md:w-9 max-md:rounded-full">
                <BriefcaseBusiness className="h-4 w-4" strokeWidth={1.75} />
              </span>
            </div>
            <div className="mt-3 flex items-baseline gap-2 max-md:mt-0 max-md:flex-wrap max-md:gap-x-1.5 max-md:gap-y-0">
              <p className="font-heading text-[30px] font-bold tracking-[-0.02em] text-[#1D1D1F] tabular-nums max-md:mt-2 max-md:text-base max-md:text-[#0F172A]">
                {activeLeads}
              </p>
              <span className="text-[13px] text-[#6E6E73] max-md:text-[11.5px] max-md:leading-snug max-md:text-[#64748B]">prospek berjalan</span>
            </div>
            <p className="mt-4 text-[12.5px] text-[#6E6E73] tabular-nums max-md:text-[11.5px] max-md:leading-snug max-md:text-[#64748B]">
              <span className="font-semibold text-[#0F4C3A]">{dealLeads} Deal</span> tercapai dari total {leads.length} prospek UMKM
            </p>
          </Link>

          <Link
            href={reviewer && pendingFinanceCount > 0 ? "/spreadsheets?tab=persetujuan" : "/laporan-keuangan"}
            className="apple-card group p-5 max-md:col-span-2 max-md:rounded-2xl max-md:p-3.5 max-md:shadow-[0_2px_10px_-4px_rgba(15,76,58,0.08)] transition-all hover:border-black/[0.12] active:scale-[0.99]"
          >
            <div className="flex items-center justify-between max-md:flex-row-reverse max-md:justify-end max-md:gap-2.5">
              <span className="text-[13px] font-medium text-[#6E6E73] max-md:text-xs max-md:font-normal max-md:leading-snug max-md:text-[#64748B]">
                Kas Cadangan Studio
              </span>
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#FEF3C7] text-[#B45309] max-md:h-9 max-md:w-9 max-md:rounded-full">
                <Wallet className="h-4 w-4" strokeWidth={1.75} />
              </span>
            </div>
            <p className="mt-3 font-heading text-[26px] font-bold tracking-[-0.02em] text-[#1D1D1F] tabular-nums max-md:mt-2 max-md:text-base max-md:text-[#0F172A]">
              {formatRupiah(netCash)}
            </p>
            <div className="mt-3 space-y-1.5">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#F0F0F3]">
                <div
                  className="h-full rounded-full bg-[#0F4C3A] transition-all"
                  style={{ width: `${cashProgressPct}%` }}
                />
              </div>
              <p className="text-[12.5px] text-[#6E6E73] tabular-nums max-md:text-[11.5px] max-md:leading-snug max-md:text-[#64748B]">
                Sisihan Zakat/Infaq 2,5%:{" "}
                <span className="font-semibold text-[#B45309]">
                  {formatRupiah(zakatAllowance)}
                </span>
              </p>
            </div>
          </Link>
        </section>

        {/* Kalender Tugas & Agenda Monev — tenggat Papan Tugas + rencana/meeting Monev (WIB) */}
        <TaskCalendarCard
          tasks={calendarTasks}
          meetings={calendarMeetingRows.map(serializeMeeting)}
          today={wibYmd(new Date())}
          currentUser={{ id: user.id, role: user.role }}
          meetingMembers={meetingMembers}
        />

        {/* Perangkat Kerja Cepat — pintasan platform sesuai jabatan */}
        <QuickToolsDock
          audience={resolveToolAudience({ role: user.role, division: user.division, title: getCoFounderProfile(user.name)?.shortTitle })}
          canSeeAll={user.role === "SUPER_ADMIN"}
        />

        {/* Grid 2 Kolom (7:5) */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Kiri (7): Tugas Saya Pekan Ini */}
          <div className="apple-card p-6 lg:col-span-7" data-tour="home-my-tasks">
            <div className="mb-4 flex items-center justify-between gap-3">
              <div>
                <h3 className="font-heading text-[17px] font-semibold text-[#1D1D1F]">
                  Tugas Saya Pekan Ini
                </h3>
                <p className="text-[13px] text-[#6E6E73]">
                  Klik tugas untuk langsung melampirkan bukti Google Drive
                </p>
              </div>
              <Link
                href="/tugas?mine=1"
                className="text-[13px] font-medium text-[#0F4C3A] hover:underline"
              >
                Lihat semua
              </Link>
            </div>

            {myTasks.length === 0 ? (
              totalTasks === 0 ? (
                <ContextualEmptyGuide
                  icon={<Clock className="h-5 w-5" strokeWidth={1.75} />}
                  badgeLabel="Belum Ada Tugas"
                  title="Belum Ada Tugas di Sprint Ini"
                  description="Buat tugas pertama untuk Anda atau rekan tim agar papan tugas dan progres Co-Founder mulai berjalan."
                  actionLabel="Tambah Tugas"
                  actionHref="/tugas?new=1"
                />
              ) : (
                <div className="rounded-2xl bg-[#F5F5F7] px-5 py-8 text-center">
                  <CheckCircle2 className="mx-auto h-7 w-7 text-[#0F4C3A]" strokeWidth={1.75} />
                  <p className="mt-2 font-medium text-[#1D1D1F]">
                    Semua tugas Anda pekan ini sudah selesai!
                  </p>
                  <p className="mt-1 text-[13px] text-[#6E6E73]">
                    Gunakan tombol Tambah Tugas di atas bila ada rencana kerja baru.
                  </p>
                </div>
              )
            ) : (
              <div className="divide-y divide-black/[0.06]">
                {myTasks.map((task) => {
                  const statusMeta = TASK_STATUS_META[task.status];
                  return (
                    <Link
                      key={task.id}
                      href={`/tugas?taskId=${task.id}`}
                      className="flex items-center justify-between gap-4 rounded-xl px-2 py-3.5 -mx-2 transition-colors hover:bg-[#FAFAFB]"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[14px] font-medium text-[#1D1D1F]">
                          {task.title}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-[12px] text-[#6E6E73]">
                          {task.assignScope === "ALL_TEAM" && <AllTeamBadge />}
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5" strokeWidth={1.75} />
                            Tenggat {formatTanggalSingkat(task.dueDate)}
                          </span>
                          {isTaskLate(task.dueDate, task.status, todayYmd) && <LateBadge days={lateDays(task.dueDate, todayYmd)} />}
                          <span>·</span>
                          <span
                            className={
                              task.evidence ? "text-[#0F4C3A] font-medium" : "text-[#6E6E73]"
                            }
                          >
                            {task.evidence ? "Bukti ✓" : "Belum ada bukti"}
                          </span>
                        </div>
                      </div>
                      <Badge className={statusMeta.badgeClass}>{statusMeta.label}</Badge>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>

          {/* Kanan (5): Transparansi 7 Co-Founder */}
          <div className="apple-card p-6 lg:col-span-5">
            <div className="mb-4 flex items-center justify-between gap-3">
              <div>
                <h3 className="font-heading text-[17px] font-semibold text-[#1D1D1F]">
                  Transparansi 7 Co-Founder
                </h3>
                <p className="text-[13px] text-[#6E6E73]">
                  Klik nama rekan untuk memfilter Papan Tugas
                </p>
              </div>
              <Link
                href="/tim"
                className="inline-flex items-center gap-1 text-[13px] font-medium text-[#0F4C3A] hover:underline"
              >
                <Users className="h-3.5 w-3.5" strokeWidth={1.75} />
                Proker
              </Link>
            </div>

            <div className="divide-y divide-black/[0.06]">
              {coFounders.map((member) => {
                const total = member.tasks.length;
                const done = member.tasks.filter((t) => t.status === TaskStatus.DONE).length;
                const active = total - done;
                const profile = getCoFounderProfile(member.name, member.division);
                return (
                  <Link
                    key={member.id}
                    href={`/tugas?assigneeId=${member.id}`}
                    className="flex items-center justify-between gap-3 rounded-xl px-2 py-2.5 -mx-2 transition-colors hover:bg-[#FAFAFB]"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <UserAvatar
                        name={member.name}
                        avatarColor={member.avatarColor}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-[14px] font-medium text-[#1D1D1F]">
                          {profile?.displayName ?? member.name}
                        </p>
                        <p className="truncate text-[12px] text-[#6E6E73]">
                          {profile?.shortTitle ?? `Divisi ${member.division}`}
                          {!member.email ? " · Belum klaim" : ""}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 text-[12px] tabular-nums">
                      <Badge shape="square" className="bg-[#EEF5F2] text-[#0F4C3A] ring-1 ring-inset ring-[#0F4C3A]/20">
                        {done}/{total} selesai
                      </Badge>
                      {active > 0 && (
                        <span className="text-[#6E6E73] hidden sm:inline">
                          {active} aktif
                        </span>
                      )}
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        </section>

        {/* Ekosistem 5 Layanan & PIC */}
        <section className="apple-card p-6 space-y-4">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <Layers className="h-[18px] w-[18px] text-[#0F4C3A]" strokeWidth={1.75} />
              <h3 className="font-heading text-[17px] font-semibold text-[#1D1D1F]">
                5 Layanan &amp; PIC Studio
              </h3>
            </div>
            <Link
              href="/tim"
              className="text-[13px] font-medium text-[#0F4C3A] hover:underline"
            >
              Lihat detail proker &amp; wewenang →
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {BUSINESS_LINES.map((line) => (
              <div
                key={line.code}
                className="rounded-2xl bg-[#F5F5F7]/80 p-4"
              >
                <Badge shape="square" className="bg-[#EEF5F2] text-[#0F4C3A] ring-1 ring-inset ring-[#0F4C3A]/20 text-[11px]">
                  {line.code}
                </Badge>
                <p className="mt-2 font-heading text-[14px] font-semibold text-[#1D1D1F]">
                  {line.name}
                </p>
                <p className="mt-1 text-[12px] leading-relaxed text-[#6E6E73]">
                  {line.focus}
                </p>
                <p className="mt-2 text-[11.5px] font-medium text-[#0F4C3A]">
                  PIC: {line.lead}
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
