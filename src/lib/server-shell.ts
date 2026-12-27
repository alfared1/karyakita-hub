import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { countStudioTrash } from "@/lib/studio-lifecycle";
import { countSheetTrash } from "@/lib/sheet-lifecycle";
import { canReviewSubmissions, pendingSubmissionCount } from "@/lib/finance-submissions";
import { canWriteLedger } from "@/lib/finance-server";
import { parseOnboardingState } from "@/lib/onboarding-state";

/** Jumlah transaksi & kontrak sewa di Sampah Keuangan; 0 bila tabel belum ada atau kueri gagal. */
async function countFinanceTrash(): Promise<number> {
  try {
    const [txns, leases] = await Promise.all([
      prisma.financeTransaction.count({ where: { deletedAt: { not: null } } }),
      prisma.managedLeaseContract.count({ where: { deletedAt: { not: null } } }),
    ]);
    return txns + leases;
  } catch {
    return 0;
  }
}

export async function requirePageContext() {
  const session = await auth();
  if (!session?.user?.email) {
    redirect("/login");
  }
  // Sesi kedaluwarsa (8 jam / 7 hari) -> paksa masuk ulang.
  const expiresAt = Number(session.user.sessionExpiresAt ?? 0);
  if (expiresAt > 0 && Date.now() > expiresAt) {
    redirect("/login?expired=1");
  }
  if (!session.user.claimed || !session.user.id) {
    redirect("/onboarding");
  }

  const [sprints, teamMembers, trashedTaskCount, trashedLeadCount] = await Promise.all([
    prisma.weeklySprint.findMany({
      orderBy: { startDate: "desc" },
      select: {
        id: true,
        title: true,
        startDate: true,
        endDate: true,
        isAcademicFreeze: true,
        monevNotes: true,
      },
    }),
    prisma.user.findMany({
      where: { isActive: true },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        name: true,
        fullName: true,
        email: true,
        role: true,
        division: true,
        avatarColor: true,
        hasCompletedOnboarding: true,
        isCoFounder: true,
        title: true,
      },
    }),
    prisma.task.count({ where: { deletedAt: { not: null } } }),
    prisma.clientLead.count({ where: { deletedAt: { not: null } } }),
  ]);

  const matchedUser =
    teamMembers.find((m) => m.id === session.user.id) ??
    teamMembers.find(
      (m) =>
        m.email &&
        m.email.toLowerCase() === session.user.email.trim().toLowerCase()
    );

  if (!matchedUser) {
    redirect("/api/auth/signout?callbackUrl=/login");
  }

  // Revocation: bila versi sesi di token tertinggal dari DB (Paksa Logout / reset),
  // arahkan ke logout resmi agar cookie dibersihkan.
  const sessionRow = await prisma.user.findUnique({ where: { id: matchedUser.id }, select: { sessionVersion: true, onboardingState: true } });
  const dbVersion = sessionRow?.sessionVersion ?? null;
  if (
    session.user.sessionVersion !== null &&
    session.user.sessionVersion !== undefined &&
    dbVersion !== null &&
    session.user.sessionVersion !== dbVersion
  ) {
    redirect("/login?session_ended=1");
  }

  // Badge Pembukuan: jumlah pengajuan Maker-Checker yang menunggu verifikasi (hanya untuk CEO & CFO).
  const financePendingCount = canReviewSubmissions(matchedUser.role) ? await pendingSubmissionCount() : 0;

  // Badge Sampah hanya menghitung Sampah Keuangan untuk SUPER_ADMIN & FINANCE_ADMIN.
  const financeTrashCount = canWriteLedger(matchedUser.role) ? await countFinanceTrash() : 0;
  // Sampah Studio Data: hanya laporan yang boleh dikelola pengguna ini (Keuangan tetap terproteksi).
  const [studioTrashCount, sheetTrashCount] = await Promise.all([
    countStudioTrash({ id: matchedUser.id, role: matchedUser.role }),
    countSheetTrash({ id: matchedUser.id, role: matchedUser.role }),
  ]);

  // Sprint aktif = pekan yang sedang berjalan; sprint pekan mendatang (dibuat otomatis dari tenggat) tidak menggesernya.
  const now = Date.now();
  const activeSprint =
    sprints.find((s) => s.startDate.getTime() <= now && s.endDate.getTime() >= now) ??
    sprints.find((s) => s.startDate.getTime() <= now) ??
    sprints[sprints.length - 1] ??
    null;

  return {
    user: {
      ...session.user,
      id: matchedUser.id,
      claimed: true,
      name: matchedUser.name,
      fullName: matchedUser.fullName,
      role: matchedUser.role,
      division: matchedUser.division,
      avatarColor: matchedUser.avatarColor,
      hasCompletedOnboarding: matchedUser.hasCompletedOnboarding,
      isCoFounder: matchedUser.isCoFounder,
      // Status Panduan Halaman dari server → strip sambutan tidak berkedip saat hidrasi.
      onboardingState: parseOnboardingState(sessionRow?.onboardingState),
    },
    activeSprint,
    sprints: sprints.map((s) => ({ id: s.id, title: s.title })),
    teamMembers: teamMembers.map((m) => ({
      id: m.id,
      name: m.name,
      fullName: m.fullName,
      division: m.division,
      avatarColor: m.avatarColor,
    })),
    trashCount: trashedTaskCount + trashedLeadCount + financeTrashCount + studioTrashCount + sheetTrashCount,
    financePendingCount,
  };
}
