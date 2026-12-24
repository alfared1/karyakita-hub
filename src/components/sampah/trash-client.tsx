"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArchiveRestore,
  BriefcaseBusiness,
  CheckSquare,
  Search,
  Trash2,
} from "lucide-react";
import { LeadStage, Role, TaskStatus } from "@prisma/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { ContextualEmptyGuide } from "@/components/shared/contextual-guide";
import { UserAvatar } from "@/components/shared/user-avatar";
import { AllTeamBadge } from "@/components/tugas/task-fields";
import { notifyWorkspaceMutation } from "@/components/shared/auto-live-sync";
import { LEAD_STAGE_META, TASK_STATUS_META } from "@/lib/constants";
import { formatTanggalSingkat } from "@/lib/utils";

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

interface TrashClientProps {
  initialTasks: TrashedTaskItem[];
  initialLeads: TrashedLeadItem[];
  currentUser: {
    id: string;
    role: Role;
  };
}

type FilterType = "ALL" | "TASK" | "LEAD";

export function TrashClient({
  initialTasks,
  initialLeads,
  currentUser,
}: TrashClientProps) {
  const router = useRouter();
  const [tasks, setTasks] = useState<TrashedTaskItem[]>(initialTasks);
  const [leads, setLeads] = useState<TrashedLeadItem[]>(initialLeads);
  const [filter, setFilter] = useState<FilterType>("ALL");
  const [search, setSearch] = useState("");
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [confirmKey, setConfirmKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setTasks(initialTasks);
  }, [initialTasks]);

  useEffect(() => {
    setLeads(initialLeads);
  }, [initialLeads]);

  const canReviewTask =
    currentUser.role === Role.SUPER_ADMIN || currentUser.role === Role.OPS_ADMIN;
  const canDeleteLead =
    currentUser.role === Role.SUPER_ADMIN ||
    currentUser.role === Role.OPS_ADMIN ||
    currentUser.role === Role.TECH_CRM;

  const combinedItems = useMemo(() => {
    const q = search.trim().toLowerCase();

    const taskEntries =
      filter === "LEAD"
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
            .map((t) => ({
              kind: "task" as const,
              id: t.id,
              deletedAt: t.deletedAt,
              task: t,
            }));

    const leadEntries =
      filter === "TASK"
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
            .map((l) => ({
              kind: "lead" as const,
              id: l.id,
              deletedAt: l.deletedAt,
              lead: l,
            }));

    return [...taskEntries, ...leadEntries].sort(
      (a, b) => new Date(b.deletedAt).getTime() - new Date(a.deletedAt).getTime()
    );
  }, [tasks, leads, filter, search]);

  async function handleRestore(kind: "task" | "lead", id: string, label: string) {
    const key = `${kind}:${id}`;
    setBusyKey(key);
    setErrorMsg(null);
    setFeedback(null);

    try {
      const res = await fetch(`/api/trash/${kind}/${id}`, {
        method: "PATCH",
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error ?? "Gagal memulihkan data dari Sampah.");
        return;
      }

      if (kind === "task") {
        setTasks((prev) => prev.filter((item) => item.id !== id));
      } else {
        setLeads((prev) => prev.filter((item) => item.id !== id));
      }

      setConfirmKey(null);
      setFeedback(`"${label}" berhasil dipulihkan.`);
      notifyWorkspaceMutation();
      router.refresh();
    } catch {
      setErrorMsg("Terjadi kesalahan koneksi saat memulihkan data.");
    } finally {
      setBusyKey(null);
    }
  }

  async function handlePermanentDelete(kind: "task" | "lead", id: string, label: string) {
    const key = `${kind}:${id}`;
    if (confirmKey !== key) {
      setConfirmKey(key);
      return;
    }

    setBusyKey(key);
    setErrorMsg(null);
    setFeedback(null);

    try {
      const res = await fetch(`/api/trash/${kind}/${id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error ?? "Gagal menghapus permanen.");
        return;
      }

      if (kind === "task") {
        setTasks((prev) => prev.filter((item) => item.id !== id));
      } else {
        setLeads((prev) => prev.filter((item) => item.id !== id));
      }

      setConfirmKey(null);
      setFeedback(`"${label}" telah dihapus permanen.`);
      notifyWorkspaceMutation();
      router.refresh();
    } catch {
      setErrorMsg("Terjadi kesalahan koneksi saat menghapus permanen.");
    } finally {
      setBusyKey(null);
    }
  }

  const totalCount = tasks.length + leads.length;

  return (
    <div className="space-y-5">
      {/* Toolbar Filter */}
      <div className="apple-card p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <SegmentedControl
            value={filter}
            onChange={setFilter}
            options={[
              { value: "ALL", label: `Semua (${totalCount})` },
              { value: "TASK", label: `Tugas (${tasks.length})` },
              { value: "LEAD", label: `Prospek (${leads.length})` },
            ]}
          />

          <div className="relative w-full sm:max-w-xs">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E6E73]"
              strokeWidth={1.75}
            />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari item di Sampah..."
              className="pl-10"
            />
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-[13.5px] text-rose-700">
          {errorMsg}
        </div>
      )}

      {feedback && (
        <div className="rounded-2xl border border-[#0F4C3A]/15 bg-[#EEF5F2] px-4 py-3 text-[13.5px] font-medium text-[#0F4C3A]">
          {feedback}
        </div>
      )}

      {totalCount === 0 ? (
        <ContextualEmptyGuide
          icon={<Trash2 className="h-5 w-5" strokeWidth={1.75} />}
          badgeLabel="Sampah & Arsip Bersih"
          title="Belum Ada Tugas atau Prospek yang Diarsipkan"
          description="Setiap tugas atau prospek klien yang dihapus tidak langsung hilang permanen, melainkan disimpan terlebih dahulu di sini agar dapat dipulihkan jika dibutuhkan."
          actionLabel="Kembali ke Papan Tugas"
          actionHref="/tugas"
        />
      ) : combinedItems.length === 0 ? (
        <div className="apple-card p-10 text-center text-[14px] text-[#6E6E73]">
          Tidak ada item di Sampah yang sesuai filter atau pencarian Anda.
        </div>
      ) : (
        <div className="apple-card divide-y divide-black/[0.06] overflow-hidden">
          {combinedItems.map((entry) => {
            const key = `${entry.kind}:${entry.id}`;
            const isBusy = busyKey === key;
            const isConfirming = confirmKey === key;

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
                      <span className="text-[12px] text-[#6E6E73]">{t.sprint.title}</span>
                    </div>

                    <h3 className="font-heading text-[15.5px] font-semibold text-[#1D1D1F]">
                      {t.title}
                    </h3>

                    <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-[#6E6E73]">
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
                      <span>· Diarsipkan {formatTanggalSingkat(t.deletedAt)}</span>
                      {t.deletedBy && <span>oleh {t.deletedBy.name}</span>}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {canRestoreThisTask && (
                      <Button
                        type="button"
                        variant="tinted"
                        shape="capsule"
                        size="sm"
                        disabled={isBusy}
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
                        disabled={isBusy}
                        onClick={() => handlePermanentDelete("task", t.id, t.title)}
                      >
                        <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                        {isConfirming ? "Konfirmasi Hapus Permanen" : "Hapus Permanen"}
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
                    <span className="text-[12px] text-[#6E6E73]">{l.category}</span>
                  </div>

                  <h3 className="font-heading text-[15.5px] font-semibold text-[#1D1D1F]">
                    {l.businessName}
                  </h3>

                  <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-[#6E6E73]">
                    <UserAvatar
                      name={l.pic.name}
                      avatarColor={l.pic.avatarColor}
                      size="sm"
                    />
                    <span className="font-medium text-[#1D1D1F]">PIC {l.pic.name}</span>
                    <span>· Diarsipkan {formatTanggalSingkat(l.deletedAt)}</span>
                    {l.deletedBy && <span>oleh {l.deletedBy.name}</span>}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {canRestoreThisLead && (
                    <Button
                      type="button"
                      variant="tinted"
                      shape="capsule"
                      size="sm"
                      disabled={isBusy}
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
                      disabled={isBusy}
                      onClick={() => handlePermanentDelete("lead", l.id, l.businessName)}
                    >
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                      {isConfirming ? "Konfirmasi Hapus Permanen" : "Hapus Permanen"}
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
