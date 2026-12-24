/**
 * Perangkat Kerja Cepat (Role-Based App Dock) di Beranda.
 * Kurasi pintasan platform kerja per jabatan/divisi. Tambah atau ubah alat cukup di file ini.
 */

export type ToolLogo =
  | "github" | "vercel" | "neon" | "claude" | "gemini" | "aistudio" | "karyakita"
  | "canva" | "figma" | "capcut" | "googlefonts" | "coolors" | "drive" | "sheets" | "docs"
  | "calendar" | "meet" | "maps" | "whatsapp" | "instagram" | "tiktok" | "meta" | "looker" | "linkedin";

export interface RoleTool {
  /** Kunci unik dalam satu daftar (dipakai sebagai React key & data-attribute). */
  id: string;
  name: string;
  /** Fungsi singkat (desktop). */
  sub: string;
  href: string;
  logo: ToolLogo;
}

export type ToolRoleKey = "ceo" | "design" | "cmo" | "cfo" | "coo" | "cbdo" | "cro";
export type ToolAudience = ToolRoleKey | "general";

const WEB = "https://karyakita-ai.vercel.app";
const PEMBUKUAN_2026 =
  "https://docs.google.com/spreadsheets/d/148VEIxj80C6Mb4CMJnh6D6jQJpY_cs4PEAgb9zAeKJ4/edit?usp=drivesdk&ouid=113215384755368140476";

const t = (id: string, name: string, logo: ToolLogo, href: string, sub: string): RoleTool => ({ id, name, logo, href, sub });

export const ROLE_TOOLS: Record<ToolRoleKey, { label: string; audience: string; tools: RoleTool[] }> = {
  ceo: {
    label: "CEO & CTO",
    audience: "CEO & CTO",
    tools: [
      t("github", "GitHub", "github", "https://github.com", "Repositori Kode"),
      t("vercel", "Vercel", "vercel", "https://vercel.com", "Deploy & Hosting"),
      t("neon", "Neon DB", "neon", "https://console.neon.tech", "PostgreSQL Cloud"),
      t("claude", "Claude", "claude", "https://claude.ai", "AI Coding & Riset"),
      t("aistudio", "AI Studio", "aistudio", "https://aistudio.google.com", "Prototipe AI"),
      t("gemini", "Gemini", "gemini", "https://gemini.google.com", "Asisten Strategis"),
      t("web", "Web Publik", "karyakita", WEB, "Portal KaryaKita"),
      t("konsep-web", "Konsep Web", "karyakita", `${WEB}/konsep-web`, "Studio Demo Klien"),
    ],
  },
  design: {
    label: "Creative & Desain",
    audience: "Creative Director",
    tools: [
      t("canva", "Canva", "canva", "https://www.canva.com", "Desain Cepat"),
      t("figma", "Figma", "figma", "https://www.figma.com", "UI/UX & Prototipe"),
      t("capcut", "CapCut", "capcut", "https://www.capcut.com", "Edit Video"),
      t("googlefonts", "Google Fonts", "googlefonts", "https://fonts.google.com", "Tipografi"),
      t("coolors", "Coolors", "coolors", "https://coolors.co", "Palet Warna"),
      t("gemini", "Gemini", "gemini", "https://gemini.google.com", "Ide & Copy Visual"),
      t("drive", "Google Drive", "drive", "https://drive.google.com", "Aset & Brand Kit"),
    ],
  },
  cmo: {
    label: "CMO · Marketing",
    audience: "CMO & Tim Marketing",
    tools: [
      t("canva", "Canva", "canva", "https://www.canva.com", "Konten Visual"),
      t("capcut", "CapCut", "capcut", "https://www.capcut.com", "Video Reels/TikTok"),
      t("instagram", "Instagram", "instagram", "https://www.instagram.com", "Publikasi IG"),
      t("tiktok", "TikTok", "tiktok", "https://www.tiktok.com", "Konten Short Video"),
      t("meta", "Meta Suite", "meta", "https://business.facebook.com", "Jadwal & Analitik"),
      t("gemini", "Gemini", "gemini", "https://gemini.google.com", "Naskah & Riset"),
      t("drive", "Google Drive", "drive", "https://drive.google.com", "Bank Konten"),
    ],
  },
  cfo: {
    label: "CFO · Keuangan",
    audience: "CFO & Tim Keuangan",
    tools: [
      t("pembukuan", "Pembukuan 2026", "sheets", PEMBUKUAN_2026, "Sheet Resmi Kas"),
      t("sheets", "Google Sheets", "sheets", "https://sheets.google.com", "Analisis Keuangan"),
      t("drive", "Google Drive", "drive", "https://drive.google.com", "Arsip Nota & Bukti"),
      t("harga", "Katalog Harga", "karyakita", `${WEB}/harga`, "Tarif Resmi 2026"),
      t("gemini", "Gemini", "gemini", "https://gemini.google.com", "Audit & HPP"),
    ],
  },
  coo: {
    label: "COO · Operasional",
    audience: "COO & Tim Operasional",
    tools: [
      t("drive", "Google Drive", "drive", "https://drive.google.com", "Dokumen & SOP"),
      t("docs", "Google Docs", "docs", "https://docs.google.com", "Notulensi & Proposal"),
      t("calendar", "Calendar", "calendar", "https://calendar.google.com", "Jadwal Sprint"),
      t("meet", "Google Meet", "meet", "https://meet.google.com", "Rapat Monev"),
      t("sheets", "Google Sheets", "sheets", "https://sheets.google.com", "Tracking Monev"),
      t("gemini", "Gemini", "gemini", "https://gemini.google.com", "Ringkas Laporan"),
    ],
  },
  cbdo: {
    label: "CBDO & CDO · Data",
    audience: "CBDO & CDO",
    tools: [
      t("sheets", "Google Sheets", "sheets", "https://sheets.google.com", "Olah Data"),
      t("looker", "Looker Studio", "looker", "https://lookerstudio.google.com", "Dashboard Data"),
      t("docs", "Google Docs", "docs", "https://docs.google.com", "Proposal & Studi"),
      t("linkedin", "LinkedIn", "linkedin", "https://www.linkedin.com", "Kemitraan B2B"),
      t("konsep-web", "Konsep Web", "karyakita", `${WEB}/konsep-web`, "Demo Klien"),
      t("gemini", "Gemini", "gemini", "https://gemini.google.com", "Riset Pasar"),
    ],
  },
  cro: {
    label: "CRO · Revenue",
    audience: "CRO & Tim Revenue",
    tools: [
      t("whatsapp", "WhatsApp Web", "whatsapp", "https://web.whatsapp.com", "Follow-Up Klien"),
      t("maps", "Google Maps", "maps", "https://maps.google.com", "Riset Prospek Lokal"),
      t("konsep-web", "Konsep Web", "karyakita", `${WEB}/konsep-web`, "Simulasi Klien"),
      t("harga", "Katalog Harga", "karyakita", `${WEB}/harga`, "Penawaran 2026"),
      t("canva", "Canva", "canva", "https://www.canva.com", "Deck Penawaran"),
      t("gemini", "Gemini", "gemini", "https://gemini.google.com", "Skrip Follow-Up"),
    ],
  },
};

