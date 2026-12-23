"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ChevronRight,
  AlertCircle,
  Calendar,
  CheckCircle2,
  Columns3,
  ExternalLink,
  FolderCheck,
  LayoutGrid,
  List,
  Plus,
  Trash2,
} from "lucide-react";
import { Role, TaskStatus } from "@prisma/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PopUpSelect } from "@/components/ui/popup-select";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { SlideOverSheet } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { UserAvatar } from "@/components/shared/user-avatar";
import { M_ROW } from "@/components/shared/mobile-sheet";
import {
  ContextualEmptyGuide,
  ContextualTipBanner,
} from "@/components/shared/contextual-guide";
import { notifyWorkspaceMutation } from "@/components/shared/auto-live-sync";
import { DIVISIONS, TASK_STATUS_META } from "@/lib/constants";
import { cn, formatTanggalSingkat, isValidHttpUrl } from "@/lib/utils";
import { createTaskSchema, updateTaskSchema } from "@/lib/validators";

export interface TaskItem {
  id: string;
  sprintId: string;
  assigneeId: string;
  title: string;
  description: string;
  status: TaskStatus;
  driveLink: string | null;
  reviewNote: string | null;
  reviewedById: string | null;
  dueDate: string;
  assignee: {
    id: string;
    name: string;
    fullName: string;
    division: string;
    avatarColor: string;
  };
  reviewedBy: {
    id: string;
    name: string;
    fullName: string;
  } | null;
  sprint: {
    id: string;
    title: string;
    isAcademicFreeze: boolean;
  };
}

export interface SprintOption {
  id: string;
  title: string;
  isAcademicFreeze: boolean;
}

export interface TeamMemberOption {
  id: string;
  name: string;
  fullName: string;
  division: string;
  avatarColor: string;
}

interface TaskBoardClientProps {
  initialTasks: TaskItem[];
  sprints: SprintOption[];
  members: TeamMemberOption[];
  currentUser: {
    id: string;
    role: Role;
  };
  initialTaskId?: string;
  initialAssigneeId?: string;
  initialMine?: boolean;
  initialCreateOpen?: boolean;
}

const STATUS_COLUMNS: TaskStatus[] = [
  TaskStatus.TODO,
  TaskStatus.IN_PROGRESS,
  TaskStatus.IN_REVIEW,
  TaskStatus.DONE,
];

const DRIVE_HELPER_TEXT =
  "Wajib diisi sebelum memindahkan status ke Menunggu Cek atau Selesai. Pastikan akses link sudah dibuka.";

