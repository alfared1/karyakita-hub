import {
  CASH_RESERVE_TARGET_IDR,
  CATEGORY_LABEL,
  CYCLE_LABEL,
  FOUNDER_ASSET_VALUATION_IDR,
  IJARAH_ORDER,
  IJARAH_PACKAGES,
  INITIAL_CASH_CAPITAL_IDR,
  LEASE_STATUS_LABEL,
  PAYMENT_LABEL,
  PROJECTION_TARGETS,
  STATUS_LABEL,
  TYPE_LABEL,
  aggregateLeases,
  compareProjection,
  monthShort,
  pct,
  summarize,
  toYmd,
  wibStamp,
  type SyirkahResult,
} from "@/lib/finance-ledger";
import { BUNDLE_DISCOUNT_TIERS, CATALOG_PACKAGES, ENTERPRISE_TRACK, SERVICE_UNITS, domainLabel, hppLabel, marginLabel, type CatalogCost } from "@/lib/finance-catalog";
import type { XSheet } from "@/lib/xlsx-writer";
import { SHEETS, type LeaseItem, type SheetId, type TxnItem } from "@/components/spreadsheets/types";

/** 13 kolom identik tab Data_Transaksi pada Google Sheet "Pembukuan Resmi KaryaKita 2026". */
export const TXN_COLUMNS = [
  "ID_Transaksi",
  "Tanggal",
  "Bulan",
  "Jenis",
  "Kategori_Layanan",
  "Keterangan",
  "Klien_Vendor",
  "Metode_Rekening",
  "Nominal_IDR",
  "Status",
  "Link_Bukti",
  "Dicatat_Oleh",
  "Sync_Timestamp",
] as const;

export function transactionsSheet(txns: TxnItem[]): XSheet {
  return {
    name: "Data_Transaksi",
    freezeHeader: true,
    widths: [15, 12, 10, 13, 18, 44, 26, 17, 15, 12, 34, 24, 20],
    rows: [
      { cells: [...TXN_COLUMNS], bold: true },
      ...txns.map((t) => [
        t.transactionCode,
        toYmd(t.date),
        t.month,
        TYPE_LABEL[t.type],
        CATEGORY_LABEL[t.category],
        t.status === "DIBATALKAN" && t.cancelReason ? `${t.description} (Dibatalkan: ${t.cancelReason})` : t.description,
        t.counterparty,
        PAYMENT_LABEL[t.paymentMethod],
        t.amountIdr,
        STATUS_LABEL[t.status],
        t.proofUrl ?? "",
        t.recordedByName,
        wibStamp(t.updatedAt),
      ]),
    ],
  };
}

export function cashflowSheet(txns: TxnItem[]): XSheet {
  const s = summarize(txns);
  const p = compareProjection(txns);
  return {
    name: "Arus_Kas_&_Laba_Rugi",
    widths: [34, 18, 18, 18, 16],
    rows: [
      { cells: ["Ringkasan Arus Kas & Laba Rugi 2026 (tanpa transaksi Dibatalkan)"], bold: true },
      ["Total Pemasukan", s.kpi.income],
      ["Total Pengeluaran", s.kpi.expense],
      ["Laba Operasional / Surplus Kas", s.kpi.profit],
      ["Margin Bersih", pct(s.kpi.margin)],
      ["Status BEP 2-Fase", s.bep.label],
      [],
      { cells: ["Rekap Bulanan", "Pemasukan", "Pengeluaran", "Neto"], bold: true },
      ...s.monthly.map((m) => [m.month, m.income, m.expense, m.net]),
      { cells: ["Total", s.monthlyTotal.income, s.monthlyTotal.expense, s.monthlyTotal.net], bold: true },
      [],
      { cells: ["Rekap Kategori Layanan", "Pemasukan", "Pengeluaran", "Neto", "% Kontribusi"], bold: true },
      ...s.categories.map((c) => [CATEGORY_LABEL[c.category], c.income, c.expense, c.net, pct(c.share)]),
      [],
      { cells: ["Target Proyeksi 3 Bulan Pertama (BAB 9)", "Target", "Realisasi", "Capaian"], bold: true },
      ...PROJECTION_TARGETS.grossByMonth.map((target, i) => [
        `Gross Revenue Bulan ${i + 1}${p.months[i] ? ` (${p.months[i]})` : ""}`,
        target,
        p.gross[i] ?? 0,
        pct((p.gross[i] ?? 0) / target),
      ]),
      ["Total Gross Revenue 3 Bulan", PROJECTION_TARGETS.grossTotal, p.grossTotal, pct(p.grossTotal / PROJECTION_TARGETS.grossTotal)],
      ["Zakat Perusahaan 2,5%", PROJECTION_TARGETS.zakat, p.zakat, pct(p.zakat / PROJECTION_TARGETS.zakat)],
      ["Laba Bersih", PROJECTION_TARGETS.netProfit, p.netProfit, pct(p.netProfit / PROJECTION_TARGETS.netProfit)],
      ["Kas Mandiri Akhir Bulan 3 (Zero-Debt)", PROJECTION_TARGETS.cashEnd, p.cashEnd, pct(p.cashEnd / PROJECTION_TARGETS.cashEnd)],
    ],
  };
}

