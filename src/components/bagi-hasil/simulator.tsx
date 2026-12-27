"use client";

import React, { useMemo, useState } from "react";
import { CheckCircle2, Download, Info, Plus, Scale, Trash2, TriangleAlert, X } from "lucide-react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { cn } from "@/lib/utils";
import {
  calculateSyirkah,
  PAYMENT_STAGE_LABEL,
  PROJECT_TYPE_LABEL,
  SERVICE_UNITS,
  type PaymentStage,
  type ProjectType,
  type ServiceUnit,
  type SyirkahConfigValues,
  type SyirkahInput,
  type WeightedPerson,
} from "@/lib/syirkahCalculator";
import type { RecordInput } from "@/lib/syirkah-server";
import {
  BTN_PRIMARY,
  BTN_SECONDARY,
  CARD,
  Field,
  idr,
  IdrInput,
  INPUT,
  LABEL,
  Notice,
  pctText,
  PctInput,
  ProportionBar,
  ROLE_META,
  RoleBadge,
  type FounderDTO,
  type ProfitShareDTO,
} from "./bh-ui";

type LineForm = { serviceUnit: ServiceUnit; grossAfterDiscount: number; atCostAmount: number; executors: WeightedPerson[] };
export interface FormState {
  title: string;
  clientName: string;
  projectType: ProjectType;
  paymentStage: PaymentStage;
  grossRevenue: number;
  atCostExpense: number;
  isOrganicClient: boolean;
  recurringMonthNumber: number;
  serviceUnit: ServiceUnit;
  executors: WeightedPerson[];
  lineItems: LineForm[];
  closers: WeightedPerson[];
  inactive: Record<string, string>;
  handoverNotes: string;
  payoutReleased: boolean;
  linkedBookkeepingIds: string[];
}

export const emptyForm = (): FormState => ({
  title: "",
  clientName: "",
  projectType: "SINGLE",
  paymentStage: "FULL_PAID",
  grossRevenue: 0,
  atCostExpense: 0,
  isOrganicClient: false,
  recurringMonthNumber: 2,
  serviceUnit: "WebTech",
  executors: [],
  lineItems: [
    { serviceUnit: "WebTech", grossAfterDiscount: 0, atCostAmount: 0, executors: [] },
    { serviceUnit: "Design", grossAfterDiscount: 0, atCostAmount: 0, executors: [] },
  ],
  closers: [],
  inactive: {},
  handoverNotes: "",
  payoutReleased: false,
  linkedBookkeepingIds: [],
});

export function formFromInput(i: RecordInput): FormState {
  const base = emptyForm();
  return {
    ...base,
    title: i.title,
    clientName: i.clientName,
    projectType: i.projectType,
    paymentStage: i.paymentStage,
    grossRevenue: i.grossRevenue,
    atCostExpense: i.atCostExpense,
    isOrganicClient: i.isOrganicClient,
    recurringMonthNumber: i.recurringMonthNumber ?? 2,
    serviceUnit: (i.serviceUnit as ServiceUnit) ?? "WebTech",
    executors: i.executors ?? [],
    lineItems: i.lineItems?.length ? (i.lineItems as LineForm[]) : base.lineItems,
    closers: i.closers ?? [],
    inactive: Object.fromEntries(i.inactive.map((x) => [x.userId, x.reason])),
    handoverNotes: i.handoverNotes ?? "",
    payoutReleased: i.payoutReleased,
    linkedBookkeepingIds: i.linkedBookkeepingIds,
  };
}

const bundling = (f: FormState) => f.projectType === "BUNDLING";
const sums = (f: FormState) =>
  bundling(f)
    ? { gross: f.lineItems.reduce((a, l) => a + l.grossAfterDiscount, 0), atCost: f.lineItems.reduce((a, l) => a + l.atCostAmount, 0) }
    : { gross: f.grossRevenue, atCost: f.atCostExpense };

