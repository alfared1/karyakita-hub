import { Role } from "@prisma/client";

/**
 * AI Academy CMS — aturan hak akses & utilitas bersama (aman untuk klien & server).
 *
 * Peta peran (enum Role di Hub tidak punya UNIT_LEAD/CMO/CBDO, jadi dipetakan lewat divisi):
 * - SUPER_ADMIN (Alfatih)              → akses penuh semua tab & aksi, termasuk Hapus peserta.
 * - FINANCE_ADMIN (Novita) + divisi "Affiliate" (Aywa) → Tab 1 Peserta & Kode Akses.
 * - OPS_ADMIN (Hilwa) + divisi "Editing" (Ahmad)       → Tab 2 Prompt & Tab 3 Video.
 * - Lainnya (Syarah, Ilham)            → baca saja.
 */
export interface AcademyActor {
  role: Role;
  division?: string | null;
}

const PARTICIPANT_DIVISIONS = ["affiliate"];
const CONTENT_DIVISIONS = ["editing"];

function inDivision(actor: AcademyActor, list: string[]): boolean {
  return list.includes((actor.division ?? "").trim().toLowerCase());
}

export function isAcademySuperAdmin(actor: AcademyActor): boolean {
  return actor.role === Role.SUPER_ADMIN;
}

export function canManageAcademyParticipants(actor: AcademyActor): boolean {
  return (
    isAcademySuperAdmin(actor) ||
    actor.role === Role.FINANCE_ADMIN ||
    inDivision(actor, PARTICIPANT_DIVISIONS)
  );
}

export function canManageAcademyContent(actor: AcademyActor): boolean {
  return (
    isAcademySuperAdmin(actor) ||
    actor.role === Role.OPS_ADMIN ||
    inDivision(actor, CONTENT_DIVISIONS)
  );
}

export function canDeleteAcademyParticipant(actor: AcademyActor): boolean {
  return isAcademySuperAdmin(actor);
}

export const ACADEMY_PROMPT_CATEGORIES = [
  "Bisnis & UMKM",
  "Konten & Promosi",
  "Data & Dokumen",
  "Kuliah & Riset",
] as const;

export const ACADEMY_DEFAULT_PROGRAM = "Workshop Publik Batch 1";
export const ACADEMY_DEFAULT_AMOUNT = 25000;
export const ACADEMY_LOGIN_URL = "https://karyakita-ai.vercel.app/ai-academy?akses=login";
export const ACADEMY_PUBLIC_URL = "https://karyakita-ai.vercel.app/ai-academy";

export const ACCESS_CODE_PATTERN = /^KK-AI-[A-Z0-9]{4}$/;
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

/** Kode acak KK-AI-XXXX tanpa karakter yang mirip (0/O, 1/I/L). Pakai crypto bila tersedia. */
export function generateAccessCode(): string {
  const bytes = new Uint8Array(4);
  globalThis.crypto.getRandomValues(bytes);
  let tail = "";
  for (const b of bytes) tail += CODE_ALPHABET[b % CODE_ALPHABET.length];
  return `KK-AI-${tail}`;
}

/** "kk ai 7q4m", "KKAI7Q4M", "kk-ai-7q4m" → "KK-AI-7Q4M". */
export function normalizeAccessCode(raw: string): string {
  const compact = raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const tail = compact.startsWith("KKAI") ? compact.slice(4) : compact;
  return `KK-AI-${tail}`;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Nomor WA bebas-format → format internasional 62… untuk wa.me. */
export function normalizeWaNumber(raw: string): string {
  let d = raw.replace(/\D/g, "");
  if (d.startsWith("0")) d = `62${d.slice(1)}`;
  else if (d.startsWith("8")) d = `62${d}`;
  return d;
}

export function accessCodeWaUrl(p: { fullName: string; whatsapp: string; accessCode: string }): string {
  const text = `Halo ${p.fullName}, pembayaran KaryaKita AI Academy Anda telah terverifikasi! Kode Akses Pribadi Anda: ${p.accessCode}. Masuk dan buka seluruh Video Rekaman & Prompt Pack di: ${ACADEMY_LOGIN_URL}`;
  return `https://wa.me/${normalizeWaNumber(p.whatsapp)}?text=${encodeURIComponent(text)}`;
}

/**
 * Ubah tautan YouTube (watch / youtu.be / shorts), Google Drive (/view) atau Vimeo
 * menjadi URL embed yang aman. Tautan lain yang sudah https dikembalikan apa adanya; selain itu null.
 */
export function toEmbedUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  const host = url.hostname.replace(/^(www|m)\./, "");
  if (host === "youtu.be") {
    const id = url.pathname.slice(1).split("/")[0];
    return id ? `https://www.youtube-nocookie.com/embed/${id}?rel=0` : null;
  }
  if (host === "youtube.com" || host === "youtube-nocookie.com") {
    const id =
      url.searchParams.get("v") || url.pathname.match(/^\/(?:embed|shorts|live)\/([\w-]+)/)?.[1];
    return id ? `https://www.youtube-nocookie.com/embed/${id}?rel=0` : null;
  }
  if (host === "drive.google.com") {
    const id = url.pathname.match(/\/file\/d\/([\w-]+)/)?.[1] || url.searchParams.get("id");
    return id ? `https://drive.google.com/file/d/${id}/preview` : null;
  }
  if (host === "vimeo.com") {
    const id = url.pathname.match(/^\/(\d+)/)?.[1];
    return id ? `https://player.vimeo.com/video/${id}` : null;
  }
  if (host === "player.vimeo.com") return url.toString();
  return url.toString();
}

/** Status tautan untuk pratinjau di tabel CMS. */
export function describeLink(raw: string | null | undefined): "kosong" | "embed" | "tautan" | "tidak valid" {
  if (!raw || !raw.trim()) return "kosong";
  const embed = toEmbedUrl(raw);
  if (!embed) return "tidak valid";
  return /youtube-nocookie\.com\/embed|drive\.google\.com\/file\/d\/.+\/preview|player\.vimeo\.com/.test(embed)
    ? "embed"
    : "tautan";
}
