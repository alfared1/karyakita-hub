import "server-only";
import { FinanceStatus, FinanceType, LeadStage, TaskStatus } from "@prisma/client";
import {
  FINANCE_STATUS_META,
  FINANCE_TYPE_META,
  GRADUATION_CASH_TARGET_IDR,
  LEAD_STAGE_META,
  ROLE_META,
  TASK_STATUS_META,
} from "@/lib/constants";
import { AI_SCOPE_LABEL, type AiPresetId, type AiScope } from "@/lib/ai/protocol";
import { prisma } from "@/lib/prisma";
import { formatRupiah } from "@/lib/utils";

/**
 * Konteks baca-saja untuk model. Cakupannya mengikuti halaman Hub: semua Co-Founder aktif
 * memang bisa membuka halaman-halaman ini. Kontak klien, email, serta identitas dan kode
 * akses peserta Academy sengaja TIDAK dikirim ke penyedia AI.
 */

const TZ = "Asia/Jakarta";
const day = (d: Date) =>
  new Intl.DateTimeFormat("id-ID", { timeZone: TZ, day: "numeric", month: "short", year: "numeric" }).format(d);

/** Satu baris, tanpa tanda kurung sudut agar isi data tidak bisa menutup tag <data_hub>. */
const clean = (value: string | null | undefined, max = 160) => {
  const text = (value ?? "").replace(/[<>]/g, " ").replace(/\s+/g, " ").trim();
  return text.length > max ? `${text.slice(0, max)}…` : text;
};

const KEYWORDS: Record<AiScope, RegExp> = {
  tugas: /\b(tugas|kanban|sprint|tenggat|deadline|syura|rapat|notulen|progres|beban|menunggu cek|rhythm|check-?in|studio saat ini)/i,
  klien: /\b(prospek|klien|lead|crm|follow.?up|tindak ?lanjut|penawaran|proposal|deal|proyek)/i,
  keuangan: /\b(kas|keuangan|saldo|pemasukan|pengeluaran|transaksi|zakat|infaq|omzet|laba|bagi hasil)\b/i,
  monev: /\b(monev|media|performa|views|tayangan|rhythm|pulse|evaluasi)\b/i,
  academy: /\b(academy|peserta|workshop|prompt pack|webinar)\b/i,
};

const PRESET_SCOPES: Record<AiPresetId, AiScope[]> = {
  proposal: ["klien"],
  kontrak: [],
  copywriting: [],
  syura: ["tugas", "klien", "monev"],
};

export function resolveScopes(selected: AiScope[], presetId: AiPresetId | null, recentUserText: string): AiScope[] {
  const scopes = new Set<AiScope>([...selected, ...(presetId ? PRESET_SCOPES[presetId] : [])]);
  for (const key of Object.keys(KEYWORDS) as AiScope[]) {
    if (KEYWORDS[key].test(recentUserText)) scopes.add(key);
  }
  return (Object.keys(AI_SCOPE_LABEL) as AiScope[]).filter((s) => scopes.has(s));
}

const TASK_CAP = 80;
const LEAD_CAP = 60;

