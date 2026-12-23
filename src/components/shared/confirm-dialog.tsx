"use client";

import React, { useCallback, useRef, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

export interface ConfirmOptions {
  title: string;
  description?: React.ReactNode;
  /** Daftar poin opsional, mis. temuan Brand Copy Guard. */
  items?: string[];
  confirmLabel?: string;
  cancelLabel?: string;
  /** "danger" untuk hapus/tarik permanen. */
  tone?: "default" | "danger";
}

/**
 * Pengganti window.confirm berbasis dialog KaryaKita.
 * Pakai: const [confirm, confirmDialog] = useConfirm();
 *        if (!(await confirm({ title: "Hapus?" }))) return;
 * lalu render {confirmDialog} sekali di komponen.
 */
export function useConfirm(): [(opts: ConfirmOptions) => Promise<boolean>, React.ReactNode] {
  const [opts, setOpts] = useState<ConfirmOptions | null>(null);
  const [open, setOpen] = useState(false);
  const resolver = useRef<((ok: boolean) => void) | null>(null);

  const settle = useCallback((ok: boolean) => {
    resolver.current?.(ok);
    resolver.current = null;
    setOpen(false);
  }, []);

  const confirm = useCallback((next: ConfirmOptions) => {
    resolver.current?.(false);
    setOpts(next);
    setOpen(true);
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve;
    });
  }, []);

  const danger = opts?.tone === "danger";
  const dialog = (
    <Dialog open={open} onOpenChange={(next) => { if (!next) settle(false); }}>
      <DialogContent className="max-w-sm" data-confirm-dialog="">
        <DialogHeader>
          <DialogTitle className="pr-8">{opts?.title}</DialogTitle>
          {opts?.description ? <DialogDescription>{opts.description}</DialogDescription> : null}
        </DialogHeader>
        {opts?.items && opts.items.length > 0 ? (
          <ul className="mb-5 list-disc space-y-1 rounded-2xl bg-[#FFF8EB] py-3 pl-8 pr-4 text-[13px] text-[#92400E]">
            {opts.items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        ) : null}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="plain" shape="roundedRect" onClick={() => settle(false)} data-confirm-cancel="">
            {opts?.cancelLabel ?? "Batal"}
          </Button>
          <Button
            type="button"
            variant={danger ? "destructive" : "default"}
            shape="roundedRect"
            onClick={() => settle(true)}
            data-confirm-ok=""
            autoFocus
          >
            {opts?.confirmLabel ?? "Lanjutkan"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );

  return [confirm, dialog];
}
