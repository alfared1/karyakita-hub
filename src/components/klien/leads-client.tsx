"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  BriefcaseBusiness,
  CalendarClock,
  ExternalLink,
  MessageSquare,
  Plus,
  Search,
  Lightbulb,
  MapPin,
  Trash2,
} from "lucide-react";
import { LeadStage, Role } from "@prisma/client";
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
import { SlideOverSheet } from "@/components/ui/sheet";
import { UserAvatar } from "@/components/shared/user-avatar";
import {
  ContextualEmptyGuide,
  ContextualTipBanner,
} from "@/components/shared/contextual-guide";
import { notifyWorkspaceMutation } from "@/components/shared/auto-live-sync";
import { LEAD_STAGE_META } from "@/lib/constants";
import { cn, formatTanggalSingkat, isValidHttpUrl } from "@/lib/utils";
import { createLeadSchema, updateLeadSchema } from "@/lib/validators";
import {
  LeadContactFields,
  LeadContactSummary,
  emptyLeadContact,
  leadContactFrom,
  leadContactPayload,
  type LeadContactValue,
} from "@/components/klien/lead-contact";
import { ExpandableTextarea } from "@/components/ui/expandable-textarea";

export interface LeadItem {
  id: string;
  businessName: string;
  category: string;
  contactChannel: string | null;
  contactName?: string | null;
  leadSource?: string | null;
  contactAddress?: string | null;
  createdByName?: string | null;
  demoUrl: string | null;
  stage: LeadStage;
  picId: string;
  notes: string | null;
  nextFollowUp: string | null;
  pic: {
    id: string;
    name: string;
    fullName: string;
    division: string;
    avatarColor: string;
  };
}

interface LeadsClientProps {
  initialLeads: LeadItem[];
  members: Array<{
    id: string;
    name: string;
    fullName: string;
    division: string;
  }>;
  currentUser: {
    id: string;
    role: Role;
  };
  initialLeadId?: string;
}

const STAGES: LeadStage[] = [
  LeadStage.RISET,
  LeadStage.DEMO_SIAP,
  LeadStage.OUTREACH,
  LeadStage.DISKUSI,
  LeadStage.DEAL,
  LeadStage.BATAL,
];


/** Chip filter status: mobile h-9 text-xs (pill bar geser), desktop h-8 text-[12.5px] semibold seperti semula. */
const LEAD_CHIP =
  "inline-flex h-9 shrink-0 items-center whitespace-nowrap rounded-full px-3.5 text-xs font-medium transition-all active:scale-[0.97] md:h-8 md:text-[12.5px] md:font-semibold";
const LEAD_CHIP_IDLE = "border border-[#0F4C3A]/10 bg-[#F2F7F5] text-[#334155] md:border-transparent dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-300";

