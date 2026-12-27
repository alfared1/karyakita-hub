/**
 * Registri AI Smart Search & Command Bar (aman diimpor klien & server).
 * Satu sumber untuk: daftar halaman + alias navigasi bahasa sehari-hari, aksi cepat, deteksi niat
 * navigasi ("buka syirkah", "arahkan ke studio data"), dan katalog rute resmi untuk AI Asisten.
 * Hak akses halaman diambil dari `page-guides.ts` (roles / coFounderOnly) agar selaras dengan menu & panduan.
 */
import { canSeeGuide, PAGE_GUIDES, type GuideRole, type PageGuide } from "@/config/page-guides";

export interface CommandViewer {
  role: string;
  isCoFounder?: boolean;
}

export interface CommandPage {
  key: string;
  href: string;
  title: string;
  /** Deskripsi 4–6 kata untuk baris hasil pencarian. */
  blurb: string;
  /** Alias & sinonim (huruf kecil) untuk pencarian dan navigasi langsung. */
  aliases: string[];
  guide: PageGuide;
}

const PAGE_META: Record<string, { blurb: string; aliases: string[] }> = {
  beranda: { blurb: "Ringkasan sprint & tenggat harian", aliases: ["beranda", "dashboard", "home", "halaman utama", "ringkasan"] },
  tugas: { blurb: "Tugas, bukti kerja, dan review", aliases: ["papan tugas", "tugas", "task", "tugas saya", "deadline", "tenggat"] },
  tim: { blurb: "Anggota, peran, dan program kerja", aliases: ["program kerja tim", "program kerja", "tim", "anggota", "co-founder", "cofounder"] },
  klien: { blurb: "Pipeline prospek klien UMKM", aliases: ["prospek klien", "prospek", "klien", "crm", "pipeline crm", "pipeline", "lead", "leads"] },
  monev: { blurb: "Evaluasi pekanan & metrik media", aliases: ["media & monev", "media dan monev", "monev", "media", "evaluasi", "publikasi"] },
  pembukuan: { blurb: "Catat & setujui kas studio", aliases: ["pembukuan", "buku kas", "kas studio", "persetujuan kas", "spreadsheet keuangan"] },
  laporan: { blurb: "Arus kas terverifikasi, baca saja", aliases: ["laporan keuangan", "keuangan", "arus kas", "laporan kas", "finansial", "verifikasi transaksi"] },
  "bagi-hasil": { blurb: "Syirkah, ledger proyek, slip pribadi", aliases: ["bagi hasil syirkah", "bagi hasil", "syirkah", "slip saya", "slip bagi hasil", "profit sharing"] },
  studio: { blurb: "Dashboard data & laporan PDF", aliases: ["studio data", "studio", "laporan studio", "dashboard data", "grafik", "laporan pdf"] },
  lembar: { blurb: "Spreadsheet kolaboratif tim", aliases: ["lembar kerja", "lembar", "sheet", "spreadsheet", "tabel"] },
  sampah: { blurb: "Pulihkan item yang terhapus", aliases: ["sampah & arsip", "sampah", "arsip", "tempat sampah", "pulihkan"] },
  pembayaran: { blurb: "QRIS resmi & rekening BSI", aliases: ["pengaturan pembayaran", "pembayaran", "pengaturan", "qris", "rekening", "bsi"] },
  academy: { blurb: "Peserta, Prompt Pack, webinar", aliases: ["ai academy cms", "ai academy", "academy", "peserta academy", "prompt pack", "webinar"] },
  artikel: { blurb: "Press release & artikel publik", aliases: ["artikel & rilis", "artikel", "rilis", "press release", "newsroom", "berita"] },
  asisten: { blurb: "Ruang obrolan AI layar penuh", aliases: ["asisten ai", "asisten", "chat ai", "ai asisten"] },
};

export const COMMAND_PAGES: CommandPage[] = PAGE_GUIDES.filter((g) => PAGE_META[g.key]).map((g) => ({
  key: g.key,
  href: g.href,
  title: g.title,
  blurb: PAGE_META[g.key].blurb,
  aliases: PAGE_META[g.key].aliases,
  guide: g,
}));

export const canOpenPage = (p: CommandPage, v: CommandViewer) => canSeeGuide(p.guide, v);

/** Kalimat sopan untuk halaman yang tidak diizinkan peran pengguna. */
export function restrictedNote(p: CommandPage): string {
  if (p.guide.coFounderOnly) return `${p.title} hanya untuk Co-Founder serta CEO/CFO.`;
  if (p.guide.roles?.length) {
    const label: Record<GuideRole, string> = { SUPER_ADMIN: "CEO", FINANCE_ADMIN: "CFO", OPS_ADMIN: "Ops Admin", TECH_CRM: "Tech & CRM", MEMBER: "Anggota" };
    return `${p.title} hanya untuk peran ${p.guide.roles.map((r) => label[r]).join(" & ")}.`;
  }
  return `${p.title} tidak tersedia untuk peran Anda.`;
}