export function toRecordInput(f: FormState): RecordInput {
  const { gross, atCost } = sums(f);
  return {
    title: f.title.trim(),
    clientName: f.clientName.trim(),
    projectType: f.projectType,
    paymentStage: f.paymentStage,
    grossRevenue: gross,
    atCostExpense: atCost,
    isOrganicClient: f.isOrganicClient,
    recurringMonthNumber: f.projectType === "RECURRING_MONTHLY" ? f.recurringMonthNumber : null,
    serviceUnit: bundling(f) ? null : f.serviceUnit,
    executors: bundling(f) ? [] : f.executors,
    lineItems: bundling(f) ? f.lineItems : [],
    closers: f.isOrganicClient ? [] : f.closers,
    inactive: Object.entries(f.inactive).map(([userId, reason]) => ({ userId, reason: reason.trim() })),
    handoverNotes: f.handoverNotes.trim() || null,
    payoutReleased: f.paymentStage === "DP_50" ? f.payoutReleased : false,
    linkedBookkeepingIds: f.linkedBookkeepingIds,
  };
}

function toCalc(f: FormState, founders: FounderDTO[]): SyirkahInput {
  const i = toRecordInput(f);
  return {
    ...i,
    serviceUnit: (i.serviceUnit as ServiceUnit | null) ?? null,
    lineItems: (i.lineItems ?? []) as SyirkahInput["lineItems"],
    founders: founders.map((x) => ({ userId: x.id, name: x.name, active: !(x.id in f.inactive), inactiveReason: f.inactive[x.id] ?? null })),
  };
}

