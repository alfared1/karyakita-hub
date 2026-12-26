"use client";

import React, { useEffect, useRef, useState } from "react";
import { History, Loader2, RotateCcw, Save } from "lucide-react";
import { cn } from "@/lib/utils";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { SlideOverSheet } from "@/components/ui/sheet";
import { ROLE_META } from "@/lib/constants";
import { SHEET_ACCESS_MODES, SHEET_DIVISIONS, SHEET_ROLE_KEYS } from "@/lib/sheet-access";

export const DLG_PRIMARY =
  "inline-flex min-h-[44px] items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[#0F4C3A] px-5 text-[14px] font-semibold text-white transition-colors hover:bg-[#15634D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/40 disabled:opacity-60 dark:bg-[#10B981] dark:text-[#04140E] dark:hover:bg-[#34D399]";
export const DLG_SECONDARY =
  "inline-flex min-h-[44px] items-center justify-center gap-2 whitespace-nowrap rounded-full border border-[#E2EAE6] bg-white px-4 text-[14px] font-medium text-[#1F2A27] transition-colors hover:border-[#0F4C3A]/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/30 disabled:opacity-60 dark:border-[#1E332B] dark:bg-[#0F1D19] dark:text-[#E6EEEA]";
const DLG_DANGER =
  "inline-flex min-h-[44px] items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[#B91C1C] px-5 text-[14px] font-semibold text-white transition-colors hover:bg-[#991B1B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/40 disabled:opacity-60";
const FIELD =
  "h-11 w-full rounded-xl border border-[#E2EAE6] bg-white px-3 text-base text-[#1F2A27] outline-none focus:border-[#15634D] focus:ring-2 focus:ring-[#0F4C3A]/20 sm:text-[14px] dark:border-[#1E332B] dark:bg-[#0B1714] dark:text-[#E6EEEA]";
const ERR = "rounded-xl bg-rose-50 px-3 py-2 text-[13px] text-rose-700 dark:bg-rose-500/10 dark:text-rose-300";

const fmtWib = (iso: string) =>
  `${new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" }).format(new Date(iso))} WIB`;

interface RevisionRow {
  id: string;
  version: number;
  summary: string | null;
  createdAt: string;
  byName: string;
}

