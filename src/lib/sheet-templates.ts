import type { CellFormat, CellStyle, SheetCell, SheetCells } from "./sheet-formula";
import type { SheetAccessMode, SheetDivision } from "./sheet-access";

/** Template Lembar Kerja 1-klik: Tracker Konten CMO, Riset Kompetitor CBDO, Anggaran Proyek CFO. */

export type SheetTemplateKind = "blank" | "cmo" | "cbdo" | "cfo";
export const SHEET_TEMPLATE_KINDS: SheetTemplateKind[] = ["blank", "cmo", "cbdo", "cfo"];

export const TAB_ACCENTS = ["emerald", "amber", "sky", "violet", "rose", "slate"] as const;
export type TabAccent = (typeof TAB_ACCENTS)[number];

export interface SheetTabDraft {
  name: string;
  accentColor: TabAccent | null;
  freezeHeader: boolean;
  rowCount: number;
  colCount: number;
  columns: Record<string, { width?: number }>;
  cells: SheetCells;
}

export interface SheetTemplateResult {
  title: string;
  description: string | null;
  division: SheetDivision;
  accessMode: SheetAccessMode;
  allowedRoles: string[];
  tabs: SheetTabDraft[];
}

export const SHEET_TEMPLATE_CARDS: Array<{ kind: Exclude<SheetTemplateKind, "blank">; title: string; division: SheetDivision; access: SheetAccessMode; description: string }> = [
  {
    kind: "cmo",
    title: "Tracker Konten CMO",
    division: "PEMASARAN",
    access: "TEAM_VIEW",
    description: "Jadwal konten per platform, PIC, status produksi, dan estimasi views.",
  },
  {
    kind: "cbdo",
    title: "Riset Kompetitor CBDO",
    division: "RISET_B2B",
    access: "TEAM_VIEW",
    description: "Peta harga acuan, keunggulan kompetitor, dan celah peluang KaryaKita.",
  },
  {
    kind: "cfo",
    title: "Anggaran Proyek CFO",
    division: "KEUANGAN",
    access: "ROLE_RESTRICTED",
    description: "Anggaran vs realisasi per pos biaya, selisih, dan persentase serapan.",
  },
];

export interface TemplateMember {
  name: string;
  role: string;
  division: string;
  title: string | null;
}

const HEADER_STYLE: CellStyle = { bold: true, bg: "mint" };
const SUMMARY_STYLE: CellStyle = { bold: true, bg: "slate" };

