"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Eye, FileText, Printer, ShieldCheck, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { PROJECT_TYPE_LABEL, type RoleCategory } from "@/lib/syirkahCalculator";
import { BTN_PRIMARY, BTN_SECONDARY, CARD, fmtDate, idr, Notice, RoleBadge, StatusBadge, type ConfigDTO, type FounderDTO, type ProfitShareDTO, type RecordStatus, type SyirkahSummary } from "./bh-ui";
import { RecordDrawer } from "./record-drawer";
import { Simulator } from "./simulator";
import { SettingsPanel } from "./settings-panel";

type Tab = "slip" | "ledger" | "buat" | "pengaturan";
type Filter = "ALL" | RecordStatus | "TRASH";
interface Data {
  records: ProfitShareDTO[];
  summary: SyirkahSummary;
  config: ConfigDTO;
  founders: FounderDTO[];
}

const FILTERS: Array<{ key: Filter; label: string; makerOnly?: boolean }> = [
  { key: "ALL", label: "Semua" },
  { key: "DRAFT", label: "Draf", makerOnly: true },
  { key: "PENDING_APPROVAL", label: "Menunggu", makerOnly: true },
  { key: "APPROVED_LOCKED", label: "Terkunci" },
  { key: "DISBURSED", label: "Dicairkan" },
  { key: "TRASH", label: "Sampah", makerOnly: true },
];