async function loadTasks(): Promise<string> {
  const [sprint, open] = await Promise.all([
    prisma.weeklySprint.findFirst({ where: { startDate: { lte: new Date() } }, orderBy: { startDate: "desc" }, select: { id: true, title: true } }),
    prisma.task.findMany({
      where: { deletedAt: null, status: { not: TaskStatus.DONE } },
      orderBy: { dueDate: "asc" },
      take: TASK_CAP + 1,
      select: {
        title: true,
        description: true,
        status: true,
        dueDate: true,
        reviewNote: true,
        assignee: { select: { name: true } },
        sprint: { select: { title: true } },
      },
    }),
  ]);
  const done = sprint
    ? await prisma.task.findMany({
        where: { deletedAt: null, status: TaskStatus.DONE, sprintId: sprint.id },
        orderBy: { updatedAt: "desc" },
        take: 40,
        select: { title: true, assignee: { select: { name: true } } },
      })
    : [];

  const dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: TZ });
  const today = dayKey.format(new Date());
  const rows = open.slice(0, TASK_CAP).map((t) => {
    const late = dayKey.format(t.dueDate) < today ? " | LEWAT TENGGAT" : "";
    const note = t.reviewNote ? ` | catatan cek: ${clean(t.reviewNote, 100)}` : "";
    return `- ${clean(t.title)} | ${TASK_STATUS_META[t.status].label} | PJ ${t.assignee ? clean(t.assignee.name) : "Seluruh Tim"} | tenggat ${day(t.dueDate)}${late} | ${clean(t.sprint.title)} | ${clean(t.description, 120)}${note}`;
  });
  return [
    `Tugas belum selesai (${open.length > TASK_CAP ? `${TASK_CAP} terdekat dari lebih banyak` : open.length}):`,
    ...(rows.length ? rows : ["- (tidak ada)"]),
    `Selesai pada sprint terbaru${sprint ? ` "${clean(sprint.title)}"` : ""} (${done.length === 40 ? "40 terbaru" : done.length}):`,
    ...(done.length ? done.map((t) => `- ${clean(t.title)} | ${t.assignee ? clean(t.assignee.name) : "Seluruh Tim"}`) : ["- (tidak ada)"]),
  ].join("\n");
}

async function loadLeads(): Promise<string> {
  const [counts, leads] = await Promise.all([
    prisma.clientLead.groupBy({ by: ["stage"], where: { deletedAt: null }, _count: true }),
    prisma.clientLead.findMany({
      where: { deletedAt: null, stage: { not: LeadStage.BATAL } },
      orderBy: { updatedAt: "desc" },
      take: LEAD_CAP,
      select: {
        businessName: true,
        category: true,
        stage: true,
        notes: true,
        demoUrl: true,
        nextFollowUp: true,
        pic: { select: { name: true } },
      },
    }),
  ]);
  return [
    `Jumlah per tahap: ${counts.map((c) => `${LEAD_STAGE_META[c.stage].label} ${c._count}`).join(", ") || "belum ada prospek"}`,
    ...leads.map(
      (l) =>
        `- ${clean(l.businessName)} (${clean(l.category, 60)}) | ${LEAD_STAGE_META[l.stage].label} | PIC ${clean(l.pic.name)} | tindak lanjut ${l.nextFollowUp ? day(l.nextFollowUp) : "belum dijadwalkan"} | demo ${l.demoUrl ? "ada" : "belum ada"} | ${clean(l.notes, 200) || "tanpa catatan"}`
    ),
  ].join("\n");
}

async function loadFinance(): Promise<string> {
  const [sums, recent] = await Promise.all([
    prisma.financeRecord.groupBy({ by: ["type"], where: { status: FinanceStatus.APPROVED }, _sum: { amount: true } }),
    prisma.financeRecord.findMany({
      orderBy: { createdAt: "desc" },
      take: 25,
      select: { type: true, amount: true, description: true, status: true, createdAt: true, createdBy: { select: { name: true } } },
    }),
  ]);
  const total = (type: FinanceType) => sums.find((s) => s.type === type)?._sum.amount ?? 0;
  const balance = total(FinanceType.INCOME) - total(FinanceType.EXPENSE) - total(FinanceType.ZAKAT_INFAQ);
  return [
    `Dari transaksi yang disetujui: pemasukan ${formatRupiah(total(FinanceType.INCOME))}, pengeluaran ${formatRupiah(total(FinanceType.EXPENSE))}, zakat/infaq ${formatRupiah(total(FinanceType.ZAKAT_INFAQ))}, saldo ${formatRupiah(balance)}. Target kas mandiri ${formatRupiah(GRADUATION_CASH_TARGET_IDR)}.`,
    `Transaksi terbaru (maks. 25):`,
    ...(recent.length
      ? recent.map(
          (r) =>
            `- ${day(r.createdAt)} | ${FINANCE_TYPE_META[r.type].label} ${formatRupiah(r.amount)} | ${FINANCE_STATUS_META[r.status].label} | ${clean(r.description)} | dicatat ${clean(r.createdBy.name)}`
        )
      : ["- (tidak ada)"]),
  ].join("\n");
}

