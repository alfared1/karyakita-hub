/**
 * Navigasi terstruktur dari AI Asisten (aman diimpor klien & server).
 * Model menulis blok <navigasi>{"href":"/studio-data","label":"Buka Studio Data","auto":true}</navigasi>;
 * klien memvalidasi href terhadap katalog rute resmi + RBAC lalu menampilkan tombol 1-klik
 * atau langsung berpindah halaman (auto = perintah navigasi eksplisit dari pengguna).
 */
import { z } from "zod";
import { canOpenPage, findNavRoute, navCatalogFor, restrictedNote, type CommandViewer, type NavRoute } from "@/config/command-registry";

const OPEN = "<navigasi>";
const BLOCK = /<navigasi>([\s\S]*?)<\/navigasi>/gi;
export const NAV_MAX_PER_ANSWER = 3;

const rawSchema = z.object({
  href: z.string().trim().min(1).max(120),
  label: z.string().trim().max(60).optional(),
  auto: z.boolean().optional().default(false),
});

export type NavAction =
  | { ok: true; route: NavRoute; label: string; auto: boolean }
  | { ok: false; reason: "forbidden"; route: NavRoute; message: string }
  | { ok: false; reason: "unknown"; href: string; message: string };

export interface ExtractedNav {
  text: string;
  actions: NavAction[];
  pending: boolean;
}

function parseBlock(body: string, viewer: CommandViewer): NavAction | null {
  let raw: unknown;
  try {
    raw = JSON.parse(body.trim().replace(/^```(?:json)?|```$/g, "").trim());
  } catch {
    return null;
  }
  const parsed = rawSchema.safeParse(raw);
  if (!parsed.success) return null;
  const route = findNavRoute(parsed.data.href);
  if (!route) return { ok: false, reason: "unknown", href: parsed.data.href, message: "Halaman yang disarankan tidak dikenal di KaryaKita Hub." };
  if (!canOpenPage(route.page, viewer)) return { ok: false, reason: "forbidden", route, message: restrictedNote(route.page) };
  const label = parsed.data.label && parsed.data.label.length >= 3 ? parsed.data.label : `Buka ${route.title}`;
  return { ok: true, route, label, auto: parsed.data.auto };
}

/** Pisahkan blok navigasi dari teks jawaban; blok yang belum selesai (streaming) disembunyikan. */
export function extractNavActions(raw: string, viewer: CommandViewer, streaming = false): ExtractedNav {
  const lower = raw.toLowerCase();
  if (!lower.includes(OPEN) && !(streaming && /<[a-z_]*$/i.test(raw))) return { text: raw, actions: [], pending: false };
  const actions: NavAction[] = [];
  let text = raw.replace(BLOCK, (_m, body: string) => {
    if (actions.length >= NAV_MAX_PER_ANSWER) return "";
    const a = parseBlock(body, viewer);
    if (a) actions.push(a);
    return "";
  });
  let pending = false;
  const openAt = text.toLowerCase().indexOf(OPEN);
  if (openAt !== -1) {
    text = text.slice(0, openAt);
    pending = streaming;
  } else if (streaming) {
    const at = text.lastIndexOf("<");
    if (at !== -1 && OPEN.startsWith(text.slice(at).toLowerCase())) text = text.slice(0, at);
  }
  return { text: text.replace(/\n{3,}/g, "\n\n").trim(), actions, pending };
}

/** Bagian system prompt: katalog rute resmi sesuai peran pengguna + aturan blok <navigasi>. */
export function navPromptFor(viewer: CommandViewer): string {
  const { allowed, restricted } = navCatalogFor(viewer);
  const list = allowed.map((r) => `- ${r.href} — ${r.title}`).join("\n");
  const blocked = restricted.length ? `\nHalaman terbatas untuk peran pengguna ini (jangan arahkan; jelaskan sopan bahwa aksesnya terbatas): ${[...new Set(restricted.map((r) => r.page.title))].join(", ")}.` : "";
  return `# Navigasi Halaman Hub
Kamu bisa mengarahkan pengguna ke halaman KaryaKita Hub dengan menulis blok berikut (satu baris JSON valid):
<navigasi>{"href":"/studio-data","label":"Buka Studio Data","auto":false}</navigasi>
Rute resmi yang boleh dipakai (href harus persis salah satu ini):
${list}${blocked}
Aturan:
- "auto": true HANYA bila pengguna memberi perintah pindah halaman yang eksplisit (mis. "arahkan saya ke…", "buka halaman…", "bawa saya ke…"). Tulis satu kalimat konfirmasi singkat lalu satu blok saja.
- Bila pengguna bertanya di mana/cara melakukan sesuatu, jawab ringkas lalu sertakan blok dengan "auto": false agar muncul tombol 1-klik.
- label maks. 40 karakter, diawali kata kerja (mis. "Buka Laporan Keuangan"). Maksimal 3 blok per jawaban; jangan menulis URL mentah.`;
}
