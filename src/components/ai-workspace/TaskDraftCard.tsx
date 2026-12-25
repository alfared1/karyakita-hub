"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Calendar, CheckCircle2, ClipboardList, Loader2, Pencil, Share2, Users } from "lucide-react";
import type { Role } from "@prisma/client";
import { cn, formatTanggalSingkat } from "@/lib/utils";
import { parseYmd, sprintTitle } from "@/lib/sprint-week";
import { createTaskSchema } from "@/lib/validators";
import { draftKey, type AiTaskDraft } from "@/lib/ai/task-draft";
import { openWhatsAppShare, type ShareableTask } from "@/lib/shareTaskToWhatsApp";
import { notifyWorkspaceMutation } from "@/components/shared/auto-live-sync";
import { TaskCreateDialog, type TaskComposerPrefill, type TaskCreateMember } from "@/components/tugas/task-create-dialog";

interface DraftContext {
  me: { id: string; name: string; role: Role };
  members: (TaskCreateMember & { fullName?: string | null })[];
}

let contextPromise: Promise<DraftContext | null> | null = null;
function loadContext() {
  contextPromise ??= fetch("/api/ai/task-context", { cache: "no-store" })
    .then((r) => (r.ok ? (r.json() as Promise<DraftContext>) : null))
    .catch(() => null)
    .then((v) => {
      if (!v) contextPromise = null; // coba lagi pada kartu berikutnya
      return v;
    });
  return contextPromise;
}

type SavedTask = ShareableTask & { id: string };

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();

/** Cocokkan PIC: id persis dari model, lalu nama panggilan / nama lengkap. */
function resolveAssignee(draft: AiTaskDraft, ctx: DraftContext | null) {
  if (!ctx) return null;
  const byId = draft.assigneeId ? ctx.members.find((m) => m.id === draft.assigneeId) : undefined;
  if (byId) return byId;
  const name = draft.assigneeName ? norm(draft.assigneeName) : "";
  if (!name) return draft.assigneeId ? null : ctx.members.find((m) => m.id === ctx.me.id) ?? null;
  const hits = ctx.members.filter((m) => {
    const a = norm(m.name);
    const b = norm(m.fullName ?? "");
    return a === name || b === name || a.startsWith(name) || b.startsWith(name) || name.startsWith(a);
  });
  return hits.length === 1 ? hits[0] : null;
}

function weekLabel(draft: AiTaskDraft) {
  const d = parseYmd(draft.dueDate);
  return d ? sprintTitle(d.year, d.month0, draft.sprintWeek) : `Pekan ${draft.sprintWeek}`;
}

