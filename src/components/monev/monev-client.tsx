"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  Copy,
  Eye,
  ExternalLink,
  FileText,
  GraduationCap,
  Image as ImageIcon,
  Plus,
  Save,
  Lightbulb,
} from "lucide-react";
import { Role, TaskStatus } from "@prisma/client";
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
import { ExamModeSwitch } from "@/components/shared/exam-mode-switch";
import { cn } from "@/lib/utils";
import { UnderlineTabs } from "@/components/finance-report/report-ui";
import { MeetingNotes } from "@/components/monev/meeting-notes";
import type { MeetingDTO, MeetingMember } from "@/lib/monev-meeting-shared";
import {
  ContextualEmptyGuide,
  ContextualTipBanner,
} from "@/components/shared/contextual-guide";
import { notifyWorkspaceMutation } from "@/components/shared/auto-live-sync";
import { UserAvatar } from "@/components/shared/user-avatar";
import { MEDIA_CHANNELS, TASK_STATUS_META } from "@/lib/constants";
import { formatRupiah, formatTanggalSingkat, isValidHttpUrl } from "@/lib/utils";
import { createMediaMetricSchema, createSprintSchema } from "@/lib/validators";
import { ExpandableTextarea } from "@/components/ui/expandable-textarea";

export interface MonevSprint {
  id: string;
  title: string;
  startDate: string;
  endDate: string;
  isAcademicFreeze: boolean;
  monevNotes: string | null;
  tasks: Array<{
    id: string;
    title: string;
    status: TaskStatus;
    assignee: {
      name: string;
      division: string;
    } | null;
  }>;
  mediaMetrics: Array<{
    id: string;
    sprintId: string;
    channel: string;
    title: string;
    url: string | null;
    viewsCount: number;
    proofImageUrl: string | null;
    status: string;
    note: string | null;
    createdAt: string;
    recordedBy: {
      id: string;
      name: string;
      avatarColor: string;
    };
  }>;
}

interface MonevClientProps {
  initialSprints: MonevSprint[];
  netCashBalance: number;
  dealCount: number;
  activeLeadsCount: number;
  currentUserRole: Role;
  /** Catatan Meeting Monev (tab kedua). */
  meetings?: MeetingDTO[];
  meetingMembers?: MeetingMember[];
  currentUser?: { id: string; role: string; name: string };
  initialTab?: MonevTab;
  initialMeetingId?: string | null;
  initialCompleteId?: string | null;
}

export type MonevTab = "laporan" | "meeting";

