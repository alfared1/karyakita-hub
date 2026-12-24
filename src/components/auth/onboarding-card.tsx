"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  AlertCircle,
  Check,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  Users,
} from "lucide-react";
import type { Role } from "@prisma/client";
import { KaryaLogo } from "@/components/shared/karya-logo";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ROLE_META } from "@/lib/constants";
import { getCoFounderProfile } from "@/lib/team-profiles";
import { cn } from "@/lib/utils";
import { claimOnboardingSchema } from "@/lib/validators";
import { performCleanLogout } from "@/lib/client-auth";

export interface UnclaimedSlot {
  id: string;
  name: string;
  fullName: string;
  role: Role;
  division: string;
  title?: string | null;
  avatarColor: string;
}

interface OnboardingCardProps {
  userEmail: string;
  initialSlots: UnclaimedSlot[];
}

export function OnboardingCard({ userEmail, initialSlots }: OnboardingCardProps) {
  const router = useRouter();
  const { update } = useSession();

  const [slots, setSlots] = useState<UnclaimedSlot[]>(initialSlots);
  const [selectedSlotId, setSelectedSlotId] = useState<string>(initialSlots[0]?.id ?? "");
  const [inviteCode, setInviteCode] = useState("");
  const [showCode, setShowCode] = useState(false);
  const [shakeCode, setShakeCode] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function triggerCodeShake() {
    setShakeCode(false);
    requestAnimationFrame(() => setShakeCode(true));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    const parsed = claimOnboardingSchema.safeParse({
      inviteCode,
      slotId: selectedSlotId,
    });

    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      setErrorMsg(issue?.message ?? "Lengkapi kode undangan dan pilihan profil.");
      if (issue?.path.includes("inviteCode")) {
        triggerCodeShake();
      }
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);

    try {
      const res = await fetch("/api/onboarding/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          inviteCode: inviteCode.trim(),
          slotId: selectedSlotId,
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        setErrorMsg(data.error ?? "Gagal mengklaim profil Co-Founder.");
        if (data.fieldErrors?.inviteCode) {
          triggerCodeShake();
        }
        if (res.status === 409) {
          setSlots((prev) => prev.filter((s) => s.id !== selectedSlotId));
          setSelectedSlotId("");
        }
        return;
      }

      // Perbarui cookie JWT NextAuth agar middleware langsung mengenali status claimed
      await update({ refreshClaim: true });
      router.replace("/");
      router.refresh();
    } catch {
      setErrorMsg("Gangguan jaringan saat memverifikasi kode undangan.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="aurora-card w-full max-w-[540px] p-7 sm:p-9">
      <div className="flex flex-col items-center text-center">
        <KaryaLogo size={48} className="mb-4 shadow-md" />
        <h1 className="font-heading text-[22px] sm:text-[24px] font-bold tracking-[-0.025em] text-[#1D1D1F]">
          Aktivasi Profil Co-Founder
        </h1>
        <p className="mt-1.5 text-[14px] text-[#6E6E73]">
          Masukkan kode undangan tim dan pilih profil Anda untuk menghubungkan akun Google.
        </p>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-2 rounded-full bg-[#F5F5F7] py-1.5 pl-3.5 pr-2 text-[12.5px]">
          <span className="text-[#6E6E73]">Terhubung:</span>
          <span className="font-semibold text-[#1D1D1F]">{userEmail}</span>
          <button
            type="button"
            onClick={() => performCleanLogout()}
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-rose-500/[0.11] px-2.5 py-1 text-[11.5px] font-semibold text-rose-600 transition-colors hover:bg-rose-600 hover:text-white active:scale-[0.95]"
          >
            <LogOut className="h-3 w-3" strokeWidth={1.75} />
            Ganti Akun
          </button>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="mt-5 flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-[13px] text-rose-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" strokeWidth={1.75} />
          <p>{errorMsg}</p>
        </div>
      )}

      {slots.length === 0 ? (
        <div className="mt-6 rounded-2xl border border-[#B45309]/20 bg-[#FEF3C7]/70 p-5 text-center">
          <Users className="mx-auto h-7 w-7 text-[#B45309]" strokeWidth={1.75} />
          <p className="mt-2 font-heading text-[15px] font-semibold text-[#1D1D1F]">
            Semua Slot Tim Sudah Diklaim
          </p>
          <p className="mt-1 text-[13px] text-[#6E6E73]">
            Tidak ada slot tersisa. Hubungi PIC / Super Admin jika Anda masuk menggunakan alamat Gmail yang berbeda.
          </p>
          <Button
            type="button"
            variant="outline"
            onClick={() => performCleanLogout()}
            className="mt-4"
          >
            Kembali ke Halaman Masuk
          </Button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          <div>
            <Label htmlFor="inviteCodeInput">Kode Undangan Tim</Label>
            <div className="relative">
              <KeyRound
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E6E73]"
                strokeWidth={1.75}
              />
              <Input
                id="inviteCodeInput"
                type={showCode ? "text" : "password"}
                required
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value)}
                placeholder="Masukkan kode undangan dari PIC Studio"
                className={cn(
                  "pl-10 pr-10",
                  shakeCode && "border-rose-400 bg-rose-50/40 animate-apple-shake"
                )}
              />
              <button
                type="button"
                onClick={() => setShowCode((v) => !v)}
                aria-label={showCode ? "Sembunyikan kode" : "Lihat kode"}
                className="absolute right-2 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-[#6E6E73] transition-colors hover:bg-black/[0.06] hover:text-[#1D1D1F] active:scale-[0.94]"
              >
                {showCode ? (
                  <EyeOff className="h-4 w-4" strokeWidth={1.75} />
                ) : (
                  <Eye className="h-4 w-4" strokeWidth={1.75} />
                )}
              </button>
            </div>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <Label className="mb-0">Pilih Profil Anda ({slots.length} Slot Tersedia)</Label>
              <span className="text-[11.5px] text-[#6E6E73]">Hanya bisa diklaim 1 kali</span>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {slots.map((slot) => {
                const selected = selectedSlotId === slot.id;
                const roleMeta = ROLE_META[slot.role];
                const profile = getCoFounderProfile(slot.name, slot.division);
                return (
                  <button
                    key={slot.id}
                    type="button"
                    onClick={() => setSelectedSlotId(slot.id)}
                    className={cn(
                      "flex items-center justify-between gap-3 rounded-2xl border p-3 text-left transition-all active:scale-[0.98]",
                      selected
                        ? "border-[#0F4C3A] bg-[#EEF5F2] ring-2 ring-[#0F4C3A]/15"
                        : "border-black/[0.08] bg-[#FAFAFB] hover:bg-white"
                    )}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <UserAvatar
                        name={slot.name}
                        avatarColor={slot.avatarColor}
                        size="md"
                      />
                      <div className="min-w-0">
                        <p className="truncate font-heading text-[14px] font-semibold text-[#1D1D1F]">
                          {profile?.displayName ?? slot.name}
                        </p>
                        <p className="truncate text-[12px] font-medium text-[#0F4C3A]">
                          {profile?.shortTitle ?? slot.title ?? slot.division}
                        </p>
                        <Badge shape="square" className={cn("mt-1.5 text-[10.5px] px-2 py-1", roleMeta.badgeClass)}>
                          {roleMeta.label}
                        </Badge>
                      </div>
                    </div>

                    <span
                      className={cn(
                        "flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors",
                        selected
                          ? "border-[#0F4C3A] bg-[#0F4C3A] text-white"
                          : "border-black/[0.15] bg-white"
                      )}
                    >
                      {selected && <Check className="h-3 w-3" strokeWidth={2.5} />}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <Button
            type="submit"
            variant="filled"
            shape="roundedRect"
            size="lg"
            disabled={submitting || !selectedSlotId}
            className="h-12 w-full text-[15px]"
          >
            {submitting ? "Memverifikasi & Mengaktifkan..." : "Klaim Profil & Masuk Studio"}
          </Button>
        </form>
      )}
    </div>
  );
}
