"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { KaryaLogo } from "@/components/shared/karya-logo";

export default function GlobalAppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[KaryaKita Hub Error]", error);
  }, [error]);

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#F5F5F7] px-4 py-12">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            "radial-gradient(56% 52% at 18% 14%, rgba(15, 76, 58, 0.085) 0%, rgba(15, 76, 58, 0) 70%), radial-gradient(48% 48% at 84% 82%, rgba(245, 158, 11, 0.075) 0%, rgba(245, 158, 11, 0) 72%)",
        }}
      />

      <div className="aurora-card relative z-10 w-full max-w-md p-7 text-center sm:p-8">
        <div className="mx-auto flex w-fit items-center gap-2.5">
          <KaryaLogo size={36} className="shadow-sm" />
        </div>

        <span className="mx-auto mt-5 flex h-11 w-11 items-center justify-center rounded-2xl bg-[#FEF3C7] text-[#B45309] ring-1 ring-inset ring-[#B45309]/20">
          <AlertTriangle className="h-5 w-5" strokeWidth={1.75} />
        </span>

        <h1 className="mt-4 font-heading text-[20px] font-bold tracking-[-0.02em] text-[#1D1D1F]">
          Koneksi Sedang Menyesuaikan
        </h1>
        <p className="mt-2 text-[14px] leading-relaxed text-[#6E6E73]">
          Terjadi gangguan sementara saat memuat ruang kerja (kemungkinan database sedang bangun atau sesi lama perlu diperbarui).
        </p>

        {error?.digest && (
          <p className="mt-2 text-[12px] text-[#8E8E93] tabular-nums">
            Kode referensi: {error.digest}
          </p>
        )}

        <div className="mt-6 flex flex-col gap-2.5">
          <Button type="button" variant="filled" shape="capsule" onClick={() => reset()}>
            <RefreshCw className="h-4 w-4" strokeWidth={1.75} />
            Muat Ulang Halaman
          </Button>
          <Button
            type="button"
            variant="tinted"
            shape="capsule"
            onClick={() => window.location.assign("/api/auth/signout?callbackUrl=/login")}
          >
            Keluar &amp; Masuk Ulang
          </Button>
          <Button asChild variant="plain" shape="capsule" size="sm">
            <Link href="/tentang">Buka Halaman Publik</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
