"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  History,
  KeyRound,
  Layers,
  Loader2,
  RefreshCw,
  Mail,
  MailX,
  Pencil,
  Power,
  Shield,
  Lightbulb,
  UserPlus,
  UserX,
} from "lucide-react";
import { Role } from "@prisma/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PopUpSelect } from "@/components/ui/popup-select";
import { UserAvatar } from "@/components/shared/user-avatar";
import { notifyWorkspaceMutation } from "@/components/shared/auto-live-sync";
import { AUTH_AUDIT_EVENT_LABELS, DIVISIONS, ROLE_META } from "@/lib/constants";
import { BUSINESS_LINES, getCoFounderProfile } from "@/lib/team-profiles";
import { formatTanggalWaktu } from "@/lib/utils";
import { CO_FOUNDER_QUOTA, TEAM_AUDIT_LABELS, TEAM_UNITS, type TeamAuditDTO } from "@/lib/team-admin-shared";
import {
  AddMemberDialog,
  ConfirmActionDialog,
  EditMemberDialog,
  memberRoleLabel,
  teamRequest,
  type ConfirmRequest,
} from "@/components/tim/team-admin-dialogs";

export interface TeamMemberRow {
  id: string;
  name: string;
  fullName: string;
  email: string | null;
  role: Role;
  division: string;
  avatarColor: string;
  isActive: boolean;
  isCoFounder: boolean;
  title: string | null;
  unit: string | null;
  activeTaskCount: number;
  doneTaskCount: number;
  leadCount: number;
  /** null bila penonton bukan SUPER_ADMIN. */
  articleOnboardingDone?: boolean | null;
}

interface AuthAuditRow {
  id: string;
  userId: string | null;
  email: string | null;
  event: keyof typeof AUTH_AUDIT_EVENT_LABELS;
  userAgent: string | null;
  createdAt: string;
}

interface TeamClientProps {
  initialUsers: TeamMemberRow[];
  currentUserRole: Role;
  currentUserId: string;
  initialAuditLogs?: AuthAuditRow[];
  initialTeamAudit?: TeamAuditDTO[];
}

const NO_AUTH_LOGS: AuthAuditRow[] = [];
const NO_TEAM_AUDIT: TeamAuditDTO[] = [];

