"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Check, Copy, MessageCircle, Share2, X } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useIsMobile } from "@/components/shared/mobile-sheet";
import {
  copyTaskShareText,
  formatTaskWhatsAppMessage,
  openWhatsAppShare,
  type ShareableTask,
} from "@/lib/shareTaskToWhatsApp";
import { cn } from "@/lib/utils";

const COPIED_TEXT = "Teks tugas berhasil disalin";

/** Tombol ikon Share2 untuk kartu tugas; tidak memicu klik buka detail kartu. */
export function TaskShareIconButton({
  onShare,
  className,
  taskTitle,
}: {
  onShare: () => void;
  className?: string;
  taskTitle: string;
}) {
  return (
    <button
      type="button"
      aria-label={`Bagikan ke WhatsApp: ${taskTitle}`}
      title="Bagikan ke WhatsApp"
      data-task-share=""
      onClick={(e) => {
        e.stopPropagation();
        e.preventDefault();
        onShare();
      }}
      onKeyDown={(e) => e.stopPropagation()}
      className={cn(
        "inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#0F4C3A] transition hover:bg-[#0F4C3A]/[0.08] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/35 dark:text-emerald-300 md:h-9 md:w-9",
        className,
      )}
    >
      <Share2 className="h-[18px] w-[18px]" strokeWidth={1.9} />
    </button>
  );
}

/** Tombol sekunder "Bagikan ke WA" untuk bar aksi detail tugas. */
export function TaskShareActionButton({ onShare, compact = false, className }: { onShare: () => void; compact?: boolean; className?: string }) {
  return (
    <button
      type="button"
      onClick={onShare}
      aria-label="Bagikan ke WA"
      title="Bagikan ke WA"
      data-task-share-detail=""
      className={cn(
        "inline-flex shrink-0 items-center justify-center gap-1.5 border border-[#0F4C3A]/25 bg-white font-semibold text-[#0F4C3A] transition hover:bg-[#0F4C3A]/[0.05] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/35 dark:bg-transparent dark:text-emerald-300",
        compact ? "h-12 w-12 rounded-2xl" : "h-9 rounded-[10px] px-3 text-[13px]",
        className,
      )}
    >
      <Share2 className={compact ? "h-5 w-5" : "h-4 w-4"} strokeWidth={1.9} />
      {!compact && "Bagikan ke WA"}
    </button>
  );
}

function useCopyFeedback(task: ShareableTask | null) {
  const [copied, setCopied] = useState<"idle" | "ok" | "fail">("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    setCopied("idle");
  }, [task?.id]);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  const copy = useCallback(async () => {
    if (!task) return;
    const ok = await copyTaskShareText(task);
    setCopied(ok ? "ok" : "fail");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied("idle"), 2500);
  }, [task]);
  return { copied, copy };
}

function ShareBody({ task, onClose, mobile }: { task: ShareableTask; onClose: () => void; mobile: boolean }) {
  const message = useMemo(() => formatTaskWhatsAppMessage(task, typeof window === "undefined" ? "" : window.location.origin), [task]);
  const { copied, copy } = useCopyFeedback(task);
  const btn = "inline-flex w-full min-h-[48px] items-center justify-center gap-2 rounded-2xl px-4 text-[15px] font-medium transition active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/35";

  return (
    <div className="space-y-3">
      <div
        data-share-preview=""
        className={cn(
          "overflow-y-auto whitespace-pre-line break-words rounded-2xl bg-[#F8FAF9] p-3.5 text-sm leading-relaxed text-[#18221F] dark:bg-[#0B1C16] dark:text-emerald-50",
          mobile ? "max-h-[34dvh]" : "max-h-[300px]",
        )}
      >
        {message}
      </div>
      <div className={cn("grid gap-2", !mobile && "sm:grid-cols-2")}>
        <button
          type="button"
          data-share-send=""
          onClick={() => {
            openWhatsAppShare(task);
            onClose();
          }}
          className={cn(btn, "bg-[#0F4C3A] text-white hover:bg-[#0B3B2D]")}
        >
          <MessageCircle className="h-[18px] w-[18px]" strokeWidth={1.9} />
          {mobile ? "Kirim ke Grup WhatsApp" : "Kirim ke WhatsApp"}
        </button>
        <button
          type="button"
          data-share-copy=""
          onClick={copy}
          className={cn(btn, "bg-[#0F4C3A]/[0.08] text-[#0F4C3A] hover:bg-[#0F4C3A]/[0.12] dark:bg-emerald-500/15 dark:text-emerald-200")}
        >
          {copied === "ok" ? <Check className="h-[18px] w-[18px]" strokeWidth={2} /> : <Copy className="h-[18px] w-[18px]" strokeWidth={1.9} />}
          {copied === "ok" ? "Tersalin" : mobile ? "Salin Teks Tugas" : "Salin Teks"}
        </button>
      </div>
      <p aria-live="polite" data-share-feedback="" className={cn("min-h-[1.25rem] text-center text-[12.5px] font-medium", copied === "fail" ? "text-[#9F1239]" : "text-[#0F4C3A] dark:text-emerald-300")}>
        {copied === "ok" ? COPIED_TEXT : copied === "fail" ? "Gagal menyalin. Tekan lama pratinjau lalu salin manual." : ""}
      </p>
    </div>
  );
}

