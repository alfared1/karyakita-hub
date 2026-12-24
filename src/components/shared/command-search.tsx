"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  GraduationCap,
  Newspaper,
  BarChart3,
  BriefcaseBusiness,
  CheckSquare,
  Home,
  Search,
  Trash2,
  Users,
  Wallet,
  QrCode,
  ArrowRight,
} from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { LEAD_STAGE_META, TASK_STATUS_META } from "@/lib/constants";
import type { LeadStage, TaskStatus } from "@prisma/client";

interface SearchTaskResult {
  id: string;
  title: string;
  status: TaskStatus;
  assignee: { name: string } | null;
}

interface SearchLeadResult {
  id: string;
  businessName: string;
  category: string;
  stage: LeadStage;
}

const MENU_ITEMS = [
  { label: "Beranda", href: "/", subtitle: "Ringkasan sprint dan kesehatan studio", icon: Home },
  { label: "Papan Tugas", href: "/tugas", subtitle: "Split Screen, papan tugas, dan bukti Drive", icon: CheckSquare },
  { label: "Program Kerja Tim", href: "/tim", subtitle: "7 Co-Founder dan rasio progres tugas", icon: Users },
  { label: "Prospek Klien", href: "/klien", subtitle: "Pipeline Umpan Cepat UMKM dan demo produk", icon: BriefcaseBusiness },
  { label: "Ajukan Transaksi Kas", href: "/laporan-keuangan?tab=pengajuan", subtitle: "Maker-Checker: pemasukan, pengeluaran, atau zakat untuk diverifikasi CFO/CEO", icon: Wallet },
  { label: "Pengaturan Pembayaran", href: "/pengaturan-pembayaran", subtitle: "QRIS resmi KaryaKita, Transfer BSI, dan riwayat perubahan", icon: QrCode },
  { label: "Laporan Keuangan", href: "/laporan-keuangan", subtitle: "Ringkasan eksekutif arus kas & bagi hasil Syirkah (baca saja)", icon: Wallet },
  { label: "Media & Monev", href: "/monev", subtitle: "Evaluasi pekanan, press release, dan metrik media", icon: BarChart3 },
  { label: "AI Academy CMS", href: "/ai-academy-cms", subtitle: "Peserta, kode akses, Prompt Pack & video webinar", icon: GraduationCap },
  { label: "Artikel & Rilis", href: "/articles", subtitle: "Tulis & terbitkan press release, liputan, panduan, studi kasus", icon: Newspaper },
  { label: "Sampah & Arsip", href: "/sampah", subtitle: "Pulihkan tugas atau prospek yang dihapus sementara", icon: Trash2 },
];

interface CommandSearchProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CommandSearch({ open, onOpenChange }: CommandSearchProps) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [tasks, setTasks] = useState<SearchTaskResult[]>([]);
  const [leads, setLeads] = useState<SearchLeadResult[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onOpenChange]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(query)}`);
        if (!res.ok) return;
        const data = await res.json();
        if (active) {
          setTasks(data.tasks ?? []);
          setLeads(data.leads ?? []);
        }
      } finally {
        if (active) setLoading(false);
      }
    }, 150);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, open]);

  const filteredMenus = MENU_ITEMS.filter(
    (item) =>
      !query.trim() ||
      item.label.toLowerCase().includes(query.toLowerCase()) ||
      item.subtitle.toLowerCase().includes(query.toLowerCase())
  );

  function goTo(href: string) {
    onOpenChange(false);
    setQuery("");
    router.push(href);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent hideClose className="max-w-xl overflow-hidden p-0">
        <DialogTitle className="sr-only">Pencarian Cepat KaryaKita Hub</DialogTitle>
        <div className="flex items-center gap-3 border-b border-black/[0.06] px-4 py-3.5">
          <Search className="h-[18px] w-[18px] shrink-0 text-[#6E6E73]" strokeWidth={1.75} />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari menu, judul tugas, atau nama prospek klien..."
            className="w-full bg-transparent text-[14px] text-[#1D1D1F] placeholder:text-[#6E6E73] focus:outline-none"
          />
          <kbd className="hidden rounded-md border border-black/[0.08] bg-[#F5F5F7] px-2 py-0.5 text-[11px] font-medium text-[#6E6E73] sm:inline-block">
            ESC
          </kbd>
        </div>

        <div className="max-h-[380px] overflow-y-auto p-3 space-y-4">
          {filteredMenus.length > 0 && (
            <div>
              <p className="px-2.5 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73]">
                Navigasi Menu
              </p>
              <div className="space-y-1">
                {filteredMenus.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.href}
                      type="button"
                      onClick={() => goTo(item.href)}
                      className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-[#F5F5F7] active:scale-[0.99]"
                    >
                      <div className="flex items-center gap-3">
                        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#EEF5F2] text-[#0F4C3A]">
                          <Icon className="h-4 w-4" strokeWidth={1.75} />
                        </span>
                        <div>
                          <p className="text-[14px] font-medium text-[#1D1D1F]">{item.label}</p>
                          <p className="text-[12px] text-[#6E6E73]">{item.subtitle}</p>
                        </div>
                      </div>
                      <ArrowRight className="h-4 w-4 text-[#6E6E73]" strokeWidth={1.75} />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div>
            <p className="px-2.5 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73]">
              Tugas {loading ? "(Memuat...)" : ""}
            </p>
            {tasks.length === 0 ? (
              <p className="px-3 py-2 text-[13px] text-[#6E6E73]">
                Tidak ada tugas yang cocok.
              </p>
            ) : (
              <div className="space-y-1">
                {tasks.map((task) => {
                  const meta = TASK_STATUS_META[task.status];
                  return (
                    <button
                      key={task.id}
                      type="button"
                      onClick={() => goTo(`/tugas?taskId=${task.id}`)}
                      className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition-colors hover:bg-[#F5F5F7]"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[14px] font-medium text-[#1D1D1F]">
                          {task.title}
                        </p>
                        <p className="text-[12px] text-[#6E6E73]">PIC: {task.assignee?.name ?? "Seluruh Tim"}</p>
                      </div>
                      <Badge className={meta.badgeClass}>{meta.label}</Badge>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div>
            <p className="px-2.5 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73]">
              Prospek Klien
            </p>
            {leads.length === 0 ? (
              <p className="px-3 py-2 text-[13px] text-[#6E6E73]">
                Tidak ada prospek yang cocok.
              </p>
            ) : (
              <div className="space-y-1">
                {leads.map((lead) => {
                  const meta = LEAD_STAGE_META[lead.stage];
                  return (
                    <button
                      key={lead.id}
                      type="button"
                      onClick={() => goTo(`/klien?leadId=${lead.id}`)}
                      className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition-colors hover:bg-[#F5F5F7]"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[14px] font-medium text-[#1D1D1F]">
                          {lead.businessName}
                        </p>
                        <p className="text-[12px] text-[#6E6E73]">{lead.category}</p>
                      </div>
                      <Badge className={meta.badgeClass}>{meta.label}</Badge>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