/* ───────────────────────── Aksi Cepat ───────────────────────── */

export type CommandActionKind = { type: "navigate"; href: string } | { type: "quick-task" } | { type: "ai"; prompt: string };

export interface QuickAction {
  id: string;
  label: string;
  subtitle: string;
  keywords: string[];
  roles?: GuideRole[];
  coFounderOnly?: boolean;
  /** Aksi bisa berbeda per peran (mis. Catat Transaksi: Pembukuan untuk CFO/CEO, pengajuan untuk lainnya). */
  run: (v: CommandViewer) => CommandActionKind;
}

const LEDGER: GuideRole[] = ["SUPER_ADMIN", "FINANCE_ADMIN"];
const STUDIO_EDITOR: GuideRole[] = ["SUPER_ADMIN", "TECH_CRM", "FINANCE_ADMIN", "OPS_ADMIN"];
const isLedger = (v: CommandViewer) => LEDGER.includes(v.role as GuideRole);

export const QUICK_ACTIONS: QuickAction[] = [
  { id: "new-task", label: "Buat Tugas Baru", subtitle: "Buka formulir Tambah Tugas", keywords: ["buat tugas", "tambah tugas", "tugas baru", "task baru", "tugaskan"], run: () => ({ type: "quick-task" }) },
  {
    id: "record-tx",
    label: "Catat Transaksi Baru",
    subtitle: "Pemasukan, pengeluaran, atau zakat",
    keywords: ["catat", "catat transaksi", "transaksi", "ajukan transaksi", "pemasukan", "pengeluaran", "zakat", "kas"],
    run: (v) => ({ type: "navigate", href: isLedger(v) ? "/spreadsheets" : "/laporan-keuangan?tab=pengajuan" }),
  },
  { id: "new-report", label: "Buat Laporan Studio Data", subtitle: "Dashboard & laporan PDF baru", keywords: ["laporan", "buat laporan", "laporan pdf", "dashboard", "grafik", "studio"], roles: STUDIO_EDITOR, run: () => ({ type: "navigate", href: "/studio-data" }) },
  { id: "new-sheet", label: "Buat Lembar Kerja", subtitle: "Spreadsheet kosong atau dari template", keywords: ["lembar", "buat lembar", "sheet baru", "spreadsheet", "tabel"], run: () => ({ type: "navigate", href: "/lembar-kerja" }) },
  { id: "new-lead", label: "Tambah Prospek Klien", subtitle: "Catat calon klien UMKM baru", keywords: ["prospek baru", "klien baru", "tambah prospek", "lead baru", "crm"], run: () => ({ type: "navigate", href: "/klien" }) },
  { id: "new-article", label: "Tulis Artikel Baru", subtitle: "Press release atau artikel publik", keywords: ["tulis", "tulis artikel", "artikel baru", "press release", "rilis"], run: () => ({ type: "navigate", href: "/articles/baru" }) },
  { id: "print-slip", label: "Cetak Slip Bagi Hasil", subtitle: "Slip PDF A4 milik Anda", keywords: ["slip", "cetak slip", "slip saya", "slip pdf"], coFounderOnly: true, run: () => ({ type: "navigate", href: "/bagi-hasil/slip" }) },
  { id: "new-syirkah", label: "Hitung Bagi Hasil Proyek", subtitle: "Ajukan perhitungan Syirkah baru", keywords: ["hitung bagi hasil", "bagi hasil proyek", "syirkah baru", "estimasi bagi hasil"], roles: LEDGER, run: () => ({ type: "navigate", href: "/bagi-hasil?tab=buat" }) },
  { id: "media-log", label: "Catat Publikasi Media", subtitle: "Metrik konten & evaluasi pekanan", keywords: ["publikasi", "catat publikasi", "metrik media", "monev"], run: () => ({ type: "navigate", href: "/monev" }) },
];

export function canRunAction(a: QuickAction, v: CommandViewer): boolean {
  if (a.roles && !a.roles.includes(v.role as GuideRole)) return false;
  if (a.coFounderOnly && !(v.isCoFounder || v.role === "SUPER_ADMIN" || v.role === "FINANCE_ADMIN")) return false;
  return true;
}

/* ───────────────────────── Normalisasi & pencocokan ───────────────────────── */

export const normalizeQuery = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}&\s-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

function score(haystacks: string[], q: string): number {
  let best = 0;
  for (const raw of haystacks) {
    const h = normalizeQuery(raw);
    if (!h) continue;
    if (h === q) best = Math.max(best, 100);
    else if (h.startsWith(q)) best = Math.max(best, 80);
    else if (h.split(" ").some((w) => w.startsWith(q))) best = Math.max(best, 60);
    else if (q.length >= 3 && h.includes(q)) best = Math.max(best, 40);
    else if (q.length >= 4 && q.includes(h) && h.length >= 4) best = Math.max(best, 30);
  }
  return best;
}