export function syirkahSheet(r: SyirkahResult, modeLabel: string): XSheet {
  return {
    name: "Bagi_Hasil_Syirkah",
    widths: [44, 20, 14],
    rows: [
      { cells: ["Bagi Hasil Syirkah 'Abdan · 100% Zero-Cash Bootstrapping (BAB 1 & BAB 7)"], bold: true },
      ["Modal Tunai Awal", INITIAL_CASH_CAPITAL_IDR],
      ["Valuasi Aset Produktif Perangkat 7 Pendiri (referensi neraca, bukan utang)", FOUNDER_ASSET_VALUATION_IDR],
      [],
      { cells: ["Urutan Formula", "Nominal", "Porsi"], bold: true },
      ["Laba Operasional", r.profit],
      ["Zakat Perusahaan (2,5%)", r.zakat, "2,5%"],
      ["Laba Bersih Siap Alokasi", r.netAllocable],
      [`Kas Cadangan Studio (ambang ${CASH_RESERVE_TARGET_IDR.toLocaleString("id-ID")})`, r.cash, pct(r.cashProgress)],
      [`Mode: ${modeLabel} · Fase ${r.phase}`, null, `${Math.round(r.retainRate * 100)}/${Math.round(r.poolRate * 100)}`],
      ["Laba Ditahan", r.retained, pct(r.retainRate, 0)],
      ["Total Pool Bagi Hasil", r.pool, pct(r.poolRate, 0)],
      ["Pool A · Eksekutor Proyek Aktif", r.poolExecutor, "40%"],
      ["Pool B · Mitra Pendiri (7 Co-Founders)", r.poolFounders, "60%"],
      [],
      { cells: ["Co-Founder", "Bagian Pool B", "Bobot"], bold: true },
      ...r.founders.map((f) => [`${f.name} — ${f.title}`, f.amount, pct(f.weight / 10_000, 2)]),
    ],
  };
}

export function leasesSheet(leases: LeaseItem[]): XSheet {
  const a = aggregateLeases(leases);
  return {
    name: "Tracker_Sewa_Terkelola",
    widths: [14, 26, 38, 10, 15, 18, 12, 22, 12],
    rows: [
      { cells: ["ID_Kontrak", "Nama_Klien", "Paket_Ijarah", "Siklus", "Setup_Awal_IDR", "Tagihan_Berkala_IDR", "Tgl_Mulai", "Jatuh_Tempo_Berikutnya", "Status"], bold: true },
      ...leases.map((l) => [
        l.contractCode,
        l.clientName,
        IJARAH_PACKAGES[l.packageType].name,
        CYCLE_LABEL[l.billingCycle],
        l.setupFeeIdr,
        l.recurringFeeIdr,
        toYmd(l.startDate),
        toYmd(l.nextDueDate),
        LEASE_STATUS_LABEL[l.status],
      ]),
      [],
      { cells: ["Klien Sewa Aktif", a.activeClients], bold: true },
      { cells: ["Estimasi MRR (Bulanan)", a.mrr], bold: true },
      { cells: ["Estimasi ARR (Tahunan)", a.arr], bold: true },
      { cells: ["Tagihan Jatuh Tempo ≤ 7 Hari", a.dueSoon], bold: true },
    ],
  };
}

export function catalogSheet(costs: CatalogCost[] = []): XSheet {
  const cost = (id: string) => costs.find((c) => c.id === id);
  return {
    name: "Master_Harga_&_Bundling",
    widths: [30, 40, 20, 18, 16, 24, 14, 16, 30],
    rows: [
      { cells: ["Unit Layanan", "Paket Satuan", "Harga Jual", "Keterangan Harga", "HPP Jasa", "Domain Hostinger (At-Cost)", "Margin Jasa", "Bisa Dibundling", "Catatan"], bold: true },
      ...CATALOG_PACKAGES.map((p) => [
        SERVICE_UNITS.find((u) => u.id === p.unit)?.name ?? p.unit,
        p.name,
        p.priceIdr ?? p.priceLabel,
        p.priceLabel,
        cost(p.id)?.hppIdr ?? "–",
        domainLabel(cost(p.id)),
        marginLabel(cost(p.id)),
        p.bundleEligible ? "Ya" : "Tidak",
        [p.note, cost(p.id)?.hppPer ? `HPP ${hppLabel(cost(p.id))}` : ""].filter(Boolean).join(" · "),
      ]),
      [],
      { cells: ["Sewa Terkelola (Akad Ijarah)", "Setup Awal", "Bulanan", "Tahunan", "Termasuk"], bold: true },
      ...IJARAH_ORDER.map((k) => [IJARAH_PACKAGES[k].name, IJARAH_PACKAGES[k].setupIdr, IJARAH_PACKAGES[k].monthlyIdr, IJARAH_PACKAGES[k].yearlyIdr, IJARAH_PACKAGES[k].includes ?? "–"]),
      [],
      { cells: [ENTERPRISE_TRACK.name, ENTERPRISE_TRACK.priceLabel], bold: true },
      [ENTERPRISE_TRACK.note],
      [],
      { cells: ["Diskon Bundling (jumlah unit layanan)", "Diskon"], bold: true },
      ...Object.entries(BUNDLE_DISCOUNT_TIERS).map(([n, r]) => [`${n} layanan`, pct(r, 0)]),
    ],
  };
}

export const SHEET_TITLE = Object.fromEntries(SHEETS.map((s) => [s.id, s.label])) as Record<SheetId, string>;

export const periodLabel = (month: string | null) => (month ? monthShort(month) : "Semua 2026");
