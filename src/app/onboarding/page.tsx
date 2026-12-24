import React from "react";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { OnboardingCard } from "@/components/auth/onboarding-card";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function OnboardingPage() {
  const session = await auth();
  if (!session?.user?.email) {
    redirect("/login");
  }
  if (session.user.claimed && session.user.id) {
    redirect("/");
  }

  const unclaimedSlots = await prisma.user.findMany({
    where: {
      email: null,
      isActive: true,
    },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      name: true,
      fullName: true,
      role: true,
      division: true,
      title: true,
      avatarColor: true,
    },
  });

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#F5F5F7] px-4 py-10">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            "radial-gradient(56% 52% at 18% 14%, rgba(15, 76, 58, 0.085) 0%, rgba(15, 76, 58, 0) 70%), radial-gradient(48% 48% at 84% 82%, rgba(245, 158, 11, 0.075) 0%, rgba(245, 158, 11, 0) 72%)",
        }}
      />

      <div className="relative z-10 flex w-full flex-col items-center">
        <OnboardingCard userEmail={session.user.email} initialSlots={unclaimedSlots} />
        <p className="mt-6 text-center text-[12px] text-[#6E6E73]">
          KaryaKita Hub v2.0 · KaryaKita AI &amp; Venture Studio
        </p>
      </div>
    </div>
  );
}
