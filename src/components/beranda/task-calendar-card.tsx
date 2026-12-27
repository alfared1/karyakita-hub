"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, CalendarPlus, ChevronLeft, ChevronRight, NotebookPen, Plus, Share2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { BLOCKED_BADGE, TASK_STATUS_META } from "@/lib/constants";
import {
  addDays,
  dayTones,
  effective,
  longDate,
  longMonth,
  monthOf,
  monthWeeks,
  nearestDue,
  shiftMonth,
  shortDate,
  taskTone,
  weekLabel,
  wibYmd,
  type CalendarScope,
  type CalendarStatus,
  type CalendarTask,
  type CalendarLayer,
  type CalendarTone,
} from "@/lib/task-calendar";
import { cn } from "@/lib/utils";
import { MonevPlanForm, shareMeetingInvite } from "@/components/monev/monev-plan-form";
import { notifyWorkspaceMutation } from "@/components/shared/auto-live-sync";
import { requestQuickTask } from "@/lib/quick-task-event";
import { LateBadge } from "@/components/tugas/late-badge";
import { MEETING_TYPE_LABEL, canCreateMeeting, canEditMeeting, type MeetingDTO, type MeetingMember } from "@/lib/monev-meeting-shared";

const DAY_NAMES = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];
const ARROW_STEP: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

const DOT: Record<CalendarTone, string> = {
  overdue: "bg-[#DC2626] dark:bg-[#F87171]",
  urgent: "bg-[#B45309] dark:bg-[#F59E0B]",
  normal: "bg-[#0F4C3A] dark:bg-[#34D399]",
};
/** Di atas pil emerald tanggal terpilih, titik dicerahkan agar tetap terbaca. */
const DOT_ON_SELECTED: Record<CalendarTone, string> = {
  overdue: "bg-[#FCA5A5]",
  urgent: "bg-[#FCD34D]",
  normal: "bg-white",
};
/** Titik & aksen agenda Monev: teal/biru lembut. */
const MONEV_DOT = "bg-[#0284C7] dark:bg-[#38BDF8]";
const MONEV_DOT_ON_SELECTED = "bg-[#7DD3FC]";
const WIB_TIME = new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Jakarta" });
const meetingTime = (iso: string) => `${WIB_TIME.format(new Date(iso)).replace(":", ".")} WIB`;
const LAYERS: Array<[CalendarLayer, string]> = [["ALL", "Semua"], ["TASK", "Tugas"], ["MONEV", "Monev"]];
const ACTION_BTN =
  "inline-flex h-11 min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl px-3 text-[13.5px] font-semibold transition active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/40 md:h-10";

const TONE_TEXT: Record<CalendarTone, string> = {
  overdue: "Terlambat",
  urgent: "Mendesak/Terkendala",
  normal: "Aktif/Selesai",
};

/** Badge status bersama hanya punya warna terang; ini padanannya di mode gelap. */
const BADGE_DARK: Record<CalendarStatus, string> = {
  TODO: "dark:bg-white/[0.08] dark:text-slate-200 dark:ring-white/10",
  IN_PROGRESS: "dark:bg-[#34D399]/[0.12] dark:text-[#6EE7B7] dark:ring-[#34D399]/20",
  IN_REVIEW: "dark:bg-[#34D399]/20 dark:text-[#A7F3D0] dark:ring-[#34D399]/30",
  DONE: "dark:bg-[#15634D] dark:text-white dark:ring-[#15634D]",
};

