"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { FileText, Link2, Lock, Pencil, Plus, Trash2, Unlock, Video } from "lucide-react";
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
import { Textarea } from "@/components/ui/textarea";
import { notifyWorkspaceMutation } from "@/components/shared/auto-live-sync";
import { ACADEMY_PROMPT_CATEGORIES, describeLink, toEmbedUrl } from "@/lib/academy";
import { cn } from "@/lib/utils";
import { cmsRequest, type PromptItem, type VideoItem } from "@/components/academy/types";
import { useConfirm } from "@/components/shared/confirm-dialog";

type Access = "FREE" | "LOCKED";

/* ───────────────────────── Bagian bersama ───────────────────────── */

function PublishSwitch({
  checked,
  disabled,
  onChange,
  label,
}: {
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="inline-flex items-center gap-2 disabled:cursor-not-allowed disabled:opacity-60"
    >
      <span
        className={cn(
          "relative inline-block h-[22px] w-[38px] shrink-0 rounded-full transition-colors",
          checked ? "bg-[#0F4C3A]" : "bg-[#767680]/[0.28]"
        )}
      >
        <span
          className={cn(
            "absolute left-0 top-[2px] block h-[18px] w-[18px] rounded-full bg-white shadow transition-transform",
            checked ? "translate-x-[18px]" : "translate-x-[2px]"
          )}
        />
      </span>
      <span className={cn("text-[12px] font-medium", checked ? "text-[#0F4C3A]" : "text-[#6E6E73]")}>
        {checked ? "Tayang" : "Draft"}
      </span>
    </button>
  );
}

function AccessToggle({ value, onChange, freeLabel }: { value: Access; onChange: (v: Access) => void; freeLabel: string }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {(
        [
          { v: "FREE" as const, label: freeLabel, icon: Unlock },
          { v: "LOCKED" as const, label: "Khusus Peserta", icon: Lock },
        ]
      ).map((o) => (
        <button
          key={o.v}
          type="button"
          onClick={() => onChange(o.v)}
          aria-pressed={value === o.v}
          className={cn(
            "inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[12px] px-3 py-2 text-[13px] font-medium transition-all active:scale-[0.97] sm:min-h-0",
            value === o.v
              ? "bg-[#0F4C3A]/[0.12] text-[#0F4C3A] ring-2 ring-[#0F4C3A]/20"
              : "bg-[#F5F5F7]/90 text-[#1D1D1F] hover:bg-[#ECECF0]"
          )}
        >
          <o.icon className="h-3.5 w-3.5" strokeWidth={1.75} />
          {o.label}
        </button>
      ))}
    </div>
  );
}

function AccessBadge({ level, freeLabel }: { level: Access; freeLabel: string }) {
  return level === "FREE" ? (
    <Badge className="bg-[#EEF5F2] text-[#0F4C3A]">
      <Unlock className="h-3 w-3" strokeWidth={2} />
      {freeLabel}
    </Badge>
  ) : (
    <Badge className="bg-[#767680]/[0.12] text-[#1D1D1F]">
      <Lock className="h-3 w-3" strokeWidth={2} />
      Khusus Peserta
    </Badge>
  );
}

function ErrorBox({ text }: { text: string | null }) {
  if (!text) return null;
  return <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[13px] text-rose-700">{text}</div>;
}

function ReadOnlyNote() {
  return (
    <p className="rounded-2xl bg-[#767680]/[0.08] px-4 py-3 text-[13px] text-[#6E6E73]">
      Mode baca saja: materi dikelola oleh Alfatih, Hilwa, dan Ahmad.
    </p>
  );
}

/** Hook kecil: daftar item yang ikut diperbarui saat data server berubah. */
function useSyncedList<T extends { id: string; sortOrder: number; createdAt: string }>(initial: T[]) {
  const [items, setItems] = useState(initial);
  const [prev, setPrev] = useState(initial);
  if (prev !== initial) {
    setPrev(initial);
    setItems(initial);
  }
  const sort = (list: T[]) =>
    [...list].sort((a, b) => a.sortOrder - b.sortOrder || a.createdAt.localeCompare(b.createdAt));
  const upsert = (item: T) =>
    setItems((cur) => sort(cur.some((x) => x.id === item.id) ? cur.map((x) => (x.id === item.id ? item : x)) : [...cur, item]));
  const remove = (id: string) => setItems((cur) => cur.filter((x) => x.id !== id));
  return { items, upsert, remove };
}

/* ───────────────────────── Tab 2: Prompt ───────────────────────── */