async function loadMonev(): Promise<string> {
  const sprints = await prisma.weeklySprint.findMany({
    orderBy: { startDate: "desc" },
    take: 3,
    select: {
      title: true,
      monevNotes: true,
      mediaMetrics: {
        orderBy: { viewsCount: "desc" },
        take: 15,
        select: { channel: true, title: true, viewsCount: true, status: true },
      },
    },
  });
  return (
    sprints
      .map((s) =>
        [
          `${clean(s.title)} | catatan monev: ${clean(s.monevNotes, 600) || "belum ada"}`,
          ...s.mediaMetrics.map((m) => `- ${clean(m.channel)}: ${clean(m.title)} | ${m.viewsCount} tayangan | ${clean(m.status, 40)}`),
        ].join("\n")
      )
      .join("\n") || "(belum ada sprint)"
  );
}

async function loadAcademy(): Promise<string> {
  const [participants, prompts, videos] = await Promise.all([
    prisma.academyParticipant.groupBy({ by: ["programName", "status"], _count: true }),
    prisma.academyPrompt.count({ where: { isPublished: true } }),
    prisma.academyVideo.count({ where: { isPublished: true } }),
  ]);
  const label = { PENDING: "menunggu verifikasi", ACTIVE: "aktif", REVOKED: "dicabut" };
  return [
    `Peserta: ${participants.map((p) => `${clean(p.programName)} ${label[p.status]} ${p._count}`).join("; ") || "belum ada"}`,
    `Materi tayang: ${prompts} prompt, ${videos} video. Identitas peserta tidak disertakan demi privasi.`,
  ].join("\n");
}

const LOADERS: Record<AiScope, () => Promise<string>> = {
  tugas: loadTasks,
  klien: loadLeads,
  keuangan: loadFinance,
  monev: loadMonev,
  academy: loadAcademy,
};

export async function buildDataHub(
  user: { name: string; fullName: string; role: keyof typeof ROLE_META; division: string },
  scopes: AiScope[]
): Promise<{ text: string; loaded: AiScope[] }> {
  const [team, sprint, ...results] = await Promise.all([
    prisma.user.findMany({ where: { isActive: true }, orderBy: { createdAt: "asc" }, select: { name: true, fullName: true, division: true } }),
    prisma.weeklySprint.findFirst({ orderBy: { startDate: "desc" } }),
    ...scopes.map(async (scope) => {
      try {
        return { scope, text: await LOADERS[scope]() };
      } catch (err) {
        console.error(`[Asisten AI] Gagal memuat konteks ${scope}:`, err);
        return { scope, text: null };
      }
    }),
  ]);

  const loaded = results.filter((r) => r.text !== null).map((r) => r.scope);
  const missing = (Object.keys(AI_SCOPE_LABEL) as AiScope[]).filter((s) => !loaded.includes(s));
  const now = new Intl.DateTimeFormat("id-ID", { timeZone: TZ, dateStyle: "full", timeStyle: "short" }).format(new Date());

  const text = [
    "<data_hub>",
    `Waktu: ${now} WIB`,
    `Pengguna: ${clean(user.fullName)} (panggilan ${clean(user.name)}), ${ROLE_META[user.role].label}, divisi ${clean(user.division)}`,
    `Tim aktif: ${team.map((m) => `${clean(m.name)} (${clean(m.division)})`).join(", ")}`,
    sprint
      ? `Sprint terbaru: ${clean(sprint.title)}, ${day(sprint.startDate)} – ${day(sprint.endDate)}, Mode Ujian ${sprint.isAcademicFreeze ? "AKTIF" : "tidak aktif"}`
      : "Sprint terbaru: belum ada",
    ...results.map((r) =>
      r.text === null ? `\n## ${AI_SCOPE_LABEL[r.scope]}\n(gagal dimuat, jangan menebak isinya)` : `\n## ${AI_SCOPE_LABEL[r.scope]}\n${r.text}`
    ),
    missing.length ? `\nBelum dimuat: ${missing.map((s) => AI_SCOPE_LABEL[s]).join(", ")}` : "",
    "</data_hub>",
  ]
    .filter(Boolean)
    .join("\n");
  return { text, loaded };
}
