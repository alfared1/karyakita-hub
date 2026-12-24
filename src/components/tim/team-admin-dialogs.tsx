"use client";

import React, { useEffect, useId, useState } from "react";
import { Loader2, UserPlus } from "lucide-react";
import { Role } from "@prisma/client";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { MobileSheet, useIsMobile } from "@/components/shared/mobile-sheet";
import { ROLE_META } from "@/lib/constants";
import { CO_FOUNDER_QUOTA, TEAM_UNITS, createMemberSchema } from "@/lib/team-admin-shared";
import { cn } from "@/lib/utils";

const FIELD =
  "w-full rounded-[12px] border border-[rgba(15,76,58,0.16)] bg-white px-3 py-2.5 text-base text-[#18221F] outline-none placeholder:text-[#94A3B8] focus:border-[#0F4C3A] focus:ring-2 focus:ring-[#0F4C3A]/15 md:text-[14px]";
const LABEL = "mb-1.5 block text-[12.5px] font-semibold text-[#334155]";
const BTN_OUTLINE =
  "inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[12px] border border-[rgba(15,76,58,0.18)] bg-white px-4 text-[14px] font-semibold text-[#0F4C3A] transition-colors hover:bg-[#F3F8F6] active:scale-[0.98]";
const actionClass = (tone: "emerald" | "amber") =>
  cn(
    "inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[12px] px-4 text-[14px] font-semibold text-white transition-colors md:min-h-[44px] md:w-auto",
    tone === "amber"
      ? "bg-[#B45309] hover:bg-[#92400E] disabled:bg-[#B45309]/30"
      : "bg-[#0F4C3A] hover:bg-[#0B3B2D] disabled:bg-[#0F4C3A]/30",
  );

/** Label peran untuk anggota baru: "Co-Founder" pada MEMBER hanya tepat untuk Mitra Pendiri. */
export const memberRoleLabel = (role: Role, isCoFounder: boolean) =>
  role === Role.MEMBER && !isCoFounder ? "Anggota Tim" : ROLE_META[role]?.label ?? role;

const ROLE_OPTIONS: { value: Role; label: string }[] = [
  { value: Role.MEMBER, label: "Anggota (akses standar)" },
  { value: Role.TECH_CRM, label: ROLE_META.TECH_CRM.label },
  { value: Role.OPS_ADMIN, label: ROLE_META.OPS_ADMIN.label },
  { value: Role.FINANCE_ADMIN, label: ROLE_META.FINANCE_ADMIN.label },
  { value: Role.SUPER_ADMIN, label: ROLE_META.SUPER_ADMIN.label },
];

