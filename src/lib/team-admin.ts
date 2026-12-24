import "server-only";
import { Prisma, Role, TeamAuditAction } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { writeAuthAudit } from "@/lib/auth-session";
import { DIVISIONS, ROLE_META } from "@/lib/constants";
import { CO_FOUNDER_PROFILES } from "@/lib/team-profiles";
import {
  CO_FOUNDER_QUOTA,
  type CreateMemberInput,
  type TeamAuditDTO,
  type UpdateMemberInput,
} from "@/lib/team-admin-shared";

export class TeamError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export const UNBIND_SELF_ERROR = "Tidak dapat melepas Gmail dari akun Super Admin yang sedang aktif";

const NEW_MEMBER_COLORS = ["#15634D", "#0F766E", "#B45309", "#365314", "#7C2D12", "#3F6212", "#115E59", "#92400E"];

export const memberSelect = {
  id: true,
  name: true,
  fullName: true,
  email: true,
  role: true,
  division: true,
  avatarColor: true,
  isActive: true,
  isCoFounder: true,
  title: true,
  unit: true,
} satisfies Prisma.UserSelect;

/**
 * Nama panggilan yang kata pertamanya sama dengan profil Mitra Pendiri akan "meminjam"
 * profil itu di seluruh Hub (getCoFounderProfile mencocokkan kata pertama), jadi ditolak.
 */
function collidesWithFounderProfile(name: string): boolean {
  const first = (name.trim().split(/\s+/)[0] ?? "").toLowerCase();
  return Object.keys(CO_FOUNDER_PROFILES).some((k) => k.toLowerCase() === first) || first === "maul" || first === "nazwa";
}

const roleLabel = (role: Role) => ROLE_META[role]?.label ?? role;

async function emailTaken(tx: Prisma.TransactionClient, email: string, exceptId?: string) {
  const hit = await tx.user.findFirst({
    where: { email: { equals: email, mode: "insensitive" }, ...(exceptId ? { NOT: { id: exceptId } } : {}) },
    select: { name: true },
  });
  return hit?.name ?? null;
}

export async function createMember(actorId: string, input: CreateMemberInput) {
  if (collidesWithFounderProfile(input.name)) {
    throw new TeamError(409, "Nama panggilan ini sama dengan profil Mitra Pendiri. Gunakan nama panggilan lain, misalnya nama kedua.");
  }
  return prisma.$transaction(async (tx) => {
    const sameName = await tx.user.findFirst({
      where: { name: { equals: input.name, mode: "insensitive" } },
      select: { id: true },
    });
    if (sameName) throw new TeamError(409, `Nama panggilan "${input.name}" sudah dipakai anggota lain.`);

    if (input.email) {
      const owner = await emailTaken(tx, input.email);
      if (owner) throw new TeamError(409, `Gmail ini sudah terhubung ke slot ${owner}.`);
    }

    if (input.isCoFounder) {
      const founders = await tx.user.count({ where: { isCoFounder: true } });
      if (founders >= CO_FOUNDER_QUOTA) {
        throw new TeamError(
          409,
          `Kuota Mitra Pendiri sudah penuh (${founders}/${CO_FOUNDER_QUOTA}). Porsi 60% Syirkah 'Abdan tetap dibagi ke 7 Co-Founder; tambahkan sebagai anggota tim.`,
        );
      }
    }

    const total = await tx.user.count();
    const user = await tx.user.create({
      data: {
        name: input.name,
        fullName: input.fullName,
        title: input.title,
        unit: input.unit,
        // Divisi lama dipetakan ke profil Mitra Pendiri; anggota baru memakai nama unitnya.
        division: input.unit,
        role: input.role,
        isCoFounder: input.isCoFounder,
        email: input.email,
        avatarColor: NEW_MEMBER_COLORS[total % NEW_MEMBER_COLORS.length],
      },
      select: memberSelect,
    });

    await tx.teamAuditLog.create({
      data: {
        action: TeamAuditAction.MEMBER_CREATED,
        actorId,
        targetId: user.id,
        email: input.email,
        summary: [
          `${input.fullName} (${input.name})`,
          input.title ?? null,
          `Unit ${input.unit}`,
          roleLabel(input.role),
          input.isCoFounder ? "Mitra Pendiri" : "Anggota tim (bukan Mitra Pendiri)",
          input.email ? "Gmail diisi admin" : "Menunggu klaim Gmail",
        ]
          .filter(Boolean)
          .join(" · "),
      },
    });
    return user;
  });
}

