"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Columns3,
  ExternalLink,
  FolderCheck,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  Trash2,
  Users,
} from "lucide-react";
import { Role, TaskStatus } from "@prisma/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PopUpSelect } from "@/components/ui/popup-select";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { SlideOverSheet } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Chip, ChipRow, M_ROW, MobilePrimaryButton, MobileSheet, useIsMobile } from "@/components/shared/mobile-sheet";
import { TaskCreateDialog } from "@/components/tugas/task-create-dialog";
import { TaskShareActionButton, TaskShareIconButton, useTaskShare } from "@/components/tugas/task-share";
import { announceTaskCreated } from "@/components/tugas/task-created-toast";
import {
  AllTeamBadge,
  AllTeamInfoPill,
  AssignScopeControl,
  MOBILE_TEXT,
  SprintWeekPicker,
  WEEK_AUTO_HINT,
  useSprintWeekSync,
  type AssignScope,
} from "@/components/tugas/task-fields";
import {
  SPRINT_WEEKS,
  getSprintWeekFromDate,
  monthKey,
  monthLabel,
  parseSprintTitle,
  taskSprintSlot,
  todayParts,
  type SprintWeek,
} from "@/lib/sprint-week";
import {
  ContextualEmptyGuide,
  ContextualTipBanner,
} from "@/components/shared/contextual-guide";
import { notifyWorkspaceMutation } from "@/components/shared/auto-live-sync";
import { DIVISIONS, TASK_STATUS_META } from "@/lib/constants";
import { cn, formatTanggalSingkat, isValidHttpUrl } from "@/lib/utils";
import { updateTaskSchema } from "@/lib/validators";

export interface TaskItem {
  id: string;
  sprintId: string;
  assigneeId: string | null;
  assignScope: string;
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
  } | null;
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

type ScopeFilter = "TEAM" | "MINE" | "ALL_TEAM";
const SCOPE_FILTERS: Array<{ value: ScopeFilter; label: string }> = [
  { value: "TEAM", label: "Semua" },
  { value: "MINE", label: "Tugas Saya" },
  { value: "ALL_TEAM", label: "Seluruh Tim" },
];

const isAllTeam = (t: Pick<TaskItem, "assignScope">) => t.assignScope === "ALL_TEAM";
const weekOfTask = (t: TaskItem): SprintWeek => taskSprintSlot(t)?.week ?? getSprintWeekFromDate(t.dueDate.slice(0, 10));