function addDays(ymd: string, days: number): string {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

class Grid {
  cells: SheetCells = {};
  set(key: string, raw: string, extra: Omit<SheetCell, "raw"> = {}) {
    this.cells[key] = { raw, ...extra };
  }
  header(labels: string[]) {
    labels.forEach((l, i) => this.set(`${String.fromCharCode(65 + i)}1`, l, { style: HEADER_STYLE }));
  }
  /** Siapkan format kolom untuk baris kosong agar baris baru langsung punya dropdown/checkbox/chip. */
  column(col: string, from: number, to: number, format: CellFormat, options?: string[]) {
    for (let r = from; r <= to; r++) {
      const key = `${col}${r}`;
      const cur = this.cells[key];
      this.cells[key] = { raw: cur?.raw ?? "", format, ...(options ? { options } : {}), ...(cur?.style ? { style: cur.style } : {}) };
    }
  }
}

const widths = (list: number[]) => Object.fromEntries(list.map((w, i) => [String.fromCharCode(65 + i), { width: w }]));

function pickMember(members: TemplateMember[], tests: Array<(m: TemplateMember) => boolean>, fallback: string): string {
  for (const t of tests) {
    const m = members.find(t);
    if (m) return m.name;
  }
  return fallback;
}

export function buildSheetTemplate(kind: SheetTemplateKind, ctx: { creatorName: string; members: TemplateMember[]; today: string; division?: SheetDivision }): SheetTemplateResult {
  const { creatorName, members, today } = ctx;
  if (kind === "blank") {
    return {
      title: "Lembar Kerja Tanpa Judul",
      description: null,
      division: ctx.division ?? "UMUM",
      accessMode: "TEAM_VIEW",
      allowedRoles: [],
      tabs: [{ name: "Sheet 1", accentColor: null, freezeHeader: true, rowCount: 30, colCount: 12, columns: {}, cells: {} }],
    };
  }

  if (kind === "cmo") {
    const cmo = pickMember(members, [(m) => /\bcmo\b/i.test(m.title ?? ""), (m) => /media|pemasaran|marketing|affiliate/i.test(m.division)], creatorName);
    const editor = pickMember(members, [(m) => /editing|kreatif|desain/i.test(m.division) && m.name !== cmo], cmo);
    const g = new Grid();
    const platforms = ["Instagram Reels", "TikTok", "YouTube Shorts", "Newsroom"];
    const statuses = ["Ide", "Naskah", "Editing", "Siap Tayang", "Terbit"];
    g.header(["No", "Judul / Hook Konten", "Platform", "PIC", "Target Tayang", "Status", "Sudah Tayang", "Estimasi Views"]);
    g.column("C", 2, 10, "dropdown", platforms);
    g.column("D", 2, 10, "member");
    g.column("E", 2, 10, "date");
    g.column("F", 2, 10, "dropdown", statuses);
    g.column("G", 2, 10, "checkbox");
    g.column("H", 2, 10, "number");
    const rows: Array<[string, string, string, string, string, string, string]> = [
      ["3 Kesalahan UMKM Saat Membuat Website Pertama", "Instagram Reels", cmo, addDays(today, 3), "Editing", "FALSE", "2500"],
      ["Konten Satu Pekan dalam Satu Jam dengan Bantuan AI", "TikTok", editor, addDays(today, 5), "Naskah", "FALSE", "4000"],
      ["Studi Kasus: Landing Page untuk Kedai Kopi Lokal", "Newsroom", cmo, addDays(today, -4), "Terbit", "TRUE", "1200"],
    ];
    rows.forEach((r, i) => {
      const n = i + 2;
      g.set(`A${n}`, String(i + 1));
      g.set(`B${n}`, r[0]);
      g.set(`C${n}`, r[1], { format: "dropdown", options: platforms });
      g.set(`D${n}`, `@${r[2]}`, { format: "member" });
      g.set(`E${n}`, r[3], { format: "date" });
      g.set(`F${n}`, r[4], { format: "dropdown", options: statuses });
      g.set(`G${n}`, r[5], { format: "checkbox" });
      g.set(`H${n}`, r[6], { format: "number" });
    });
    g.set("A11", "Ringkasan", { style: SUMMARY_STYLE });
    g.set("B11", "=COUNTA(B2:B10)", { format: "number", style: SUMMARY_STYLE });
    g.set("G11", "Total Views", { style: SUMMARY_STYLE });
    g.set("H11", "=SUM(H2:H10)", { format: "number", style: SUMMARY_STYLE });
    return {
      title: "Tracker Konten CMO",
      description: "Jadwal dan status produksi konten lintas platform.",
      division: "PEMASARAN",
      accessMode: "TEAM_VIEW",
      allowedRoles: [],
      tabs: [{ name: "Tracker Konten", accentColor: "emerald", freezeHeader: true, rowCount: 30, colCount: 10, columns: widths([104, 300, 150, 150, 130, 130, 120, 140]), cells: g.cells }],
    };
  }

  if (kind === "cbdo") {
    const cbdo = pickMember(members, [(m) => /\b(cbdo|cdo)\b/i.test(m.title ?? ""), (m) => m.role === "TECH_CRM"], creatorName);
    const g = new Grid();
    const categories = ["WebTech", "Design", "Media", "AI Academy", "Assist & Data"];
    const statuses = ["Draft", "Tervalidasi"];
    g.header(["No", "Nama Kompetitor / Studio", "Kategori Layanan", "Harga Acuan (Rp)", "Keunggulan Utama", "Celah Peluang KaryaKita", "PIC Riset", "Status"]);
    g.column("C", 2, 10, "dropdown", categories);
    g.column("D", 2, 10, "currency");
    g.column("G", 2, 10, "member");
    g.column("H", 2, 10, "dropdown", statuses);
    const rows: Array<[string, string, string, string, string, string]> = [
      ["Studio Web Freelance Lokal", "WebTech", "2500000", "Harga terjangkau, pengerjaan cepat", "Belum ada pendampingan pasca-rilis & laporan performa", "Tervalidasi"],
      ["Agensi Desain Skala Kecil", "Design", "4000000", "Portofolio visual kuat", "Proses revisi panjang, belum paket UMKM", "Draft"],
      ["Platform Template Website", "WebTech", "1500000", "Bisa dipakai mandiri", "Tanpa konsultasi & kustomisasi brand lokal", "Draft"],
    ];
    rows.forEach((r, i) => {
      const n = i + 2;
      g.set(`A${n}`, String(i + 1));
      g.set(`B${n}`, r[0]);
      g.set(`C${n}`, r[1], { format: "dropdown", options: categories });
      g.set(`D${n}`, r[2], { format: "currency" });
      g.set(`E${n}`, r[3]);
      g.set(`F${n}`, r[4]);
      g.set(`G${n}`, `@${cbdo}`, { format: "member" });
      g.set(`H${n}`, r[5], { format: "dropdown", options: statuses });
    });
    g.set("B11", "Rata-rata Harga Acuan", { style: SUMMARY_STYLE });
    g.set("D11", "=AVERAGE(D2:D10)", { format: "currency", style: SUMMARY_STYLE });
    g.set("B12", "Harga Terendah", { style: SUMMARY_STYLE });
    g.set("D12", "=MIN(D2:D10)", { format: "currency", style: SUMMARY_STYLE });
    g.set("B13", "Harga Tertinggi", { style: SUMMARY_STYLE });
    g.set("D13", "=MAX(D2:D10)", { format: "currency", style: SUMMARY_STYLE });
    return {
      title: "Riset Kompetitor CBDO",
      description: "Pemetaan harga acuan dan celah peluang layanan KaryaKita.",
      division: "RISET_B2B",
      accessMode: "TEAM_VIEW",
      allowedRoles: [],
      tabs: [{ name: "Riset Kompetitor", accentColor: "sky", freezeHeader: true, rowCount: 30, colCount: 10, columns: widths([104, 240, 150, 160, 240, 300, 150, 130]), cells: g.cells }],
    };
  }

  // Anggaran Proyek CFO (ROLE_RESTRICTED: Super Admin & Admin Keuangan).
  const g = new Grid();
  const categories = ["Operasional", "Domain & Server", "Tools Legal", "Akomodasi", "Cadangan"];
  g.header(["No", "Pos Biaya / Komponen", "Kategori", "Anggaran (Rp)", "Realisasi (Rp)", "Selisih (Rp)", "Serapan (%)", "Disetujui CFO"]);
  g.column("C", 2, 10, "dropdown", categories);
  g.column("D", 2, 10, "currency");
  g.column("E", 2, 10, "currency");
  g.column("H", 2, 10, "checkbox");
  const rows: Array<[string, string, string, string, string]> = [
    ["Domain & hosting website proyek", "Domain & Server", "1200000", "1050000", "TRUE"],
    ["Langganan tools desain tim", "Operasional", "600000", "600000", "TRUE"],
    ["Transport rapat klien", "Akomodasi", "400000", "275000", "FALSE"],
    ["Dana cadangan proyek", "Cadangan", "500000", "0", "FALSE"],
  ];
  rows.forEach((r, i) => {
    const n = i + 2;
    g.set(`A${n}`, String(i + 1));
    g.set(`B${n}`, r[0]);
    g.set(`C${n}`, r[1], { format: "dropdown", options: categories });
    g.set(`D${n}`, r[2], { format: "currency" });
    g.set(`E${n}`, r[3], { format: "currency" });
    g.set(`H${n}`, r[4], { format: "checkbox" });
  });
  for (let n = 2; n <= 10; n++) {
    const filled = n <= rows.length + 1;
    g.set(`F${n}`, filled ? `=D${n}-E${n}` : `=IF(D${n}="", "", D${n}-E${n})`, { format: "currency" });
    g.set(`G${n}`, filled ? `=IF(D${n}>0, E${n}/D${n}, 0)` : `=IF(D${n}="", "", IF(D${n}>0, E${n}/D${n}, 0))`, { format: "percent" });
  }
  g.set("B11", "Total", { style: SUMMARY_STYLE });
  g.set("D11", "=SUM(D2:D10)", { format: "currency", style: SUMMARY_STYLE });
  g.set("E11", "=SUM(E2:E10)", { format: "currency", style: SUMMARY_STYLE });
  g.set("F11", "=SUM(F2:F10)", { format: "currency", style: SUMMARY_STYLE });
  return {
    title: "Anggaran Proyek CFO",
    description: "Anggaran vs realisasi per pos biaya proyek.",
    division: "KEUANGAN",
    accessMode: "ROLE_RESTRICTED",
    allowedRoles: ["SUPER_ADMIN", "FINANCE_ADMIN"],
    tabs: [{ name: "Anggaran Proyek", accentColor: "amber", freezeHeader: true, rowCount: 30, colCount: 10, columns: widths([104, 260, 150, 150, 150, 150, 120, 130]), cells: g.cells }],
  };
}