export async function updateMember(actorId: string, targetId: string, input: UpdateMemberInput) {
  return prisma.$transaction(async (tx) => {
    const target = await tx.user.findUnique({ where: { id: targetId }, select: memberSelect });
    if (!target) throw new TeamError(404, "Anggota tim tidak ditemukan.");

    if (targetId === actorId) {
      if (input.isActive === false) throw new TeamError(400, "Super Admin tidak dapat menonaktifkan akunnya sendiri.");
      if (input.role !== undefined && input.role !== Role.SUPER_ADMIN) {
        throw new TeamError(400, "Super Admin tidak dapat menurunkan perannya sendiri.");
      }
    }

    const data: Prisma.UserUpdateInput = {};
    const changes: string[] = [];

    if (input.role !== undefined && input.role !== target.role) {
      data.role = input.role;
      changes.push(`Peran: ${roleLabel(target.role)} → ${roleLabel(input.role)}`);
    }
    if (input.title !== undefined) {
      const title = input.title ? input.title : null;
      if (title !== target.title) {
        data.title = title;
        changes.push(`Jabatan: ${target.title ?? "—"} → ${title ?? "—"}`);
      }
    }
    if (input.unit !== undefined && input.unit !== target.unit) {
      data.unit = input.unit;
      changes.push(`Unit: ${target.unit ?? "—"} → ${input.unit ?? "—"}`);
      // Anggota non-pendiri: divisi selalu mengikuti unit agar tidak meminjam profil pendiri.
      if (!target.isCoFounder && input.unit) data.division = input.unit;
    }
    if (input.division !== undefined && input.division !== target.division) {
      if (!target.isCoFounder) {
        throw new TeamError(400, "Divisi hanya diatur untuk Mitra Pendiri. Untuk anggota tim, ubah Unit Layanan.");
      }
      if (!(DIVISIONS as readonly string[]).includes(input.division)) {
        throw new TeamError(400, "Divisi tidak dikenal.");
      }
      data.division = input.division;
      changes.push(`Divisi: ${target.division} → ${input.division}`);
    }
    let action: TeamAuditAction = TeamAuditAction.MEMBER_UPDATED;
    if (input.isActive !== undefined && input.isActive !== target.isActive) {
      data.isActive = input.isActive;
      action = input.isActive ? TeamAuditAction.MEMBER_REACTIVATED : TeamAuditAction.MEMBER_DEACTIVATED;
      changes.push(input.isActive ? "Status: Nonaktif → Aktif" : "Status: Aktif → Nonaktif (riwayat tetap utuh)");
    }

    if (changes.length === 0) return target;

    const user = await tx.user.update({ where: { id: targetId }, data, select: memberSelect });
    await tx.teamAuditLog.create({
      data: { action, actorId, targetId, email: target.email, summary: changes.join(" · ") },
    });
    return user;
  });
}

/**
 * Lepas ikatan Gmail dari slot tanpa menghapus baris User: tugas, artikel, pembukuan,
 * dan riwayat tetap menunjuk ke slot yang sama. Sesi lama langsung gugur karena
 * sessionVersion naik dan email tidak lagi cocok di jwt callback.
 */
export async function unbindGmail(actor: { id: string; email: string }, targetId: string, userAgent: string | null) {
  if (targetId === actor.id) throw new TeamError(400, UNBIND_SELF_ERROR);

  const result = await prisma.$transaction(async (tx) => {
    const target = await tx.user.findUnique({ where: { id: targetId }, select: { id: true, name: true, email: true } });
    if (!target) throw new TeamError(404, "Anggota tim tidak ditemukan.");
    if (!target.email) throw new TeamError(409, `Slot ${target.name} belum terhubung Gmail.`);

    // Kondisi email ikut dicek agar dua klik bersamaan tidak mencatat dua kali.
    const updated = await tx.user.updateMany({
      where: { id: targetId, email: target.email },
      data: {
        email: null,
        sessionVersion: { increment: 1 },
        // Pemilik slot yang benar akan melihat panduan awal miliknya sendiri.
        hasCompletedOnboarding: false,
        articleOnboardingCompletedAt: null,
        articleOnboardingVersion: 0,
      },
    });
    if (updated.count === 0) throw new TeamError(409, `Slot ${target.name} baru saja berubah. Muat ulang halaman.`);

    await tx.teamAuditLog.create({
      data: {
        action: TeamAuditAction.GMAIL_UNBOUND,
        actorId: actor.id,
        targetId,
        email: target.email,
        summary: `Gmail dilepas dari slot ${target.name}; sesi lama diputus, slot menunggu klaim Gmail`,
      },
    });
    return target;
  });

  await writeAuthAudit({
    userId: result.id,
    email: result.email,
    event: "FORCE_LOGOUT",
    userAgent: `unbind-by:${actor.email} | ${userAgent ?? ""}`,
  });
  return result;
}

export async function listTeamAudit(take = 30): Promise<TeamAuditDTO[]> {
  const rows = await prisma.teamAuditLog.findMany({
    orderBy: { createdAt: "desc" },
    take,
    select: {
      id: true,
      action: true,
      email: true,
      summary: true,
      createdAt: true,
      actor: { select: { name: true } },
      target: { select: { name: true } },
    },
  });
  return rows.map((r) => ({
    id: r.id,
    action: r.action,
    actorName: r.actor.name,
    targetName: r.target.name,
    email: r.email,
    summary: r.summary,
    createdAt: r.createdAt.toISOString(),
  }));
}

export function teamErrorResponse(err: unknown) {
  if (err instanceof TeamError) return { status: err.status, body: { error: err.message } };
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
    return { status: 409, body: { error: "Gmail ini sudah terhubung ke slot lain." } };
  }
  throw err;
}
