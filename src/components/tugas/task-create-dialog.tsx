"use client";

import React, { useEffect, useId, useState } from "react";
import { Loader2 } from "lucide-react";
import { Role, TaskStatus } from "@prisma/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PopUpSelect } from "@/components/ui/popup-select";
import { Textarea } from "@/components/ui/textarea";
import { MobilePrimaryButton, MobileSheet, useIsMobile } from "@/components/shared/mobile-sheet";
import { cn } from "@/lib/utils";
import { todayParts, toYmd } from "@/lib/sprint-week";
import { createTaskSchema } from "@/lib/validators";
import {
  AllTeamInfoPill,
  AssignScopeControl,
  MOBILE_TEXT,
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

function defaultDue() {
  const t = todayParts();
  const d = new Date(Date.UTC(t.year, t.month0, t.day + 3));
  return toYmd(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

/**
 * Form Tambah Tugas bersama (Papan Tugas & tombol Tambah Tugas di header).
 * Desktop: dialog tengah. HP (< 768px): bottom sheet dengan tombol Simpan menempel di bawah.
 */
export function TaskCreateDialog<T extends { id: string }>({
  open,
  onOpenChange,
  members,
  currentUser,
  title = "Buat Tugas Baru",
  description = "Tambahkan pekerjaan baru ke papan sprint.",
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  members: TaskCreateMember[];
  currentUser: { id: string; role: Role; name?: string; division?: string };
  title?: string;
  description?: string;
  onCreated: (task: T) => void;
}) {
  const mobile = useIsMobile();
  const uid = useId();
  const formId = `task-create-${uid}`;
  const canAllTeam = currentUser.role === Role.SUPER_ADMIN;

  const [taskTitle, setTaskTitle] = useState("");
  const [taskDesc, setTaskDesc] = useState("");
  const [scope, setScope] = useState<AssignScope>("INDIVIDUAL");
  const [assigneeId, setAssigneeId] = useState(currentUser.id);
  const [driveLink, setDriveLink] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const sync = useSprintWeekSync(defaultDue());
  const { reset } = sync;

  useEffect(() => {
    if (!open) return;
    setError(null);
    reset(defaultDue());
  }, [open, reset]);

  const memberOptions = (members.length > 0
    ? members
    : [{ id: currentUser.id, name: currentUser.name ?? "Saya", division: currentUser.division ?? "" }]
  ).map((m) => ({ value: m.id, label: m.division ? `${m.name} (${m.division})` : m.name }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const allTeam = canAllTeam && scope === "ALL_TEAM";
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
    setError(null);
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
      onCreated(data.task as T);
    } catch {
      setError("Terjadi kesalahan koneksi saat menyimpan tugas.");
    } finally {
      setSaving(false);
    }
  }

  const fields = (
    <form id={formId} onSubmit={submit} className="space-y-4" data-task-create-form="">
      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[13px] text-rose-700">
          {error}
        </div>
      )}

      <div>
        <Label htmlFor={`${formId}-title`}>Judul Tugas</Label>
        <Input
          id={`${formId}-title`}
          required
          value={taskTitle}
          onChange={(e) => setTaskTitle(e.target.value)}
          placeholder="Contoh: Desain banner promosi Ramadhan"
          className={MOBILE_TEXT}
        />
      </div>

      <div>
        <Label htmlFor={`${formId}-desc`}>Deskripsi Singkat</Label>
        <Textarea
          id={`${formId}-desc`}
          required
          value={taskDesc}
          onChange={(e) => setTaskDesc(e.target.value)}
          placeholder="Jelaskan hasil akhir yang diharapkan..."
          className={MOBILE_TEXT}
        />
      </div>

      <div className="space-y-2">
        <Label>Penanggung Jawab</Label>
        {canAllTeam && <AssignScopeControl value={scope} onChange={setScope} />}
        {canAllTeam && scope === "ALL_TEAM" ? (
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

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor={`${formId}-due`}>Tanggal Tenggat</Label>
          <Input
            id={`${formId}-due`}
            type="date"
            required
            value={sync.dueDate}
            onChange={(e) => sync.setDueDate(e.target.value)}
            className={MOBILE_TEXT}
            data-task-due=""
          />
        </div>
        <div>
          <Label htmlFor={`${formId}-drive`}>Link Google Drive (Opsional)</Label>
          <Input
            id={`${formId}-drive`}
            type="url"
            value={driveLink}
            onChange={(e) => setDriveLink(e.target.value)}
            placeholder="https://drive.google.com/..."
            className={MOBILE_TEXT}
          />
        </div>
      </div>

      <div>
        <Label>Pekan Sprint</Label>
        <SprintWeekPicker value={sync.week} onChange={sync.setWeek} dueYmd={sync.dueDate} name="create" />
        <p className="mt-1.5 text-[12px] text-[#6E6E73]">{WEEK_AUTO_HINT}</p>
      </div>
    </form>
  );

  if (mobile) {
    return (
      <MobileSheet
        open={open}
        onOpenChange={(v) => !saving && onOpenChange(v)}
        title={title}
        description={description}
        dataSheet="task-create"
        footer={
          <MobilePrimaryButton type="submit" form={formId} disabled={saving} className="min-h-[48px]" data-task-create-submit="">
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            {saving ? "Menyimpan..." : "Simpan Tugas"}
          </MobilePrimaryButton>
        }
      >
        {fields}
      </MobileSheet>
    );
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !saving && onOpenChange(v)}>
      <DialogContent className="max-h-[92vh] overflow-y-auto" data-task-create-dialog="">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {fields}
        <div className={cn("flex justify-end gap-2 pt-4")}>
          <Button type="button" variant="plain" shape="roundedRect" onClick={() => onOpenChange(false)}>
            Batal
          </Button>
          <Button type="submit" form={formId} variant="filled" shape="roundedRect" disabled={saving} data-task-create-submit="">
            {saving ? "Menyimpan..." : "Simpan Tugas"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
