"use client";

import React, { useEffect, useId, useMemo, useState } from "react";
import { CalendarClock, CalendarPlus, Check, ChevronDown, ClipboardList, NotebookPen, Copy, Download, ExternalLink, Loader2, MapPin, Pencil, Plus, Search, Share2, Trash2, Users, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { MobileSheet, useIsMobile } from "@/components/shared/mobile-sheet";
import { UserAvatar } from "@/components/shared/user-avatar";
import { whatsAppShareUrl } from "@/lib/shareTaskToWhatsApp";
import { MeetingPhotoField, MeetingPhotoLightbox, MeetingPhotoStrip, downloadPhotos, photoSlotsFrom, type PhotoSlot } from "@/components/monev/meeting-photos";
import {
  MEETING_FILTERS,
  MEETING_TYPES,
  MEETING_TYPE_LABEL,
  type MeetingActionItem,
  type MeetingDTO,
  type MeetingMember,
  type MeetingType,
  actionProgress,
  canCreateMeeting,
  canEditMeeting,
  formatMeetingWhatsApp,
  isMeetingLink,
  meetingInputSchema,
  meetingWhen,
  shortYmd,
} from "@/lib/monev-meeting-shared";
import { ExpandableTextarea } from "@/components/ui/expandable-textarea";
import { MonevPlanForm, shareMeetingInvite } from "@/components/monev/monev-plan-form";
import { notifyWorkspaceMutation } from "@/components/shared/auto-live-sync";

type CurrentUser = { id: string; role: string; name: string };

const FIELD =
  "h-11 w-full rounded-2xl border border-[#0F4C3A]/15 bg-white px-3.5 text-base text-[#0F172A] outline-none transition-colors placeholder:text-[#94A3B8] focus:border-[#0F4C3A]/40 focus:ring-2 focus:ring-[#0F4C3A]/15 md:h-10 md:rounded-xl md:text-[14px] dark:border-white/10 dark:bg-white/[0.04] dark:text-white";
const LABEL = "mb-1.5 block text-[12.5px] font-semibold text-[#475569] dark:text-slate-300";
const BTN_SECONDARY =
  "inline-flex h-11 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl border border-[#0F4C3A]/15 bg-[#F2F7F5] px-3 text-sm font-semibold text-[#0F4C3A] transition hover:bg-[#EEF5F2] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/30 disabled:opacity-60 md:h-10 dark:border-white/10 dark:bg-white/[0.08] dark:text-white";
const BTN_PRIMARY =
  "inline-flex h-11 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl bg-[#0F4C3A] px-4 text-sm font-semibold text-white transition hover:bg-[#15634D] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/40 focus-visible:ring-offset-2 disabled:opacity-60 md:h-10";

const TYPE_TONE: Record<MeetingType, string> = {
  MINGGUAN: "bg-[#EEF5F2] text-[#0F4C3A] ring-[#0F4C3A]/15",
  BULANAN: "bg-[#FEF6E7] text-[#B45309] ring-[#B45309]/20",
  SPRINT_REVIEW: "bg-[#E8F1EE] text-[#15634D] ring-[#15634D]/20",
  TARGET_PUBLIKASI: "bg-[#E0F2FE] text-[#0369A1] ring-[#0284C7]/20",
  ADHOC: "bg-[#F1F5F9] text-[#475569] ring-black/[0.06]",
};

const WIB_PARTS = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Jakarta" });
/** ISO → nilai input datetime-local dalam WIB ("2026-12-24T19:30"). */
function toWibInput(iso: string) {
  const p = Object.fromEntries(WIB_PARTS.formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour === "24" ? "00" : p.hour}:${p.minute}`;
}
const fromWibInput = (v: string) => `${v}:00+07:00`;

function nowWibInput() {
  const d = new Date();
  d.setMinutes(Math.round(d.getMinutes() / 15) * 15, 0, 0);
  return toWibInput(d.toISOString());
}

async function api<T>(url: string, init: RequestInit): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  try {
    const res = await fetch(url, { ...init, headers: { "Content-Type": "application/json", ...(init.headers ?? {}) } });
    const data = await res.json().catch(() => null);
    if (!res.ok) return { ok: false, error: data?.error ?? "Permintaan gagal diproses." };
    return { ok: true, data: data as T };
  } catch {
    return { ok: false, error: "Koneksi terputus. Coba lagi." };
  }
}

/* ───────────────────────── Modul utama ───────────────────────── */

export function MeetingNotes({
  initialMeetings,
  members,
  currentUser,
  initialOpenId,
  initialCompleteId,
}: {
  initialMeetings: MeetingDTO[];
  members: MeetingMember[];
  currentUser: CurrentUser;
  initialOpenId?: string | null;
  /** Rencana (PLANNED) yang langsung dibuka di form notulensi, mis. dari Kalender Beranda. */
  initialCompleteId?: string | null;
}) {
  const [meetings, setMeetings] = useState(initialMeetings);
  const [planOpen, setPlanOpen] = useState(false);
  const [filter, setFilter] = useState<"ALL" | MeetingType>("ALL");
  const [query, setQuery] = useState("");
  const [form, setForm] = useState<null | { meeting: MeetingDTO | null }>(() => {
    const plan = initialCompleteId ? initialMeetings.find((m) => m.id === initialCompleteId && m.status === "PLANNED") : null;
    return plan && canEditMeeting(currentUser, plan) ? { meeting: plan } : null;
  });
  const [detailId, setDetailId] = useState<string | null>(initialOpenId && initialMeetings.some((m) => m.id === initialOpenId) ? initialOpenId : null);
  const [toast, setToast] = useState<{ msg: string; tone: "ok" | "error" } | null>(null);
  const [lightbox, setLightbox] = useState<{ urls: string[]; index: number } | null>(null);
  const [shareFor, setShareFor] = useState<MeetingDTO | null>(null);
  const canCreate = canCreateMeeting(currentUser.role);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Rencana (PLANNED) tampil di blok Jadwal Mendatang; riwayat hanya notulensi yang sudah dicatat.
  const planned = useMemo(() => meetings.filter((m) => m.status === "PLANNED").sort((a, b) => a.meetingDate.localeCompare(b.meetingDate)), [meetings]);
  const documented = useMemo(() => meetings.filter((m) => m.status !== "PLANNED"), [meetings]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { ALL: documented.length };
    for (const t of MEETING_TYPES) c[t] = documented.filter((m) => m.meetingType === t).length;
    return c;
  }, [documented]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return documented
      .filter((m) => filter === "ALL" || m.meetingType === filter)
      .filter((m) => !q || [m.title, m.agendaSummary, m.decisions].some((t) => t.toLowerCase().includes(q)))
      .sort((a, b) => b.meetingDate.localeCompare(a.meetingDate));
  }, [documented, filter, query]);

  const detail = detailId ? meetings.find((m) => m.id === detailId) ?? null : null;
  const upsert = (m: MeetingDTO) => setMeetings((list) => (list.some((x) => x.id === m.id) ? list.map((x) => (x.id === m.id ? m : x)) : [m, ...list]));

  async function toggle(m: MeetingDTO, item: MeetingActionItem) {
    const done = !item.done;
    upsert({ ...m, actionItems: m.actionItems.map((a) => (a.id === item.id ? { ...a, done } : a)) });
    const r = await api<{ meeting: MeetingDTO }>(`/api/monev/meetings/${m.id}`, { method: "PATCH", body: JSON.stringify({ toggleActionItem: { id: item.id, done } }) });
    if (r.ok) upsert(r.data.meeting);
    else {
      upsert(m);
      setToast({ msg: r.error, tone: "error" });
    }
  }

  function share(m: MeetingDTO) {
    window.open(whatsAppShareUrl(formatMeetingWhatsApp(m, window.location.origin)), "_blank", "noopener,noreferrer");
  }
  async function copy(m: MeetingDTO) {
    try {
      await navigator.clipboard.writeText(formatMeetingWhatsApp(m, window.location.origin));
      setToast({ msg: "Ringkasan notulensi disalin. Tempel di Grup WhatsApp KaryaKita.", tone: "ok" });
    } catch {
      setToast({ msg: "Browser menolak akses clipboard. Gunakan tombol Bagikan ke WA.", tone: "error" });
    }
  }

  return (
    <section aria-labelledby="meeting-notes-title" className="space-y-4" data-meeting-notes="">
      <div className="apple-card space-y-4 p-4 sm:p-6">
        <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <ClipboardList className="h-[18px] w-[18px] text-[#0F4C3A]" strokeWidth={1.75} />
              <h3 id="meeting-notes-title" className="font-heading text-[17px] font-semibold text-[#1D1D1F]">
                Catatan Meeting Monev
              </h3>
            </div>
            <p className="mt-1 text-[13px] leading-snug text-[#6E6E73]">
              Notulensi, peserta, keputusan, dan tindak lanjut rapat evaluasi tim, tercatat terpusat di Hub.
            </p>
          </div>
          {canCreate && (
            <div className="grid w-full grid-cols-2 gap-2.5 md:flex md:w-auto">
              <button type="button" onClick={() => setPlanOpen(true)} className={cn(BTN_SECONDARY, "md:w-auto md:px-4")} data-meeting-plan-create="">
                <CalendarPlus className="h-4 w-4" /> Rencana Monev
              </button>
              <button type="button" onClick={() => setForm({ meeting: null })} className={cn(BTN_PRIMARY, "md:w-auto")} data-meeting-create="">
                <Plus className="h-4 w-4" /> Catat Meeting
              </button>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-2.5 md:flex-row md:items-center md:justify-between">
          <label className="relative block md:w-72">
            <span className="sr-only">Cari catatan meeting</span>
            <Search aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari judul, pembahasan, keputusan…"
              className={cn(FIELD, "pl-10")}
              data-meeting-search=""
            />
          </label>
          <div role="group" aria-label="Filter tipe meeting" className="-mx-1 flex items-center gap-2 overflow-x-auto px-1 py-0.5 [scrollbar-width:none] md:mx-0 md:flex-wrap md:overflow-visible md:px-0 [&::-webkit-scrollbar]:hidden" data-meeting-filters="">
            {MEETING_FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={filter === f.id}
                onClick={() => setFilter(f.id)}
                data-meeting-filter={f.id}
                className={cn(
                  "inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-xs font-medium transition-colors md:h-8 md:text-[12.5px] md:font-semibold",
                  filter === f.id ? "bg-[#0F4C3A] text-white" : "border border-[#0F4C3A]/10 bg-[#F2F7F5] text-[#334155] hover:bg-[#EEF5F2] dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-300"
                )}
              >
                {f.label}
                <span className={cn("tabular-nums", filter === f.id ? "text-white/75" : "text-[#94A3B8]")}>{counts[f.id] ?? 0}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <section className="apple-card space-y-3 p-4 sm:p-5" aria-labelledby="meeting-plans-title" data-meeting-plans={planned.length}>
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-[#0284C7] dark:bg-[#38BDF8]" aria-hidden />
          <h3 id="meeting-plans-title" className="font-heading text-[15.5px] font-semibold text-[#1D1D1F]">Jadwal &amp; Rencana Monev Mendatang</h3>
          <span className="ml-auto text-[12.5px] tabular-nums text-[#64748B]">{planned.length} rencana</span>
        </div>
        {planned.length === 0 ? (
          <p className="text-[13px] leading-relaxed text-[#64748B]" data-meeting-plans-empty="">
            Belum ada rencana Monev. {canCreate ? "Jadwalkan dari tombol Rencana Monev di atas atau dari Kalender Beranda." : "CEO atau COO dapat menjadwalkannya dari Kalender Beranda."}
          </p>
        ) : (
          <ul className="grid grid-cols-1 gap-3 md:grid-cols-2" data-meeting-plan-list="">
            {planned.map((m) => (
              <PlanCard
                key={m.id}
                meeting={m}
                members={members}
                canComplete={canEditMeeting(currentUser, m)}
                onComplete={() => setForm({ meeting: m })}
                onShare={() => shareMeetingInvite(m)}
              />
            ))}
          </ul>
        )}
      </section>

      {visible.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-[#0F4C3A]/20 bg-white px-6 py-10 text-center" data-meeting-empty="">
          <ClipboardList className="mx-auto h-8 w-8 text-[#0F4C3A]/40" strokeWidth={1.5} />
          <p className="mt-2 font-semibold text-[#18221F]">{documented.length === 0 ? "Belum ada catatan meeting" : "Tidak ada catatan yang cocok"}</p>
          <p className="mx-auto mt-1 max-w-sm text-[13px] text-[#5F6B66]">
            {documented.length === 0 ? (canCreate ? "Catat rapat Monev pertama: peserta, keputusan, dan tindak lanjut beserta PIC-nya." : "Notulensi rapat akan muncul di sini setelah CEO atau COO mencatatnya.") : "Ubah kata kunci atau filter tipe meeting."}
          </p>
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4" data-meeting-list="">
          {visible.map((m) => (
            <MeetingCard key={m.id} meeting={m} members={members} onOpen={() => setDetailId(m.id)} onToggle={(i) => void toggle(m, i)} onShare={() => share(m)} onPhoto={(index) => setLightbox({ urls: m.proofPhotos, index })} />
          ))}
        </ul>
      )}

      <MeetingDetail
        meeting={detail}
        members={members}
        currentUser={currentUser}
        onClose={() => setDetailId(null)}
        onToggle={(m, i) => void toggle(m, i)}
        onShare={share}
        onCopy={(m) => void copy(m)}
        onPhoto={(m, index) => setLightbox({ urls: m.proofPhotos, index })}
        onEdit={(m) => {
          setDetailId(null);
          setForm({ meeting: m });
        }}
        onDeleted={(m) => {
          setMeetings((list) => list.filter((x) => x.id !== m.id));
          setDetailId(null);
          setToast({ msg: "Catatan meeting dihapus.", tone: "ok" });
        }}
      />

      <MeetingForm
        open={!!form}
        meeting={form?.meeting ?? null}
        members={members}
        currentUserId={currentUser.id}
        onClose={() => setForm(null)}
        onSaved={(m) => {
          upsert(m);
          setForm(null);
          setFilter("ALL");
          notifyWorkspaceMutation();
          // Notulensi dari rencana: bersihkan ?completeId agar reload tidak membuka form lagi.
          const url = new URL(window.location.href);
          if (url.searchParams.has("completeId")) {
            url.searchParams.delete("completeId");
            window.history.replaceState(null, "", url.toString());
          }
          // Langsung tawarkan bagikan notulensi ke Grup WA Tim KaryaKita.
          setShareFor(m);
        }}
      />

      <SharePrompt meeting={shareFor} onClose={() => setShareFor(null)} onShare={share} />

      <MonevPlanForm
        open={planOpen}
        date={todayWibYmd()}
        members={members}
        currentUserId={currentUser.id}
        onClose={() => setPlanOpen(false)}
        onSaved={(m) => {
          upsert(m);
          notifyWorkspaceMutation();
        }}
      />

      <MeetingPhotoLightbox
        urls={lightbox?.urls ?? []}
        index={lightbox?.index ?? null}
        onIndex={(index) => setLightbox((l) => (l ? { ...l, index } : l))}
        onClose={() => setLightbox(null)}
      />

      {toast && (
        <div
          role="status"
          data-meeting-toast=""
          className={cn(
            "fixed bottom-[calc(env(safe-area-inset-bottom)+92px)] left-1/2 z-[60] flex max-w-[calc(100vw-24px)] -translate-x-1/2 items-center gap-2 rounded-2xl border px-4 py-3 text-[13px] font-semibold shadow-[0_12px_32px_-12px_rgba(15,31,26,0.3)] md:bottom-10",
            toast.tone === "ok" ? "border-[#0F4C3A]/10 bg-white text-[#0F4C3A]" : "border-[#B45309]/20 bg-[#FFFBF3] text-[#92400E]"
          )}
        >
          {toast.tone === "ok" ? <Check className="h-4 w-4 shrink-0" /> : <X className="h-4 w-4 shrink-0" />} {toast.msg}
        </div>
      )}
    </section>
  );
}

/* ───────────────────────── Kartu ───────────────────────── */

const WIB_YMD = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" });
const todayWibYmd = () => WIB_YMD.format(new Date());

/** Kartu rencana Monev (PLANNED): ubah 1 klik menjadi notulensi + foto bukti, atau bagikan undangan. */
function PlanCard({
  meeting: m,
  members,
  canComplete,
  onComplete,
  onShare,
}: {
  meeting: MeetingDTO;
  members: MeetingMember[];
  canComplete: boolean;
  onComplete: () => void;
  onShare: () => void;
}) {
  const link = isMeetingLink(m.locationOrLink) ? m.locationOrLink : null;
  const past = new Date(m.meetingDate).getTime() < Date.now();
  return (
    <li className="flex min-w-0 flex-col gap-3 rounded-3xl border border-[#0284C7]/20 bg-white p-4 dark:border-[#38BDF8]/25 dark:bg-[#0F1D19]" data-meeting-plan={m.id}>
      <div className="flex flex-wrap items-center gap-2">
        <TypeBadge type={m.meetingType} />
        <span className="inline-flex items-center rounded-full bg-[#E0F2FE] px-2.5 py-0.5 text-[11.5px] font-semibold text-[#0369A1]" data-plan-status="">
          {past ? "Menunggu Notulensi" : "Rencana"}
        </span>
      </div>
      <div className="min-w-0">
        <h4 className="break-words font-heading text-[15.5px] font-semibold leading-snug text-[#0F172A]">{m.title}</h4>
        <p className="mt-1 flex items-center gap-1 text-[12.5px] tabular-nums text-[#64748B]">
          <CalendarClock className="h-3.5 w-3.5 shrink-0" /> {meetingWhen(m.meetingDate)}
        </p>
        {m.locationOrLink && (
          <p className="mt-1 flex min-w-0 items-center gap-1 text-[12.5px] text-[#64748B]">
            <MapPin className="h-3.5 w-3.5 shrink-0" />
            {link ? (
              <a href={link} target="_blank" rel="noopener noreferrer" className="truncate font-semibold text-[#0284C7] hover:underline">{link.replace(/^https?:\/\//, "")}</a>
            ) : (
              <span className="truncate">{m.locationOrLink}</span>
            )}
          </p>
        )}
        <div className="mt-2">
          <AttendeeStack meeting={m} members={members} label="diundang" />
        </div>
      </div>
      <div className={cn("mt-auto grid w-full gap-2", canComplete ? "grid-cols-2" : "grid-cols-1")} data-plan-actions="">
        <button type="button" onClick={onShare} className={BTN_SECONDARY} data-plan-invite="">
          <Share2 className="h-4 w-4" /> Undangan WA
        </button>
        {canComplete && (
          <button type="button" onClick={onComplete} className={cn(BTN_PRIMARY, "whitespace-normal px-2 text-center leading-tight")} data-plan-complete="">
            <NotebookPen className="h-4 w-4 shrink-0" /> Catat Notulensi &amp; Upload Bukti
          </button>
        )}
      </div>
    </li>
  );
}

function TypeBadge({ type }: { type: MeetingType }) {
  return <span className={cn("inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ring-1 ring-inset", TYPE_TONE[type])} data-meeting-type={type}>{MEETING_TYPE_LABEL[type]}</span>;
}

function AttendeeStack({ meeting, members, label = "hadir" }: { meeting: MeetingDTO; members: MeetingMember[]; label?: string }) {
  const color = (id: string) => members.find((x) => x.id === id)?.avatarColor ?? "#0F4C3A";
  const shown = meeting.attendees.slice(0, 5);
  return (
    <div className="flex items-center gap-2" data-meeting-attendees="">
      <div className="flex -space-x-2">
        {shown.map((a) => (
          <UserAvatar key={a.id} name={a.name} avatarColor={color(a.id)} size="sm" className="h-7 w-7 ring-2 ring-white" />
        ))}
        {meeting.attendees.length > shown.length && (
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#F2F7F5] text-[11px] font-semibold text-[#0F4C3A] ring-2 ring-white">+{meeting.attendees.length - shown.length}</span>
        )}
      </div>
      <span className="text-[12.5px] text-[#64748B]">{meeting.attendees.length} {label}</span>
    </div>
  );
}

function Progress({ items }: { items: MeetingActionItem[] }) {
  const p = actionProgress(items);
  const pct = p.total ? Math.round((p.done / p.total) * 100) : 0;
  return (
    <div className="min-w-0 flex-1">
      <div className="flex items-center justify-between text-[12.5px]">
        <span className="font-semibold text-[#334155]">Tindak Lanjut</span>
        <span className="tabular-nums text-[#64748B]" data-meeting-progress="">{p.total ? `${p.done}/${p.total} selesai` : "Belum ada"}</span>
      </div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[#0F4C3A]/10" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Progres tindak lanjut">
        <div className="h-full rounded-full bg-[#0F4C3A] transition-[width] duration-300" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function ActionChecklist({ items, onToggle }: { items: MeetingActionItem[]; onToggle: (i: MeetingActionItem) => void }) {
  if (!items.length) return <p className="text-[13px] text-[#94A3B8]">Belum ada tindak lanjut.</p>;
  return (
    <ul className="space-y-1.5" data-meeting-checklist="">
      {items.map((a) => (
        <li key={a.id}>
          <label className="flex min-h-[44px] cursor-pointer items-start gap-3 rounded-2xl px-2 py-2 transition-colors hover:bg-[#F8FAF9] md:min-h-0">
            <input type="checkbox" checked={a.done} onChange={() => onToggle(a)} className="mt-0.5 h-5 w-5 shrink-0 accent-[#0F4C3A]" data-action-toggle={a.id} />
            <span className="min-w-0 flex-1">
              <span className={cn("block break-words text-[13.5px] leading-snug", a.done ? "text-[#94A3B8] line-through" : "text-[#0F172A]")}>{a.task}</span>
              <span className="mt-0.5 block text-[12px] text-[#64748B]">
                PIC: {a.picName || "Seluruh Tim"}
                {a.dueDate ? ` · Tenggat ${shortYmd(a.dueDate)}` : ""}
              </span>
            </span>
          </label>
        </li>
      ))}
    </ul>
  );
}

function MeetingCard({
  meeting: m,
  members,
  onOpen,
  onToggle,
  onShare,
  onPhoto,
}: {
  meeting: MeetingDTO;
  members: MeetingMember[];
  onOpen: () => void;
  onToggle: (i: MeetingActionItem) => void;
  onShare: () => void;
  onPhoto: (index: number) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  return (
    <li className="flex flex-col gap-3 rounded-3xl border border-[rgba(15,76,58,0.08)] bg-white p-4 shadow-[0_2px_10px_-6px_rgba(15,31,26,0.12)] md:p-5 dark:border-white/10 dark:bg-[#0C1714]" data-meeting-card={m.id}>
      <div className="flex flex-wrap items-center gap-2">
        <TypeBadge type={m.meetingType} />
        <span className="flex items-center gap-1 text-[12.5px] tabular-nums text-[#64748B]">
          <CalendarClock className="h-3.5 w-3.5" /> {meetingWhen(m.meetingDate)}
        </span>
      </div>
      <div className="min-w-0">
        <h4 className="break-words font-heading text-base font-semibold leading-snug text-[#0F172A] dark:text-white">{m.title}</h4>
        <div className="mt-2">
          <AttendeeStack meeting={m} members={members} />
        </div>
        {m.decisions.trim() && (
          <p className="mt-2 line-clamp-2 whitespace-pre-line break-words text-[13px] leading-relaxed text-[#475569]" data-meeting-decisions="">
            <span className="font-semibold text-[#0F4C3A]">Keputusan: </span>
            {m.decisions}
          </p>
        )}
        {m.proofPhotos.length > 0 && (
          <div className="mt-3">
            <MeetingPhotoStrip urls={m.proofPhotos} onOpen={onPhoto} />
          </div>
        )}
      </div>
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        className="flex w-full items-center gap-3 rounded-2xl bg-[#F8FAF9] px-3 py-2.5 text-left transition-colors hover:bg-[#F2F7F5] dark:bg-white/[0.04]"
        data-meeting-expand=""
      >
        <Progress items={m.actionItems} />
        <ChevronDown className={cn("h-4 w-4 shrink-0 text-[#64748B] transition-transform", expanded && "rotate-180")} />
      </button>
      {expanded && <ActionChecklist items={m.actionItems} onToggle={onToggle} />}
      <div className="mt-auto grid w-full grid-cols-2 gap-2" data-meeting-actions="">
        <button type="button" onClick={onOpen} className={BTN_SECONDARY} data-meeting-open="">
          <Pencil className="h-4 w-4" /> Lihat &amp; Edit
        </button>
        <button type="button" onClick={onShare} className={BTN_PRIMARY} data-meeting-share="">
          <Share2 className="h-4 w-4" /> Bagikan ke WA
        </button>
      </div>
    </li>
  );
}

/* ───────────────────────── Detail ───────────────────────── */

function MeetingDetail({
  meeting: m,
  members,
  currentUser,
  onClose,
  onToggle,
  onShare,
  onCopy,
  onPhoto,
  onEdit,
  onDeleted,
}: {
  meeting: MeetingDTO | null;
  members: MeetingMember[];
  currentUser: CurrentUser;
  onClose: () => void;
  onToggle: (m: MeetingDTO, i: MeetingActionItem) => void;
  onShare: (m: MeetingDTO) => void;
  onCopy: (m: MeetingDTO) => void;
  onPhoto: (m: MeetingDTO, index: number) => void;
  onEdit: (m: MeetingDTO) => void;
  onDeleted: (m: MeetingDTO) => void;
}) {
  const mobile = useIsMobile();
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    setConfirming(false);
    setError(null);
  }, [m?.id]);
  if (!m) return null;
  const editable = canEditMeeting(currentUser, m);

  async function remove() {
    if (!m) return;
    setDeleting(true);
    const r = await api<{ ok: true }>(`/api/monev/meetings/${m.id}`, { method: "DELETE" });
    setDeleting(false);
    if (r.ok) onDeleted(m);
    else setError(r.error);
  }

  const body = (
    <div className="space-y-4" data-meeting-detail={m.id}>
      <div className="flex flex-wrap items-center gap-2">
        <TypeBadge type={m.meetingType} />
        <span className="text-[12.5px] tabular-nums text-[#64748B]">{meetingWhen(m.meetingDate)}</span>
      </div>
      {m.locationOrLink && (
        <p className="flex items-start gap-1.5 text-[13px] text-[#475569]">
          <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#0F4C3A]" />
          {isMeetingLink(m.locationOrLink) ? (
            <a href={m.locationOrLink} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex min-w-0 items-center gap-1 break-all font-semibold text-[#0F4C3A] hover:underline">
              {m.locationOrLink.replace(/^https?:\/\//, "")} <ExternalLink className="h-3 w-3 shrink-0" />
            </a>
          ) : (
            <span className="break-words">{m.locationOrLink}</span>
          )}
        </p>
      )}
      <div>
        <p className={LABEL}>Peserta Hadir ({m.attendees.length})</p>
        {m.attendees.length ? (
          <div className="flex flex-wrap gap-1.5">
            {m.attendees.map((a) => (
              <span key={a.id} className="inline-flex items-center gap-1.5 rounded-full bg-[#F2F7F5] py-1 pl-1 pr-2.5 text-[12.5px] text-[#334155]">
                <UserAvatar name={a.name} avatarColor={members.find((x) => x.id === a.id)?.avatarColor ?? "#0F4C3A"} size="sm" className="h-6 w-6" />
                <span className="font-semibold">{a.name}</span>
                <span className="text-[#94A3B8]">· {a.role}</span>
              </span>
            ))}
          </div>
        ) : (
          <p className="text-[13px] text-[#94A3B8]">Peserta belum dicatat.</p>
        )}
      </div>
      <div>
        <p className={LABEL}>Ringkasan Pembahasan & Evaluasi</p>
        <p className="whitespace-pre-line break-words text-[14px] leading-relaxed text-[#1E293B]" data-meeting-agenda="">{m.agendaSummary.trim() || "—"}</p>
      </div>
      <div>
        <p className={LABEL}>Keputusan Utama</p>
        <p className="whitespace-pre-line break-words rounded-2xl bg-[#EEF5F2]/70 px-3.5 py-3 text-[14px] leading-relaxed text-[#0F172A]">{m.decisions.trim() || "—"}</p>
      </div>
      <div>
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <p className="text-[12.5px] font-semibold text-[#475569]">Tindak Lanjut</p>
          <span className="text-[12.5px] tabular-nums text-[#64748B]">
            {actionProgress(m.actionItems).done}/{m.actionItems.length} selesai
          </span>
        </div>
        <ActionChecklist items={m.actionItems} onToggle={(i) => onToggle(m, i)} />
      </div>
      {m.proofPhotos.length > 0 && (
        <div data-meeting-detail-photos="">
          <p className={LABEL}>Foto Bukti Meeting ({m.proofPhotos.length})</p>
          <MeetingPhotoStrip urls={m.proofPhotos} onOpen={(i) => onPhoto(m, i)} size="lg" />
        </div>
      )}
      <p className="text-[12px] text-[#94A3B8]">Dicatat oleh {m.createdByName}</p>
      {error && <p role="alert" className="rounded-xl bg-[#FEF6E7] px-3 py-2 text-[13px] font-medium text-[#92400E]">{error}</p>}
      {editable && confirming && (
        <div className="rounded-2xl border border-[#B91C1C]/20 bg-[#FEF2F2] p-3" data-meeting-delete-confirm="">
          <p className="text-[13px] font-semibold text-[#991B1B]">Hapus catatan meeting ini secara permanen?</p>
          <div className="mt-2.5 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setConfirming(false)} className={BTN_SECONDARY}>Batal</button>
            <button type="button" disabled={deleting} onClick={() => void remove()} className={cn(BTN_PRIMARY, "bg-[#B91C1C] hover:bg-[#991B1B]")} data-meeting-delete-yes="">
              {deleting && <Loader2 className="h-4 w-4 animate-spin" />} Ya, Hapus
            </button>
          </div>
        </div>
      )}
    </div>
  );

  const actions = (
    <div className="space-y-2" data-meeting-detail-actions="">
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => onCopy(m)} className={BTN_SECONDARY} data-meeting-copy="">
          <Copy className="h-4 w-4" /> Salin Teks
        </button>
        <button type="button" onClick={() => onShare(m)} className={BTN_PRIMARY} data-meeting-detail-share="">
          <Share2 className="h-4 w-4" /> Bagikan ke WA
        </button>
      </div>
      {editable && (
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => setConfirming(true)} className={cn(BTN_SECONDARY, "border-[#B91C1C]/20 bg-white text-[#B91C1C] hover:bg-[#FEF2F2]")} data-meeting-delete="">
            <Trash2 className="h-4 w-4" /> Hapus
          </button>
          <button type="button" onClick={() => onEdit(m)} className={BTN_SECONDARY} data-meeting-edit="">
            <Pencil className="h-4 w-4" /> Edit Notulensi
          </button>
        </div>
      )}
    </div>
  );

  if (mobile) {
    return (
      <MobileSheet open onOpenChange={(o) => !o && onClose()} title={m.title} description="Notulensi Meeting Monev" dataSheet="meeting-detail" footer={actions}>
        {body}
      </MobileSheet>
    );
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="flex max-h-[88vh] max-w-3xl flex-col overflow-hidden rounded-3xl p-0" data-meeting-detail-dialog="">
        <DialogHeader className="mb-0 shrink-0 border-b border-black/[0.06] px-6 pb-4 pr-14 pt-6">
          <DialogTitle className="break-words">{m.title}</DialogTitle>
          <DialogDescription>Notulensi Meeting Monev</DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">{body}</div>
        <div className="shrink-0 border-t border-black/[0.06] px-6 py-4">{actions}</div>
      </DialogContent>
    </Dialog>
  );
}

/* ───────────────────────── Form ───────────────────────── */

type DraftItem = { key: string; id?: string; task: string; picId: string; dueDate: string; done: boolean };
type Draft = { title: string; meetingDate: string; meetingType: MeetingType; locationOrLink: string; attendeeIds: string[]; agendaSummary: string; decisions: string; items: DraftItem[]; photos: PhotoSlot[] };

let keySeq = 0;
const newItem = (): DraftItem => ({ key: `n${++keySeq}`, task: "", picId: "", dueDate: "", done: false });

function draftFrom(m: MeetingDTO | null, currentUserId: string): Draft {
  if (m && m.status === "PLANNED" && m.actionItems.length === 0) return { ...draftFromRaw(m, currentUserId), items: [newItem()] };
  return draftFromRaw(m, currentUserId);
}

function draftFromRaw(m: MeetingDTO | null, currentUserId: string): Draft {
  if (!m) return { title: "", meetingDate: nowWibInput(), meetingType: "MINGGUAN", locationOrLink: "", attendeeIds: [currentUserId], agendaSummary: "", decisions: "", items: [newItem()], photos: [] };
  return {
    title: m.title,
    meetingDate: toWibInput(m.meetingDate),
    meetingType: m.meetingType,
    locationOrLink: m.locationOrLink ?? "",
    attendeeIds: m.attendees.map((a) => a.id),
    agendaSummary: m.agendaSummary,
    decisions: m.decisions,
    items: m.actionItems.map((a) => ({ key: a.id, id: a.id, task: a.task, picId: a.picId ?? "", dueDate: a.dueDate ?? "", done: a.done })),
    photos: photoSlotsFrom(m.proofPhotos),
  };
}

function MeetingForm({
  open,
  meeting,
  members,
  currentUserId,
  onClose,
  onSaved,
}: {
  open: boolean;
  meeting: MeetingDTO | null;
  members: MeetingMember[];
  currentUserId: string;
  onClose: () => void;
  onSaved: (m: MeetingDTO) => void;
}) {
  const mobile = useIsMobile();
  const uid = useId();
  const formId = `meeting-${uid}`;
  const [d, setD] = useState<Draft>(() => draftFrom(null, currentUserId));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setD(draftFrom(meeting, currentUserId));
    setError(null);
  }, [open, meeting, currentUserId]);

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));
  const setItem = (key: string, patch: Partial<DraftItem>) => setD((x) => ({ ...x, items: x.items.map((i) => (i.key === key ? { ...i, ...patch } : i)) }));
  const toggleAttendee = (id: string) => set("attendeeIds", d.attendeeIds.includes(id) ? d.attendeeIds.filter((x) => x !== id) : [...d.attendeeIds, id]);

  async function submit(e?: React.FormEvent) {
    e?.preventDefault();
    if (saving) return;
    setError(null);
    if (d.photos.some((p) => !p.url && !p.error)) {
      setError("Tunggu unggahan foto bukti selesai sebelum menyimpan.");
      return;
    }
    const payload = {
      title: d.title,
      meetingDate: d.meetingDate ? fromWibInput(d.meetingDate) : "",
      meetingType: d.meetingType,
      // Menyimpan form notulensi selalu menjadikan catatan "COMPLETED" (rencana → terdokumentasi).
      status: "COMPLETED" as const,
      locationOrLink: d.locationOrLink.trim() || null,
      attendeeIds: d.attendeeIds,
      agendaSummary: d.agendaSummary,
      decisions: d.decisions,
      actionItems: d.items
        .filter((i) => i.task.trim())
        .map((i) => ({ id: i.id, task: i.task, picId: i.picId || null, picName: i.picId ? null : "Seluruh Tim", dueDate: i.dueDate || null, done: i.done })),
      proofPhotos: d.photos.filter((p) => p.url).map((p) => p.url as string),
    };
    const parsed = meetingInputSchema.safeParse(payload);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Data meeting belum lengkap.");
      return;
    }
    setSaving(true);
    const r = meeting
      ? await api<{ meeting: MeetingDTO }>(`/api/monev/meetings/${meeting.id}`, { method: "PATCH", body: JSON.stringify(payload) })
      : await api<{ meeting: MeetingDTO }>("/api/monev/meetings", { method: "POST", body: JSON.stringify(payload) });
    setSaving(false);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    onSaved(r.data.meeting);
  }

  const left = (
    <div className="space-y-4">
      <div>
        <label className={LABEL} htmlFor={`${formId}-title`}>Judul Meeting</label>
        <input id={`${formId}-title`} value={d.title} onChange={(e) => set("title", e.target.value)} placeholder="Contoh: Monev Pekan 4 Des 2026 — Evaluasi Prospek & Web" className={FIELD} data-meeting-field="title" />
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className={LABEL} htmlFor={`${formId}-date`}>Tanggal & Jam (WIB)</label>
          <input id={`${formId}-date`} type="datetime-local" value={d.meetingDate} onChange={(e) => set("meetingDate", e.target.value)} className={FIELD} data-meeting-field="date" />
        </div>
        <div>
          <label className={LABEL} htmlFor={`${formId}-type`}>Tipe Meeting</label>
          <select id={`${formId}-type`} value={d.meetingType} onChange={(e) => set("meetingType", e.target.value as MeetingType)} className={FIELD} data-meeting-field="type">
            {MEETING_TYPES.map((t) => (
              <option key={t} value={t}>{MEETING_TYPE_LABEL[t]}</option>
            ))}
          </select>
        </div>
      </div>
      <div>
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <span className={cn(LABEL, "mb-0 flex items-center gap-1.5")}><Users className="h-3.5 w-3.5" /> Peserta Hadir</span>
          <span className="text-[12px] tabular-nums text-[#64748B]">{d.attendeeIds.length} dipilih</span>
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Pilih peserta hadir" data-meeting-attendee-picker="">
          {members.map((mb) => {
            const on = d.attendeeIds.includes(mb.id);
            return (
              <button
                key={mb.id}
                type="button"
                aria-pressed={on}
                onClick={() => toggleAttendee(mb.id)}
                data-attendee-chip={mb.id}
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
        label="Ringkasan Pembahasan & Evaluasi Kinerja"
        value={d.agendaSummary}
        maxLength={20000}
        onValueChange={(v) => set("agendaSummary", v)}
        placeholder="Poin pembahasan, capaian sprint, kendala tiap divisi…"
        data-meeting-field="agenda"
      />
      <ExpandableTextarea
        id={`${formId}-decisions`}
        label="Keputusan Utama (Key Decisions)"
        value={d.decisions}
        maxLength={10000}
        minHeightClassName="min-h-[120px] md:min-h-[130px]"
        onValueChange={(v) => set("decisions", v)}
        placeholder={"1. …\n2. …"}
        data-meeting-field="decisions"
      />
    </div>
  );

  const right = (
    <div className="space-y-4">
      <div>
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <span className={cn(LABEL, "mb-0")}>Tindak Lanjut (Action Items)</span>
          <span className="text-[12px] tabular-nums text-[#64748B]">{d.items.filter((i) => i.task.trim()).length} item</span>
        </div>
        <ul className="space-y-2.5" data-meeting-items="">
          {d.items.map((it, idx) => (
            <li key={it.key} className="space-y-2 rounded-2xl border border-[#0F4C3A]/10 bg-white p-3 dark:border-white/10 dark:bg-white/[0.03]" data-meeting-item={idx}>
              <div className="flex items-start gap-2">
                <span className="mt-2.5 w-5 shrink-0 text-center text-[12px] font-semibold tabular-nums text-[#94A3B8]">{idx + 1}</span>
                <input
                  value={it.task}
                  onChange={(e) => setItem(it.key, { task: e.target.value })}
                  placeholder="Tugas tindak lanjut"
                  aria-label={`Tugas tindak lanjut ${idx + 1}`}
                  className={FIELD}
                  data-item-task=""
                />
                <button
                  type="button"
                  aria-label={`Hapus tindak lanjut ${idx + 1}`}
                  onClick={() => setD((x) => ({ ...x, items: x.items.filter((i) => i.key !== it.key) }))}
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-[#94A3B8] transition hover:bg-[#FEF2F2] hover:text-[#B91C1C] md:h-10 md:w-10"
                  data-item-remove=""
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2 pl-7">
                <select value={it.picId} onChange={(e) => setItem(it.key, { picId: e.target.value })} aria-label={`PIC tindak lanjut ${idx + 1}`} className={FIELD} data-item-pic="">
                  <option value="">Seluruh Tim</option>
                  {members.map((mb) => (
                    <option key={mb.id} value={mb.id}>{mb.name}</option>
                  ))}
                </select>
                <input type="date" value={it.dueDate} onChange={(e) => setItem(it.key, { dueDate: e.target.value })} aria-label={`Tenggat tindak lanjut ${idx + 1}`} className={FIELD} data-item-due="" />
              </div>
            </li>
          ))}
        </ul>
        <button type="button" onClick={() => setD((x) => ({ ...x, items: [...x.items, newItem()] }))} className={cn(BTN_SECONDARY, "mt-2.5 border-dashed bg-white")} data-meeting-add-item="">
          <Plus className="h-4 w-4" /> Tambah Tindak Lanjut
        </button>
      </div>
      <div>
        <label className={LABEL} htmlFor={`${formId}-loc`}>Lokasi / Link Meet atau Rekaman (opsional)</label>
        <input id={`${formId}-loc`} value={d.locationOrLink} onChange={(e) => set("locationOrLink", e.target.value)} placeholder="Ruang rapat, atau https://meet.google.com/…" className={FIELD} data-meeting-field="location" />
      </div>
      <MeetingPhotoField slots={d.photos} onChange={(update) => setD((x) => ({ ...x, photos: update(x.photos) }))} mobile={mobile} />
      {error && <p role="alert" className="rounded-xl bg-[#FEF6E7] px-3 py-2 text-[13px] font-medium text-[#92400E]" data-meeting-error="">{error}</p>}
    </div>
  );

  const completing = meeting?.status === "PLANNED";
  const title = completing ? "Catat Notulensi & Upload Bukti" : meeting ? "Edit Catatan Meeting" : "Catat Meeting Baru";

  if (mobile) {
    return (
      <MobileSheet
        open={open}
        onOpenChange={(o) => !o && !saving && onClose()}
        title={title}
        description="Notulensi, peserta, keputusan & tindak lanjut"
        dataSheet="meeting-form"
        footer={
          <button type="submit" form={formId} disabled={saving} className={cn(BTN_PRIMARY, "h-12 text-[15px]")} data-meeting-save="">
            {saving && <Loader2 className="h-4 w-4 animate-spin" />} Simpan Catatan Meeting
          </button>
        }
      >
        <form id={formId} onSubmit={submit} className="space-y-5 pb-2" noValidate>
          {left}
          {right}
        </form>
      </MobileSheet>
    );
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="flex max-h-[90vh] max-w-4xl flex-col overflow-hidden rounded-3xl p-0" data-meeting-form-dialog="">
        <DialogHeader className="mb-0 shrink-0 border-b border-black/[0.06] px-6 pb-4 pt-6">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>Ketik notulensi langsung saat rapat. Peserta & PIC diambil dari daftar anggota tim.</DialogDescription>
        </DialogHeader>
        <form id={formId} onSubmit={submit} className="grid min-h-0 flex-1 grid-cols-[1.35fr_1fr] gap-6 overflow-y-auto px-6 py-5" noValidate>
          {left}
          <div className="h-fit rounded-2xl border border-[#0F4C3A]/10 bg-[#F8FAF9] p-4 dark:border-white/10 dark:bg-white/[0.04]">{right}</div>
        </form>
        <div className="flex shrink-0 justify-end gap-2 border-t border-black/[0.06] px-6 py-4">
          <button type="button" onClick={onClose} className={cn(BTN_SECONDARY, "w-auto px-4")}>Batal</button>
          <button type="submit" form={formId} disabled={saving} className={cn(BTN_PRIMARY, "w-auto")} data-meeting-save="">
            {saving && <Loader2 className="h-4 w-4 animate-spin" />} Simpan Catatan Meeting
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/* ───────────────────────── Bagikan setelah simpan ───────────────────────── */

function SharePrompt({ meeting: m, onClose, onShare }: { meeting: MeetingDTO | null; onClose: () => void; onShare: (m: MeetingDTO) => void }) {
  const mobile = useIsMobile();
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const [text, setText] = useState("");
  useEffect(() => {
    setCopied(false);
    setCopyError(false);
    if (m) setText(formatMeetingWhatsApp(m, window.location.origin));
  }, [m]);
  useEffect(() => {
    if (!copied) return;
    const t = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(t);
  }, [copied]);
  if (!m) return null;

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setCopyError(false);
    } catch {
      setCopyError(true);
    }
  }

  const photos = m.proofPhotos.length;
  const body = (
    <div className="space-y-3" data-meeting-share-prompt={m.id}>
      <div className="flex items-center gap-2.5 rounded-2xl bg-[#EEF5F2] px-3.5 py-3 text-[13px] font-semibold text-[#0F4C3A]">
        <Check className="h-4 w-4 shrink-0" /> <span className="min-w-0 break-words">{m.title}</span>
      </div>
      <div>
        <p className={LABEL}>Pratinjau pesan WhatsApp</p>
        <pre className="kk-thin-scroll max-h-56 overflow-y-auto whitespace-pre-wrap break-words rounded-2xl border border-[#0F4C3A]/10 bg-[#F8FAF9] p-3.5 font-sans text-[12.5px] leading-relaxed text-[#1E293B] dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200" data-share-preview="">
          {text}
        </pre>
      </div>
      {photos > 0 && (
        <button type="button" onClick={() => downloadPhotos(m.proofPhotos)} className="inline-flex items-start gap-1.5 text-left text-[13px] font-semibold leading-snug text-[#0F4C3A] underline-offset-2 hover:underline" data-share-download-photos="">
          <Download className="h-4 w-4" /> Unduh Foto Bukti ({photos}) untuk dilampirkan di WhatsApp
        </button>
      )}
      {copyError && <p role="alert" className="text-[12.5px] font-medium text-[#B45309]">Browser menolak akses clipboard. Gunakan tombol Bagikan.</p>}
    </div>
  );

  const actions = (
    <div className="grid w-full grid-cols-2 gap-2.5" data-share-actions="">
      <button type="button" onClick={() => void copy()} className={cn(BTN_SECONDARY, "h-11 md:h-11")} data-share-copy="">
        {copied ? (
          <>
            <Check className="h-4 w-4" /> Tersalin ✓
          </>
        ) : (
          <>
            <Copy className="h-4 w-4" /> {mobile ? "Salin Teks" : "Salin Ringkasan"}
          </>
        )}
      </button>
      <button type="button" onClick={() => onShare(m)} className={cn(BTN_PRIMARY, "h-11 md:h-11")} data-share-wa="">
        <Share2 className="h-4 w-4" /> {mobile ? "Bagikan ke WA" : "Bagikan ke WhatsApp"}
      </button>
    </div>
  );

  if (mobile) {
    return (
      <MobileSheet open onOpenChange={(o) => !o && onClose()} title="Catatan Meeting Monev berhasil disimpan!" description="Bagikan notulensi ke Grup WA Tim KaryaKita" dataSheet="meeting-share" footer={actions}>
        {body}
      </MobileSheet>
    );
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="flex max-h-[88vh] max-w-lg flex-col overflow-hidden rounded-3xl p-0" data-meeting-share-dialog="">
        <DialogHeader className="mb-0 shrink-0 px-6 pb-2 pr-14 pt-6">
          <DialogTitle>Catatan Meeting Monev berhasil disimpan!</DialogTitle>
          <DialogDescription>Bagikan notulensi ke Grup WA Tim KaryaKita sekarang, atau nanti dari kartu riwayat.</DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-3">{body}</div>
        <div className="shrink-0 border-t border-black/[0.06] px-6 py-4">{actions}</div>
      </DialogContent>
    </Dialog>
  );
}
