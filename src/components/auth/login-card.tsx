"use client";

import React, { useState } from "react";
import { signIn } from "next-auth/react";
import { AlertCircle, CheckCircle2, ShieldCheck } from "lucide-react";
import { KaryaLogo } from "@/components/shared/karya-logo";
import { Button } from "@/components/ui/button";
import { setRememberMeCookie } from "@/lib/client-auth";

interface LoginCardProps {
  errorCode?: string;
  callbackUrl?: string;
  /** Halaman login dibuka tepat setelah logout bersih -> tampilkan notifikasi tipis. */
  loggedOut?: boolean;
  /** Sesi berakhir karena kedaluwarsa (8 jam / 7 hari) atau diputus. */
  sessionEnded?: boolean;
}

export function LoginCard({
  errorCode,
  callbackUrl = "/",
  loggedOut = false,
  sessionEnded = false,
}: LoginCardProps) {
  const [loading, setLoading] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);

  let errorMessage: string | null = null;
  if (errorCode === "AccessDenied") {
    errorMessage =
      "Akses ditolak. Akun Anda dinonaktifkan atau gagal diverifikasi oleh sistem.";
  } else if (errorCode === "NotRegistered") {
    errorMessage =
      "Akun email ini tidak terdaftar di KaryaKita Hub. Pastikan Anda memilih akun yang benar.";
  } else if (errorCode === "TooManyAttempts") {
    errorMessage =
      "Terlalu banyak percobaan masuk yang gagal. Tunggu sekitar 15 menit lalu coba lagi, atau hubungi Super Admin.";
  } else if (errorCode === "Configuration") {
    errorMessage =
      "Konfigurasi Google Login belum lengkap. Pastikan GOOGLE_CLIENT_ID dan GOOGLE_CLIENT_SECRET sudah terisi di .env.";
  } else if (errorCode) {
    errorMessage =
      "Gagal masuk dengan akun Google. Silakan coba lagi beberapa saat.";
  }

  let infoMessage: string | null = null;
  if (loggedOut) {
    infoMessage = "Anda telah keluar dengan aman.";
  } else if (sessionEnded) {
    infoMessage = "Sesi Anda telah berakhir demi keamanan. Silakan masuk kembali.";
  }

  async function handleGoogleLogin() {
    setLoading(true);
    // Pilihan "Ingat saya" (7 hari) vs default aman (8 jam) dibaca server saat callback.
    setRememberMeCookie(rememberMe);
    await signIn("google", { callbackUrl }, { prompt: "select_account" });
  }

  return (
    <div className="aurora-card w-full max-w-[420px] p-8 sm:p-9">
      <div className="flex flex-col items-center text-center">
        <KaryaLogo size={54} className="mb-5 shadow-md" />

        <h1 className="font-heading text-[24px] font-bold tracking-[-0.025em] text-[#1D1D1F]">
          Masuk ke KaryaKita Hub
        </h1>
        <p className="mt-2 text-[14px] leading-relaxed text-[#6E6E73]">
          Sistem operasi internal untuk 7 Co-Founder KaryaKita AI &amp; Venture Studio — STMIK Tazkia.
        </p>
      </div>

      {infoMessage && (
        <div
          role="status"
          className="mt-6 flex items-start gap-2.5 rounded-2xl border border-[#0F4C3A]/15 bg-[#EEF5F2] px-4 py-3 text-[13px] text-[#0F4C3A]"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0F4C3A]" strokeWidth={1.75} />
          <p className="leading-snug">{infoMessage}</p>
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="mt-6 flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-[13px] text-rose-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" strokeWidth={1.75} />
          <p className="leading-snug">{errorMessage}</p>
        </div>
      )}

      <div className="mt-7">
        <Button
          type="button"
          variant="filled"
          shape="roundedRect"
          size="lg"
          disabled={loading}
          onClick={handleGoogleLogin}
          className="w-full justify-center gap-3 h-12 text-[15px]"
        >
          <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#FFFFFF"
              d="M21.8 12.23c0-.72-.06-1.41-.18-2.08H12v3.94h5.49a4.7 4.7 0 0 1-2.04 3.08v2.56h3.3c1.93-1.78 3.05-4.4 3.05-7.5Z"
            />
            <path
              fill="#E2F2EC"
              d="M12 22c2.76 0 5.07-.91 6.76-2.47l-3.3-2.56c-.91.61-2.08.98-3.46.98-2.66 0-4.91-1.8-5.72-4.21H2.87v2.64A10 10 0 0 0 12 22Z"
            />
            <path
              fill="#C7E4D9"
              d="M6.28 13.74A5.99 5.99 0 0 1 5.96 12c0-.6.11-1.19.32-1.74V7.62H2.87A10 10 0 0 0 2 12c0 1.61.39 3.14 1.07 4.38l3.21-2.64Z"
            />
            <path
              fill="#FFFFFF"
              d="M12 6.05c1.5 0 2.85.52 3.91 1.53l2.93-2.93C17.06 2.99 14.75 2 12 2a10 10 0 0 0-9.13 5.62l3.41 2.64C7.09 7.85 9.34 6.05 12 6.05Z"
            />
          </svg>
          <span>{loading ? "Menghubungkan ke Google..." : "Masuk dengan Google"}</span>
        </Button>
      </div>

      <label className="mt-4 flex cursor-pointer items-start gap-2.5 rounded-xl bg-[#F5F5F7] px-3.5 py-3 text-[12.5px] text-[#3A3A3C]">
        <input
          type="checkbox"
          checked={rememberMe}
          onChange={(e) => setRememberMe(e.target.checked)}
          className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded border-black/20 accent-[#0F4C3A]"
        />
        <span className="leading-snug">
          <span className="font-semibold text-[#1D1D1F]">Ingat saya di perangkat ini (7 hari)</span>
          <br />
          <span className="text-[#6E6E73]">
            Centang hanya untuk laptop pribadi. Jika tidak, sesi berakhir dalam 8 jam (aman untuk perangkat bersama).
          </span>
        </span>
      </label>

      <div className="mt-4 flex items-center justify-center gap-2 rounded-xl bg-[#F5F5F7] px-3.5 py-2.5 text-[12px] text-[#6E6E73]">
        <ShieldCheck className="h-4 w-4 shrink-0 text-[#0F4C3A]" strokeWidth={1.75} />
        <span>Akses Terbatas · Verifikasi Kode Undangan 7 Co-Founder</span>
      </div>
    </div>
  );
}
