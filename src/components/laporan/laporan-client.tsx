"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Eye, Loader2, Plus, Printer, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import { PROJECTION_TARGETS, REPORT_MONTHS, monthShort, pct, rp, wibStamp } from "@/lib/finance-ledger";
import type { ExecutiveSummary } from "@/lib/finance-server";
import { useIsMobile } from "@/components/shared/mobile-sheet";
import {
  CARD,
  CategoryTable,
  FounderTable,
  KpiGrid,
  MonthlyCashChart,
  ChartRangeCapsule,
  sliceMonths,
  type ChartRange,
  PhaseBadge,
  PrintLetterhead,
  ProgressBar,
  GraduationProgress,
  SectionTitle,
  SyirkahFlow,
  UnderlineTabs,
} from "@/components/finance-report/report-ui";
import { SubmissionFormDialog, type SubmissionDTO, type SubmissionSeed } from "@/components/finance-submissions/submission-ui";
import { VerifiedLedgerList } from "@/components/finance-proof/verified-ledger-list";
import { MySubmissions } from "@/components/finance-submissions/my-submissions";
import { notifyWorkspaceMutation } from "@/components/shared/auto-live-sync";

type LaporanTab = "ringkasan" | "pengajuan" | "rincian";
const NO_SUBMISSIONS: SubmissionDTO[] = [];

