"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Archive,
  ArchiveRestore,
  BarChart3,
  BriefcaseBusiness,
  Eye,
  ShieldCheck,
  CheckSquare,
  Clock3,
  Loader2,
  Search,
  Trash2,
  Table2,
  Wallet,
} from "lucide-react";
import { LeadStage, Role, TaskStatus } from "@prisma/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ContextualEmptyGuide } from "@/components/shared/contextual-guide";
import { UserAvatar } from "@/components/shared/user-avatar";
import { AllTeamBadge } from "@/components/tugas/task-fields";
import { notifyWorkspaceMutation } from "@/components/shared/auto-live-sync";
import { runBinAction } from "@/components/spreadsheets/bin-shared";
import { apiJson, type TrashArchiveItem } from "@/components/spreadsheets/types";
import { LEAD_STAGE_META, TASK_STATUS_META } from "@/lib/constants";
import { rp } from "@/lib/finance-ledger";
import { getRemainingTrashDays, TRASH_RETENTION_DAYS } from "@/lib/trash-retention-shared";
import { cn, formatTanggalSingkat } from "@/lib/utils";
import { runStudioLifecycle } from "@/components/studio-data/studio-lifecycle-ui";

export interface TrashedTaskItem {
  id: string;
  title: string;
  description: string;
  status: TaskStatus;
  assigneeId: string | null;
  deletedAt: string;
  sprint: { id: string; title: string };
  assignee: {
    id: string;
    name: string;
    fullName: string;
    division: string;
    avatarColor: string;
  } | null;
  deletedBy: {
    id: string;
    name: string;
    fullName: string;
  } | null;
}

export interface TrashedLeadItem {
  id: string;
  businessName: string;
  category: string;
  stage: LeadStage;
  picId: string;
  deletedAt: string;
  pic: {
    id: string;
    name: string;
    fullName: string;
    division: string;
    avatarColor: string;
  };
  deletedBy: {
    id: string;
    name: string;
    fullName: string;
  } | null;
}

/** Laporan Studio Data di Sampah / Arsip (dari listStudioBin). */
export interface StudioBinItem {
  id: string;
  title: string;
  authorName: string;
  authorDivision: string | null;
  pageCount: number;
  financeBound: boolean;
  at: string;
  byName: string | null;
}

interface TrashClientProps {
  initialTasks: TrashedTaskItem[];
  initialLeads: TrashedLeadItem[];
  currentUser: {
    id: string;
    role: Role;
  };
  /** SUPER_ADMIN & FINANCE_ADMIN: tampilkan Sampah Keuangan (transaksi & kontrak sewa). */
  canSeeFinance?: boolean;
  /** Hapus permanen Keuangan mengikuti aturan Pembukuan (khusus SUPER_ADMIN). */
  canPurgeFinance?: boolean;
  /** Laporan Studio Data yang boleh dikelola pengguna (Sampah & Arsip). */
  initialStudio?: StudioBinItem[];
  initialStudioArchive?: StudioBinItem[];
  /** Lembar Kerja yang boleh dikelola pengguna (Sampah & Arsip). */
  initialSheet?: SheetBinItem[];
  initialSheetArchive?: SheetBinItem[];
}

/** Lembar Kerja di Sampah / Arsip (dari listSheetBin). */
export interface SheetBinItem {
  id: string;
  title: string;
  authorName: string;
  authorDivision: string | null;
  divisionLabel: string;
  tabCount: number;
  financeBound: boolean;
  at: string;
  byName: string | null;
}

type DocKind = "studio" | "sheet";
type DocBinItem = (StudioBinItem & { pageCount: number }) | SheetBinItem;
const DOC_META: Record<DocKind, { label: string; href: (id: string) => string; api: string; module: string; size: (r: DocBinItem) => string }> = {
  studio: { label: "Studio Data", href: (id) => `/studio-data/${id}`, api: "/api/studio-data/reports", module: "Studio Data", size: (r) => `${"pageCount" in r ? r.pageCount : 0} halaman` },
  sheet: { label: "Lembar Kerja", href: (id) => `/lembar-kerja/${id}`, api: "/api/lembar-kerja", module: "Lembar Kerja", size: (r) => `${"tabCount" in r ? r.tabCount : 0} tab` },
};

type FilterType = "ALL" | "TASK" | "LEAD" | "FINANCE" | "STUDIO" | "SHEET";
type BinView = "trash" | "archive";
type PurgeTarget =
  | { kind: "task" | "lead" | "studio" | "sheet"; id: string; label: string }
  | { kind: "finance"; item: TrashArchiveItem; label: string };

const ACTION_BTN = "h-11 min-h-[44px] sm:h-11 sm:min-h-[44px] px-4";
const META_TEXT = "text-[12.5px] text-[#4A5D56] dark:text-[#9DB0A8]";
const FINANCE_KIND_LABEL: Record<TrashArchiveItem["kind"], string> = { txn: "Transaksi", lease: "Langganan Sewa" };