const EMPTY_PROMPT = {
  title: "",
  category: ACADEMY_PROMPT_CATEGORIES[0] as string,
  summary: "",
  promptText: "",
  accessLevel: "LOCKED" as Access,
  isPublished: true,
  sortOrder: "0",
};

export function PromptsTab({ initial, canManage }: { initial: PromptItem[]; canManage: boolean }) {
  const router = useRouter();
  const [confirm, confirmDialog] = useConfirm();
  const { items, upsert, remove } = useSyncedList(initial);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<PromptItem | null>(null);
  const [form, setForm] = useState(EMPTY_PROMPT);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [listError, setListError] = useState<string | null>(null);

  function openCreate() {
    setEditing(null);
    setForm({ ...EMPTY_PROMPT, sortOrder: String((items.at(-1)?.sortOrder ?? 0) + 1) });
    setError(null);
    setOpen(true);
  }

  function openEdit(p: PromptItem) {
    setEditing(p);
    setForm({
      title: p.title,
      category: p.category,
      summary: p.summary,
      promptText: p.promptText,
      accessLevel: p.accessLevel,
      isPublished: p.isPublished,
      sortOrder: String(p.sortOrder),
    });
    setError(null);
    setOpen(true);
  }

  function done() {
    notifyWorkspaceMutation();
    router.refresh();
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const payload = { ...form, sortOrder: Number(form.sortOrder || 0) };
    const r = editing
      ? await cmsRequest<{ item: PromptItem }>(`/api/academy-cms/prompts/${editing.id}`, "PATCH", payload)
      : await cmsRequest<{ item: PromptItem }>("/api/academy-cms/prompts", "POST", payload);
    setSaving(false);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    upsert(r.data.item);
    setOpen(false);
    done();
  }

  async function togglePublish(p: PromptItem, next: boolean) {
    setBusyId(p.id);
    setListError(null);
    const r = await cmsRequest<{ item: PromptItem }>(`/api/academy-cms/prompts/${p.id}`, "PATCH", { isPublished: next });
    setBusyId(null);
    if (!r.ok) return setListError(r.error);
    upsert(r.data.item);
    done();
  }

  async function del(p: PromptItem) {
    if (!(await confirm({ title: `Hapus prompt "${p.title}"?`, description: "Prompt langsung hilang dari website.", confirmLabel: "Hapus Prompt", tone: "danger" }))) return;
    setBusyId(p.id);
    const r = await cmsRequest<{ ok: true }>(`/api/academy-cms/prompts/${p.id}`, "DELETE");
    setBusyId(null);
    if (!r.ok) return setListError(r.error);
    remove(p.id);
    done();
  }

  const published = items.filter((p) => p.isPublished).length;

  return (
    <div className="space-y-5">
      {confirmDialog}
      <div className="apple-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div>
          <p className="text-[15px] font-semibold text-[#1D1D1F]">Perpustakaan Prompt Pack</p>
          <p className="text-[13px] text-[#6E6E73] tabular-nums">
            {items.length} prompt · {published} tayang · {items.filter((p) => p.accessLevel === "FREE").length} gratis
          </p>
        </div>
        {canManage && (
          <Button data-fab-action="" data-fab-label="Tambah Prompt" type="button" onClick={openCreate}>
            <Plus className="h-4 w-4" strokeWidth={1.75} />
            Tambah Prompt
          </Button>
        )}
      </div>

      {!canManage && <ReadOnlyNote />}
      <ErrorBox text={listError} />

      {items.length === 0 ? (
        <div className="apple-card px-5 py-10 text-center text-[13.5px] text-[#6E6E73]">
          Belum ada prompt. Jalankan seed awal atau tambahkan prompt pertama.
        </div>
      ) : (
        <ul className="space-y-3">
          {items.map((p) => (
            <li key={p.id} className="apple-card p-4 sm:p-5" data-prompt={p.id}>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-[8px] bg-[#F5F5F7] px-2 py-1 text-[11.5px] font-semibold text-[#6E6E73] tabular-nums">#{p.sortOrder}</span>
                    <Badge className="bg-[#EEF5F2] text-[#0F4C3A]">{p.category}</Badge>
                    <AccessBadge level={p.accessLevel} freeLabel="Gratis" />
                  </div>
                  <p className="mt-2 font-medium text-[#1D1D1F]">{p.title}</p>
                  <p className="mt-0.5 text-[13px] text-[#6E6E73]">{p.summary}</p>
                  <p className="mt-1 text-[12px] text-[#6E6E73]/80 tabular-nums">{p.promptText.length.toLocaleString("id-ID")} karakter isi prompt</p>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <PublishSwitch
                    checked={p.isPublished}
                    disabled={!canManage || busyId === p.id}
                    onChange={(v) => togglePublish(p, v)}
                    label={`Status tayang ${p.title}`}
                  />
                  {canManage && (
                    <>
                      <Button type="button" size="sm" shape="square" variant="gray" className="h-8 px-3 text-[12px]" onClick={() => openEdit(p)}>
                        <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
                        Edit
                      </Button>
                      <Button type="button" size="sm" shape="square" variant="destructive" className="h-8 px-3 text-[12px]" disabled={busyId === p.id} onClick={() => del(p)}>
                        <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                        Hapus
                      </Button>
                    </>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Prompt" : "Tambah Prompt"}</DialogTitle>
            <DialogDescription>Prompt Khusus Peserta hanya terbuka setelah kode akses diverifikasi di website.</DialogDescription>
          </DialogHeader>
          <form onSubmit={save} className="space-y-4">
            <ErrorBox text={error} />
            <div>
              <Label htmlFor="prTitle">Judul</Label>
              <Input id="prTitle" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Contoh: Balas Chat Pelanggan dengan Ramah" />
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1.5fr_1fr]">
              <div>
                <Label>Kategori</Label>
                <PopUpSelect
                  value={form.category}
                  onValueChange={(v) => setForm({ ...form, category: v })}
                  options={ACADEMY_PROMPT_CATEGORIES.map((c) => ({ value: c, label: c }))}
                  ariaLabel="Kategori prompt"
                  variant="field"
                  shape="roundedRect"
                  className="w-full"
                />
              </div>
              <div>
                <Label htmlFor="prOrder">Urutan</Label>
                <Input id="prOrder" type="number" min={0} value={form.sortOrder} onChange={(e) => setForm({ ...form, sortOrder: e.target.value })} className="tabular-nums" />
              </div>
            </div>
            <div>
              <Label>Status Akses</Label>
              <AccessToggle value={form.accessLevel} onChange={(v) => setForm({ ...form, accessLevel: v })} freeLabel="Gratis untuk Semua" />
            </div>
            <div>
              <Label htmlFor="prSummary">Deskripsi Singkat</Label>
              <Textarea id="prSummary" required value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} placeholder="Tampil untuk tamu & peserta di kartu prompt." className="min-h-[72px]" />
            </div>
            <div>
              <Label htmlFor="prText">Isi Prompt Lengkap</Label>
              <Textarea id="prText" required value={form.promptText} onChange={(e) => setForm({ ...form, promptText: e.target.value })} placeholder={"Peran: …\nTugas: …\nKonteks: …\nFormat: …"} className="min-h-[220px] font-mono text-[13px]" />
              <p className="mt-1 text-right text-[12px] text-[#6E6E73] tabular-nums">{form.promptText.length.toLocaleString("id-ID")} karakter</p>
            </div>
            <label className="flex items-center gap-2 text-[13px] text-[#1D1D1F]">
              <input type="checkbox" checked={form.isPublished} onChange={(e) => setForm({ ...form, isPublished: e.target.checked })} className="h-4 w-4 accent-[#0F4C3A]" />
              Langsung tayang di website
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="plain" shape="roundedRect" onClick={() => setOpen(false)}>
                Batal
              </Button>
              <Button type="submit" shape="roundedRect" disabled={saving}>
                {saving ? "Menyimpan..." : editing ? "Simpan Perubahan" : "Tambah Prompt"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* ───────────────────────── Tab 3: Video & PDF ───────────────────────── */

const EMPTY_VIDEO = {
  title: "",
  description: "",
  durationLabel: "",
  videoUrl: "",
  pdfModuleUrl: "",
  accessLevel: "LOCKED" as Access,
  isPublished: true,
  sortOrder: "0",
};

const PDF_META: Record<ReturnType<typeof describeLink>, { label: string; className: string }> = {
  kosong: { label: "Opsional, belum diisi", className: "text-[#6E6E73]" },
  embed: { label: "Tautan siap", className: "text-[#0F4C3A]" },
  tautan: { label: "Tautan siap", className: "text-[#0F4C3A]" },
  "tidak valid": { label: "Tautan tidak valid", className: "text-rose-600" },
};

const LINK_META: Record<ReturnType<typeof describeLink>, { label: string; className: string }> = {
  kosong: { label: "Belum ada tautan", className: "text-[#B45309]" },
  embed: { label: "Siap diputar", className: "text-[#0F4C3A]" },
  tautan: { label: "Tautan biasa", className: "text-[#475569]" },
  "tidak valid": { label: "Tautan tidak valid", className: "text-rose-600" },
};

export function VideosTab({ initial, canManage }: { initial: VideoItem[]; canManage: boolean }) {
  const router = useRouter();
  const [confirm, confirmDialog] = useConfirm();
  const { items, upsert, remove } = useSyncedList(initial);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<VideoItem | null>(null);
  const [form, setForm] = useState(EMPTY_VIDEO);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [listError, setListError] = useState<string | null>(null);

  function openCreate() {
    setEditing(null);
    setForm({ ...EMPTY_VIDEO, sortOrder: String((items.at(-1)?.sortOrder ?? 0) + 1) });
    setError(null);
    setOpen(true);
  }

  function openEdit(v: VideoItem) {
    setEditing(v);
    setForm({
      title: v.title,
      description: v.description,
      durationLabel: v.durationLabel,
      videoUrl: v.videoUrl,
      pdfModuleUrl: v.pdfModuleUrl ?? "",
      accessLevel: v.accessLevel,
      isPublished: v.isPublished,
      sortOrder: String(v.sortOrder),
    });
    setError(null);
    setOpen(true);
  }

  function done() {
    notifyWorkspaceMutation();
    router.refresh();
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const payload = { ...form, sortOrder: Number(form.sortOrder || 0) };
    const r = editing
      ? await cmsRequest<{ item: VideoItem }>(`/api/academy-cms/videos/${editing.id}`, "PATCH", payload)
      : await cmsRequest<{ item: VideoItem }>("/api/academy-cms/videos", "POST", payload);
    setSaving(false);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    upsert(r.data.item);
    setOpen(false);
    done();
  }

  async function togglePublish(v: VideoItem, next: boolean) {
    setBusyId(v.id);
    setListError(null);
    const r = await cmsRequest<{ item: VideoItem }>(`/api/academy-cms/videos/${v.id}`, "PATCH", { isPublished: next });
    setBusyId(null);
    if (!r.ok) return setListError(r.error);
    upsert(r.data.item);
    done();
  }

  async function del(v: VideoItem) {
    if (!(await confirm({ title: `Hapus modul "${v.title}"?`, description: "Modul langsung hilang dari website.", confirmLabel: "Hapus Modul", tone: "danger" }))) return;
    setBusyId(v.id);
    const r = await cmsRequest<{ ok: true }>(`/api/academy-cms/videos/${v.id}`, "DELETE");
    setBusyId(null);
    if (!r.ok) return setListError(r.error);
    remove(v.id);
    done();
  }

  const embedPreview = toEmbedUrl(form.videoUrl);
  const linkState = describeLink(form.videoUrl);

  return (
    <div className="space-y-5">
      {confirmDialog}
      <div className="apple-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div>
          <p className="text-[15px] font-semibold text-[#1D1D1F]">Video Webinar &amp; Modul PDF</p>
          <p className="text-[13px] text-[#6E6E73] tabular-nums">
            {items.length} modul · {items.filter((v) => v.isPublished).length} tayang · {items.filter((v) => !v.videoUrl).length} belum ada tautan video
          </p>
        </div>
        {canManage && (
          <Button data-fab-action="" data-fab-label="Tambah Video" type="button" onClick={openCreate}>
            <Plus className="h-4 w-4" strokeWidth={1.75} />
            Tambah Video
          </Button>
        )}
      </div>

      {!canManage && <ReadOnlyNote />}
      <ErrorBox text={listError} />

      {items.length === 0 ? (
        <div className="apple-card px-5 py-10 text-center text-[13.5px] text-[#6E6E73]">
          Belum ada modul video. Jalankan seed awal atau tambahkan modul pertama.
        </div>
      ) : (
        <ul className="space-y-3">
          {items.map((v) => {
            const vs = LINK_META[describeLink(v.videoUrl)];
            const ps = PDF_META[describeLink(v.pdfModuleUrl)];
            return (
              <li key={v.id} className="apple-card p-4 sm:p-5" data-video={v.id}>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex min-w-0 gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0F4C3A] font-heading text-[14px] font-bold text-white tabular-nums">
                      {v.sortOrder}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <AccessBadge level={v.accessLevel} freeLabel="Cuplikan Gratis" />
                        <span className="text-[12px] text-[#6E6E73] tabular-nums">{v.durationLabel}</span>
                      </div>
                      <p className="mt-1.5 font-medium text-[#1D1D1F]">{v.title}</p>
                      <p className="mt-0.5 text-[13px] text-[#6E6E73]">{v.description}</p>
                      <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[12px]">
                        <span className={cn("inline-flex items-center gap-1", vs.className)}>
                          <Video className="h-3.5 w-3.5" strokeWidth={1.75} /> Video: {vs.label}
                        </span>
                        <span className={cn("inline-flex items-center gap-1", ps.className)}>
                          <FileText className="h-3.5 w-3.5" strokeWidth={1.75} /> PDF: {ps.label}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <PublishSwitch
                      checked={v.isPublished}
                      disabled={!canManage || busyId === v.id}
                      onChange={(next) => togglePublish(v, next)}
                      label={`Status tayang ${v.title}`}
                    />
                    {canManage && (
                      <>
                        <Button type="button" size="sm" shape="square" variant="gray" className="h-8 px-3 text-[12px]" onClick={() => openEdit(v)}>
                          <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
                          Edit
                        </Button>
                        <Button type="button" size="sm" shape="square" variant="destructive" className="h-8 px-3 text-[12px]" disabled={busyId === v.id} onClick={() => del(v)}>
                          <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                          Hapus
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Video" : "Tambah Video"}</DialogTitle>
            <DialogDescription>Tautan video Khusus Peserta hanya dikirim ke peserta dengan kode akses aktif.</DialogDescription>
          </DialogHeader>
          <form onSubmit={save} className="space-y-4">
            <ErrorBox text={error} />
            <div>
              <Label htmlFor="vdTitle">Judul Modul</Label>
              <Input id="vdTitle" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Contoh: Modul 2 — Kerangka Prompt R-T-C-F" />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="vdOrder">Urutan</Label>
                <Input id="vdOrder" type="number" min={0} value={form.sortOrder} onChange={(e) => setForm({ ...form, sortOrder: e.target.value })} className="tabular-nums" />
              </div>
              <div>
                <Label htmlFor="vdDur">Durasi</Label>
                <Input id="vdDur" required value={form.durationLabel} onChange={(e) => setForm({ ...form, durationLabel: e.target.value })} placeholder="35 Menit" />
              </div>
            </div>
            <div>
              <Label>Status Akses</Label>
              <AccessToggle value={form.accessLevel} onChange={(v) => setForm({ ...form, accessLevel: v })} freeLabel="Cuplikan Gratis" />
            </div>
            <div>
              <Label htmlFor="vdDesc">Deskripsi Singkat</Label>
              <Textarea id="vdDesc" required value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="min-h-[72px]" placeholder="Topik yang dibahas di modul ini." />
            </div>
            <div>
              <Label htmlFor="vdUrl">Link Video</Label>
              <Input id="vdUrl" value={form.videoUrl} onChange={(e) => setForm({ ...form, videoUrl: e.target.value })} placeholder="https://youtu.be/… atau https://drive.google.com/file/d/…/view" />
              <p className="mt-1 text-[12px] text-[#6E6E73]">Tempel link YouTube Unlisted atau Google Drive. Boleh dikosongkan dulu — website menampilkan “segera diunggah”.</p>
              {form.videoUrl.trim() && (
                <p className={cn("mt-1 flex items-start gap-1 break-all text-[12px]", LINK_META[linkState].className)} data-embed-preview>
                  <Link2 className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                  {embedPreview ? `${LINK_META[linkState].label}: ${embedPreview}` : "Tautan harus diawali https://"}
                </p>
              )}
            </div>
            <div>
              <Label htmlFor="vdPdf">Link Modul PDF (opsional)</Label>
              <Input id="vdPdf" value={form.pdfModuleUrl} onChange={(e) => setForm({ ...form, pdfModuleUrl: e.target.value })} placeholder="https://drive.google.com/file/d/…/view" />
            </div>
            <label className="flex items-center gap-2 text-[13px] text-[#1D1D1F]">
              <input type="checkbox" checked={form.isPublished} onChange={(e) => setForm({ ...form, isPublished: e.target.checked })} className="h-4 w-4 accent-[#0F4C3A]" />
              Langsung tayang di website
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="plain" shape="roundedRect" onClick={() => setOpen(false)}>
                Batal
              </Button>
              <Button type="submit" shape="roundedRect" disabled={saving}>
                {saving ? "Menyimpan..." : editing ? "Simpan Perubahan" : "Tambah Video"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
