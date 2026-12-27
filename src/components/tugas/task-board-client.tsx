"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Columns3,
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
import { ExpandableTextarea } from "@/components/ui/expandable-textarea";
import { autoSubmitStatus, isAllTeamTask, isAwaitingReview, isMemberAwaitingReview, taskPermissions, teamProgress } from "@/lib/task-permissions";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Chip, ChipRow, M_ROW, MobilePrimaryButton, MobileSheet, useIsMobile } from "@/components/shared/mobile-sheet";
import { TaskCreateDialog } from "@/components/tugas/task-create-dialog";
import { TaskShareActionButton, TaskShareIconButton, useTaskShare } from "@/components/tugas/task-share";
import { announceTaskCreated } from "@/components/tugas/task-created-toast";
import {
  BLOCKED_BADGE,
  REVISION_BADGE,
  TaskAttachmentField,
  TaskCardIndicators,
  TaskEvidenceList,
  TaskLinksField,
  TaskReviewCard,
  EMPTY_LINK_DRAFT,
  attachSlotsFrom,
  newLinkId,
  type AttachSlot,
  type LinkDraft,
} from "@/components/tugas/task-submission";
import { MeetingPhotoLightbox } from "@/components/monev/meeting-photos";
import {
  EVIDENCE_REQUIRED,
  TASK_NOTE_MAX,
  commitLinkDraft,
  mergedLinks,
  primaryLink,
  readAttachments,
  wibDateTime,
  wibTime,
  type TaskLinkItem,
} from "@/lib/task-submission-shared";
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
} from "@/components/shared/contextual-guide";
import { notifyWorkspaceMutation } from "@/components/shared/auto-live-sync";
import { isTaskLate, lateDays, todayWibYmd } from "@/lib/task-deadline";
import { LateBadge } from "@/components/tugas/late-badge";
import { DIVISIONS, TASK_STATUS_META } from "@/lib/constants";
import { cn, formatTanggalSingkat } from "@/lib/utils";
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
  submissionNote?: string | null;
  submissionAttachments?: unknown;
  submissionLinks?: unknown;
  submittedAt?: string | null;
  submittedByName?: string | null;
  isBlocked?: boolean;
  reviewedByName?: string | null;
  reviewedAt?: string | null;
  createdById?: string | null;
  createdByName?: string | null;
  revisionRequestedAt?: string | null;
  /** Tugas Seluruh Tim: hasil & status pribadi tiap anggota. */
  memberSubmissions?: MemberSubmissionItem[];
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

export interface MemberSubmissionItem {
  id: string;
  userId: string;
  userName: string | null;
  status: TaskStatus;
  isBlocked: boolean;
  submissionNote: string | null;
  submissionAttachments: unknown;
  submissionLinks: unknown;
  driveLink: string | null;
  submittedAt: string | null;
  reviewNote: string | null;
  reviewedByName: string | null;
  reviewedAt: string | null;
  revisionRequestedAt: string | null;
}

/** Sumber progres yang diedit pengguna: tugas individu = tugas itu; Seluruh Tim = baris milik akun ini. */
type ProgressView = {
  status: TaskStatus;
  isBlocked: boolean;
  submissionNote: string | null;
  submissionAttachments: unknown;
  submissionLinks: unknown;
  driveLink: string | null;
  submittedAt: string | null;
  submittedByName: string | null;
  revisionRequestedAt: string | null;
};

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
  /** false = slot belum diklaim (belum login Google); tidak dihitung dalam progres Seluruh Tim. */
  claimed?: boolean;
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
  initialReview?: boolean;
  initialCreateOpen?: boolean;
}

const STATUS_COLUMNS: TaskStatus[] = [
  TaskStatus.TODO,
  TaskStatus.IN_PROGRESS,
  TaskStatus.IN_REVIEW,
  TaskStatus.DONE,
];

type ScopeFilter = "TEAM" | "MINE" | "ALL_TEAM" | "REVIEW" | "BLOCKED";
const SCOPE_FILTERS: Array<{ value: ScopeFilter; label: string }> = [
  { value: "TEAM", label: "Semua" },
  { value: "MINE", label: "Tugas Saya" },
  { value: "ALL_TEAM", label: "Seluruh Tim" },
  { value: "REVIEW", label: "Perlu Review" },
  { value: "BLOCKED", label: "Terkendala" },
];
/** Tab Fokus Kerja (desktop & HP): Semua | Tugas Saya | Seluruh Tim | Perlu Review; Terkendala jadi tombol filter terpisah. */
const DESKTOP_SCOPE_FILTERS = SCOPE_FILTERS.filter((f) => f.value !== "BLOCKED");
const MOBILE_SCOPE_FILTERS = DESKTOP_SCOPE_FILTERS;
/** Toolbar desktop: semua kontrol setinggi 36px (wadah h-9 = segmen h-7 + padding 4px). */
const TOOLBAR_SEG = "h-9 flex-nowrap p-1";
const TOOLBAR_SEG_ITEM = "h-7 min-h-0 sm:h-7 whitespace-nowrap px-2.5 text-xs md:text-[12.5px]";
/** Dropdown & tombol filter toolbar desktop: tinggi, padding, dan teks sama dengan segmen. */
const TOOLBAR_CTRL = "h-9 w-auto gap-1.5 px-3 text-[12.5px]";

/** Ringkasan bukti untuk kartu: jumlah lampiran & link (termasuk driveLink lama). */
const evidenceOf = (t: TaskItem) => {
  if (isAllTeamTask(t)) {
    const subs = t.memberSubmissions ?? [];
    const attachments = subs.reduce((n, m) => n + readAttachments(m.submissionAttachments).length, 0);
    const links = subs.reduce((n, m) => n + mergedLinks(m).length, 0);
    return { attachments, links, any: attachments + links > 0, note: subs.some((m) => !!m.submissionNote?.trim()) };
  }
  const attachments = readAttachments(t.submissionAttachments).length;
  const links = mergedLinks(t).length;
  return { attachments, links, any: attachments + links > 0, note: !!t.submissionNote?.trim() };
};

/** Progres tim di kartu: "X/N Selesai" + bar emerald + status pribadi akun yang login. */
function TeamProgressInline({ task, activeIds, meId, className }: { task: TaskItem; activeIds: string[]; meId: string; className?: string }) {
  const p = teamProgress(task.memberSubmissions ?? [], activeIds);
  const mine = task.memberSubmissions?.find((m) => m.userId === meId);
  const myStatus = mine?.status ?? TaskStatus.TODO;
  const pct = p.total ? Math.round((p.done / p.total) * 100) : 0;
  return (
    <span className={cn("flex min-w-0 flex-col gap-1.5", className)} data-team-progress={`${p.done}/${p.total}`}>
      <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] text-[#6E6E73]">
        <span className="font-semibold tabular-nums text-[#0F4C3A] dark:text-emerald-300">{p.done}/{p.total} Selesai</span>
        {p.review > 0 && <span className="tabular-nums">· {p.review} Menunggu Review</span>}
        {p.blocked > 0 && <span className="tabular-nums text-[#B45309]">· {p.blocked} Terkendala</span>}
      </span>
      <span className="block h-1.5 w-full max-w-[180px] overflow-hidden rounded-full bg-[#0F4C3A]/10" aria-hidden>
        <span className="block h-full rounded-full bg-[#0F4C3A] transition-[width] duration-500" style={{ width: `${pct}%` }} />
      </span>
      <span
        className={cn("inline-flex w-fit whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-semibold", TASK_STATUS_META[myStatus].badgeClass)}
        data-team-my-status={myStatus}
      >
        Status Anda: {TASK_STATUS_META[myStatus].label}
      </span>
    </span>
  );
}

const isAllTeam = (t: Pick<TaskItem, "assignScope" | "assigneeId">) => isAllTeamTask(t);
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

/** Zona 3 kartu Daftar Tugas: progres tugas Seluruh Tim (penuh lebar, tanpa ruang kosong di bawahnya). */
function TeamProgressBlock({ task, activeIds, meId, indicators }: { task: TaskItem; activeIds: string[]; meId: string; indicators?: React.ReactNode }) {
  const p = teamProgress(task.memberSubmissions ?? [], activeIds);
  const myStatus = task.memberSubmissions?.find((m) => m.userId === meId)?.status ?? TaskStatus.TODO;
  const pct = p.total ? Math.round((p.done / p.total) * 100) : 0;
  return (
    <div className="mt-3.5 w-full rounded-xl bg-[#F4F8F6] px-3.5 py-2.5 dark:bg-[#13241E]" data-team-progress={`${p.done}/${p.total}`}>
      <div className="mb-2 flex items-center justify-between gap-2 text-xs">
        <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[#4A5D56] dark:text-[#9DB0A8]">
          {indicators}
          <span className="font-semibold tabular-nums text-[#0F4C3A] dark:text-[#6EE7B7]">{p.done}/{p.total} Selesai</span>
          {p.review > 0 && <span className="tabular-nums">· {p.review} Menunggu Review</span>}
          {p.blocked > 0 && <span className="tabular-nums text-[#B45309] dark:text-[#FBBF24]">· {p.blocked} Terkendala</span>}
        </span>
        <span className="shrink-0 tabular-nums text-[#4A5D56] dark:text-[#9DB0A8]" data-team-progress-pct="">{pct}%</span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-[#DCE7E1] dark:bg-[#1F362E]" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={`Progres tim ${p.done} dari ${p.total} selesai`}>
        <div className="h-full rounded-full bg-[#0F4C3A] transition-all duration-300 dark:bg-[#10B981]" style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-2 text-[11.5px] leading-none text-[#4A5D56] dark:text-[#9DB0A8]">
        Status Anda:{" "}
        <span className="font-semibold text-[#111C18] dark:text-[#F1F5F3]" data-team-my-status={myStatus}>
          {TASK_STATUS_META[myStatus].label}
        </span>
      </p>
    </div>
  );
}

/**
 * Zona 2 kartu Daftar Tugas: pratinjau 3 baris. Tombol "Selengkapnya" hanya muncul bila deskripsi
 * panjang (>140 karakter) DAN benar-benar terpotong pada lebar kartu saat ini.
 */
function CardDescription({ text, expanded, onToggle }: { text: string; expanded: boolean; onToggle: () => void }) {
  const ref = React.useRef<HTMLParagraphElement>(null);
  const [clamped, setClamped] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const check = () => setClamped(el.scrollHeight > el.clientHeight + 1);
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, [text, expanded]);
  const showToggle = text.length > 140 && (expanded || clamped);
  return (
    <div className="min-w-0">
      <p
        ref={ref}
        className={cn(
          "mt-2 max-w-[75ch] whitespace-pre-line break-words text-sm leading-relaxed text-[#4A5D56] dark:text-[#9DB0A8]",
          !expanded && "line-clamp-3"
        )}
        data-task-card-desc=""
        data-expanded={expanded ? "true" : "false"}
      >
        {text}
      </p>
      {showToggle && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggle();
          }}
          aria-expanded={expanded}
          className="relative z-10 -my-1 -ml-1 inline-flex min-h-[44px] min-w-[44px] items-center rounded-lg px-1 text-[13px] font-semibold text-[#0F4C3A] transition hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/40 active:opacity-70 dark:text-[#6EE7B7]"
          data-task-desc-toggle=""
        >
          {expanded ? "Ringkas" : "Selengkapnya"}
        </button>
      )}
    </div>
  );
}