function ResponsiveDialog({
  open,
  onOpenChange,
  title,
  description,
  dataKey,
  body,
  action,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title: string;
  description?: string;
  dataKey: string;
  body: React.ReactNode;
  action: React.ReactNode;
}) {
  const mobile = useIsMobile();
  if (mobile) {
    return (
      <MobileSheet
        open={open}
        onOpenChange={onOpenChange}
        title={title}
        description={description}
        dataSheet={dataKey}
        footerClassName="pb-[calc(1rem+env(safe-area-inset-bottom))]"
        footer={action}
      >
        {body}
      </MobileSheet>
    );
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[520px]" data-team-dialog={dataKey}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description ? <DialogDescription>{description}</DialogDescription> : <DialogDescription className="sr-only">{title}</DialogDescription>}
        </DialogHeader>
        {body}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className={BTN_OUTLINE} onClick={() => onOpenChange(false)}>
            Batal
          </button>
          {action}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ErrorNote({ error }: { error: string | null }) {
  if (!error) return null;
  return (
    <p role="alert" className="rounded-[12px] bg-[#FFF1F2] px-3 py-2 text-[13px] font-medium text-[#9F1239]" data-team-error="">
      {error}
    </p>
  );
}

async function send(url: string, method: "POST" | "PATCH", body?: unknown) {
  const res = await fetch(url, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: "same-origin",
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, data: data as { error?: string; message?: string } };
}

export function AddMemberDialog({
  open,
  onOpenChange,
  founderCount,
  onDone,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  founderCount: number;
  onDone: (message: string) => void | Promise<void>;
}) {
  const formId = useId();
  const blank = { fullName: "", name: "", title: "", unit: "" as string, role: Role.MEMBER as Role, isCoFounder: false, email: "" };
  const [f, setF] = useState(blank);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const quotaFull = founderCount >= CO_FOUNDER_QUOTA;

  useEffect(() => {
    if (!open) {
      setF(blank);
      setError(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const parsed = createMemberSchema.safeParse({ ...f, isCoFounder: quotaFull ? false : f.isCoFounder });
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((p) => ({ ...p, [k]: v }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!parsed.success || saving) return;
    setSaving(true);
    setError(null);
    try {
      const { ok, data } = await send("/api/admin/team", "POST", parsed.data);
      if (!ok) {
        setError(data.error ?? "Gagal menambahkan anggota.");
        return;
      }
      await onDone(data.message ?? "Anggota ditambahkan.");
    } catch {
      setError("Koneksi terputus. Coba lagi.");
    } finally {
      setSaving(false);
    }
  }

  const body = (
    <form id={formId} onSubmit={submit} className="space-y-3.5" data-add-member-form="">
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className={LABEL} htmlFor={`${formId}-full`}>
            Nama Lengkap <span className="text-[#9F1239]">*</span>
          </label>
          <input id={`${formId}-full`} className={FIELD} value={f.fullName} onChange={(e) => set("fullName", e.target.value)} maxLength={80} autoComplete="off" data-member-fullname="" />
        </div>
        <div>
          <label className={LABEL} htmlFor={`${formId}-name`}>
            Nama Panggilan <span className="text-[#9F1239]">*</span>
          </label>
          <input id={`${formId}-name`} className={FIELD} value={f.name} onChange={(e) => set("name", e.target.value)} maxLength={24} autoComplete="off" placeholder="Mis. Rafi" data-member-name="" />
        </div>
        <div>
          <label className={LABEL} htmlFor={`${formId}-title`}>Jabatan</label>
          <input id={`${formId}-title`} className={FIELD} value={f.title} onChange={(e) => set("title", e.target.value)} maxLength={80} autoComplete="off" placeholder="Mis. Kontributor Desain" data-member-title="" />
        </div>
        <div>
          <label className={LABEL} htmlFor={`${formId}-unit`}>
            Unit Layanan <span className="text-[#9F1239]">*</span>
          </label>
          <select id={`${formId}-unit`} className={FIELD} value={f.unit} onChange={(e) => set("unit", e.target.value)} data-member-unit="">
            <option value="" disabled>
              Pilih unit
            </option>
            {TEAM_UNITS.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={LABEL} htmlFor={`${formId}-role`}>
            Peran Akses <span className="text-[#9F1239]">*</span>
          </label>
          <select id={`${formId}-role`} className={FIELD} value={f.role} onChange={(e) => set("role", e.target.value as Role)} data-member-role="">
            {ROLE_OPTIONS.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-2">
          <label className={LABEL} htmlFor={`${formId}-email`}>Gmail awal (opsional)</label>
          <input
            id={`${formId}-email`}
            type="email"
            inputMode="email"
            className={FIELD}
            value={f.email}
            onChange={(e) => set("email", e.target.value)}
            maxLength={120}
            autoComplete="off"
            placeholder="nama@gmail.com"
            data-member-email=""
          />
          <p className="mt-1 text-[12px] text-[#8A9792]">Kosongkan bila anggota akan mengklaim slotnya sendiri lewat Onboarding.</p>
        </div>
      </div>

      <label
        className={cn(
          "flex items-start gap-3 rounded-[14px] border p-3",
          quotaFull ? "border-[#0F4C3A]/10 bg-[#F8FAF9]" : "border-[#0F4C3A]/15 bg-white",
        )}
      >
        <input
          type="checkbox"
          className="mt-0.5 h-5 w-5 shrink-0 accent-[#0F4C3A]"
          checked={!quotaFull && f.isCoFounder}
          disabled={quotaFull}
          onChange={(e) => set("isCoFounder", e.target.checked)}
          data-member-cofounder=""
        />
        <span className="min-w-0 text-[13px] leading-snug text-[#334155]">
          <span className="block font-semibold text-[#18221F]">
            Mitra Pendiri (Co-Founder) · {founderCount}/{CO_FOUNDER_QUOTA}
          </span>
          {quotaFull
            ? "Kuota 7 Mitra Pendiri sudah penuh. Anggota baru tercatat sebagai anggota tim, sehingga porsi 60% Syirkah 'Abdan tetap 1/7 untuk tiap pendiri."
            : "Biarkan kosong untuk anggota tim, kontributor, atau intern."}
        </span>
      </label>

      <ErrorNote error={error} />
    </form>
  );

  const action = (
    <button type="submit" form={formId} disabled={!parsed.success || saving} className={actionClass("emerald")} data-member-save="">
      {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />} Simpan Anggota
    </button>
  );

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Tambah Anggota Tim"
      description="Tugas, artikel, dan pembukuan bisa langsung ditautkan ke anggota baru."
      dataKey="add-member"
      body={body}
      action={action}
    />
  );
}

export function EditMemberDialog({
  member,
  onOpenChange,
  onDone,
}: {
  member: { id: string; name: string; title: string | null; unit: string | null } | null;
  onOpenChange: (v: boolean) => void;
  onDone: (message: string) => void | Promise<void>;
}) {
  const formId = useId();
  const [title, setTitle] = useState("");
  const [unit, setUnit] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setTitle(member?.title ?? "");
    setUnit(member?.unit ?? "");
    setError(null);
  }, [member]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!member || saving) return;
    setSaving(true);
    setError(null);
    try {
      const { ok, data } = await send(`/api/admin/team/${member.id}`, "PATCH", { title: title.trim() || null, unit: unit || null });
      if (!ok) {
        setError(data.error ?? "Gagal menyimpan perubahan.");
        return;
      }
      await onDone(`Data ${member.name} diperbarui.`);
    } catch {
      setError("Koneksi terputus. Coba lagi.");
    } finally {
      setSaving(false);
    }
  }

  const body = (
    <form id={formId} onSubmit={submit} className="space-y-3.5">
      <div>
        <label className={LABEL} htmlFor={`${formId}-title`}>Jabatan</label>
        <input id={`${formId}-title`} className={FIELD} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} autoComplete="off" data-edit-title="" />
      </div>
      <div>
        <label className={LABEL} htmlFor={`${formId}-unit`}>Unit Layanan</label>
        <select id={`${formId}-unit`} className={FIELD} value={unit} onChange={(e) => setUnit(e.target.value)} data-edit-unit="">
          <option value="">Belum diatur</option>
          {TEAM_UNITS.map((u) => (
            <option key={u} value={u}>
              {u}
            </option>
          ))}
        </select>
      </div>
      <ErrorNote error={error} />
    </form>
  );

  return (
    <ResponsiveDialog
      open={Boolean(member)}
      onOpenChange={onOpenChange}
      title={member ? `Ubah Data ${member.name}` : "Ubah Data"}
      description="Perubahan tercatat di Riwayat Perubahan Tim."
      dataKey="edit-member"
      body={body}
      action={
        <button type="submit" form={formId} disabled={saving} className={actionClass("emerald")} data-edit-save="">
          {saving && <Loader2 className="h-4 w-4 animate-spin" />} Simpan Perubahan
        </button>
      }
    />
  );
}

export interface ConfirmRequest {
  key: string;
  title: string;
  message: React.ReactNode;
  confirmLabel: string;
  tone: "emerald" | "amber";
  run: () => Promise<{ ok: boolean; error?: string; message?: string }>;
}

export function ConfirmActionDialog({
  request,
  onOpenChange,
  onDone,
}: {
  request: ConfirmRequest | null;
  onOpenChange: (v: boolean) => void;
  onDone: (message: string) => void | Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => setError(null), [request]);

  async function confirm() {
    if (!request || busy) return;
    setBusy(true);
    setError(null);
    try {
      const r = await request.run();
      if (!r.ok) {
        setError(r.error ?? "Aksi gagal.");
        return;
      }
      await onDone(r.message ?? "Berhasil.");
    } catch {
      setError("Koneksi terputus. Coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <ResponsiveDialog
      open={Boolean(request)}
      onOpenChange={onOpenChange}
      title={request?.title ?? ""}
      dataKey={request?.key ?? "confirm"}
      body={
        <div className="space-y-3">
          <div className="rounded-[12px] bg-[#F8FAF9] px-3.5 py-3 text-[13.5px] leading-relaxed text-[#334155]">{request?.message}</div>
          <ErrorNote error={error} />
        </div>
      }
      action={
        <button type="button" onClick={confirm} disabled={busy} className={actionClass(request?.tone ?? "emerald")} data-confirm-action={request?.key ?? ""}>
          {busy && <Loader2 className="h-4 w-4 animate-spin" />} {request?.confirmLabel}
        </button>
      }
    />
  );
}

export { send as teamRequest };
