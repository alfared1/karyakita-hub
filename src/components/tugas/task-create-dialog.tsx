"use client";

import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Loader2, Maximize2, Minimize2, X } from "lucide-react";
import { Role, TaskStatus } from "@prisma/client";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PopUpSelect } from "@/components/ui/popup-select";
import { useIsMobile } from "@/components/shared/mobile-sheet";
import { cn } from "@/lib/utils";
import { todayParts, toYmd, type SprintWeek } from "@/lib/sprint-week";
import { TASK_DESC_MAX, createTaskSchema, updateTaskSchema } from "@/lib/validators";
import {
  AllTeamInfoPill,
  AssignScopeControl,
  SprintWeekPicker,
  WEEK_AUTO_HINT,
  useSprintWeekSync,
  type AssignScope,
} from "@/components/tugas/task-fields";

export interface TaskCreateMember {
  id: string;
  name: string;
  division: string;
}

/** Data tugas yang sudah ada untuk mode Edit. */
export interface TaskComposerInitial {
  id: string;
  title: string;
  description: string;
  assignScope: AssignScope;
  assigneeId: string | null;
  dueDate: string;
  driveLink: string | null;
  week?: SprintWeek;
}

/** Isian awal mode Tambah (mis. dari Draf Tugas Asisten AI). */
export interface TaskComposerPrefill {
  title: string;
  description: string;
  assignScope: AssignScope;
  assigneeId: string | null;
  dueDate: string;
  week?: SprintWeek;
}

