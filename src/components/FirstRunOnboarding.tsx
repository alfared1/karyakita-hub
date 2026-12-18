"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Columns3,
  GraduationCap,
  Plus,
  Search,
  Sparkles,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { KaryaLogo } from "@/components/shared/karya-logo";
import { cn } from "@/lib/utils";

interface FirstRunOnboardingProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user: {
    name: string;
    fullName: string;
    division: string;
  };
  onShowToast?: (message: string) => void;
}

const DIVISION_FOCUS_MAP: Record<string, { title: string; summary: string }> = {
  PIC: {
    title: "PIC & Penanggung Jawab Studio",
    summary:
      "Memantau progres seluruh tim, menyetujui tugas & transaksi kas, serta menyiapkan Laporan Monev dosen.",
  },
  Manajemen: {
    title: "Manajemen Operasional & Ritme Tim",
    summary:
      "Menjaga ritme Papan Tugas mingguan dan memvalidasi kelengkapan link bukti Google Drive tim.",
  },
  Dashboard: {
    title: "Pengembangan Sistem & CRM Prospek",
    summary:
      "Mengelola pengembangan sistem dashboard dan memantau pipeline Prospek Klien Umpan Cepat.",
  },
  Keuangan: {
    title: "Keuangan & Tata Kelola Kas Syariah",
    summary:
      "Mencatat pemasukan DP 50%, kas operasional, dan alokasi Zakat/Infaq 2,5% dengan sistem Maker-Checker.",
  },
  Affiliate: {
    title: "Pertumbuhan Affiliate & AI Academy",
    summary:
      "Mengelola tugas mingguan, program affiliate, dan operasional peserta AI Academy.",
  },
  "Media Sosial": {
    title: "Media Sosial & Eksposur Publik",
    summary:
      "Memantau performa konten organik, press release media eksternal, dan bukti eksposur untuk Monev.",
  },
  Editing: {
    title: "Produksi Desain & Editing Aset",
    summary:
      "Mengelola antrean produksi desain/video dan menyimpan hasil aset ke Google Drive tim.",
  },
};

const WORKFLOW_STAGES = [
  { label: "Belum Dikerjakan", pillClass: "bg-slate-100 text-slate-700 border-slate-200" },
  { label: "Sedang Dikerjakan", pillClass: "bg-sky-50 text-sky-700 border-sky-200" },
  { label: "Menunggu Cek", pillClass: "bg-amber-50 text-amber-800 border-amber-200" },
  { label: "Selesai", pillClass: "bg-emerald-50 text-[#0F4C3A] border-emerald-200" },
];