const WIB_DATETIME = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" });
const fmtWib = (iso: string) => `${WIB_DATETIME.format(new Date(iso))} WIB`;

/** Lencana hitung mundur hapus otomatis: hijau > 7 hari, amber 4–7 hari, rose ≤ 3 hari. */
function RetentionBadge({ deletedAt }: { deletedAt: string }) {
  const days = getRemainingTrashDays(deletedAt);
  const urgent = days <= 3;
  const soon = !urgent && days <= 7;
  const label = days === 0 ? "Terhapus hari ini" : urgent ? `Tersisa ${days} hari lagi` : `Hapus otomatis dalam ${days} hari`;
  return (
    <span
      data-trash-countdown={days}
      data-trash-countdown-tone={urgent ? "rose" : soon ? "amber" : "green"}
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-medium tabular-nums",
        urgent
          ? "bg-[#FFF1F2] text-[#BE123C] ring-1 ring-inset ring-[#FECDD3] dark:bg-[#3B0D17] dark:text-[#FDA4AF] dark:ring-[#5B1A27]"
          : soon
            ? "bg-[#FEF3C7] text-[#92400E] dark:bg-[#3A270B] dark:text-[#FBBF24]"
            : "bg-[#EEF5F2] text-[#0F4C3A] dark:bg-[#123227] dark:text-[#6EE7B7]"
      )}
    >
      <Clock3 className="h-3 w-3" strokeWidth={1.75} aria-hidden />
      {label}
    </span>
  );
}

/** Sampah Keuangan tidak ikut dihapus otomatis. */
function FinanceKeepBadge() {
  return (
    <span
      data-trash-countdown="keep"
      className="inline-flex items-center gap-1 rounded-full bg-[#F1F5F3] px-2.5 py-1 text-[12px] font-medium text-[#4A5D56] dark:bg-[#162822] dark:text-[#9DB0A8]"
    >
      Tidak dihapus otomatis
    </span>
  );
}