export function LaporanClient({
  initial,
  canOpenWorkspace,
  initialMine = NO_SUBMISSIONS,
  initialTab = "ringkasan",
  role,
}: {
  initial: ExecutiveSummary;
  canOpenWorkspace: boolean;
  /** Pengajuan Maker-Checker milik pengguna yang login (tidak pernah milik anggota lain). */
  initialMine?: SubmissionDTO[];
  initialTab?: LaporanTab;
  /** Peran pengguna: CEO & Founder mendapat opsi Catat & Langsung Verifikasi; CEO/CFO melihat Rincian Terverifikasi. */
  role?: string;
}) {
  const [data, setData] = useState(initial);
  const [month, setMonth] = useState<string>("");
  const [tab, setTab] = useState<LaporanTab>(initialTab);
  const [mine, setMine] = useState<SubmissionDTO[]>(initialMine);
  const [formOpen, setFormOpen] = useState(false);
  const [seed, setSeed] = useState<SubmissionSeed | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const myPending = mine.filter((s) => s.status === "PENDING").length;

  // Sinkron otomatis (AutoLiveSync → router.refresh): angka & status pengajuan ikut berubah setelah CFO/CEO memverifikasi.
  useEffect(() => {
    if (!month) setData(initial);
  }, [initial]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => setMine(initialMine), [initialMine]);
  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3600);
    return () => window.clearTimeout(id);
  }, [toast]);

  function onCreated(s: SubmissionDTO) {
    setMine((list) => [s, ...list]);
    setFormOpen(false);
    setSeed(null);
    setTab("pengajuan");
    setToast(s.status === "APPROVED" ? `Tercatat & terverifikasi${s.postedCode ? ` sebagai ${s.postedCode}` : ""}.` : "Pengajuan terkirim. Menunggu verifikasi CFO/CEO.");
    notifyWorkspaceMutation();
  }
  const reviewer = role === "SUPER_ADMIN" || role === "FINANCE_ADMIN";
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [range, setRange] = useState<ChartRange>("year");
  const mobile = useIsMobile();

  async function changePeriod(next: string) {
    setMonth(next);
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/finance/executive-summary${next ? `?month=${next}` : ""}`, { cache: "no-store" });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error ?? "Ringkasan belum bisa dimuat.");
      setData(body as ExecutiveSummary);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ringkasan belum bisa dimuat.");
    } finally {
      setLoading(false);
    }
  }

  const { summary: s, syirkah: r, leases, projection: p } = data;
  const period = data.month ? monthShort(data.month) : "Semua 2026";

  return (
    <div className="space-y-5 print:space-y-4" data-laporan="">
      <style>{`@media print { @page { size: A4 portrait; margin: 12mm; } body { background: #fff !important; } }`}</style>
      <PrintLetterhead title="Laporan Keuangan Eksekutif" subtitle={`Periode: ${period} · Dicetak ${wibStamp(new Date())} · Mode Transparansi Co-Founder`} />

      <header className="flex flex-wrap items-start justify-between gap-3 print:hidden">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-heading text-[22px] font-bold tracking-[-0.02em] text-[#1D1D1F]">Laporan Keuangan Eksekutif</h2>
            <span className="inline-flex items-center gap-1 rounded-full bg-[#EEF5F2] px-2.5 py-0.5 text-[12px] font-semibold text-[#0F4C3A]" data-readonly-badge="">
              <Eye className="h-3.5 w-3.5" /> Mode Transparansi Co-Founder (Read-Only)
            </span>
          </div>
          <p
            data-verified-stamp="" data-tour="laporan-stamp"
            className="mt-2 inline-flex max-w-full items-center gap-1.5 rounded-full border border-[#0F4C3A]/15 bg-white px-2.5 py-1 text-[12px] font-medium leading-snug text-[#0F4C3A]"
          >
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
            <span className="min-w-0">
              Data terverifikasi CFO/CEO · {data.lastLedgerUpdate ? <>Terakhir diperbarui <span className="tabular-nums">{wibStamp(data.lastLedgerUpdate)}</span></> : "Belum ada transaksi tercatat"}
            </span>
          </p>
          <p className="mt-2 text-[13.5px] text-[#5F6B66]">
            Ringkasan agregat arus kas, kas cadangan, zakat 2,5%, dan estimasi bagi hasil Syirkah &lsquo;Abdan untuk seluruh 7 Co-Founder.
          </p>
          {canOpenWorkspace && (
            <Link href="/spreadsheets" data-workspace-link="" className="mt-1.5 inline-flex items-center gap-1 text-[13px] font-semibold text-[#0F4C3A] hover:underline">
              Buka Workspace Spreadsheets <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>
        {/* Mobile: Ajukan penuh 1 baris, lalu Periode + Cetak 50/50; desktop: ringkas sebaris */}
        <div className="grid w-full grid-cols-2 gap-2.5 md:flex md:w-auto md:flex-wrap md:items-center md:gap-2" data-laporan-actions="" data-tour="laporan-actions">
          <button
            type="button"
            onClick={() => setFormOpen(true)}
            data-ajukan=""
            className="col-span-2 inline-flex h-10 items-center justify-center gap-1.5 rounded-[12px] bg-[#0F4C3A] px-4 text-[13.5px] font-semibold text-white hover:bg-[#15634D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/40 focus-visible:ring-offset-2 max-md:h-11 max-md:w-full max-md:rounded-2xl max-md:text-[14px]"
          >
            <Plus className="h-4 w-4" /> Ajukan Transaksi
          </button>
          {tab === "ringkasan" && (
          <>
          <label className="sr-only" htmlFor="laporan-period">Periode laporan</label>
          <select
            id="laporan-period"
            data-period-select=""
            value={month}
            onChange={(e) => void changePeriod(e.target.value)}
            className="h-10 rounded-[12px] border border-[rgba(15,76,58,0.14)] bg-white px-3 text-[13.5px] tabular-nums text-[#18221F] outline-none focus:ring-2 focus:ring-[#0F4C3A]/20 max-md:h-11 max-md:w-full max-md:rounded-2xl max-md:text-base"
          >
            <option value="">Semua 2026</option>
            {REPORT_MONTHS.map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => window.print()}
            data-print=""
            className="inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-[12px] border border-[rgba(15,76,58,0.18)] bg-white px-4 text-[13.5px] font-semibold text-[#0F4C3A] hover:bg-[#EEF5F2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/40 focus-visible:ring-offset-2 max-md:h-11 max-md:w-full max-md:rounded-2xl max-md:px-3"
          >
            <Printer className="h-4 w-4" /> <span className="md:hidden">Cetak PDF</span><span className="hidden md:inline">Cetak Laporan PDF</span>
          </button>
          </>
          )}
        </div>
      </header>

      <UnderlineTabs
        ariaLabel="Bagian laporan keuangan"
        className="print:hidden"
        tabs={[
          { id: "ringkasan", label: "Ringkasan Keuangan" },
          { id: "pengajuan", label: "Pengajuan Saya", badge: myPending || undefined, badgeTone: "amber" },
          ...(reviewer ? [{ id: "rincian" as const, label: "Rincian Terverifikasi" }] : []),
        ]}
        value={tab}
        onChange={setTab}
      />

      {/* Proxy FAB: tombol + di bottom bar mobile membuka form Ajukan Transaksi */}
      <button type="button" className="hidden" data-fab-action="" data-fab-label="Ajukan Transaksi" onClick={() => setFormOpen(true)} tabIndex={-1} aria-hidden />
      <SubmissionFormDialog
        open={formOpen}
        onOpenChange={(o) => {
          setFormOpen(o);
          if (!o) setSeed(null);
        }}
        onCreated={onCreated}
        role={role}
        seed={seed}
        title={seed ? "Ajukan Ulang Transaksi" : "Ajukan Transaksi"}
      />
      {toast && (
        <div role="status" data-laporan-toast="" className="fixed bottom-28 left-1/2 z-50 flex max-w-[calc(100vw-24px)] -translate-x-1/2 items-center gap-2 rounded-[14px] border border-[rgba(15,76,58,0.10)] bg-white px-4 py-3 text-[13px] font-semibold text-[#0F4C3A] shadow-[0_12px_32px_-12px_rgba(15,31,26,0.3)] max-md:bottom-[calc(9.5rem+env(safe-area-inset-bottom))] lg:bottom-10 print:hidden">
          <CheckCircle2 className="h-4 w-4 shrink-0" /> {toast}
        </div>
      )}

      {tab === "pengajuan" ? (
        <section aria-label="Pengajuan Saya" className="space-y-3 print:hidden" data-tab-panel="pengajuan">
          <p className="text-[13px] leading-snug text-[#5F6B66]">
            Riwayat pengajuan kas milik Anda. Status berubah otomatis setelah CFO/CEO memverifikasi; pengajuan anggota lain tidak ditampilkan di sini.
          </p>
          <MySubmissions
            items={mine}
            onCreate={() => setFormOpen(true)}
            onUpdated={(u) => {
              setMine((list) => list.map((x) => (x.id === u.id ? u : x)));
              setToast("Bukti tersimpan. CFO/CEO bisa langsung melihatnya.");
            }}
            onResubmit={(sd) => {
              setSeed(sd);
              setFormOpen(true);
            }}
          />
        </section>
      ) : tab === "rincian" && reviewer ? (
        <section aria-label="Rincian Transaksi Terverifikasi" className="space-y-3 print:hidden" data-tab-panel="rincian">
          <p className="text-[13px] leading-snug text-[#5F6B66]">
            Khusus CEO &amp; CFO: transaksi Pembukuan yang sudah terverifikasi, lengkap dengan kanal, bukti, dan nama verifikator. Anggota lain hanya melihat ringkasan agregat.
          </p>
          <VerifiedLedgerList />
        </section>
      ) : (
      <div className="space-y-5 print:space-y-4" data-tab-panel="ringkasan">

      {(loading || error) && (
        <p role={error ? "alert" : "status"} className={cn("flex items-center gap-2 rounded-[12px] px-3 py-2 text-[13px] font-medium print:hidden", error ? "bg-[#FEF6E7] text-[#92400E]" : "bg-[#EEF5F2] text-[#0F4C3A]")}>
          {loading && <Loader2 className="h-4 w-4 animate-spin" />} {error ?? `Memuat ringkasan ${month ? monthShort(month) : "Semua 2026"}…`}
        </p>
      )}

      <section aria-label="KPI utama" className={cn(loading && "opacity-60")}>
        <p className="mb-2 text-[12.5px] font-medium text-[#5F6B66]">Periode: <span className="tabular-nums">{period}</span></p>
        <KpiGrid kpi={s.kpi} bep={s.bep} />
      </section>

      <section className="grid grid-cols-1 gap-4 2xl:grid-cols-5">
        <div className={cn(CARD, "p-5 2xl:col-span-3 print:break-inside-avoid")}>
          <SectionTitle title="Arus Kas Bulanan 2026" desc="Pemasukan vs pengeluaran per bulan · arahkan kursor untuk nominal" right={<ChartRangeCapsule value={range} onChange={setRange} />} />
          <div className="mt-4"><MonthlyCashChart monthly={mobile ? sliceMonths(s.monthly, range) : s.monthly} /></div>
        </div>
        <div className={cn(CARD, "p-5 2xl:col-span-2 print:break-inside-avoid")}>
          <SectionTitle title="Kontribusi 6 Kategori Layanan" desc={`Periode ${period}`} />
          <div className="mt-3"><CategoryTable categories={s.categories} /></div>
        </div>
      </section>

      <section className={cn(CARD, "p-5 print:break-inside-avoid")} data-syirkah-card="" data-tour="laporan-syirkah">
        <SectionTitle
          title="Transparansi Syirkah ‘Abdan"
          desc="100% Zero-Cash Bootstrapping (BAB 7) · modal tunai awal Rp0, tanpa utang · dihitung otomatis, baca saja"
          right={<PhaseBadge phase={r.phase} />}
        />
        <div className="mt-4 grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="space-y-5">
            <GraduationProgress r={r} />
            <SyirkahFlow r={r} />
          </div>
          <div>
            <p className="mb-1 text-[13px] font-semibold text-[#18221F]">Pool B · Porsi dasar 7 Co-Founders (1/7 ≈ 14,29%)</p>
            <FounderTable r={r} />
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className={cn(CARD, "p-5 print:break-inside-avoid")} data-lease-aggregate="">
          <SectionTitle title="Sewa Terkelola (Akad Ijarah)" desc="Agregat kontrak WebTech berjalan · tanpa daftar klien" />
          <dl className="mt-3 divide-y divide-[rgba(15,76,58,0.06)]">
            {[
              { label: "Klien Sewa Aktif", value: String(leases.activeClients), hint: "Status Aktif & Jatuh Tempo" },
              { label: "Estimasi MRR (Bulanan)", value: rp(leases.mrr), hint: "Kontrak tahunan dihitung ÷ 12" },
              { label: "Estimasi ARR (Tahunan)", value: rp(leases.arr), hint: "MRR × 12" },
            ].map((x) => (
              <div key={x.label} className="flex items-baseline justify-between gap-3 py-2.5">
                <dt>
                  <span className="block text-[13.5px] font-semibold text-[#18221F]">{x.label}</span>
                  <span className="block text-[12px] text-[#8A9792]">{x.hint}</span>
                </dt>
                <dd className="font-heading text-[20px] font-bold tabular-nums text-[#0F4C3A]">{x.value}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className={cn(CARD, "p-5 print:break-inside-avoid")} data-projection-card="" data-tour="laporan-projection">
          <SectionTitle title="Target Proyeksi 3 Bulan (BAB 9)" desc={p.months.length ? `Bulan 1–3: ${p.months.map(monthShort).join(", ")}` : "Belum ada transaksi"} />
          <div className="mt-4 space-y-4">
            {[
              { label: "Realisasi Gross Revenue", real: p.grossTotal, target: PROJECTION_TARGETS.grossTotal },
              { label: "Kas Mandiri Akhir Bulan 3", real: p.cashEnd, target: PROJECTION_TARGETS.cashEnd },
            ].map((x) => (
              <div key={x.label} className="space-y-1.5">
                <div className="flex flex-wrap items-baseline justify-between gap-2 text-[13px]">
                  <span className="font-semibold text-[#18221F]">{x.label}</span>
                  <span className="tabular-nums text-[#5F6B66]">
                    <span className="font-semibold text-[#18221F]">{rp(x.real)}</span> / {rp(x.target)} · {pct(x.real / x.target, 0)}
                  </span>
                </div>
                <ProgressBar value={x.real / x.target} label={`${x.label} terhadap target`} tone={x.real >= x.target ? "emerald" : "amber"} />
              </div>
            ))}
          </div>
        </div>
      </section>

      </div>
      )}

      <p className="text-[11.5px] tabular-nums text-[#8A9792]">
        Diperbarui {wibStamp(data.generatedAt)} · Angka bersumber dari Pembukuan Resmi 2026 (tanpa transaksi Dibatalkan) · {reviewer ? "Baris transaksi & bukti hanya tampil di tab Rincian Terverifikasi (khusus CEO & CFO)." : "Halaman ini tidak menampilkan baris transaksi, bukti, maupun data klien."}
      </p>
    </div>
  );
}