export function BagiHasilClient({
  initial,
  viewer,
  canMake,
  canApprove,
  initialTab,
}: {
  initial: Data;
  viewer: { id: string; name: string; role: string };
  canMake: boolean;
  canApprove: boolean;
  initialTab: string;
}) {
  const router = useRouter();
  const [data, setData] = useState<Data>(initial);
  const [trash, setTrash] = useState<ProfitShareDTO[] | null>(null);
  const [tab, setTab] = useState<Tab>(initialTab as Tab);
  const [filter, setFilter] = useState<Filter>("ALL");
  const [openId, setOpenId] = useState<string | null>(null);
  const [editing, setEditing] = useState<ProfitShareDTO | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const [res, tr] = await Promise.all([
      fetch("/api/bagi-hasil", { cache: "no-store" }),
      canMake && trash !== null ? fetch("/api/bagi-hasil?trash=1", { cache: "no-store" }) : null,
    ]);
    if (res.ok) setData(await res.json());
    if (tr?.ok) setTrash((await tr.json()).records);
  }, [canMake, trash]);

  useEffect(() => {
    if (filter === "TRASH" && trash === null)
      void fetch("/api/bagi-hasil?trash=1", { cache: "no-store" }).then(async (r) => r.ok && setTrash((await r.json()).records));
  }, [filter, trash]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4200);
    return () => clearTimeout(t);
  }, [toast]);

  const goTab = (t: Tab) => {
    setTab(t);
    const url = new URL(window.location.href);
    if (t === "slip") url.searchParams.delete("tab");
    else url.searchParams.set("tab", t);
    window.history.replaceState(null, "", url.toString());
  };

  const all = useMemo(() => [...data.records, ...(trash ?? [])], [data.records, trash]);
  const openRecord = all.find((r) => r.id === openId) ?? null;
  const shown = useMemo(() => {
    if (filter === "TRASH") return trash ?? [];
    if (filter === "ALL") return data.records;
    return data.records.filter((r) => r.status === filter);
  }, [filter, data.records, trash]);
  const pendingCount = data.records.filter((r) => r.status === "PENDING_APPROVAL").length;

  const onChanged = (r: ProfitShareDTO, message: string) => {
    setToast(message);
    if (r.deletedAt) setOpenId(null);
    void refresh();
    router.refresh();
  };

  const s = data.summary;
  const tabs: Array<{ key: Tab; label: string }> = [
    { key: "slip", label: "Slip Saya" },
    { key: "ledger", label: "Ledger Proyek" },
    { key: "buat", label: canMake ? "Buat & Simulator" : "Simulator" },
    ...(canMake ? [{ key: "pengaturan" as Tab, label: "Pengaturan Syirkah" }] : []),
  ];

  return (
    <div className="space-y-5 pb-28 md:pb-10" data-bagi-hasil="">
      <header className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-heading text-[22px] font-bold tracking-[-0.02em] text-[#1D1D1F]">Bagi Hasil Syirkah</h2>
          {!canMake && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#EEF5F2] px-2.5 py-0.5 text-[12px] font-semibold text-[#0F4C3A]">
              <Eye className="h-3.5 w-3.5" aria-hidden /> Transparansi Co-Founder
            </span>
          )}
        </div>
        <p className="max-w-3xl text-[13.5px] leading-relaxed text-[#5F6B66]">
          Pembagian laba bersih per proyek berbasis akad Syirkah &lsquo;Abdan — Opsi B: Eksekutor 40% · Closer 20% · Pool Co-Founder 20% · Zakat 2,5% · Kas Studio 17,5%. Setiap perhitungan dibuat CFO dan dikunci CEO (Maker-Checker).
        </p>
        {canApprove && pendingCount > 0 && (
          <button type="button" onClick={() => { goTab("ledger"); setFilter("PENDING_APPROVAL"); }} className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[#FDF1DC] px-3 text-[13px] font-semibold text-[#92400E]" data-bh-pending-cta="">
            {pendingCount} perhitungan menunggu persetujuan Anda
          </button>
        )}
      </header>

      {/* KPI 2×2 di ponsel, 4 kolom di desktop */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4" data-bh-kpis="" data-tour="bh-kpis">
        <Kpi label="Total Laba Terbagi" value={idr(s.totalNetShared)} sub={`${s.projectCount} proyek terkunci`} />
        <Kpi label="Total Zakat" value={idr(s.totalZakat)} sub="2,5% dari laba bersih" />
        <div className={cn(CARD, "min-w-0 space-y-1.5 p-3.5 md:p-5")} data-bh-kpi="Akumulasi Kas Studio">
          <p className="truncate text-[12px] font-medium text-[#64748B] sm:text-[13px]">Akumulasi Kas Studio</p>
          <p className="truncate text-base font-bold tabular-nums text-[#111C18] sm:text-2xl">{idr(s.studioCash)}</p>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EEF2F0]" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(s.studioProgress * 100)} aria-label="Progres menuju target Kas Studio">
            <span className="block h-full rounded-full bg-[#0F4C3A]" style={{ width: `${s.studioProgress * 100}%` }} />
          </div>
          <p className="truncate text-[11.5px] tabular-nums text-[#64748B]">{Math.round(s.studioProgress * 100)}% dari target Rp{(s.studioTarget / 1e6).toLocaleString("id-ID", { maximumFractionDigits: 1 })} jt</p>
        </div>
        <Kpi label="Menunggu Pencairan" value={idr(s.awaitingPayout)} sub="Porsi tim & Zakat" tone={s.awaitingPayout > 0 ? "amber" : undefined} />
      </section>

      {/* Tab: satu baris, geser horizontal */}
      <nav className="-mx-1 flex items-center gap-2 overflow-x-auto whitespace-nowrap px-1 pb-1 no-scrollbar" role="tablist" aria-label="Bagian Bagi Hasil" data-bh-tabs="" data-tour="bh-tabs">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => goTab(t.key)}
            data-bh-tab={t.key}
            className={cn(
              "inline-flex min-h-[44px] shrink-0 items-center rounded-full px-4 text-[14px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/35",
              tab === t.key ? "bg-[#0F4C3A] text-white" : "border border-[#E2EAE6] bg-white text-[#334155] hover:border-[#0F4C3A]/30"
            )}
          >
            {t.label}
          </button>
        ))}
      </nav>

      {tab === "slip" && <SlipTab data={data} viewerId={viewer.id} onOpen={setOpenId} />}

      {tab === "ledger" && (
        <section className="space-y-3" data-bh-ledger="">
          <div className="-mx-1 flex items-center gap-2 overflow-x-auto whitespace-nowrap px-1 pb-1 no-scrollbar" role="group" aria-label="Saring status" data-bh-filters="">
            {FILTERS.filter((f) => !f.makerOnly || canMake).map((f) => (
              <button
                key={f.key}
                type="button"
                aria-pressed={filter === f.key}
                onClick={() => setFilter(f.key)}
                data-bh-filter={f.key}
                className={cn("inline-flex min-h-[40px] shrink-0 items-center rounded-full px-3.5 text-[13px] font-semibold", filter === f.key ? "bg-[#EEF5F2] text-[#0F4C3A] ring-1 ring-[#0F4C3A]/25" : "bg-white text-[#475569] ring-1 ring-[#E2EAE6]")}
              >
                {f.label}
                {f.key === "PENDING_APPROVAL" && pendingCount > 0 && <span className="ml-1.5 rounded-full bg-[#B45309] px-1.5 text-[11px] text-white">{pendingCount}</span>}
              </button>
            ))}
          </div>
          {!canMake && <p className="text-[12.5px] text-[#64748B]">Hanya perhitungan yang sudah disetujui &amp; dikunci CEO yang tampil di sini.</p>}
          {shown.length === 0 ? (
            <div className={cn(CARD, "text-center")} data-bh-empty="">
              <p className="font-semibold text-[#111C18]">{filter === "TRASH" ? "Sampah kosong" : "Belum ada perhitungan"}</p>
              <p className="mt-1 text-[13px] text-[#64748B]">
                {canMake && filter !== "TRASH" ? "Buat perhitungan proyek pertama dari tab Buat & Simulator." : "Perhitungan akan muncul setelah dikunci CEO."}
              </p>
              {canMake && filter !== "TRASH" && (
                <button type="button" className={cn(BTN_PRIMARY, "mt-3 w-full sm:w-auto")} onClick={() => goTab("buat")}>
                  Buat perhitungan
                </button>
              )}
            </div>
          ) : (
            <>
              {/* Desktop/tablet ≥768: tabel */}
              <div className="hidden overflow-hidden rounded-3xl border border-[#E2EAE6] bg-white md:block">
                <table className="w-full text-[13.5px]" data-bh-table="">
                  <thead className="bg-[#F8FAF9] text-left text-[12px] font-semibold uppercase tracking-[0.03em] text-[#64748B]">
                    <tr>
                      <th className="px-4 py-3">Proyek</th>
                      <th className="px-4 py-3">Tipe</th>
                      <th className="px-4 py-3 text-right">Laba bersih</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Tanggal</th>
                      <th className="px-4 py-3" />
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((r) => (
                      <tr key={r.id} className="border-t border-[#EDF2EF] hover:bg-[#F8FAF9]" data-bh-row={r.title}>
                        <td className="max-w-[280px] px-4 py-3">
                          <p className="truncate font-semibold text-[#111C18]">{r.title}</p>
                          <p className="truncate text-[12.5px] text-[#64748B]">{r.clientName}</p>
                        </td>
                        <td className="px-4 py-3 text-[#334155]">{PROJECT_TYPE_LABEL[r.projectType]}</td>
                        <td className="px-4 py-3 text-right font-semibold tabular-nums">{idr(r.netProfit)}</td>
                        <td className="px-4 py-3"><StatusBadge status={r.status} deleted={!!r.deletedAt} /></td>
                        <td className="whitespace-nowrap px-4 py-3 tabular-nums text-[#475569]">{fmtDate(r.approvedAt ?? r.createdAt)}</td>
                        <td className="px-4 py-3 text-right">
                          <button type="button" className={BTN_SECONDARY} onClick={() => setOpenId(r.id)} data-bh-open={r.title}>Lihat Rincian</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {/* Ponsel <768: kartu */}
              <ul className="space-y-3 md:hidden" data-bh-cards="">
                {shown.map((r) => (
                  <li key={r.id} className={cn(CARD, "space-y-2.5")} data-bh-card={r.title}>
                    <div className="flex items-start gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold leading-snug text-[#111C18]">{r.title}</p>
                        <p className="truncate text-[12.5px] text-[#64748B]">{r.clientName} · {PROJECT_TYPE_LABEL[r.projectType]}</p>
                      </div>
                      <StatusBadge status={r.status} deleted={!!r.deletedAt} />
                    </div>
                    <div className="flex items-end justify-between gap-2">
                      <span className="text-[12px] tabular-nums text-[#64748B]">{fmtDate(r.approvedAt ?? r.createdAt)}</span>
                      <span className="text-[17px] font-bold tabular-nums text-[#111C18]">{idr(r.netProfit)}</span>
                    </div>
                    <button type="button" className={cn(BTN_SECONDARY, "w-full")} onClick={() => setOpenId(r.id)} data-bh-open-card={r.title}>Lihat Rincian</button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}

      {tab === "buat" && (
        <Simulator
          key={editing?.id ?? "new"}
          founders={data.founders}
          config={data.config}
          canMake={canMake}
          editing={editing}
          onCancelEdit={() => setEditing(null)}
          onSaved={(r, submitted) => {
            setEditing(null);
            setToast(submitted ? "Diajukan ke CEO untuk persetujuan." : "Draf tersimpan.");
            void refresh();
            goTab("ledger");
            setFilter(submitted ? "PENDING_APPROVAL" : "DRAFT");
            setOpenId(r.id);
          }}
        />
      )}

      {tab === "pengaturan" && canMake && (
        <SettingsPanel
          config={data.config}
          onSaved={(c) => {
            setData((d) => ({ ...d, config: c }));
            setToast("Pengaturan Syirkah tersimpan.");
          }}
        />
      )}

      <RecordDrawer
        record={openRecord}
        open={!!openRecord}
        onOpenChange={(o) => !o && setOpenId(null)}
        viewerId={viewer.id}
        canMake={canMake}
        canApprove={canApprove}
        onChanged={onChanged}
        onEdit={(r) => {
          setOpenId(null);
          setEditing(r);
          goTab("buat");
        }}
      />

      {toast && (
        <div role="status" className="fixed inset-x-4 bottom-[calc(env(safe-area-inset-bottom)+96px)] z-[60] mx-auto flex max-w-md items-center gap-2 rounded-2xl bg-[#0F4C3A] px-4 py-3 text-[14px] font-medium text-white shadow-lg md:bottom-8" data-bh-toast="">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden />
          <span className="min-w-0 flex-1">{toast}</span>
          <button type="button" className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full hover:bg-white/10" onClick={() => setToast(null)} aria-label="Tutup pemberitahuan">
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>
      )}
    </div>
  );
}

function Kpi({ label, value, sub, tone }: { label: string; value: string; sub: string; tone?: "amber" }) {
  return (
    <div className={cn(CARD, "min-w-0 space-y-1 p-3.5 md:p-5")} data-bh-kpi={label}>
      <p className="truncate text-[12px] font-medium text-[#64748B] sm:text-[13px]">{label}</p>
      <p className={cn("truncate text-base font-bold tabular-nums sm:text-2xl", tone === "amber" ? "text-[#B45309]" : "text-[#111C18]")}>{value}</p>
      <p className="truncate text-[11.5px] text-[#64748B]">{sub}</p>
    </div>
  );
}

/* ───────────────────── Slip Saya ───────────────────── */

function SlipTab({ data, viewerId, onOpen }: { data: Data; viewerId: string; onOpen: (id: string) => void }) {
  const mine = data.records
    .filter((r) => !r.deletedAt && (r.status === "APPROVED_LOCKED" || r.status === "DISBURSED"))
    .map((r) => {
      const rows = r.allocations.filter((a) => a.userId === viewerId);
      const amount = rows.reduce((s, a) => s + a.amountIdr, 0);
      const paid = rows.length > 0 && rows.filter((a) => a.amountIdr > 0).every((a) => a.paidAt);
      const held = rows.some((a) => a.held && !a.paidAt);
      const roles = [...new Set(rows.filter((a) => a.amountIdr > 0).map((a) => a.roleCategory))] as RoleCategory[];
      return { r, rows, amount, paid, held, roles };
    })
    .filter((x) => x.rows.length > 0);
  const m = data.summary.mine;

  return (
    <section className="space-y-4" data-bh-slip="">
      <div className="rounded-3xl bg-[#0F4C3A] p-5 text-white" data-bh-balance="" data-tour="bh-balance">
        <p className="text-[13px] font-medium text-white/80">Total bagi hasil diterima</p>
        <p className="mt-1 truncate font-heading text-[28px] font-bold tabular-nums sm:text-[34px]" data-bh-received={m.received}>{idr(m.received)}</p>
        <div className="mt-3 grid grid-cols-2 gap-3 border-t border-white/15 pt-3 text-[13px]">
          <div className="min-w-0">
            <p className="text-white/75">Menunggu pencairan</p>
            <p className="truncate text-[16px] font-bold tabular-nums" data-bh-waiting={m.waiting}>{idr(m.waiting)}</p>
          </div>
          <div className="min-w-0">
            <p className="text-white/75">Proyek terlibat</p>
            <p className="text-[16px] font-bold tabular-nums">{m.projects}</p>
          </div>
        </div>
        <a href="/bagi-hasil/slip" target="_blank" rel="noopener" className="mt-4 inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl bg-white px-4 text-[14px] font-semibold text-[#0F4C3A] hover:bg-[#EEF5F2] sm:w-auto" data-bh-print-all="" data-tour="bh-print">
          <Printer className="h-4 w-4" aria-hidden /> Cetak Rekap Slip (PDF)
        </a>
      </div>
      <p className="flex items-start gap-1.5 text-[12.5px] leading-relaxed text-[#475569]">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#0F4C3A]" aria-hidden />
        Nominal di slip berasal dari perhitungan yang dibuat CFO dan dikunci CEO. Bukti transfer hanya terlihat oleh Anda dan CFO/CEO.
      </p>
      {mine.length === 0 ? (
        <div className={cn(CARD, "text-center")} data-bh-slip-empty="">
          <FileText className="mx-auto h-8 w-8 text-[#94A3B8]" aria-hidden />
          <p className="mt-2 font-semibold text-[#111C18]">Belum ada slip</p>
          <p className="mt-1 text-[13px] text-[#64748B]">Slip muncul setelah perhitungan proyek yang melibatkan Anda dikunci CEO.</p>
        </div>
      ) : (
        <ul className="space-y-3" data-bh-slip-list="">
          {mine.map(({ r, amount, paid, held, roles, rows }) => (
            <li key={r.id} className={cn(CARD, "space-y-2.5")} data-bh-slip-item={r.title}>
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold leading-snug text-[#111C18]">{r.title}</p>
                  <p className="truncate text-[12.5px] text-[#64748B]">{r.clientName} · {fmtDate(r.approvedAt)}</p>
                </div>
                <span className="shrink-0 text-[17px] font-bold tabular-nums text-[#111C18]">{idr(amount)}</span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {roles.map((x) => <RoleBadge key={x} role={x} />)}
                {amount === 0 && rows.some((a) => !a.isActiveSyirkah) && <span className="rounded-full bg-[#FDF1DC] px-2 py-0.5 text-[11.5px] font-semibold text-[#92400E]">Non-Aktif</span>}
                <span className={cn("ml-auto text-[12px] font-semibold", paid ? "text-[#14532D]" : held ? "text-[#92400E]" : "text-[#475569]")}>
                  {amount === 0 ? "Dialihkan ke Kas" : paid ? "Sudah dicairkan" : held ? "Menunggu Pelunasan & BAST" : "Menunggu pencairan"}
                </span>
              </div>
              {held && <Notice tone="amber" className="py-2 text-[12.5px]">Tahap DP — porsi Anda cair setelah pelunasan klien & BAST.</Notice>}
              <div className="grid grid-cols-2 gap-2">
                <button type="button" className={BTN_SECONDARY} onClick={() => onOpen(r.id)}>Lihat Rincian</button>
                <a href={`/bagi-hasil/slip?id=${r.id}`} target="_blank" rel="noopener" className={BTN_PRIMARY} data-bh-print={r.title}>
                  <Printer className="h-4 w-4" aria-hidden /> Cetak Slip
                </a>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
