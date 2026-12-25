"use client";

import React, { useEffect, useId, useState } from "react";
import Link from "next/link";
import { CalendarCheck2, Check, Loader2, Share2, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { MobileSheet, useIsMobile } from "@/components/shared/mobile-sheet";
import { UserAvatar } from "@/components/shared/user-avatar";
import { ExpandableTextarea } from "@/components/ui/expandable-textarea";
import { whatsAppShareUrl } from "@/lib/shareTaskToWhatsApp";
import {
  MEETING_TYPES,
  MEETING_TYPE_LABEL,
  formatMeetingInviteWhatsApp,
  meetingInputSchema,
  meetingWhen,
  type MeetingDTO,
  type MeetingMember,
  type MeetingType,
} from "@/lib/monev-meeting-shared";

const FIELD =
  "h-11 w-full rounded-2xl border border-[#0F4C3A]/15 bg-white px-3.5 text-base text-[#0F172A] outline-none transition-colors placeholder:text-[#94A3B8] focus:border-[#0F4C3A]/40 focus:ring-2 focus:ring-[#0F4C3A]/15 md:h-10 md:rounded-xl md:text-[14px]";
const LABEL = "mb-1.5 block text-[12.5px] font-semibold text-[#475569]";
const BTN_PRIMARY =
  "inline-flex h-11 w-full min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl bg-[#0F4C3A] px-4 text-sm font-semibold text-white transition hover:bg-[#15634D] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/40 disabled:opacity-60";
const BTN_SECONDARY =
  "inline-flex h-11 w-full min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl border border-[#0F4C3A]/15 bg-[#F2F7F5] px-3 text-sm font-semibold text-[#0F4C3A] transition hover:bg-[#EEF5F2] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/30";

/** Tipe rapat yang ditawarkan saat merencanakan (sesuai urutan kebiasaan tim). */
const PLAN_TYPES: MeetingType[] = ["MINGGUAN", "BULANAN", "SPRINT_REVIEW", "TARGET_PUBLIKASI", "ADHOC"];

/** Buka undangan rapat di WhatsApp (wa.me) untuk rencana Monev. */
export function shareMeetingInvite(m: MeetingDTO) {
  window.open(whatsAppShareUrl(formatMeetingInviteWhatsApp(m, window.location.origin)), "_blank", "noopener,noreferrer");
}

type Draft = { title: string; date: string; time: string; meetingType: MeetingType; locationOrLink: string; attendeeIds: string[]; agenda: string };

/**
 * Form ringkas "Buat Rencana / Jadwal Monev" (status PLANNED): tanggal terisi dari kalender,
 * notulensi/keputusan/foto belum diperlukan. Setelah tersimpan, tampil pintasan undangan WA.
 * Dipakai di Kalender Beranda dan di halaman Media & Monev.
 */
export function MonevPlanForm({
  open,
  date,
  members,
  currentUserId,
  onClose,
  onSaved,
}: {
  open: boolean;
  /** `YYYY-MM-DD` (WIB) dari tanggal terpilih. */
  date: string;
  members: MeetingMember[];
  currentUserId: string;
  onClose: () => void;
  onSaved: (m: MeetingDTO) => void;
}) {
  const mobile = useIsMobile();
  const uid = useId();
  const formId = `monev-plan-${uid}`;
  const fresh = (): Draft => ({
    title: "",
    date,
    time: "19:30",
    meetingType: "MINGGUAN",
    locationOrLink: "",
    attendeeIds: members.length ? members.map((m) => m.id) : [currentUserId],
    agenda: "",
  });
  const [d, setD] = useState<Draft>(fresh);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<MeetingDTO | null>(null);

  useEffect(() => {
    if (!open) return;
    setD(fresh());
    setError(null);
    setSaved(null);
    // Isian awal hanya dibentuk ulang saat form dibuka / tanggal berubah.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, date]);

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));
  const toggleAttendee = (id: string) => set("attendeeIds", d.attendeeIds.includes(id) ? d.attendeeIds.filter((x) => x !== id) : [...d.attendeeIds, id]);

  async function submit(e?: React.FormEvent) {
    e?.preventDefault();
    if (saving) return;
    setError(null);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date) || !/^\d{2}:\d{2}$/.test(d.time)) {
      setError("Isi tanggal dan jam rencana Monev.");
      return;
    }
    const payload = {
      title: d.title,
      meetingDate: `${d.date}T${d.time}:00+07:00`,
      meetingType: d.meetingType,
      status: "PLANNED" as const,
      locationOrLink: d.locationOrLink.trim() || null,
      attendeeIds: d.attendeeIds,
      agendaSummary: d.agenda,
      decisions: "",
      actionItems: [],
      proofPhotos: [],
    };
    const parsed = meetingInputSchema.safeParse(payload);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Data rencana belum lengkap.");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/monev/meetings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(data?.error ?? "Rencana Monev gagal disimpan.");
        return;
      }
      setSaved(data.meeting as MeetingDTO);
      onSaved(data.meeting as MeetingDTO);
    } catch {
      setError("Koneksi terputus. Coba lagi.");
    } finally {
      setSaving(false);
    }
  }

  const close = () => !saving && onClose();

  const fields = (
    <div className="space-y-4">
      <div>
        <label className={LABEL} htmlFor={`${formId}-title`}>Judul Agenda Monev</label>
        <input id={`${formId}-title`} value={d.title} onChange={(e) => set("title", e.target.value)} placeholder="Contoh: Monev Pekan 4 — Evaluasi Prospek & Konten" className={FIELD} data-plan-field="title" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="min-w-0">
          <label className={LABEL} htmlFor={`${formId}-date`}>Tanggal</label>
          <input id={`${formId}-date`} type="date" value={d.date} onChange={(e) => set("date", e.target.value)} className={FIELD} data-plan-field="date" />
        </div>
        <div className="min-w-0">
          <label className={LABEL} htmlFor={`${formId}-time`}>Jam (WIB)</label>
          <input id={`${formId}-time`} type="time" value={d.time} onChange={(e) => set("time", e.target.value)} className={FIELD} data-plan-field="time" />
        </div>
      </div>
      <div>
        <span className={LABEL} id={`${formId}-type-label`}>Tipe</span>
        <div role="radiogroup" aria-labelledby={`${formId}-type-label`} className="flex flex-wrap gap-2" data-plan-types="">
          {PLAN_TYPES.filter((t) => (MEETING_TYPES as readonly string[]).includes(t)).map((t) => {
            const on = d.meetingType === t;
            return (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => set("meetingType", t)}
                data-plan-type={t}
                className={cn(
                  "inline-flex h-10 items-center rounded-full border px-3.5 text-[13px] font-semibold transition-colors",
                  on ? "border-[#0F4C3A] bg-[#0F4C3A] text-white" : "border-[#0F4C3A]/15 bg-white text-[#334155] hover:bg-[#F2F7F5]"
                )}
              >
                {MEETING_TYPE_LABEL[t]}
              </button>
            );
          })}
        </div>
      </div>
      <div>
        <label className={LABEL} htmlFor={`${formId}-loc`}>Link Google Meet / Lokasi</label>
        <input id={`${formId}-loc`} value={d.locationOrLink} onChange={(e) => set("locationOrLink", e.target.value)} placeholder="https://meet.google.com/… atau Ruang Rapat Kampus" className={FIELD} data-plan-field="location" />
      </div>
      <div>
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <span className={cn(LABEL, "mb-0 flex items-center gap-1.5")}><Users className="h-3.5 w-3.5" /> Peserta Tim</span>
          <span className="text-[12px] tabular-nums text-[#64748B]">{d.attendeeIds.length} dipilih</span>
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Pilih peserta rapat" data-plan-attendees="">
          {members.map((mb) => {
            const on = d.attendeeIds.includes(mb.id);
            return (
              <button
                key={mb.id}
                type="button"
                aria-pressed={on}
                onClick={() => toggleAttendee(mb.id)}
                data-plan-attendee={mb.id}
                className={cn(
                  "inline-flex min-h-[40px] items-center gap-1.5 rounded-full border py-1 pl-1 pr-3 text-[13px] font-semibold transition-colors",
                  on ? "border-[#0F4C3A] bg-[#0F4C3A] text-white" : "border-[#0F4C3A]/15 bg-white text-[#334155] hover:bg-[#F2F7F5]"
                )}
              >
                <UserAvatar name={mb.name} avatarColor={mb.avatarColor ?? "#0F4C3A"} size="sm" className="h-7 w-7" />
                {mb.name}
                {on && <Check className="h-3.5 w-3.5" />}
              </button>
            );
          })}
        </div>
      </div>
      <ExpandableTextarea
        id={`${formId}-agenda`}
        label="Catatan Agenda Awal"
        value={d.agenda}
        maxLength={20000}
        showCount={false}
        minHeightClassName="min-h-[96px]"
        onValueChange={(v) => set("agenda", v)}
        placeholder="Poin yang akan dibahas, bahan yang perlu disiapkan tiap divisi…"
        data-plan-field="agenda"
      />
      {error && <p role="alert" className="rounded-xl bg-[#FEF6E7] px-3 py-2 text-[13px] font-medium text-[#92400E]" data-plan-error="">{error}</p>}
    </div>
  );

  const success = saved && (
    <div className="space-y-4 py-1" data-plan-saved={saved.id}>
      <div className="flex items-start gap-3 rounded-2xl bg-[#E0F2FE] p-3.5">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#0284C7] text-white">
          <CalendarCheck2 className="h-5 w-5" strokeWidth={1.9} />
        </span>
        <div className="min-w-0">
          <p className="font-heading text-[15px] font-semibold text-[#0F172A]">Rencana Monev tersimpan</p>
          <p className="mt-0.5 break-words text-[13px] text-[#475569]">{saved.title}</p>
          <p className="mt-0.5 text-[12.5px] text-[#64748B]">{meetingWhen(saved.meetingDate)}</p>
        </div>
      </div>
      <p className="text-[13px] leading-relaxed text-[#475569]">
        Rencana tampil di Kalender Beranda dan di blok <span className="font-semibold">Jadwal &amp; Rencana Monev Mendatang</span> halaman Media &amp; Monev. Bagikan undangannya ke Grup WA tim sekarang.
      </p>
    </div>
  );

  const footer = saved ? (
    <div className="grid w-full grid-cols-2 gap-2.5">
      <Link href={`/monev?tab=meeting`} onClick={onClose} className={BTN_SECONDARY} data-plan-open-monev="">
        Lihat di Monev
      </Link>
      <button type="button" onClick={() => shareMeetingInvite(saved)} className={BTN_PRIMARY} data-plan-share="">
        <Share2 className="h-4 w-4" /> Bagikan Undangan ke WA
      </button>
    </div>
  ) : (
    <div className="grid w-full grid-cols-2 gap-2.5">
      <button type="button" onClick={close} className={BTN_SECONDARY}>Batal</button>
      <button type="submit" form={formId} disabled={saving} className={BTN_PRIMARY} data-plan-save="">
        {saving && <Loader2 className="h-4 w-4 animate-spin" />} Simpan Rencana
      </button>
    </div>
  );

  const body = saved ? success : (
    <form id={formId} onSubmit={submit} noValidate className="pb-1">
      {fields}
    </form>
  );

  const title = saved ? "Rencana Monev Terjadwal" : "Buat Rencana / Jadwal Monev";
  const description = saved ? "Undang tim lewat Grup WhatsApp" : "Notulensi, keputusan & foto bukti dilengkapi setelah rapat";

  if (mobile) {
    return (
      <MobileSheet open={open} onOpenChange={(o) => !o && close()} title={title} description={description} dataSheet="monev-plan" footer={footer}>
        {body}
      </MobileSheet>
    );
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent className="flex max-h-[90vh] max-w-xl flex-col overflow-hidden rounded-3xl p-0" data-monev-plan-dialog="">
        <DialogHeader className="mb-0 shrink-0 border-b border-black/[0.06] px-6 pb-4 pr-14 pt-6">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">{body}</div>
        <div className="flex shrink-0 justify-end border-t border-black/[0.06] px-6 py-4">
          <div className="w-full max-w-sm">{footer}</div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