/** Kartu Pratinjau Draf Tugas (Human-in-the-Loop) di dalam gelembung jawaban AI. */
export function TaskDraftCard({ draft, variant = "panel" }: { draft: AiTaskDraft; variant?: "panel" | "workspace" }) {
  const router = useRouter();
  const pathname = usePathname();
  const key = useMemo(() => draftKey(draft), [draft]);
  const [ctx, setCtx] = useState<DraftContext | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<SavedTask | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);

  useEffect(() => {
    let alive = true;
    loadContext().then((v) => alive && setCtx(v));
    try {
      const raw = localStorage.getItem(key);
      if (raw) setSaved(JSON.parse(raw) as SavedTask);
    } catch {
      // penyimpanan lokal tidak tersedia
    }
    return () => {
      alive = false;
    };
  }, [key]);

  const assignee = resolveAssignee(draft, ctx);
  const canAllTeam = ctx?.me.role === "SUPER_ADMIN";
  const blocker = !ctx
    ? null
    : draft.isAllTeam && !canAllTeam
    ? "Tugas Seluruh Tim hanya dapat dibuat CEO. Pilih anggota lewat Edit Dulu."
    : !draft.isAllTeam && !assignee
    ? `Penanggung jawab "${draft.assigneeName ?? "?"}" belum cocok dengan anggota tim. Pilih lewat Edit Dulu.`
    : null;

  function markSaved(task: SavedTask) {
    setSaved(task);
    try {
      localStorage.setItem(
        key,
        JSON.stringify({ id: task.id, title: task.title, description: task.description, status: task.status, dueDate: task.dueDate, assignScope: task.assignScope, assignee: task.assignee, sprint: task.sprint })
      );
    } catch {
      // abaikan
    }
    notifyWorkspaceMutation();
    if (pathname?.startsWith("/tugas")) router.refresh();
  }

  async function save() {
    if (!ctx || blocker || saving) return;
    setError(null);
    const payload = {
      sprintWeek: draft.sprintWeek,
      assignScope: draft.isAllTeam ? "ALL_TEAM" : "INDIVIDUAL",
      assigneeId: draft.isAllTeam ? null : assignee!.id,
      title: draft.title,
      description: draft.description,
      status: "TODO",
      driveLink: null,
      dueDate: draft.dueDate,
    };
    const parsed = createTaskSchema.safeParse(payload);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Draf belum lengkap. Gunakan Edit Dulu.");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/tasks", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(data?.error ?? "Tugas gagal disimpan. Coba lagi atau gunakan Edit Dulu.");
        return;
      }
      markSaved(data.task as SavedTask);
    } catch {
      setError("Koneksi terputus saat menyimpan tugas. Coba lagi.");
    } finally {
      setSaving(false);
    }
  }

  const prefill: TaskComposerPrefill = {
    title: draft.title,
    description: draft.description,
    assignScope: draft.isAllTeam && canAllTeam ? "ALL_TEAM" : "INDIVIDUAL",
    assigneeId: assignee?.id ?? null,
    dueDate: draft.dueDate,
    week: draft.sprintWeek,
  };

  const shell = cn(
    "w-full overflow-hidden rounded-2xl border bg-white p-3.5 text-left shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:bg-[#0C1714]",
    saved ? "border-[#0F4C3A]/25" : "border-[#0F4C3A]/12 dark:border-white/10",
    variant === "workspace" && "max-w-xl p-4"
  );

  return (
    <div className={shell} data-ai-task-draft={saved ? "saved" : "draft"}>
      <div className="flex items-center justify-between gap-2">
        {saved ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0F4C3A] px-2.5 py-1 text-[11.5px] font-semibold text-white" data-ai-task-saved="">
            <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={2.2} /> Tersimpan di Papan Tugas ✓
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E7F2EE] px-2.5 py-1 text-[11.5px] font-semibold text-[#0F4C3A] dark:bg-emerald-400/10 dark:text-[#34D399]">
            <ClipboardList className="h-3.5 w-3.5" strokeWidth={2} /> Draf Tugas Siap Simpan
          </span>
        )}
      </div>

      <h4 className="mt-2.5 break-words font-heading text-[15px] font-semibold leading-snug text-[#0F172A] dark:text-white" data-ai-task-title="">
        {saved?.title ?? draft.title}
      </h4>
      <p className="mt-1 line-clamp-4 whitespace-pre-line break-words text-[13px] leading-relaxed text-[#475569] dark:text-white/65" data-ai-task-desc="">
        {draft.description}
      </p>

      <dl className="mt-3 grid grid-cols-1 gap-1.5 rounded-xl bg-[#F8FAF9] px-3 py-2.5 text-[12.5px] dark:bg-white/[0.04]">
        <div className="flex items-center justify-between gap-3">
          <dt className="inline-flex items-center gap-1.5 text-[#64748B]"><Users className="h-3.5 w-3.5" /> PIC</dt>
          <dd className="min-w-0 truncate text-right font-semibold text-[#0F172A] dark:text-white" data-ai-task-pic="">
            {draft.isAllTeam ? "Seluruh Tim" : assignee ? `${assignee.name}${assignee.division ? ` · ${assignee.division}` : ""}` : draft.assigneeName ?? "Belum dipilih"}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-3">
          <dt className="inline-flex items-center gap-1.5 text-[#64748B]"><Calendar className="h-3.5 w-3.5" /> Tenggat</dt>
          <dd className="text-right font-semibold tabular-nums text-[#0F172A] dark:text-white" data-ai-task-due="">{formatTanggalSingkat(draft.dueDate)}</dd>
        </div>
        <div className="flex items-center justify-between gap-3">
          <dt className="text-[#64748B]">Pekan Sprint</dt>
          <dd className="text-right font-semibold text-[#0F172A] dark:text-white" data-ai-task-week="">{weekLabel(draft)}</dd>
        </div>
      </dl>

      {!saved && blocker && <p className="mt-2.5 text-[12.5px] font-medium leading-snug text-[#B45309]" data-ai-task-blocker="">{blocker}</p>}
      {error && <p role="alert" className="mt-2.5 text-[12.5px] font-medium leading-snug text-rose-600" data-ai-task-error="">{error}</p>}

      {saved ? (
        <div className="mt-3 grid w-full grid-cols-2 gap-2">
          <Link
            href={`/tugas?taskId=${saved.id}`}
            className="inline-flex h-11 items-center justify-center rounded-2xl bg-[#0F4C3A] px-3 text-[13px] font-semibold text-white transition hover:bg-[#15634D] active:scale-[0.98]"
            data-ai-task-open=""
          >
            Lihat di Papan Tugas
          </Link>
          <button
            type="button"
            onClick={() => openWhatsAppShare(saved)}
            className="inline-flex h-11 items-center justify-center gap-1.5 rounded-2xl border border-[#0F4C3A]/15 bg-[#F2F7F5] px-3 text-[13px] font-semibold text-[#0F4C3A] transition hover:bg-[#E6EFEB] active:scale-[0.98] dark:border-white/10 dark:bg-white/[0.08] dark:text-white"
            data-ai-task-share=""
          >
            <Share2 className="h-3.5 w-3.5" strokeWidth={2} /> Bagikan ke WA
          </button>
        </div>
      ) : (
        <div className="mt-3 grid w-full grid-cols-2 gap-2">
          <button
            type="button"
            onClick={save}
            disabled={!ctx || !!blocker || saving}
            className="inline-flex h-11 min-w-0 items-center justify-center gap-1.5 rounded-2xl bg-[#0F4C3A] px-2 text-[13px] font-semibold text-white transition hover:bg-[#15634D] active:scale-[0.98] disabled:bg-[#0F4C3A]/40"
            data-ai-task-save=""
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            {/* Layar sempit: label dibungkus seimbang 2 baris ("Simpan ke / Papan Tugas"), bukan dipotong "...". */}
            <span className="text-balance text-center leading-[1.15]">{saving ? "Menyimpan..." : "Simpan ke Papan Tugas"}</span>
          </button>
          <button
            type="button"
            onClick={() => setComposerOpen(true)}
            disabled={!ctx || saving}
            className="inline-flex h-11 min-w-0 items-center justify-center gap-1.5 rounded-2xl border border-[#0F4C3A]/15 bg-white px-2 text-[13px] font-semibold text-[#0F4C3A] transition hover:bg-[#F2F7F5] active:scale-[0.98] disabled:opacity-50 dark:border-white/10 dark:bg-white/[0.06] dark:text-white"
            data-ai-task-edit=""
          >
            <Pencil className="h-3.5 w-3.5 shrink-0" strokeWidth={2} /> <span className="truncate">Edit Dulu</span>
          </button>
        </div>
      )}

      {ctx && (
        <TaskCreateDialog<SavedTask>
          open={composerOpen}
          onOpenChange={setComposerOpen}
          members={ctx.members}
          currentUser={{ id: ctx.me.id, role: ctx.me.role, name: ctx.me.name }}
          title="Tambah Tugas Baru"
          description="Draf dari Asisten AI — sunting dulu sebelum disimpan ke Papan Tugas."
          prefill={prefill}
          onCreated={(task) => {
            setComposerOpen(false);
            markSaved(task);
          }}
        />
      )}
    </div>
  );
}
