"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  BadgeCheck,
  Copy,
  Hourglass,
  MessageCircle,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldOff,
  Trash2,
  Wallet,
} from "lucide-react";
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
import { notifyWorkspaceMutation } from "@/components/shared/auto-live-sync";
import { accessCodeWaUrl } from "@/lib/academy";
import { cn, formatRupiah, formatTanggalSingkat } from "@/lib/utils";
import {
  ACADEMY_PROGRAMS,
  cmsRequest,
  type AcademyPermissions,
  type ParticipantItem,
} from "@/components/academy/types";
import { useConfirm } from "@/components/shared/confirm-dialog";

type Filter = "ALL" | "PENDING" | "ACTIVE" | "REVOKED";

const STATUS_META: Record<ParticipantItem["status"], { label: string; className: string }> = {
  PENDING: { label: "Menunggu Verifikasi", className: "bg-[#FEF3C7] text-[#92400E]" },
  ACTIVE: { label: "Aktif", className: "bg-[#EEF5F2] text-[#0F4C3A]" },
  REVOKED: { label: "Dicabut", className: "bg-[#767680]/[0.12] text-[#6E6E73]" },
};

const EMPTY_FORM = {
  fullName: "",
  email: "",
  whatsapp: "",
  programName: ACADEMY_PROGRAMS[0].value as string,
  amountPaid: String(ACADEMY_PROGRAMS[0].amount),
};

async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

function SendWaLink({ p, size = "sm" }: { p: ParticipantItem; size?: "sm" | "default" }) {
  return (
    <a
      href={accessCodeWaUrl(p)}
      target="_blank"
      rel="noopener noreferrer"
      data-send-wa={p.id}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[#0F4C3A] font-medium text-white shadow-[0_2px_10px_rgba(15,76,58,0.22)] transition-all hover:bg-[#0B3B2D] active:scale-[0.96]",
        size === "sm" ? "h-8 px-3 text-[12px]" : "h-10 px-4 text-[13px]"
      )}
    >
      <MessageCircle className="h-3.5 w-3.5" strokeWidth={1.75} />
      Kirim Kode ke WA Peserta
    </a>
  );
}