/* ── Editor orang + bobot ── */
function PeopleEditor({ label, people, onChange, founders, inactive, testId }: { label: string; people: WeightedPerson[]; onChange: (p: WeightedPerson[]) => void; founders: FounderDTO[]; inactive: Record<string, string>; testId: string }) {
  const total = Math.round(people.reduce((a, p) => a + (p.weightPct || 0), 0) * 100) / 100;
  const available = founders.filter((f) => !(f.id in inactive));
  const addPerson = () => {
    const next = available.find((f) => !people.some((p) => p.userId === f.id));
    if (!next) return;
    const n = people.length + 1;
    onChange(splitEven([...people, { userId: next.id, weightPct: 0 }], n));
  };
  return (
    <div className="space-y-2" data-bh-people={testId}>
      <div className="flex items-center justify-between gap-2">
        <span className={LABEL}>{label}</span>
        {people.length > 0 && (
          <span className={cn("text-[12px] font-semibold tabular-nums", total === 100 ? "text-[#0F4C3A]" : "text-[#B45309]")} data-bh-weight-total={total}>
            Total bobot {pctText(total)}
          </span>
        )}
      </div>
      {people.length === 0 && <p className="text-[12.5px] text-[#64748B]">Belum ada orang dipilih.</p>}
      {people.map((p, i) => (
        <div key={i} className="grid grid-cols-[1fr_96px_44px] items-center gap-2">
          <select
            className={INPUT}
            aria-label={`${label} ${i + 1}`}
            value={p.userId}
            onChange={(e) => onChange(people.map((x, j) => (j === i ? { ...x, userId: e.target.value } : x)))}
          >
            {founders.map((f) => (
              <option key={f.id} value={f.id} disabled={f.id in inactive || (f.id !== p.userId && people.some((x) => x.userId === f.id))}>
                {f.name}
                {f.id in inactive ? " (Non-Aktif)" : ""}
              </option>
            ))}
          </select>
          <PctInput label={`Bobot ${label} ${i + 1}`} value={p.weightPct} onChange={(n) => onChange(people.map((x, j) => (j === i ? { ...x, weightPct: n } : x)))} />
          <button type="button" className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-[#64748B] hover:bg-rose-50 hover:text-rose-700 md:h-10" onClick={() => onChange(people.filter((_, j) => j !== i))} aria-label={`Hapus ${label} ${i + 1}`}>
            <Trash2 className="h-4 w-4" aria-hidden />
          </button>
        </div>
      ))}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className={BTN_SECONDARY} onClick={addPerson} disabled={people.length >= available.length} data-bh-add-person={testId}>
          <Plus className="h-4 w-4" aria-hidden /> Tambah orang
        </button>
        <button type="button" className={BTN_SECONDARY} onClick={() => onChange(splitEven(people, people.length))} disabled={people.length < 2}>
          <Scale className="h-4 w-4" aria-hidden /> Bagi rata
        </button>
      </div>
    </div>
  );
}

/** Bobot rata 2 desimal; sisa basis poin ke orang pertama agar total tepat 100. */
function splitEven(people: WeightedPerson[], n: number): WeightedPerson[] {
  if (!n) return people;
  const base = Math.floor(10_000 / n);
  const rest = 10_000 - base * n;
  return people.map((p, i) => ({ ...p, weightPct: (base + (i === 0 ? rest : 0)) / 100 }));
}

interface IncomeTxn {
  id: string;
  transactionCode: string;
  date: string;
  description: string;
  counterparty: string;
  amountIdr: number;
  status: string;
  usedByRecordId: string | null;
}

export function Simulator({
  founders,
  config,
  canMake,
  editing,
  onSaved,
  onCancelEdit,
}: {
  founders: FounderDTO[];
  config: SyirkahConfigValues;
  canMake: boolean;
  editing: ProfitShareDTO | null;
  onSaved: (r: ProfitShareDTO, submitted: boolean) => void;
  onCancelEdit: () => void;
}) {
  const [form, setForm] = useState<FormState>(() => (editing?.input ? formFromInput(editing.input) : emptyForm()));
  const [useLatest, setUseLatest] = useState(false);
  const [busy, setBusy] = useState<null | "save" | "submit">(null);
  const [error, setError] = useState<string | null>(null);
  const [incomeOpen, setIncomeOpen] = useState(false);
  const [income, setIncome] = useState<IncomeTxn[] | null>(null);
  const cfg = editing && !useLatest ? editing.config : config;
  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm((f) => ({ ...f, [k]: v }));
  const result = useMemo(() => calculateSyirkah(toCalc(form, founders), cfg), [form, founders, cfg]);
  const { gross, atCost } = sums(form);
  const net = gross - atCost;
  const multiExec = (bundling(form) ? form.lineItems.some((l) => l.executors.length > 1) : form.executors.length > 1);

  async function save(submit: boolean) {
    setError(null);
    const input = toRecordInput(form);
    if (input.title.length < 3) return setError("Judul proyek minimal 3 karakter.");
    if (input.clientName.length < 2) return setError("Nama klien wajib diisi.");
    if (!result.ok) return setError(result.error);
    setBusy(submit ? "submit" : "save");
    try {
      const res = await fetch(editing ? `/api/bagi-hasil/${editing.id}` : "/api/bagi-hasil", {
        method: editing ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editing ? { input, useLatestConfig: useLatest } : input),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) return setError(body.error ?? "Gagal menyimpan.");
      let record = body.record as ProfitShareDTO;
      if (submit) {
        const r2 = await fetch(`/api/bagi-hasil/${record.id}/action`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "submit" }) });
        const b2 = await r2.json().catch(() => ({}));
        if (!r2.ok) {
          onSaved(record, false);
          return setError(`Draf tersimpan, tetapi gagal diajukan: ${b2.error ?? "coba lagi."}`);
        }
        record = b2.record;
      }
      if (!editing) setForm(emptyForm());
      onSaved(record, submit);
    } catch {
      setError("Koneksi bermasalah. Coba lagi.");
    } finally {
      setBusy(null);
    }
  }

  async function openIncome() {
    setIncomeOpen(true);
    if (income) return;
    const res = await fetch(`/api/bagi-hasil/income${editing ? `?exclude=${editing.id}` : ""}`, { cache: "no-store" });
    const body = await res.json().catch(() => ({}));
    setIncome(res.ok ? body.transactions : []);
  }

  const okBadge = result.ok;

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:items-start" data-bh-simulator="">
      {/* Ringkasan lengket (ponsel): laba bersih & status 100% tanpa scroll bolak-balik */}
      <div className="sticky top-[calc(env(safe-area-inset-top)+68px)] z-20 -mx-1 flex items-center justify-between gap-3 rounded-2xl border border-[#E2EAE6] bg-white/95 px-4 py-2.5 shadow-sm backdrop-blur lg:hidden" data-bh-sticky="">
        <div className="min-w-0">
          <p className="text-[11.5px] font-medium text-[#64748B]">Laba bersih</p>
          <p className="truncate text-[16px] font-bold tabular-nums text-[#111C18]">{idr(Math.max(0, net))}</p>
        </div>
        <span className={cn("inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-[12px] font-semibold", okBadge ? "bg-[#E3F4EA] text-[#14532D]" : "bg-[#FDF1DC] text-[#92400E]")} data-bh-total-ok={okBadge ? "yes" : "no"}>
          {okBadge ? <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> : <TriangleAlert className="h-3.5 w-3.5" aria-hidden />}
          {okBadge ? "Total 100% ✓" : "Periksa isian"}
        </span>
      </div>

      {/* ── Form ── */}
      <div className="space-y-4">
        {!canMake && (
          <Notice tone="emerald">
            <Info className="mr-1 inline h-4 w-4 align-[-3px]" aria-hidden /> Mode Simulator — angka hanya dihitung di perangkat Anda dan tidak disimpan.
          </Notice>
        )}
        {editing && (
          <Notice tone="amber" className="flex flex-wrap items-center gap-2">
            <span className="min-w-0 flex-1">
              Mengubah draf <b>{editing.title}</b>. Rasio beku record: Eksekutor {pctText(editing.config.executorPct)} · Closer {pctText(editing.config.closerPct)} · Pool {pctText(editing.config.cofounderPoolPct)}.
            </span>
            <button type="button" className={cn(BTN_SECONDARY, "w-full sm:w-auto")} onClick={onCancelEdit}>
              Batal ubah
            </button>
          </Notice>
        )}

        <section className={cn(CARD, "space-y-3")}>
          <h3 className="font-heading text-[16px] font-bold text-[#111C18]">1 · Proyek & tahap pembayaran</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Judul proyek">
              <input className={INPUT} value={form.title} maxLength={140} onChange={(e) => set("title", e.target.value)} placeholder="mis. Corporate Web Kedai Kopi" data-bh-input="title" />
            </Field>
            <Field label="Nama klien">
              <input className={INPUT} value={form.clientName} maxLength={140} onChange={(e) => set("clientName", e.target.value)} placeholder="mis. Kopi Senja" data-bh-input="client" />
            </Field>
          </div>
          <Field label="Tipe proyek">
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Tipe proyek">
              {(Object.keys(PROJECT_TYPE_LABEL) as ProjectType[]).map((t) => (
                <button key={t} type="button" role="radio" aria-checked={form.projectType === t} onClick={() => set("projectType", t)} data-bh-type={t}
                  className={cn("min-h-[44px] rounded-2xl border px-3 py-2 text-left text-[13px] font-semibold leading-snug md:rounded-xl", form.projectType === t ? "border-[#0F4C3A] bg-[#EEF5F2] text-[#0F4C3A]" : "border-[#E2EAE6] bg-white text-[#334155] hover:border-[#0F4C3A]/30")}>
                  {PROJECT_TYPE_LABEL[t]}
                </button>
              ))}
            </div>
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Tahap pembayaran (kas nyata)">
              <select className={INPUT} value={form.paymentStage} onChange={(e) => set("paymentStage", e.target.value as PaymentStage)} data-bh-input="stage">
                {(Object.keys(PAYMENT_STAGE_LABEL) as PaymentStage[]).map((s) => (
                  <option key={s} value={s}>{PAYMENT_STAGE_LABEL[s]}</option>
                ))}
              </select>
            </Field>
            {form.projectType === "RECURRING_MONTHLY" ? (
              <Field label="Bulan ke-" hint={`Closer recurring ${pctText(cfg.recurringCloserPct)} sampai bulan ${cfg.recurringCloserMonths}; setelahnya masuk Kas Studio.`}>
                <input className={cn(INPUT, "tabular-nums")} inputMode="numeric" value={form.recurringMonthNumber || ""} onChange={(e) => set("recurringMonthNumber", Number(e.target.value.replace(/\D/g, "").slice(0, 3)) || 0)} data-bh-input="month" />
              </Field>
            ) : !bundling(form) ? (
              <Field label="Unit layanan">
                <select className={INPUT} value={form.serviceUnit} onChange={(e) => set("serviceUnit", e.target.value as ServiceUnit)} data-bh-input="unit">
                  {SERVICE_UNITS.map((u) => (
                    <option key={u} value={u}>{u}</option>
                  ))}
                </select>
              </Field>
            ) : null}
          </div>
          {form.projectType === "RECURRING_MONTHLY" && (
            <Field label="Unit layanan">
              <select className={INPUT} value={form.serviceUnit} onChange={(e) => set("serviceUnit", e.target.value as ServiceUnit)}>
                {SERVICE_UNITS.map((u) => (
                  <option key={u} value={u}>{u}</option>
                ))}
              </select>
            </Field>
          )}
          {form.paymentStage === "DP_50" && (
            <Notice tone="amber">
              <b>Tahap DP 50%:</b> prioritaskan at-cost, Zakat, dan Kas Studio. Porsi tim berstatus <i>Menunggu Pelunasan & BAST</i>.
              {canMake && (
                <label className="mt-2 flex min-h-[44px] cursor-pointer items-center gap-2.5 font-semibold">
                  <input type="checkbox" className="h-5 w-5 accent-[#B45309]" checked={form.payoutReleased} onChange={(e) => set("payoutReleased", e.target.checked)} data-bh-input="release" />
                  Ajukan pencairan parsial porsi tim (wajib disetujui CEO)
                </label>
              )}
            </Notice>
          )}
        </section>

        <section className={cn(CARD, "space-y-3")}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-heading text-[16px] font-bold text-[#111C18]">2 · Omzet & at-cost</h3>
            {canMake && (
              <button type="button" className={cn(BTN_SECONDARY, "w-full sm:w-auto")} onClick={() => void openIncome()} data-bh-pull-income="">
                <Download className="h-4 w-4" aria-hidden /> Tarik dari Pembukuan
              </button>
            )}
          </div>
          {form.linkedBookkeepingIds.length > 0 && (
            <Notice tone="emerald" className="flex flex-wrap items-center gap-2">
              <span className="min-w-0 flex-1">{form.linkedBookkeepingIds.length} transaksi kas masuk Pembukuan ditautkan — omzet wajib sama dengan totalnya.</span>
              <button type="button" className="min-h-[40px] font-semibold underline" onClick={() => set("linkedBookkeepingIds", [])}>Lepas tautan</button>
            </Notice>
          )}
          {!bundling(form) ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Omzet kas masuk">
                <IdrInput label="Omzet kas masuk" value={form.grossRevenue} onChange={(n) => set("grossRevenue", n)} data-bh-input="gross" />
              </Field>
              <Field label="Biaya at-cost (domain, hosting, aset)">
                <IdrInput label="Biaya at-cost" value={form.atCostExpense} onChange={(n) => set("atCostExpense", n)} data-bh-input="atcost" />
              </Field>
            </div>
          ) : (
            <div className="space-y-3">
              {form.lineItems.map((l, i) => (
                <div key={i} className="space-y-3 rounded-2xl border border-[#E2EAE6] bg-[#F8FAF9] p-3" data-bh-line={i}>
                  <div className="grid grid-cols-[1fr_44px] items-end gap-2">
                    <Field label={`Layanan ${i + 1}`}>
                      <select className={INPUT} value={l.serviceUnit} onChange={(e) => set("lineItems", form.lineItems.map((x, j) => (j === i ? { ...x, serviceUnit: e.target.value as ServiceUnit } : x)))}>
                        {SERVICE_UNITS.map((u) => (
                          <option key={u} value={u} disabled={u !== l.serviceUnit && form.lineItems.some((x) => x.serviceUnit === u)}>{u}</option>
                        ))}
                      </select>
                    </Field>
                    <button type="button" className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-[#64748B] hover:bg-rose-50 hover:text-rose-700 disabled:opacity-30 md:h-10" disabled={form.lineItems.length <= 2} onClick={() => set("lineItems", form.lineItems.filter((_, j) => j !== i))} aria-label={`Hapus layanan ${i + 1}`}>
                      <Trash2 className="h-4 w-4" aria-hidden />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <Field label="Omzet setelah diskon">
                      <IdrInput label={`Omzet layanan ${i + 1}`} value={l.grossAfterDiscount} onChange={(n) => set("lineItems", form.lineItems.map((x, j) => (j === i ? { ...x, grossAfterDiscount: n } : x)))} data-bh-input={`line-gross-${i}`} />
                    </Field>
                    <Field label="At-cost">
                      <IdrInput label={`At-cost layanan ${i + 1}`} value={l.atCostAmount} onChange={(n) => set("lineItems", form.lineItems.map((x, j) => (j === i ? { ...x, atCostAmount: n } : x)))} />
                    </Field>
                  </div>
                  <PeopleEditor label={`Eksekutor ${l.serviceUnit}`} testId={`exec-${i}`} people={l.executors} founders={founders} inactive={form.inactive} onChange={(p) => set("lineItems", form.lineItems.map((x, j) => (j === i ? { ...x, executors: p } : x)))} />
                </div>
              ))}
              <button type="button" className={cn(BTN_SECONDARY, "w-full")} disabled={form.lineItems.length >= SERVICE_UNITS.length} onClick={() => {
                const unit = SERVICE_UNITS.find((u) => !form.lineItems.some((x) => x.serviceUnit === u));
                if (unit) set("lineItems", [...form.lineItems, { serviceUnit: unit, grossAfterDiscount: 0, atCostAmount: 0, executors: [] }]);
              }}>
                <Plus className="h-4 w-4" aria-hidden /> Tambah layanan
              </button>
              <p className="text-[12.5px] tabular-nums text-[#475569]">Total omzet {idr(gross)} · at-cost {idr(atCost)}</p>
            </div>
          )}
        </section>

        <section className={cn(CARD, "space-y-4")}>
          <h3 className="font-heading text-[16px] font-bold text-[#111C18]">3 · Pelaksana, Closer & keaktifan</h3>
          {!bundling(form) && <PeopleEditor label="Eksekutor" testId="exec" people={form.executors} founders={founders} inactive={form.inactive} onChange={(p) => set("executors", p)} />}
          {multiExec && (
            <Field label="Catatan serah terima (wajib untuk kolaborasi / takeover)" hint="Rujuk log serah terima di Papan Tugas, mis. “Takeover tugas #12 — 70% realisasi oleh …”.">
              <textarea className={cn(INPUT, "h-auto min-h-[88px] py-2")} value={form.handoverNotes} maxLength={2000} onChange={(e) => set("handoverNotes", e.target.value)} data-bh-input="handover" />
            </Field>
          )}
          <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-2xl border border-[#E2EAE6] px-3 text-[14px] font-semibold text-[#111C18]">
            <input type="checkbox" className="h-5 w-5 accent-[#0F4C3A]" checked={form.isOrganicClient} onChange={(e) => set("isOrganicClient", e.target.checked)} data-bh-input="organic" />
            Klien organik (porsi Closer masuk Kas Studio)
          </label>
          {!form.isOrganicClient && <PeopleEditor label="Closer / Co-Closing" testId="closer" people={form.closers} founders={founders} inactive={form.inactive} onChange={(p) => set("closers", p)} />}
          <div className="space-y-2">
            <span className={LABEL}>Keaktifan Syirkah 7 Co-Founder</span>
            <ul className="divide-y divide-[#EDF2EF] rounded-2xl border border-[#E2EAE6]" data-bh-founders="">
              {founders.map((f) => {
                const off = f.id in form.inactive;
                return (
                  <li key={f.id} className="space-y-2 px-3 py-2">
                    <label className="flex min-h-[40px] cursor-pointer items-center gap-2.5 text-[14px]">
                      <input
                        type="checkbox"
                        className="h-5 w-5 accent-[#0F4C3A]"
                        checked={!off}
                        data-bh-active={f.name}
                        onChange={(e) => {
                          const next = { ...form.inactive };
                          if (e.target.checked) delete next[f.id];
                          else next[f.id] = "";
                          setForm((cur) => ({
                            ...cur,
                            inactive: next,
                            executors: cur.executors.filter((p) => p.userId !== f.id || e.target.checked),
                            closers: cur.closers.filter((p) => p.userId !== f.id || e.target.checked),
                            lineItems: cur.lineItems.map((l) => ({ ...l, executors: l.executors.filter((p) => p.userId !== f.id || e.target.checked) })),
                          }));
                        }}
                      />
                      <span className="min-w-0 flex-1 truncate font-medium text-[#111C18]">{f.name}</span>
                      <span className={cn("shrink-0 text-[12px] font-semibold", off ? "text-[#B45309]" : "text-[#0F4C3A]")}>{off ? "Non-Aktif" : "Aktif"}</span>
                    </label>
                    {off && (
                      <input className={INPUT} placeholder="Alasan Non-Aktif (mis. tanpa izin syar'i, di luar Academic Freeze H-7)" value={form.inactive[f.id]} maxLength={240} onChange={(e) => set("inactive", { ...form.inactive, [f.id]: e.target.value })} aria-label={`Alasan Non-Aktif ${f.name}`} data-bh-inactive-reason={f.name} />
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        </section>

        {canMake && (
          <section className={cn(CARD, "space-y-3")}>
            {editing && (
              <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 text-[13.5px] font-medium text-[#334155]">
                <input type="checkbox" className="h-5 w-5 accent-[#0F4C3A]" checked={useLatest} onChange={(e) => setUseLatest(e.target.checked)} />
                Hitung ulang memakai rasio Pengaturan terbaru
              </label>
            )}
            {error && <Notice tone="rose">{error}</Notice>}
            <div className="grid grid-cols-2 gap-2" data-bh-form-actions="">
              <button type="button" className={BTN_SECONDARY} disabled={!!busy} onClick={() => void save(false)} data-bh-save="">
                {busy === "save" ? "Menyimpan…" : editing ? "Simpan Perubahan" : "Simpan Draft"}
              </button>
              <button type="button" className={BTN_PRIMARY} disabled={!!busy || !result.ok} onClick={() => void save(true)} data-bh-submit="">
                {busy === "submit" ? "Mengajukan…" : "Ajukan Persetujuan"}
              </button>
            </div>
          </section>
        )}
      </div>

      {/* ── Pratinjau real-time ── */}
      <aside className="space-y-3 lg:sticky lg:top-20" data-bh-preview="">
        <section className={cn(CARD, "space-y-3")}>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[12.5px] font-medium text-[#64748B]">Pratinjau real-time · laba bersih</p>
              <p className="truncate font-heading text-[24px] font-bold tabular-nums text-[#111C18]" data-bh-net="">{idr(Math.max(0, net))}</p>
              <p className="text-[12px] tabular-nums text-[#64748B]">Omzet {idr(gross)} − at-cost {idr(atCost)}</p>
            </div>
          </div>
          {!result.ok ? (
            <Notice tone="amber" className="flex gap-2">
              <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              <span data-bh-preview-error="">{result.error}</span>
            </Notice>
          ) : (
            <>
              <ProportionBar
                parts={[
                  { role: "EXECUTOR", amount: result.totals.executor },
                  { role: "CLOSER", amount: result.totals.closer },
                  { role: "COFOUNDER_POOL", amount: result.totals.pool },
                  { role: "ZAKAT", amount: result.totals.zakat },
                  { role: "STUDIO_KAS", amount: result.totals.studio },
                ]}
              />
              {result.dpPriority && (
                <Notice tone="amber">
                  <b>Rekomendasi pemotongan prioritas DP:</b> at-cost {idr(result.dpPriority.atCost)} + Zakat {idr(result.dpPriority.zakat)} + Kas Studio {idr(result.dpPriority.studio)} = <b className="tabular-nums">{idr(result.dpPriority.total)}</b>.
                </Notice>
              )}
              {result.warnings.map((w) => (
                <Notice key={w} tone="slate">{w}</Notice>
              ))}
            </>
          )}
        </section>

        {result.ok && (
          <section className={cn(CARD, "space-y-3")}>
            <h3 className="font-heading text-[15px] font-bold text-[#111C18]">Nominal per orang</h3>
            <ul className="space-y-2" data-bh-per-person="">
              {result.perPerson.map((p) => {
                const max = result.perPerson[0]?.amountIdr || 1;
                return (
                  <li key={p.userId} className="space-y-1" data-bh-person={p.name}>
                    <div className="flex items-center gap-2">
                      <span className="min-w-0 flex-1 truncate text-[14px] font-semibold text-[#111C18]">{p.name}</span>
                      <span className="shrink-0 text-[14px] font-bold tabular-nums text-[#111C18]" data-bh-person-amount={p.amountIdr}>{idr(p.amountIdr)}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1">
                      {p.roles.map((r) => <RoleBadge key={r} role={r} />)}
                      {p.held && <span className="rounded-full bg-[#FDF1DC] px-2 py-0.5 text-[11.5px] font-semibold text-[#92400E]">Menunggu Pelunasan & BAST</span>}
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EEF2F0]">
                      <span className="block h-full rounded-full" style={{ width: `${(p.amountIdr / max) * 100}%`, backgroundColor: ROLE_META[p.roles[0] ?? "COFOUNDER_POOL"].bar }} />
                    </div>
                  </li>
                );
              })}
            </ul>
            <div className="space-y-1.5 border-t border-[#EDF2EF] pt-3 text-[13px]">
              {result.allocations.filter((a) => a.recipientType !== "FOUNDER" || !a.isActiveSyirkah).map((a, i) => (
                <div key={i} className="flex items-start gap-2">
                  <span className="min-w-0 flex-1 text-[#334155]">
                    <span className="font-semibold">{a.recipientType === "FOUNDER" ? `${a.name} (Non-Aktif)` : a.name}</span>
                    {a.note && <span className="block text-[12px] text-[#64748B]">{a.note}</span>}
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums text-[#111C18]">{idr(a.amountIdr)}</span>
                </div>
              ))}
              <div className="flex items-center gap-2 border-t border-dashed border-[#E2EAE6] pt-2 font-bold">
                <span className="flex-1">Total alokasi</span>
                <span className="tabular-nums" data-bh-alloc-total={result.allocations.reduce((s, a) => s + a.amountIdr, 0)}>{idr(result.allocations.reduce((s, a) => s + a.amountIdr, 0))}</span>
                <CheckCircle2 className="h-4 w-4 text-[#0F4C3A]" aria-label="Sama dengan laba bersih" />
              </div>
            </div>
          </section>
        )}
      </aside>

      {/* Tarik kas masuk dari Pembukuan */}
      <DialogPrimitive.Root open={incomeOpen} onOpenChange={setIncomeOpen}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-[#0F172A]/30" />
          <DialogPrimitive.Content className="fixed inset-x-0 bottom-0 z-50 flex max-h-[85dvh] flex-col rounded-t-3xl bg-white pb-[env(safe-area-inset-bottom)] shadow-2xl md:inset-x-auto md:bottom-auto md:left-1/2 md:top-1/2 md:w-[560px] md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-3xl" data-bh-income-dialog="">
            <div className="flex items-center gap-2 border-b border-[#EDF2EF] px-4 py-3">
              <DialogPrimitive.Title className="min-w-0 flex-1 font-heading text-[16px] font-bold text-[#111C18]">Tarik kas masuk dari Pembukuan</DialogPrimitive.Title>
              <DialogPrimitive.Close className="inline-flex h-11 w-11 items-center justify-center rounded-full hover:bg-black/[0.05]" aria-label="Tutup">
                <X className="h-5 w-5" aria-hidden />
              </DialogPrimitive.Close>
            </div>
            <DialogPrimitive.Description className="px-4 pt-3 text-[13px] text-[#475569]">Pilih transaksi pemasukan yang sudah terverifikasi. Omzet diisi otomatis dari totalnya.</DialogPrimitive.Description>
            <ul className="min-h-0 flex-1 space-y-2 overflow-y-auto p-4">
              {income === null && <li className="text-[13px] text-[#64748B]">Memuat…</li>}
              {income?.length === 0 && <li className="text-[13px] text-[#64748B]">Belum ada kas masuk aktif di Pembukuan.</li>}
              {income?.map((t) => {
                const on = form.linkedBookkeepingIds.includes(t.id);
                const used = !!t.usedByRecordId;
                return (
                  <li key={t.id}>
                    <label className={cn("flex min-h-[56px] cursor-pointer items-center gap-3 rounded-2xl border px-3 py-2", on ? "border-[#0F4C3A] bg-[#EEF5F2]" : "border-[#E2EAE6]", used && "cursor-not-allowed opacity-50")} data-bh-income={t.transactionCode}>
                      <input type="checkbox" className="h-5 w-5 accent-[#0F4C3A]" disabled={used} checked={on} onChange={(e) => {
                        const ids = e.target.checked ? [...form.linkedBookkeepingIds, t.id] : form.linkedBookkeepingIds.filter((x) => x !== t.id);
                        const total = (income ?? []).filter((x) => ids.includes(x.id)).reduce((a, x) => a + x.amountIdr, 0);
                        setForm((f) => ({ ...f, linkedBookkeepingIds: ids, grossRevenue: bundling(f) ? f.grossRevenue : total, clientName: f.clientName || t.counterparty }));
                      }} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13.5px] font-semibold text-[#111C18]">{t.transactionCode} · {t.counterparty}</span>
                        <span className="block truncate text-[12px] text-[#64748B]">{t.date} · {t.description}{used ? " · sudah dipakai" : ""}</span>
                      </span>
                      <span className="shrink-0 text-[13.5px] font-bold tabular-nums">{idr(t.amountIdr)}</span>
                    </label>
                  </li>
                );
              })}
            </ul>
            <div className="border-t border-[#EDF2EF] p-4">
              <DialogPrimitive.Close className={cn(BTN_PRIMARY, "w-full")}>Selesai</DialogPrimitive.Close>
            </div>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </div>
  );
}