export function TaskBoardClient({
  initialTasks,
  sprints,
  members,
  currentUser,
  initialTaskId,
  initialAssigneeId,
  initialMine = false,
  initialCreateOpen = false,
}: TaskBoardClientProps) {
  const router = useRouter();
  const [tasks, setTasks] = useState<TaskItem[]>(initialTasks);
  const [selectedSprintId, setSelectedSprintId] = useState<string>(
    sprints[0]?.id ?? "ALL"
  );
  const [selectedDivision, setSelectedDivision] = useState<string>("SEMUA");
  const [selectedAssigneeId, setSelectedAssigneeId] = useState<string>(
    initialAssigneeId || "SEMUA"
  );
  const [onlyMine, setOnlyMine] = useState<boolean>(initialMine);
  const [viewMode, setViewMode] = useState<"SPLIT" | "KANBAN" | "LIST">("SPLIT");

  // Selected task (Split Inspector & Mobile/Kanban Slide-Over Sheet)
  const initialSelected =
    (initialTaskId ? initialTasks.find((t) => t.id === initialTaskId) : null) ??
    initialTasks[0] ??
    null;

  const [selectedTask, setSelectedTask] = useState<TaskItem | null>(initialSelected);
  const [sheetOpen, setSheetOpen] = useState<boolean>(Boolean(initialTaskId));

  // Form states for Inspector / Slide-Over
  const [editStatus, setEditStatus] = useState<TaskStatus>(
    initialSelected?.status ?? TaskStatus.TODO
  );
  const [editDriveLink, setEditDriveLink] = useState(initialSelected?.driveLink ?? "");
  const [editReviewNote, setEditReviewNote] = useState(initialSelected?.reviewNote ?? "");
  const [editAssigneeId, setEditAssigneeId] = useState(
    initialSelected?.assigneeId ?? currentUser.id
  );
  const [editDueDate, setEditDueDate] = useState(
    initialSelected?.dueDate.slice(0, 10) ?? ""
  );
  const [driveError, setDriveError] = useState<string | null>(null);
  const [shakeDrive, setShakeDrive] = useState(false);
  const [poppedTaskId, setPoppedTaskId] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [sheetError, setSheetError] = useState<string | null>(null);

  // Create modal state
  const [createOpen, setCreateOpen] = useState(initialCreateOpen);
  const [newTitle, setNewTitle] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newAssigneeId, setNewAssigneeId] = useState(currentUser.id);
  const [newSprintId, setNewSprintId] = useState(sprints[0]?.id ?? "");
  const [newDueDate, setNewDueDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 3);
    return d.toISOString().slice(0, 10);
  });
  const [newDriveLink, setNewDriveLink] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const canReview =
    currentUser.role === Role.SUPER_ADMIN || currentUser.role === Role.OPS_ADMIN;

  // Sync URL updates or initialTasks updates (termasuk sinkronisasi otomatis lintas perangkat)
  useEffect(() => {
    setTasks(initialTasks);
    setSelectedTask((prev) => {
      if (initialTasks.length === 0) {
        setSheetOpen(false);
        return null;
      }
      if (!prev) {
        return (
          (initialTaskId ? initialTasks.find((t) => t.id === initialTaskId) : null) ??
          initialTasks[0]
        );
      }
      const stillExists = initialTasks.some((t) => t.id === prev.id);
      if (!stillExists) {
        setSheetOpen(false);
        return initialTasks[0];
      }
      return prev;
    });
  }, [initialTasks, initialTaskId]);

  useEffect(() => {
    if (initialCreateOpen) {
      setCreateOpen(true);
    }
  }, [initialCreateOpen]);

  useEffect(() => {
    if (selectedTask) {
      setEditStatus(selectedTask.status);
      setEditDriveLink(selectedTask.driveLink ?? "");
      setEditReviewNote(selectedTask.reviewNote ?? "");
      setEditAssigneeId(selectedTask.assigneeId);
      setEditDueDate(selectedTask.dueDate.slice(0, 10));
      setDriveError(null);
      setSheetError(null);
      setShakeDrive(false);
      setSavedNotice(false);
    }
  }, [selectedTask]);

  const filteredTasks = useMemo(() => {
    return tasks.filter((task) => {
      if (selectedSprintId !== "ALL" && task.sprintId !== selectedSprintId) return false;
      if (selectedDivision !== "SEMUA" && task.assignee.division !== selectedDivision)
        return false;
      if (onlyMine && task.assigneeId !== currentUser.id) return false;
      if (!onlyMine && selectedAssigneeId !== "SEMUA" && task.assigneeId !== selectedAssigneeId)
        return false;
      return true;
    });
  }, [tasks, selectedSprintId, selectedDivision, onlyMine, selectedAssigneeId, currentUser.id]);

  function openTask(task: TaskItem, forceSheet = false) {
    setSelectedTask(task);
    if (forceSheet || viewMode !== "SPLIT") {
      setSheetOpen(true);
    } else if (typeof window !== "undefined" && window.innerWidth < 1024) {
      setSheetOpen(true);
    }
  }

  function triggerDriveShake(message: string) {
    setDriveError(message);
    setShakeDrive(false);
    requestAnimationFrame(() => {
      setShakeDrive(true);
    });
  }

  function handleStatusButtonClick(nextStatus: TaskStatus) {
    if (
      (nextStatus === TaskStatus.IN_REVIEW || nextStatus === TaskStatus.DONE) &&
      !isValidHttpUrl(editDriveLink)
    ) {
      triggerDriveShake(
        "Link Google Drive wajib diisi dengan URL https:// yang valid sebelum mengubah status ke Menunggu Cek atau Selesai."
      );
      return;
    }
    setDriveError(null);
    setEditStatus(nextStatus);
  }

  async function handleSaveTask(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedTask) return;

    if (
      (editStatus === TaskStatus.IN_REVIEW || editStatus === TaskStatus.DONE) &&
      !isValidHttpUrl(editDriveLink)
    ) {
      triggerDriveShake(
        "Link Google Drive wajib diisi dengan URL https:// yang valid sebelum status diubah ke Menunggu Cek atau Selesai."
      );
      return;
    }

    const payload = {
      status: editStatus,
      driveLink: editDriveLink.trim() || null,
      assigneeId: editAssigneeId,
      dueDate: editDueDate,
      ...(canReview ? { reviewNote: editReviewNote.trim() || null } : {}),
    };

    const parsed = updateTaskSchema.safeParse(payload);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      if (firstIssue?.path.includes("driveLink")) {
        triggerDriveShake(firstIssue.message);
      } else {
        setSheetError(firstIssue?.message ?? "Periksa kembali isian tugas.");
      }
      return;
    }

    setSavingEdit(true);
    setSheetError(null);

    try {
      const res = await fetch(`/api/tasks/${selectedTask.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.fieldErrors?.driveLink) {
          triggerDriveShake(data.error);
        } else {
          setSheetError(data.error ?? "Gagal memperbarui tugas.");
        }
        return;
      }

      const updated: TaskItem = data.task;
      setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      setSelectedTask(updated);
      setPoppedTaskId(updated.id);
      setSavedNotice(true);
      setTimeout(() => {
        setPoppedTaskId(null);
        setSavedNotice(false);
      }, 1500);
      if (sheetOpen) {
        setSheetOpen(false);
      }
      notifyWorkspaceMutation();
      router.refresh();
    } catch {
      setSheetError("Terjadi gangguan jaringan saat menyimpan perubahan.");
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDeleteTask() {
    if (!selectedTask) return;
    setSavingEdit(true);
    try {
      const res = await fetch(`/api/tasks/${selectedTask.id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setSheetError(data?.error ?? "Tidak dapat menghapus tugas ini.");
        return;
      }
      const remaining = tasks.filter((t) => t.id !== selectedTask.id);
      setTasks(remaining);
      setSelectedTask(remaining[0] ?? null);
      setSheetOpen(false);
      notifyWorkspaceMutation();
      router.refresh();
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleCreateTask(e: React.FormEvent) {
    e.preventDefault();
    const payload = {
      sprintId: newSprintId,
      assigneeId: newAssigneeId,
      title: newTitle,
      description: newDescription,
      status: TaskStatus.TODO,
      driveLink: newDriveLink.trim() || null,
      dueDate: newDueDate,
    };

    const parsed = createTaskSchema.safeParse(payload);
    if (!parsed.success) {
      setCreateError(parsed.error.issues[0]?.message ?? "Data tugas belum lengkap.");
      return;
    }

    setCreating(true);
    setCreateError(null);

    try {
      const res = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setCreateError(data.error ?? "Gagal membuat tugas baru.");
        return;
      }

      setTasks((prev) => [data.task, ...prev]);
      setSelectedTask(data.task);
      setCreateOpen(false);
      setNewTitle("");
      setNewDescription("");
      setNewDriveLink("");
      notifyWorkspaceMutation();
      router.refresh();
    } catch {
      setCreateError("Terjadi kesalahan koneksi saat menyimpan tugas.");
    } finally {
      setCreating(false);
    }
  }

  const InspectorForm = (
    formId: string
  ) =>
    selectedTask ? (
      <form id={formId} onSubmit={handleSaveTask} className="space-y-5">
        <div className="rounded-2xl bg-[#F5F5F7] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Badge shape="square" className="bg-white text-[#3A3A3C] ring-1 ring-inset ring-black/[0.08]">
              {selectedTask.sprint.title}
            </Badge>
            <Badge
              pop={poppedTaskId === selectedTask.id}
              className={TASK_STATUS_META[selectedTask.status].badgeClass}
            >
              {TASK_STATUS_META[selectedTask.status].label}
            </Badge>
          </div>
          <h3 className="mt-3 font-heading text-[17px] font-semibold leading-snug text-[#1D1D1F]">
            {selectedTask.title}
          </h3>
          <p className="mt-1.5 text-[14px] leading-relaxed text-[#6E6E73]">
            {selectedTask.description}
          </p>
        </div>

        {sheetError && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[13px] text-rose-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
            <span>{sheetError}</span>
          </div>
        )}

        <div>
          <Label>Status Pengerjaan</Label>
          <div className="grid grid-cols-2 gap-2">
            {STATUS_COLUMNS.map((status) => {
              const meta = TASK_STATUS_META[status];
              const selected = editStatus === status;
              return (
                <button
                  key={status}
                  type="button"
                  onClick={() => handleStatusButtonClick(status)}
                  className={cn(
                    "flex min-h-[44px] sm:min-h-0 items-center gap-2 rounded-[12px] px-3 py-2.5 text-left text-[13px] font-medium transition-all active:scale-[0.97]",
                    selected
                      ? "bg-[#0F4C3A]/[0.12] text-[#0F4C3A] ring-2 ring-[#0F4C3A]/20 animate-pill-pop"
                      : "bg-[#F5F5F7]/90 text-[#1D1D1F] hover:bg-[#ECECF0]"
                  )}
                >
                  <span className={cn("h-2 w-2 shrink-0 rounded-full", meta.dotClass)} />
                  <span className="truncate">{meta.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          {(selectedTask.status === TaskStatus.TODO ||
            selectedTask.status === TaskStatus.IN_PROGRESS) &&
            !isValidHttpUrl(editDriveLink) && (
              <ContextualTipBanner
                tipId="tugas-drive-gate"
                tone="emerald"
                icon={<FolderCheck className="h-4 w-4" strokeWidth={1.75} />}
                title="Siapkan Link Google Drive Sebelum Mengajukan Cek"
                description="Status Menunggu Cek dan Selesai hanya dapat disimpan setelah link Google Drive diisi dan aksesnya dibuka."
                className="mb-3"
              />
            )}
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor={`${formId}-drive`}>Link Bukti Google Drive</Label>
            {isValidHttpUrl(editDriveLink) && (
              <a
                href={editDriveLink}
                target="_blank"
                rel="noreferrer"
                className="mb-1.5 inline-flex items-center gap-1 text-[12px] font-medium text-[#0F4C3A] hover:underline"
              >
                Buka Tautan
                <ExternalLink className="h-3 w-3" strokeWidth={1.75} />
              </a>
            )}
          </div>
          <Input
            id={`${formId}-drive`}
            type="url"
            value={editDriveLink}
            onChange={(e) => {
              setEditDriveLink(e.target.value);
              if (driveError) setDriveError(null);
            }}
            placeholder="https://drive.google.com/drive/folders/..."
            className={cn(
              driveError &&
                "border-rose-400 bg-rose-50/40 focus-visible:border-rose-500 focus-visible:ring-rose-200",
              shakeDrive && "animate-apple-shake"
            )}
          />
          {driveError ? (
            <p className="mt-1.5 text-[12.5px] font-medium text-rose-600">{driveError}</p>
          ) : (
            <p className="mt-1.5 text-[12px] text-[#6E6E73]">{DRIVE_HELPER_TEXT}</p>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <Label>Penanggung Jawab</Label>
            <PopUpSelect
              ariaLabel="Penanggung Jawab"
              value={editAssigneeId}
              onValueChange={setEditAssigneeId}
              shape="roundedRect"
              variant="field"
              options={members.map((m) => ({
                value: m.id,
                label: `${m.name} (${m.division})`,
              }))}
            />
          </div>
          <div>
            <Label htmlFor={`${formId}-due`}>Tenggat Waktu</Label>
            <Input
              id={`${formId}-due`}
              type="date"
              value={editDueDate}
              onChange={(e) => setEditDueDate(e.target.value)}
            />
          </div>
        </div>

        <div>
          <Label htmlFor={`${formId}-review`}>
            Catatan Peninjauan {canReview ? "(PIC / Manajemen)" : "(Hanya baca)"}
          </Label>
          <Textarea
            id={`${formId}-review`}
            value={editReviewNote}
            disabled={!canReview}
            onChange={(e) => setEditReviewNote(e.target.value)}
            placeholder={
              canReview
                ? "Tulis masukan hasil pemeriksaan tugas..."
                : "Belum ada catatan peninjauan."
            }
          />
          {selectedTask.reviewedBy && (
            <p className="mt-1.5 text-[12px] text-[#6E6E73]">
              Terakhir ditinjau oleh {selectedTask.reviewedBy.fullName}
            </p>
          )}
        </div>

        {formId === "split-inspector-form" && (
          <div className="flex items-center justify-between gap-3 border-t border-[var(--ios-hairline)] pt-4">
            {(canReview || selectedTask.assigneeId === currentUser.id) ? (
              <Button
                type="button"
                variant="destructive"
                shape="roundedRect"
                size="sm"
                disabled={savingEdit}
                onClick={handleDeleteTask}
              >
                <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                Pindah ke Sampah
              </Button>
            ) : (
              <div />
            )}

            <Button type="submit" variant="filled" shape="roundedRect" disabled={savingEdit}>
              {savedNotice
                ? "Tersimpan ✓"
                : savingEdit
                ? "Menyimpan..."
                : "Simpan Perubahan"}
            </Button>
          </div>
        )}
      </form>
    ) : (
      <div className="py-16 text-center text-[14px] text-[#6E6E73]">
        Pilih salah satu tugas di sebelah kiri untuk melihat detail dan menempel bukti Google Drive.
      </div>
    );

  return (
    <div className="space-y-5">
      <div className="apple-card p-4 sm:p-5">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex flex-wrap items-center gap-2.5">
            <SegmentedControl
              value={onlyMine ? "MINE" : "TEAM"}
              onChange={(val) => {
                if (val === "MINE") {
                  setOnlyMine(true);
                } else {
                  setOnlyMine(false);
                  setSelectedAssigneeId("SEMUA");
                }
              }}
              options={[
                { value: "TEAM", label: "Semua Tim" },
                { value: "MINE", label: "Tugas Saya" },
              ]}
            />

            <PopUpSelect
              ariaLabel="Pilih Sprint"
              value={selectedSprintId}
              onValueChange={setSelectedSprintId}
              shape="capsule"
              variant="gray"
              options={[
                { value: "ALL", label: "Semua Pekan" },
                ...sprints.map((sp) => ({ value: sp.id, label: sp.title })),
              ]}
            />

            {!onlyMine && (
              <PopUpSelect
                ariaLabel="Filter Anggota"
                value={selectedAssigneeId}
                onValueChange={setSelectedAssigneeId}
                shape="capsule"
                variant="gray"
                options={[
                  { value: "SEMUA", label: "Semua Co-Founder" },
                  ...members.map((m) => ({
                    value: m.id,
                    label: `${m.name} (${m.division})`,
                  })),
                ]}
              />
            )}

            <PopUpSelect
              ariaLabel="Filter Divisi"
              value={selectedDivision}
              onValueChange={setSelectedDivision}
              shape="capsule"
              variant="gray"
              options={[
                { value: "SEMUA", label: "Semua Divisi" },
                ...DIVISIONS.map((div) => ({
                  value: div,
                  label: `Divisi ${div}`,
                })),
              ]}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5 xl:justify-end">
            <SegmentedControl
              value={viewMode}
              onChange={setViewMode}
              options={[
                {
                  value: "SPLIT",
                  label: "Split Screen",
                  icon: <Columns3 className="h-3.5 w-3.5" strokeWidth={1.75} />,
                },
                {
                  value: "KANBAN",
                  label: "Papan",
                  icon: <LayoutGrid className="h-3.5 w-3.5" strokeWidth={1.75} />,
                },
                {
                  value: "LIST",
                  label: "Daftar",
                  icon: <List className="h-3.5 w-3.5" strokeWidth={1.75} />,
                },
              ]}
            />

            <Button data-fab-action="" data-fab-label="Tugas Baru" type="button" variant="filled" shape="capsule" onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" strokeWidth={1.75} />
              Tugas Baru
            </Button>
          </div>
        </div>
      </div>

      {/* Bantuan Kontekstual saat Papan Tugas masih kosong */}
      {tasks.length === 0 ? (
        <ContextualEmptyGuide
          icon={<FolderCheck className="h-5 w-5" strokeWidth={1.75} />}
          badgeLabel="Panduan Kontekstual · Papan Tugas"
          title="Papan Tugas Masih Kosong"
          description="Catat rencana kerja mingguan tiap Co-Founder agar progres divisi dapat dipantau lewat Split Screen, Papan Kanban, maupun Daftar."
          steps={[
            "Klik Tugas Baru dan tentukan PIC Co-Founder serta tenggat",
            "Kerjakan tugas lalu tempel Link Google Drive yang sudah dibuka",
            "Ubah status ke Menunggu Cek agar PIC/Operasional dapat meninjau",
          ]}
          actionLabel="Buat Tugas Pertama"
          onAction={() => setCreateOpen(true)}
        />
      ) : (
        <>
          {/* Mode 1: Split Screen (Default Desktop) */}
      {viewMode === "SPLIT" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="apple-card overflow-hidden lg:col-span-6">
            <div className="border-b border-black/[0.06] bg-[#FAFAFB] px-5 py-3.5 flex items-center justify-between">
              <p className="font-heading text-[14px] font-semibold text-[#1D1D1F]">
                Daftar Tugas ({filteredTasks.length})
              </p>
              <span className="text-[12px] text-[#6E6E73]">
                Klik baris untuk inspeksi cepat
              </span>
            </div>

            {filteredTasks.length === 0 ? (
              <div className="px-5 py-12 text-center text-[14px] text-[#6E6E73]">
                Tidak ada tugas yang sesuai filter saat ini.
              </div>
            ) : (
              <div className="divide-y divide-black/[0.06] max-h-[640px] overflow-y-auto">
                {filteredTasks.map((task) => {
                  const meta = TASK_STATUS_META[task.status];
                  const isActive = selectedTask?.id === task.id;
                  const hasDrive = isValidHttpUrl(task.driveLink);

                  return (
                    <button
                      key={task.id}
                      type="button"
                      onClick={() => openTask(task)}
                      className={cn(
                        "w-full px-5 py-4 text-left transition-colors hover:bg-[#FAFAFB]",
                        isActive && "bg-[#EEF5F2]/60"
                      )}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <p className="font-heading text-[14.5px] font-semibold leading-snug text-[#1D1D1F] line-clamp-2">
                          {task.title}
                        </p>
                        <Badge
                          pop={poppedTaskId === task.id}
                          className={cn("shrink-0", meta.badgeClass)}
                        >
                          {meta.label}
                        </Badge>
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[12.5px]">
                        <div className="flex items-center gap-2">
                          <UserAvatar
                            name={task.assignee.name}
                            avatarColor={task.assignee.avatarColor}
                            size="sm"
                          />
                          <span className="font-medium text-[#1D1D1F]">
                            {task.assignee.name}
                          </span>
                          <span className="text-[#6E6E73]">· {task.assignee.division}</span>
                        </div>

                        <div className="flex items-center gap-2.5 shrink-0">
                          <span
                            className={cn(
                              "whitespace-nowrap shrink-0 rounded-[8px] px-2.5 py-1 text-[11.5px] font-semibold",
                              hasDrive
                                ? "bg-[#0F4C3A]/[0.1] text-[#0F4C3A]"
                                : "bg-[#767680]/[0.1] text-[#6E6E73]"
                            )}
                          >
                            {hasDrive ? "Drive ✓" : "Belum ada bukti"}
                          </span>
                          <span className="text-[12px] text-[#6E6E73] tabular-nums">
                            {formatTanggalSingkat(task.dueDate)}
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="apple-card hidden p-6 lg:block lg:col-span-6">
            {InspectorForm("split-inspector-form")}
          </div>
        </div>
      )}

      {/* Mode 2: Papan (Kanban 4 Kolom — maksimal 4 elemen bersih per kartu) */}
      {viewMode === "KANBAN" && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {STATUS_COLUMNS.map((status) => {
            const meta = TASK_STATUS_META[status];
            const columnTasks = filteredTasks.filter((t) => t.status === status);
            return (
              <div
                key={status}
                className="flex flex-col rounded-[18px] border border-black/[0.06] bg-white p-3.5 shadow-apple"
              >
                <div className="mb-3 flex items-center justify-between px-1">
                  <div className="flex items-center gap-2">
                    <span className={cn("h-2 w-2 rounded-full", meta.dotClass)} />
                    <h3 className="font-heading text-[14px] font-semibold text-[#1D1D1F]">
                      {meta.label}
                    </h3>
                  </div>
                  <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-[#767680]/[0.11] px-2 text-[12px] font-semibold text-[#3A3A3C] tabular-nums">
                    {columnTasks.length}
                  </span>
                </div>

                <div className="space-y-2.5">
                  {columnTasks.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-black/[0.08] px-3 py-6 text-center text-[13px] text-[#6E6E73]">
                      Belum ada tugas
                    </div>
                  ) : (
                    columnTasks.map((task) => {
                      const hasDrive = isValidHttpUrl(task.driveLink);
                      return (
                        <button
                          key={task.id}
                          type="button"
                          onClick={() => openTask(task, true)}
                          className="w-full rounded-[14px] bg-[#F5F5F7]/75 p-3.5 text-left transition-all hover:bg-[#0F4C3A]/[0.06] active:scale-[0.985]"
                        >
                          {/* 1. Judul maks 2 baris */}
                          <p className="font-heading text-[14px] font-semibold leading-snug text-[#1D1D1F] line-clamp-2">
                            {task.title}
                          </p>

                          {/* 2 & 3. Avatar + Nama & Tenggat */}
                          <div className="mt-3 flex items-center justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-2">
                              <UserAvatar
                                name={task.assignee.name}
                                avatarColor={task.assignee.avatarColor}
                                size="sm"
                              />
                              <span className="truncate text-[12.5px] font-medium text-[#1D1D1F]">
                                {task.assignee.name}
                              </span>
                            </div>
                            <span className="inline-flex shrink-0 items-center gap-1 text-[11.5px] text-[#6E6E73] tabular-nums">
                              <Calendar className="h-3 w-3" strokeWidth={1.75} />
                              {formatTanggalSingkat(task.dueDate)}
                            </span>
                          </div>

                          {/* 4. Chip bukti Drive */}
                          <div className="mt-2.5">
                            <span
                              className={cn(
                                "inline-flex shrink-0 items-center whitespace-nowrap rounded-[8px] px-2.5 py-1 text-[11.5px] font-semibold",
                                hasDrive
                                  ? "bg-[#0F4C3A]/[0.1] text-[#0F4C3A]"
                                  : "bg-[#767680]/[0.1] text-[#6E6E73]"
                              )}
                            >
                              {hasDrive ? "Drive ✓" : "Belum ada bukti"}
                            </span>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Mode 3: Daftar (Borderless Table) */}
      {viewMode === "LIST" && (
        <>
        <ul className="divide-y divide-[#0F4C3A]/[0.06] overflow-hidden rounded-2xl border border-[#0F4C3A]/10 bg-white md:hidden" data-task-mobile="">
          {filteredTasks.length === 0 ? (
            <li className="px-4 py-10 text-center text-[13px] text-[#64748B]">Tidak ada tugas yang sesuai filter.</li>
          ) : (
            filteredTasks.map((task) => {
              const meta = TASK_STATUS_META[task.status];
              return (
                <li key={task.id}>
                  <button type="button" className={M_ROW} onClick={() => openTask(task, true)} data-task-card={task.id}>
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 text-[14px] font-semibold leading-snug text-[#0F172A]">{task.title}</span>
                      <span className="mt-0.5 block truncate text-xs tabular-nums text-[#64748B]">
                        {task.assignee.name} · tenggat {formatTanggalSingkat(task.dueDate)}
                        {isValidHttpUrl(task.driveLink) ? " · Drive ✓" : ""}
                      </span>
                    </span>
                    <Badge pop={poppedTaskId === task.id} className={cn("shrink-0 whitespace-nowrap", meta.badgeClass)}>{meta.label}</Badge>
                    <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-slate-400" />
                  </button>
                </li>
              );
            })
          )}
        </ul>
        <div className="apple-card hidden overflow-hidden md:block">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-black/[0.06] bg-[#FAFAFB] text-[12px] font-semibold uppercase tracking-wider text-[#6E6E73]">
                  <th className="px-5 py-3.5">Judul Tugas</th>
                  <th className="px-4 py-3.5">Penanggung Jawab</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5">Tenggat</th>
                  <th className="px-4 py-3.5">Bukti Drive</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.06] text-[14px]">
                {filteredTasks.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-5 py-10 text-center text-[#6E6E73]">
                      Tidak ada tugas yang sesuai filter.
                    </td>
                  </tr>
                ) : (
                  filteredTasks.map((task) => {
                    const meta = TASK_STATUS_META[task.status];
                    const hasDrive = isValidHttpUrl(task.driveLink);
                    return (
                      <tr
                        key={task.id}
                        onClick={() => openTask(task, true)}
                        className="h-14 cursor-pointer transition-colors hover:bg-[#FAFAFB]"
                      >
                        <td className="px-5 py-3.5">
                          <p className="font-medium text-[#1D1D1F]">{task.title}</p>
                          <p className="text-[12px] text-[#6E6E73]">{task.sprint.title}</p>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-2.5">
                            <UserAvatar
                              name={task.assignee.name}
                              avatarColor={task.assignee.avatarColor}
                              size="sm"
                            />
                            <div>
                              <p className="text-[13.5px] font-medium text-[#1D1D1F]">
                                {task.assignee.name}
                              </p>
                              <p className="text-[11.5px] text-[#6E6E73]">
                                {task.assignee.division}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <Badge pop={poppedTaskId === task.id} className={meta.badgeClass}>
                            {meta.label}
                          </Badge>
                        </td>
                        <td className="px-4 py-3.5 text-[13px] text-[#6E6E73] tabular-nums">
                          {formatTanggalSingkat(task.dueDate)}
                        </td>
                        <td className="px-4 py-3.5">
                          {hasDrive ? (
                            <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-[8px] bg-[#0F4C3A]/[0.1] px-2.5 py-1 text-[11.5px] font-semibold text-[#0F4C3A]">
                              <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                              Drive ✓
                            </span>
                          ) : (
                            <span className="whitespace-nowrap text-[12.5px] text-[#6E6E73]">
                              Belum ada bukti
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
        </>
      )}
        </>
      )}

      {/* Slide-Over Detail & Edit Tugas (untuk Mode Papan, Daftar, dan Mobile) */}
      <SlideOverSheet
        open={sheetOpen && Boolean(selectedTask)}
        onOpenChange={setSheetOpen}
        title={selectedTask?.title ?? "Detail Tugas"}
        subtitle={
          selectedTask
            ? `${selectedTask.sprint.title} · Divisi ${selectedTask.assignee.division}`
            : undefined
        }
        footer={
          selectedTask && (
            <div className="flex items-center justify-between gap-3">
              {(canReview || selectedTask.assigneeId === currentUser.id) ? (
                <Button
                  type="button"
                  variant="destructive"
                  shape="roundedRect"
                  size="sm"
                  disabled={savingEdit}
                  onClick={handleDeleteTask}
                >
                  <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                  Hapus
                </Button>
              ) : (
                <div />
              )}
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="plain"
                  shape="roundedRect"
                  onClick={() => setSheetOpen(false)}
                >
                  Batal
                </Button>
                <Button type="submit" variant="filled" shape="roundedRect" form="sheet-task-form" disabled={savingEdit}>
                  {savingEdit ? "Menyimpan..." : "Simpan Perubahan"}
                </Button>
              </div>
            </div>
          )
        }
      >
        {InspectorForm("sheet-task-form")}
      </SlideOverSheet>

      {/* Modal Tugas Baru */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Buat Tugas Baru</DialogTitle>
            <DialogDescription>
              Tambahkan pekerjaan baru ke papan sprint pekan ini.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateTask} className="space-y-4">
            {createError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[13px] text-rose-700">
                {createError}
              </div>
            )}

            <div>
              <Label htmlFor="newTaskTitle">Judul Tugas</Label>
              <Input
                id="newTaskTitle"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Contoh: Desain banner promosi Ramadhan"
              />
            </div>

            <div>
              <Label htmlFor="newTaskDesc">Deskripsi Singkat</Label>
              <Textarea
                id="newTaskDesc"
                required
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                placeholder="Jelaskan hasil akhir yang diharapkan..."
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <Label>Sprint Mingguan</Label>
                <PopUpSelect
                  ariaLabel="Sprint Mingguan"
                  value={newSprintId}
                  onValueChange={setNewSprintId}
                  shape="roundedRect"
                  variant="field"
                  options={sprints.map((s) => ({ value: s.id, label: s.title }))}
                />
              </div>
              <div>
                <Label>Penanggung Jawab</Label>
                <PopUpSelect
                  ariaLabel="Penanggung Jawab"
                  value={newAssigneeId}
                  onValueChange={setNewAssigneeId}
                  shape="roundedRect"
                  variant="field"
                  options={members.map((m) => ({
                    value: m.id,
                    label: `${m.name} (${m.division})`,
                  }))}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="newTaskDue">Tenggat Waktu</Label>
                <Input
                  id="newTaskDue"
                  type="date"
                  required
                  value={newDueDate}
                  onChange={(e) => setNewDueDate(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="newTaskDrive">Link Google Drive (Opsional)</Label>
                <Input
                  id="newTaskDrive"
                  type="url"
                  value={newDriveLink}
                  onChange={(e) => setNewDriveLink(e.target.value)}
                  placeholder="https://drive.google.com/..."
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="plain"
                shape="roundedRect"
                onClick={() => setCreateOpen(false)}
              >
                Batal
              </Button>
              <Button type="submit" variant="filled" shape="roundedRect" disabled={creating}>
                {creating ? "Menyimpan..." : "Simpan Tugas"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