/** Riwayat Versi: daftar snapshot, Simpan Snapshot, dan Pulihkan. */
export function HistoryDrawer({
  open,
  onOpenChange,
  workbookId,
  canEdit,
  flush,
  onRestored,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  workbookId: string;
  canEdit: boolean;
  /** Simpan perubahan yang tertunda dulu; false bila gagal. */
  flush: () => Promise<boolean>;
  onRestored: (version: number, tabs: unknown[]) => void;
}) {
  const [rows, setRows] = useState<RevisionRow[] | null>(null);
  const [summary, setSummary] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  async function load() {
    setError(null);
    try {
      const res = await fetch(`/api/lembar-kerja/${workbookId}/revisions`, { cache: "no-store" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? "Riwayat gagal dimuat.");
      setRows(body.revisions);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Riwayat gagal dimuat.");
    }
  }

  useEffect(() => {
    if (open) {
      setRows(null);
      setConfirmId(null);
      setNote(null);
      void load();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, workbookId]);

  async function snapshot() {
    setBusy("snapshot");
    setError(null);
    setNote(null);
    if (!(await flush())) {
      setBusy(null);
      setError("Perubahan terakhir belum tersimpan. Coba lagi sebentar.");
      return;
    }
    try {
      const res = await fetch(`/api/lembar-kerja/${workbookId}/revisions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "snapshot", summary: summary.trim() || null }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? "Snapshot gagal disimpan.");
      setSummary("");
      setNote("Snapshot tersimpan.");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Snapshot gagal disimpan.");
    } finally {
      setBusy(null);
    }
  }

  async function restore(id: string) {
    setBusy(id);
    setError(null);
    setNote(null);
    if (!(await flush())) {
      setBusy(null);
      setError("Perubahan terakhir belum tersimpan. Coba lagi sebentar.");
      return;
    }
    try {
      const res = await fetch(`/api/lembar-kerja/${workbookId}/revisions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "restore", revisionId: id }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? "Versi gagal dipulihkan.");
      onRestored(body.version, body.tabs);
      setConfirmId(null);
      setNote("Versi dipulihkan. Keadaan sebelumnya tersimpan sebagai riwayat.");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Versi gagal dipulihkan.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <SlideOverSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Riwayat Versi"
      subtitle="Snapshot otomatis tersimpan paling sering tiap 10 menit saat ada perubahan."
      dataSheet="sheet-history"
      footer={
        canEdit ? (
          <div className="flex flex-col gap-2 sm:flex-row">
            <input className={FIELD} value={summary} maxLength={120} onChange={(e) => setSummary(e.target.value)} placeholder="Catatan snapshot (opsional)" aria-label="Catatan snapshot" data-sheet-snapshot-note="" />
            <button type="button" className={cn(DLG_PRIMARY, "shrink-0")} onClick={snapshot} disabled={busy !== null} data-sheet-snapshot="">
              {busy === "snapshot" ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Save className="h-4 w-4" aria-hidden />} Simpan Snapshot
            </button>
          </div>
        ) : undefined
      }
    >
      <div className="space-y-3" data-sheet-history="">
        {error && (
          <p className={ERR} role="alert">
            {error}
          </p>
        )}
        {note && (
          <p className="rounded-xl bg-[#EEF5F2] px-3 py-2 text-[13px] text-[#0F4C3A] dark:bg-[#13241E] dark:text-[#A7D7C5]" role="status" data-sheet-history-note="">
            {note}
          </p>
        )}
        {rows === null && !error ? (
          <p className="flex items-center gap-2 text-[13.5px] text-[#4A5D56] dark:text-[#9DB0A8]">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Memuat riwayat…
          </p>
        ) : rows && rows.length === 0 ? (
          <p className="flex items-center gap-2 rounded-2xl border border-dashed border-[#B9CCC3] px-4 py-6 text-[13.5px] text-[#4A5D56] dark:border-[#2A4238] dark:text-[#9DB0A8]">
            <History className="h-4 w-4" aria-hidden /> Belum ada riwayat versi.
          </p>
        ) : (
          <ul className="space-y-2">
            {rows?.map((v) => (
              <li key={v.id} className="rounded-2xl border border-[#E2EAE6] p-3 dark:border-[#1E332B]" data-sheet-revision={v.id}>
                <p className="text-[14px] font-semibold text-[#111C18] dark:text-[#F1F5F3]">{v.summary ?? "Snapshot"}</p>
                <p className="mt-0.5 text-[12.5px] tabular-nums text-[#4A5D56] dark:text-[#9DB0A8]">
                  Versi {v.version} · {fmtWib(v.createdAt)} · {v.byName}
                </p>
                {canEdit &&
                  (confirmId === v.id ? (
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <span className="text-[13px] text-[#92400E] dark:text-[#FBBF24]">Ganti isi Lembar Kerja dengan versi ini?</span>
                      <button type="button" className={DLG_PRIMARY} onClick={() => restore(v.id)} disabled={busy !== null} data-sheet-restore-confirm="">
                        {busy === v.id ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <RotateCcw className="h-4 w-4" aria-hidden />} Ya, Pulihkan
                      </button>
                      <button type="button" className={DLG_SECONDARY} onClick={() => setConfirmId(null)} disabled={busy !== null}>
                        Batal
                      </button>
                    </div>
                  ) : (
                    <button type="button" className={cn(DLG_SECONDARY, "mt-2")} onClick={() => setConfirmId(v.id)} disabled={busy !== null} data-sheet-restore="">
                      <RotateCcw className="h-4 w-4" aria-hidden /> Pulihkan
                    </button>
                  ))}
              </li>
            ))}
          </ul>
        )}
      </div>
    </SlideOverSheet>
  );
}

/** Atur Akses: mode akses, role terpilih, dan divisi workbook. */
export function AccessDialog({
  open,
  onOpenChange,
  workbookId,
  initial,
  canFinance,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  workbookId: string;
  initial: { accessMode: string; allowedRoles: string[]; division: string };
  canFinance: boolean;
  onSaved: (v: { accessMode: string; allowedRoles: string[]; division: string }) => void;
}) {
  const [mode, setMode] = useState(initial.accessMode);
  const [roles, setRoles] = useState<string[]>(initial.allowedRoles);
  const [division, setDivision] = useState(initial.division);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Isi ulang hanya saat dialog dibuka; sinkronisasi data rekan tidak menimpa pilihan yang sedang diubah.
  const initialRef = useRef(initial);
  initialRef.current = initial;
  useEffect(() => {
    if (open) {
      const init = initialRef.current;
      setMode(init.accessMode);
      setRoles(init.allowedRoles.length ? init.allowedRoles : ["SUPER_ADMIN"]);
      setDivision(init.division);
      setError(null);
    }
  }, [open]);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/lembar-kerja/${workbookId}/access`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accessMode: mode, allowedRoles: roles, division }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? "Pengaturan akses gagal disimpan.");
      onSaved(body);
      onOpenChange(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Pengaturan akses gagal disimpan.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent className="max-h-[90dvh] max-w-lg overflow-y-auto" data-sheet-access-dialog="">
        <DialogHeader>
          <DialogTitle>Atur Akses</DialogTitle>
          <DialogDescription>Tentukan siapa yang dapat melihat dan mengedit Lembar Kerja ini.</DialogDescription>
        </DialogHeader>
        <div className="space-y-2" role="radiogroup" aria-label="Mode akses">
          {SHEET_ACCESS_MODES.map((m) => (
            <label
              key={m.key}
              className={cn(
                "flex min-h-[56px] cursor-pointer items-start gap-3 rounded-2xl border px-4 py-3",
                mode === m.key ? "border-[#0F4C3A] bg-[#EEF5F2] dark:border-[#34D399] dark:bg-[#13241E]" : "border-[#E2EAE6] dark:border-[#1E332B]"
              )}
            >
              <input type="radio" name="sheet-access" className="mt-1 h-4 w-4 accent-[#0F4C3A]" checked={mode === m.key} onChange={() => setMode(m.key)} data-sheet-access-option={m.key} />
              <span>
                <span className="block text-[14px] font-semibold text-[#111C18] dark:text-[#F1F5F3]">{m.label}</span>
                <span className="block text-[12.5px] leading-relaxed text-[#4A5D56] dark:text-[#9DB0A8]">{m.hint}</span>
              </span>
            </label>
          ))}
        </div>
        {mode === "ROLE_RESTRICTED" && (
          <fieldset className="mt-3 rounded-2xl border border-[#E2EAE6] p-3 dark:border-[#1E332B]" data-sheet-access-roles="">
            <legend className="px-1 text-[12.5px] font-semibold text-[#4A5D56] dark:text-[#9DB0A8]">Role yang diizinkan</legend>
            <div className="grid gap-1 sm:grid-cols-2">
              {SHEET_ROLE_KEYS.map((r) => (
                <label key={r} className="flex min-h-[44px] items-center gap-2.5 text-[14px] text-[#1F2A27] dark:text-[#E6EEEA]">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-[#0F4C3A]"
                    checked={r === "SUPER_ADMIN" || roles.includes(r)}
                    disabled={r === "SUPER_ADMIN"}
                    onChange={(e) => setRoles((cur) => (e.target.checked ? [...new Set([...cur, r])] : cur.filter((x) => x !== r)))}
                    data-sheet-access-role={r}
                  />
                  {ROLE_META[r].label}
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <label className="mt-3 block">
          <span className="mb-1 block text-[12.5px] font-semibold text-[#4A5D56] dark:text-[#9DB0A8]">Divisi</span>
          <select className={FIELD} value={division} onChange={(e) => setDivision(e.target.value)} data-sheet-access-division="">
            {SHEET_DIVISIONS.filter((d) => d.key !== "KEUANGAN" || canFinance || initial.division === "KEUANGAN").map((d) => (
              <option key={d.key} value={d.key}>
                {d.label}
              </option>
            ))}
          </select>
        </label>
        {error && (
          <p className={cn(ERR, "mt-3")} role="alert">
            {error}
          </p>
        )}
        <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" className={DLG_SECONDARY} onClick={() => onOpenChange(false)} disabled={busy}>
            Batal
          </button>
          <button type="button" className={DLG_PRIMARY} onClick={save} disabled={busy} data-sheet-access-save="">
            {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />} Simpan Akses
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Isi pilihan dropdown sel (satu pilihan per baris atau dipisah koma). */
export function DropdownOptionsDialog({ open, initial, onOpenChange, onApply }: { open: boolean; initial: string[]; onOpenChange: (o: boolean) => void; onApply: (opts: string[]) => void }) {
  const [text, setText] = useState("");
  // Isi ulang hanya saat dialog dibuka — render ulang editor (polling kehadiran) tidak boleh menghapus ketikan.
  const initialRef = useRef(initial);
  initialRef.current = initial;
  useEffect(() => {
    if (open) setText(initialRef.current.join("\n"));
  }, [open]);
  const opts = [...new Set(text.split(/[\n,]/).map((s) => s.trim()).filter(Boolean))].slice(0, 50);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md" data-sheet-dropdown-dialog="">
        <DialogHeader>
          <DialogTitle>Pilihan Dropdown</DialogTitle>
          <DialogDescription>Tulis satu pilihan per baris (atau pisahkan dengan koma). Berlaku untuk sel yang dipilih.</DialogDescription>
        </DialogHeader>
        <textarea
          className="min-h-[140px] w-full rounded-xl border border-[#E2EAE6] bg-white p-3 text-base text-[#1F2A27] outline-none focus:border-[#15634D] focus:ring-2 focus:ring-[#0F4C3A]/20 sm:text-[14px] dark:border-[#1E332B] dark:bg-[#0B1714] dark:text-[#E6EEEA]"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={"Ide\nNaskah\nEditing\nTerbit"}
          aria-label="Pilihan dropdown"
          data-sheet-dropdown-options=""
        />
        <div className="mt-3 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" className={DLG_SECONDARY} onClick={() => onOpenChange(false)}>
            Batal
          </button>
          <button type="button" className={DLG_PRIMARY} disabled={!opts.length} onClick={() => onApply(opts)} data-sheet-dropdown-apply="">
            Terapkan ({opts.length})
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function RenameTabDialog({ open, initial, onOpenChange, onApply, taken }: { open: boolean; initial: string; onOpenChange: (o: boolean) => void; onApply: (name: string) => void; taken: string[] }) {
  const [name, setName] = useState(initial);
  useEffect(() => {
    if (open) setName(initial);
  }, [open, initial]);
  const clean = name.trim();
  const dup = clean.toLowerCase() !== initial.toLowerCase() && taken.some((t) => t.toLowerCase() === clean.toLowerCase());
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm" data-sheet-rename-dialog="">
        <DialogHeader>
          <DialogTitle>Ganti Nama Tab</DialogTitle>
          <DialogDescription>Nama tab dipakai juga pada referensi lintas tab dan sumber data Studio.</DialogDescription>
        </DialogHeader>
        <input className={FIELD} value={name} maxLength={40} onChange={(e) => setName(e.target.value)} aria-label="Nama tab" data-sheet-rename-input="" autoFocus />
        {dup && <p className="mt-2 text-[13px] text-rose-700 dark:text-rose-300">Nama tab sudah dipakai.</p>}
        <div className="mt-3 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" className={DLG_SECONDARY} onClick={() => onOpenChange(false)}>
            Batal
          </button>
          <button type="button" className={DLG_PRIMARY} disabled={!clean || dup} onClick={() => onApply(clean)} data-sheet-rename-apply="">
            Simpan
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function DeleteTabDialog({ open, name, onOpenChange, onConfirm }: { open: boolean; name: string; onOpenChange: (o: boolean) => void; onConfirm: () => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm" data-sheet-delete-tab-dialog="">
        <DialogHeader>
          <DialogTitle>Hapus tab &ldquo;{name}&rdquo;?</DialogTitle>
          <DialogDescription>Isi tab ikut terhapus. Grafik Studio Data yang memakai tab ini akan kehilangan sumber datanya. Anda masih bisa memulihkannya dari Riwayat Versi.</DialogDescription>
        </DialogHeader>
        <div className="mt-2 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" className={DLG_SECONDARY} onClick={() => onOpenChange(false)}>
            Batal
          </button>
          <button type="button" className={DLG_DANGER} onClick={onConfirm} data-sheet-delete-tab-confirm="">
            Hapus Tab
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
