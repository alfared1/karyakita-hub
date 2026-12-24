import { Role } from "@prisma/client";
import { z } from "zod";

/** Unit layanan KaryaKita untuk anggota tim (selain 7 Mitra Pendiri yang punya profil tetap). */
export const TEAM_UNITS = ["WebTech", "Design", "Assist & Data", "Media & Affiliate", "AI Academy", "Operasional"] as const;
export type TeamUnit = (typeof TEAM_UNITS)[number];

/** Akad Syirkah 'Abdan: porsi 60% dibagi tepat ke 7 Mitra Pendiri. */
export const CO_FOUNDER_QUOTA = 7;

export const TEAM_AUDIT_LABELS = {
  MEMBER_CREATED: "Anggota ditambahkan",
  MEMBER_UPDATED: "Data anggota diubah",
  MEMBER_DEACTIVATED: "Anggota dinonaktifkan",
  MEMBER_REACTIVATED: "Anggota diaktifkan kembali",
  GMAIL_UNBOUND: "Gmail dilepas dari slot",
} as const;

export type TeamAuditActionKey = keyof typeof TEAM_AUDIT_LABELS;

export interface TeamAuditDTO {
  id: string;
  action: TeamAuditActionKey;
  actorName: string;
  targetName: string;
  email: string | null;
  summary: string;
  createdAt: string;
}

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Maksimal ${max} karakter.`)
    .optional()
    .nullable()
    .transform((v) => (v ? v : null));

export const createMemberSchema = z.object({
  fullName: z.string().trim().min(3, "Nama lengkap minimal 3 karakter.").max(80, "Nama lengkap maksimal 80 karakter."),
  name: z
    .string()
    .trim()
    .min(2, "Nama panggilan minimal 2 karakter.")
    .max(24, "Nama panggilan maksimal 24 karakter.")
    .regex(/^[\p{L}][\p{L}' .-]*$/u, "Nama panggilan hanya boleh berisi huruf."),
  title: optionalText(80),
  unit: z.enum(TEAM_UNITS, { errorMap: () => ({ message: "Pilih unit layanan." }) }),
  role: z.nativeEnum(Role, { errorMap: () => ({ message: "Pilih peran akses." }) }),
  isCoFounder: z.boolean().default(false),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(120)
    .optional()
    .nullable()
    .transform((v) => (v ? v : null))
    .refine((v) => v === null || z.string().email().safeParse(v).success, "Alamat Gmail tidak valid."),
});
export type CreateMemberInput = z.infer<typeof createMemberSchema>;

export const updateMemberSchema = z
  .object({
    // undefined = tidak diubah; "" atau null = kosongkan.
    title: z.string().trim().max(80, "Jabatan maksimal 80 karakter.").nullable().optional(),
    unit: z.enum(TEAM_UNITS).nullable().optional(),
    role: z.nativeEnum(Role).optional(),
    division: z.string().trim().min(2).max(50).optional(),
    isActive: z.boolean().optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), "Tidak ada perubahan yang dikirim.");
export type UpdateMemberInput = z.infer<typeof updateMemberSchema>;