/** Penanggung jawab ringkas: badge Seluruh Tim, atau avatar + nama anggota. */
function AssigneeInline({ task, showDivision = false }: { task: TaskItem; showDivision?: boolean }) {
  if (isAllTeam(task) || !task.assignee) return <AllTeamBadge />;
  return (
    <div className="flex min-w-0 items-center gap-2">
      <UserAvatar name={task.assignee.name} avatarColor={task.assignee.avatarColor} size="sm" />
      <span className="truncate font-medium text-[#1D1D1F]">{task.assignee.name}</span>
      {showDivision && <span className="shrink-0 text-[#6E6E73]">· {task.assignee.division}</span>}
    </div>
  );
}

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
  const today = todayParts();
  const [selectedMonth, setSelectedMonth] = useState<string>(monthKey(today.year, today.month0));
  const [selectedWeek, setSelectedWeek] = useState<SprintWeek | "ALL">("ALL");
  const [selectedDivision, setSelectedDivision] = useState<string>("SEMUA");
  const [selectedAssigneeId, setSelectedAssigneeId] = useState<string>(
    initialAssigneeId || "SEMUA"
  );
  const [scopeFilter, setScopeFilter] = useState<ScopeFilter>(initialMine ? "MINE" : "TEAM");
  const onlyMine = scopeFilter === "MINE";
  const mobile = useIsMobile();
  const [viewMode, setViewMode] = useState<"SPLIT" | "KANBAN" | "LIST">("SPLIT");
  // Bagikan ke Grup WhatsApp: semua anggota yang login bisa membagikan tugas yang mereka lihat.
  const { share: shareTask, dialog: shareDialog } = useTaskShare();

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
  const [editScope, setEditScope] = useState<AssignScope>(
    initialSelected && isAllTeam(initialSelected) ? "ALL_TEAM" : "INDIVIDUAL"
  );
  const editSync = useSprintWeekSync(
    initialSelected?.dueDate.slice(0, 10) ?? "",
    initialSelected ? weekOfTask(initialSelected) : undefined
  );
  const { reset: resetEditSync } = editSync;
  const [driveError, setDriveError] = useState<string | null>(null);
  const [shakeDrive, setShakeDrive] = useState(false);
  const [poppedTaskId, setPoppedTaskId] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [sheetError, setSheetError] = useState<string | null>(null);

  // Create modal state
  const [createOpen, setCreateOpen] = useState(initialCreateOpen);
  const [composerEditOpen, setComposerEditOpen] = useState(false);

  const canReview =
    currentUser.role === Role.SUPER_ADMIN || currentUser.role === Role.OPS_ADMIN;
  const canAllTeam = currentUser.role === Role.SUPER_ADMIN;
  /** Judul & deskripsi: penanggung jawab, CEO, atau COO (sama dengan hak di API). */
  const canEditContent = (t: TaskItem) => canReview || t.assigneeId === currentUser.id;

  // Pilihan bulan untuk filter Pekan: bulan berjalan + bulan yang punya sprint/tugas.
  const monthOptions = useMemo(() => {
    const keys = new Map<string, string>([[monthKey(today.year, today.month0), monthLabel(today.year, today.month0)]]);
    for (const t of tasks) {
      const slot = taskSprintSlot(t);
      if (slot) keys.set(monthKey(slot.year, slot.month0), monthLabel(slot.year, slot.month0));
    }
    for (const sp of sprints) {
      const slot = parseSprintTitle(sp.title);
      if (slot) keys.set(monthKey(slot.year, slot.month0), monthLabel(slot.year, slot.month0));
    }
    return [...keys.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([value, label]) => ({ value, label }));
  }, [tasks, sprints, today.year, today.month0]);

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
      setEditAssigneeId(selectedTask.assigneeId ?? currentUser.id);
      setEditScope(isAllTeam(selectedTask) ? "ALL_TEAM" : "INDIVIDUAL");
      resetEditSync(selectedTask.dueDate.slice(0, 10), weekOfTask(selectedTask));
      setDriveError(null);
      setSheetError(null);
      setShakeDrive(false);
      setSavedNotice(false);
    }
  }, [selectedTask, currentUser.id, resetEditSync]);

  const filteredTasks = useMemo(() => {
    return tasks.filter((task) => {
      const shared = isAllTeam(task);
      if (selectedMonth !== "ALL" || selectedWeek !== "ALL") {
        const slot = taskSprintSlot(task);
        if (selectedMonth !== "ALL" && (!slot || monthKey(slot.year, slot.month0) !== selectedMonth)) return false;
        if (selectedWeek !== "ALL" && slot?.week !== selectedWeek) return false;
      }
      // Tugas Seluruh Tim milik semua divisi & semua anggota, jadi tetap tampil di filter per orang.
      if (scopeFilter === "ALL_TEAM" && !shared) return false;
      if (!shared && selectedDivision !== "SEMUA" && task.assignee?.division !== selectedDivision)
        return false;
      if (onlyMine && !shared && task.assigneeId !== currentUser.id) return false;
      if (scopeFilter === "TEAM" && selectedAssigneeId !== "SEMUA" && !shared && task.assigneeId !== selectedAssigneeId)
        return false;
      return true;
    });
  }, [tasks, selectedMonth, selectedWeek, scopeFilter, selectedDivision, onlyMine, selectedAssigneeId, currentUser.id]);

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

    const wasShared = isAllTeam(selectedTask);
    const nextShared = canAllTeam ? editScope === "ALL_TEAM" : wasShared;
    // Non-Super Admin tidak mengirim perubahan penanggung jawab untuk tugas Seluruh Tim.
    const assignment = canAllTeam
      ? nextShared
        ? { assignScope: "ALL_TEAM" as const }
        : { assignScope: "INDIVIDUAL" as const, assigneeId: editAssigneeId }
      : wasShared
      ? {}
      : { assigneeId: editAssigneeId };
    const payload = {
      status: editStatus,
      driveLink: editDriveLink.trim() || null,
      ...assignment,
      dueDate: editSync.dueDate,
      ...(editSync.touched ? { sprintWeek: editSync.week } : {}),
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

  function changeScope(next: ScopeFilter) {
    setScopeFilter(next);
    if (next !== "TEAM") setSelectedAssigneeId("SEMUA");
  }

  function handleComposerSaved(updated: TaskItem) {
    setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
    setSelectedTask(updated);
    setComposerEditOpen(false);
    setPoppedTaskId(updated.id);
    setSavedNotice(true);
    setTimeout(() => {
      setPoppedTaskId(null);
      setSavedNotice(false);
    }, 1500);
    notifyWorkspaceMutation();
    router.refresh();
  }

  function handleCreated(task: TaskItem) {
    setTasks((prev) => [task, ...prev.filter((t) => t.id !== task.id)]);
    setSelectedTask(task);
    setCreateOpen(false);
    announceTaskCreated(task);
    notifyWorkspaceMutation();
    router.refresh();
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
          <h3 className="mt-3 break-words font-heading text-[17px] font-semibold leading-snug text-[#1D1D1F]">
            {selectedTask.title}
          </h3>
          <p className="mt-1.5 whitespace-pre-line break-words text-[14px] leading-relaxed text-[#475569]" data-task-detail-desc="">
            {selectedTask.description}
          </p>
          {canEditContent(selectedTask) && (
            <button
              type="button"
              onClick={() => setComposerEditOpen(true)}
              className="mt-3 inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-2xl border border-[#0F4C3A]/15 bg-white px-4 text-[13px] font-semibold text-[#0F4C3A] transition hover:bg-[#F2F7F5] active:scale-[0.98] md:h-9 md:w-auto md:rounded-xl"
              data-task-edit-content=""
            >
              <Pencil className="h-3.5 w-3.5" strokeWidth={2} />
              Edit Judul &amp; Deskripsi
            </button>
          )}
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
              MOBILE_TEXT,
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

        <div className="space-y-2">
          <Label>Penanggung Jawab</Label>
          {canAllTeam && <AssignScopeControl value={editScope} onChange={setEditScope} />}
          {(canAllTeam ? editScope === "ALL_TEAM" : isAllTeam(selectedTask)) ? (
            <AllTeamInfoPill />
          ) : (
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
          )}
        </div>

        <div>
          <Label htmlFor={`${formId}-due`}>Tanggal Tenggat</Label>
          <Input
            id={`${formId}-due`}
            type="date"
            value={editSync.dueDate}
            onChange={(e) => editSync.setDueDate(e.target.value)}
            className={MOBILE_TEXT}
            data-task-due=""
          />
        </div>

        <div>
          <Label>Pekan Sprint</Label>
          <SprintWeekPicker value={editSync.week} onChange={editSync.setWeek} dueYmd={editSync.dueDate} name={formId} />
          <p className="mt-1.5 text-[12px] text-[#6E6E73]">{WEEK_AUTO_HINT}</p>
        </div>

        <div>
          <Label htmlFor={`${formId}-review`}>
            Catatan Peninjauan {canReview ? "(PIC / Manajemen)" : "(Hanya baca)"}
          </Label>
          <Textarea
            id={`${formId}-review`}
            value={editReviewNote}
            disabled={!canReview}
            className={MOBILE_TEXT}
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

            <div className="flex items-center gap-2">
            <TaskShareActionButton onShare={() => shareTask(selectedTask)} />
            <Button type="submit" variant="filled" shape="roundedRect" disabled={savingEdit}>
              {savedNotice
                ? "Tersimpan ✓"
                : savingEdit
                ? "Menyimpan..."
                : "Simpan Perubahan"}
            </Button>
            </div>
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
      <div className="apple-card p-4 sm:p-5" data-task-filters="">
        {/* HP: chip cakupan & pekan yang bisa digeser horizontal */}
        <div className="mb-3 space-y-2 md:hidden">
          <ChipRow label="Cakupan tugas">
            {SCOPE_FILTERS.map((f) => (
              <Chip key={f.value} active={scopeFilter === f.value} onClick={() => changeScope(f.value)}>
                {f.value === "ALL_TEAM" && <Users className="mr-1 h-3.5 w-3.5" strokeWidth={2} aria-hidden />}
                {f.label}
              </Chip>
            ))}
          </ChipRow>
          <ChipRow label="Pekan Sprint">
            <Chip active={selectedWeek === "ALL"} onClick={() => setSelectedWeek("ALL")}>Semua Pekan</Chip>
            {SPRINT_WEEKS.map((w) => (
              <Chip key={w} active={selectedWeek === w} onClick={() => setSelectedWeek(w)}>
                Pekan {w}
              </Chip>
            ))}
          </ChipRow>
        </div>
        {/* HP (< 768px): semua kontrol menumpuk selebar kartu; md+ kembali ke toolbar horizontal semula */}
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex min-w-0 flex-col gap-3 md:flex-row md:flex-wrap md:items-center md:gap-2.5" data-task-filter-stack="">
            <SegmentedControl
              className="hidden md:inline-flex"
              value={scopeFilter}
              onChange={changeScope}
              options={SCOPE_FILTERS}
            />

            <PopUpSelect
              ariaLabel="Pilih Bulan Sprint"
              value={selectedMonth}
              onValueChange={setSelectedMonth}
              shape="capsule"
              variant="gray"
              className="h-11 w-full px-4 sm:h-11 md:h-9 md:w-auto md:px-3.5 dark:bg-white/10 dark:text-emerald-50"
              options={[{ value: "ALL", label: "Semua Bulan" }, ...monthOptions]}
            />

            <SegmentedControl
              className="hidden md:inline-flex"
              value={selectedWeek === "ALL" ? "ALL" : String(selectedWeek)}
              onChange={(v) => setSelectedWeek(v === "ALL" ? "ALL" : (Number(v) as SprintWeek))}
              options={[
                { value: "ALL", label: "Semua Pekan" },
                ...SPRINT_WEEKS.map((w) => ({ value: String(w), label: `Pekan ${w}` })),
              ]}
            />

            {scopeFilter === "TEAM" && (
              <PopUpSelect
                ariaLabel="Filter Anggota"
                value={selectedAssigneeId}
                onValueChange={setSelectedAssigneeId}
                shape="capsule"
                variant="gray"
                className="h-11 w-full px-4 sm:h-11 md:h-9 md:w-auto md:px-3.5 dark:bg-white/10 dark:text-emerald-50"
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
              className="h-11 w-full px-4 sm:h-11 md:h-9 md:w-auto md:px-3.5 dark:bg-white/10 dark:text-emerald-50"
              options={[
                { value: "SEMUA", label: "Semua Divisi" },
                ...DIVISIONS.map((div) => ({
                  value: div,
                  label: `Divisi ${div}`,
                })),
              ]}
            />
          </div>

          <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-center md:justify-between md:gap-2.5 xl:shrink-0 xl:justify-end">
            <SegmentedControl
              className="w-full flex-nowrap md:w-auto dark:bg-white/10"
              itemClassName="min-w-0 flex-1 justify-center whitespace-nowrap px-2 text-xs sm:text-sm md:flex-none md:px-3.5 md:text-[13px]"
              value={viewMode}
              onChange={setViewMode}
              options={[
                {
                  value: "SPLIT",
                  label: "Split Screen",
                  shortLabel: "Split",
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

            <Button
              data-fab-action=""
              data-fab-label="Tugas Baru"
              data-task-new=""
              type="button"
              variant="filled"
              shape="capsule"
              onClick={() => setCreateOpen(true)}
              className="h-11 w-full justify-center gap-2 px-5 font-semibold max-md:hover:bg-[#15634D] sm:h-11 md:h-10 md:w-auto"
            >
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
                    <div key={task.id} className="relative" data-task-row={task.id}>
                    <button
                      type="button"
                      onClick={() => openTask(task)}
                      className={cn(
                        "w-full px-5 py-4 text-left transition-colors hover:bg-[#FAFAFB]",
                        isActive && "bg-[#EEF5F2]/60"
                      )}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-heading text-[14.5px] font-semibold leading-snug text-[#1D1D1F] line-clamp-2">
                            {task.title}
                          </p>
                          <p className="mt-1 line-clamp-2 whitespace-pre-line break-words text-[12.5px] leading-relaxed text-[#6E6E73]" data-task-card-desc="">
                            {task.description}
                          </p>
                        </div>
                        <Badge
                          pop={poppedTaskId === task.id}
                          className={cn("shrink-0", meta.badgeClass)}
                        >
                          {meta.label}
                        </Badge>
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 pr-11 text-[12.5px]">
                        <AssigneeInline task={task} showDivision />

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
                    {/* Saudara tombol kartu (bukan di dalamnya) agar tidak ada tombol bersarang */}
                    <TaskShareIconButton taskTitle={task.title} onShare={() => shareTask(task)} className="absolute bottom-2.5 right-3" />
                    </div>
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
                        <div key={task.id} className="relative" data-task-row={task.id}>
                        <button
                          type="button"
                          onClick={() => openTask(task, true)}
                          className="w-full rounded-[14px] bg-[#F5F5F7]/75 p-3.5 text-left transition-all hover:bg-[#0F4C3A]/[0.06] active:scale-[0.985]"
                        >
                          {/* 1. Judul maks 2 baris */}
                          <p className="pr-9 font-heading text-[14px] font-semibold leading-snug text-[#1D1D1F] line-clamp-2">
                            {task.title}
                          </p>
                          <p className="mt-1 line-clamp-3 whitespace-pre-line break-words text-[12.5px] leading-relaxed text-[#6E6E73]" data-task-card-desc="">
                            {task.description}
                          </p>

                          {/* 2 & 3. Avatar + Nama & Tenggat */}
                          <div className="mt-3 flex items-center justify-between gap-2">
                            <div className="min-w-0 text-[12.5px]">
                              <AssigneeInline task={task} />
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
                        <TaskShareIconButton taskTitle={task.title} onShare={() => shareTask(task)} className="absolute right-1.5 top-1.5" />
                        </div>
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
                <li key={task.id} className="flex items-center pr-1.5" data-task-row={task.id}>
                  <button type="button" className={cn(M_ROW, "min-w-0 flex-1 pr-1")} onClick={() => openTask(task, true)} data-task-card={task.id}>
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 text-[14px] font-semibold leading-snug text-[#0F172A]">{task.title}</span>
                      <span className="mt-1 flex min-w-0 items-center gap-1.5 text-xs tabular-nums text-[#64748B]">
                        {isAllTeam(task) && <AllTeamBadge />}
                        <span className="truncate">
                          {isAllTeam(task) ? "" : `${task.assignee?.name ?? "-"} · `}tenggat {formatTanggalSingkat(task.dueDate)}
                          {isValidHttpUrl(task.driveLink) ? " · Drive ✓" : ""}
                        </span>
                      </span>
                    </span>
                    <Badge pop={poppedTaskId === task.id} className={cn("shrink-0 whitespace-nowrap", meta.badgeClass)}>{meta.label}</Badge>
                  </button>
                  <TaskShareIconButton taskTitle={task.title} onShare={() => shareTask(task)} />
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
                  <th className="w-14 px-2 py-3.5"><span className="sr-only">Bagikan</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.06] text-[14px]">
                {filteredTasks.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-10 text-center text-[#6E6E73]">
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
                          {isAllTeam(task) || !task.assignee ? (
                            <AllTeamBadge />
                          ) : (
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
                          )}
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
                        <td className="px-2 py-2">
                          <TaskShareIconButton taskTitle={task.title} onShare={() => shareTask(task)} />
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
      {mobile ? (
        <MobileSheet
          open={sheetOpen && Boolean(selectedTask)}
          onOpenChange={(v) => !savingEdit && setSheetOpen(v)}
          title={selectedTask?.title ?? "Detail Tugas"}
          description={
            selectedTask
              ? `${selectedTask.sprint.title} · ${selectedTask.assignee ? `Divisi ${selectedTask.assignee.division}` : "Seluruh Tim"}`
              : undefined
          }
          dataSheet="task-edit"
          footer={
            selectedTask && (
              <div className="flex items-center gap-2">
                {(canReview || selectedTask.assigneeId === currentUser.id) && (
                  <button
                    type="button"
                    aria-label="Pindah ke Sampah"
                    title="Pindah ke Sampah"
                    disabled={savingEdit}
                    onClick={handleDeleteTask}
                    className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-rose-200 bg-white text-rose-600 transition active:scale-95 disabled:opacity-50"
                  >
                    <Trash2 className="h-5 w-5" strokeWidth={1.8} />
                  </button>
                )}
                <TaskShareActionButton compact onShare={() => shareTask(selectedTask)} />
                <MobilePrimaryButton type="submit" form="sheet-task-form" disabled={savingEdit} className="min-h-[48px] flex-1" data-task-edit-submit="">
                  {savingEdit ? "Menyimpan..." : "Simpan Perubahan"}
                </MobilePrimaryButton>
              </div>
            )
          }
        >
          {InspectorForm("sheet-task-form")}
        </MobileSheet>
      ) : (
      <SlideOverSheet
        open={sheetOpen && Boolean(selectedTask)}
        onOpenChange={setSheetOpen}
        title={selectedTask?.title ?? "Detail Tugas"}
        subtitle={
          selectedTask
            ? `${selectedTask.sprint.title} · ${selectedTask.assignee ? `Divisi ${selectedTask.assignee.division}` : "Seluruh Tim"}`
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
                <TaskShareActionButton onShare={() => shareTask(selectedTask)} />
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
      )}

      <TaskCreateDialog<TaskItem>
        open={createOpen}
        onOpenChange={setCreateOpen}
        members={members}
        currentUser={currentUser}
        title="Buat Tugas Baru"
        description="Tambahkan pekerjaan baru ke papan sprint."
        onCreated={handleCreated}
      />
      <TaskCreateDialog<TaskItem>
        open={composerEditOpen && Boolean(selectedTask)}
        onOpenChange={setComposerEditOpen}
        members={members}
        currentUser={currentUser}
        editTask={
          selectedTask
            ? {
                id: selectedTask.id,
                title: selectedTask.title,
                description: selectedTask.description,
                assignScope: isAllTeam(selectedTask) ? "ALL_TEAM" : "INDIVIDUAL",
                assigneeId: selectedTask.assigneeId,
                dueDate: selectedTask.dueDate,
                driveLink: selectedTask.driveLink,
                week: weekOfTask(selectedTask),
              }
            : null
        }
        onSaved={handleComposerSaved}
      />
      {shareDialog}
    </div>
  );
}
