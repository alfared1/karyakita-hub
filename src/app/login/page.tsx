import React from "react";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { LoginCard } from "@/components/auth/login-card";

interface LoginPageProps {
  searchParams: Promise<{ error?: string; callbackUrl?: string }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const session = await auth();
  if (session?.user?.id) {
    redirect("/");
  }

  const params = await searchParams;

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#F5F5F7] px-4 py-12">
      {/* Latar Aurora Halus */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            "radial-gradient(56% 52% at 18% 14%, rgba(15, 76, 58, 0.085) 0%, rgba(15, 76, 58, 0) 70%), radial-gradient(48% 48% at 84% 82%, rgba(245, 158, 11, 0.075) 0%, rgba(245, 158, 11, 0) 72%)",
        }}
      />

      <div className="relative z-10 flex w-full flex-col items-center">
        <LoginCard errorCode={params.error} callbackUrl={params.callbackUrl || "/"} />
        <p className="mt-6 text-center text-[12px] text-[#6E6E73]">
          KaryaKita Hub v2.0 · KaryaKita AI &amp; Venture Studio
        </p>
      </div>
    </div>
  );
}
