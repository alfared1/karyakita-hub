import type { AcademyAccessLevel, AcademyParticipantStatus } from "@prisma/client";

export interface ParticipantItem {
  id: string;
  fullName: string;
  email: string;
  whatsapp: string;
  programName: string;
  amountPaid: number;
  accessCode: string;
  status: AcademyParticipantStatus;
  source: string;
  verifiedAt: string | null;
  createdAt: string;
  updatedAt: string;
  verifiedBy: { id: string; name: string } | null;
}

export interface PromptItem {
  id: string;
  title: string;
  category: string;
  summary: string;
  promptText: string;
  accessLevel: AcademyAccessLevel;
  isPublished: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface VideoItem {
  id: string;
  title: string;
  description: string;
  durationLabel: string;
  videoUrl: string;
  pdfModuleUrl: string | null;
  accessLevel: AcademyAccessLevel;
  isPublished: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface AcademyPermissions {
  manageParticipants: boolean;
  manageContent: boolean;
  deleteParticipants: boolean;
}

/** Paket resmi AI Academy (sumber: proposal bisnis 2026). */
export const ACADEMY_PROGRAMS = [
  { value: "Workshop Publik Batch 1", amount: 25000 },
  { value: "Executive AI Advisory (1-on-1)", amount: 750000 },
  { value: "In-House Corporate AI Training", amount: 1500000 },
] as const;

/** Kirim permintaan JSON ke API CMS; kembalikan data atau pesan error berbahasa Indonesia. */
export async function cmsRequest<T>(
  url: string,
  method: "POST" | "PATCH" | "DELETE",
  body?: unknown
): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  try {
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: data.error ?? "Permintaan gagal diproses." };
    return { ok: true, data: data as T };
  } catch {
    return { ok: false, error: "Gangguan koneksi ke server." };
  }
}
