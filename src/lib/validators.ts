import { z } from "zod";
import { FinanceStatus, FinanceType, LeadStage, Role, TaskStatus } from "@prisma/client";

const optionalUrlSchema = z
  .string()
  .trim()
  .refine(
    (val) => {
      if (!val) return true;
      try {
        const parsed = new URL(val);
        return parsed.protocol === "http:" || parsed.protocol === "https:";
      } catch {
        return false;
      }
    },
    { message: "Tautan harus berupa URL valid (diawali https:// atau http://)." }
  )
  .optional()
  .nullable();

/** Tanggal tenggat `YYYY-MM-DD` (boleh diikuti jam ISO) yang benar-benar ada di kalender. */
const dueDateSchema = z
  .string()
  .min(1, "Tenggat waktu wajib diisi.")
  .refine((v) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v);
    if (!m || Number(m[1]) < 2020 || Number(m[1]) > 2100) return false;
    const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
    return d.getUTCMonth() === Number(m[2]) - 1 && d.getUTCDate() === Number(m[3]) && !Number.isNaN(new Date(v).getTime());
  }, "Tenggat waktu tidak valid.");

const sprintWeekSchema = z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)], {
  errorMap: () => ({ message: "Pekan Sprint harus Pekan 1, 2, 3, atau 4." }),
});

const assignScopeSchema = z.enum(["INDIVIDUAL", "ALL_TEAM"], {
  errorMap: () => ({ message: "Cakupan penugasan tidak valid." }),
});

const requiredUrlSchema = z
  .string()
  .trim()
  .min(1, "Tautan bukti wajib diisi.")
  .refine(
    (val) => {
      try {
        const parsed = new URL(val);
        return parsed.protocol === "http:" || parsed.protocol === "https:";
      } catch {
        return false;
      }
    },
    { message: "Masukkan tautan URL yang valid (contoh: https://drive.google.com/...)." }
  );

export const createTaskSchema = z
  .object({
    sprintId: z.string().min(1).optional(),
    sprintWeek: sprintWeekSchema.optional(),
    assignScope: assignScopeSchema.default("INDIVIDUAL"),
    assigneeId: z.string().min(1, "Penanggung jawab wajib dipilih.").optional().nullable(),
    title: z.string().trim().min(3, "Judul tugas minimal 3 karakter.").max(140, "Judul terlalu panjang."),
    description: z.string().trim().min(3, "Deskripsi tugas minimal 3 karakter.").max(2000),
    status: z.nativeEnum(TaskStatus).default(TaskStatus.TODO),
    driveLink: optionalUrlSchema,
    dueDate: dueDateSchema,
  })
  .superRefine((data, ctx) => {
    if (!data.sprintId && !data.sprintWeek) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["sprintWeek"], message: "Pekan Sprint wajib dipilih." });
    }
    if (data.assignScope === "INDIVIDUAL" && !data.assigneeId) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["assigneeId"], message: "Penanggung jawab wajib dipilih." });
    }
    if ((data.status === TaskStatus.IN_REVIEW || data.status === TaskStatus.DONE) && !data.driveLink?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["driveLink"],
        message: "Link Google Drive wajib diisi sebelum status diubah ke Menunggu Cek atau Selesai.",
      });
    }
  });

export const updateTaskSchema = z
  .object({
    title: z.string().trim().min(3, "Judul minimal 3 karakter.").max(140).optional(),
    description: z.string().trim().min(3, "Deskripsi minimal 3 karakter.").max(2000).optional(),
    assigneeId: z.string().min(1).optional(),
    assignScope: assignScopeSchema.optional(),
    sprintWeek: sprintWeekSchema.optional(),
    status: z.nativeEnum(TaskStatus).optional(),
    driveLink: optionalUrlSchema,
    reviewNote: z.string().trim().max(1000).optional().nullable(),
    dueDate: dueDateSchema.optional(),
  })
  .superRefine((data, ctx) => {
    if ((data.status === TaskStatus.IN_REVIEW || data.status === TaskStatus.DONE) && !data.driveLink?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["driveLink"],
        message: "Link Google Drive wajib diisi sebelum status diubah ke Menunggu Cek atau Selesai.",
      });
    }
  });

export const createLeadSchema = z.object({
  businessName: z.string().trim().min(2, "Nama usaha minimal 2 karakter.").max(120),
  category: z.string().trim().min(2, "Kategori usaha wajib diisi.").max(80),
  contactChannel: z.string().trim().max(160).optional().nullable(),
  demoUrl: optionalUrlSchema,
  stage: z.nativeEnum(LeadStage).default(LeadStage.RISET),
  picId: z.string().min(1, "PIC wajib dipilih."),
  notes: z.string().trim().max(1500).optional().nullable(),
  nextFollowUp: z.string().optional().nullable(),
});

export const updateLeadSchema = createLeadSchema.partial();

export const createFinanceSchema = z.object({
  type: z.nativeEnum(FinanceType),
  amount: z.coerce
    .number({ invalid_type_error: "Nominal harus berupa angka." })
    .int("Nominal harus bilangan bulat Rupiah.")
    .positive("Nominal harus lebih dari Rp0.")
    .max(500_000_000, "Nominal melebihi batas transaksi tunggal."),
  description: z.string().trim().min(3, "Keterangan transaksi minimal 3 karakter.").max(300),
  proofUrl: requiredUrlSchema,
});

export const reviewFinanceSchema = z.object({
  status: z.enum([FinanceStatus.APPROVED, FinanceStatus.REJECTED]),
});

export const createMediaMetricSchema = z.object({
  sprintId: z.string().min(1, "Sprint wajib dipilih."),
  channel: z.enum(["Instagram", "TikTok", "Media Eksternal"], {
    errorMap: () => ({ message: "Pilih kanal media yang valid." }),
  }),
  title: z.string().trim().min(3, "Judul konten minimal 3 karakter.").max(160),
  url: optionalUrlSchema,
  viewsCount: z.coerce.number().int().min(0, "Jumlah tayangan tidak boleh negatif.").default(0),
  proofImageUrl: optionalUrlSchema,
  status: z.string().trim().min(2).max(40).default("Terbit"),
  note: z.string().trim().max(500).optional().nullable(),
});

export const updateSprintSchema = z.object({
  title: z.string().trim().min(3).max(80).optional(),
  isAcademicFreeze: z.boolean().optional(),
  monevNotes: z.string().trim().max(3000).optional().nullable(),
});

export const createSprintSchema = z.object({
  title: z.string().trim().min(3, "Nama sprint minimal 3 karakter.").max(80),
  startDate: z.string().min(1, "Tanggal mulai wajib diisi."),
  endDate: z.string().min(1, "Tanggal selesai wajib diisi."),
  isAcademicFreeze: z.boolean().default(false),
  monevNotes: z.string().trim().max(3000).optional().nullable(),
});

export const updateUserRoleSchema = z.object({
  role: z.nativeEnum(Role).optional(),
  division: z.string().trim().min(2).max(50).optional(),
  isActive: z.boolean().optional(),
});

export const claimOnboardingSchema = z.object({
  inviteCode: z.string().trim().min(1, "Kode Undangan Tim wajib diisi."),
  slotId: z.string().trim().min(1, "Pilih salah satu profil Co-Founder."),
});