/** Dialog berbagi: desktop = modal mini, HP (< 768px) = bottom sheet kaca. */
export function TaskShareDialog({ task, onOpenChange }: { task: ShareableTask | null; onOpenChange: (open: boolean) => void }) {
  const mobile = useIsMobile();
  const open = Boolean(task);
  const close = () => onOpenChange(false);

  if (mobile) {
    return (
      <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-[#0F172A]/30 backdrop-blur-[2px] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
          <DialogPrimitive.Content
            data-share-sheet=""
            onOpenAutoFocus={(e) => {
              e.preventDefault();
              (e.currentTarget as HTMLElement).focus();
            }}
            className="fixed inset-x-0 bottom-0 z-50 max-h-[88dvh] overflow-y-auto rounded-t-3xl border-t border-[#0F4C3A]/15 bg-white/95 px-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-3 shadow-[0_-12px_40px_-12px_rgba(15,23,42,0.25)] outline-none backdrop-blur-2xl duration-300 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:slide-out-to-bottom data-[state=open]:slide-in-from-bottom motion-reduce:animate-none dark:bg-[#0F1F1A]/95"
            style={{ transitionTimingFunction: "cubic-bezier(0.22, 1, 0.36, 1)" }}
          >
            <div aria-hidden className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#0F4C3A]/15 dark:bg-white/20" />
            <div className="mb-3 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <DialogPrimitive.Title className="font-heading text-[17px] font-bold tracking-[-0.01em] text-[#0F172A] dark:text-emerald-50">
                  Bagikan ke WhatsApp
                </DialogPrimitive.Title>
                <DialogPrimitive.Description className="mt-0.5 text-[12.5px] leading-snug text-[#64748B] dark:text-slate-300">
                  Pilih Grup WhatsApp KaryaKita setelah aplikasi terbuka.
                </DialogPrimitive.Description>
              </div>
              <DialogPrimitive.Close
                aria-label="Tutup"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F8FAF9] text-[#475569] transition active:scale-95 dark:bg-white/10 dark:text-slate-200"
              >
                <X className="h-4 w-4" strokeWidth={2} />
              </DialogPrimitive.Close>
            </div>
            {task && <ShareBody task={task} onClose={close} mobile />}
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[460px]" data-share-dialog="">
        <DialogHeader>
          <DialogTitle>Bagikan ke WhatsApp</DialogTitle>
          <DialogDescription>Pratinjau pesan untuk Grup WhatsApp KaryaKita.</DialogDescription>
        </DialogHeader>
        {task && <ShareBody task={task} onClose={close} mobile={false} />}
      </DialogContent>
    </Dialog>
  );
}

/** Satu dialog berbagi per halaman: `share(task)` membukanya. */
export function useTaskShare() {
  const [task, setTask] = useState<ShareableTask | null>(null);
  const share = useCallback((t: ShareableTask) => setTask(t), []);
  const dialog = <TaskShareDialog task={task} onOpenChange={(v) => !v && setTask(null)} />;
  return { share, dialog };
}