function defaultDue() {
  const t = todayParts();
  const d = new Date(Date.UTC(t.year, t.month0, t.day + 3));
  return toYmd(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

const FIELD =
  "h-11 rounded-2xl border-[#0F4C3A]/15 bg-white text-base md:text-sm dark:border-white/10 dark:bg-white/[0.04] dark:text-white";
const LABEL = "text-[12.5px] font-semibold text-[#334155] dark:text-white/70";

/**
 * Split Composer Tambah / Edit Tugas (ala Linear/Notion).
 * Desktop: modal lebar 2 kolom — kiri judul + editor deskripsi yang tumbuh, kanan panel pengaturan.
 * HP (< 768px): bottom sheet 92dvh satu kolom dengan footer Batal | Simpan yang menempel.
 * Mode Fokus (Perluas): editor deskripsi selebar modal; Esc keluar dari Mode Fokus dulu.
 */
export function TaskCreateDialog<T extends { id: string }>({
  open,
  onOpenChange,
  members,
  currentUser,
  title,
  description,
  onCreated,
  editTask,
  onSaved,
  prefill,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  members: TaskCreateMember[];
  currentUser: { id: string; role: Role; name?: string; division?: string };
  title?: string;
  description?: string;
  onCreated?: (task: T) => void;
  /** Isi untuk mode Edit Tugas. */
  editTask?: TaskComposerInitial | null;
  onSaved?: (task: T) => void;
  /** Isian awal untuk mode Tambah. */
  prefill?: TaskComposerPrefill | null;
}) {
  const mobile = useIsMobile();
  const uid = useId();
  const formId = `task-create-${uid}`;
  const isEdit = Boolean(editTask);
  const canAllTeam = currentUser.role === Role.SUPER_ADMIN;
  const heading = title ?? (isEdit ? "Edit Tugas" : "Buat Tugas Baru");
  const subheading =
    description ?? (isEdit ? "Perbarui judul, panduan, dan pengaturan tugas." : "Tambahkan pekerjaan baru ke papan sprint.");

  const [taskTitle, setTaskTitle] = useState("");
  const [taskDesc, setTaskDesc] = useState("");
  const [scope, setScope] = useState<AssignScope>("INDIVIDUAL");
  const [assigneeId, setAssigneeId] = useState(currentUser.id);
  const [driveLink, setDriveLink] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [isDescriptionExpanded, setIsDescriptionExpanded] = useState(false);
  const sync = useSprintWeekSync(defaultDue());
  const { reset } = sync;
  const titleRef = useRef<HTMLInputElement>(null);
  const descRef = useRef<HTMLTextAreaElement>(null);

  // Editor tumbuh mengikuti isi: tanpa scrollbar dalam, area modal yang bergulir.
  const grow = useCallback(() => {
    const el = descRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight + 2}px`;
  }, []);
  useLayoutEffect(grow, [grow, taskDesc, isDescriptionExpanded, open, mobile]);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setIsDescriptionExpanded(false);
    if (editTask) {
      setTaskTitle(editTask.title);
      setTaskDesc(editTask.description);
      setScope(editTask.assignScope);
      setAssigneeId(editTask.assigneeId ?? currentUser.id);
      setDriveLink(editTask.driveLink ?? "");
      reset(editTask.dueDate.slice(0, 10), editTask.week);
    } else if (prefill) {
      setTaskTitle(prefill.title);
      setTaskDesc(prefill.description);
      setScope(prefill.assignScope === "ALL_TEAM" && canAllTeam ? "ALL_TEAM" : "INDIVIDUAL");
      setAssigneeId(prefill.assigneeId ?? currentUser.id);
      setDriveLink("");
      reset(prefill.dueDate, prefill.week);
    } else {
      reset(defaultDue());
    }
    // Isi ulang hanya saat modal dibuka / tugas yang diedit berganti.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editTask?.id, reset]);

  // Panel masuk dengan animasi transform; ukur ulang tinggi editor setelah tampil.
  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(grow, 60);
    return () => window.clearTimeout(t);
  }, [open, grow]);

  const memberOptions = (members.length > 0
    ? members
    : [{ id: currentUser.id, name: currentUser.name ?? "Saya", division: currentUser.division ?? "" }]
  ).map((m) => ({ value: m.id, label: m.division ? `${m.name} (${m.division})` : m.name }));

  const toggleExpanded = () => {
    setIsDescriptionExpanded((v) => !v);
    window.requestAnimationFrame(() => {
      const el = descRef.current;
      if (!el) return;
      el.focus({ preventScroll: true });
      el.scrollIntoView({ block: "nearest" });
    });
  };

  function close(v: boolean) {
    if (saving) return;
    onOpenChange(v);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const allTeam = canAllTeam && scope === "ALL_TEAM";
    setError(null);

    if (editTask) {
      const wasShared = editTask.assignScope === "ALL_TEAM";
      const assignment = canAllTeam
        ? allTeam
          ? { assignScope: "ALL_TEAM" as const }
          : { assignScope: "INDIVIDUAL" as const, assigneeId: assigneeId || currentUser.id }
        : wasShared
        ? {}
        : { assigneeId: assigneeId || currentUser.id };
      const payload = {
        title: taskTitle,
        description: taskDesc,
        driveLink: driveLink.trim() || null,
        ...assignment,
        dueDate: sync.dueDate,
        ...(sync.touched ? { sprintWeek: sync.week } : {}),
      };
      const parsed = updateTaskSchema.safeParse(payload);
      if (!parsed.success) {
        setError(parsed.error.issues[0]?.message ?? "Periksa kembali isian tugas.");
        return;
      }
      setSaving(true);
      try {
        const res = await fetch(`/api/tasks/${editTask.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok) {
          setError(data?.error ?? "Gagal menyimpan perubahan tugas.");
          return;
        }
        onSaved?.(data.task as T);
      } catch {
        setError("Terjadi gangguan jaringan saat menyimpan perubahan.");
      } finally {
        setSaving(false);
      }
      return;
    }

    const payload = {
      sprintWeek: sync.week,
      assignScope: allTeam ? "ALL_TEAM" : "INDIVIDUAL",
      assigneeId: allTeam ? null : assigneeId || currentUser.id,
      title: taskTitle,
      description: taskDesc,
      status: TaskStatus.TODO,
      driveLink: driveLink.trim() || null,
      dueDate: sync.dueDate,
    };
    const parsed = createTaskSchema.safeParse(payload);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Data tugas belum lengkap.");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(data?.error ?? "Gagal membuat tugas baru.");
        return;
      }
      setTaskTitle("");
      setTaskDesc("");
      setDriveLink("");
      setScope("INDIVIDUAL");
      onCreated?.(data.task as T);
    } catch {
      setError("Terjadi kesalahan koneksi saat menyimpan tugas.");
    } finally {
      setSaving(false);
    }
  }

  const descCount = taskDesc.length;
  const submitLabel = saving ? "Menyimpan..." : isEdit ? "Simpan Perubahan" : "Simpan Tugas";
  const sharedLocked = isEdit && !canAllTeam && editTask?.assignScope === "ALL_TEAM";

  const editor = (
    <div className="min-w-0 space-y-4" data-composer-main="">
      {error && (
        <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[13px] text-rose-700" data-composer-error="">
          {error}
        </div>
      )}

      <div className="space-y-1.5">
        <Label htmlFor={`${formId}-title`} className={LABEL}>
          Judul Tugas
        </Label>
        <Input
          ref={titleRef}
          id={`${formId}-title`}
          required
          value={taskTitle}
          maxLength={140}
          onChange={(e) => setTaskTitle(e.target.value)}
          placeholder="Contoh: Desain banner promosi Ramadhan"
          className={cn(FIELD, "font-medium md:text-base")}
          data-task-title=""
        />
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor={`${formId}-desc`} className={LABEL}>
            Deskripsi &amp; Panduan Tugas
          </Label>
          <button
            type="button"
            onClick={toggleExpanded}
            aria-pressed={isDescriptionExpanded}
            data-desc-expand=""
            className="inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-[12.5px] font-medium text-[#0F4C3A] transition-colors hover:bg-[#0F4C3A]/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/30 dark:text-[#34D399] dark:hover:bg-white/[0.06]"
          >
            {isDescriptionExpanded ? (
              <>
                <Minimize2 className="h-3.5 w-3.5" strokeWidth={2} /> Perkecil / Selesai
              </>
            ) : (
              <>
                <Maximize2 className="h-3.5 w-3.5" strokeWidth={2} /> Perluas
              </>
            )}
          </button>
        </div>
        <textarea
          ref={descRef}
          id={`${formId}-desc`}
          required
          value={taskDesc}
          maxLength={TASK_DESC_MAX}
          rows={6}
          onChange={(e) => setTaskDesc(e.target.value)}
          placeholder={"Jelaskan hasil akhir yang diharapkan, langkah kerja, dan acuan.\n\n- Poin 1\n- Poin 2"}
          className={cn(
            "block w-full resize-none overflow-hidden rounded-2xl border border-[#0F4C3A]/15 bg-white px-4 py-3 text-base leading-relaxed text-[#0F172A] outline-none placeholder:text-[#94A3B8] focus:border-[#0F4C3A]/40 focus:ring-2 focus:ring-[#0F4C3A]/15 md:text-sm dark:border-white/10 dark:bg-white/[0.04] dark:text-white",
            isDescriptionExpanded ? "min-h-[65dvh] md:min-h-[55vh]" : "min-h-[160px] md:min-h-[240px]"
          )}
          data-task-desc=""
        />
        <div className="flex items-center justify-between gap-3 text-[12px] text-[#64748B] dark:text-white/50">
          <span>Mendukung paragraf dan poin berbaris baru</span>
          <span
            className={cn("shrink-0 tabular-nums", descCount > TASK_DESC_MAX * 0.95 && "font-semibold text-[#B45309]")}
            data-desc-count=""
          >
            {descCount.toLocaleString("id-ID")}/{TASK_DESC_MAX.toLocaleString("id-ID")}
          </span>
        </div>
      </div>
    </div>
  );

  const settings = (
    <aside
      className="h-fit min-w-0 space-y-4 rounded-2xl border border-[#0F4C3A]/10 bg-[#F8FAF9] p-4 dark:border-white/10 dark:bg-[#12211D]"
      data-composer-settings=""
    >
      <div className="space-y-2">
        <Label className={LABEL}>Penanggung Jawab</Label>
        {canAllTeam && <AssignScopeControl value={scope} onChange={setScope} />}
        {(canAllTeam && scope === "ALL_TEAM") || sharedLocked ? (
          <AllTeamInfoPill />
        ) : (
          <PopUpSelect
            ariaLabel="Penanggung Jawab"
            value={assigneeId}
            onValueChange={setAssigneeId}
            shape="roundedRect"
            variant="field"
            options={memberOptions}
          />
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor={`${formId}-due`} className={LABEL}>
          Tanggal Tenggat
        </Label>
        <Input
          id={`${formId}-due`}
          type="date"
          required
          value={sync.dueDate}
          onChange={(e) => sync.setDueDate(e.target.value)}
          className={FIELD}
          data-task-due=""
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor={`${formId}-drive`} className={LABEL}>
          Link Google Drive (Opsional)
        </Label>
        <Input
          id={`${formId}-drive`}
          type="url"
          value={driveLink}
          onChange={(e) => setDriveLink(e.target.value)}
          placeholder="https://drive.google.com/..."
          className={FIELD}
          data-task-drive=""
        />
      </div>

      <div className="space-y-1.5">
        <Label className={LABEL}>Pekan Sprint</Label>
        <SprintWeekPicker
          value={sync.week}
          onChange={sync.setWeek}
          dueYmd={sync.dueDate}
          name={isEdit ? "edit" : "create"}
          compact
        />
        <p className="text-[12px] leading-snug text-[#64748B] dark:text-white/50">{WEEK_AUTO_HINT}</p>
      </div>
    </aside>
  );

  return (
    <DialogPrimitive.Root open={open} onOpenChange={close}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-[#0F172A]/35 backdrop-blur-[2px] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content
          {...(mobile ? { "data-mobile-sheet": isEdit ? "task-composer-edit" : "task-create" } : {})}
          {...(!mobile && !isEdit ? { "data-task-create-dialog": "" } : {})}
          data-task-composer={isEdit ? "edit" : "create"}
          data-focus-mode={isDescriptionExpanded ? "on" : "off"}
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            // HP: jangan langsung memunculkan keyboard. Desktop: langsung ke judul.
            if (mobile) (e.currentTarget as HTMLElement).focus();
            else titleRef.current?.focus();
          }}
          onEscapeKeyDown={(e) => {
            if (saving) {
              e.preventDefault();
              return;
            }
            // Esc pertama hanya keluar dari Mode Fokus, bukan menutup modal.
            if (isDescriptionExpanded) {
              e.preventDefault();
              setIsDescriptionExpanded(false);
            }
          }}
          onPointerDownOutside={(e) => {
            if (saving || isDescriptionExpanded) e.preventDefault();
          }}
          className={cn(
            "fixed z-50 flex flex-col overflow-hidden bg-white outline-none dark:bg-[#0C1714]",
            mobile
              ? "inset-x-0 bottom-0 h-[92dvh] rounded-t-3xl shadow-[0_-12px_40px_-12px_rgba(15,23,42,0.25)] duration-300 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:slide-out-to-bottom data-[state=open]:slide-in-from-bottom motion-reduce:animate-none"
              : "left-1/2 top-1/2 max-h-[90vh] w-[calc(100%-2rem)] max-w-4xl -translate-x-1/2 -translate-y-1/2 rounded-3xl border border-black/[0.06] shadow-2xl duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95"
          )}
          style={mobile ? { transitionTimingFunction: "cubic-bezier(0.22, 1, 0.36, 1)" } : undefined}
        >
          {/* Header menempel */}
          <div
            className={cn("shrink-0 border-b border-[#0F4C3A]/10 dark:border-white/10", mobile ? "px-4 pb-3" : "px-6 py-5")}
            data-composer-header=""
          >
            {mobile && (
              <div aria-hidden className="mx-auto mb-3 mt-2.5 h-1 w-10 rounded-full bg-[#0F4C3A]/15 dark:bg-white/20" data-drag-handle="" />
            )}
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <DialogPrimitive.Title className="font-heading text-[17px] font-bold tracking-[-0.01em] text-[#0F172A] md:text-[19px] dark:text-white">
                  {heading}
                </DialogPrimitive.Title>
                <DialogPrimitive.Description className="mt-0.5 text-[12.5px] leading-snug text-[#64748B] md:text-[13px] dark:text-white/60">
                  {subheading}
                </DialogPrimitive.Description>
              </div>
              <DialogPrimitive.Close
                aria-label="Tutup"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F2F7F5] text-[#475569] transition hover:bg-[#E6EFEB] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/30 dark:bg-white/[0.08] dark:text-white/70"
              >
                <X className="h-4 w-4" strokeWidth={2} />
              </DialogPrimitive.Close>
            </div>
          </div>

          {/* Isi bergulir */}
          <form
            id={formId}
            onSubmit={submit}
            noValidate
            className="kk-thin-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain"
            data-task-create-form=""
            data-composer-body=""
          >
            <div className={cn("grid gap-5", mobile ? "p-4" : "p-6", !mobile && !isDescriptionExpanded && "grid-cols-[1.6fr_1fr]")}>
              {editor}
              {!isDescriptionExpanded && settings}
            </div>
          </form>

          {/* Footer menempel */}
          <div
            className={cn(
              "shrink-0 border-t border-[#0F4C3A]/10 bg-white dark:border-white/10 dark:bg-[#0C1714]",
              mobile
                ? "grid grid-cols-2 gap-2.5 px-4 pb-[calc(env(safe-area-inset-bottom)+12px)] pt-3"
                : "flex items-center justify-end gap-2 px-6 py-4"
            )}
            data-composer-footer=""
          >
            <button
              type="button"
              onClick={() => close(false)}
              disabled={saving}
              className={cn(
                "inline-flex h-11 items-center justify-center rounded-2xl border border-[#0F4C3A]/15 bg-[#F2F7F5] px-5 text-sm font-semibold text-[#0F4C3A] transition hover:bg-[#E6EFEB] active:scale-[0.98] disabled:opacity-50 dark:border-white/10 dark:bg-white/[0.08] dark:text-white",
                mobile && "w-full"
              )}
              data-composer-cancel=""
            >
              Batal
            </button>
            <button
              type="submit"
              form={formId}
              disabled={saving}
              className={cn(
                "inline-flex h-11 items-center justify-center gap-2 rounded-2xl bg-[#0F4C3A] px-5 text-sm font-semibold text-white transition hover:bg-[#15634D] active:scale-[0.98] disabled:bg-[#0F4C3A]/50",
                mobile && "w-full"
              )}
              data-composer-submit=""
              {...(!isEdit ? { "data-task-create-submit": "" } : {})}
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {submitLabel}
            </button>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