const RING = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0F4C3A]/50 dark:focus-visible:ring-[#34D399]/60";
const PILL = cn("inline-flex h-9 items-center justify-center whitespace-nowrap rounded-full px-3.5 text-[13px] font-semibold transition active:scale-[0.97]", RING);
/** Baris kontrol muat satu baris mulai layar 360px. */
const COMPACT = "px-2 text-[12.5px] min-[375px]:px-2.5 sm:px-3 sm:text-[13px]";
const PILL_SOFT = "bg-[#F2F7F5] text-[#0F4C3A] hover:bg-[#E6F0EC] dark:bg-white/[0.06] dark:text-slate-200 dark:hover:bg-white/[0.1]";
const ICON_BTN = cn("inline-flex h-11 w-9 items-center justify-center rounded-full text-[#0F4C3A] transition hover:bg-[#F2F7F5] active:scale-95 md:h-9 dark:text-[#34D399] dark:hover:bg-white/[0.08]", RING);

/**
 * Kalender Tugas & Agenda Monev di Beranda. Data = tabel Task (Papan Tugas) dan MonevMeetingNote
 * (Media & Monev) yang sama, tanpa salinan. Panel tanggal terpilih memuat "+ Tambah Tugas"
 * (Split Composer dengan tenggat & Pekan terisi) dan "+ Rencana Monev".
 */
export function TaskCalendarCard({
  tasks,
  meetings,
  today: serverToday,
  currentUser,
  meetingMembers,
}: {
  tasks: CalendarTask[];
  meetings: MeetingDTO[];
  today: string;
  currentUser: { id: string; role: string };
  meetingMembers: MeetingMember[];
}) {
  const router = useRouter();
  const [today, setToday] = useState(serverToday);
  const [scope, setScope] = useState<CalendarScope>("MINE");
  const [layer, setLayer] = useState<CalendarLayer>("ALL");
  const [localMeetings, setLocalMeetings] = useState(meetings);
  const [planOpen, setPlanOpen] = useState(false);
  const canPlan = canCreateMeeting(currentUser.role);
  useEffect(() => setLocalMeetings(meetings), [meetings]);
  const [selected, setSelected] = useState(serverToday);
  /** Tanggal acuan tampilan: menentukan bulan (grid) sekaligus pekan (strip mobile). */
  const [anchor, setAnchor] = useState(serverToday);
  /** Hanya berpengaruh di mobile; ≥ 768px selalu satu bulan penuh. */
  const [monthOpen, setMonthOpen] = useState(false);
  const gridRef = useRef<HTMLDivElement>(null);

  // Halaman yang dibiarkan terbuka melewati tengah malam WIB tetap menandai "Hari Ini" yang benar.
  useEffect(() => {
    const tick = () => setToday(wibYmd(new Date()));
    tick();
    const timer = window.setInterval(tick, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const showTasks = layer !== "MONEV";
  const showMonev = layer !== "TASK";
  const scoped = useMemo(() => (!showTasks ? [] : scope === "MINE" ? tasks.filter((t) => t.mine) : tasks), [tasks, scope, showTasks]);
  const meetingsByDay = useMemo(() => {
    const map = new Map<string, MeetingDTO[]>();
    if (!showMonev) return map;
    for (const m of [...localMeetings].sort((a, b) => a.meetingDate.localeCompare(b.meetingDate))) {
      const day = wibYmd(new Date(m.meetingDate));
      map.set(day, [...(map.get(day) ?? []), m]);
    }
    return map;
  }, [localMeetings, showMonev]);
  const byDay = useMemo(() => {
    const map = new Map<string, CalendarTask[]>();
    for (const t of scoped) map.set(t.due, [...(map.get(t.due) ?? []), t]);
    return map;
  }, [scoped]);

  const weeks = useMemo(() => monthWeeks(anchor), [anchor]);
  const agenda = byDay.get(selected) ?? [];
  const dayMeetings = meetingsByDay.get(selected) ?? [];
  const nearest = agenda.length === 0 && dayMeetings.length === 0 && showTasks ? nearestDue(scoped, scope, today, selected) : null;
  const awayFromToday = selected !== today || monthOf(anchor) !== monthOf(today) || (!monthOpen && !weeks.some((w) => w.includes(anchor) && w.includes(today)));

  const select = (ymd: string) => {
    setSelected(ymd);
    setAnchor(ymd);
  };

  const step = (dir: 1 | -1) => {
    const weekMode = !monthOpen && window.matchMedia("(max-width: 767px)").matches;
    if (weekMode) return setAnchor(addDays(anchor, dir * 7));
    const target = shiftMonth(anchor, dir);
    // Kembali ke bulan yang memuat tanggal terpilih / hari ini → acuan pekan ikut ke sana.
    setAnchor([selected, today].find((d) => monthOf(d) === monthOf(target)) ?? target);
  };

  const onGridKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const move = ARROW_STEP[e.key];
    const from = (e.target as HTMLElement).dataset.calDay;
    if (!move || !from) return;
    e.preventDefault();
    const next = addDays(from, move);
    select(next);
    requestAnimationFrame(() => gridRef.current?.querySelector<HTMLElement>(`[data-cal-day="${next}"]`)?.focus());
  };

  return (
    <section
      className="rounded-3xl border border-[#0F4C3A]/10 bg-white p-4 shadow-sm sm:p-5 dark:border-white/10 dark:bg-[#0C1714]"
      aria-labelledby="task-calendar-title" data-tour="home-calendar"
      data-task-calendar={scope}
    >
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 items-center justify-between gap-2 lg:justify-start lg:gap-4">
          <div className="min-w-0">
            <h2 id="task-calendar-title" className="font-heading text-[16px] font-bold tracking-[-0.01em] text-[#0F172A] sm:text-[17px] dark:text-white">
              Kalender Tugas &amp; Agenda Monev
            </h2>
            <p className="mt-0.5 truncate text-[12.5px] text-[#64748B] dark:text-[#94A3B8]" aria-live="polite" data-cal-period="">
              <span className={cn(monthOpen ? "hidden" : "md:hidden")}>{weekLabel(anchor)}</span>
              <span className={cn(!monthOpen && "hidden md:inline")}>{longMonth(anchor)}</span>
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-0.5">
            {awayFromToday && (
              <button type="button" onClick={() => select(today)} className={cn(PILL, PILL_SOFT, "mr-1 px-3 text-[12.5px]")} data-cal-today-btn="">
                Hari Ini
              </button>
            )}
            <button type="button" onClick={() => step(-1)} aria-label="Periode sebelumnya" className={ICON_BTN} data-cal-prev="">
              <ChevronLeft className="h-5 w-5" strokeWidth={1.9} aria-hidden />
            </button>
            <button type="button" onClick={() => step(1)} aria-label="Periode berikutnya" className={ICON_BTN} data-cal-next="">
              <ChevronRight className="h-5 w-5" strokeWidth={1.9} aria-hidden />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-1.5 sm:gap-2">
          <div role="group" aria-label="Lapisan kalender" className="grid w-full grid-cols-3 rounded-full bg-[#F2F7F5] p-1 sm:flex sm:w-auto dark:bg-white/[0.06]" data-cal-layers="">
            {LAYERS.map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={layer === value}
                onClick={() => setLayer(value)}
                className={cn(PILL, COMPACT, layer === value ? "bg-[#0F4C3A] text-white dark:bg-[#15634D]" : "text-[#0F4C3A] dark:text-slate-200")}
                data-cal-layer={value}
              >
                {value === "MONEV" && <span className={cn("mr-1.5 h-1.5 w-1.5 rounded-full", layer === value ? "bg-[#7DD3FC]" : MONEV_DOT)} aria-hidden />}
                {label}
              </button>
            ))}
          </div>
          <div role="group" aria-label="Filter kalender tugas" className={cn("flex shrink-0 rounded-full bg-[#F2F7F5] p-1 dark:bg-white/[0.06]", !showTasks && "hidden")}>
            {([["MINE", "Tugas Saya"], ["TEAM", "Seluruh Tim"]] as const).map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={scope === value}
                onClick={() => setScope(value)}
                className={cn(
                  PILL,
                  COMPACT,
                  scope === value ? "bg-[#0F4C3A] text-white dark:bg-[#15634D]" : "text-[#0F4C3A] dark:text-slate-200"
                )}
                data-cal-scope={value}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            type="button"
            aria-expanded={monthOpen}
            onClick={() => setMonthOpen((v) => !v)}
            className={cn(PILL, PILL_SOFT, COMPACT, "h-11 md:hidden")}
            data-cal-mode={monthOpen ? "month" : "week"}
          >
            {monthOpen ? "Ringkas Pekan" : "Lihat Bulan"}
          </button>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[1.1fr_1fr] lg:items-start lg:gap-5" data-cal-layout="">
        <div className="min-w-0">
          <div className="-mx-2 sm:mx-0">
            <div className="grid grid-cols-7 pb-1 text-center text-[11.5px] font-medium text-[#64748B] dark:text-[#94A3B8]" aria-hidden>
              {DAY_NAMES.map((d) => (
                <span key={d}>{d}</span>
              ))}
            </div>
            <div ref={gridRef} role="group" aria-label={`Tanggal ${longMonth(anchor)}`} onKeyDown={onGridKey} data-cal-grid="">
              {weeks.map((week) => {
                const open = monthOpen || week.includes(anchor);
                return (
                  // Mobile: pekan lain melipat (grid 0fr) sehingga beralih pekan ↔ bulan terasa mulus.
                  <div
                    key={week[0]}
                    className={cn(
                      "grid transition-[grid-template-rows,visibility] duration-300 ease-out motion-reduce:transition-none md:visible md:grid-rows-[1fr]",
                      open ? "visible grid-rows-[1fr]" : "invisible grid-rows-[0fr]"
                    )}
                    data-cal-week={open ? "open" : "folded"}
                  >
                    <div className="grid min-h-0 grid-cols-7 overflow-hidden">
                      {week.map((ymd) => {
                        const items = byDay.get(ymd) ?? [];
                        const tones = dayTones(items, scope, today);
                        const monevCount = meetingsByDay.get(ymd)?.length ?? 0;
                        const on = ymd === selected;
                        const isToday = ymd === today;
                        const outside = monthOf(ymd) !== monthOf(anchor);
                        return (
                          <button
                            key={ymd}
                            type="button"
                            tabIndex={ymd === anchor ? 0 : -1}
                            aria-pressed={on}
                            aria-current={isToday ? "date" : undefined}
                            aria-label={`${longDate(ymd)}, ${items.length ? `${items.length} tugas (${tones.map((t) => TONE_TEXT[t]).join(", ")})` : "tidak ada tenggat"}${monevCount ? `, ${monevCount} agenda Monev` : ""}`}
                            onClick={() => select(ymd)}
                            className={cn(
                              "flex min-h-[44px] min-w-0 flex-col items-center justify-center gap-1 rounded-2xl text-[14px] tabular-nums transition-colors md:min-h-[48px] lg:min-h-[58px]",
                              RING,
                              on
                                ? "bg-[#0F4C3A] font-semibold text-white focus-visible:ring-white/70 dark:bg-[#15634D]"
                                : isToday
                                  ? "font-semibold text-[#0F4C3A] ring-1 ring-inset ring-[#0F4C3A]/45 dark:text-[#34D399] dark:ring-[#34D399]/45"
                                  : cn(
                                      "hover:bg-[#F2F7F5] dark:hover:bg-white/[0.06]",
                                      outside ? "text-[#64748B] dark:text-[#7C8D87]" : "text-[#0F172A] dark:text-[#F1F5F9]"
                                    )
                            )}
                            data-cal-day={ymd}
                          >
                            <span className="leading-none">{Number(ymd.slice(8))}</span>
                            <span className="flex h-1.5 items-center gap-[3px]" aria-hidden>
                              {tones.map((t) => (
                                <span key={t} className={cn("h-1.5 w-1.5 rounded-full", on ? DOT_ON_SELECTED[t] : DOT[t])} data-cal-dot={t} />
                              ))}
                              {monevCount > 0 && <span className={cn("h-1.5 w-1.5 rounded-full", on ? MONEV_DOT_ON_SELECTED : MONEV_DOT)} data-cal-dot="monev" />}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-2.5 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11px] text-[#64748B] lg:justify-start dark:text-[#94A3B8]" data-cal-legend="">
            {(["normal", "urgent", "overdue"] as const).map((t) => (
              <span key={t} className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span className={cn("h-1.5 w-1.5 rounded-full", DOT[t])} aria-hidden />
                {TONE_TEXT[t]}
              </span>
            ))}
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <span className={cn("h-1.5 w-1.5 rounded-full", MONEV_DOT)} aria-hidden />
              Rencana/Monev
            </span>
          </div>
        </div>

        <div className="min-w-0 rounded-2xl bg-[#F8FAF9] p-3.5 sm:p-4 dark:bg-[#08110E]" data-cal-agenda={selected}>
          <div className="flex items-baseline justify-between gap-3" aria-live="polite">
            <h3 className="min-w-0 font-heading text-[14.5px] font-semibold text-[#0F172A] dark:text-white">{longDate(selected)}</h3>
            <span className="shrink-0 text-[12.5px] tabular-nums text-[#64748B] dark:text-[#94A3B8]" data-cal-count={agenda.length}>
              {[showTasks && `${agenda.length} tugas`, showMonev && dayMeetings.length > 0 && `${dayMeetings.length} Monev`].filter(Boolean).join(" · ") || "0 agenda"}
            </span>
          </div>

          <div className={cn("mt-3 grid w-full gap-2.5 md:inline-grid md:w-auto md:auto-cols-fr md:grid-flow-col", canPlan ? "grid-cols-2 md:grid-cols-none" : "grid-cols-1")} data-cal-actions="">
            <button
              type="button"
              onClick={() => requestQuickTask({ dueDate: selected, stay: true })}
              className={cn(ACTION_BTN, "bg-[#0F4C3A] text-white hover:bg-[#15634D] dark:bg-[#15634D] dark:hover:bg-[#1B7A5E]")}
              data-cal-add-task=""
            >
              <Plus className="h-4 w-4 shrink-0" strokeWidth={2.2} /> Tambah Tugas
            </button>
            {canPlan && (
              <button
                type="button"
                onClick={() => setPlanOpen(true)}
                className={cn(ACTION_BTN, "border border-[#0284C7]/25 bg-white text-[#0369A1] hover:bg-[#F0F9FF] dark:border-[#38BDF8]/30 dark:bg-transparent dark:text-[#7DD3FC] dark:hover:bg-[#38BDF8]/10")}
                data-cal-add-monev=""
              >
                <CalendarPlus className="h-4 w-4 shrink-0" strokeWidth={2} /> Rencana Monev
              </button>
            )}
          </div>

          {dayMeetings.length > 0 && (
            <ul className="mt-3 space-y-2" data-cal-monev-list="">
              {dayMeetings.map((m) => {
                const planned = m.status === "PLANNED";
                const canComplete = planned && canEditMeeting(currentUser, m);
                return (
                  <li
                    key={m.id}
                    className="rounded-2xl border border-[#0284C7]/20 bg-white px-3.5 py-3 dark:border-[#38BDF8]/25 dark:bg-[#0F1D19]"
                    data-cal-monev={m.id}
                    data-cal-monev-status={m.status}
                  >
                    <span className="flex items-center gap-2">
                      <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", MONEV_DOT)} aria-hidden />
                      <span className="line-clamp-1 min-w-0 break-all text-[14px] font-medium text-[#0F172A] dark:text-[#F1F5F9]">{m.title}</span>
                    </span>
                    <span className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-[12px] text-[#64748B] dark:text-[#94A3B8]">
                      <Badge
                        className={cn(
                          "whitespace-nowrap",
                          planned
                            ? "bg-[#E0F2FE] text-[#0369A1] ring-1 ring-inset ring-[#0284C7]/20 dark:bg-[#38BDF8]/[0.12] dark:text-[#7DD3FC] dark:ring-[#38BDF8]/25"
                            : "bg-[#0F4C3A] text-white dark:bg-[#15634D]"
                        )}
                      >
                        {planned ? "Rencana Monev" : "Monev Terdokumentasi"}
                      </Badge>
                      <span className="tabular-nums">{meetingTime(m.meetingDate)} · {MEETING_TYPE_LABEL[m.meetingType]}</span>
                    </span>
                    {planned ? (
                      <span className={cn("mt-2.5 grid gap-2", canComplete ? "grid-cols-2" : "grid-cols-1")}>
                        <button
                          type="button"
                          onClick={() => shareMeetingInvite(m)}
                          className={cn(ACTION_BTN, "h-10 border border-[#0284C7]/20 bg-white px-2 text-[12.5px] text-[#0369A1] hover:bg-[#F0F9FF] md:h-9 dark:border-[#38BDF8]/25 dark:bg-transparent dark:text-[#7DD3FC]")}
                          data-cal-monev-invite=""
                        >
                          <Share2 className="h-3.5 w-3.5 shrink-0" /> Undangan WA
                        </button>
                        {canComplete && (
                          <Link
                            href={`/monev?tab=meeting&completeId=${encodeURIComponent(m.id)}`}
                            className={cn(ACTION_BTN, "h-auto min-h-10 whitespace-normal bg-[#0F4C3A] px-2 py-1.5 text-center text-[12.5px] leading-tight text-white hover:bg-[#15634D] md:min-h-9 dark:bg-[#15634D]")}
                            data-cal-monev-complete=""
                          >
                            <NotebookPen className="h-3.5 w-3.5 shrink-0" /> Catat Notulensi &amp; Upload Bukti
                          </Link>
                        )}
                      </span>
                    ) : (
                      <Link
                        href={`/monev?tab=meeting&meetingId=${encodeURIComponent(m.id)}`}
                        className="mt-2 inline-flex items-center gap-1 text-[12.5px] font-semibold text-[#0F4C3A] hover:underline dark:text-[#34D399]"
                        data-cal-monev-open=""
                      >
                        Lihat Notulensi <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          {!showTasks ? (
            dayMeetings.length === 0 && (
              <p className="py-4 text-[13px] text-[#64748B] dark:text-[#94A3B8]" data-cal-empty="monev">
                Tidak ada agenda Monev pada tanggal ini.
              </p>
            )
          ) : agenda.length === 0 ? (
            <div className="flex flex-col items-start gap-3 py-4">
              <p className="text-[13px] text-[#64748B] dark:text-[#94A3B8]">
                {dayMeetings.length > 0 ? "Tidak ada tenggat tugas pada tanggal ini." : showMonev ? "Tidak ada tenggat tugas maupun agenda Monev pada tanggal ini." : "Tidak ada tenggat tugas pada tanggal ini."}
              </p>
              {nearest && (
                <button type="button" onClick={() => select(nearest)} className={cn(PILL, "h-11 gap-1.5 bg-[#0F4C3A]/[0.08] text-[#0F4C3A] hover:bg-[#0F4C3A]/[0.13] md:h-9 dark:bg-[#34D399]/10 dark:text-[#34D399] dark:hover:bg-[#34D399]/[0.16]")} data-cal-nearest={nearest}>
                  Tenggat terdekat: {shortDate(nearest)}
                  <ArrowRight className="h-3.5 w-3.5" strokeWidth={2} aria-hidden />
                </button>
              )}
            </div>
          ) : (
            <ul className="mt-3 space-y-2 lg:max-h-[360px] lg:overflow-y-auto lg:pr-1" data-cal-list="">
              {agenda.map((task) => {
                const { status, blocked } = effective(task, scope);
                const meta = TASK_STATUS_META[status];
                const tone = taskTone(task, scope, today);
                return (
                  <li key={task.id}>
                    <Link
                      href={`/tugas?taskId=${encodeURIComponent(task.id)}`}
                      className={cn(
                        "block rounded-2xl border border-[#0F4C3A]/[0.08] bg-white px-3.5 py-3 transition hover:border-[#0F4C3A]/25 active:scale-[0.99] dark:border-white/10 dark:bg-[#0C1714] dark:hover:border-[#34D399]/35",
                        RING
                      )}
                      data-cal-task={task.id}
                      data-cal-task-status={blocked ? "BLOCKED" : status}
                    >
                      <span className="flex items-center gap-2">
                        <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", DOT[tone])} aria-hidden />
                        <span className="line-clamp-1 min-w-0 break-all text-[14px] font-medium text-[#0F172A] dark:text-[#F1F5F9]">{task.title}</span>
                      </span>
                      <span className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-[12px] text-[#64748B] dark:text-[#94A3B8]">
                        <Badge className={cn("whitespace-nowrap", blocked ? BLOCKED_BADGE : cn(meta.badgeClass, BADGE_DARK[status]))}>{blocked ? "Terkendala" : meta.label}</Badge>
                        <span className="min-w-0 truncate tabular-nums" data-cal-pic="">
                          {task.team ? `Seluruh Tim · ${task.team.done}/${task.team.total} selesai` : (task.assigneeName ?? "Tanpa PIC")}
                        </span>
                        {tone === "overdue" && <LateBadge />}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      {canPlan && (
        <MonevPlanForm
          open={planOpen}
          date={selected}
          members={meetingMembers}
          currentUserId={currentUser.id}
          onClose={() => setPlanOpen(false)}
          onSaved={(m) => {
            setLocalMeetings((list) => [...list.filter((x) => x.id !== m.id), m]);
            notifyWorkspaceMutation();
            router.refresh();
          }}
        />
      )}
    </section>
  );
}