export function MonevClient({
  initialSprints,
  netCashBalance,
  dealCount,
  activeLeadsCount,
  currentUserRole,
  meetings = [],
  meetingMembers = [],
  currentUser,
  initialTab = "laporan",
  initialMeetingId = null,
  initialCompleteId = null,
}: MonevClientProps) {
  const [tab, setTab] = useState<MonevTab>(initialTab);
  const router = useRouter();
  const [sprints, setSprints] = useState<MonevSprint[]>(initialSprints);
  const [selectedSprintId, setSelectedSprintId] = useState(initialSprints[0]?.id ?? "");

  useEffect(() => {
    setSprints(initialSprints);
  }, [initialSprints]);

  const selectedSprint = useMemo(
    () => sprints.find((s) => s.id === selectedSprintId) ?? sprints[0] ?? null,
    [sprints, selectedSprintId]
  );

  const [notesDraft, setNotesDraft] = useState(selectedSprint?.monevNotes ?? "");
  const [savingNotes, setSavingNotes] = useState(false);
  const [notesSaved, setNotesSaved] = useState(false);
  const [togglingExam, setTogglingExam] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Modal Metrik Media / Press Release
  const [mediaModalOpen, setMediaModalOpen] = useState(false);
  const [mediaChannel, setMediaChannel] = useState<string>("Instagram");
  const [mediaTitle, setMediaTitle] = useState("");
  const [mediaUrl, setMediaUrl] = useState("");
  const [mediaViews, setMediaViews] = useState("0");
  const [mediaProofUrl, setMediaProofUrl] = useState("");
  const [mediaNote, setMediaNote] = useState("");
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [savingMedia, setSavingMedia] = useState(false);

  // Modal Sprint Baru
  const [sprintModalOpen, setSprintModalOpen] = useState(false);
  const [newSprintTitle, setNewSprintTitle] = useState("");
  const [newStartDate, setNewStartDate] = useState("");
  const [newEndDate, setNewEndDate] = useState("");
  const [sprintError, setSprintError] = useState<string | null>(null);
  const [savingSprint, setSavingSprint] = useState(false);

  const canManageSprint =
    currentUserRole === Role.SUPER_ADMIN || currentUserRole === Role.OPS_ADMIN;

  function handleSelectSprint(id: string) {
    setSelectedSprintId(id);
    const target = sprints.find((s) => s.id === id);
    setNotesDraft(target?.monevNotes ?? "");
    setNotesSaved(false);
    setErrorMsg(null);
  }

  async function handleToggleExamMode(nextValue: boolean) {
    if (!selectedSprint || !canManageSprint) return;
    setTogglingExam(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/sprints/${selectedSprint.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isAcademicFreeze: nextValue }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error ?? "Gagal mengubah Mode Ujian.");
        return;
      }
      setSprints((prev) =>
        prev.map((s) =>
          s.id === selectedSprint.id
            ? { ...s, isAcademicFreeze: data.sprint.isAcademicFreeze }
            : s
        )
      );
      notifyWorkspaceMutation();
      router.refresh();
    } finally {
      setTogglingExam(false);
    }
  }

  async function handleSaveNotes() {
    if (!selectedSprint || !canManageSprint) return;
    setSavingNotes(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/sprints/${selectedSprint.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ monevNotes: notesDraft }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error ?? "Gagal menyimpan catatan Monev.");
        return;
      }
      setSprints((prev) =>
        prev.map((s) =>
          s.id === selectedSprint.id ? { ...s, monevNotes: data.sprint.monevNotes } : s
        )
      );
      setNotesSaved(true);
      setTimeout(() => setNotesSaved(false), 2000);
      notifyWorkspaceMutation();
      router.refresh();
    } finally {
      setSavingNotes(false);
    }
  }

  async function handleCreateMedia(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedSprint) return;

    const payload = {
      sprintId: selectedSprint.id,
      channel: mediaChannel,
      title: mediaTitle,
      url: mediaUrl.trim() || null,
      viewsCount: Number(mediaViews || 0),
      proofImageUrl: mediaProofUrl.trim() || null,
      status: "Terbit",
      note: mediaNote.trim() || null,
    };

    const parsed = createMediaMetricSchema.safeParse(payload);
    if (!parsed.success) {
      setMediaError(parsed.error.issues[0]?.message ?? "Data metrik belum valid.");
      return;
    }

    setSavingMedia(true);
    setMediaError(null);
    try {
      const res = await fetch("/api/media", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setMediaError(data.error ?? "Gagal menyimpan metrik media.");
        return;
      }

      setSprints((prev) =>
        prev.map((s) =>
          s.id === selectedSprint.id
            ? { ...s, mediaMetrics: [data.metric, ...s.mediaMetrics] }
            : s
        )
      );
      setMediaModalOpen(false);
      setMediaTitle("");
      setMediaUrl("");
      setMediaViews("0");
      setMediaProofUrl("");
      setMediaNote("");
      notifyWorkspaceMutation();
      router.refresh();
    } finally {
      setSavingMedia(false);
    }
  }

  async function handleCreateSprint(e: React.FormEvent) {
    e.preventDefault();
    const payload = {
      title: newSprintTitle,
      startDate: newStartDate,
      endDate: newEndDate,
      isAcademicFreeze: false,
    };

    const parsed = createSprintSchema.safeParse(payload);
    if (!parsed.success) {
      setSprintError(parsed.error.issues[0]?.message ?? "Isian sprint belum lengkap.");
      return;
    }

    setSavingSprint(true);
    setSprintError(null);
    try {
      const res = await fetch("/api/sprints", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setSprintError(data.error ?? "Gagal membuat sprint baru.");
        return;
      }

      const created: MonevSprint = {
        ...data.sprint,
        tasks: [],
        mediaMetrics: [],
      };
      setSprints((prev) => [created, ...prev]);
      setSelectedSprintId(created.id);
      setNotesDraft("");
      setSprintModalOpen(false);
      setNewSprintTitle("");
      setNewStartDate("");
      setNewEndDate("");
      router.refresh();
    } finally {
      setSavingSprint(false);
    }
  }

  async function handleCopySummary() {
    if (!selectedSprint) return;
    const doneCount = selectedSprint.tasks.filter((t) => t.status === TaskStatus.DONE).length;
    const totalCount = selectedSprint.tasks.length;
    const pct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;
    const viewsTotal = selectedSprint.mediaMetrics.reduce((acc, m) => acc + m.viewsCount, 0);
    const mediaLines = selectedSprint.mediaMetrics.map(
      (m, i) => `  ${i + 1}. [${m.channel}] ${m.title} (${m.viewsCount.toLocaleString("id-ID")} tayangan)`
    );

    const text = [
      `LAPORAN MONEV KARYAKITA AI & VENTURE STUDIO`,
      `Periode: ${selectedSprint.title} (${formatTanggalSingkat(selectedSprint.startDate)} - ${formatTanggalSingkat(selectedSprint.endDate)})`,
      `Status Akademik (Mode Ujian): ${selectedSprint.isAcademicFreeze ? "Aktif" : "Normal"}`,
      ``,
      `1. Kinerja Operasional Tim`,
      `- Penyelesaian tugas: ${doneCount}/${totalCount} tugas (${pct}%)`,
      ``,
      `2. Pipeline Prospek Klien`,
      `- Prospek berjalan: ${activeLeadsCount} usaha`,
      `- Kesepakatan (Deal): ${dealCount} klien`,
      ``,
      `3. Keuangan & Kas Studio`,
      `- Kas cadangan (Pembukuan): ${formatRupiah(netCashBalance)}`,
      `- Sisihan Zakat/Infaq (2,5%): ${formatRupiah(Math.max(0, Math.round(netCashBalance * 0.025)))}`,
      ``,
      `4. Eksposur Media & Press Release (${viewsTotal.toLocaleString("id-ID")} total tayangan)`,
      ...(mediaLines.length > 0 ? mediaLines : ["  - Belum ada publikasi tercatat"]),
      ``,
      `5. Catatan Evaluasi`,
      notesDraft.trim() || "-",
    ].join("\n");

    await navigator.clipboard.writeText(text);
    setCopiedSummary(true);
    setTimeout(() => setCopiedSummary(false), 2200);
  }

  if (!selectedSprint) {
    return (
      <div className="apple-card p-10 text-center">
        <p className="text-[15px] font-medium text-[#1D1D1F]">Belum ada sprint mingguan.</p>
        {canManageSprint && (
          <Button className="mt-4" onClick={() => setSprintModalOpen(true)}>
            <Plus className="h-4 w-4" strokeWidth={1.75} />
            Buat Sprint Pertama
          </Button>
        )}
      </div>
    );
  }

  const doneTasks = selectedSprint.tasks.filter((t) => t.status === TaskStatus.DONE).length;
  const totalTasks = selectedSprint.tasks.length;
  const completionPct = totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0;
  const totalViews = selectedSprint.mediaMetrics.reduce((sum, m) => sum + m.viewsCount, 0);

  return (
    <div className="space-y-6">
      {/* Header Laporan Monev (.aurora-card) */}
      <section className="aurora-card p-6 sm:p-7">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <PopUpSelect
                ariaLabel="Pilih Periode Sprint"
                value={selectedSprint.id}
                onValueChange={handleSelectSprint}
                shape="capsule"
                variant="tinted"
                options={sprints.map((sp) => ({ value: sp.id, label: sp.title }))}
              />

              <span className="text-[13px] text-[#6E6E73] tabular-nums">
                {formatTanggalSingkat(selectedSprint.startDate)} –{" "}
                {formatTanggalSingkat(selectedSprint.endDate)}
              </span>
            </div>

            <h2 className="font-heading text-[24px] font-bold tracking-[-0.025em] text-[#1D1D1F]">
              Media &amp; Laporan Monev
            </h2>
            <p className="text-[14px] text-[#6E6E73]">
              Ringkasan evaluasi pekanan siap presentasi dosen, Press Release, dan bukti eksposur media.
            </p>
          </div>

          {/* Mobile: Salin Ringkasan penuh, lalu Mode Ujian + Sprint Baru 50/50; desktop: sebaris */}
          <div className="grid w-full grid-cols-2 gap-2.5 lg:flex lg:w-auto lg:flex-wrap lg:items-center" data-monev-actions="" data-tour="monev-actions">
            <ExamModeSwitch
              checked={selectedSprint.isAcademicFreeze}
              disabled={!canManageSprint}
              loading={togglingExam}
              onToggle={handleToggleExamMode}
              className={cn("order-2 max-lg:h-11 max-lg:w-full max-lg:rounded-2xl lg:order-none", !canManageSprint && "col-span-2")}
            />

            <Button type="button" variant="filled" shape="capsule" onClick={handleCopySummary} className="order-1 col-span-2 max-lg:h-11 max-lg:w-full max-lg:justify-center max-lg:rounded-2xl lg:order-none">
              {copiedSummary ? (
                <>
                  <Check className="h-4 w-4" strokeWidth={1.75} />
                  Ringkasan Disalin ✓
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" strokeWidth={1.75} />
                  Salin Ringkasan Monev
                </>
              )}
            </Button>

            {canManageSprint && (
              <Button type="button" variant="liquidGlass" shape="capsule" onClick={() => setSprintModalOpen(true)} className="order-3 max-lg:h-11 max-lg:w-full max-lg:justify-center max-lg:rounded-2xl lg:order-none">
                <Plus className="h-4 w-4" strokeWidth={1.75} />
                Sprint Baru
              </Button>
            )}
          </div>
        </div>
      </section>

      {currentUser && (
        <UnderlineTabs
          tourKey="monev-tabs"
          ariaLabel="Bagian Media & Monev"
          tabs={[
            { id: "laporan" as const, label: "Laporan Sprint" },
            { id: "meeting" as const, label: "Catatan Meeting" },
          ]}
          value={tab}
          onChange={(t) => {
            setTab(t);
            const url = new URL(window.location.href);
            if (t === "meeting") url.searchParams.set("tab", "meeting");
            else url.searchParams.delete("tab");
            url.searchParams.delete("meetingId");
            window.history.replaceState(null, "", url.toString());
          }}
        />
      )}

      {errorMsg && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-[13.5px] text-rose-700">
          {errorMsg}
        </div>
      )}

      {tab === "meeting" && currentUser ? (
        <MeetingNotes initialMeetings={meetings} members={meetingMembers} currentUser={currentUser} initialOpenId={initialMeetingId} initialCompleteId={initialCompleteId} />
      ) : (
      <>

      {selectedSprint.isAcademicFreeze && (
        <ContextualTipBanner
          tipId={`monev-exam-${selectedSprint.id}`}
          tone="amber"
          icon={<GraduationCap className="h-4 w-4" strokeWidth={1.75} />}
          title="Mode Ujian Aktif pada Sprint Ini"
          description="Ringkasan Monev yang disalin otomatis menandai status jeda UTS/UAS agar dosen pembimbing mengetahui penyesuaian beban pekanan tim."
        />
      )}

      {/* Ringkasan Angka Pekanan */}
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4" data-tour="monev-stats">
        <div className="apple-card p-5">
          <p className="text-[13px] font-medium text-[#6E6E73]">Penyelesaian Tugas</p>
          <p className="mt-2 font-heading text-[26px] font-bold text-[#1D1D1F] tabular-nums">
            {completionPct}%
          </p>
          <p className="mt-1 text-[12.5px] text-[#6E6E73] tabular-nums">
            {doneTasks} dari {totalTasks} tugas selesai
          </p>
        </div>

        <div className="apple-card p-5">
          <p className="text-[13px] font-medium text-[#6E6E73]">Eksposur Media</p>
          <p className="mt-2 font-heading text-[26px] font-bold text-[#0F4C3A] tabular-nums">
            {totalViews.toLocaleString("id-ID")}
          </p>
          <p className="mt-1 text-[12.5px] text-[#6E6E73] tabular-nums">
            Dari {selectedSprint.mediaMetrics.length} publikasi pekan ini
          </p>
        </div>

        <div className="apple-card p-5">
          <p className="text-[13px] font-medium text-[#6E6E73]">Pipeline Klien</p>
          <p className="mt-2 font-heading text-[26px] font-bold text-[#1D1D1F] tabular-nums">
            {dealCount} Deal
          </p>
          <p className="mt-1 text-[12.5px] text-[#6E6E73] tabular-nums">
            {activeLeadsCount} prospek aktif berjalan
          </p>
        </div>

        <div className="apple-card p-5">
          <p className="text-[13px] font-medium text-[#6E6E73]">Saldo Kas Studio</p>
          <p className="mt-2 font-heading text-[22px] font-bold text-[#1D1D1F] tabular-nums">
            {formatRupiah(netCashBalance)}
          </p>
          <p className="mt-1 text-[12.5px] text-[#6E6E73]">Kas cadangan dari Pembukuan resmi</p>
        </div>
      </section>

      {/* Catatan Evaluasi + Rekap Status Tugas */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="apple-card space-y-4 p-6 lg:col-span-6" data-tour="monev-notes">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <FileText className="h-[18px] w-[18px] text-[#0F4C3A]" strokeWidth={1.75} />
              <h3 className="font-heading text-[16px] font-semibold text-[#1D1D1F]">
                Catatan Evaluasi Pekanan
              </h3>
            </div>
            {canManageSprint && (
              <Button
                type="button"
                variant="tinted"
                shape="capsule"
                size="sm"
                disabled={savingNotes}
                onClick={handleSaveNotes}
              >
                {notesSaved ? (
                  <>
                    <Check className="h-3.5 w-3.5" strokeWidth={1.75} />
                    Tersimpan
                  </>
                ) : (
                  <>
                    <Save className="h-3.5 w-3.5" strokeWidth={1.75} />
                    {savingNotes ? "Menyimpan..." : "Simpan Catatan"}
                  </>
                )}
              </Button>
            )}
          </div>

          <Textarea
            value={notesDraft}
            disabled={!canManageSprint}
            onChange={(e) => setNotesDraft(e.target.value)}
            rows={6}
            placeholder="Tulis kesimpulan evaluasi pekanan, kendala divisi, dan rencana tindak lanjut..."
          />
          {!canManageSprint && (
            <p className="text-[12px] text-[#6E6E73]">
              Catatan evaluasi dapat disunting oleh Super Admin atau Admin Operasional.
            </p>
          )}
        </div>

        <div className="apple-card p-6 lg:col-span-6">
          <h3 className="mb-3 font-heading text-[16px] font-semibold text-[#1D1D1F]">
            Rekap Status Tugas ({selectedSprint.title})
          </h3>
          {selectedSprint.tasks.length === 0 ? (
            <p className="rounded-2xl bg-[#F5F5F7] p-6 text-center text-[13.5px] text-[#6E6E73]">
              Belum ada tugas pada sprint ini.
            </p>
          ) : (
            <div className="max-h-[250px] divide-y divide-black/[0.06] overflow-y-auto pr-1">
              {selectedSprint.tasks.map((task) => {
                const meta = TASK_STATUS_META[task.status];
                return (
                  <div key={task.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-[13.5px] font-medium text-[#1D1D1F]">
                        {task.title}
                      </p>
                      <p className="text-[12px] text-[#6E6E73]">
                        {task.assignee ? `${task.assignee.name} · ${task.assignee.division}` : "Seluruh Tim"}
                      </p>
                    </div>
                    <Badge className={meta.badgeClass}>{meta.label}</Badge>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Press Release & Bukti Eksposur Media */}
      <section className="apple-card space-y-4 p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="font-heading text-[17px] font-semibold text-[#1D1D1F]">
              Press Release &amp; Bukti Eksposur Media ({selectedSprint.title})
            </h3>
            <p className="text-[13px] text-[#6E6E73]">
              Dokumentasi publikasi Instagram, TikTok, dan liputan media eksternal untuk bukti Monev.
            </p>
          </div>
          <Button data-fab-action="" data-fab-label="Catat Publikasi" data-tour="monev-media" type="button" onClick={() => setMediaModalOpen(true)}>
            <Plus className="h-4 w-4" strokeWidth={1.75} />
            Catat Publikasi
          </Button>
        </div>

        {selectedSprint.mediaMetrics.length === 0 ? (
          <ContextualEmptyGuide
            icon={<Lightbulb className="h-5 w-5" strokeWidth={1.75} />}
            badgeLabel="Panduan Kontekstual · Eksposur Media"
            title="Belum Ada Publikasi Media Dicatat di Sprint Ini"
            description="Dokumentasikan konten Instagram, TikTok, dan liputan media eksternal sebagai bukti capaian eksposur dalam laporan Monev dosen."
            steps={[
              "Pilih kanal publikasi dan tuliskan judul konten atau berita",
              "Isi jumlah tayangan serta tautan postingan atau bukti gambar",
              "Klik Salin Ringkasan Monev di atas untuk laporan siap tempel",
            ]}
            actionLabel="Catat Publikasi Pertama"
            onAction={() => setMediaModalOpen(true)}
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {selectedSprint.mediaMetrics.map((metric) => (
              <div
                key={metric.id}
                className="flex flex-col justify-between rounded-2xl border border-black/[0.07] bg-[#FAFAFB] p-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <Badge shape="square" className="bg-[#F5F5F7] text-[#3A3A3C] ring-1 ring-inset ring-black/[0.08]">
                      {metric.channel}
                    </Badge>
                    <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#0F4C3A] tabular-nums">
                      <Eye className="h-3.5 w-3.5" strokeWidth={1.75} />
                      {metric.viewsCount.toLocaleString("id-ID")}
                    </span>
                  </div>

                  <h4 className="mt-3 font-heading text-[14.5px] font-semibold leading-snug text-[#1D1D1F]">
                    {metric.title}
                  </h4>

                  {metric.note && (
                    <p className="mt-1.5 whitespace-pre-line break-words text-[12.5px] leading-relaxed text-[#6E6E73]" data-media-note-text="">
                      {metric.note}
                    </p>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-black/[0.05] pt-3">
                  <div className="flex items-center gap-2">
                    <UserAvatar
                      name={metric.recordedBy.name}
                      avatarColor={metric.recordedBy.avatarColor}
                      size="sm"
                    />
                    <span className="text-[12px] text-[#6E6E73]">
                      {metric.recordedBy.name}
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    {isValidHttpUrl(metric.proofImageUrl) && (
                      <a
                        href={metric.proofImageUrl!}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[12px] font-medium text-[#B45309] hover:underline"
                      >
                        <ImageIcon className="h-3 w-3" strokeWidth={1.75} />
                        Bukti
                      </a>
                    )}
                    {isValidHttpUrl(metric.url) && (
                      <a
                        href={metric.url!}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[12px] font-medium text-[#0F4C3A] hover:underline"
                      >
                        Buka
                        <ExternalLink className="h-3 w-3" strokeWidth={1.75} />
                      </a>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
      </>
      )}

      {/* Modal Catat Publikasi Media */}
      <Dialog open={mediaModalOpen} onOpenChange={setMediaModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Catat Publikasi &amp; Metrik Media</DialogTitle>
            <DialogDescription>
              Tambahkan Press Release atau konten yang tayang pada {selectedSprint.title}.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateMedia} className="space-y-4">
            {mediaError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[13px] text-rose-700">
                {mediaError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <Label>Kanal Media</Label>
                <PopUpSelect
                  ariaLabel="Kanal Media"
                  value={mediaChannel}
                  onValueChange={setMediaChannel}
                  shape="roundedRect"
                  variant="field"
                  options={MEDIA_CHANNELS.map((ch) => ({ value: ch, label: ch }))}
                />
              </div>
              <div>
                <Label htmlFor="mediaViews">Jumlah Tayangan (Views)</Label>
                <Input
                  id="mediaViews"
                  type="number"
                  min={0}
                  value={mediaViews}
                  onChange={(e) => setMediaViews(e.target.value)}
                  className="tabular-nums"
                />
              </div>
            </div>

            <div>
              <Label htmlFor="mediaTitle">Judul Konten / Press Release</Label>
              <Input
                id="mediaTitle"
                required
                value={mediaTitle}
                onChange={(e) => setMediaTitle(e.target.value)}
                placeholder="Contoh: Liputan UMKM Sentul & Reels Studi Kasus"
              />
            </div>

            <div>
              <Label htmlFor="mediaUrl">Tautan Publikasi (Opsional)</Label>
              <Input
                id="mediaUrl"
                type="url"
                value={mediaUrl}
                onChange={(e) => setMediaUrl(e.target.value)}
                placeholder="https://instagram.com/p/..."
              />
            </div>

            <div>
              <Label htmlFor="mediaProof">Tautan Bukti Tangkapan Layar (Opsional)</Label>
              <Input
                id="mediaProof"
                type="url"
                value={mediaProofUrl}
                onChange={(e) => setMediaProofUrl(e.target.value)}
                placeholder="https://drive.google.com/..."
              />
            </div>

            <ExpandableTextarea
              id="mediaNote"
              label="Catatan Publikasi Media"
              value={mediaNote}
              onValueChange={setMediaNote}
              placeholder="Contoh: Mendapat 3 DM menanyakan harga jasa..."
              data-media-note=""
            />

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="plain" shape="roundedRect" onClick={() => setMediaModalOpen(false)}>
                Batal
              </Button>
              <Button type="submit" variant="filled" shape="roundedRect" disabled={savingMedia}>
                {savingMedia ? "Menyimpan..." : "Simpan Publikasi"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal Sprint Baru */}
      <Dialog open={sprintModalOpen} onOpenChange={setSprintModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Buat Sprint Mingguan Baru</DialogTitle>
            <DialogDescription>
              Buka periode kerja baru untuk pekan mendatang.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateSprint} className="space-y-4">
            {sprintError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[13px] text-rose-700">
                {sprintError}
              </div>
            )}

            <div>
              <Label htmlFor="sprintTitle">Nama Sprint</Label>
              <Input
                id="sprintTitle"
                required
                value={newSprintTitle}
                onChange={(e) => setNewSprintTitle(e.target.value)}
                placeholder="Contoh: Pekan 4 · Des 2026"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="sprintStart">Tanggal Mulai</Label>
                <Input
                  id="sprintStart"
                  type="date"
                  required
                  value={newStartDate}
                  onChange={(e) => setNewStartDate(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="sprintEnd">Tanggal Selesai</Label>
                <Input
                  id="sprintEnd"
                  type="date"
                  required
                  value={newEndDate}
                  onChange={(e) => setNewEndDate(e.target.value)}
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="plain" shape="roundedRect" onClick={() => setSprintModalOpen(false)}>
                Batal
              </Button>
              <Button type="submit" variant="filled" shape="roundedRect" disabled={savingSprint}>
                {savingSprint ? "Membuat..." : "Buat Sprint"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