export function FirstRunOnboarding({
  open,
  onOpenChange,
  user,
  onShowToast,
}: FirstRunOnboardingProps) {
  const router = useRouter();
  const { update } = useSession();
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setStep(0);
    }
  }, [open]);

  const roleFocus = DIVISION_FOCUS_MAP[user.division] ?? {
    title: `Co-Founder Divisi ${user.division}`,
    summary:
      "Menjalankan tugas pekanan divisi, memperbarui bukti Google Drive, dan berkolaborasi bersama 7 Co-Founder KaryaKita.",
  };

  async function markCompleted(action: "START" | "CREATE_TASK" | "SKIP") {
    setSaving(true);
    try {
      await fetch("/api/user/onboarding-complete", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ completed: true }),
      });
      await update({ hasCompletedOnboarding: true });
      onOpenChange(false);

      if (action === "START") {
        onShowToast?.("Selamat bekerja di KaryaKita Hub v2.0!");
      } else if (action === "CREATE_TASK") {
        router.push("/tugas?new=1");
      }
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/25 backdrop-blur-md data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content
          onInteractOutside={(e) => e.preventDefault()}
          className={cn(
            "aurora-card fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-[24px] p-6 sm:p-8 shadow-2xl focus:outline-none",
            "data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 duration-300"
          )}
        >
          <DialogPrimitive.Title className="sr-only">
            Panduan Awal KaryaKita Hub v2.0
          </DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">
            Pengenalan singkat 4 langkah untuk memulai kerja di KaryaKita Hub v2.0.
          </DialogPrimitive.Description>

          {/* Header Bar: Logo + Tombol Lewati */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <KaryaLogo size={32} className="shadow-sm" />
              <span className="text-[12.5px] font-semibold text-[#6E6E73]">
                Langkah {step + 1} dari 4
              </span>
            </div>

            <button
              type="button"
              disabled={saving}
              onClick={() => markCompleted("SKIP")}
              className="rounded-full px-3 py-1 text-[13px] font-medium text-[#6E6E73] transition-colors hover:bg-black/[0.05] hover:text-[#1D1D1F] active:scale-[0.975]"
            >
              Lewati
            </button>
          </div>

          {/* Konten Langkah dengan Transisi Halus */}
          <div
            key={step}
            className="mt-6 min-h-[260px] transition-all duration-300 animate-in fade-in-0 slide-in-from-right-3"
            style={{ transitionTimingFunction: "cubic-bezier(0.22, 1, 0.36, 1)" }}
          >
            {step === 0 && (
              <div className="space-y-5">
                <div className="space-y-2">
                  <Badge className="bg-[#EEF5F2] text-[#0F4C3A] border-[#0F4C3A]/15">
                    Divisi {user.division}
                  </Badge>
                  <h2 className="font-heading text-[22px] sm:text-[24px] font-bold leading-snug tracking-[-0.02em] text-[#1D1D1F]">
                    Assalamu&apos;alaikum, {user.name}! Selamat datang di KaryaKita Hub v2.0.
                  </h2>
                </div>

                <div className="rounded-2xl border border-[#0F4C3A]/12 bg-white/90 p-4 sm:p-5 shadow-sm">
                  <p className="text-[12px] font-semibold uppercase tracking-wider text-[#0F4C3A]">
                    Fokus Peran Anda
                  </p>
                  <p className="mt-1 font-heading text-[16px] font-semibold text-[#1D1D1F]">
                    {roleFocus.title}
                  </p>
                  <p className="mt-1.5 text-[14px] leading-relaxed text-[#6E6E73]">
                    {roleFocus.summary}
                  </p>
                </div>
              </div>
            )}

            {step === 1 && (
              <div className="space-y-5">
                <div className="space-y-2">
                  <Badge className="bg-[#FEF3C7] text-[#B45309] border-[#F59E0B]/30">
                    Alur Kerja Tim
                  </Badge>
                  <h2 className="font-heading text-[22px] font-bold leading-snug tracking-[-0.02em] text-[#1D1D1F]">
                    Satu Aturan Sederhana: Kerja + Bukti Drive.
                  </h2>
                </div>

                {/* Ilustrasi Visual Mini Alur 4 Tahap + Chip Bukti Drive */}
                <div className="rounded-2xl border border-black/[0.07] bg-white/90 p-4 space-y-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {WORKFLOW_STAGES.map((item, idx) => (
                      <React.Fragment key={item.label}>
                        <Badge className={cn("text-[11.5px]", item.pillClass)}>
                          {item.label}
                        </Badge>
                        {idx < WORKFLOW_STAGES.length - 1 && (
                          <ArrowRight
                            className="h-3.5 w-3.5 shrink-0 text-[#6E6E73]"
                            strokeWidth={1.75}
                          />
                        )}
                      </React.Fragment>
                    ))}
                  </div>

                  <div className="flex items-center justify-between rounded-xl bg-[#F5F5F7] px-3.5 py-2.5">
                    <span className="text-[12.5px] font-medium text-[#1D1D1F]">
                      Lampiran hasil kerja
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#EEF5F2] px-2.5 py-0.5 text-[12px] font-semibold text-[#0F4C3A]">
                      <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                      Bukti Drive ✓
                    </span>
                  </div>
                </div>

                <p className="text-[14px] leading-relaxed text-[#6E6E73]">
                  Setiap tugas wajib melampirkan link Google Drive yang sudah dibuka aksesnya sebelum klik{" "}
                  <span className="font-semibold text-[#1D1D1F]">Ajukan Cek</span> atau mengubah status ke{" "}
                  <span className="font-semibold text-[#1D1D1F]">Menunggu Cek</span>.
                </p>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <Badge className="bg-sky-50 text-sky-700 border-sky-200">
                    Produktif &amp; Ringan
                  </Badge>
                  <h2 className="font-heading text-[22px] font-bold leading-snug tracking-[-0.02em] text-[#1D1D1F]">
                    Fitur Cepat untuk Ritme Mahasiswa
                  </h2>
                </div>

                <div className="space-y-2.5">
                  <div className="flex items-start gap-3.5 rounded-2xl border border-black/[0.06] bg-white/90 p-3.5">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EEF5F2] text-[#0F4C3A]">
                      <Columns3 className="h-4.5 w-4.5" strokeWidth={1.75} />
                    </span>
                    <div>
                      <p className="font-heading text-[14px] font-semibold text-[#1D1D1F]">
                        Mode Split Screen
                      </p>
                      <p className="text-[13px] text-[#6E6E73]">
                        Edit tugas dan tempel link Drive di panel kanan tanpa berpindah halaman.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3.5 rounded-2xl border border-black/[0.06] bg-white/90 p-3.5">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FEF3C7] text-[#B45309]">
                      <GraduationCap className="h-4.5 w-4.5" strokeWidth={1.75} />
                    </span>
                    <div>
                      <p className="font-heading text-[14px] font-semibold text-[#1D1D1F]">
                        Mode Ujian (H-7 UTS/UAS)
                      </p>
                      <p className="text-[13px] text-[#6E6E73]">
                        Sakelar di pojok kiri bawah untuk melonggarkan tenggat saat pekan ujian.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3.5 rounded-2xl border border-black/[0.06] bg-white/90 p-3.5">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-[#1D1D1F]">
                      <Search className="h-4.5 w-4.5" strokeWidth={1.75} />
                    </span>
                    <div>
                      <p className="font-heading text-[14px] font-semibold text-[#1D1D1F]">
                        Cari Cepat (⌘K / Ctrl+K)
                      </p>
                      <p className="text-[13px] text-[#6E6E73]">
                        Lompat ke tugas, prospek klien, atau menu mana saja dalam sekejap.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="flex flex-col justify-center space-y-5 py-2">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EEF5F2] text-[#0F4C3A]">
                  <Sparkles className="h-6 w-6" strokeWidth={1.75} />
                </div>

                <div className="space-y-2">
                  <h2 className="font-heading text-[24px] font-bold tracking-[-0.02em] text-[#1D1D1F]">
                    Ruang Kerja Kamu Sudah Siap.
                  </h2>
                  <p className="text-[14px] leading-relaxed text-[#6E6E73]">
                    Semua fitur sudah terhubung ke akun {user.fullName}. Anda dapat memutar ulang panduan ini kapan saja melalui tombol{" "}
                    <span className="font-medium text-[#1D1D1F]">Panduan Singkat</span> di sidebar.
                  </p>
                </div>

                <div className="flex flex-col gap-2.5 pt-2 sm:flex-row">
                  <Button
                    type="button"
                    size="lg"
                    disabled={saving}
                    onClick={() => markCompleted("START")}
                    className="flex-1 rounded-2xl"
                  >
                    {saving ? "Menyiapkan..." : "Mulai Bekerja"}
                  </Button>
                  <Button
                    type="button"
                    size="lg"
                    variant="secondary"
                    disabled={saving}
                    onClick={() => markCompleted("CREATE_TASK")}
                    className="flex-1 rounded-2xl"
                  >
                    <Plus className="h-4 w-4" strokeWidth={1.75} />
                    Buat Tugas Pertamaku
                  </Button>
                </div>
              </div>
            )}
          </div>

          {/* Footer: Step Dots Indicator + Navigasi Langkah */}
          <div className="mt-6 flex items-center justify-between border-t border-black/[0.06] pt-4">
            <div className="flex items-center gap-2" aria-label="Indikator langkah">
              {[0, 1, 2, 3].map((dotIndex) => (
                <button
                  key={dotIndex}
                  type="button"
                  onClick={() => setStep(dotIndex)}
                  aria-label={`Langkah ${dotIndex + 1}`}
                  className={cn(
                    "h-2 rounded-full transition-all duration-300",
                    step === dotIndex
                      ? "w-6 bg-[#0F4C3A]"
                      : "w-2 bg-black/[0.15] hover:bg-black/[0.3]"
                  )}
                />
              ))}
            </div>

            <div className="flex items-center gap-2">
              {step > 0 && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={saving}
                  onClick={() => setStep((s) => Math.max(0, s - 1))}
                >
                  <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
                  Kembali
                </Button>
              )}
              {step < 3 && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setStep((s) => Math.min(3, s + 1))}
                >
                  Lanjut
                  <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
                </Button>
              )}
            </div>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