export function LeadsClient({
  initialLeads,
  members,
  currentUser,
  initialLeadId,
}: LeadsClientProps) {
  const router = useRouter();
  const [leads, setLeads] = useState<LeadItem[]>(initialLeads);
  const [stageFilter, setStageFilter] = useState<LeadStage | "ALL">("ALL");
  const [search, setSearch] = useState("");
  const [poppedLeadId, setPoppedLeadId] = useState<string | null>(null);

  // Master-Detail active lead + mobile sheet
  const defaultLead =
    (initialLeadId ? initialLeads.find((l) => l.id === initialLeadId) : null) ??
    initialLeads[0] ??
    null;

  const [activeLead, setActiveLead] = useState<LeadItem | null>(defaultLead);
  const [sheetOpen, setSheetOpen] = useState<boolean>(Boolean(initialLeadId));

  const [editStage, setEditStage] = useState<LeadStage>(
    defaultLead?.stage ?? LeadStage.RISET
  );
  const [editContact, setEditContact] = useState<LeadContactValue>(defaultLead ? leadContactFrom(defaultLead) : emptyLeadContact());
  const [editDemoUrl, setEditDemoUrl] = useState(defaultLead?.demoUrl ?? "");
  const [editPicId, setEditPicId] = useState(defaultLead?.picId ?? currentUser.id);
  const [editFollowUp, setEditFollowUp] = useState(
    defaultLead?.nextFollowUp ? defaultLead.nextFollowUp.slice(0, 10) : ""
  );
  const [editNotes, setEditNotes] = useState(defaultLead?.notes ?? "");
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  // Modal create
  const [createOpen, setCreateOpen] = useState(false);
  const [newBusinessName, setNewBusinessName] = useState("");
  const [newCategory, setNewCategory] = useState("");
  const [newContact, setNewContact] = useState<LeadContactValue>(emptyLeadContact());
  const [newDemoUrl, setNewDemoUrl] = useState("");
  const [newStage, setNewStage] = useState<LeadStage>(LeadStage.RISET);
  const [newPicId, setNewPicId] = useState(currentUser.id);
  const [newFollowUp, setNewFollowUp] = useState("");
  const [newNotes, setNewNotes] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const canDelete =
    currentUser.role === Role.SUPER_ADMIN ||
    currentUser.role === Role.OPS_ADMIN ||
    currentUser.role === Role.TECH_CRM;

  useEffect(() => {
    setLeads(initialLeads);
    setActiveLead((prev) => {
      if (initialLeads.length === 0) {
        setSheetOpen(false);
        return null;
      }
      if (!prev) {
        return (
          (initialLeadId ? initialLeads.find((l) => l.id === initialLeadId) : null) ??
          initialLeads[0]
        );
      }
      const stillExists = initialLeads.some((l) => l.id === prev.id);
      if (!stillExists) {
        setSheetOpen(false);
        return initialLeads[0];
      }
      return prev;
    });
  }, [initialLeads, initialLeadId]);

  useEffect(() => {
    if (activeLead) {
      setEditStage(activeLead.stage);
      setEditContact(leadContactFrom(activeLead));
      setEditDemoUrl(activeLead.demoUrl ?? "");
      setEditPicId(activeLead.picId);
      setEditFollowUp(activeLead.nextFollowUp ? activeLead.nextFollowUp.slice(0, 10) : "");
      setEditNotes(activeLead.notes ?? "");
      setSheetError(null);
      setSavedNotice(false);
    }
  }, [activeLead]);

  const filteredLeads = useMemo(() => {
    const q = search.trim().toLowerCase();
    return leads.filter((lead) => {
      if (stageFilter !== "ALL" && lead.stage !== stageFilter) return false;
      if (
        q &&
        !lead.businessName.toLowerCase().includes(q) &&
        !lead.category.toLowerCase().includes(q) &&
        !(lead.notes ?? "").toLowerCase().includes(q) &&
        !(lead.contactName ?? "").toLowerCase().includes(q) &&
        !(lead.contactAddress ?? "").toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [leads, stageFilter, search]);

  function selectLead(lead: LeadItem) {
    setActiveLead(lead);
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      setSheetOpen(true);
    }
  }

  async function handleSaveLead(e: React.FormEvent) {
    e.preventDefault();
    if (!activeLead) return;

    const payload = {
      stage: editStage,
      ...leadContactPayload(editContact),
      demoUrl: editDemoUrl.trim() || null,
      picId: editPicId,
      nextFollowUp: editFollowUp || null,
      notes: editNotes.trim() || null,
    };

    const parsed = updateLeadSchema.safeParse(payload);
    if (!parsed.success) {
      setSheetError(parsed.error.issues[0]?.message ?? "Periksa kembali data prospek.");
      return;
    }

    setSavingEdit(true);
    setSheetError(null);

    try {
      const res = await fetch(`/api/leads/${activeLead.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setSheetError(data.error ?? "Gagal memperbarui data prospek.");
        return;
      }

      setLeads((prev) => prev.map((l) => (l.id === data.lead.id ? data.lead : l)));
      setActiveLead(data.lead);
      setPoppedLeadId(data.lead.id);
      setSavedNotice(true);
      setTimeout(() => {
        setPoppedLeadId(null);
        setSavedNotice(false);
      }, 1500);
      if (sheetOpen) setSheetOpen(false);
      notifyWorkspaceMutation();
      router.refresh();
    } catch {
      setSheetError("Gangguan koneksi saat menyimpan prospek.");
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDeleteLead() {
    if (!activeLead) return;
    setSavingEdit(true);
    try {
      const res = await fetch(`/api/leads/${activeLead.id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setSheetError(data?.error ?? "Gagal menghapus prospek.");
        return;
      }
      const remaining = leads.filter((l) => l.id !== activeLead.id);
      setLeads(remaining);
      setActiveLead(remaining[0] ?? null);
      setSheetOpen(false);
      notifyWorkspaceMutation();
      router.refresh();
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleCreateLead(e: React.FormEvent) {
    e.preventDefault();
    const payload = {
      businessName: newBusinessName,
      category: newCategory,
      ...leadContactPayload(newContact),
      demoUrl: newDemoUrl.trim() || null,
      stage: newStage,
      picId: newPicId,
      nextFollowUp: newFollowUp || null,
      notes: newNotes.trim() || null,
    };

    const parsed = createLeadSchema.safeParse(payload);
    if (!parsed.success) {
      setCreateError(parsed.error.issues[0]?.message ?? "Data prospek belum lengkap.");
      return;
    }

    setCreating(true);
    setCreateError(null);

    try {
      const res = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setCreateError(data.error ?? "Gagal menambahkan prospek baru.");
        return;
      }

      setLeads((prev) => [data.lead, ...prev]);
      setActiveLead(data.lead);
      setCreateOpen(false);
      setNewBusinessName("");
      setNewCategory("");
      setNewContact(emptyLeadContact());
      setNewDemoUrl("");
      setNewNotes("");
      setNewFollowUp("");
      notifyWorkspaceMutation();
      router.refresh();
    } catch {
      setCreateError("Terjadi kesalahan koneksi saat menyimpan prospek.");
    } finally {
      setCreating(false);
    }
  }

  const DetailForm = (formId: string) =>
    activeLead ? (
      <form id={formId} onSubmit={handleSaveLead} className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl bg-[#F5F5F7] p-4">
          <div>
            <p className="text-[12px] font-medium text-[#6E6E73]">{activeLead.category}</p>
            <h3 className="font-heading text-[18px] font-bold text-[#1D1D1F]">
              {activeLead.businessName}
            </h3>
          </div>
          <div className="flex items-center gap-2">
            {isValidHttpUrl(editDemoUrl) && (
              <Button asChild size="sm" variant="tinted" shape="capsule">
                <a href={editDemoUrl} target="_blank" rel="noreferrer">
                  Buka Link Demo
                  <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.75} />
                </a>
              </Button>
            )}
            <Badge
              pop={poppedLeadId === activeLead.id}
              className={LEAD_STAGE_META[activeLead.stage].badgeClass}
            >
              {LEAD_STAGE_META[activeLead.stage].label}
            </Badge>
          </div>
        </div>

        {sheetError && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[13px] text-rose-700">
            {sheetError}
          </div>
        )}

        <LeadContactSummary lead={activeLead} />

        {(editStage === LeadStage.DEMO_SIAP || editStage === LeadStage.OUTREACH) &&
          (!isValidHttpUrl(editDemoUrl) || !editFollowUp) && (
            <ContextualTipBanner
              tipId="klien-demo-followup"
              tone="slate"
              icon={<Lightbulb className="h-4 w-4" strokeWidth={1.75} />}
              title="Lengkapi Tautan Demo & Jadwal Follow-Up"
              description="Prospek berada di tahap siap kirim demo. Cantumkan tautan demo dan tanggal follow-up agar tim tidak melewatkan tindak lanjut."
            />
          )}

        <div>
          <Label>Tahap Pipeline Umpan Cepat</Label>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {STAGES.map((stage) => {
              const meta = LEAD_STAGE_META[stage];
              const selected = editStage === stage;
              return (
                <button
                  key={stage}
                  type="button"
                  onClick={() => setEditStage(stage)}
                  className={cn(
                    "min-h-[44px] sm:min-h-0 rounded-[12px] px-3 py-2 text-[13px] font-medium transition-all active:scale-[0.97]",
                    selected
                      ? "bg-[#0F4C3A]/[0.12] text-[#0F4C3A] ring-2 ring-[#0F4C3A]/20 animate-pill-pop"
                      : "bg-[#F5F5F7]/90 text-[#1D1D1F] hover:bg-[#ECECF0]"
                  )}
                >
                  {meta.label}
                </button>
              );
            })}
          </div>
        </div>

        <LeadContactFields idPrefix={formId} value={editContact} onChange={setEditContact} />

        <div className="grid grid-cols-1 gap-3">
          <div>
            <Label htmlFor={`${formId}-demo`}>Tautan Demo Produk</Label>
            <Input
              id={`${formId}-demo`}
              type="url"
              value={editDemoUrl}
              onChange={(e) => setEditDemoUrl(e.target.value)}
              placeholder="https://demo.karyakita.id/..."
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <Label>PIC</Label>
            <PopUpSelect
              ariaLabel="PIC Prospek"
              value={editPicId}
              onValueChange={setEditPicId}
              shape="roundedRect"
              variant="field"
              options={members.map((m) => ({
                value: m.id,
                label: `${m.name} (${m.division})`,
              }))}
            />
          </div>
          <div>
            <Label htmlFor={`${formId}-followup`}>Jadwal Follow-Up</Label>
            <Input
              id={`${formId}-followup`}
              type="date"
              value={editFollowUp}
              onChange={(e) => setEditFollowUp(e.target.value)}
            />
          </div>
        </div>

        <ExpandableTextarea
          id={`${formId}-notes`}
          label="Catatan Prospek / Hasil Diskusi"
          value={editNotes}
          maxLength={1500}
          onValueChange={setEditNotes}
          placeholder="Catat hasil demo, keberatan harga, atau langkah tindak lanjut..."
          data-lead-notes=""
        />

        {formId === "lead-master-detail-form" && (
          <div className="flex items-center justify-between gap-3 border-t border-[var(--ios-hairline)] pt-4">
            {canDelete ? (
              <Button
                type="button"
                variant="destructive"
                shape="roundedRect"
                size="sm"
                disabled={savingEdit}
                onClick={handleDeleteLead}
              >
                <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                Pindah ke Sampah
              </Button>
            ) : (
              <div />
            )}

            <Button type="submit" variant="filled" shape="roundedRect" disabled={savingEdit}>
              {savedNotice
                ? "Tersimpan ✓"
                : savingEdit
                ? "Menyimpan..."
                : "Simpan Perubahan"}
            </Button>
          </div>
        )}
      </form>
    ) : (
      <div className="py-16 text-center text-[14px] text-[#6E6E73]">
        Pilih salah satu prospek di sebelah kiri untuk mengedit catatan, membuka demo, atau memperbarui tahapnya.
      </div>
    );

  return (
    <div className="space-y-5">
      {/* Filter Pill per Tahap + Pencarian */}
      <div className="apple-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-xs">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E6E73]"
              strokeWidth={1.75}
            />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama usaha atau kategori..." data-tour="klien-search"
              className="pl-9"
            />
          </div>

          <Button data-fab-action="" data-fab-label="Prospek Baru" data-tour="klien-new" type="button" onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" strokeWidth={1.75} />
            Prospek Baru
          </Button>
        </div>

        {/* Mobile: satu baris pill yang bisa digeser; desktop: membungkus agar semua filter langsung terlihat */}
        <div
          role="group"
          aria-label="Filter status prospek"
          data-lead-filters="" data-tour="klien-stages"
          className="-mx-1 flex items-center gap-2 overflow-x-auto px-1 py-0.5 [scrollbar-width:none] md:mx-0 md:flex-wrap md:overflow-visible md:px-0 md:py-0 [&::-webkit-scrollbar]:hidden"
        >
          <button
            type="button"
            aria-pressed={stageFilter === "ALL"}
            data-lead-filter="ALL"
            onClick={() => setStageFilter("ALL")}
            className={cn(
              LEAD_CHIP,
              stageFilter === "ALL"
                ? "bg-[#0F4C3A] text-white shadow-sm"
                : cn(LEAD_CHIP_IDLE, "md:bg-[#767680]/[0.11] md:text-[#6E6E73] md:hover:text-[#1D1D1F]")
            )}
          >
            Semua ({leads.length})
          </button>
          {STAGES.map((stage) => {
            const meta = LEAD_STAGE_META[stage];
            const count = leads.filter((l) => l.stage === stage).length;
            const active = stageFilter === stage;
            return (
              <button
                key={stage}
                type="button"
                aria-pressed={active}
                data-lead-filter={stage}
                onClick={() => setStageFilter(stage)}
                className={cn(
                  LEAD_CHIP,
                  "tabular-nums",
                  active
                    ? "bg-[#0F4C3A] text-white md:bg-[#0F4C3A]/[0.12] md:text-[#0F4C3A]"
                    : cn(LEAD_CHIP_IDLE, "md:bg-[#767680]/[0.11] md:text-[#6E6E73] md:hover:text-[#1D1D1F]")
                )}
              >
                {meta.label} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {/* Panduan Kontekstual saat Prospek Klien masih kosong */}
      {leads.length === 0 ? (
        <ContextualEmptyGuide
          icon={<BriefcaseBusiness className="h-5 w-5" strokeWidth={1.75} />}
          badgeLabel="Panduan Kontekstual · Umpan Cepat UMKM"
          title="Belum Ada Prospek Klien Tercatat"
          description="Gunakan pipeline Umpan Cepat untuk mencatat calon mitra UMKM dari riset awal, pengiriman demo cepat, hingga status Deal."
          steps={[
            "Catat nama usaha UMKM, kategori, kanal kontak, dan PIC",
            "Tempel tautan demo produk ketika tahap masuk Demo Siap",
            "Isi catatan diskusi dan jadwal follow-up di panel sebelah kanan",
          ]}
          actionLabel="Tambah Prospek Pertama"
          onAction={() => setCreateOpen(true)}
        />
      ) : (
        /* Layout Split Screen (Master-Detail) untuk Pipeline Umpan Cepat */
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Panel Kiri: Daftar Prospek */}
        <div className="apple-card overflow-hidden lg:col-span-5" data-tour="klien-list">
          <div className="flex items-center justify-between border-b border-black/[0.06] bg-[#FAFAFB] px-5 py-3.5">
            <p className="font-heading text-[14px] font-semibold text-[#1D1D1F]">
              Daftar Prospek ({filteredLeads.length})
            </p>
            <span className="text-[12px] text-[#6E6E73]">Umpan Cepat</span>
          </div>

          {filteredLeads.length === 0 ? (
            <div className="px-5 py-12 text-center text-[14px] text-[#6E6E73]">
              Belum ada prospek yang sesuai filter ini.
            </div>
          ) : (
            <div className="divide-y divide-black/[0.06] max-h-[620px] overflow-y-auto">
              {filteredLeads.map((lead) => {
                const stageMeta = LEAD_STAGE_META[lead.stage];
                const selected = activeLead?.id === lead.id;

                return (
                  <button
                    key={lead.id}
                    type="button"
                    onClick={() => selectLead(lead)}
                    className={cn(
                      "w-full px-5 py-4 text-left transition-colors hover:bg-[#FAFAFB]",
                      selected && "bg-[#EEF5F2]/60"
                    )}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate font-heading text-[14.5px] font-semibold text-[#1D1D1F]">
                          {lead.businessName}
                        </p>
                        <p className="text-[12.5px] text-[#6E6E73]">{lead.category}</p>
                      </div>
                      <Badge
                        pop={poppedLeadId === lead.id}
                        className={cn("shrink-0", stageMeta.badgeClass)}
                      >
                        {stageMeta.label}
                      </Badge>
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#6E6E73]">
                      <div className="flex items-center gap-2">
                        <UserAvatar
                          name={lead.pic.name}
                          avatarColor={lead.pic.avatarColor}
                          size="sm"
                        />
                        <span className="font-medium text-[#1D1D1F]">
                          {lead.pic.name}
                        </span>
                        {lead.contactChannel && (
                          <span className="inline-flex items-center gap-1 truncate max-w-[140px]">
                            · <MessageSquare className="h-3 w-3 shrink-0" strokeWidth={1.75} />
                            <span className="truncate">{lead.contactChannel}</span>
                          </span>
                        )}
                      </div>

                      {lead.nextFollowUp && (
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <CalendarClock className="h-3 w-3" strokeWidth={1.75} />
                          {formatTanggalSingkat(lead.nextFollowUp)}
                        </span>
                      )}
                    </div>
                    {lead.contactAddress?.trim() && (
                      <p className="mt-1.5 flex min-w-0 items-center gap-1 text-[12px] text-[#6E6E73]" data-lead-card-address="">
                        <MapPin className="h-3 w-3 shrink-0 text-[#0F4C3A]" strokeWidth={1.9} />
                        <span className="min-w-0 truncate">{lead.contactAddress}</span>
                      </p>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Panel Kanan: Detail Prospek (Desktop) */}
        <div className="apple-card hidden p-6 lg:block lg:col-span-7">
          {DetailForm("lead-master-detail-form")}
        </div>
      </div>
      )}

      {/* Slide-Over Detail untuk Mobile */}
      <SlideOverSheet
        open={sheetOpen && Boolean(activeLead)}
        onOpenChange={setSheetOpen}
        title={activeLead?.businessName ?? "Detail Prospek"}
        subtitle={activeLead?.category}
        footer={
          activeLead && (
            <div className="flex items-center justify-between gap-3">
              {canDelete ? (
                <Button
                  type="button"
                  variant="destructive"
                  shape="roundedRect"
                  size="sm"
                  disabled={savingEdit}
                  onClick={handleDeleteLead}
                >
                  <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                  Pindah ke Sampah
                </Button>
              ) : (
                <div />
              )}
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="plain"
                  shape="roundedRect"
                  onClick={() => setSheetOpen(false)}
                >
                  Batal
                </Button>
                <Button type="submit" variant="filled" shape="roundedRect" form="lead-sheet-form" disabled={savingEdit}>
                  {savingEdit ? "Menyimpan..." : "Simpan Prospek"}
                </Button>
              </div>
            </div>
          )
        }
      >
        {DetailForm("lead-sheet-form")}
      </SlideOverSheet>

      {/* Modal Tambah Prospek */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto md:max-w-2xl" data-lead-create-dialog="">
          <DialogHeader>
            <DialogTitle>Tambah Prospek Klien</DialogTitle>
            <DialogDescription>
              Catat calon klien UMKM atau mitra baru ke pipeline studio.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateLead} className="space-y-4">
            {createError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[13px] text-rose-700">
                {createError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="newLeadName">Nama Usaha / Instansi</Label>
                <Input
                  id="newLeadName"
                  required
                  value={newBusinessName}
                  onChange={(e) => setNewBusinessName(e.target.value)}
                  placeholder="Contoh: Bakmi Sentul Jaya"
                />
              </div>
              <div>
                <Label htmlFor="newLeadCat">Kategori Usaha</Label>
                <Input
                  id="newLeadCat"
                  required
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  placeholder="Kuliner, Kesehatan, Pendidikan..."
                />
              </div>
            </div>

            <LeadContactFields idPrefix="newLead" value={newContact} onChange={setNewContact} />

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <Label>Tahap Awal</Label>
                <PopUpSelect
                  ariaLabel="Tahap Awal"
                  value={newStage}
                  onValueChange={(v) => setNewStage(v as LeadStage)}
                  shape="roundedRect"
                  variant="field"
                  options={STAGES.map((stage) => ({
                    value: stage,
                    label: LEAD_STAGE_META[stage].label,
                  }))}
                />
              </div>
              <div>
                <Label>PIC Prospek</Label>
                <PopUpSelect
                  ariaLabel="PIC Prospek"
                  value={newPicId}
                  onValueChange={setNewPicId}
                  shape="roundedRect"
                  variant="field"
                  options={members.map((m) => ({
                    value: m.id,
                    label: `${m.name} (${m.division})`,
                  }))}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="newLeadFollowUp">Jadwal Follow-Up</Label>
                <Input
                  id="newLeadFollowUp"
                  type="date"
                  value={newFollowUp}
                  onChange={(e) => setNewFollowUp(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="newLeadDemo">Tautan Demo (Opsional)</Label>
                <Input
                  id="newLeadDemo"
                  type="url"
                  value={newDemoUrl}
                  onChange={(e) => setNewDemoUrl(e.target.value)}
                  placeholder="https://demo.karyakita.id/..."
                />
              </div>
            </div>

            <ExpandableTextarea
              id="newLeadNotes"
              label="Catatan Prospek / Hasil Diskusi"
              value={newNotes}
              maxLength={1500}
              onValueChange={setNewNotes}
              placeholder="Potensi paket atau catatan pertemuan..."
              data-lead-notes=""
            />

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="plain" shape="roundedRect" onClick={() => setCreateOpen(false)}>
                Batal
              </Button>
              <Button type="submit" variant="filled" shape="roundedRect" disabled={creating}>
                {creating ? "Menyimpan..." : "Simpan Prospek"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
