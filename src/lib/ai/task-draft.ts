/**
 * Draf Tugas dari Asisten AI (Human-in-the-Loop). Aman diimpor dari klien & server.
 * Model menulis blok <draf_tugas>{JSON}</draf_tugas>; klien memparse dengan aman (JSON + zod),
 * menampilkan Kartu Pratinjau, dan baru menyimpan setelah pengguna menekan tombol.
 */
import { z } from "zod";
import { getSprintWeekFromDate, parseYmd, todayParts, toYmd, type SprintWeek } from "@/lib/sprint-week";
import { TASK_DESC_MAX } from "@/lib/validators";

export const TASK_DRAFT_MAX_PER_ANSWER = 5;

export interface AiTaskDraft {
  title: string;
  description: string;
  isAllTeam: boolean;
  assigneeId: string | null;
  assigneeName: string | null;
  dueDate: string;
  sprintWeek: SprintWeek;
}

const ymd = /^\d{4}-\d{2}-\d{2}$/;

const rawDraftSchema = z.object({
  title: z.string().trim().min(3).max(140),
  description: z.string().trim().min(1).max(TASK_DESC_MAX),
  isAllTeam: z.boolean().optional().default(false),
  assigneeId: z.string().trim().max(64).nullable().optional(),
  assigneeName: z.string().trim().max(120).nullable().optional(),
  dueDate: z.string().trim().optional().nullable(),
  sprintWeek: z.number().int().min(1).max(4).optional().nullable(),
});

/** Tenggat bawaan: hari ini (WIB) + 3 hari. */
export function defaultDraftDue() {
  const t = todayParts();
  const d = new Date(Date.UTC(t.year, t.month0, t.day + 3));
  return toYmd(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

function normalize(input: unknown): AiTaskDraft | null {
  const parsed = rawDraftSchema.safeParse(input);
  if (!parsed.success) return null;
  const v = parsed.data;
  const due = v.dueDate && ymd.test(v.dueDate) && parseYmd(v.dueDate) ? v.dueDate : defaultDraftDue();
  const week = (v.sprintWeek as SprintWeek | null | undefined) ?? getSprintWeekFromDate(due);
  const allTeam = Boolean(v.isAllTeam);
  return {
    title: v.title,
    description: v.description,
    isAllTeam: allTeam,
    assigneeId: allTeam ? null : v.assigneeId || null,
    assigneeName: allTeam ? null : v.assigneeName || null,
    dueDate: due,
    sprintWeek: week,
  };
}

function parseBlock(body: string): AiTaskDraft | null {
  const json = body
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();
  if (!json.startsWith("{") || json.length > 20_000) return null;
  try {
    return normalize(JSON.parse(json));
  } catch {
    return null;
  }
}

const BLOCK = /<draf_tugas>([\s\S]*?)<\/draf_tugas>/gi;
const OPEN = "<draf_tugas";

export interface ExtractedDrafts {
  /** Teks jawaban tanpa blok draf. */
  text: string;
  drafts: AiTaskDraft[];
  /** Blok yang tidak bisa dibaca (JSON rusak / isian tidak valid). */
  invalid: number;
  /** Sedang streaming dan blok draf belum selesai ditulis. */
  pending: boolean;
}

export function extractTaskDrafts(raw: string, streaming = false): ExtractedDrafts {
  if (!raw.toLowerCase().includes(OPEN) && !(streaming && /<[a-z_]*$/i.test(raw))) {
    return { text: raw, drafts: [], invalid: 0, pending: false };
  }
  const drafts: AiTaskDraft[] = [];
  let invalid = 0;
  let text = raw.replace(BLOCK, (_m, body: string) => {
    if (drafts.length >= TASK_DRAFT_MAX_PER_ANSWER) return "";
    const d = parseBlock(body);
    if (d) drafts.push(d);
    else invalid += 1;
    return "";
  });
  let pending = false;
  const openAt = text.toLowerCase().indexOf(OPEN);
  if (openAt !== -1) {
    // Blok belum ditutup: sembunyikan sisanya (saat streaming) atau anggap rusak (jawaban selesai).
    text = text.slice(0, openAt);
    if (streaming) pending = true;
    else invalid += 1;
  } else if (streaming) {
    // Potongan tag yang baru tiba sebagian, mis. "<draf_tu".
    const at = text.lastIndexOf("<");
    if (at !== -1 && OPEN.startsWith(text.slice(at).toLowerCase())) text = text.slice(0, at);
  }
  return { text: text.replace(/\n{3,}/g, "\n\n").trim(), drafts, invalid, pending };
}

/** Kunci stabil untuk menandai draf yang sudah disimpan (bertahan setelah muat ulang). */
export function draftKey(d: AiTaskDraft) {
  const s = JSON.stringify([d.title, d.description, d.isAllTeam, d.assigneeId, d.assigneeName, d.dueDate, d.sprintWeek]);
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return `kk-ai-task-saved:${(h >>> 0).toString(36)}`;
}