export function TeamClient({
  initialUsers,
  currentUserRole,
  currentUserId,
  initialAuditLogs = NO_AUTH_LOGS,
  initialTeamAudit = NO_TEAM_AUDIT,
}: TeamClientProps) {
  const router = useRouter();
  const [users, setUsers] = useState<TeamMemberRow[]>(initialUsers);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuthAuditRow[]>(initialAuditLogs);
  const [securityBusyId, setSecurityBusyId] = useState<string | null>(null);
  const [teamAudit, setTeamAudit] = useState<TeamAuditDTO[]>(initialTeamAudit);
  const [addOpen, setAddOpen] = useState(false);
  const [editing, setEditing] = useState<TeamMemberRow | null>(null);
  const [confirmReq, setConfirmReq] = useState<ConfirmRequest | null>(null);

  useEffect(() => {
    setUsers(initialUsers);
  }, [initialUsers]);

  useEffect(() => {
    setAuditLogs(initialAuditLogs);
  }, [initialAuditLogs]);

  useEffect(() => {
    setTeamAudit(initialTeamAudit);
  }, [initialTeamAudit]);

  const isSuperAdmin = currentUserRole === Role.SUPER_ADMIN;
  const founderCount = users.filter((u) => u.isCoFounder).length;

  async function refreshTeamAudit() {
    if (!isSuperAdmin) return;
    try {
      const res = await fetch("/api/admin/team", { cache: "no-store", credentials: "same-origin" });
      if (!res.ok) return;
      const data = (await res.json()) as { audit?: TeamAuditDTO[] };
      if (data.audit) setTeamAudit(data.audit);
    } catch {
      // riwayat bersifat informatif
    }
  }

  /** Setelah tambah/ubah/lepas Gmail: tutup dialog, tampilkan pesan, muat ulang data server. */
  async function afterAdminAction(message: string) {
    setAddOpen(false);
    setEditing(null);
    setConfirmReq(null);
    setError(null);
    setNotice(message);
    notifyWorkspaceMutation();
    await Promise.all([refreshTeamAudit(), refreshAuditLogs()]);
    router.refresh();
  }

  function askUnbind(member: TeamMemberRow) {
    setConfirmReq({
      key: "unbind-gmail",
      title: "Lepas Gmail dari slot ini?",
      tone: "amber",
      confirmLabel: "Lepas Gmail",
      message: (
        <>
          Lepas akun Gmail <strong className="break-all text-[#18221F]">{member.email}</strong> dari slot{" "}
          <strong className="text-[#18221F]">{member.fullName}</strong>? Seluruh data tugas dan riwayat tetap aman, sesi lama akan
          keluar otomatis, dan slot ini siap diklaim ulang dengan Gmail yang benar.
        </>
      ),
      run: async () => {
        const { ok, data } = await teamRequest(`/api/admin/team/${member.id}/unbind-gmail`, "POST");
        return { ok, error: data.error, message: data.message };
      },
    });
  }

  function askToggleActive(member: TeamMemberRow) {
    const deactivate = member.isActive;
    setConfirmReq({
      key: deactivate ? "deactivate-member" : "reactivate-member",
      title: deactivate ? `Nonaktifkan ${member.name}?` : `Aktifkan kembali ${member.name}?`,
      tone: deactivate ? "amber" : "emerald",
      confirmLabel: deactivate ? "Nonaktifkan" : "Aktifkan Kembali",
      message: deactivate
        ? "Akses masuk ditutup dan sesi aktif berakhir. Tugas, artikel, dan catatan pembukuan atas nama anggota ini tetap utuh dan bisa diaktifkan kembali kapan saja."
        : "Anggota bisa masuk kembali dengan Gmail yang terhubung ke slotnya.",
      run: async () => {
        const { ok, data } = await teamRequest(`/api/admin/team/${member.id}`, "PATCH", { isActive: !deactivate });
        return {
          ok,
          error: data.error,
          message: deactivate ? `${member.name} dinonaktifkan. Riwayatnya tetap tersimpan.` : `${member.name} aktif kembali.`,
        };
      },
    });
  }

  async function refreshAuditLogs() {
    if (!isSuperAdmin) return;
    try {
      const res = await fetch("/api/auth-audit", {
        cache: "no-store",
        credentials: "same-origin",
      });
      if (!res.ok) return;
      const data = (await res.json()) as { logs?: AuthAuditRow[] };
      if (data.logs) setAuditLogs(data.logs);
    } catch {
      // abaikan — log bersifat informatif
    }
  }

  async function forceLogout(id: string, name: string) {
    setSecurityBusyId(id);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/users/${id}/force-logout`, {
        method: "POST",
        credentials: "same-origin",
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Gagal memaksa logout anggota.");
        return;
      }
      setNotice(data.message ?? `Semua sesi ${name} telah diputus.`);
      notifyWorkspaceMutation();
      await refreshAuditLogs();
      router.refresh();
    } catch {
      setError("Gagal terhubung ke server.");
    } finally {
      setSecurityBusyId(null);
    }
  }

  async function resetCredential(id: string, name: string) {
    setSecurityBusyId(id);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/users/${id}/reset-session`, {
        method: "POST",
        credentials: "same-origin",
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Gagal mereset kredensial anggota.");
        return;
      }
      setNotice(data.message ?? `Kredensial ${name} direset.`);
      notifyWorkspaceMutation();
      await refreshAuditLogs();
      router.refresh();
    } catch {
      setError("Gagal terhubung ke server.");
    } finally {
      setSecurityBusyId(null);
    }
  }

  async function updateMember(
    id: string,
    patch: { role?: Role; division?: string; unit?: string; isActive?: boolean }
  ) {
    setSavingId(id);
    setError(null);
    try {
      const res = await fetch(`/api/admin/team/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Gagal memperbarui data anggota.");
        return;
      }
      void refreshTeamAudit();
      setUsers((prev) =>
        prev.map((u) =>
          u.id === id
            ? {
                ...u,
                role: data.user.role,
                division: data.user.division,
                unit: data.user.unit,
                isActive: data.user.isActive,
              }
            : u
        )
      );
      notifyWorkspaceMutation();
      router.refresh();
    } catch {
      setError("Gagal terhubung ke server.");
    } finally {
      setSavingId(null);
    }
  }

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-[13.5px] text-rose-700">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-2xl border border-[#0F4C3A]/15 bg-[#EEF5F2] px-4 py-3 text-[13.5px] text-[#0F4C3A]">
          {notice}
        </div>
      )}

      {isSuperAdmin && (
        <section className="apple-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5" data-team-admin-bar="" data-tour="tim-admin">
          <div className="min-w-0">
            <p className="font-heading text-[15px] font-semibold text-[#1D1D1F]">Kelola Anggota Tim</p>
            <p className="mt-0.5 text-[13px] text-[#6E6E73]">
              <span className="tabular-nums">{users.filter((u) => u.isActive).length}</span> anggota aktif ·{" "}
              <span data-founder-count="" className="tabular-nums">
                Mitra Pendiri {founderCount}/{CO_FOUNDER_QUOTA}
              </span>{" "}
              · porsi 60% Syirkah &lsquo;Abdan selalu dibagi ke 7 Co-Founder
            </p>
          </div>
          <Button
            type="button"
            variant="filled"
            shape="roundedRect"
            size="sm"
            onClick={() => setAddOpen(true)}
            className="hidden shrink-0 gap-1.5 md:inline-flex"
            data-fab-action=""
            data-fab-label="Tambah Anggota"
            data-add-member=""
          >
            <UserPlus className="h-4 w-4" strokeWidth={1.75} />
            Tambah Anggota
          </Button>
        </section>
      )}

      {/* Ringkasan 5 Layanan KaryaKita */}
      <section className="aurora-card p-5 sm:p-6 space-y-4" data-tour="tim-services">
        <div className="flex items-center gap-2 text-[#0F4C3A]">
          <Layers className="h-[18px] w-[18px]" strokeWidth={1.75} />
          <h3 className="font-heading text-[16px] font-semibold text-[#1D1D1F]">
            Struktur 5 Layanan KaryaKita AI &amp; Venture Studio
          </h3>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {BUSINESS_LINES.map((line) => (
            <div
              key={line.code}
              className="rounded-2xl border border-black/[0.06] bg-white/90 p-3.5"
            >
              <Badge shape="square" className="bg-[#EEF5F2] text-[#0F4C3A] ring-1 ring-inset ring-[#0F4C3A]/20 text-[11px]">
                {line.code}
              </Badge>
              <p className="mt-2 font-heading text-[13.5px] font-semibold text-[#1D1D1F]">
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

      {/* Grid 7 Kartu Profil Co-Founder */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {users.map((member) => {
          const roleMeta = ROLE_META[member.role];
          // Profil tetap hanya milik 7 Mitra Pendiri; anggota baru memakai jabatan & unitnya sendiri.
          const profile = member.isCoFounder ? getCoFounderProfile(member.name, member.division) : null;
          const isSelf = member.id === currentUserId;
          const totalTasks = member.activeTaskCount + member.doneTaskCount;
          const progressPct =
            totalTasks > 0 ? Math.round((member.doneTaskCount / totalTasks) * 100) : 0;

          return (
            <div
              key={member.id}
              data-member-card={member.name} data-tour="tim-members"
              data-member-active={member.isActive ? "true" : "false"}
              className={`apple-card flex flex-col justify-between p-5 sm:p-6 ${member.isActive ? "" : "opacity-70"}`}
            >
              <div className="space-y-4">
                {/* Header Profil */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-1 items-center gap-3.5">
                    <UserAvatar
                      name={member.name}
                      avatarColor={member.avatarColor}
                      size="lg"
                    />
                    <div className="min-w-0">
                      <h3 className="font-heading text-[17px] font-bold text-[#1D1D1F]">
                        {profile?.displayName ?? member.name}
                      </h3>
                      <p className="text-[13px] font-semibold text-[#0F4C3A] leading-snug">
                        {profile?.fullTitle ?? member.title ?? (member.unit ? `Unit ${member.unit}` : `Divisi ${member.division}`)}
                      </p>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {member.isCoFounder && (
                          <span data-cofounder-badge="" className="inline-flex items-center rounded-full bg-[#EEF5F2] px-2 py-0.5 text-[11px] font-semibold text-[#0F4C3A]">
                            {profile?.isFounder ? "Founder" : "Mitra Pendiri"}
                          </span>
                        )}
                        {!member.email && (
                          <span data-unclaimed-badge="" className="inline-flex items-center rounded-full bg-[#FEF6E7] px-2 py-0.5 text-[11px] font-semibold text-[#B45309]">
                            Menunggu Klaim Gmail
                          </span>
                        )}
                        {!member.isActive && (
                          <span data-inactive-badge="" className="inline-flex items-center rounded-full bg-[#F1F5F9] px-2 py-0.5 text-[11px] font-semibold text-[#475569]">
                            Nonaktif
                          </span>
                        )}
                      </div>
                      {typeof member.articleOnboardingDone === "boolean" && (
                        <span
                          data-onboarding-badge={member.articleOnboardingDone ? "done" : "pending"}
                          className={
                            member.articleOnboardingDone
                              ? "mt-1.5 inline-flex items-center rounded-full bg-[#EEF5F2] px-2 py-0.5 text-[11px] font-semibold text-[#0F4C3A]"
                              : "mt-1.5 inline-flex items-center rounded-full bg-[#FEF6E7] px-2 py-0.5 text-[11px] font-semibold text-[#B45309]"
                          }
                        >
                          {member.articleOnboardingDone ? "Panduan Editor ✓" : "Belum Onboarding"}
                        </span>
                      )}
                    </div>
                  </div>
                  <Badge shape="square" className={`shrink-0 ${roleMeta.badgeClass}`}>
                    {memberRoleLabel(member.role, member.isCoFounder)}
                  </Badge>
                </div>

                {/* Layanan & Divisi Chips */}
                {profile && (
                  <div className="flex flex-wrap gap-1.5">
                    {profile.businessLines.map((line) => (
                      <Badge
                        key={line}
                        shape="square"
                        className="bg-[#F5F5F7] text-[#3A3A3C] ring-1 ring-inset ring-black/[0.08] text-[11.5px]"
                      >
                        {line}
                      </Badge>
                    ))}
                    <Badge
                      shape="square"
                      className="bg-[#F5F5F7] text-[#3A3A3C] ring-1 ring-inset ring-black/[0.08] text-[11.5px]"
                    >
                      Divisi {member.division}
                    </Badge>
                  </div>
                )}

                {!profile && member.unit && (
                  <div className="flex flex-wrap gap-1.5">
                    <Badge shape="square" className="bg-[#F5F5F7] text-[#3A3A3C] ring-1 ring-inset ring-black/[0.08] text-[11.5px]">
                      {member.unit}
                    </Badge>
                  </div>
                )}

                {/* Spesialisasi, Minat & Passion */}
                {profile && (
                  <div className="rounded-2xl bg-[#F5F5F7]/85 p-3.5 space-y-1.5">
                    <div className="flex items-center gap-1.5 text-[11.5px] font-semibold uppercase tracking-wider text-[#0F4C3A]">
                      <Lightbulb className="h-3.5 w-3.5" strokeWidth={1.75} />
                      <span>Spesialisasi, Minat &amp; Passion</span>
                    </div>
                    {profile.interests && (
                      <p className="text-[12.5px] text-[#1D1D1F]">
                        <span className="font-semibold">Minat:</span> {profile.interests}
                      </p>
                    )}
                    <p className="text-[12.5px] leading-relaxed text-[#6E6E73]">
                      <span className="font-semibold text-[#1D1D1F]">Passion:</span>{" "}
                      {profile.passion}
                    </p>
                  </div>
                )}

                {/* Deskripsi Tugas Strategis & Wewenang Operasional */}
                {profile && (
                  <div className="rounded-2xl bg-[#F5F5F7]/55 p-4 space-y-2.5">
                    <p className="text-[11.5px] font-semibold uppercase tracking-wider text-[#6E6E73]">
                      Tugas Strategis &amp; Wewenang Operasional
                    </p>
                    <div className="space-y-2">
                      {profile.duties.map((duty) => (
                        <div key={duty.heading} className="text-[12.5px] leading-relaxed">
                          <p className="font-semibold text-[#1D1D1F]">• {duty.heading}</p>
                          <p className="mt-0.5 pl-3 text-[#6E6E73]">{duty.detail}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Rasio Tugas Selesai + Progress Bar Tipis */}
                <div className="rounded-2xl bg-[#F5F5F7]/75 p-3.5 space-y-2">
                  <div className="flex items-center justify-between text-[12.5px]">
                    <span className="font-medium text-[#6E6E73]">Rasio Tugas Selesai</span>
                    <span className="font-semibold text-[#1D1D1F] tabular-nums">
                      {member.doneTaskCount}/{totalTasks} ({progressPct}%)
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EAEAEE]">
                    <div
                      className="h-full rounded-full bg-[#0F4C3A] transition-all"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between pt-0.5 text-[12px] text-[#6E6E73] tabular-nums">
                    <span>{member.activeTaskCount} tugas aktif</span>
                    <span>{member.leadCount} prospek PIC</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 rounded-xl bg-[#F5F5F7] px-3 py-2 text-[12.5px] text-[#6E6E73]">
                  <Mail className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                  <span className="truncate">
                    {member.email ?? "Menunggu Klaim Gmail (Onboarding)"}
                  </span>
                </div>
              </div>

              <div className="mt-4 space-y-3 border-t border-black/[0.06] pt-3.5">
                {isSuperAdmin && (
                  <div className="grid grid-cols-2 gap-2">
                    <PopUpSelect
                      ariaLabel={`Peran ${member.name}`}
                      disabled={savingId === member.id}
                      value={member.role}
                      onValueChange={(val) =>
                        updateMember(member.id, { role: val as Role })
                      }
                      shape="roundedRect"
                      variant="field"
                      options={Object.keys(ROLE_META).map((value) => ({
                        value,
                        label: memberRoleLabel(value as Role, member.isCoFounder),
                      }))}
                    />

                    {member.isCoFounder ? (
                      <PopUpSelect
                        ariaLabel={`Divisi ${member.name}`}
                        disabled={savingId === member.id}
                        value={member.division}
                        onValueChange={(val) =>
                          updateMember(member.id, { division: val })
                        }
                        shape="roundedRect"
                        variant="field"
                        options={DIVISIONS.map((div) => ({
                          value: div,
                          label: div,
                        }))}
                      />
                    ) : (
                      <PopUpSelect
                        ariaLabel={`Unit ${member.name}`}
                        disabled={savingId === member.id}
                        value={member.unit ?? ""}
                        onValueChange={(val) => updateMember(member.id, { unit: val })}
                        shape="roundedRect"
                        variant="field"
                        options={TEAM_UNITS.map((u) => ({ value: u, label: u }))}
                      />
                    )}
                  </div>
                )}

                {isSuperAdmin && (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="destructive"
                      shape="roundedRect"
                      size="sm"
                      disabled={securityBusyId === member.id || savingId === member.id}
                      onClick={() => forceLogout(member.id, member.name)}
                      className="gap-1.5"
                    >
                      {securityBusyId === member.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={2} />
                      ) : (
                        <UserX className="h-3.5 w-3.5" strokeWidth={1.75} />
                      )}
                      Paksa Logout
                    </Button>
                    <Button
                      type="button"
                      variant="amber"
                      shape="roundedRect"
                      size="sm"
                      disabled={securityBusyId === member.id || savingId === member.id}
                      onClick={() => resetCredential(member.id, member.name)}
                      className="gap-1.5"
                    >
                      <KeyRound className="h-3.5 w-3.5" strokeWidth={1.75} />
                      Reset Kredensial
                    </Button>
                    {member.email && !isSelf && (
                      <Button
                        type="button"
                        variant="amber"
                        shape="roundedRect"
                        size="sm"
                        disabled={securityBusyId === member.id || savingId === member.id}
                        onClick={() => askUnbind(member)}
                        className="gap-1.5"
                        data-unbind-gmail={member.name}
                      >
                        <MailX className="h-3.5 w-3.5" strokeWidth={1.75} />
                        Lepas Gmail
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="plain"
                      shape="roundedRect"
                      size="sm"
                      disabled={savingId === member.id}
                      onClick={() => setEditing(member)}
                      className="gap-1.5"
                      data-edit-member={member.name}
                    >
                      <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
                      Ubah Data
                    </Button>
                    {!isSelf && (
                      <Button
                        type="button"
                        variant="plain"
                        shape="roundedRect"
                        size="sm"
                        disabled={savingId === member.id}
                        onClick={() => askToggleActive(member)}
                        className="gap-1.5"
                        data-toggle-active={member.name}
                      >
                        <Power className="h-3.5 w-3.5" strokeWidth={1.75} />
                        {member.isActive ? "Nonaktifkan" : "Aktifkan Kembali"}
                      </Button>
                    )}
                  </div>
                )}

                <Link
                  href={`/tugas?assigneeId=${member.id}`}
                  className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#0F4C3A] hover:underline"
                >
                  Lihat tugas {member.name}
                  <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
                </Link>
              </div>
            </div>
          );
        })}
      </div>

      {/* Panel Keamanan Sesi (khusus SUPER_ADMIN) */}
      {isSuperAdmin && (
        <div className="apple-card p-6">
          <div className="mb-4 flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5">
              <History className="h-5 w-5 text-[#0F4C3A]" strokeWidth={1.75} />
              <div>
                <h3 className="font-heading text-[16px] font-semibold text-[#1D1D1F]">
                  20 Aktivitas Autentikasi Terakhir
                </h3>
                <p className="text-[13px] text-[#6E6E73]">
                  Pantau login, logout, paksa keluar, dan reset kredensial seluruh tim.
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="plain"
              shape="roundedRect"
              size="sm"
              onClick={() => void refreshAuditLogs()}
              className="gap-1.5"
            >
              <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} />
              Muat ulang
            </Button>
          </div>

          {auditLogs.length === 0 ? (
            <p className="rounded-2xl bg-[#F5F5F7] px-4 py-5 text-center text-[13px] text-[#6E6E73]">
              Belum ada aktivitas autentikasi tercatat.
            </p>
          ) : (
            <ul className="divide-y divide-black/[0.06] rounded-2xl border border-black/[0.06] bg-white">
              {auditLogs.map((log) => (
                <li key={log.id} className="flex items-start justify-between gap-3 px-4 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-medium text-[#1D1D1F]">
                      {AUTH_AUDIT_EVENT_LABELS[log.event] ?? log.event}
                    </p>
                    <p className="truncate text-[12px] text-[#6E6E73]">
                      {log.email ?? "—"}
                    </p>
                  </div>
                  <span className="shrink-0 whitespace-nowrap text-[11.5px] tabular-nums text-[#6E6E73]">
                    {formatTanggalWaktu(log.createdAt)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Riwayat Perubahan Tim (khusus SUPER_ADMIN, permanen) */}
      {isSuperAdmin && (
        <div className="apple-card p-6" data-team-audit="">
          <div className="mb-4 flex items-center gap-2.5">
            <History className="h-5 w-5 text-[#0F4C3A]" strokeWidth={1.75} />
            <div>
              <h3 className="font-heading text-[16px] font-semibold text-[#1D1D1F]">Riwayat Perubahan Tim</h3>
              <p className="text-[13px] text-[#6E6E73]">Tambah anggota, perubahan peran/unit, nonaktif, dan pelepasan Gmail. Tidak bisa dihapus.</p>
            </div>
          </div>
          {teamAudit.length === 0 ? (
            <p className="rounded-2xl bg-[#F5F5F7] px-4 py-5 text-center text-[13px] text-[#6E6E73]">Belum ada perubahan tim tercatat.</p>
          ) : (
            <ul className="divide-y divide-black/[0.06] rounded-2xl border border-black/[0.06] bg-white">
              {teamAudit.map((a) => (
                <li key={a.id} className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-start sm:justify-between sm:gap-3" data-team-audit-entry={a.action}>
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-[#1D1D1F]">
                      {TEAM_AUDIT_LABELS[a.action] ?? a.action} · {a.targetName}
                    </p>
                    <p className="break-words text-[12.5px] leading-relaxed text-[#6E6E73]">{a.summary}</p>
                    {a.email && <p className="break-all text-[12px] text-[#6E6E73]">{a.email}</p>}
                    <p className="text-[12px] text-[#6E6E73]">oleh {a.actorName}</p>
                  </div>
                  <span className="shrink-0 whitespace-nowrap text-[11.5px] tabular-nums text-[#6E6E73]">{formatTanggalWaktu(a.createdAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Ringkasan Hak Akses */}
      <div className="apple-card p-6" data-tour="tim-roles">
        <div className="mb-4 flex items-center gap-2.5">
          <Shield className="h-5 w-5 text-[#0F4C3A]" strokeWidth={1.75} />
          <div>
            <h3 className="font-heading text-[16px] font-semibold text-[#1D1D1F]">
              Matriks Peran &amp; Self-Onboarding Tim
            </h3>
            <p className="text-[13px] text-[#6E6E73]">
              Setiap Co-Founder mengklaim slotnya sendiri melalui Google Login dan Kode Undangan Tim.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {Object.entries(ROLE_META).map(([key, meta]) => (
            <div
              key={key}
              className="rounded-2xl border border-black/[0.06] bg-[#FAFAFB] p-3.5"
            >
              <Badge shape="square" className={meta.badgeClass}>
                {meta.label}
              </Badge>
              <p className="mt-2.5 text-[12.5px] leading-relaxed text-[#6E6E73]">
                {meta.description}
              </p>
            </div>
          ))}
        </div>

        <div className="mt-4 flex items-center gap-2 text-[12.5px] text-[#6E6E73]">
          <CheckCircle2 className="h-4 w-4 text-[#0F4C3A]" strokeWidth={1.75} />
          <span>7 Co-Founder STMIK Tazkia terhubung lintas 5 Layanan KaryaKita</span>
        </div>
      </div>
      {isSuperAdmin && (
        <>
          <AddMemberDialog open={addOpen} onOpenChange={setAddOpen} founderCount={founderCount} onDone={afterAdminAction} />
          <EditMemberDialog member={editing} onOpenChange={(v) => !v && setEditing(null)} onDone={afterAdminAction} />
          <ConfirmActionDialog request={confirmReq} onOpenChange={(v) => !v && setConfirmReq(null)} onDone={afterAdminAction} />
        </>
      )}
    </div>
  );
}