export function ParticipantsTab({
  initial,
  permissions,
}: {
  initial: ParticipantItem[];
  permissions: AcademyPermissions;
}) {
  const router = useRouter();
  const [confirm, confirmDialog] = useConfirm();
  const [items, setItems] = useState(initial);
  const [prevInitial, setPrevInitial] = useState(initial);
  const [filter, setFilter] = useState<Filter>("ALL");
  const [query, setQuery] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [created, setCreated] = useState<ParticipantItem | null>(null);

  // Sinkron dengan data server terbaru (live sync / router.refresh).
  if (prevInitial !== initial) {
    setPrevInitial(initial);
    setItems(initial);
  }

  const canManage = permissions.manageParticipants;

  const summary = useMemo(() => {
    let active = 0;
    let pending = 0;
    let revenue = 0;
    for (const p of items) {
      if (p.status === "ACTIVE") {
        active += 1;
        revenue += p.amountPaid;
      } else if (p.status === "PENDING") pending += 1;
    }
    return { active, pending, revenue, revoked: items.length - active - pending };
  }, [items]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter(
      (p) =>
        (filter === "ALL" || p.status === filter) &&
        (!q || [p.fullName, p.email, p.whatsapp, p.accessCode, p.programName].some((v) => v.toLowerCase().includes(q)))
    );
  }, [items, filter, query]);

  function afterMutation(updated: ParticipantItem | null, removedId?: string) {
    setItems((prev) => {
      if (removedId) return prev.filter((p) => p.id !== removedId);
      if (!updated) return prev;
      const exists = prev.some((p) => p.id === updated.id);
      return exists ? prev.map((p) => (p.id === updated.id ? updated : p)) : [updated, ...prev];
    });
    notifyWorkspaceMutation();
    router.refresh();
  }

  async function runAction(p: ParticipantItem, action: "verify" | "revoke" | "reactivate" | "regenerate") {
    const confirmText: Partial<Record<typeof action, { title: string; description: string; confirmLabel: string }>> = {
      revoke: { title: `Cabut akses ${p.fullName}?`, description: "Peserta tidak bisa lagi membuka materi.", confirmLabel: "Cabut Akses" },
      regenerate: { title: `Buat ulang kode untuk ${p.fullName}?`, description: `Kode lama ${p.accessCode} langsung tidak berlaku.`, confirmLabel: "Buat Kode Baru" },
    };
    const ask = confirmText[action];
    if (ask && !(await confirm({ ...ask, tone: "danger" }))) return;
    setBusyId(p.id);
    setNotice(null);
    const r = await cmsRequest<{ participant: ParticipantItem }>(`/api/academy-cms/participants/${p.id}`, "PATCH", { action });
    setBusyId(null);
    if (!r.ok) {
      setNotice({ tone: "error", text: r.error });
      return;
    }
    const label = {
      verify: `Pembayaran ${p.fullName} terverifikasi. Kode ${r.data.participant.accessCode} aktif — kirim ke WA peserta.`,
      revoke: `Akses ${p.fullName} dicabut.`,
      reactivate: `Akses ${p.fullName} aktif kembali.`,
      regenerate: `Kode baru ${p.fullName}: ${r.data.participant.accessCode}`,
    }[action];
    setNotice({ tone: "ok", text: label });
    afterMutation(r.data.participant);
  }

  async function remove(p: ParticipantItem) {
    if (!(await confirm({ title: `Hapus permanen data ${p.fullName}?`, description: `${p.email} · Tindakan ini tidak bisa dibatalkan.`, confirmLabel: "Hapus Permanen", tone: "danger" }))) return;
    setBusyId(p.id);
    const r = await cmsRequest<{ ok: true }>(`/api/academy-cms/participants/${p.id}`, "DELETE");
    setBusyId(null);
    if (!r.ok) {
      setNotice({ tone: "error", text: r.error });
      return;
    }
    setNotice({ tone: "ok", text: `Data ${p.fullName} dihapus.` });
    afterMutation(null, p.id);
  }

  async function submitCreate(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    setFormError(null);
    const r = await cmsRequest<{ participant: ParticipantItem }>("/api/academy-cms/participants", "POST", {
      ...form,
      amountPaid: Number(form.amountPaid || 0),
    });
    setCreating(false);
    if (!r.ok) {
      setFormError(r.error);
      return;
    }
    setCreated(r.data.participant);
    setForm(EMPTY_FORM);
    afterMutation(r.data.participant);
  }

  return (
    <div className="space-y-5">
      {confirmDialog}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {[
          { label: "Total Peserta Aktif", value: String(summary.active), icon: BadgeCheck, tone: "bg-[#EEF5F2] text-[#0F4C3A]", key: "active" },
          { label: "Menunggu Verifikasi", value: String(summary.pending), icon: Hourglass, tone: "bg-[#FEF3C7] text-[#B45309]", key: "pending" },
          { label: "Estimasi Total Pemasukan", value: formatRupiah(summary.revenue), icon: Wallet, tone: "bg-[#EEF5F2] text-[#15634D]", key: "revenue" },
        ].map((k) => (
          <div key={k.key} className="apple-card p-5" data-kpi={k.key}>
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-medium text-[#6E6E73]">{k.label}</span>
              <span className={cn("flex h-8 w-8 items-center justify-center rounded-xl", k.tone)}>
                <k.icon className="h-4 w-4" strokeWidth={1.75} />
              </span>
            </div>
            <p className="mt-3 font-heading text-[26px] font-bold text-[#1D1D1F] tabular-nums">{k.value}</p>
          </div>
        ))}
      </section>

      {notice && (
        <div
          role="status"
          className={cn(
            "rounded-2xl border px-4 py-3 text-[13.5px]",
            notice.tone === "ok" ? "border-[#0F4C3A]/15 bg-[#EEF5F2] text-[#0F4C3A]" : "border-rose-200 bg-rose-50 text-rose-700"
          )}
        >
          {notice.text}
        </div>
      )}

      <div className="apple-card flex flex-col gap-3 p-4 sm:p-5 xl:flex-row xl:items-center xl:justify-between">
        <div className="-mx-1 min-w-0 overflow-x-auto px-1 pb-0.5">
          <SegmentedControl
            className="flex-nowrap whitespace-nowrap"
            value={filter}
            onChange={setFilter}
            options={[
              { value: "ALL", label: `Semua (${items.length})` },
              { value: "PENDING", label: `Menunggu Verifikasi (${summary.pending})` },
              { value: "ACTIVE", label: `Aktif (${summary.active})` },
              { value: "REVOKED", label: `Dicabut (${summary.revoked})` },
            ]}
          />
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative sm:w-60">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E6E73]" strokeWidth={1.75} />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari nama, email, kode"
              aria-label="Cari peserta"
              className="h-10 pl-9"
            />
          </div>
          {canManage && (
            <Button
              data-fab-action=""
              data-fab-label="Tambah Peserta Manual"
              type="button"
              variant="filled"
              shape="capsule"
              onClick={() => {
                setCreated(null);
                setFormError(null);
                setCreateOpen(true);
              }}
            >
              <Plus className="h-4 w-4" strokeWidth={1.75} />
              Tambah Peserta Manual
            </Button>
          )}
        </div>
      </div>

      {!canManage && (
        <p className="rounded-2xl bg-[#767680]/[0.08] px-4 py-3 text-[13px] text-[#6E6E73]">
          Mode baca saja: verifikasi pembayaran & kode akses dikelola oleh Alfatih, Novita, dan Aywa.
        </p>
      )}

      <div className="apple-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] border-collapse text-left">
            <thead>
              <tr className="border-b border-black/[0.06] bg-[#FAFAFB] text-[12px] font-semibold uppercase tracking-wider text-[#6E6E73]">
                <th className="px-5 py-3.5">Peserta</th>
                <th className="px-4 py-3.5">Program &amp; Nominal</th>
                <th className="px-4 py-3.5">Kode Akses</th>
                <th className="px-4 py-3.5">Status</th>
                <th className="px-4 py-3.5">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/[0.06] text-[14px]">
              {visible.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-[#6E6E73]">
                    {items.length === 0
                      ? "Belum ada peserta. Pendaftar dari website akan muncul di sini dengan status Menunggu Verifikasi."
                      : "Tidak ada peserta pada filter ini."}
                  </td>
                </tr>
              ) : (
                visible.map((p) => {
                  const meta = STATUS_META[p.status];
                  const busy = busyId === p.id;
                  return (
                    <tr key={p.id} className="align-top transition-colors hover:bg-[#FAFAFB]" data-participant={p.email}>
                      <td className="px-5 py-3.5">
                        <p className="font-medium text-[#1D1D1F]">{p.fullName}</p>
                        <p className="mt-0.5 break-all text-[12px] text-[#6E6E73]">{p.email}</p>
                        <p className="text-[12px] text-[#6E6E73] tabular-nums">{p.whatsapp}</p>
                        <p className="mt-0.5 text-[11.5px] text-[#6E6E73]/80 tabular-nums">
                          {p.source === "manual" ? "Ditambah manual" : "Daftar via website"} · {formatTanggalSingkat(p.createdAt)}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="text-[13px] text-[#1D1D1F]">{p.programName}</p>
                        <p className="font-heading text-[13px] font-semibold text-[#0F4C3A] tabular-nums">{formatRupiah(p.amountPaid)}</p>
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={cn(
                            "inline-block whitespace-nowrap rounded-[8px] bg-[#F5F5F7] px-2 py-1 font-mono text-[12.5px] font-semibold tracking-[0.06em]",
                            p.status === "ACTIVE" ? "text-[#1D1D1F]" : "text-[#6E6E73] line-through decoration-[#6E6E73]/40"
                          )}
                        >
                          {p.accessCode}
                        </span>
                        {p.status === "PENDING" && <p className="mt-1 text-[11.5px] text-[#B45309]">Belum aktif</p>}
                      </td>
                      <td className="px-4 py-3.5">
                        <Badge className={meta.className}>{meta.label}</Badge>
                        {p.verifiedBy && p.status !== "PENDING" && (
                          <p className="mt-1 text-[11.5px] text-[#6E6E73]">oleh {p.verifiedBy.name}</p>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap gap-1.5">
                          {canManage && p.status === "PENDING" && (
                            <Button
                              type="button"
                              size="sm"
                              shape="square"
                              disabled={busy}
                              onClick={() => runAction(p, "verify")}
                              className="h-8 px-3 text-[12px]"
                              data-verify={p.id}
                            >
                              <BadgeCheck className="h-3.5 w-3.5" strokeWidth={1.75} />
                              Verifikasi &amp; Aktifkan
                            </Button>
                          )}
                          {p.status === "ACTIVE" && (
                            <>
                              <Button
                                type="button"
                                size="sm"
                                shape="square"
                                variant="gray"
                                className="h-8 px-3 text-[12px]"
                                onClick={async () =>
                                  setNotice(
                                    (await copy(p.accessCode))
                                      ? { tone: "ok", text: `Kode ${p.accessCode} disalin.` }
                                      : { tone: "error", text: "Gagal menyalin kode." }
                                  )
                                }
                              >
                                <Copy className="h-3.5 w-3.5" strokeWidth={1.75} />
                                Salin Kode
                              </Button>
                              {canManage && <SendWaLink p={p} />}
                              {canManage && (
                                <Button type="button" size="sm" shape="square" variant="gray" disabled={busy} onClick={() => runAction(p, "regenerate")} className="h-8 px-3 text-[12px]">
                                  <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} />
                                  Buat Ulang Kode
                                </Button>
                              )}
                              {canManage && (
                                <Button type="button" size="sm" shape="square" variant="destructive" disabled={busy} onClick={() => runAction(p, "revoke")} className="h-8 px-3 text-[12px]">
                                  <ShieldOff className="h-3.5 w-3.5" strokeWidth={1.75} />
                                  Cabut Akses
                                </Button>
                              )}
                            </>
                          )}
                          {canManage && p.status === "REVOKED" && (
                            <Button type="button" size="sm" shape="square" variant="tinted" disabled={busy} onClick={() => runAction(p, "reactivate")} className="h-8 px-3 text-[12px]">
                              <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
                              Aktifkan Kembali
                            </Button>
                          )}
                          {permissions.deleteParticipants && (
                            <Button type="button" size="sm" shape="square" variant="ghost" disabled={busy} onClick={() => remove(p)} className="h-8 px-3 text-[12px]" aria-label={`Hapus ${p.fullName}`}>
                              <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                              Hapus
                            </Button>
                          )}
                          {!canManage && p.status !== "ACTIVE" && <span className="text-[12px] text-[#6E6E73]">—</span>}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-h-[92vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Tambah Peserta Manual</DialogTitle>
            <DialogDescription>
              Untuk peserta yang pembayarannya sudah dicek. Kode akses <span className="whitespace-nowrap">KK-AI-XXXX</span> dibuat otomatis dan langsung aktif.
            </DialogDescription>
          </DialogHeader>

          {created ? (
            <div className="space-y-4" data-created>
              <div className="rounded-2xl bg-[#EEF5F2] p-4">
                <p className="text-[12.5px] text-[#0F4C3A]">Kode akses untuk {created.fullName}</p>
                <p className="mt-1 font-mono text-[26px] font-bold tracking-[0.1em] text-[#0F4C3A]">{created.accessCode}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <SendWaLink p={created} size="default" />
                <Button
                  type="button"
                  variant="gray"
                  shape="roundedRect"
                  onClick={async () => {
                    await copy(created.accessCode);
                  }}
                >
                  <Copy className="h-4 w-4" strokeWidth={1.75} />
                  Salin Kode
                </Button>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="plain" shape="roundedRect" onClick={() => setCreated(null)}>
                  Tambah Lagi
                </Button>
                <Button type="button" shape="roundedRect" onClick={() => setCreateOpen(false)}>
                  Selesai
                </Button>
              </div>
            </div>
          ) : (
            <form onSubmit={submitCreate} className="space-y-4">
              {formError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[13px] text-rose-700">{formError}</div>
              )}
              <div>
                <Label htmlFor="acFullName">Nama Lengkap</Label>
                <Input id="acFullName" required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} placeholder="Sesuai nama untuk e-sertifikat" />
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="acEmail">Email</Label>
                  <Input id="acEmail" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="nama@email.com" />
                </div>
                <div>
                  <Label htmlFor="acWa">Nomor WhatsApp</Label>
                  <Input id="acWa" type="tel" required value={form.whatsapp} onChange={(e) => setForm({ ...form, whatsapp: e.target.value })} placeholder="0812-3456-7890" className="tabular-nums" />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1.4fr_1fr]">
                <div>
                  <Label>Program</Label>
                  <PopUpSelect
                    value={form.programName}
                    onValueChange={(v) => {
                      const prog = ACADEMY_PROGRAMS.find((p) => p.value === v);
                      setForm({ ...form, programName: v, amountPaid: String(prog?.amount ?? form.amountPaid) });
                    }}
                    options={ACADEMY_PROGRAMS.map((p) => ({ value: p.value, label: p.value }))}
                    ariaLabel="Program"
                    variant="field"
                    shape="roundedRect"
                    className="w-full"
                  />
                </div>
                <div>
                  <Label htmlFor="acAmount">Nominal Bayar (Rp)</Label>
                  <Input id="acAmount" type="number" min={0} step={500} required value={form.amountPaid} onChange={(e) => setForm({ ...form, amountPaid: e.target.value })} className="tabular-nums" />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="plain" shape="roundedRect" onClick={() => setCreateOpen(false)}>
                  Batal
                </Button>
                <Button type="submit" shape="roundedRect" disabled={creating}>
                  {creating ? "Menyimpan..." : "Buat Kode Akses"}
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
