"use client";

import React, { useState } from "react";
import { LogOut, Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { UserAvatar } from "@/components/shared/user-avatar";
import { performCleanLogout } from "@/lib/client-auth";

interface LogoutConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  name: string;
  fullName?: string;
  email?: string;
  avatarColor?: string;
  roleLabel?: string;
}

/**
 * Konfirmasi ringan sebelum logout — menyebut akun yang sedang keluar
 * agar kesalahan akun terlihat sebelum sesi diakhiri.
 */
export function LogoutConfirmDialog({
  open,
  onOpenChange,
  name,
  fullName,
  email,
  avatarColor,
  roleLabel,
}: LogoutConfirmDialogProps) {
  const [leaving, setLeaving] = useState(false);

  async function handleConfirm() {
    setLeaving(true);
    await performCleanLogout();
  }

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!leaving) onOpenChange(next); }}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Keluar dari akun ini?</DialogTitle>
          <DialogDescription>
            Semua tab KaryaKita Hub yang terbuka akan ikut keluar.
          </DialogDescription>
        </DialogHeader>

        <div className="mb-5 flex items-center gap-3 rounded-2xl bg-[#F5F5F7] p-3.5">
          <UserAvatar name={name} avatarColor={avatarColor} size="md" />
          <div className="min-w-0">
            <p className="truncate text-[14px] font-semibold text-[#1D1D1F]">
              {fullName || name}
            </p>
            <p className="truncate text-[12.5px] text-[#6E6E73]">
              {email ?? roleLabel ?? "Co-Founder"}
            </p>
          </div>
        </div>

        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="plain"
            shape="roundedRect"
            disabled={leaving}
            onClick={() => onOpenChange(false)}
          >
            Batal
          </Button>
          <Button
            type="button"
            variant="destructive"
            shape="roundedRect"
            disabled={leaving}
            onClick={handleConfirm}
            className="gap-2"
          >
            {leaving ? (
              <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2} />
            ) : (
              <LogOut className="h-4 w-4" strokeWidth={1.75} />
            )}
            {leaving ? "Keluar..." : `Keluar dari akun ${name}`}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
