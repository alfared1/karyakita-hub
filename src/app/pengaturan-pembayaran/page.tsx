import React from "react";
import { AppShell } from "@/components/shared/app-shell";
import { PaymentSettingsClient } from "@/components/payment-settings/payment-settings-client";
import { requirePageContext } from "@/lib/server-shell";
import { canManageQris, getActiveQris, listQrisAudit } from "@/lib/payment-qris";

export const dynamic = "force-dynamic";

/** Pengaturan Pembayaran — QRIS resmi. CEO/CFO mengelola; anggota lain melihat & mengunduh. */
export default async function PaymentSettingsPage() {
  const { user, activeSprint, sprints, teamMembers, trashCount, financePendingCount } = await requirePageContext();
  const canManage = canManageQris(user.role);
  const [active, audit] = await Promise.all([getActiveQris(), canManage ? listQrisAudit() : Promise.resolve([])]);

  return (
    <AppShell user={user} activeSprint={activeSprint} sprints={sprints} teamMembers={teamMembers} trashCount={trashCount} financePendingCount={financePendingCount}>
      <PaymentSettingsClient initialActive={active} initialAudit={audit} canManage={canManage} />
    </AppShell>
  );
}
