"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Mail,
  Shield,
  Sparkles,
} from "lucide-react";
import { Role } from "@prisma/client";
import { Badge } from "@/components/ui/badge";
import { UserAvatar } from "@/components/shared/user-avatar";
import { DIVISIONS, ROLE_META } from "@/lib/constants";
import { getCoFounderProfile } from "@/lib/team-profiles";

export interface TeamMemberRow {
  id: string;
  name: string;
  fullName: string;
  email: string | null;
  role: Role;
  division: string;
  avatarColor: string;
  isActive: boolean;
  activeTaskCount: number;
  doneTaskCount: number;
  leadCount: number;
}

interface TeamClientProps {
  initialUsers: TeamMemberRow[];
  currentUserRole: Role;
}

export function TeamClient({ initialUsers, currentUserRole }: TeamClientProps) {
  const router = useRouter();
  const [users, setUsers] = useState<TeamMemberRow[]>(initialUsers);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isSuperAdmin = currentUserRole === Role.SUPER_ADMIN;

  async function updateMember(
    id: string,
    patch: { role?: Role; division?: string; isActive?: boolean }
  ) {
    setSavingId(id);
    setError(null);
    try {
      const res = await fetch(`/api/users/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Gagal memperbarui data anggota.");
        return;
      }
      setUsers((prev) =>
        prev.map((u) =>
          u.id === id
            ? {
                ...u,
                role: data.user.role,
                division: data.user.division,
                isActive: data.user.isActive,
              }
            : u
        )
      );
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

      {/* Grid 7 Kartu Profil Co-Founder */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {users.map((member) => {
          const roleMeta = ROLE_META[member.role];
          const profile = getCoFounderProfile(member.name, member.division);
          const totalTasks = member.activeTaskCount + member.doneTaskCount;
          const progressPct =
            totalTasks > 0 ? Math.round((member.doneTaskCount / totalTasks) * 100) : 0;
          const isExpanded = expandedId === member.id;

          return (
            <div
              key={member.id}
              className="apple-card flex flex-col justify-between p-5"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3.5">
                    <UserAvatar
                      name={member.name}
                      avatarColor={member.avatarColor}
                      size="lg"
                    />
                    <div className="min-w-0">
                      <h3 className="truncate font-heading text-[16px] font-semibold text-[#1D1D1F]">
                        {profile?.displayName ?? member.name}
                      </h3>
                      <p className="text-[12.5px] font-semibold text-[#0F4C3A] leading-snug">
                        {profile?.fullTitle ?? `Divisi ${member.division}`}
                      </p>
                      <p className="mt-0.5 text-[11.5px] text-[#6E6E73]">
                        Divisi {member.division}
                      </p>
                    </div>
                  </div>
                  <Badge className={roleMeta.badgeClass}>{roleMeta.label}</Badge>
                </div>

                {/* Spesialisasi & Passion */}
                {profile && (
                  <div className="mt-4 rounded-2xl border border-black/[0.05] bg-[#F5F5F7]/75 p-3.5 space-y-1.5">
                    <div className="flex items-center gap-1.5 text-[11.5px] font-semibold uppercase tracking-wider text-[#0F4C3A]">
                      <Sparkles className="h-3.5 w-3.5" strokeWidth={1.75} />
                      <span>Spesialisasi &amp; Passion</span>
                    </div>
                    {profile.interests && (
                      <p className="text-[12px] text-[#1D1D1F]">
                        <span className="font-semibold">Minat:</span> {profile.interests}
                      </p>
                    )}
                    <p className="text-[12px] leading-relaxed text-[#6E6E73]">
                      <span className="font-semibold text-[#1D1D1F]">Passion:</span>{" "}
                      {profile.passion}
                    </p>
                  </div>
                )}

                {/* Rasio Tugas Selesai + Progress Bar Tipis */}
                <div className="mt-3 rounded-2xl border border-black/[0.05] bg-[#FAFAFB] p-3.5 space-y-2">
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

                {/* Tugas Strategis & Wewenang Operasional (5 Lini Bisnis) */}
                {profile && (
                  <div className="mt-3">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedId((prev) => (prev === member.id ? null : member.id))
                      }
                      className="flex w-full items-center justify-between rounded-xl border border-black/[0.06] bg-white px-3 py-2 text-[12.5px] font-medium text-[#1D1D1F] transition-colors hover:bg-[#FAFAFB]"
                    >
                      <span>Tugas Strategis &amp; Wewenang (5 Lini Bisnis)</span>
                      {isExpanded ? (
                        <ChevronUp className="h-4 w-4 text-[#6E6E73]" strokeWidth={1.75} />
                      ) : (
                        <ChevronDown className="h-4 w-4 text-[#6E6E73]" strokeWidth={1.75} />
                      )}
                    </button>

                    {isExpanded && (
                      <div className="mt-2 space-y-2 rounded-2xl border border-black/[0.06] bg-[#FAFAFB] p-3.5">
                        {profile.duties.map((duty) => (
                          <div key={duty.heading} className="text-[12px] leading-relaxed">
                            <p className="font-semibold text-[#1D1D1F]">• {duty.heading}</p>
                            <p className="mt-0.5 pl-2.5 text-[#6E6E73]">{duty.detail}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <div className="mt-3 flex items-center gap-2 rounded-xl bg-[#F5F5F7] px-3 py-2 text-[12.5px] text-[#6E6E73]">
                  <Mail className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                  <span className="truncate">
                    {member.email ?? "Slot belum diklaim (Onboarding)"}
                  </span>
                </div>
              </div>

              <div className="mt-4 space-y-3 border-t border-black/[0.06] pt-3.5">
                {isSuperAdmin && (
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      aria-label={`Peran ${member.name}`}
                      disabled={savingId === member.id}
                      value={member.role}
                      onChange={(e) =>
                        updateMember(member.id, { role: e.target.value as Role })
                      }
                      className="h-9 rounded-xl border border-black/[0.09] bg-white px-2.5 text-[12.5px] font-medium text-[#1D1D1F] focus:border-[#0F4C3A] focus:outline-none"
                    >
                      {Object.entries(ROLE_META).map(([value, meta]) => (
                        <option key={value} value={value}>
                          {meta.label}
                        </option>
                      ))}
                    </select>

                    <select
                      aria-label={`Divisi ${member.name}`}
                      disabled={savingId === member.id}
                      value={member.division}
                      onChange={(e) =>
                        updateMember(member.id, { division: e.target.value })
                      }
                      className="h-9 rounded-xl border border-black/[0.09] bg-white px-2.5 text-[12.5px] font-medium text-[#1D1D1F] focus:border-[#0F4C3A] focus:outline-none"
                    >
                      {DIVISIONS.map((div) => (
                        <option key={div} value={div}>
                          {div}
                        </option>
                      ))}
                    </select>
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

      {/* Ringkasan Hak Akses */}
      <div className="apple-card p-6">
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
              <Badge className={meta.badgeClass}>{meta.label}</Badge>
              <p className="mt-2.5 text-[12.5px] leading-relaxed text-[#6E6E73]">
                {meta.description}
              </p>
            </div>
          ))}
        </div>

        <div className="mt-4 flex items-center gap-2 text-[12.5px] text-[#6E6E73]">
          <CheckCircle2 className="h-4 w-4 text-[#0F4C3A]" strokeWidth={1.75} />
          <span>7 Co-Founder STMIK Tazkia terhubung lintas 5 Lini Bisnis KaryaKita</span>
        </div>
      </div>
    </div>
  );
}