/** Zona 4 (kiri) untuk tugas Seluruh Tim: tumpukan avatar mini + jumlah anggota yang dihitung. */
function TeamOwnerInline({ members }: { members: TeamMemberOption[] }) {
  return (
    <div className="flex min-w-0 items-center gap-2.5" data-team-owner="">
      <span className="flex shrink-0 -space-x-2" aria-hidden>
        {members.slice(0, 3).map((m) => (
          <UserAvatar key={m.id} name={m.name} avatarColor={m.avatarColor} size="sm" className="ring-2 ring-white dark:ring-[#0F1D19]" />
        ))}
      </span>
      <span className="truncate text-sm font-medium text-[#111C18] dark:text-[#F1F5F3]" data-all-team-badge="">
        Tim KaryaKita ({members.length} Anggota)
      </span>
    </div>
  );
}


export function TaskBoardClient({
  initialTasks,
  sprints,
  members,
  currentUser,
  initialTaskId,
  initialAssigneeId,
  initialMine = false,
  initialReview = false,
  initialCreateOpen = false,
}: TaskBoardClientProps) {
  const router = useRouter();
  const [tasks, setTasks] = useState<TaskItem[]>(initialTasks);
  const today = todayParts();
  const todayYmd = todayWibYmd();
  const [selectedMonth, setSelectedMonth] = useState<string>(monthKey(today.year, today.month0));
  const [selectedWeek, setSelectedWeek] = useState<SprintWeek | "ALL">("ALL");
  const [selectedDivision, setSelectedDivision] = useState<string>("SEMUA");
  const [selectedAssigneeId, setSelectedAssigneeId] = useState<string>(
    initialAssigneeId || "SEMUA"
  );
  const [scopeFilter, setScopeFilter] = useState<ScopeFilter>(initialReview ? "REVIEW" : initialMine ? "MINE" : "TEAM");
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
  const [editReviewNote, setEditReviewNote] = useState(initialSelected?.reviewNote ?? "");
  const [editNote, setEditNote] = useState(initialSelected?.submissionNote ?? "");
  const [editSlots, setEditSlots] = useState<AttachSlot[]>(() => attachSlotsFrom(readAttachments(initialSelected?.submissionAttachments)));
  const [editLinks, setEditLinks] = useState<TaskLinkItem[]>(() => (initialSelected ? mergedLinks(initialSelected) : []));
  const editLinksState = editLinks;
  const [editBlocked, setEditBlocked] = useState(Boolean(initialSelected?.isBlocked));
  // Link yang masih diketik (belum "Tambah Link") — ikut tersimpan saat menyimpan.
  const [linkDraft, setLinkDraft] = useState<LinkDraft>(EMPTY_LINK_DRAFT);
  // Cara mengumpulkan bukti: unggah file/foto ATAU sertakan link (cukup salah satu).
  const [evidenceMode, setEvidenceMode] = useState<"file" | "link">(() =>
    initialSelected && !readAttachments(initialSelected.submissionAttachments).length && mergedLinks(initialSelected).length ? "link" : "file"
  );
  const [savingReview, setSavingReview] = useState(false);
  const [deciding, setDeciding] = useState<"APPROVE" | "REVISE" | null>(null);
  // Review per anggota (tugas Seluruh Tim)
  const [memberNotes, setMemberNotes] = useState<Record<string, string>>({});
  const [memberDeciding, setMemberDeciding] = useState<{ userId: string; action: "APPROVE" | "REVISE" } | null>(null);
  const [memberError, setMemberError] = useState<{ userId: string; message: string } | null>(null);
  // true jika pengguna memilih status sendiri; jika tidak, status maju otomatis saat hasil dikumpulkan.
  const [statusTouched, setStatusTouched] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<{ urls: string[]; index: number } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const keepDrafts = React.useRef(false);
  // Status otomatis "Dikerjakan" saat penerima membuka tugas: hanya untuk tugas yang benar-benar dibuka
  // (klik / tautan ?taskId=), bukan tugas pertama yang tampil sendiri di panel samping desktop.
  const [openedId, setOpenedId] = useState<string | null>(initialTaskId && initialSelected?.id === initialTaskId ? initialTaskId : null);
  const startRequested = React.useRef(new Set<string>());
  const statusOnlyRefresh = React.useRef(false);
  // Kartu Daftar Tugas yang deskripsinya sedang dibuka penuh ("Selengkapnya").
  const [expandedDesc, setExpandedDesc] = useState<Set<string>>(() => new Set());
  const toggleDesc = (id: string) =>
    setExpandedDesc((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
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

  const canAllTeam = currentUser.role === Role.SUPER_ADMIN;
  /** Hak akses tugas (sumber yang sama dengan API): definisi khusus pembuat, progres untuk penerima & pembuat. */
  const permsOf = (t: TaskItem) => taskPermissions(t, currentUser);
  // Progres Seluruh Tim hanya menghitung anggota aktif yang sudah mengklaim akun (sama dengan API).
  const claimedMembers = useMemo(() => members.filter((m) => m.claimed !== false), [members]);
  const activeIds = useMemo(() => claimedMembers.map((m) => m.id), [claimedMembers]);
  const mySubOf = (t: TaskItem) => t.memberSubmissions?.find((m) => m.userId === currentUser.id) ?? null;
  const progressOf = (t: TaskItem): ProgressView => {
    if (!isAllTeamTask(t)) {
      return {
        status: t.status,
        isBlocked: !!t.isBlocked,
        submissionNote: t.submissionNote ?? null,
        submissionAttachments: t.submissionAttachments,
        submissionLinks: t.submissionLinks,
        driveLink: t.driveLink,
        submittedAt: t.submittedAt ?? null,
        submittedByName: t.submittedByName ?? null,
        revisionRequestedAt: t.revisionRequestedAt ?? null,
      };
    }
    const m = mySubOf(t);
    return {
      status: m?.status ?? TaskStatus.TODO,
      isBlocked: !!m?.isBlocked,
      submissionNote: m?.submissionNote ?? null,
      submissionAttachments: m?.submissionAttachments ?? [],
      submissionLinks: m?.submissionLinks ?? [],
      driveLink: m?.driveLink ?? null,
      submittedAt: m?.submittedAt ?? null,
      submittedByName: m?.userName ?? null,
      revisionRequestedAt: m?.revisionRequestedAt ?? null,
    };
  };
  /** Terlambat menurut sudut pandang akun ini (Seluruh Tim: status pribadi). */
  const lateOf = (t: TaskItem) => isTaskLate(t.dueDate, progressOf(t).status, todayYmd);
  const creatorNameOf = (t: TaskItem) =>
    t.createdByName ?? (t.createdById ? members.find((m) => m.id === t.createdById)?.name ?? null : null);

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
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (selectedTask && statusOnlyRefresh.current) {
      // Status otomatis "Dikerjakan" dari membuka tugas: draf yang sedang diisi tetap utuh.
      statusOnlyRefresh.current = false;
      const next = progressOf(selectedTask).status;
      setEditStatus((s) => (s === TaskStatus.TODO ? next : s));
      return;
    }
    if (selectedTask && keepDrafts.current) {
      // Setelah Simpan Review: perbarui review saja, draf pengumpulan hasil yang belum disimpan tetap utuh.
      keepDrafts.current = false;
      setEditReviewNote(selectedTask.reviewNote ?? "");
      return;
    }
    if (selectedTask) {
      const pv = progressOf(selectedTask);
      setEditStatus(pv.status);
      setEditReviewNote(selectedTask.reviewNote ?? "");
      setEditNote(pv.submissionNote ?? "");
      const savedAtts = readAttachments(pv.submissionAttachments);
      const savedLinks = mergedLinks(pv);
      setEditSlots(attachSlotsFrom(savedAtts));
      setEditLinks(savedLinks);
      setLinkDraft(EMPTY_LINK_DRAFT);
      // Tampilkan tab yang berisi bukti tersimpan agar peninjau langsung melihatnya.
      setEvidenceMode(!savedAtts.length && savedLinks.length ? "link" : "file");
      setEditBlocked(pv.isBlocked);
      setReviewError(null);
      setEditAssigneeId(selectedTask.assigneeId ?? currentUser.id);
      setEditScope(isAllTeam(selectedTask) ? "ALL_TEAM" : "INDIVIDUAL");
      resetEditSync(selectedTask.dueDate.slice(0, 10), weekOfTask(selectedTask));
      setDriveError(null);
      setSheetError(null);
      setShakeDrive(false);
      setSavedNotice(false);
      setStatusTouched(false);
    }
    // progressOf hanya membaca selectedTask & currentUser.id (sudah menjadi dependensi).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedTask, currentUser.id, resetEditSync]);

  // Penerima membuka tugas "Belum Mulai" → otomatis "Dikerjakan" (server memeriksa hak & status; idempoten).
  useEffect(() => {
    if (!selectedTask || openedId !== selectedTask.id) return;
    if (!taskPermissions(selectedTask, currentUser).isRecipient) return;
    if (progressOf(selectedTask).status !== TaskStatus.TODO) return;
    const id = selectedTask.id;
    if (startRequested.current.has(id)) return;
    startRequested.current.add(id);
    fetch(`/api/tasks/${id}/start`, { method: "POST" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { started?: boolean; task?: TaskItem } | null) => {
        if (!data?.started || !data.task) return;
        const updated = data.task;
        setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
        setSelectedTask((prev) => {
          if (prev?.id !== updated.id) return prev;
          statusOnlyRefresh.current = true;
          return updated;
        });
        setToast(`Tugas dimulai · ${isAllTeam(updated) ? "Status Anda" : "Status"}: Dikerjakan`);
        notifyWorkspaceMutation();
      })
      .catch(() => startRequested.current.delete(id));
    // progressOf hanya membaca selectedTask & currentUser.id.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedTask, openedId, currentUser]);

  const blockedCount = useMemo(() => tasks.filter((t) => t.isBlocked).length, [tasks]);
  // Antrean "Perlu Review": hasil kerja pada tugas buatan akun ini yang menunggu keputusan (terbaru di atas).
  // Individu: tugas yang menunggu review. Seluruh Tim: tugas dengan ≥1 anggota menunggu review
  // (badge menghitung jumlah PENGUMPULAN yang menunggu, bukan jumlah tugas).
  const reviewQueue = useMemo(() => {
    const entries: Array<{ task: TaskItem; pending: MemberSubmissionItem[] | null; latest: string }> = [];
    for (const t of tasks) {
      if (!taskPermissions(t, currentUser).canDecide) continue;
      if (isAllTeamTask(t)) {
        const pending = (t.memberSubmissions ?? []).filter((m) => isMemberAwaitingReview(m));
        if (pending.length) entries.push({ task: t, pending, latest: pending.reduce((x, m) => ((m.submittedAt ?? "") > x ? m.submittedAt ?? "" : x), "") });
      } else if (isAwaitingReview(t)) {
        entries.push({ task: t, pending: null, latest: t.submittedAt ?? "" });
      }
    }
    return entries.sort((a, b) => b.latest.localeCompare(a.latest));
  }, [tasks, currentUser]);
  const reviewCount = reviewQueue.reduce((n, e) => n + (e.pending ? e.pending.length : 1), 0);
  const needsRevisionOf = (t: TaskItem) => {
    const pv = progressOf(t);
    return !!pv.revisionRequestedAt && pv.status !== TaskStatus.DONE;
  };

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
      if (scopeFilter === "BLOCKED" && !task.isBlocked) return false;
      if (scopeFilter === "TEAM" && selectedAssigneeId !== "SEMUA" && !shared && task.assigneeId !== selectedAssigneeId)
        return false;
      return true;
    });
  }, [tasks, selectedMonth, selectedWeek, scopeFilter, selectedDivision, onlyMine, selectedAssigneeId, currentUser.id]);

  function openTask(task: TaskItem, forceSheet = false) {
    setOpenedId(task.id);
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

  // Hasil sah untuk Menunggu Review / Selesai: catatan hasil ATAU bukti (lampiran / link).
  /** Bukti sah: minimal 1 file/foto terunggah ATAU 1 link (termasuk link yang masih di kolom ketik). */
  const editHasEvidence = () =>
    editLinks.length > 0 || editSlots.some((x) => x.item) || commitLinkDraft(editLinks, linkDraft, newLinkId).added;

  /** Terkendala = sakelar (status lain diatur otomatis oleh sistem, tanpa tombol pilihan). */
  function handleToggleBlocked() {
    setDriveError(null);
    if (editBlocked) {
      setEditBlocked(false);
      return;
    }
    setStatusTouched(true);
    setEditBlocked(true);
    if (editStatus === TaskStatus.IN_REVIEW || editStatus === TaskStatus.DONE) setEditStatus(TaskStatus.IN_PROGRESS);
  }


  async function handleSaveTask(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedTask) return;
    // Toast lama (mis. "Tugas dimulai") tidak boleh menutupi hasil simpan berikutnya.
    setToast(null);

    if (editSlots.some((x) => !x.item && !x.error)) {
      setSheetError("Tunggu unggahan lampiran selesai sebelum menyimpan.");
      return;
    }
    // Link yang sudah ditempel tetapi belum ditekan "Tambah Link" ikut dikumpulkan (tidak hilang diam-diam).
    const committed = permsOf(selectedTask).canProgress ? commitLinkDraft(editLinksState, linkDraft, newLinkId) : null;
    if (committed?.error) {
      setEvidenceMode("link");
      triggerDriveShake(committed.error);
      return;
    }
    const editLinks: TaskLinkItem[] = committed?.added ? committed.links : editLinksState;
    if (committed?.added) {
      setEditLinks(editLinks);
      setLinkDraft(EMPTY_LINK_DRAFT);
    }
    if ((editStatus === TaskStatus.IN_REVIEW || editStatus === TaskStatus.DONE) && !editHasEvidence()) {
      triggerDriveShake(EVIDENCE_REQUIRED);
      return;
    }

    const perms = permsOf(selectedTask);
    const pv = progressOf(selectedTask);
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
    // Kirim hanya bagian pengumpulan yang berubah (stempel "Dikumpulkan oleh" hanya saat hasil benar-benar diperbarui).
    const initialLinks = mergedLinks(pv);
    const initialAttachments = readAttachments(pv.submissionAttachments);
    const nextAttachments = editSlots.filter((x) => x.item).map((x) => x.item!);
    const submission = perms.canProgress
      ? {
          ...(editNote.trim() !== (pv.submissionNote ?? "").trim() ? { submissionNote: editNote.trim() || null } : {}),
          ...(JSON.stringify(nextAttachments.map((a) => a.url)) !== JSON.stringify(initialAttachments.map((a) => a.url))
            ? { submissionAttachments: nextAttachments }
            : {}),
          ...(JSON.stringify(editLinks) !== JSON.stringify(initialLinks)
            ? { submissionLinks: editLinks, driveLink: primaryLink(editLinks) }
            : {}),
          ...(editBlocked !== pv.isBlocked ? { isBlocked: editBlocked } : {}),
        }
      : {};
    // Kirim hanya kelompok yang boleh diubah pengguna ini (selaras dengan aturan API).
    // Status dikirim hanya bila dipilih/diubah; jika tidak, API memajukan status otomatis saat hasil dikumpulkan.
    const payload = {
      ...(perms.canProgress && (statusTouched || editStatus !== pv.status) ? { status: editStatus } : {}),
      ...(perms.canEditDefinition
        ? { ...assignment, dueDate: editSync.dueDate, ...(editSync.touched ? { sprintWeek: editSync.week } : {}) }
        : {}),
      ...submission,
    };

    const parsed = updateTaskSchema.safeParse({
      ...payload,
      driveLink: primaryLink(editLinks),
      submissionLinks: editLinks,
      submissionAttachments: nextAttachments,
    });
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
      const npv = progressOf(updated);
      const freshSubmit = !!npv.submittedAt && npv.submittedAt !== pv.submittedAt;
      setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      setSelectedTask(updated);
      setPoppedTaskId(updated.id);
      const statusNote = npv.status !== pv.status ? ` · ${isAllTeam(updated) ? "Status Anda" : "Status"}: ${TASK_STATUS_META[npv.status].label}` : "";
      setToast(
        freshSubmit
          ? `Hasil kerja terkumpul · Dikumpulkan oleh ${npv.submittedByName ?? "Anda"} · ${wibTime(npv.submittedAt!)}${statusNote}`
          : `Perubahan tugas tersimpan.${statusNote}`
      );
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

  async function handleSaveReview() {
    if (!selectedTask) return;
    setSavingReview(true);
    setReviewError(null);
    try {
      const res = await fetch(`/api/tasks/${selectedTask.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reviewNote: editReviewNote.trim() || null }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setReviewError(data?.error ?? "Catatan review gagal disimpan.");
        return;
      }
      const updated: TaskItem = data.task;
      setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      keepDrafts.current = true;
      setSelectedTask(updated);
      setToast(updated.reviewNote ? `Catatan review tersimpan · ${updated.reviewedAt ? wibTime(updated.reviewedAt) : ""}`.replace(/ · $/, "") : "Catatan review dihapus.");
      notifyWorkspaceMutation();
      router.refresh();
    } catch {
      setReviewError("Terjadi gangguan jaringan saat menyimpan review.");
    } finally {
      setSavingReview(false);
    }
  }

  async function handleReviewDecision(action: "APPROVE" | "REVISE") {
    if (!selectedTask || deciding) return;
    setDeciding(action);
    setReviewError(null);
    try {
      const res = await fetch(`/api/tasks/${selectedTask.id}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, reviewNote: editReviewNote.trim() || null }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setReviewError(data?.error ?? "Keputusan review gagal disimpan.");
        return;
      }
      const updated: TaskItem = data.task;
      setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      setSelectedTask(updated);
      setPoppedTaskId(updated.id);
      setTimeout(() => setPoppedTaskId(null), 1500);
      const who = isAllTeam(updated) ? "tim" : updated.assignee?.name ?? "penerima tugas";
      setToast(action === "APPROVE" ? "Hasil disetujui · Tugas ditandai Selesai" : `Permintaan revisi terkirim ke ${who}`);
      if (sheetOpen) setSheetOpen(false);
      notifyWorkspaceMutation();
      router.refresh();
    } catch {
      setReviewError("Terjadi gangguan jaringan saat menyimpan keputusan review.");
    } finally {
      setDeciding(null);
    }
  }

  async function handleMemberDecision(memberId: string, action: "APPROVE" | "REVISE") {
    if (!selectedTask || memberDeciding) return;
    setMemberDeciding({ userId: memberId, action });
    setMemberError(null);
    try {
      const res = await fetch(`/api/tasks/${selectedTask.id}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, memberId, reviewNote: memberNotes[memberId]?.trim() || null }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setMemberError({ userId: memberId, message: data?.error ?? "Keputusan review gagal disimpan." });
        return;
      }
      const updated: TaskItem = data.task;
      setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      keepDrafts.current = true;
      setSelectedTask(updated);
      setMemberNotes((prev) => ({ ...prev, [memberId]: "" }));
      const who = members.find((m) => m.id === memberId)?.name ?? "anggota";
      setToast(action === "APPROVE" ? `Hasil ${who} disetujui · Selesai` : `Permintaan revisi terkirim ke ${who}`);
      notifyWorkspaceMutation();
      router.refresh();
    } catch {
      setMemberError({ userId: memberId, message: "Terjadi gangguan jaringan saat menyimpan keputusan review." });
    } finally {
      setMemberDeciding(null);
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

  const isExecutor = (t: TaskItem) => permsOf(t).canProgress;

  const InspectorForm = (formId: string, wide = false) => {
    if (!selectedTask) {
      return (
        <div className="py-16 text-center text-[14px] text-[#6E6E73]">
          Pilih salah satu tugas di sebelah kiri untuk melihat detail dan mengumpulkan hasil kerja.
        </div>
      );
    }
    const perms = permsOf(selectedTask);
    const executor = perms.canProgress;
    const reviewer = perms.canReview;
    const owner = perms.canEditDefinition;
    const team = isAllTeam(selectedTask);
    const pv = progressOf(selectedTask);
    // Tugas Seluruh Tim diputuskan per anggota (panel tim), bukan per tugas.
    const decide = !team && perms.canDecide && isAwaitingReview(selectedTask);
    const needsRevision = !!pv.revisionRequestedAt && pv.status !== TaskStatus.DONE;
    const creatorName = creatorNameOf(selectedTask);
    const submitLabel = savedNotice ? "Tersimpan ✓" : savingEdit ? "Menyimpan..." : executor ? "Simpan & Kumpulkan Hasil" : "Simpan Perubahan";
    const reviewBy = selectedTask.reviewedByName ?? selectedTask.reviewedBy?.name ?? null;

    const block1 = (
      <section className="rounded-2xl bg-[#F5F5F7] p-4 dark:bg-white/[0.04]" data-task-brief="">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Badge shape="square" className="bg-white text-[#3A3A3C] ring-1 ring-inset ring-black/[0.08]">
            {selectedTask.sprint.title}
          </Badge>
          <div className="flex flex-wrap items-center gap-1.5">
            {selectedTask.isBlocked && (
              <Badge className={BLOCKED_BADGE} data-task-detail-blocked="">
                Terkendala
              </Badge>
            )}
            {needsRevision && (
              <Badge className={REVISION_BADGE} data-task-detail-revision="">
                Perlu Revisi
              </Badge>
            )}
            <Badge pop={poppedTaskId === selectedTask.id} className={TASK_STATUS_META[selectedTask.status].badgeClass}>
              {TASK_STATUS_META[selectedTask.status].label}
            </Badge>
          </div>
        </div>
        <h3 className="mt-3 break-words font-heading text-[17px] font-semibold leading-snug text-[#1D1D1F] dark:text-white">
          {selectedTask.title}
        </h3>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[12.5px] text-[#6E6E73]">
          <AssigneeInline task={selectedTask} showDivision />
          <span className="inline-flex items-center gap-1 tabular-nums">
            <Calendar className="h-3.5 w-3.5" strokeWidth={1.75} /> Tenggat {formatTanggalSingkat(selectedTask.dueDate)}
          </span>
          {lateOf(selectedTask) && <LateBadge days={lateDays(selectedTask.dueDate, todayYmd)} />}
        </div>
        {team && <TeamProgressInline task={selectedTask} activeIds={activeIds} meId={currentUser.id} className="mt-3" />}
        <p className="mt-3 text-[11.5px] font-semibold uppercase tracking-wide text-[#6E6E73]">Deskripsi &amp; Panduan Tugas</p>
        <p className="mt-1 whitespace-pre-line break-words text-[14px] leading-relaxed text-[#475569] dark:text-slate-300" data-task-detail-desc="">
          {selectedTask.description}
        </p>
        {!owner && (
          <p className="mt-3 border-t border-black/[0.06] pt-2.5 text-[12px] leading-snug text-[#6E6E73] dark:border-white/10 dark:text-white/50" data-task-creator-lock="">
            {creatorName
              ? <>Dibuat oleh <span className="font-semibold text-[#3A3A3C] dark:text-white/80">{creatorName}</span> · Arahan tugas hanya dapat diubah oleh pembuat</>
              : "Tugas lama · Arahan tugas hanya dapat diubah oleh CEO"}
          </p>
        )}
        {owner && (
          <button
            type="button"
            onClick={() => setComposerEditOpen(true)}
            className="mt-3 inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-2xl border border-[#0F4C3A]/15 bg-white px-4 text-[13px] font-semibold text-[#0F4C3A] transition hover:bg-[#F2F7F5] active:scale-[0.98] md:h-9 md:w-auto md:rounded-xl"
            data-task-edit-content=""
          >
            <Pencil className="h-3.5 w-3.5" strokeWidth={2} />
            Edit Tugas
          </button>
        )}
      </section>
    );

    const errorBox = sheetError && (
      <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[13px] text-rose-700" data-task-sheet-error="">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
        <span>{sheetError}</span>
      </div>
    );

    const autoCandidate =
      executor && !statusTouched && editStatus === pv.status
        ? (autoSubmitStatus({
            current: pv.status,
            blocked: editBlocked,
            evidence: editHasEvidence(),
            isCreator: perms.isCreator,
            isRecipient: perms.isRecipient,
          }) as TaskStatus)
        : null;
    const autoHint = autoCandidate === TaskStatus.IN_REVIEW || autoCandidate === TaskStatus.DONE ? (autoCandidate !== pv.status ? autoCandidate : null) : null;

    // Tidak ada tombol pilihan status untuk siapa pun: sistem yang mengatur (buka → Dikerjakan,
    // kumpulkan bukti → Menunggu Review, Setujui → Selesai, Minta Revisi → Dikerjakan).
    // Pembuat tugas memutuskan lewat panel review (Setujui & Selesai / Minta Revisi).
    const trackIndex = STATUS_COLUMNS.indexOf(editStatus);
    const ownTask = perms.isCreator && perms.isRecipient;
    const who = selectedTask.assignee?.name ?? "Penerima";
    const autoExplain = !executor
      ? "Status diatur otomatis dari pengumpulan hasil dan keputusan pembuat tugas."
      : editBlocked
      ? perms.isRecipient
        ? "Ditandai Terkendala: pembuat tugas melihat tanda ini. Ketuk lagi tombol Terkendala bila kendala sudah teratasi."
        : "Ditandai Terkendala. Ketuk lagi tombol Terkendala bila kendala sudah teratasi."
      : editStatus === TaskStatus.TODO
      ? perms.isRecipient
        ? "Status otomatis menjadi Dikerjakan saat tugas ini dibuka."
        : `Status otomatis menjadi Dikerjakan saat ${who} membuka tugas ini.`
      : editStatus === TaskStatus.IN_PROGRESS
      ? ownTask
        ? "Lampirkan file/foto atau link, lalu tekan Simpan. Status otomatis menjadi Selesai karena ini tugas Anda sendiri."
        : perms.isRecipient
        ? needsRevision
          ? "Perbaiki sesuai catatan review, lampirkan file/foto atau link, lalu tekan Simpan. Status otomatis kembali Menunggu Review."
          : "Lampirkan file/foto atau link, lalu tekan Simpan. Status otomatis menjadi Menunggu Review."
        : needsRevision
        ? `Menunggu ${who} memperbaiki hasil sesuai catatan revisi.`
        : `${who} sedang mengerjakan. Status menjadi Menunggu Review setelah hasil (file/foto atau link) dikumpulkan.`
      : editStatus === TaskStatus.IN_REVIEW
      ? perms.isRecipient && !perms.canDecide
        ? `Hasil Anda sedang ditinjau ${creatorName ?? "pembuat tugas"}. Status menjadi Selesai setelah disetujui.`
        : "Hasil sudah dikumpulkan. Tinjau buktinya, lalu pilih Setujui & Selesai atau Minta Revisi."
      : perms.isRecipient
      ? "Hasil Anda sudah disetujui. Tugas selesai."
      : "Hasil sudah disetujui. Tugas selesai.";
    const autoTrack = (
      <div data-task-auto-track={editBlocked ? "BLOCKED" : editStatus}>
        <ol className="grid grid-cols-4" aria-label="Alur status otomatis">
          {STATUS_COLUMNS.map((status, i) => {
            const reached = i <= trackIndex;
            const current = i === trackIndex;
            return (
              <li key={status} className="flex flex-col items-center gap-1.5 px-0.5 text-center" data-auto-step={status} aria-current={current ? "step" : undefined}>
                <span className="relative flex h-4 w-full items-center justify-center">
                  {i > 0 && (
                    <span
                      aria-hidden
                      className={cn(
                        "absolute right-1/2 top-1/2 h-0.5 w-full -translate-y-1/2",
                        reached ? "bg-[#0F4C3A] dark:bg-emerald-400" : "bg-black/10 dark:bg-white/15"
                      )}
                    />
                  )}
                  <span
                    aria-hidden
                    className={cn(
                      "relative h-3 w-3 rounded-full",
                      current
                        ? "bg-[#0F4C3A] ring-4 ring-[#0F4C3A]/15 dark:bg-emerald-400 dark:ring-emerald-400/20"
                        : reached
                        ? "bg-[#0F4C3A] dark:bg-emerald-400"
                        : "bg-[#D1D1D6] dark:bg-white/20"
                    )}
                  />
                </span>
                <span className={cn("text-[11.5px] leading-tight", current ? "font-semibold text-[#1D1D1F] dark:text-white" : "text-[#6E6E73]")}>
                  {TASK_STATUS_META[status].label}
                </span>
              </li>
            );
          })}
        </ol>
        <p className="mt-3 rounded-xl bg-[#F5F5F7] px-3 py-2.5 text-[12.5px] leading-snug text-[#3A3A3C] dark:bg-white/[0.05] dark:text-[#D1D1D6]" data-task-auto-explain="">
          {autoExplain}
        </p>
      </div>
    );

    const statusBlock = (
      <div>
        <Label>{team ? "Status Pengerjaan Anda" : "Status Pengerjaan"}</Label>
        {team && (
          <p className="mb-2 text-[12px] leading-snug text-[#6E6E73]" data-task-personal-status-note="">
            Tugas Seluruh Tim: status ini milik Anda sendiri. Status tugas dihitung otomatis dari progres seluruh anggota.
          </p>
        )}
        {autoTrack}
        {executor && (
          <button
            type="button"
            onClick={handleToggleBlocked}
            aria-pressed={editBlocked}
            className={cn(
              "mt-3 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[12px] px-3 py-2.5 text-[13px] font-semibold transition-all active:scale-[0.97] md:min-h-0",
              editBlocked
                ? "bg-[#B45309] text-white ring-2 ring-[#B45309]/30 animate-pill-pop"
                : "bg-[#FEF3C7]/70 text-[#B45309] hover:bg-[#FEF3C7]"
            )}
            data-task-status-pill="BLOCKED"
          >
            <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={2} />
            {editBlocked ? "Terkendala · ketuk bila sudah teratasi" : "Terkendala / Butuh Bantuan"}
          </button>
        )}
        {autoHint && (
          <p className="mt-2 text-[12px] leading-snug text-[#6E6E73]" data-task-auto-status={autoHint}>
            Saat hasil dikumpulkan, status otomatis menjadi <span className="font-semibold text-[#0F4C3A] dark:text-emerald-300">{TASK_STATUS_META[autoHint].label}</span>.
          </p>
        )}
      </div>
    );

    const block2 = (
      <section
        className={cn(
          "space-y-4 rounded-2xl border bg-white p-4 dark:bg-white/[0.02]",
          driveError ? "border-rose-300" : "border-[#0F4C3A]/10 dark:border-white/10",
          shakeDrive && "animate-apple-shake"
        )}
        data-task-submission-box=""
      >
        <div>
          <h4 className="font-heading text-[15px] font-semibold text-[#0F172A] dark:text-white">{team ? "Pengumpulan Hasil Anda" : "Pengumpulan Hasil Kerja"}</h4>
          {pv.submittedAt ? (
            <p className="mt-0.5 text-[12px] text-[#6E6E73]" data-task-submitted-stamp="">
              {team ? "Hasil Anda terakhir dikumpulkan" : <>Terakhir dikumpulkan oleh <span className="font-semibold text-[#1D1D1F] dark:text-white">{pv.submittedByName ?? "anggota tim"}</span></>} · {wibDateTime(pv.submittedAt)}
            </p>
          ) : (
            <p className="mt-0.5 text-[12px] text-[#6E6E73]">
              {executor ? "Kumpulkan catatan, lampiran, dan link hasil. Arahan tugas di atas tidak akan tertimpa." : "Belum ada hasil yang dikumpulkan."}
            </p>
          )}
        </div>
        <ExpandableTextarea
          id={`${formId}-note`}
          label="Catatan Hasil & Kendala"
          value={editNote}
          onValueChange={setEditNote}
          readOnly={!executor}
          maxLength={TASK_NOTE_MAX}
          minHeightClassName="min-h-[120px] md:min-h-[150px]"
          placeholder={
            executor
              ? "Tulis ringkasan hasil pengerjaan, atau jelaskan secara jujur bagian/alat mana yang belum bisa dikerjakan beserta kendalanya..."
              : "Belum ada catatan hasil."
          }
          data-task-submission-note=""
        />
        {executor ? (
          <div className="space-y-3" data-evidence-picker="">
            <div>
              <p className="text-[12.5px] font-semibold text-[#3A3A3C] dark:text-slate-300">Bukti Hasil Kerja</p>
              <p className="mt-0.5 text-[12px] leading-snug text-[#6E6E73]" data-evidence-rule="">
                Pilih salah satu: unggah file/foto <span className="font-semibold">atau</span> sertakan link. Minimal 1 bukti agar bisa direview.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-1 rounded-2xl bg-[#767680]/[0.12] p-1" role="tablist" aria-label="Cara mengumpulkan bukti" data-evidence-mode={evidenceMode}>
              {([
                ["file", "Unggah File / Foto", editSlots.length],
                ["link", "Sertakan Link", editLinks.length],
              ] as const).map(([mode, label, count]) => {
                const active = evidenceMode === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setEvidenceMode(mode)}
                    className={cn(
                      "inline-flex h-11 min-w-0 items-center justify-center gap-1.5 rounded-xl px-2 text-[13px] font-semibold transition-all active:scale-[0.98] md:h-9",
                      active ? "bg-white text-[#0F4C3A] shadow-[0_1px_4px_rgba(0,0,0,0.08)]" : "text-[#6E6E73] hover:text-[#1D1D1F]"
                    )}
                    data-evidence-tab={mode}
                  >
                    <span className="truncate">{label}</span>
                    {count > 0 && (
                      <span className="inline-flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-[#0F4C3A] px-1.5 text-[11px] font-bold tabular-nums text-white" data-evidence-tab-count={count}>
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            {evidenceMode === "file" ? (
              <TaskAttachmentField
                slots={editSlots}
                onChange={setEditSlots}
                mobile={mobile}
                onOpenImage={(url) => {
                  const urls = editSlots.filter((s) => s.item && !s.isPdf).map((s) => s.item!.url);
                  setLightbox({ urls, index: Math.max(0, urls.indexOf(url)) });
                }}
              />
            ) : (
              <TaskLinksField
                links={editLinks}
                onChange={(v) => { setEditLinks(v); if (driveError) setDriveError(null); }}
                draft={linkDraft}
                onDraftChange={(d) => { setLinkDraft(d); if (driveError) setDriveError(null); }}
              />
            )}
          </div>
        ) : (
          <div className="space-y-2" data-evidence-readonly="">
            <p className="text-[12.5px] font-semibold text-[#3A3A3C] dark:text-slate-300">Bukti Hasil Kerja</p>
            {editLinks.length || editSlots.some((x) => x.item) ? (
              <TaskEvidenceList
                links={editLinks}
                attachments={editSlots.filter((x) => x.item).map((x) => x.item!)}
                onOpenImage={(urls, index) => setLightbox({ urls, index })}
              />
            ) : (
              <p className="text-[12.5px] text-[#6E6E73]" data-evidence-empty="">Belum ada file atau link yang dikumpulkan.</p>
            )}
          </div>
        )}
        {driveError && <p className="text-[12.5px] font-medium text-rose-600" data-task-evidence-error="">{driveError}</p>}
        {!mobile && (
          <button
            type="submit"
            disabled={savingEdit}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-2xl bg-[#0F4C3A] px-5 text-[14px] font-semibold text-white transition hover:bg-[#15634D] active:scale-[0.99] disabled:opacity-60 md:w-auto"
            data-task-submit=""
          >
            {submitLabel}
          </button>
        )}
      </section>
    );

    const metaBlock = !owner ? (
      <dl className="grid grid-cols-1 gap-3 rounded-2xl border border-[#0F4C3A]/10 p-4 text-[13px] dark:border-white/10" data-task-meta-readonly="">
        <div className="flex items-center justify-between gap-3">
          <dt className="text-[#6E6E73]">Penanggung Jawab</dt>
          <dd className="text-right font-semibold text-[#1D1D1F] dark:text-white">{isAllTeam(selectedTask) ? "Seluruh Tim" : selectedTask.assignee?.name ?? "—"}</dd>
        </div>
        <div className="flex items-center justify-between gap-3">
          <dt className="text-[#6E6E73]">Tanggal Tenggat</dt>
          <dd className="text-right font-semibold tabular-nums text-[#1D1D1F] dark:text-white">{formatTanggalSingkat(selectedTask.dueDate)}</dd>
        </div>
        <div className="flex items-center justify-between gap-3">
          <dt className="text-[#6E6E73]">Pekan Sprint</dt>
          <dd className="text-right font-semibold text-[#1D1D1F] dark:text-white">{selectedTask.sprint.title}</dd>
        </div>
      </dl>
    ) : (
      <div className="space-y-5">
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
      </div>
    );

    const block3 = (
      <section className="space-y-3" data-task-review-block="">
        <h4 className="font-heading text-[15px] font-semibold text-[#0F172A] dark:text-white">Catatan Review &amp; Umpan Balik</h4>
        {selectedTask.reviewNote ? (
          <TaskReviewCard note={selectedTask.reviewNote} by={reviewBy} at={selectedTask.reviewedAt ?? null} />
        ) : (
          <p className="text-[12.5px] text-[#6E6E73]" data-task-review-empty="">Belum ada catatan review dari CEO / Lead.</p>
        )}
        {reviewer && !decide && (
          <div className="space-y-2" data-task-review-form="">
            <ExpandableTextarea
              id={`${formId}-review`}
              label={selectedTask.reviewNote ? "Perbarui Catatan Review" : "Tulis Catatan Review"}
              value={editReviewNote}
              maxLength={1000}
              minHeightClassName="min-h-[120px] md:min-h-[120px]"
              onValueChange={setEditReviewNote}
              placeholder="Tulis umpan balik, apresiasi, atau arahan lanjutan untuk pelaksana tugas..."
              data-task-review-input=""
            />
            {reviewError && <p className="text-[12.5px] font-medium text-rose-600" data-task-review-error="">{reviewError}</p>}
            <button
              type="button"
              onClick={handleSaveReview}
              disabled={savingReview || editReviewNote.trim() === (selectedTask.reviewNote ?? "").trim()}
              className="inline-flex h-10 w-full items-center justify-center rounded-2xl border border-[#0F4C3A]/20 bg-[#F2F7F5] px-4 text-[13px] font-semibold text-[#0F4C3A] transition hover:bg-[#E6F0EC] active:scale-[0.99] disabled:opacity-50 md:w-auto"
              data-task-review-save=""
            >
              {savingReview ? "Menyimpan..." : "Simpan Review"}
            </button>
          </div>
        )}
      </section>
    );

    const evidenceReady = evidenceOf(selectedTask).any;
    const reviewPanel = decide && (
      <section className="space-y-3 rounded-2xl border border-[#0F4C3A]/15 bg-[#F2F7F5] p-4 dark:border-white/10 dark:bg-white/[0.04]" data-task-review-panel="">
        <div>
          <h4 className="font-heading text-[15px] font-semibold text-[#0F172A] dark:text-white">Panel Review Pembuat Tugas</h4>
          <p className="mt-0.5 text-[12px] leading-snug text-[#6E6E73] dark:text-white/55">
            {selectedTask.submittedAt
              ? <>Dikumpulkan oleh <span className="font-semibold text-[#1D1D1F] dark:text-white">{selectedTask.submittedByName ?? "anggota tim"}</span> · {wibDateTime(selectedTask.submittedAt)}</>
              : "Hasil kerja menunggu keputusan Anda."}
          </p>
        </div>
        <ExpandableTextarea
          id={`${formId}-decision`}
          label="Catatan Review / Umpan Balik"
          helper="Opsional saat menyetujui, dianjurkan saat meminta revisi."
          value={editReviewNote}
          maxLength={1000}
          minHeightClassName="min-h-[120px] md:min-h-[120px]"
          onValueChange={setEditReviewNote}
          placeholder="Tulis apresiasi, atau jelaskan bagian yang perlu diperbaiki..."
          data-task-decision-note=""
        />
        {evidenceReady && (
          <div className="space-y-1.5" data-task-decision-evidence="">
            <p className="text-[12px] font-semibold text-[#3A3A3C] dark:text-slate-300">Bukti yang dikumpulkan</p>
            <TaskEvidenceList
              links={mergedLinks(selectedTask)}
              attachments={readAttachments(selectedTask.submissionAttachments)}
              onOpenImage={(urls, index) => setLightbox({ urls, index })}
            />
          </div>
        )}
        {!evidenceReady && (
          <p className="text-[12px] leading-snug text-[#B45309]" data-task-decision-no-evidence="">
            Belum ada bukti hasil (lampiran atau link). Minta revisi agar penerima melengkapi bukti sebelum disetujui.
          </p>
        )}
        {reviewError && <p className="text-[12.5px] font-medium text-rose-600" data-task-decision-error="">{reviewError}</p>}
        <div className="grid w-full grid-cols-2 gap-2.5 md:max-w-md" data-task-decision-actions="">
          <button
            type="button"
            onClick={() => handleReviewDecision("REVISE")}
            disabled={!!deciding}
            className="inline-flex h-11 min-w-0 items-center justify-center gap-1.5 rounded-2xl border border-[#B45309]/25 bg-[#B45309]/10 px-3 text-[13px] font-semibold text-[#B45309] transition hover:bg-[#B45309]/15 active:scale-[0.98] disabled:opacity-50"
            data-task-decision="REVISE"
          >
            {deciding === "REVISE" ? "Mengirim..." : "Minta Revisi"}
          </button>
          <button
            type="button"
            onClick={() => handleReviewDecision("APPROVE")}
            disabled={!!deciding || !evidenceReady}
            className="inline-flex h-11 min-w-0 items-center justify-center gap-1.5 rounded-2xl bg-[#0F4C3A] px-3 text-[13px] font-semibold text-white transition hover:bg-[#15634D] active:scale-[0.98] disabled:opacity-50"
            data-task-decision="APPROVE"
          >
            {deciding === "APPROVE" ? "Menyimpan..." : "Setujui & Selesai"}
          </button>
        </div>
      </section>
    );

    const teamSubs = team ? selectedTask.memberSubmissions ?? [] : [];
    const tp = teamProgress(teamSubs, activeIds);
    const shownSubs = teamSubs
      .filter((m) => activeIds.includes(m.userId) && (m.submittedAt || m.isBlocked || m.status !== TaskStatus.TODO))
      .sort((a, b) => Number(isMemberAwaitingReview(b)) - Number(isMemberAwaitingReview(a)) || (b.submittedAt ?? "").localeCompare(a.submittedAt ?? ""));
    const notStarted = members.filter((mm) => activeIds.includes(mm.id) && !shownSubs.some((x) => x.userId === mm.id));
    const teamPanel = team && (
      <section className="space-y-3 rounded-2xl border border-[#0F4C3A]/10 bg-white p-4 dark:border-white/10 dark:bg-white/[0.02]" data-team-panel="">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h4 className="font-heading text-[15px] font-semibold text-[#0F172A] dark:text-white">Pengumpulan &amp; Progres Tim</h4>
            <p className="mt-0.5 text-[12px] text-[#6E6E73]" data-team-panel-summary="">
              <span className="font-semibold tabular-nums text-[#0F4C3A] dark:text-emerald-300">{tp.done}/{tp.total} Selesai</span>
              {tp.review > 0 && <> · {tp.review} Menunggu Review</>}
              {tp.blocked > 0 && <span className="text-[#B45309]"> · {tp.blocked} Terkendala</span>}
            </p>
          </div>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-[#0F4C3A]/10" aria-hidden>
          <div className="h-full rounded-full bg-[#0F4C3A] transition-[width] duration-500" style={{ width: `${tp.total ? Math.round((tp.done / tp.total) * 100) : 0}%` }} />
        </div>
        {shownSubs.length === 0 ? (
          <p className="text-[12.5px] text-[#6E6E73]" data-team-panel-empty="">Belum ada anggota yang mengumpulkan hasil.</p>
        ) : (
          <ul className="grid grid-cols-1 gap-3">
            {shownSubs.map((m) => {
              const meta = TASK_STATUS_META[m.status];
              const atts = readAttachments(m.submissionAttachments);
              const links = mergedLinks(m);
              const waiting = isMemberAwaitingReview(m);
              const canDecideHere = perms.canDecide && waiting;
              const name = members.find((mm) => mm.id === m.userId)?.name ?? m.userName ?? "Anggota";
              const busy = memberDeciding?.userId === m.userId;
              return (
                <li key={m.id} className="min-w-0 rounded-2xl bg-[#F5F5F7] p-3.5 dark:bg-white/[0.04]" data-member-sub={m.userId} data-member-status={m.status}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-[13.5px] font-semibold text-[#1D1D1F] dark:text-white">{name}{m.userId === currentUser.id ? " (Anda)" : ""}</p>
                      <p className="text-[11.5px] text-[#6E6E73]">{m.submittedAt ? `Dikumpulkan ${wibDateTime(m.submittedAt)}` : "Belum mengumpulkan hasil"}</p>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center justify-end gap-1">
                      {m.isBlocked && m.status !== TaskStatus.DONE && <Badge className={BLOCKED_BADGE}>Terkendala</Badge>}
                      {m.revisionRequestedAt && m.status !== TaskStatus.DONE && <Badge className={REVISION_BADGE}>Perlu Revisi</Badge>}
                      <Badge className={cn("whitespace-nowrap", meta.badgeClass)}>{meta.label}</Badge>
                    </div>
                  </div>
                  {m.submissionNote?.trim() && (
                    <p className="mt-2 whitespace-pre-line break-words text-[12.5px] leading-relaxed text-[#475569] dark:text-slate-300" data-member-note="">{m.submissionNote}</p>
                  )}
                  {(links.length > 0 || atts.length > 0) && (
                    <div className="mt-2" data-member-evidence="">
                      <TaskEvidenceList links={links} attachments={atts} compact onOpenImage={(urls, index) => setLightbox({ urls, index })} />
                    </div>
                  )}
                  {m.reviewNote && (
                    <div className="mt-2.5">
                      <TaskReviewCard note={m.reviewNote} by={m.reviewedByName} at={m.reviewedAt} />
                    </div>
                  )}
                  {canDecideHere && (
                    <div className="mt-3 space-y-2" data-member-review="">
                      <ExpandableTextarea
                        id={`${formId}-member-${m.userId}`}
                        label={`Catatan Review untuk ${name}`}
                        value={memberNotes[m.userId] ?? ""}
                        maxLength={1000}
                        showCount={false}
                        minHeightClassName="min-h-[88px]"
                        onValueChange={(v) => setMemberNotes((prev) => ({ ...prev, [m.userId]: v }))}
                        placeholder="Opsional saat menyetujui, dianjurkan saat meminta revisi..."
                        data-member-review-note={m.userId}
                      />
                      {memberError?.userId === m.userId && <p className="text-[12.5px] font-medium text-rose-600" data-member-error="">{memberError.message}</p>}
                      <div className="grid w-full grid-cols-2 gap-2.5 md:max-w-md">
                        <button
                          type="button"
                          onClick={() => handleMemberDecision(m.userId, "REVISE")}
                          disabled={!!memberDeciding}
                          className="inline-flex h-11 min-w-0 items-center justify-center rounded-2xl border border-[#B45309]/25 bg-[#B45309]/10 px-3 text-[13px] font-semibold text-[#B45309] transition hover:bg-[#B45309]/15 active:scale-[0.98] disabled:opacity-50"
                          data-member-decision="REVISE"
                        >
                          {busy && memberDeciding?.action === "REVISE" ? "Mengirim..." : "Minta Revisi"}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMemberDecision(m.userId, "APPROVE")}
                          disabled={!!memberDeciding}
                          className="inline-flex h-11 min-w-0 items-center justify-center rounded-2xl bg-[#0F4C3A] px-3 text-[13px] font-semibold text-white transition hover:bg-[#15634D] active:scale-[0.98] disabled:opacity-50"
                          data-member-decision="APPROVE"
                        >
                          {busy && memberDeciding?.action === "APPROVE" ? "Menyimpan..." : "Setujui & Selesai"}
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {notStarted.length > 0 && (
          <p className="text-[12px] leading-snug text-[#6E6E73]" data-team-not-started="">
            Belum mulai: {notStarted.map((mm) => mm.name).join(", ")}
          </p>
        )}
      </section>
    );

    const mobileActions = mobile && (
      <div className="grid grid-cols-2 gap-2.5 border-t border-[var(--ios-hairline)] pt-4" data-task-mobile-actions="">
        <TaskShareActionButton onShare={() => shareTask(selectedTask)} className="h-11 w-full rounded-2xl" />
        {owner ? (
          <button
            type="button"
            disabled={savingEdit}
            onClick={handleDeleteTask}
            className="inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-2xl border border-rose-200 bg-white text-[13px] font-semibold text-rose-600 transition active:scale-[0.98] disabled:opacity-50"
            data-task-mobile-delete=""
          >
            <Trash2 className="h-4 w-4" strokeWidth={1.8} /> Pindah ke Sampah
          </button>
        ) : (
          <div />
        )}
      </div>
    );

    return (
      <form id={formId} onSubmit={handleSaveTask} className="space-y-5" data-task-inspector={wide ? "wide" : "stack"}>
        {wide ? (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
            <div className="min-w-0 space-y-5" data-task-col="left">
              {block1}
              {errorBox}
              {block2}
              {reviewPanel}
              {teamPanel}
            </div>
            <div className="min-w-0 space-y-5" data-task-col="right">
              {statusBlock}
              {metaBlock}
              {block3}
            </div>
          </div>
        ) : (
          <>
            {block1}
            {errorBox}
            {statusBlock}
            {block2}
            {reviewPanel}
            {teamPanel}
            {metaBlock}
            {block3}
          </>
        )}
        {mobileActions}

        {formId === "split-inspector-form" && (
          <div className="flex items-center justify-between gap-3 border-t border-[var(--ios-hairline)] pt-4">
            {owner ? (
              <Button type="button" variant="destructive" shape="roundedRect" size="sm" disabled={savingEdit} onClick={handleDeleteTask}>
                <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                Pindah ke Sampah
              </Button>
            ) : (
              <div />
            )}
            <TaskShareActionButton onShare={() => shareTask(selectedTask)} />
          </div>
        )}
      </form>
    );
  };

  const reviewQueueView = (
    <section className="space-y-3 pb-28 md:pb-0" data-review-queue="">
      {reviewQueue.length === 0 ? (
        <div className="apple-card px-5 py-12 text-center" data-review-queue-empty="">
          <p className="font-heading text-[15px] font-semibold text-[#1D1D1F] dark:text-white">Tidak ada hasil kerja yang menunggu review Anda</p>
          <p className="mx-auto mt-1 max-w-md text-[13px] leading-relaxed text-[#6E6E73]">
            Tugas yang Anda buat akan muncul di sini begitu penerimanya mengumpulkan hasil kerja.
          </p>
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {reviewQueue.map(({ task, pending }) => {
            const meta = TASK_STATUS_META[task.status];
            const subs = pending ?? [];
            const ev = pending
              ? {
                  attachments: subs.reduce((n, m) => n + readAttachments(m.submissionAttachments).length, 0),
                  links: subs.reduce((n, m) => n + mergedLinks(m).length, 0),
                }
              : evidenceOf(task);
            const names = subs.map((m) => members.find((mm) => mm.id === m.userId)?.name ?? m.userName ?? "Anggota");
            const latest = pending ? subs.find((m) => m.submittedAt)?.submittedAt ?? null : task.submittedAt ?? null;
            const note = pending ? subs.find((m) => m.submissionNote?.trim())?.submissionNote : task.submissionNote;
            return (
              <li key={task.id} className="apple-card flex min-w-0 flex-col gap-2.5 p-4" data-review-item={task.id} data-review-pending={pending ? subs.length : 1}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="line-clamp-2 break-words font-heading text-[14.5px] font-semibold leading-snug text-[#1D1D1F] dark:text-white">{task.title}</p>
                    <p className="mt-0.5 text-[12px] text-[#6E6E73]">
                      {isAllTeam(task) ? "Seluruh Tim" : task.assignee?.name ?? "-"} · {task.sprint.title}
                    </p>
                  </div>
                  <Badge pop={poppedTaskId === task.id} className={cn("shrink-0 whitespace-nowrap", meta.badgeClass)}>{meta.label}</Badge>
                </div>
                <p className="text-[12.5px] leading-snug text-[#475569] dark:text-slate-300" data-review-submitter="">
                  {pending ? (
                    <>
                      <span className="font-semibold text-[#0F4C3A] dark:text-emerald-300">{subs.length} pengumpulan menunggu review</span> · dari{" "}
                      <span className="font-semibold text-[#1D1D1F] dark:text-white">{names.join(", ")}</span>
                    </>
                  ) : (
                    <>Dikumpulkan oleh <span className="font-semibold text-[#1D1D1F] dark:text-white">{task.submittedByName ?? "anggota tim"}</span></>
                  )}
                  {latest ? ` · ${wibDateTime(latest)}` : ""}
                </p>
                <p className="text-[12px] tabular-nums text-[#6E6E73]" data-review-evidence="">
                  {ev.attachments} lampiran · {ev.links} link
                </p>
                {pending && <TeamProgressInline task={task} activeIds={activeIds} meId={currentUser.id} />}
                {note?.trim() && (
                  <p className="line-clamp-2 whitespace-pre-line break-words rounded-xl bg-[#F5F5F7] px-3 py-2 text-[12.5px] leading-relaxed text-[#475569] dark:bg-white/[0.05] dark:text-slate-300" data-review-note="">
                    {note}
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => openTask(task, true)}
                  className="mt-0.5 inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-2xl bg-[#0F4C3A] px-4 text-[13px] font-semibold text-white transition hover:bg-[#15634D] active:scale-[0.98] md:w-auto md:self-start"
                  data-review-open={task.id}
                >
                  Buka &amp; Review Hasil <ArrowRight className="h-4 w-4" strokeWidth={2} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );

  /** Perlu Review (N): angka pudar saat 0, pil emerald mungil saat > 0 (Calm UI). Teks tetap "Perlu Review (N)". */
  const scopeContent = (f: { value: ScopeFilter; label: string }, onEmerald: boolean): React.ReactNode => {
    if (f.value !== "REVIEW") return f.label;
    return (
      <span>
        {f.label}{" "}
        {reviewCount > 0 ? (
          <span
            className={cn(
              "ml-0.5 inline-block h-[18px] min-w-[18px] rounded-full px-1.5 text-center align-[1px] text-[10.5px] font-bold leading-[18px] tabular-nums",
              onEmerald ? "bg-white/20 text-white" : "bg-[#0F4C3A] text-white dark:bg-[#34D399]/20 dark:text-[#34D399]"
            )}
            data-review-count={reviewCount}
          >
            {/* Kurung tak terlihat agar teks & pembaca layar tetap "Perlu Review (N)". */}
            <span className="text-[0px]">(</span>
            {reviewCount}
            <span className="text-[0px]">)</span>
          </span>
        ) : (
          <span className={cn("tabular-nums", onEmerald ? "text-white/70" : "text-[#94A3B8] dark:text-[#64748B]")} data-review-count="0">
            (0)
          </span>
        )}
      </span>
    );
  };

  const selectTone = "dark:bg-white/10 dark:text-emerald-50";
  const monthSelect = (cls: string) => (
    <PopUpSelect
      ariaLabel="Pilih Bulan Sprint"
      value={selectedMonth}
      onValueChange={setSelectedMonth}
      shape="capsule"
      variant="gray"
      className={cn(cls, selectTone)}
      options={[{ value: "ALL", label: "Semua Bulan" }, ...monthOptions]}
    />
  );
  const assigneeSelect = (cls: string) => (
    <PopUpSelect
      ariaLabel="Filter Anggota"
      value={selectedAssigneeId}
      onValueChange={setSelectedAssigneeId}
      shape="capsule"
      variant="gray"
      className={cn(cls, selectTone)}
      options={[{ value: "SEMUA", label: "Semua Co-Founder" }, ...members.map((m) => ({ value: m.id, label: `${m.name} (${m.division})` }))]}
    />
  );
  const divisionSelect = (cls: string) => (
    <PopUpSelect
      ariaLabel="Filter Divisi"
      value={selectedDivision}
      onValueChange={setSelectedDivision}
      shape="capsule"
      variant="gray"
      className={cn(cls, selectTone)}
      options={[{ value: "SEMUA", label: "Semua Divisi" }, ...DIVISIONS.map((div) => ({ value: div, label: div }))]}
    />
  );
  /** Terkendala: netral tenang saat 0, Warm Amber saat > 0, amber solid saat filter aktif. */
  const blockedButton = (cls: string) => {
    const active = scopeFilter === "BLOCKED";
    const tone = active ? "active" : blockedCount > 0 ? "alert" : "calm";
    return (
      <button
        type="button"
        aria-pressed={active}
        onClick={() => changeScope(active ? "TEAM" : "BLOCKED")}
        className={cn(
          "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-semibold transition active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B45309]/30",
          tone === "active" && "border-[#B45309] bg-[#B45309] text-white dark:border-[#F59E0B] dark:bg-[#F59E0B] dark:text-[#08110E]",
          tone === "alert" &&
            "border-[#B45309]/30 bg-[#B45309]/[0.12] text-[#B45309] hover:bg-[#B45309]/[0.18] dark:border-[#F59E0B]/30 dark:bg-[#F59E0B]/15 dark:text-[#F59E0B]",
          tone === "calm" &&
            "border-[#0F4C3A]/10 bg-[#F2F7F5] text-[#64748B] hover:text-[#475569] dark:border-white/10 dark:bg-white/[0.04] dark:text-[#94A3B8]",
          cls
        )}
        data-task-blocked-filter=""
        data-blocked-tone={tone}
      >
        <AlertTriangle className="h-3.5 w-3.5" strokeWidth={2.2} />
        Terkendala
        <span className="tabular-nums">({blockedCount})</span>
      </button>
    );
  };
  const viewSwitcher = (cls: string, itemCls: string) => (
    <SegmentedControl
      className={cn(cls, "dark:bg-white/10")}
      itemClassName={itemCls}
      value={viewMode}
      onChange={setViewMode}
      options={[
        { value: "SPLIT", label: "Split Screen", shortLabel: "Split", icon: <Columns3 className="h-3.5 w-3.5" strokeWidth={1.75} /> },
        { value: "KANBAN", label: "Papan", icon: <LayoutGrid className="h-3.5 w-3.5" strokeWidth={1.75} /> },
        { value: "LIST", label: "Daftar", icon: <List className="h-3.5 w-3.5" strokeWidth={1.75} /> },
      ]}
    />
  );

  return (
    <div className="space-y-5">
      <div className="apple-card p-4" data-task-filters="" data-tour="tugas-filters">
        {/* HP (< 768px): cakupan & pekan sebagai deret kapsul 44px yang bisa digeser horizontal */}
        <div className="mb-3 space-y-2 md:hidden">
          <ChipRow label="Cakupan tugas">
            {MOBILE_SCOPE_FILTERS.map((f) => (
              <Chip key={f.value} active={scopeFilter === f.value} onClick={() => changeScope(f.value)} className="h-11 px-4 text-[13px]">
                {f.value === "ALL_TEAM" && <Users className="mr-1 h-3.5 w-3.5" strokeWidth={2} aria-hidden />}
                <span data-scope-chip={f.value}>{scopeContent(f, scopeFilter === f.value)}</span>
              </Chip>
            ))}
          </ChipRow>
          <ChipRow label="Pekan Sprint">
            <Chip active={selectedWeek === "ALL"} onClick={() => setSelectedWeek("ALL")} className="h-11 px-4 text-[13px]">Semua Pekan</Chip>
            {SPRINT_WEEKS.map((w) => (
              <Chip key={w} active={selectedWeek === w} onClick={() => setSelectedWeek(w)} className="h-11 px-4 text-[13px]">
                Pekan {w}
              </Chip>
            ))}
          </ChipRow>
        </div>

        {/* md+: Baris 1 — Fokus Kerja (kiri) & Mode Tampilan (kanan), dipisah hairline dari Baris 2 */}
        <div
          className="hidden items-center justify-between gap-4 border-b border-[#0F4C3A]/[0.08] pb-3.5 dark:border-white/[0.08] md:flex"
          data-toolbar-row="focus"
        >
          <SegmentedControl
            className={cn(TOOLBAR_SEG, "min-w-0")}
            itemClassName={TOOLBAR_SEG_ITEM}
            value={scopeFilter}
            onChange={changeScope}
            options={DESKTOP_SCOPE_FILTERS.map((f) => ({ value: f.value, label: scopeContent(f, false) }))}
          />
          {viewSwitcher(cn(TOOLBAR_SEG, "shrink-0"), TOOLBAR_SEG_ITEM)}
        </div>

        {/* md+: Baris 2 — Filter Waktu (kiri) & Atribut + Status Mendesak (kanan) */}
        {/* ≥ 1280px: selalu satu garis — sisi kiri tetap utuh, dropdown kanan memendek rapi (elipsis) bila label panjang. */}
        <div className="hidden flex-wrap items-center justify-between gap-x-2 gap-y-3 pt-3.5 md:flex xl:flex-nowrap" data-toolbar-row="filters">
          <div className="flex shrink-0 flex-wrap items-center gap-2" data-toolbar-side="time">
            <SegmentedControl
              className={TOOLBAR_SEG}
              itemClassName={TOOLBAR_SEG_ITEM}
              value={selectedWeek === "ALL" ? "ALL" : String(selectedWeek)}
              onChange={(v) => setSelectedWeek(v === "ALL" ? "ALL" : (Number(v) as SprintWeek))}
              options={[
                { value: "ALL", label: "Semua Pekan" },
                ...SPRINT_WEEKS.map((w) => ({ value: String(w), label: `Pekan ${w}` })),
              ]}
            />
            {monthSelect(TOOLBAR_CTRL)}
          </div>
          <div className="flex min-w-0 flex-wrap items-center justify-end gap-2 xl:flex-1 xl:flex-nowrap" data-toolbar-side="attr">
            {scopeFilter === "TEAM" && assigneeSelect(cn(TOOLBAR_CTRL, "min-w-0 max-w-[176px] shrink"))}
            {divisionSelect(cn(TOOLBAR_CTRL, "min-w-0 max-w-[168px] shrink"))}
            {blockedButton(cn(TOOLBAR_CTRL, "gap-1"))}
          </div>
        </div>

        {/* HP: Bulan | Divisi simetris 2 kolom; Co-Founder (nama panjang) & Terkendala selebar kartu; lalu Mode Tampilan & satu Tugas Baru */}
        <div className="flex flex-col gap-2.5 md:hidden" data-task-filter-stack="">
          <div className="grid grid-cols-2 gap-2.5">
            {monthSelect("h-11 w-full min-w-0 px-4")}
            {divisionSelect("h-11 w-full min-w-0 px-4")}
            {scopeFilter === "TEAM" && assigneeSelect("col-span-2 h-11 w-full min-w-0 px-4")}
            {blockedButton("col-span-2 h-11 w-full justify-center")}
          </div>
          {viewSwitcher("h-11 w-full flex-nowrap", "h-9 min-h-0 sm:h-9 min-w-0 flex-1 justify-center whitespace-nowrap px-2 text-[13px]")}
        </div>

        {/* Satu-satunya tombol tambah di HP. Desktop memakai "Tambah Tugas" di header (mengklik tombol ini). */}
        <Button
          data-fab-action=""
          data-fab-inline=""
          data-fab-label="Tugas Baru"
          data-task-new="" data-tour="tugas-new"
          type="button"
          variant="filled"
          shape="capsule"
          onClick={() => setCreateOpen(true)}
          className="mt-2.5 h-11 w-full justify-center gap-2 px-5 font-semibold hover:bg-[#15634D] md:hidden"
        >
          <Plus className="h-4 w-4" strokeWidth={1.75} />
          Tugas Baru
        </Button>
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
            "Kumpulkan hasil agar status otomatis menjadi Menunggu Review untuk ditinjau pembuat tugas",
          ]}
          actionLabel="Buat Tugas Pertama"
          onAction={() => setCreateOpen(true)}
        />
      ) : (
        <>
          {/* Mode 1: Split Screen (Default Desktop) */}
      {scopeFilter === "REVIEW" && reviewQueueView}
      {scopeFilter !== "REVIEW" && viewMode === "SPLIT" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Daftar kartu mengikuti satu alur scroll halaman (tanpa kotak ber-scroll sendiri yang memotong kartu). */}
          <section className="min-w-0 lg:col-span-6" data-task-list="" data-tour="tugas-list">
            <div className="flex items-center justify-between gap-3 px-1">
              <p className="font-heading text-[14px] font-semibold text-[#111C18] dark:text-[#F1F5F3]">
                Daftar Tugas ({filteredTasks.length})
              </p>
              <span className="text-[12px] text-[#5C6F68] dark:text-[#8FA39B]">Klik kartu untuk melihat detail</span>
            </div>

            {filteredTasks.length === 0 ? (
              <div className="mt-2 rounded-2xl border border-[#E2EAE6] bg-white px-5 py-12 text-center text-[14px] text-[#4A5D56] dark:border-[#1E332B] dark:bg-[#0F1D19] dark:text-[#9DB0A8]">
                Tidak ada tugas yang sesuai filter saat ini.
              </div>
            ) : (
              <div className="mx-auto flex w-full max-w-5xl flex-col gap-3.5 pb-12 pt-2" data-task-list-cards="">
                {filteredTasks.map((task) => {
                  const meta = TASK_STATUS_META[task.status];
                  const isActive = selectedTask?.id === task.id;
                  const ev = evidenceOf(task);
                  const team = isAllTeam(task);
                  const desc = task.description ?? "";
                  const expanded = expandedDesc.has(task.id);
                  const evCount = ev.attachments + ev.links;
                  const indicators = (
                    <TaskCardIndicators blocked={!!task.isBlocked} revision={needsRevisionOf(task)} attachments={ev.attachments} links={ev.links} hasNote={ev.note} />
                  );

                  return (
                    <article
                      key={task.id}
                      className={cn(
                        "group relative h-auto w-full rounded-2xl border bg-white p-4 shadow-[0_1px_2px_rgba(15,76,58,0.04)] transition-colors sm:p-5 dark:bg-[#0F1D19]",
                        "has-[[data-task-card-open]:focus-visible]:ring-2 has-[[data-task-card-open]:focus-visible]:ring-[#0F4C3A]/40 dark:has-[[data-task-card-open]:focus-visible]:ring-[#6EE7B7]/40",
                        isActive
                          ? "border-[#0F4C3A]/45 dark:border-[#2C5B49]"
                          : "border-[#E2EAE6] hover:border-[#0F4C3A]/35 dark:border-[#1E332B] dark:hover:border-[#2C5B49]"
                      )}
                      data-task-row={task.id} data-tour="tugas-card"
                      data-task-card-active={isActive ? "" : undefined}
                    >
                      {/* Zona 1 — judul utuh (tanpa truncate) + status */}
                      <div className="flex items-start justify-between gap-3">
                        <h3 className="min-w-0 flex-1 break-words text-[15px] font-semibold leading-snug text-[#111C18] sm:text-base dark:text-[#F1F5F3]">
                          {/* Seluruh kartu dapat diklik lewat ::after; tombol lain di atasnya memakai z-10. */}
                          <button
                            type="button"
                            onClick={() => openTask(task)}
                            className="text-left after:absolute after:inset-0 after:rounded-2xl after:content-[''] focus-visible:outline-none active:opacity-80"
                            data-task-card-open=""
                          >
                            {task.title}
                          </button>
                        </h3>
                        <Badge
                          pop={poppedTaskId === task.id}
                          className={cn("shrink-0 whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium", meta.badgeClass)}
                        >
                          {meta.label}
                        </Badge>
                      </div>

                      {/* Zona 2 — ringkasan deskripsi */}
                      {desc && <CardDescription text={desc} expanded={expanded} onToggle={() => toggleDesc(task.id)} />}

                      {!team && (
                        <TaskCardIndicators blocked={!!task.isBlocked} revision={needsRevisionOf(task)} attachments={ev.attachments} links={ev.links} hasNote={ev.note} className="mt-2" />
                      )}

                      {/* Zona 3 — progres tim */}
                      {team && <TeamProgressBlock task={task} activeIds={activeIds} meId={currentUser.id} indicators={indicators} />}

                      {/* Zona 4 — footer metadata (semua kartu, termasuk tugas tim) */}
                      <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-[#EDF2EF] pt-3 dark:border-[#1B2E27]" data-task-card-footer="">
                        {team ? (
                          <TeamOwnerInline members={claimedMembers} />
                        ) : (
                          <div className="flex min-w-0 items-center gap-2.5">
                            {task.assignee && <UserAvatar name={task.assignee.name} avatarColor={task.assignee.avatarColor} size="sm" />}
                            <span className="truncate text-sm font-medium text-[#111C18] dark:text-[#F1F5F3]">{task.assignee?.name ?? "-"}</span>
                            {task.assignee?.division && <span className="shrink-0 text-xs text-[#5C6F68] dark:text-[#8FA39B]">· {task.assignee.division}</span>}
                          </div>
                        )}
                        <div className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-2 sm:gap-3">
                          <span
                            className={cn(
                              "whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-semibold lg:px-2 xl:px-2.5",
                              evCount
                                ? "bg-[#0F4C3A]/10 text-[#0F4C3A] dark:bg-[#10B981]/15 dark:text-[#6EE7B7]"
                                : "bg-[#EEF2F0] text-[#4A5D56] dark:bg-[#1B2E27] dark:text-[#9DB0A8]"
                            )}
                            data-task-card-evidence={evCount}
                          >
                            {evCount ? `${evCount} Bukti` : "Belum ada bukti"}
                          </span>
                          <span className="whitespace-nowrap text-xs tabular-nums text-[#4A5D56] sm:text-sm lg:text-xs xl:text-sm dark:text-[#9DB0A8]">
                            {formatTanggalSingkat(task.dueDate)}
                          </span>
                          {lateOf(task) && <LateBadge days={lateDays(task.dueDate, todayYmd)} />}
                          <TaskShareIconButton
                            taskTitle={task.title}
                            onShare={() => shareTask(task)}
                            className="relative z-10 -mr-2 min-h-[44px] min-w-[44px] rounded-xl text-[#0F4C3A] hover:bg-[#EDF5F1] dark:text-[#6EE7B7] dark:hover:bg-[#183028] md:min-h-[44px] md:min-w-[44px]"
                          />
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Panel detail ikut menempel saat daftar digulir (daftar kini memakai scroll halaman). */}
          <div className="apple-card hidden p-6 lg:sticky lg:top-[4.5rem] lg:col-span-6 lg:block lg:max-h-[calc(100dvh-5.5rem)] lg:self-start lg:overflow-y-auto">
            {InspectorForm("split-inspector-form")}
          </div>
        </div>
      )}

      {/* Mode 2: Papan (Kanban 4 Kolom — maksimal 4 elemen bersih per kartu) */}
      {scopeFilter !== "REVIEW" && viewMode === "KANBAN" && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {STATUS_COLUMNS.map((status) => {
            const meta = TASK_STATUS_META[status];
            // Kartu Terkendala naik ke atas kolom agar CEO/COO langsung melihat siapa yang butuh bantuan.
            const columnTasks = filteredTasks
              .filter((t) => t.status === status)
              .sort((a, b) => Number(!!b.isBlocked) - Number(!!a.isBlocked));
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
                      const ev = evidenceOf(task);
                      const hasDrive = ev.any;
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
                            {lateOf(task) && <LateBadge days={lateDays(task.dueDate, todayYmd)} />}
                          </div>

                          {/* 4. Chip bukti + indikator pengumpulan */}
                          <div className="mt-2.5 flex flex-wrap items-center gap-2">
                            <span
                              className={cn(
                                "inline-flex shrink-0 items-center whitespace-nowrap rounded-[8px] px-2.5 py-1 text-[11.5px] font-semibold",
                                hasDrive
                                  ? "bg-[#0F4C3A]/[0.1] text-[#0F4C3A]"
                                  : "bg-[#767680]/[0.1] text-[#6E6E73]"
                              )}
                            >
                              {hasDrive ? "Bukti ✓" : "Belum ada bukti"}
                            </span>
                            <TaskCardIndicators blocked={!!task.isBlocked} revision={needsRevisionOf(task)} attachments={ev.attachments} links={ev.links} hasNote={ev.note} />
                          </div>
                          {isAllTeam(task) && <TeamProgressInline task={task} activeIds={activeIds} meId={currentUser.id} className="mt-2" />}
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
      {scopeFilter !== "REVIEW" && viewMode === "LIST" && (
        <>
        <ul className="divide-y divide-[#0F4C3A]/[0.06] overflow-hidden rounded-2xl border border-[#0F4C3A]/10 bg-white md:hidden" data-task-mobile="">
          {filteredTasks.length === 0 ? (
            <li className="px-4 py-10 text-center text-[13px] text-[#64748B]">Tidak ada tugas yang sesuai filter.</li>
          ) : (
            filteredTasks.map((task) => {
              const meta = TASK_STATUS_META[task.status];
              const ev = evidenceOf(task);
              return (
                <li key={task.id} className="flex items-center pr-1.5" data-task-row={task.id}>
                  <button type="button" className={cn(M_ROW, "min-w-0 flex-1 pr-1")} onClick={() => openTask(task, true)} data-task-card={task.id}>
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 text-[14px] font-semibold leading-snug text-[#0F172A]">{task.title}</span>
                      <span className="mt-1 flex min-w-0 items-center gap-1.5 text-xs tabular-nums text-[#64748B]">
                        {isAllTeam(task) && <AllTeamBadge />}
                        <span className="truncate">
                          {isAllTeam(task) ? "" : `${task.assignee?.name ?? "-"} · `}tenggat {formatTanggalSingkat(task.dueDate)}
                        </span>
                        {lateOf(task) && <LateBadge days={lateDays(task.dueDate, todayYmd)} />}
                      </span>
                      <TaskCardIndicators blocked={!!task.isBlocked} revision={needsRevisionOf(task)} attachments={ev.attachments} links={ev.links} hasNote={ev.note} className="mt-1" />
                      {isAllTeam(task) && <TeamProgressInline task={task} activeIds={activeIds} meId={currentUser.id} className="mt-1.5" />}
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
                  <th className="px-4 py-3.5">Bukti Hasil</th>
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
                    const ev = evidenceOf(task);
                    const hasDrive = ev.any;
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
                          <span className="inline-flex flex-wrap items-center gap-1.5">
                            {formatTanggalSingkat(task.dueDate)}
                            {lateOf(task) && <LateBadge days={lateDays(task.dueDate, todayYmd)} />}
                          </span>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex flex-wrap items-center gap-2">
                          {hasDrive ? (
                            <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-[8px] bg-[#0F4C3A]/[0.1] px-2.5 py-1 text-[11.5px] font-semibold text-[#0F4C3A]">
                              <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                              Bukti ✓
                            </span>
                          ) : (
                            <span className="whitespace-nowrap text-[12.5px] text-[#6E6E73]">
                              Belum ada bukti
                            </span>
                          )}
                          <TaskCardIndicators blocked={!!task.isBlocked} revision={needsRevisionOf(task)} attachments={ev.attachments} links={ev.links} hasNote={ev.note} />
                          </div>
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
          contentClassName="h-[92dvh] max-h-[92dvh] rounded-t-3xl"
          footer={
            selectedTask && (
              <MobilePrimaryButton type="submit" form="sheet-task-form" disabled={savingEdit} className="min-h-[48px] w-full" data-task-edit-submit="">
                {savingEdit ? "Menyimpan..." : isExecutor(selectedTask) ? "Simpan & Kumpulkan Hasil" : "Simpan Perubahan"}
              </MobilePrimaryButton>
            )
          }
        >
          {InspectorForm("sheet-task-form")}
        </MobileSheet>
      ) : (
      <SlideOverSheet
        open={sheetOpen && Boolean(selectedTask)}
        onOpenChange={(v) => !savingEdit && setSheetOpen(v)}
        className="max-w-4xl"
        dataSheet="task-detail"
        title={selectedTask?.title ?? "Detail Tugas"}
        subtitle={
          selectedTask
            ? `${selectedTask.sprint.title} · ${selectedTask.assignee ? `Divisi ${selectedTask.assignee.division}` : "Seluruh Tim"}`
            : undefined
        }
        footer={
          selectedTask && (
            <div className="flex items-center justify-between gap-3">
              {permsOf(selectedTask).canEditDefinition ? (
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
                  Tutup
                </Button>
              </div>
            </div>
          )
        }
      >
        {InspectorForm("sheet-task-form", true)}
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
      <MeetingPhotoLightbox
        title="Lampiran Hasil Kerja"
        urls={lightbox?.urls ?? []}
        index={lightbox ? lightbox.index : null}
        onIndex={(i) => setLightbox((l) => (l ? { ...l, index: i } : l))}
        onClose={() => setLightbox(null)}
      />
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed inset-x-4 bottom-[calc(env(safe-area-inset-bottom)+96px)] z-[80] mx-auto flex max-w-md items-center justify-center gap-2 rounded-2xl bg-[#0F4C3A] px-4 py-3 text-center text-[13px] font-semibold text-white shadow-[0_12px_32px_-12px_rgba(15,76,58,0.55)] md:bottom-8"
          data-task-toast=""
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={2} />
          <span>{toast}</span>
        </div>
      )}
      {shareDialog}
    </div>
  );
}
