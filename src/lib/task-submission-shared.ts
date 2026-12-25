import { z } from "zod";

/**
 * Pengumpulan hasil kerja tugas (aman dipakai server & klien).
 * Lampiran disimpan sebagai path relatif agar sah di domain produksi maupun preview.
 */

export const TASK_ATTACH_MAX = 5;
export const TASK_LINK_MAX = 10;
export const TASK_NOTE_MAX = 5000;
export const TASK_REVIEW_MAX = 1000;
/** Batas berkas asli 5 MB; gambar dikompresi di browser. Badan permintaan Vercel maks. ±4,5 MB. */
export const TASK_ATTACH_MAX_ORIGINAL = 5 * 1024 * 1024;
export const TASK_ATTACH_MAX_UPLOAD = 4 * 1024 * 1024;
export const TASK_ATTACH_ACCEPT = "image/jpeg,image/png,image/webp,application/pdf";
export const TASK_ATTACH_MIME = ["image/jpeg", "image/png", "image/webp", "application/pdf"] as const;

export const TASK_ATTACH_RE = /^\/api\/tasks\/attachments\/([\w-]{10,64})$/;
export const taskAttachmentPath = (id: string) => `/api/tasks/attachments/${id}`;
export const attachmentIdFromUrl = (url: string) => url.match(TASK_ATTACH_RE)?.[1] ?? null;

export interface TaskAttachmentItem {
  id: string;
  url: string;
  name: string;
  mimeType: string;
  size: number;
}

export interface TaskLinkItem {
  id: string;
  label: string;
  url: string;
}

export const isPdf = (a: Pick<TaskAttachmentItem, "mimeType">) => a.mimeType === "application/pdf";

