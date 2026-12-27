"use client";

import React, { useEffect } from "react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useIsMobile } from "@/components/shared/mobile-sheet";
import { CommandPanel, CommandSheet } from "@/components/command/command-core";
import type { CommandViewer } from "@/config/command-registry";

interface CommandSearchProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  viewer: CommandViewer;
}

/**
 * Palet ⌘K / Ctrl+K global — mesin yang sama dengan Hero Command Bar Beranda
 * (pencarian halaman, aksi cepat, data Hub, navigasi langsung, dan kirim ke AI Assistant).
 * Di Beranda (desktop) pintasan memfokuskan Hero Command Bar yang sudah tampil permanen.
 */
export function CommandSearch({ open, onOpenChange, viewer }: CommandSearchProps) {
  const mobile = useIsMobile();

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        const hero = document.querySelector<HTMLInputElement>("[data-home-command-input]");
        if (!open && hero && hero.offsetParent !== null) {
          hero.focus();
          hero.scrollIntoView({ block: "center", behavior: "smooth" });
          return;
        }
        onOpenChange(!open);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onOpenChange]);

  if (mobile) return <CommandSheet open={open} onClose={() => onOpenChange(false)} viewer={viewer} source="command-palette" />;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent hideClose className="flex max-w-2xl flex-col overflow-hidden p-0" data-command-dialog="">
        <DialogTitle className="sr-only">Pencarian Cepat & AI Assistant KaryaKita Hub</DialogTitle>
        {open && <CommandPanel viewer={viewer} source="command-palette" onDone={() => onOpenChange(false)} variant="dialog" />}
      </DialogContent>
    </Dialog>
  );
}