export function searchPages(query: string, v: CommandViewer, limit = 4): CommandPage[] {
  const q = normalizeQuery(query);
  if (!q) return [];
  return COMMAND_PAGES.filter((p) => canOpenPage(p, v))
    .map((p) => ({ p, s: score([p.title, ...p.aliases, p.blurb], q) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .slice(0, limit)
    .map((x) => x.p);
}

export function searchActions(query: string, v: CommandViewer, limit = 4): QuickAction[] {
  const q = normalizeQuery(query);
  if (!q) return [];
  return QUICK_ACTIONS.filter((a) => canRunAction(a, v))
    .map((a) => ({ a, s: score([a.label, ...a.keywords], q) }))
    .filter((x) => x.s >= 40)
    .sort((x, y) => y.s - x.s)
    .slice(0, limit)
    .map((x) => x.a);
}

/* ───────────────────────── Niat navigasi (Smart Intent Redirect) ───────────────────────── */

const NAV_PREFIX =
  /^(?:tolong |coba |mohon )?(?:bukakan|buka|bawa (?:saya|aku) ke|arahkan(?: (?:saya|aku))? ke|pergi ke|ke halaman|ke menu|menuju|masuk ke|pindah ke|tampilkan|lihat|ke) (?:halaman |menu |modul |fitur )?(.+)$/;
const TRAILING = / (?:dong|ya|sekarang|sih|deh|please|pls|saja|aja|ini|itu|kita|kami|studio)$/;

export type NavIntent = { status: "ok"; page: CommandPage } | { status: "forbidden"; page: CommandPage };

/** Mengenali perintah navigasi eksplisit, mis. "buka bagi hasil syirkah" atau "arahkan ke studio data". */
export function detectNavIntent(query: string, v: CommandViewer): NavIntent | null {
  const q = normalizeQuery(query);
  const m = q.match(NAV_PREFIX);
  if (!m) return null;
  let target = m[1].trim();
  while (TRAILING.test(target)) target = target.replace(TRAILING, "").trim();
  if (!target || target.split(" ").length > 5) return null;
  let best: { page: CommandPage; len: number } | null = null;
  for (const page of COMMAND_PAGES) {
    for (const alias of [normalizeQuery(page.title), ...page.aliases.map(normalizeQuery)]) {
      const hit = target === alias;
      if (hit && (!best || alias.length > best.len)) best = { page, len: alias.length };
    }
  }
  if (!best) return null;
  return canOpenPage(best.page, v) ? { status: "ok", page: best.page } : { status: "forbidden", page: best.page };
}

/* ───────────────────────── Katalog rute untuk AI (navigasi terstruktur) ───────────────────────── */

/** Rute tambahan (selain halaman) yang boleh dituju lewat navigasi AI. */
const EXTRA_ROUTES: Array<{ href: string; title: string; pageKey: string }> = [
  { href: "/laporan-keuangan?tab=pengajuan", title: "Ajukan Transaksi Kas", pageKey: "laporan" },
  { href: "/spreadsheets?tab=persetujuan", title: "Persetujuan Kas", pageKey: "pembukuan" },
  { href: "/bagi-hasil/slip", title: "Slip Bagi Hasil (PDF)", pageKey: "bagi-hasil" },
  { href: "/bagi-hasil?tab=ledger", title: "Ledger Proyek Syirkah", pageKey: "bagi-hasil" },
  { href: "/bagi-hasil?tab=buat", title: "Hitung Bagi Hasil Proyek", pageKey: "bagi-hasil" },
  { href: "/articles/baru", title: "Tulis Artikel Baru", pageKey: "artikel" },
];

export interface NavRoute {
  href: string;
  title: string;
  page: CommandPage;
}

export const NAV_ROUTES: NavRoute[] = [
  ...COMMAND_PAGES.map((p) => ({ href: p.href, title: p.title, page: p })),
  ...EXTRA_ROUTES.flatMap((r) => {
    const page = COMMAND_PAGES.find((p) => p.key === r.pageKey);
    return page ? [{ href: r.href, title: r.title, page }] : [];
  }),
];

/** Cari rute resmi (persis) untuk href dari AI; href lain ditolak. */
export const findNavRoute = (href: string): NavRoute | null => NAV_ROUTES.find((r) => r.href === href.trim()) ?? null;

/** Daftar rute untuk system prompt AI, dipisah antara yang diizinkan dan yang terbatas bagi peran pengguna. */
export function navCatalogFor(v: CommandViewer): { allowed: NavRoute[]; restricted: NavRoute[] } {
  const allowed: NavRoute[] = [];
  const restricted: NavRoute[] = [];
  for (const r of NAV_ROUTES) (canOpenPage(r.page, v) ? allowed : restricted).push(r);
  return { allowed, restricted };
}