const HTTP_RE = /^https?:\/\/[^\s]+$/i;
export const isHttpUrl = (v: string | null | undefined) => {
  if (!v || !HTTP_RE.test(v.trim())) return false;
  try {
    const u = new URL(v.trim());
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
};

/** Label cerdas dari URL bila label dikosongkan. */
export function detectLinkLabel(url: string): string {
  let u: URL;
  try {
    u = new URL(url.trim());
  } catch {
    return "Tautan Hasil";
  }
  const host = u.hostname.replace(/^www\./, "").toLowerCase();
  const path = u.pathname.toLowerCase();
  if (host === "docs.google.com") {
    if (path.startsWith("/spreadsheets")) return "Google Sheets";
    if (path.startsWith("/document")) return "Google Docs";
    if (path.startsWith("/presentation")) return "Google Slides";
    if (path.startsWith("/forms")) return "Google Forms";
    return "Google Docs";
  }
  const map: Array<[RegExp, string]> = [
    [/(^|\.)canva\.(com|link)$/, "Canva"],
    [/(^|\.)figma\.com$/, "Figma"],
    [/^lookerstudio\.google\.com$|^datastudio\.google\.com$/, "Looker Studio"],
    [/^drive\.google\.com$/, "Google Drive"],
    [/^sheets\.google\.com$/, "Google Sheets"],
    [/^forms\.gle$/, "Google Forms"],
    [/^(maps\.app\.goo\.gl|maps\.google\.com)$/, "Google Maps"],
    [/(^|\.)github\.com$/, "GitHub"],
    [/(^|\.)vercel\.app$|(^|\.)vercel\.com$/, "Vercel"],
    [/(^|\.)capcut\.com$/, "CapCut"],
    [/(^|\.)instagram\.com$/, "Instagram"],
    [/(^|\.)tiktok\.com$/, "TikTok"],
    [/(^|\.)youtube\.com$|^youtu\.be$/, "YouTube"],
    [/(^|\.)notion\.(so|site)$/, "Notion"],
    [/(^|\.)linkedin\.com$/, "LinkedIn"],
    [/(^|\.)karyakita-ai\.vercel\.app$/, "Web KaryaKita"],
  ];
  for (const [re, label] of map) if (re.test(host)) return label;
  return host || "Tautan Hasil";
}

export const attachmentItemSchema = z.object({
  id: z.string().min(1).max(64),
  url: z.string().regex(TASK_ATTACH_RE, "Lampiran harus berupa unggahan Hub."),
  name: z.string().max(160).default("lampiran"),
  mimeType: z.enum(TASK_ATTACH_MIME),
  size: z.number().int().nonnegative(),
});

export const linkItemSchema = z.object({
  id: z.string().min(1).max(64),
  label: z.string().trim().max(60, "Label link maksimal 60 karakter.").default(""),
  url: z
    .string()
    .trim()
    .max(2000, "Link terlalu panjang.")
    .refine((v) => isHttpUrl(v), "Link hasil harus diawali http:// atau https://."),
});

/** Baca JSON kolom lama/baru dengan aman (null / bentuk rusak → []). */
export function readAttachments(v: unknown): TaskAttachmentItem[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((x): x is TaskAttachmentItem => !!x && typeof x === "object" && typeof (x as TaskAttachmentItem).url === "string" && TASK_ATTACH_RE.test((x as TaskAttachmentItem).url))
    .slice(0, TASK_ATTACH_MAX)
    .map((x) => ({ id: String(x.id), url: x.url, name: String(x.name ?? "lampiran"), mimeType: String(x.mimeType ?? "image/webp"), size: Number(x.size) || 0 }));
}

export function readLinks(v: unknown): TaskLinkItem[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((x): x is TaskLinkItem => !!x && typeof x === "object" && isHttpUrl((x as TaskLinkItem).url))
    .slice(0, TASK_LINK_MAX)
    .map((x) => ({ id: String(x.id), label: String(x.label ?? "").trim() || detectLinkLabel(x.url), url: x.url.trim() }));
}

/**
 * Daftar link yang ditampilkan: submissionLinks + driveLink lama (bila belum ada di daftar),
 * agar tugas lama tetap menampilkan bukti Drive-nya.
 */
export function mergedLinks(task: { driveLink?: string | null; submissionLinks?: unknown }): TaskLinkItem[] {
  const links = readLinks(task.submissionLinks);
  const drive = task.driveLink?.trim();
  if (drive && isHttpUrl(drive) && !links.some((l) => l.url === drive)) {
    return [{ id: "drive-legacy", label: detectLinkLabel(drive), url: drive }, ...links];
  }
  return links;
}

/** driveLink disinkronkan ke link pertama (utamakan Google Drive) agar fitur lama tetap jalan. */
export function primaryLink(links: TaskLinkItem[]): string | null {
  const drive = links.find((l) => /^https?:\/\/drive\.google\.com\//i.test(l.url));
  return (drive ?? links[0])?.url ?? null;
}

/** Bukti hasil yang sah untuk diajukan review: minimal 1 file/foto ATAU 1 link (catatan saja tidak cukup). */
export const hasEvidence = (driveLink: string | null | undefined, links: unknown[], attachments: unknown[]) =>
  isHttpUrl(driveLink) || links.length > 0 || attachments.length > 0;

/**
 * Lengkapi link yang ditempel tanpa skema ("www.canva.com/…", "canva.com/…") dengan https://.
 * Teks yang bukan alamat web dikembalikan apa adanya (validasi tetap menolaknya).
 */
export function normalizeLinkInput(raw: string): string {
  const v = raw.trim();
  if (!v || /^[a-z][a-z0-9+.-]*:/i.test(v)) return v;
  if (/^(www\.)?[a-z0-9-]+(\.[a-z0-9-]+)+([/?#:].*)?$/i.test(v)) return `https://${v}`;
  return v;
}

export const LINK_DRAFT_INVALID = "Link belum valid. Tempel alamat lengkap, mis. https://www.canva.com/design/…";

/**
 * Link yang masih diketik di kolom URL (belum ditekan "Tambah Link") ikut dikumpulkan saat menyimpan,
 * agar tidak hilang diam-diam. Kolom kosong → daftar tetap; isi tidak valid → error.
 */
export function commitLinkDraft(
  links: TaskLinkItem[],
  draft: { label: string; url: string },
  newId: () => string
): { links: TaskLinkItem[]; error: string | null; added: boolean } {
  const url = normalizeLinkInput(draft.url);
  if (!url) return { links, error: null, added: false };
  if (!isHttpUrl(url)) return { links, error: LINK_DRAFT_INVALID, added: false };
  if (links.some((l) => l.url === url)) return { links, error: null, added: false };
  if (links.length >= TASK_LINK_MAX) return { links, error: `Maksimal ${TASK_LINK_MAX} link hasil.`, added: false };
  return {
    links: [...links, { id: newId(), label: draft.label.trim().slice(0, 60) || detectLinkLabel(url), url }],
    error: null,
    added: true,
  };
}

/** Hasil kerja yang sah untuk diajukan: catatan hasil, ATAU bukti (file / link / link Drive). */
export const hasResult = (note: string | null | undefined, driveLink: string | null | undefined, links: unknown[], attachments: unknown[]) =>
  !!note?.trim() || hasEvidence(driveLink, links, attachments);

export const EVIDENCE_REQUIRED =
  "Lampirkan minimal 1 bukti hasil kerja: unggah file/foto ATAU sertakan link, sebelum mengajukan ke Menunggu Review atau Selesai.";

const WIB_TIME = new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Jakarta" });
const WIB_DATE = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" });

/** "21.40 WIB" */
export const wibTime = (iso: string) => `${WIB_TIME.format(new Date(iso)).replace(":", ".")} WIB`;
/** "25 Des 2026, 21.40 WIB" */
export const wibDateTime = (iso: string) => `${WIB_DATE.format(new Date(iso))}, ${wibTime(iso)}`;

export const formatBytes = (n: number) => (n >= 1024 * 1024 ? `${(n / (1024 * 1024)).toFixed(1).replace(".", ",")} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