export function TrashClient({
  initialTasks,
  initialLeads,
  currentUser,
  canSeeFinance = false,
  canPurgeFinance = false,
  initialStudio = [],
  initialStudioArchive = [],
  initialSheet = [],
  initialSheetArchive = [],
}: TrashClientProps) {
  const router = useRouter();
  const [tasks, setTasks] = useState<TrashedTaskItem[]>(initialTasks);
  const [leads, setLeads] = useState<TrashedLeadItem[]>(initialLeads);
  const [finance, setFinance] = useState<TrashArchiveItem[]>([]);
  const [financeError, setFinanceError] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterType>("ALL");
  const [search, setSearch] = useState("");
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [purgeTarget, setPurgeTarget] = useState<PurgeTarget | null>(null);
  const [confirmCode, setConfirmCode] = useState("");
  const [purgeError, setPurgeError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ msg: string; tone: "ok" | "error" } | null>(null);
  const [studio, setStudio] = useState<StudioBinItem[]>(initialStudio);
  const [studioArchive, setStudioArchive] = useState<StudioBinItem[]>(initialStudioArchive);
  const [view, setView] = useState<BinView>("trash");
  const [sheets, setSheets] = useState<SheetBinItem[]>(initialSheet);
  const [sheetArchive, setSheetArchive] = useState<SheetBinItem[]>(initialSheetArchive);

  useEffect(() => {
    setSheets(initialSheet);
  }, [initialSheet]);

  useEffect(() => {
    setSheetArchive(initialSheetArchive);
  }, [initialSheetArchive]);

  useEffect(() => {
    setStudio(initialStudio);
  }, [initialStudio]);

  useEffect(() => {
    setStudioArchive(initialStudioArchive);
  }, [initialStudioArchive]);

  useEffect(() => {
    setTasks(initialTasks);
  }, [initialTasks]);

  useEffect(() => {
    setLeads(initialLeads);
  }, [initialLeads]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(t);
  }, [toast]);

  const loadFinance = useCallback(async () => {
    if (!canSeeFinance) return;
    setFinanceError(null);
    const res = await apiJson<{ items: TrashArchiveItem[] }>("/api/finance/trash-archive");
    if (!res.ok) {
      setFinanceError(res.error);
      return;
    }
    // Hanya item Sampah; data Arsip tetap di tab Arsip Pembukuan.
    setFinance(res.data.items.filter((i) => i.state === "trash"));
  }, [canSeeFinance]);

  useEffect(() => {
    void loadFinance();
  }, [loadFinance]);

  const canReviewTask =
    currentUser.role === Role.SUPER_ADMIN || currentUser.role === Role.OPS_ADMIN;
  const canDeleteLead =
    currentUser.role === Role.SUPER_ADMIN ||
    currentUser.role === Role.OPS_ADMIN ||
    currentUser.role === Role.TECH_CRM;

  const combinedItems = useMemo(() => {
    const q = search.trim().toLowerCase();

    const taskEntries =
      filter !== "ALL" && filter !== "TASK"
        ? []
        : tasks
            .filter((t) => {
              if (!q) return true;
              return (
                t.title.toLowerCase().includes(q) ||
                (t.assignee?.name ?? "seluruh tim").toLowerCase().includes(q) ||
                t.sprint.title.toLowerCase().includes(q)
              );
            })
            .map((t) => ({ kind: "task" as const, id: t.id, deletedAt: t.deletedAt, task: t }));

    const leadEntries =
      filter !== "ALL" && filter !== "LEAD"
        ? []
        : leads
            .filter((l) => {
              if (!q) return true;
              return (
                l.businessName.toLowerCase().includes(q) ||
                l.category.toLowerCase().includes(q) ||
                l.pic.name.toLowerCase().includes(q)
              );
            })
            .map((l) => ({ kind: "lead" as const, id: l.id, deletedAt: l.deletedAt, lead: l }));

    const financeEntries =
      !canSeeFinance || (filter !== "ALL" && filter !== "FINANCE")
        ? []
        : finance
            .filter((f) => {
              if (!q) return true;
              return (
                f.title.toLowerCase().includes(q) ||
                f.code.toLowerCase().includes(q) ||
                f.subtitle.toLowerCase().includes(q)
              );
            })
            .map((f) => ({ kind: "finance" as const, id: `${f.kind}:${f.id}`, deletedAt: f.at, item: f }));

    const matchDoc = (r: DocBinItem) =>
      !q || r.title.toLowerCase().includes(q) || r.authorName.toLowerCase().includes(q) || (r.authorDivision ?? "").toLowerCase().includes(q);
    const docEntries = (kind: DocKind, list: DocBinItem[], archived: boolean) =>
      filter !== "ALL" && filter !== (kind === "studio" ? "STUDIO" : "SHEET")
        ? []
        : list.filter(matchDoc).map((r) => ({ kind: "doc" as const, doc: kind, archived, id: r.id, deletedAt: r.at, report: r }));
    const byDate = <T extends { deletedAt: string }>(a: T, b: T) => new Date(b.deletedAt).getTime() - new Date(a.deletedAt).getTime();

    if (view === "archive") {
      return [...docEntries("studio", studioArchive, true), ...docEntries("sheet", sheetArchive, true)].sort(byDate);
    }

    return [...taskEntries, ...leadEntries, ...financeEntries, ...docEntries("studio", studio, false), ...docEntries("sheet", sheets, false)].sort(byDate);
  }, [tasks, leads, finance, studio, studioArchive, sheets, sheetArchive, view, canSeeFinance, filter, search]);

  function removeLocal(kind: "task" | "lead" | "studio" | "sheet", id: string) {
    if (kind === "task") setTasks((prev) => prev.filter((item) => item.id !== id));
    else if (kind === "studio") setStudio((prev) => prev.filter((item) => item.id !== id));
    else if (kind === "sheet") setSheets((prev) => prev.filter((item) => item.id !== id));
    else setLeads((prev) => prev.filter((item) => item.id !== id));
  }

  /** Arsip Studio Data / Lembar Kerja: Keluarkan dari Arsip atau Pindahkan ke Sampah. */
  async function handleArchiveAction(kind: DocKind, r: DocBinItem, action: "unarchive" | "trash") {
    const key = `${kind}-archive:${r.id}`;
    setBusyKey(key);
    try {
      const err = await runStudioLifecycle(r.id, action, DOC_META[kind].api);
      if (err) {
        setToast({ msg: err, tone: "error" });
        return;
      }
      if (kind === "studio") setStudioArchive((prev) => prev.filter((x) => x.id !== r.id));
      else setSheetArchive((prev) => prev.filter((x) => x.id !== r.id));
      if (action === "trash") {
        const moved = { ...r, at: new Date().toISOString(), byName: null };
        if (kind === "studio") setStudio((prev) => [moved as StudioBinItem, ...prev]);
        else setSheets((prev) => [moved as SheetBinItem, ...prev]);
        setToast({ msg: `"${r.title}" dipindahkan ke Sampah (terhapus otomatis dalam ${TRASH_RETENTION_DAYS} hari).`, tone: "ok" });
      } else {
        setToast({ msg: `"${r.title}" dikeluarkan dari Arsip dan kembali ke ${DOC_META[kind].module}.`, tone: "ok" });
      }
      notifyWorkspaceMutation();
      router.refresh();
    } finally {
      setBusyKey(null);
    }
  }

  async function handleRestore(kind: "task" | "lead" | "studio" | "sheet", id: string, label: string) {
    const key = `${kind}:${id}`;
    setBusyKey(key);
    try {
      const res = await fetch(`/api/trash/${kind}/${id}`, { method: "PATCH" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setToast({ msg: data.error ?? "Gagal memulihkan data dari Sampah.", tone: "error" });
        return;
      }
      removeLocal(kind, id);
      setToast({ msg: `"${label}" berhasil dipulihkan.`, tone: "ok" });
      notifyWorkspaceMutation();
      router.refresh();
    } catch {
      setToast({ msg: "Terjadi kesalahan koneksi saat memulihkan data.", tone: "error" });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleRestoreFinance(item: TrashArchiveItem) {
    const key = `finance:${item.kind}:${item.id}`;
    setBusyKey(key);
    try {
      const res = await runBinAction(item.kind, item.id, "RESTORE");
      if (!res.ok) {
        setToast({ msg: res.error, tone: "error" });
        return;
      }
      setFinance((prev) => prev.filter((f) => !(f.kind === item.kind && f.id === item.id)));
      setToast({ msg: `"${item.title}" berhasil dipulihkan.`, tone: "ok" });
      notifyWorkspaceMutation();
      router.refresh();
    } catch {
      setToast({ msg: "Terjadi kesalahan koneksi saat memulihkan data.", tone: "error" });
    } finally {
      setBusyKey(null);
    }
  }

  function openPurge(target: PurgeTarget) {
    setPurgeTarget(target);
    setConfirmCode("");
    setPurgeError(null);
  }

  async function confirmPurge() {
    if (!purgeTarget) return;
    const target = purgeTarget;
    const key = target.kind === "finance" ? `finance:${target.item.kind}:${target.item.id}` : `${target.kind}:${target.id}`;
    setBusyKey(key);
    setPurgeError(null);
    try {
      if (target.kind === "finance") {
        const url = target.item.kind === "txn" ? `/api/finance/transactions/${target.item.id}` : `/api/finance/leases/${target.item.id}`;
        const res = await apiJson<{ ok: true; message: string }>(url, {
          method: "DELETE",
          body: JSON.stringify({ confirmCode: confirmCode.trim() }),
        });
        if (!res.ok) {
          setPurgeError(res.error);
          return;
        }
        setFinance((prev) => prev.filter((f) => !(f.kind === target.item.kind && f.id === target.item.id)));
      } else {
        const res = await fetch(`/api/trash/${target.kind}/${target.id}`, { method: "DELETE" });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setPurgeError(data.error ?? "Gagal menghapus permanen.");
          return;
        }
        removeLocal(target.kind, target.id);
      }
      setPurgeTarget(null);
      setToast({ msg: `"${target.label}" telah dihapus permanen.`, tone: "ok" });
      notifyWorkspaceMutation();
      router.refresh();
    } catch {
      setPurgeError("Terjadi kesalahan koneksi saat menghapus permanen.");
    } finally {
      setBusyKey(null);
    }
  }

  const financeCount = canSeeFinance ? finance.length : 0;
  const trashTotal = tasks.length + leads.length + financeCount + studio.length + sheets.length;
  const archiveTotal = studioArchive.length + sheetArchive.length;
  const totalCount = view === "archive" ? archiveTotal : trashTotal;
  const filterOptions: { value: FilterType; label: string; count: number; icon?: React.ElementType }[] =
    view === "archive"
      ? [
          { value: "ALL", label: "Semua", count: archiveTotal },
          { value: "STUDIO", label: "Studio Data", count: studioArchive.length, icon: BarChart3 },
          { value: "SHEET", label: "Lembar Kerja", count: sheetArchive.length, icon: Table2 },
        ]
      : [
          { value: "ALL", label: "Semua", count: trashTotal },
          { value: "TASK", label: "Tugas", count: tasks.length, icon: CheckSquare },
          { value: "LEAD", label: "Prospek Klien", count: leads.length, icon: BriefcaseBusiness },
          ...(canSeeFinance ? [{ value: "FINANCE" as const, label: "Keuangan", count: financeCount, icon: Wallet }] : []),
          { value: "STUDIO", label: "Studio Data", count: studio.length, icon: BarChart3 },
          { value: "SHEET", label: "Lembar Kerja", count: sheets.length, icon: Table2 },
        ];
  const purgeIsFinance = purgeTarget?.kind === "finance";
  const purgeCode = purgeTarget?.kind === "finance" ? purgeTarget.item.code : "";
  const purgeBusy =
    purgeTarget !== null &&
    busyKey === (purgeTarget.kind === "finance" ? `finance:${purgeTarget.item.kind}:${purgeTarget.item.id}` : `${purgeTarget.kind}:${purgeTarget.id}`);

  return (
    <div className="space-y-5">
      <div
        data-trash-retention-banner="" data-tour="sampah-retention"
        role="note"
        className="flex items-start gap-3 rounded-2xl border border-[#0F4C3A]/15 bg-[#EEF5F2] px-4 py-3.5 text-[13.5px] leading-relaxed text-[#0F4C3A] dark:border-[#1E332B] dark:bg-[#0F1D19] dark:text-[#A7D7C5]"
      >
        <Clock3 className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden />
        <p>
          Item di dalam Sampah akan terhapus permanen secara otomatis setelah {TRASH_RETENTION_DAYS} hari. Data di tab Arsip
          tetap tersimpan aman dan tidak ikut terhapus.
          {canSeeFinance && (
            <span className="block text-[12.5px] text-[#15634D] dark:text-[#9DB0A8]" data-trash-finance-note="">
              Sampah Keuangan tidak dihapus otomatis; hapus permanen tetap dilakukan manual.
            </span>
          )}
        </p>
      </div>

      {/* Sub-tab Sampah | Arsip */}
      <div
        className="grid w-full grid-cols-2 rounded-full border border-[#E2EAE6] bg-[#F1F5F3] p-1 sm:inline-grid sm:w-auto dark:border-[#1E332B] dark:bg-[#13241E]"
        role="group"
        aria-label="Sampah atau Arsip"
        data-trash-views="" data-tour="sampah-views"
      >
        {(
          [
            ["trash", "Sampah", Trash2, trashTotal],
            ["archive", "Arsip", Archive, archiveTotal],
          ] as const
        ).map(([v, label, Icon, count]) => (
          <button
            key={v}
            type="button"
            aria-pressed={view === v}
            data-trash-view={v}
            onClick={() => {
              setView(v);
              setFilter("ALL");
            }}
            className={cn(
              "inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full px-5 text-[13.5px] transition-colors",
              view === v
                ? "bg-white font-semibold text-[#0F4C3A] shadow-sm dark:bg-[#0F1D19] dark:text-[#6EE7B7]"
                : "font-medium text-[#4A5D56] hover:text-[#0F4C3A] dark:text-[#9DB0A8] dark:hover:text-[#E6EEEA]"
            )}
          >
            <Icon className="h-4 w-4" strokeWidth={1.75} aria-hidden />
            {label}
            <span className="tabular-nums opacity-80">({count})</span>
          </button>
        ))}
      </div>

      {/* Toolbar Filter */}
      <div className="apple-card p-4 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div
            className="no-scrollbar -mx-1 flex min-w-0 items-center gap-2 overflow-x-auto whitespace-nowrap px-1 py-0.5"
            role="group"
            aria-label={view === "archive" ? "Filter modul Arsip" : "Filter modul Sampah"}
            data-trash-filters="" data-tour="sampah-filters"
          >
            {filterOptions.map((opt) => {
              const active = filter === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  data-trash-filter={opt.value}
                  aria-pressed={active}
                  onClick={() => setFilter(opt.value)}
                  className={cn(
                    "inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border px-4 text-[13.5px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/30",
                    active
                      ? "border-[#0F4C3A] bg-[#0F4C3A] text-white dark:border-[#10B981] dark:bg-[#10B981] dark:text-[#04140E]"
                      : "border-[#E2EAE6] bg-white text-[#2D3B36] hover:border-[#0F4C3A]/40 dark:border-[#1E332B] dark:bg-[#0F1D19] dark:text-[#C9D6D0]"
                  )}
                >
                  {opt.icon && <opt.icon className="h-4 w-4" strokeWidth={1.75} aria-hidden />}
                  {opt.label}
                  <span className="tabular-nums opacity-80">({opt.count})</span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full lg:max-w-xs">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E6E73]"
              strokeWidth={1.75}
            />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={view === "archive" ? "Cari item di Arsip..." : "Cari item di Sampah..."}
              className="pl-10"
            />
          </div>
        </div>
      </div>

      {view === "archive" && (
        <p className="text-[12.5px] text-[#4A5D56] dark:text-[#9DB0A8]" data-trash-archive-note="">
          Arsip aman permanen dan tidak pernah dihapus otomatis.{canSeeFinance && " Arsip Keuangan tetap dikelola di Pembukuan → tab Arsip."}
        </p>
      )}

      {view === "trash" && financeError && (filter === "FINANCE" || filter === "ALL") && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-[13.5px] text-rose-700" data-trash-finance-error="">
          Sampah Keuangan belum dapat dimuat: {financeError}
        </div>
      )}

      {totalCount === 0 && view === "archive" ? (
        <div className="apple-card flex flex-col items-center gap-2 p-10 text-center" data-trash-archive-empty="">
          <Archive className="h-5 w-5 text-[#0F4C3A] dark:text-[#6EE7B7]" strokeWidth={1.75} aria-hidden />
          <p className="text-[15px] font-semibold text-[#111C18] dark:text-[#F1F5F3]">Arsip masih kosong</p>
          <p className="max-w-md text-[13.5px] text-[#4A5D56] dark:text-[#9DB0A8]">
            Laporan Studio Data dan Lembar Kerja yang diarsipkan lewat menu ⋯ akan tersimpan aman di sini tanpa batas waktu.
          </p>
        </div>
      ) : totalCount === 0 ? (
        <ContextualEmptyGuide
          icon={<Trash2 className="h-5 w-5" strokeWidth={1.75} />}
          badgeLabel="Sampah Bersih"
          title="Belum Ada Item di Sampah"
          description="Setiap tugas atau prospek klien yang dihapus tidak langsung hilang permanen, melainkan disimpan di sini selama 30 hari agar dapat dipulihkan jika dibutuhkan."
          actionLabel="Kembali ke Papan Tugas"
          actionHref="/tugas"
        />
      ) : combinedItems.length === 0 ? (
        <div className="apple-card p-10 text-center text-[14px] text-[#6E6E73]">
          Tidak ada item di {view === "archive" ? "Arsip" : "Sampah"} yang sesuai filter atau pencarian Anda.
        </div>
      ) : (
        <div className="apple-card divide-y divide-black/[0.06] overflow-hidden dark:divide-[#1E332B]" data-trash-list="" data-tour="sampah-list">
          {combinedItems.map((entry) => {
            const key = entry.kind === "finance" ? `finance:${entry.id}` : `${entry.kind}:${entry.id}`;
            const isBusy = busyKey === key;

            if (entry.kind === "doc") {
              const r = entry.report;
              const dk = entry.doc;
              const dm = DOC_META[dk];
              const archived = entry.archived;
              const rowKey = archived ? `${dk}-archive:${r.id}` : `${dk}:${r.id}`;
              const rowBusy = busyKey === rowKey;
              const DocIcon = dk === "studio" ? BarChart3 : Table2;
              return (
                <div
                  key={rowKey}
                  data-trash-item={archived ? `${dk}-archive` : dk}
                  className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge shape="square" className="bg-[#EEF5F2] text-[#0F4C3A] ring-1 ring-inset ring-[#0F4C3A]/20">
                        <DocIcon className="h-3 w-3" strokeWidth={1.75} />
                        {dm.label}
                      </Badge>
                      {r.financeBound && (
                        <Badge className="bg-[#FEF3C7] text-[#92400E] ring-1 ring-inset ring-[#B45309]/20" data-trash-finance-bound="">
                          <Wallet className="h-3 w-3" strokeWidth={1.75} />
                          Data Keuangan
                        </Badge>
                      )}
                      <span className="text-[12px] tabular-nums text-[#4A5D56] dark:text-[#9DB0A8]">
                        {"divisionLabel" in r ? `${r.divisionLabel} · ` : ""}
                        {dm.size(r)}
                      </span>
                      {archived ? (
                        <span
                          className="inline-flex items-center gap-1 rounded-full bg-[#EEF5F2] px-2.5 py-1 text-[12px] font-medium text-[#0F4C3A] dark:bg-[#123227] dark:text-[#6EE7B7]"
                          data-trash-archive-safe=""
                        >
                          <ShieldCheck className="h-3 w-3" strokeWidth={1.75} aria-hidden />
                          Diarsipkan · Aman Permanen
                        </span>
                      ) : (
                        <RetentionBadge deletedAt={r.at} />
                      )}
                    </div>
                    <h3 className="font-heading text-[15.5px] font-semibold text-[#1D1D1F]">{r.title}</h3>
                    <div className={cn("flex flex-wrap items-center gap-x-2 gap-y-1", META_TEXT)}>
                      <span className="font-medium text-[#1D1D1F]">
                        {r.authorName}
                        {r.authorDivision ? ` · ${r.authorDivision}` : ""}
                      </span>
                      <span className="tabular-nums">
                        · {archived ? "Diarsipkan" : "Dihapus"} {fmtWib(r.at)}
                      </span>
                      {r.byName && <span>oleh {r.byName}</span>}
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {archived ? (
                      <>
                        <Link
                          href={dm.href(r.id)}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[#E2EAE6] bg-white px-4 text-[13.5px] font-medium text-[#1F2A27] hover:border-[#0F4C3A]/40 dark:border-[#1E332B] dark:bg-[#0F1D19] dark:text-[#E6EEEA]"
                          data-trash-view-link=""
                        >
                          <Eye className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden /> Lihat
                        </Link>
                        <Button type="button" variant="tinted" shape="capsule" size="sm" className={ACTION_BTN} disabled={rowBusy} data-trash-unarchive="" onClick={() => handleArchiveAction(dk, r, "unarchive")}>
                          <ArchiveRestore className="h-3.5 w-3.5" strokeWidth={1.75} />
                          Keluarkan dari Arsip
                        </Button>
                        <Button type="button" variant="destructive" shape="capsule" size="sm" className={ACTION_BTN} disabled={rowBusy} data-trash-archive-trash="" onClick={() => handleArchiveAction(dk, r, "trash")}>
                          <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                          Pindahkan ke Sampah
                        </Button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#0F4C3A] px-4 text-[13.5px] font-semibold text-white transition-colors hover:bg-[#15634D] disabled:opacity-60 dark:bg-[#10B981] dark:text-[#04140E] dark:hover:bg-[#34D399]"
                          disabled={rowBusy}
                          data-trash-restore="" data-tour="sampah-restore"
                          onClick={() => handleRestore(dk, r.id, r.title)}
                        >
                          <ArchiveRestore className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />
                          Pulihkan
                        </button>
                        <Button type="button" variant="destructive" shape="capsule" size="sm" className={ACTION_BTN} disabled={rowBusy} data-trash-purge="" onClick={() => openPurge({ kind: dk, id: r.id, label: r.title })}>
                          <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                          Hapus Permanen
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              );
            }

            if (entry.kind === "finance") {
              const f = entry.item;
              return (
                <div
                  key={key}
                  data-trash-item="finance"
                  className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        shape="square"
                        className="bg-[#FEF3C7] text-[#92400E] ring-1 ring-inset ring-[#B45309]/20 dark:bg-[#3A270B] dark:text-[#FBBF24]"
                      >
                        <Wallet className="h-3 w-3" strokeWidth={1.75} />
                        Keuangan
                      </Badge>
                      <span className="text-[12px] text-[#4A5D56] dark:text-[#9DB0A8]">
                        {FINANCE_KIND_LABEL[f.kind]} · <span className="tabular-nums">{f.code}</span>
                      </span>
                      <FinanceKeepBadge />
                    </div>

                    <h3 className="font-heading text-[15.5px] font-semibold text-[#1D1D1F]">{f.title}</h3>

                    <div className={cn("flex flex-wrap items-center gap-2", META_TEXT)}>
                      <span className="font-medium tabular-nums text-[#1D1D1F]">
                        {f.flow === "lease" ? `${rp(f.amountIdr)}/tagihan` : `${f.flow === "in" ? "+" : "−"}${rp(f.amountIdr)}`}
                      </span>
                      <span>· {f.subtitle}</span>
                      <span>· Dihapus {formatTanggalSingkat(f.at)}</span>
                      {f.actorName && <span>oleh {f.actorName}</span>}
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="tinted"
                      shape="capsule"
                      size="sm"
                      className={ACTION_BTN}
                      disabled={isBusy}
                      data-trash-restore=""
                      onClick={() => handleRestoreFinance(f)}
                    >
                      <ArchiveRestore className="h-3.5 w-3.5" strokeWidth={1.75} />
                      Pulihkan
                    </Button>
                    {canPurgeFinance && (
                      <Button
                        type="button"
                        variant="destructive"
                        shape="capsule"
                        size="sm"
                        className={ACTION_BTN}
                        disabled={isBusy}
                        data-trash-purge=""
                        onClick={() => openPurge({ kind: "finance", item: f, label: f.title })}
                      >
                        <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                        Hapus Permanen
                      </Button>
                    )}
                  </div>
                </div>
              );
            }

            if (entry.kind === "task") {
              const t = entry.task;
              const statusMeta = TASK_STATUS_META[t.status];
              const canManageThisTask =
                canReviewTask || t.assigneeId === currentUser.id;
              const canRestoreThisTask =
                canManageThisTask || t.deletedBy?.id === currentUser.id;

              return (
                <div
                  key={key}
                  data-trash-item="task"
                  className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        shape="square"
                        className="bg-[#EEF5F2] text-[#0F4C3A] ring-1 ring-inset ring-[#0F4C3A]/20"
                      >
                        <CheckSquare className="h-3 w-3" strokeWidth={1.75} />
                        Tugas
                      </Badge>
                      <Badge className={statusMeta.badgeClass}>{statusMeta.label}</Badge>
                      <span className="text-[12px] text-[#4A5D56] dark:text-[#9DB0A8]">{t.sprint.title}</span>
                      <RetentionBadge deletedAt={t.deletedAt} />
                    </div>

                    <h3 className="font-heading text-[15.5px] font-semibold text-[#1D1D1F]">
                      {t.title}
                    </h3>

                    <div className={cn("flex flex-wrap items-center gap-2", META_TEXT)}>
                      {t.assignee ? (
                        <>
                          <UserAvatar
                            name={t.assignee.name}
                            avatarColor={t.assignee.avatarColor}
                            size="sm"
                          />
                          <span className="font-medium text-[#1D1D1F]">{t.assignee.name}</span>
                        </>
                      ) : (
                        <AllTeamBadge />
                      )}
                      <span>· Dihapus {formatTanggalSingkat(t.deletedAt)}</span>
                      {t.deletedBy && <span>oleh {t.deletedBy.name}</span>}
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {canRestoreThisTask && (
                      <Button
                        type="button"
                        variant="tinted"
                        shape="capsule"
                        size="sm"
                        className={ACTION_BTN}
                        disabled={isBusy}
                        data-trash-restore=""
                        onClick={() => handleRestore("task", t.id, t.title)}
                      >
                        <ArchiveRestore className="h-3.5 w-3.5" strokeWidth={1.75} />
                        Pulihkan
                      </Button>
                    )}

                    {canManageThisTask && (
                      <Button
                        type="button"
                        variant="destructive"
                        shape="capsule"
                        size="sm"
                        className={ACTION_BTN}
                        disabled={isBusy}
                        data-trash-purge=""
                        onClick={() => openPurge({ kind: "task", id: t.id, label: t.title })}
                      >
                        <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                        Hapus Permanen
                      </Button>
                    )}
                  </div>
                </div>
              );
            }

            const l = entry.lead;
            const stageMeta = LEAD_STAGE_META[l.stage];
            const canRestoreThisLead =
              canDeleteLead ||
              l.picId === currentUser.id ||
              l.deletedBy?.id === currentUser.id;

            return (
              <div
                key={key}
                data-trash-item="lead"
                className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge
                      shape="square"
                      className="bg-[#F5F5F7] text-[#3A3A3C] ring-1 ring-inset ring-black/[0.08]"
                    >
                      <BriefcaseBusiness className="h-3 w-3" strokeWidth={1.75} />
                      Prospek Klien
                    </Badge>
                    <Badge className={stageMeta.badgeClass}>{stageMeta.label}</Badge>
                    <span className="text-[12px] text-[#4A5D56] dark:text-[#9DB0A8]">{l.category}</span>
                    <RetentionBadge deletedAt={l.deletedAt} />
                  </div>

                  <h3 className="font-heading text-[15.5px] font-semibold text-[#1D1D1F]">
                    {l.businessName}
                  </h3>

                  <div className={cn("flex flex-wrap items-center gap-2", META_TEXT)}>
                    <UserAvatar
                      name={l.pic.name}
                      avatarColor={l.pic.avatarColor}
                      size="sm"
                    />
                    <span className="font-medium text-[#1D1D1F]">PIC {l.pic.name}</span>
                    <span>· Dihapus {formatTanggalSingkat(l.deletedAt)}</span>
                    {l.deletedBy && <span>oleh {l.deletedBy.name}</span>}
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {canRestoreThisLead && (
                    <Button
                      type="button"
                      variant="tinted"
                      shape="capsule"
                      size="sm"
                      className={ACTION_BTN}
                      disabled={isBusy}
                      data-trash-restore=""
                      onClick={() => handleRestore("lead", l.id, l.businessName)}
                    >
                      <ArchiveRestore className="h-3.5 w-3.5" strokeWidth={1.75} />
                      Pulihkan
                    </Button>
                  )}

                  {canDeleteLead && (
                    <Button
                      type="button"
                      variant="destructive"
                      shape="capsule"
                      size="sm"
                      className={ACTION_BTN}
                      disabled={isBusy}
                      data-trash-purge=""
                      onClick={() => openPurge({ kind: "lead", id: l.id, label: l.businessName })}
                    >
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                      Hapus Permanen
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Dialog open={purgeTarget !== null} onOpenChange={(open) => !open && !purgeBusy && setPurgeTarget(null)}>
        <DialogContent className="max-w-md" data-trash-purge-dialog="">
          <DialogHeader>
            <DialogTitle>Hapus permanen?</DialogTitle>
            <DialogDescription>
              <span className="font-semibold text-[#1D1D1F]" data-trash-purge-name="">
                &ldquo;{purgeTarget?.label}&rdquo;
              </span>{" "}
              akan dihapus permanen dan tidak dapat dipulihkan lagi.
              {purgeTarget?.kind === "studio" && " Seluruh halaman dan komponen grafik laporan ini ikut terhapus; data asli di Hub tidak terpengaruh."}
              {purgeTarget?.kind === "sheet" && " Seluruh tab, isi sel, dan riwayat versinya ikut terhapus. Grafik Studio Data yang memakai Lembar Kerja ini akan kehilangan sumber datanya."}
            </DialogDescription>
          </DialogHeader>

          {purgeIsFinance && (
            <label className="block space-y-1.5 text-[13px] text-[#2D3B36] dark:text-[#C9D6D0]">
              <span>
                Ketik kode <span className="font-semibold tabular-nums">{purgeCode}</span> untuk konfirmasi
              </span>
              <Input
                value={confirmCode}
                onChange={(e) => setConfirmCode(e.target.value)}
                autoComplete="off"
                className="text-base tabular-nums"
                data-trash-purge-code=""
              />
            </label>
          )}

          {purgeError && (
            <p className="rounded-xl bg-rose-50 px-3 py-2 text-[13px] text-rose-700" role="alert" data-trash-purge-error="">
              {purgeError}
            </p>
          )}

          <div className="mt-2 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="secondary"
              shape="capsule"
              className={ACTION_BTN}
              disabled={purgeBusy}
              onClick={() => setPurgeTarget(null)}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="destructive"
              shape="capsule"
              className={ACTION_BTN}
              disabled={purgeBusy || (purgeIsFinance && confirmCode.trim() !== purgeCode)}
              data-trash-purge-confirm=""
              onClick={confirmPurge}
            >
              {purgeBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" strokeWidth={1.75} />}
              Hapus Permanen
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {toast && (
        <div
          role="status"
          aria-live="polite"
          data-trash-toast={toast.tone}
          className={cn(
            "fixed inset-x-4 bottom-24 z-50 mx-auto max-w-md rounded-2xl px-4 py-3 text-[13.5px] font-medium shadow-lg md:bottom-8",
            toast.tone === "ok"
              ? "bg-[#0F4C3A] text-white dark:bg-[#10B981] dark:text-[#04140E]"
              : "bg-rose-600 text-white"
          )}
        >
          {toast.msg}
        </div>
      )}
    </div>
  );
}