/** Urutan divisi pada filter "Semua Divisi" (khusus CEO). */
export const ROLE_ORDER: ToolRoleKey[] = ["ceo", "design", "cmo", "cfo", "coo", "cbdo", "cro"];

/** Alat kolaborasi lintas tim — tersedia untuk semua role & anggota baru. */
export const SHARED_TOOLS: RoleTool[] = [
  t("drive", "Google Drive", "drive", "https://drive.google.com", "Berkas Tim"),
  t("docs", "Google Docs", "docs", "https://docs.google.com", "Dokumen Bersama"),
  t("sheets", "Google Sheets", "sheets", "https://sheets.google.com", "Data & Tracking"),
  t("calendar", "Calendar", "calendar", "https://calendar.google.com", "Jadwal Tim"),
  t("meet", "Google Meet", "meet", "https://meet.google.com", "Rapat Online"),
  t("gemini", "Gemini", "gemini", "https://gemini.google.com", "Asisten AI"),
  t("whatsapp", "WhatsApp Web", "whatsapp", "https://web.whatsapp.com", "Koordinasi Tim"),
  t("web", "Web Publik", "karyakita", WEB, "Portal KaryaKita"),
];

// Urutan pengecekan kata kunci: kode jabatan spesifik dulu, lalu bidang kerja umum.
const RULES: Array<[ToolRoleKey, RegExp]> = [
  ["ceo", /\b(ceo|cto)\b/i],
  ["cfo", /\bcfo\b|keuangan|finance/i],
  ["coo", /\bcoo\b|operasional|manajemen|monev/i],
  ["cbdo", /\b(cbdo|cdo)\b|\bdata\b|dashboard|bisnis/i],
  ["cro", /\bcro\b|revenue|sales|prospek|\bcrm\b/i],
  ["design", /creative|kreatif|design|desain|editing|editor|multimedia/i],
  ["cmo", /\bcmo\b|marketing|pemasaran|media|affiliate|konten/i],
  ["ceo", /webtech|ai academy/i],
];

function match(text: string | null | undefined): ToolRoleKey | null {
  if (!text?.trim()) return null;
  for (const [key, re] of RULES) if (re.test(text)) return key;
  return null;
}

/**
 * Tentukan kurasi alat untuk akun: SUPER_ADMIN → CEO; selain itu jabatan → unit → divisi → role.
 * Anggota baru yang tidak cocok → "general" (hanya Alat Bersama).
 */
export function resolveToolAudience(user: {
  role: string;
  division?: string | null;
  title?: string | null;
  unit?: string | null;
}): ToolAudience {
  if (user.role === "SUPER_ADMIN") return "ceo";
  const fromText = match(user.title) ?? match(user.unit) ?? match(user.division);
  if (fromText) return fromText;
  if (user.role === "FINANCE_ADMIN") return "cfo";
  if (user.role === "OPS_ADMIN") return "coo";
  if (user.role === "TECH_CRM") return "cro";
  return "general";
}
