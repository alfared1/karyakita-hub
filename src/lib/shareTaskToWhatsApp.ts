import type { TaskStatus } from "@prisma/client";
import { TASK_STATUS_META } from "@/lib/constants";
import { sprintTitle, taskSprintSlot } from "@/lib/sprint-week";

/**
 * Bagikan tugas ke Grup WhatsApp KaryaKita lewat tautan resmi wa.me/?text= (tanpa API berbayar).
 * Tautan di pesan menuju Papan Tugas Hub, sehingga hanya anggota tim yang login yang bisa membukanya.
 */
export interface ShareableTask {
  id: string;
  title: string;
  description?: string | null;
  status: TaskStatus;
  dueDate: string;
  assignScope: string;
  assignee: { name: string; fullName?: string | null } | null;
  sprint: { title: string };
  /** Opsional: model Task belum punya prioritas; baris Prioritas hanya tampil bila terisi. */
  priority?: "HIGH" | "MEDIUM" | "LOW" | null;
}

const PRIORITY_LABEL = { HIGH: "Tinggi", MEDIUM: "Sedang", LOW: "Rendah" } as const;
export const NOTE_MAX = 160;

const dueFormatter = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" });

/** Rute halaman tugas yang membuka detail tugas tertentu. */
export function taskHubPath(taskId: string) {
  return `/tugas?taskId=${encodeURIComponent(taskId)}`;
}

function shortNote(text: string | null | undefined): string | null {
  const clean = (text ?? "").replace(/\s+/g, " ").trim();
  if (!clean) return null;
  return clean.length > NOTE_MAX ? `${clean.slice(0, NOTE_MAX - 1).trimEnd()}…` : clean;
}

export function formatTaskWhatsAppMessage(task: ShareableTask, originUrl: string): string {
  const origin = originUrl.replace(/\/+$/, "");
  const owner =
    task.assignScope === "ALL_TEAM" || !task.assignee
      ? "Seluruh Tim (Semua Anggota)"
      : task.assignee.fullName?.trim() || task.assignee.name;
  const slot = taskSprintSlot(task);
  const week = slot ? sprintTitle(slot.year, slot.month0, slot.week) : task.sprint.title;
  const note = shortNote(task.description);

  const lines = [
    "*Update Tugas — KaryaKita Hub*",
    "",
    `*Tugas:* ${task.title.replace(/\s+/g, " ").trim()}`,
    `*Penanggung Jawab:* ${owner}`,
    `*Pekan Sprint:* ${week}`,
    `*Tenggat:* ${dueFormatter.format(new Date(task.dueDate))}`,
    ...(task.priority ? [`*Prioritas:* ${PRIORITY_LABEL[task.priority]}`] : []),
    `*Status:* ${TASK_STATUS_META[task.status]?.label ?? task.status}`,
    ...(note ? [`*Catatan:* ${note}`] : []),
    "",
    "Buka di KaryaKita Hub:",
    `${origin}${taskHubPath(task.id)}`,
  ];
  return lines.join("\n");
}

export function whatsAppShareUrl(message: string) {
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}

const currentOrigin = () => (typeof window === "undefined" ? "" : window.location.origin);

/** Buka WhatsApp (aplikasi di HP, WhatsApp Web di laptop); pengguna tinggal memilih Grup KaryaKita. */
export function openWhatsAppShare(task: ShareableTask, originUrl = currentOrigin()) {
  const url = whatsAppShareUrl(formatTaskWhatsAppMessage(task, originUrl));
  window.open(url, "_blank", "noopener,noreferrer");
  return url;
}

/** Salin teks yang sama ke clipboard. Mengembalikan true bila berhasil. */
export async function copyTaskShareText(task: ShareableTask, originUrl = currentOrigin()): Promise<boolean> {
  const text = formatTaskWhatsAppMessage(task, originUrl);
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // jatuh ke cara lama di bawah (mis. konteks tanpa izin clipboard)
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}
