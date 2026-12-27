import "server-only";
import { Prisma, Role, type ProfitShareStatus } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getActiveSession, unauthorizedResponse, forbiddenResponse } from "@/lib/rbac";
import { json, nextCode, withCodeRetry } from "@/lib/finance-server";
import { dateFromInput, toYmd } from "@/lib/finance-ledger";
import { proofPath } from "@/lib/finance-proof";
import { verifierRoleLabel } from "@/lib/finance-proof-shared";
import {
  calculateSyirkah,
  DEFAULT_SYIRKAH_CONFIG,
  MAX_IDR,
  SERVICE_UNITS,
  STUDIO_CASH_TARGET_IDR,
  validateConfig,
  type SyirkahConfigValues,
  type SyirkahInput,
  type SyirkahResult,
} from "@/lib/syirkahCalculator";

export { json };

/* ───────────────────────── Akses ───────────────────────── */

export const SYIRKAH_MAKER_ROLES: Role[] = [Role.SUPER_ADMIN, Role.FINANCE_ADMIN];
export const canMakeSyirkah = (role: Role | string) => SYIRKAH_MAKER_ROLES.includes(role as Role);
export const canApproveSyirkah = (role: Role | string) => role === Role.SUPER_ADMIN;

export interface SyirkahUser {
  id: string;
  name: string;
  fullName: string;
  role: Role;
  isCoFounder: boolean;
}

/** Halaman Bagi Hasil terbuka untuk 7 Co-Founder serta CEO & CFO. */
export const canViewSyirkah = (u: { role: Role | string; isCoFounder: boolean }) => u.isCoFounder || canMakeSyirkah(u.role);

export async function loadSyirkahUser(id: string): Promise<SyirkahUser | null> {
  const u = await prisma.user.findFirst({ where: { id, isActive: true }, select: { id: true, name: true, fullName: true, role: true, isCoFounder: true } });
  return u ?? null;
}

type Guard = { ok: true; user: SyirkahUser } | { ok: false; response: Response };
export async function guardSyirkah(level: "view" | "make" | "approve" = "view"): Promise<Guard> {
  const session = await getActiveSession();
  if (!session?.user?.id) return { ok: false, response: unauthorizedResponse() };
  const user = await loadSyirkahUser(session.user.id);
  if (!user) return { ok: false, response: unauthorizedResponse() };
  if (!canViewSyirkah(user)) return { ok: false, response: forbiddenResponse("Bagi Hasil Syirkah khusus 7 Co-Founder KaryaKita.") };
  if (level === "make" && !canMakeSyirkah(user.role)) return { ok: false, response: forbiddenResponse("Hanya CFO & CEO yang dapat menyimpan atau mengubah perhitungan bagi hasil.") };
  if (level === "approve" && !canApproveSyirkah(user.role)) return { ok: false, response: forbiddenResponse("Hanya CEO (Super Admin) yang dapat menyetujui, mengunci, atau membuka kembali perhitungan.") };
  return { ok: true, user };
}

/* ───────────────────────── Konfigurasi ───────────────────────── */

const CONFIG_ID = "default";

export async function getSyirkahConfig(): Promise<SyirkahConfigValues & { updatedAt: string | null; updatedByName: string | null }> {
  const row = await prisma.syirkahConfig.findUnique({ where: { id: CONFIG_ID } });
  if (!row) return { ...DEFAULT_SYIRKAH_CONFIG, updatedAt: null, updatedByName: null };
  const by = row.updatedById ? await prisma.user.findUnique({ where: { id: row.updatedById }, select: { fullName: true, name: true } }) : null;
  return {
    executorPct: row.executorPct,
    closerPct: row.closerPct,
    cofounderPoolPct: row.cofounderPoolPct,
    zakatPct: row.zakatPct,
    studioReservePct: row.studioReservePct,
    recurringCloserPct: row.recurringCloserPct,
    recurringCloserMonths: row.recurringCloserMonths,
    poolDistributionMode: row.poolDistributionMode,
    updatedAt: row.updatedAt.toISOString(),
    updatedByName: by ? by.fullName || by.name : null,
  };
}

const pct = z.number().finite().min(0).max(100);
export const configSchema = z.object({
  executorPct: pct,
  closerPct: pct,
  cofounderPoolPct: pct,
  zakatPct: pct,
  studioReservePct: pct,
  recurringCloserPct: pct,
  recurringCloserMonths: z.number().int().min(1).max(60),
  poolDistributionMode: z.enum(["NON_PARTICIPANTS", "ALL_ACTIVE_FOUNDERS"]),
});

export async function saveSyirkahConfig(user: SyirkahUser, input: SyirkahConfigValues) {
  const err = validateConfig(input);
  if (err) return { ok: false as const, error: err };
  await prisma.syirkahConfig.upsert({ where: { id: CONFIG_ID }, create: { id: CONFIG_ID, ...input, updatedById: user.id }, update: { ...input, updatedById: user.id } });
  return { ok: true as const, config: await getSyirkahConfig() };
}

const snapshotOf = (c: SyirkahConfigValues): SyirkahConfigValues => ({
  executorPct: c.executorPct,
  closerPct: c.closerPct,
  cofounderPoolPct: c.cofounderPoolPct,
  zakatPct: c.zakatPct,
  studioReservePct: c.studioReservePct,
  recurringCloserPct: c.recurringCloserPct,
  recurringCloserMonths: c.recurringCloserMonths,
  poolDistributionMode: c.poolDistributionMode,
});

/* ───────────────────────── Co-Founder ───────────────────────── */

export interface FounderDTO {
  id: string;
  name: string;
  fullName: string;
  avatarColor: string;
  unit: string | null;
  title: string | null;
}

export async function listFounders(): Promise<FounderDTO[]> {
  return prisma.user.findMany({
    where: { isCoFounder: true, isActive: true },
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true, fullName: true, avatarColor: true, unit: true, title: true },
  });
}

/* ───────────────────────── Masukan record ───────────────────────── */

const idStr = z.string().trim().regex(/^[A-Za-z0-9_-]{6,40}$/, "ID tidak valid.");
const idr = z.number().int("Nominal harus bilangan bulat Rupiah.").min(0, "Nominal tidak boleh negatif.").max(MAX_IDR, "Nominal melebihi batas.");
const weight = z.object({ userId: idStr, weightPct: z.number().finite().gt(0).max(100) });
const unit = z.enum(SERVICE_UNITS);

export const recordInputSchema = z
  .object({
    title: z.string().trim().min(3, "Judul proyek minimal 3 karakter.").max(140),
    clientName: z.string().trim().min(2, "Nama klien wajib diisi.").max(140),
    projectType: z.enum(["SINGLE", "BUNDLING", "RECURRING_SETUP", "RECURRING_MONTHLY"]),
    paymentStage: z.enum(["DP_50", "FINAL_SETTLEMENT", "FULL_PAID"]),
    grossRevenue: idr,
    atCostExpense: idr,
    isOrganicClient: z.boolean().default(false),
    recurringMonthNumber: z.number().int().min(1).max(600).nullable().optional(),
    serviceUnit: unit.nullable().optional(),
    executors: z.array(weight).max(7).optional(),
    lineItems: z
      .array(z.object({ serviceUnit: unit, grossAfterDiscount: idr, atCostAmount: idr, executors: z.array(weight).min(1).max(7) }))
      .max(SERVICE_UNITS.length)
      .optional(),
    closers: z.array(weight).max(7).optional(),
    inactive: z.array(z.object({ userId: idStr, reason: z.string().trim().min(3, "Alasan Non-Aktif wajib diisi.").max(240) })).max(7).default([]),
    handoverNotes: z.string().trim().max(2000).nullable().optional(),
    payoutReleased: z.boolean().default(false),
    linkedBookkeepingIds: z.array(idStr).max(20).default([]),
  })
  .strict();
export type RecordInput = z.infer<typeof recordInputSchema>;

export class SyirkahError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/** Hitung di server dari masukan + daftar Co-Founder DB + rasio beku. Klien tidak pernah mengirim nominal alokasi. */
export async function computeFromInput(input: RecordInput, config: SyirkahConfigValues, founders?: FounderDTO[]): Promise<SyirkahResult> {
  const list = founders ?? (await listFounders());
  const inactive = new Map(input.inactive.map((i) => [i.userId, i.reason]));
  for (const id of inactive.keys()) if (!list.some((f) => f.id === id)) throw new SyirkahError(400, "Status Non-Aktif hanya untuk Co-Founder.");
  const calcInput: SyirkahInput = {
    projectType: input.projectType,
    paymentStage: input.paymentStage,
    grossRevenue: input.grossRevenue,
    atCostExpense: input.atCostExpense,
    isOrganicClient: input.isOrganicClient,
    recurringMonthNumber: input.recurringMonthNumber ?? null,
    serviceUnit: input.serviceUnit ?? null,
    executors: input.executors ?? [],
    lineItems: input.lineItems ?? [],
    closers: input.closers ?? [],
    founders: list.map((f) => ({ userId: f.id, name: f.name, active: !inactive.has(f.id), inactiveReason: inactive.get(f.id) ?? null })),
    handoverNotes: input.handoverNotes ?? null,
    payoutReleased: input.payoutReleased,
  };
  const r = calculateSyirkah(calcInput, config);
  if (!r.ok) throw new SyirkahError(400, r.error);
  return r;
}

/** Transaksi masuk Pembukuan yang ditautkan: harus PEMASUKAN aktif dan belum dipakai record lain. */
async function checkLinked(ids: string[], excludeRecordId: string | null, gross: number) {
  if (!ids.length) return;
  const uniq = [...new Set(ids)];
  if (uniq.length !== ids.length) throw new SyirkahError(400, "Transaksi Pembukuan tercantum lebih dari sekali.");
  const txns = await prisma.financeTransaction.findMany({ where: { id: { in: uniq } }, select: { id: true, type: true, status: true, deletedAt: true, archivedAt: true, amountIdr: true, transactionCode: true } });
  if (txns.length !== uniq.length) throw new SyirkahError(400, "Sebagian transaksi Pembukuan tidak ditemukan.");
  for (const t of txns) {
    if (t.type !== "PEMASUKAN") throw new SyirkahError(400, `${t.transactionCode} bukan transaksi pemasukan.`);
    if (t.deletedAt || t.archivedAt || t.status === "DIBATALKAN") throw new SyirkahError(400, `${t.transactionCode} tidak aktif (dibatalkan/diarsipkan/di Sampah).`);
  }
  const used = await linkedTxnUsage(excludeRecordId);
  const clash = uniq.find((id) => used.has(id));
  if (clash) throw new SyirkahError(409, `${txns.find((t) => t.id === clash)!.transactionCode} sudah dipakai perhitungan bagi hasil lain.`);
  const sum = txns.reduce((a, t) => a + t.amountIdr, 0);
  if (sum !== gross) throw new SyirkahError(400, `Omzet harus sama dengan total kas masuk yang ditautkan (Rp${sum.toLocaleString("id-ID")}).`);
}

/** Peta id transaksi → id record yang sudah menautkannya (record aktif saja). */
async function linkedTxnUsage(excludeRecordId: string | null): Promise<Map<string, string>> {
  const rows = await prisma.profitShareRecord.findMany({ where: { deletedAt: null, ...(excludeRecordId ? { id: { not: excludeRecordId } } : {}) }, select: { id: true, linkedBookkeepingIds: true } });
  const map = new Map<string, string>();
  for (const r of rows) for (const id of asIdList(r.linkedBookkeepingIds)) map.set(id, r.id);
  return map;
}
const asIdList = (v: Prisma.JsonValue | null): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

/** Kas masuk Pembukuan yang bisa ditarik ke form (khusus Maker). */
export async function listIncomeCandidates(excludeRecordId: string | null) {
  const [txns, used] = await Promise.all([
    prisma.financeTransaction.findMany({
      where: { type: "PEMASUKAN", deletedAt: null, archivedAt: null, status: { not: "DIBATALKAN" } },
      orderBy: { date: "desc" },
      take: 200,
      select: { id: true, transactionCode: true, date: true, description: true, counterparty: true, amountIdr: true, status: true, category: true },
    }),
    linkedTxnUsage(excludeRecordId),
  ]);
  return txns.map((t) => ({ ...t, date: toYmd(t.date), usedByRecordId: used.get(t.id) ?? null }));
}

/* ───────────────────────── Riwayat & DTO ───────────────────────── */

interface HistoryEntry {
  at: string;
  byId: string;
  byName: string;
  action: string;
  note?: string | null;
}
const historyOf = (v: Prisma.JsonValue): HistoryEntry[] => (Array.isArray(v) ? (v as unknown as HistoryEntry[]) : []);
const entry = (user: SyirkahUser, action: string, note?: string | null): HistoryEntry => ({ at: new Date().toISOString(), byId: user.id, byName: user.fullName || user.name, action, note: note ?? null });

const RECORD_INCLUDE = {
  lineItems: { orderBy: { order: "asc" } },
  allocations: { orderBy: { order: "asc" }, include: { user: { select: { name: true, fullName: true, avatarColor: true } } } },
  createdBy: { select: { name: true, fullName: true } },
  submittedBy: { select: { name: true, fullName: true } },
  approvedBy: { select: { name: true, fullName: true } },
} satisfies Prisma.ProfitShareRecordInclude;
type RecordRow = Prisma.ProfitShareRecordGetPayload<{ include: typeof RECORD_INCLUDE }>;

const iso = (d: Date | null) => (d ? d.toISOString() : null);
const nm = (u: { name: string; fullName: string } | null) => (u ? u.fullName || u.name : null);

export function serializeRecord(r: RecordRow, viewer: SyirkahUser) {
  const maker = canMakeSyirkah(viewer.role);
  return {
    id: r.id,
    title: r.title,
    clientName: r.clientName,
    projectType: r.projectType,
    paymentStage: r.paymentStage,
    grossRevenue: r.grossRevenue,
    atCostExpense: r.atCostExpense,
    netProfit: r.netProfit,
    isOrganicClient: r.isOrganicClient,
    recurringMonthNumber: r.recurringMonthNumber,
    config: r.configSnapshotJson as unknown as SyirkahConfigValues,
    input: maker ? (r.inputJson as unknown as RecordInput) : null,
    status: r.status,
    payoutReleased: r.payoutReleased,
    handoverNotes: r.handoverNotes,
    revisionNote: r.revisionNote,
    linkedBookkeepingIds: maker ? asIdList(r.linkedBookkeepingIds) : [],
    createdByName: nm(r.createdBy),
    createdById: r.createdById,
    submittedByName: nm(r.submittedBy),
    submittedById: r.submittedById,
    submittedAt: iso(r.submittedAt),
    approvedByName: nm(r.approvedBy),
    approvedAt: iso(r.approvedAt),
    disbursedAt: iso(r.disbursedAt),
    deletedAt: iso(r.deletedAt),
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
    history: historyOf(r.historyJson),
    lineItems: r.lineItems.map((l) => ({ serviceUnit: l.serviceUnit, grossAfterDiscount: l.grossAfterDiscount, atCostAmount: l.atCostAmount, netAmount: l.netAmount })),
    allocations: r.allocations.map((a) => ({
      id: a.id,
      recipientType: a.recipientType,
      userId: a.userId,
      name: a.user ? a.user.name : a.recipientType === "ZAKAT" ? "Zakat" : "Kas Studio",
      fullName: a.user ? a.user.fullName : null,
      avatarColor: a.user?.avatarColor ?? null,
      roleCategory: a.roleCategory,
      serviceUnit: a.serviceUnit,
      weightPct: a.weightPct,
      effectivePct: a.effectivePct,
      amountIdr: a.amountIdr,
      isActiveSyirkah: a.isActiveSyirkah,
      inactiveReason: a.inactiveReason,
      note: a.note,
      held: a.held,
      paidAt: iso(a.paidAt),
      // Bukti transfer hanya untuk penerima sendiri dan CEO/CFO.
      transferProofUrl: maker || (a.userId && a.userId === viewer.id) ? a.transferProofUrl : null,
      ledgerPosted: !!a.ledgerTxnId,
    })),
  };
}
export type ProfitShareDTO = ReturnType<typeof serializeRecord>;

/** Co-Founder non-Maker hanya melihat proyek yang sudah dikunci/dicairkan. */
const visibleWhere = (viewer: SyirkahUser, opts: { trash?: boolean } = {}): Prisma.ProfitShareRecordWhereInput =>
  canMakeSyirkah(viewer.role)
    ? { deletedAt: opts.trash ? { not: null } : null }
    : { deletedAt: null, status: { in: ["APPROVED_LOCKED", "DISBURSED"] } };

export async function listRecords(viewer: SyirkahUser, opts: { trash?: boolean } = {}) {
  const rows = await prisma.profitShareRecord.findMany({ where: visibleWhere(viewer, opts), orderBy: { createdAt: "desc" }, take: 500, include: RECORD_INCLUDE });
  return rows.map((r) => serializeRecord(r, viewer));
}

export async function getRecord(viewer: SyirkahUser, id: string) {
  const row = await prisma.profitShareRecord.findFirst({ where: { id, ...(canMakeSyirkah(viewer.role) ? {} : visibleWhere(viewer)) }, include: RECORD_INCLUDE });
  return row ? serializeRecord(row, viewer) : null;
}

/* ───────────────────────── KPI & Slip ───────────────────────── */

export async function buildSummary(viewer: SyirkahUser) {
  const done: ProfitShareStatus[] = ["APPROVED_LOCKED", "DISBURSED"];
  const [records, allocs, mine] = await Promise.all([
    prisma.profitShareRecord.aggregate({ where: { deletedAt: null, status: { in: done } }, _sum: { netProfit: true }, _count: { _all: true } }),
    prisma.profitShareAllocation.groupBy({ by: ["roleCategory"], where: { record: { deletedAt: null, status: { in: done } } }, _sum: { amountIdr: true } }),
    prisma.profitShareAllocation.findMany({ where: { userId: viewer.id, amountIdr: { gt: 0 }, record: { deletedAt: null, status: { in: done } } }, select: { amountIdr: true, paidAt: true, recordId: true } }),
  ]);
  const pending = await prisma.profitShareAllocation.aggregate({
    where: { paidAt: null, amountIdr: { gt: 0 }, recipientType: { in: ["FOUNDER", "ZAKAT"] }, record: { deletedAt: null, status: "APPROVED_LOCKED" } },
    _sum: { amountIdr: true },
  });
  const by = (c: string) => allocs.find((a) => a.roleCategory === c)?._sum.amountIdr ?? 0;
  const studio = by("STUDIO_KAS");
  return {
    totalNetShared: records._sum.netProfit ?? 0,
    projectCount: records._count._all,
    totalZakat: by("ZAKAT"),
    studioCash: studio,
    studioTarget: STUDIO_CASH_TARGET_IDR,
    studioProgress: Math.max(0, Math.min(1, studio / STUDIO_CASH_TARGET_IDR)),
    awaitingPayout: pending._sum.amountIdr ?? 0,
    mine: {
      received: mine.filter((m) => m.paidAt).reduce((a, m) => a + m.amountIdr, 0),
      waiting: mine.filter((m) => !m.paidAt).reduce((a, m) => a + m.amountIdr, 0),
      projects: new Set(mine.map((m) => m.recordId)).size,
    },
  };
}
export type SyirkahSummary = Awaited<ReturnType<typeof buildSummary>>;

/* ───────────────────────── Tulis record ───────────────────────── */

function rowsFrom(result: SyirkahResult) {
  return {
    lineItems: result.lineItems.map((l, i) => ({ serviceUnit: l.serviceUnit, grossAfterDiscount: l.grossAfterDiscount, atCostAmount: l.atCostAmount, netAmount: l.netAmount, order: i })),
    allocations: result.allocations.map((a, i) => ({
      recipientType: a.recipientType,
      userId: a.userId,
      roleCategory: a.roleCategory,
      serviceUnit: a.serviceUnit,
      weightPct: a.weightPct,
      effectivePct: a.effectivePct,
      amountIdr: a.amountIdr,
      isActiveSyirkah: a.isActiveSyirkah,
      inactiveReason: a.inactiveReason,
      note: a.note,
      held: a.held,
      order: i,
    })),
  };
}

const recordFields = (input: RecordInput, result: SyirkahResult) => ({
  title: input.title,
  clientName: input.clientName,
  projectType: input.projectType,
  paymentStage: input.paymentStage,
  grossRevenue: input.grossRevenue,
  atCostExpense: input.atCostExpense,
  netProfit: result.netProfit,
  isOrganicClient: input.isOrganicClient,
  recurringMonthNumber: input.projectType === "RECURRING_MONTHLY" ? input.recurringMonthNumber ?? null : input.projectType === "RECURRING_SETUP" ? 1 : null,
  handoverNotes: input.handoverNotes?.trim() || null,
  payoutReleased: input.paymentStage === "DP_50" ? input.payoutReleased : false,
  linkedBookkeepingIds: input.linkedBookkeepingIds,
  inputJson: input as unknown as Prisma.InputJsonValue,
});

export async function createRecord(user: SyirkahUser, input: RecordInput) {
  const config = snapshotOf(await getSyirkahConfig());
  const result = await computeFromInput(input, config);
  await checkLinked(input.linkedBookkeepingIds, null, input.grossRevenue);
  const rows = rowsFrom(result);
  const row = await prisma.profitShareRecord.create({
    data: {
      ...recordFields(input, result),
      configSnapshotJson: config as unknown as Prisma.InputJsonValue,
      createdById: user.id,
      historyJson: [entry(user, "Draf dibuat")] as unknown as Prisma.InputJsonValue,
      lineItems: { create: rows.lineItems },
      allocations: { create: rows.allocations },
    },
    include: RECORD_INCLUDE,
  });
  return serializeRecord(row, user);
}

/** Ubah draf: hitung ulang dengan rasio beku record (atau rasio terbaru bila diminta). */
export async function updateDraft(user: SyirkahUser, id: string, input: RecordInput, useLatestConfig: boolean) {
  const cur = await prisma.profitShareRecord.findUnique({ where: { id }, select: { status: true, deletedAt: true, configSnapshotJson: true, historyJson: true } });
  if (!cur || cur.deletedAt) throw new SyirkahError(404, "Perhitungan tidak ditemukan.");
  if (cur.status !== "DRAFT") throw new SyirkahError(409, "Hanya draf yang dapat diubah. Minta CEO mengembalikan ke Draf terlebih dulu.");
  const config = useLatestConfig ? snapshotOf(await getSyirkahConfig()) : (cur.configSnapshotJson as unknown as SyirkahConfigValues);
  const result = await computeFromInput(input, config);
  await checkLinked(input.linkedBookkeepingIds, id, input.grossRevenue);
  const rows = rowsFrom(result);
  const row = await prisma.$transaction(async (tx) => {
    const claimed = await tx.profitShareRecord.updateMany({
      where: { id, status: "DRAFT", deletedAt: null },
      data: {
        ...recordFields(input, result),
        configSnapshotJson: config as unknown as Prisma.InputJsonValue,
        historyJson: [...historyOf(cur.historyJson), entry(user, useLatestConfig ? "Draf diubah (rasio terbaru)" : "Draf diubah")] as unknown as Prisma.InputJsonValue,
      },
    });
    if (claimed.count === 0) throw new SyirkahError(409, "Draf baru saja berubah status. Muat ulang halaman.");
    await tx.profitShareLineItem.deleteMany({ where: { recordId: id } });
    await tx.profitShareAllocation.deleteMany({ where: { recordId: id } });
    await tx.profitShareLineItem.createMany({ data: rows.lineItems.map((l) => ({ ...l, recordId: id })) });
    await tx.profitShareAllocation.createMany({ data: rows.allocations.map((a) => ({ ...a, recordId: id })) });
    return tx.profitShareRecord.findUniqueOrThrow({ where: { id }, include: RECORD_INCLUDE });
  });
  return serializeRecord(row, user);
}

/* ───────────────────────── Maker-Checker ───────────────────────── */

export const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("submit") }),
  z.object({ action: z.literal("approve") }),
  z.object({ action: z.literal("return"), note: z.string().trim().min(5, "Tulis catatan revisi (min. 5 karakter).").max(1000) }),
  z.object({ action: z.literal("reopen"), note: z.string().trim().min(5, "Tulis alasan membuka kembali (min. 5 karakter).").max(1000) }),
  z.object({ action: z.literal("release"), note: z.string().trim().min(5, "Tulis konfirmasi pelunasan & BAST (min. 5 karakter).").max(1000) }),
  z.object({ action: z.literal("delete") }),
  z.object({ action: z.literal("restore") }),
]);
export type SyirkahAction = z.infer<typeof actionSchema>;

export async function runAction(user: SyirkahUser, id: string, a: SyirkahAction) {
  const cur = await prisma.profitShareRecord.findUnique({ where: { id }, include: { allocations: { select: { paidAt: true } } } });
  if (!cur) throw new SyirkahError(404, "Perhitungan tidak ditemukan.");
  const hist = historyOf(cur.historyJson);
  const maker = canMakeSyirkah(user.role);
  const checker = canApproveSyirkah(user.role);
  const need = (ok: boolean, msg: string) => {
    if (!ok) throw new SyirkahError(403, msg);
  };
  const claim = async (from: Prisma.ProfitShareRecordWhereInput, data: Prisma.ProfitShareRecordUncheckedUpdateManyInput, label: string, note?: string | null) => {
    const res = await prisma.profitShareRecord.updateMany({ where: { id, ...from }, data: { ...data, historyJson: [...hist, entry(user, label, note)] as unknown as Prisma.InputJsonValue } });
    if (res.count === 0) throw new SyirkahError(409, "Status perhitungan baru saja berubah. Muat ulang halaman.");
  };
  if (a.action !== "restore" && cur.deletedAt) throw new SyirkahError(410, "Perhitungan ini berada di Sampah.");

  switch (a.action) {
    case "submit": {
      need(maker, "Hanya CFO & CEO yang dapat mengajukan persetujuan.");
      if (cur.status !== "DRAFT") throw new SyirkahError(409, "Hanya draf yang dapat diajukan.");
      // Validasi ulang dengan rasio beku sebelum masuk antrean CEO.
      await computeFromInput(cur.inputJson as unknown as RecordInput, cur.configSnapshotJson as unknown as SyirkahConfigValues);
      await claim({ status: "DRAFT", deletedAt: null }, { status: "PENDING_APPROVAL", submittedById: user.id, submittedAt: new Date(), revisionNote: null }, "Diajukan untuk persetujuan");
      break;
    }
    case "approve": {
      need(checker, "Hanya CEO yang dapat menyetujui & mengunci.");
      if (cur.status !== "PENDING_APPROVAL") throw new SyirkahError(409, "Perhitungan belum diajukan.");
      if (cur.submittedById === user.id) throw new SyirkahError(403, "Maker-Checker: pengaju tidak boleh menyetujui pengajuannya sendiri. Minta CFO yang mengajukan.");
      await claim({ status: "PENDING_APPROVAL", submittedById: cur.submittedById }, { status: "APPROVED_LOCKED", approvedById: user.id, approvedAt: new Date() }, "Disetujui & dikunci CEO");
      break;
    }
    case "return": {
      need(checker, "Hanya CEO yang dapat mengembalikan ke draf.");
      if (cur.status !== "PENDING_APPROVAL") throw new SyirkahError(409, "Hanya pengajuan yang menunggu persetujuan yang dapat dikembalikan.");
      await claim({ status: "PENDING_APPROVAL" }, { status: "DRAFT", revisionNote: a.note, submittedById: null, submittedAt: null }, "Dikembalikan ke draf", a.note);
      break;
    }
    case "reopen": {
      need(checker, "Hanya CEO yang dapat membuka kembali perhitungan terkunci.");
      if (cur.status !== "APPROVED_LOCKED") throw new SyirkahError(409, "Hanya perhitungan terkunci yang belum dicairkan yang dapat dibuka kembali.");
      if (cur.allocations.some((x) => x.paidAt)) throw new SyirkahError(409, "Sebagian porsi sudah dicairkan — perhitungan tidak dapat dibuka kembali.");
      await claim({ status: "APPROVED_LOCKED" }, { status: "DRAFT", revisionNote: a.note, approvedById: null, approvedAt: null, submittedById: null, submittedAt: null }, "Dibuka kembali ke draf", a.note);
      break;
    }
    case "release": {
      need(checker, "Hanya CEO yang dapat mengonfirmasi pelunasan & BAST.");
      if (cur.status !== "APPROVED_LOCKED" || cur.paymentStage !== "DP_50" || cur.payoutReleased) throw new SyirkahError(409, "Pelepasan hanya untuk tahap DP 50% yang porsi timnya masih ditahan.");
      await prisma.$transaction(async (tx) => {
        const res = await tx.profitShareRecord.updateMany({ where: { id, status: "APPROVED_LOCKED", payoutReleased: false }, data: { payoutReleased: true, historyJson: [...hist, entry(user, "Pelunasan & BAST dikonfirmasi — porsi tim dilepas", a.note)] as unknown as Prisma.InputJsonValue } });
        if (res.count === 0) throw new SyirkahError(409, "Status perhitungan baru saja berubah.");
        await tx.profitShareAllocation.updateMany({ where: { recordId: id, held: true }, data: { held: false } });
      });
      break;
    }
    case "delete": {
      need(maker, "Hanya CFO & CEO yang dapat menghapus draf.");
      if (cur.status !== "DRAFT") throw new SyirkahError(409, "Hanya draf yang dapat dipindahkan ke Sampah.");
      await claim({ status: "DRAFT", deletedAt: null }, { deletedAt: new Date(), deletedById: user.id }, "Dipindahkan ke Sampah");
      break;
    }
    case "restore": {
      need(maker, "Hanya CFO & CEO yang dapat memulihkan draf.");
      if (!cur.deletedAt) throw new SyirkahError(409, "Perhitungan ini tidak berada di Sampah.");
      // Transaksi yang ditautkan mungkin sudah dipakai record lain sementara draf ini di Sampah.
      await checkLinked(asIdList(cur.linkedBookkeepingIds), id, cur.grossRevenue).catch((e) => {
        if (e instanceof SyirkahError && e.status === 409) throw new SyirkahError(409, `${e.message} Lepaskan tautannya dulu.`);
        throw e;
      });
      await claim({ deletedAt: { not: null } }, { deletedAt: null, deletedById: null }, "Dipulihkan dari Sampah");
      break;
    }
  }
  const row = await prisma.profitShareRecord.findUniqueOrThrow({ where: { id }, include: RECORD_INCLUDE });
  return serializeRecord(row, user);
}

/* ───────────────────────── Pencairan ───────────────────────── */

export const payoutSchema = z.object({
  allocationIds: z.array(idStr).min(1).max(40),
  proofUrl: z.string().trim().regex(/^\/api\/finance\/proofs\/[\w-]{10,64}$/, "Unggah bukti transfer terlebih dulu."),
  paidDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal pencairan tidak valid."),
  paymentMethod: z.enum(["BSI_7350300672", "QRIS"]).default("BSI_7350300672"),
  postToLedger: z.boolean().default(false),
});
export type PayoutInput = z.infer<typeof payoutSchema>;

export async function recordPayout(user: SyirkahUser, id: string, input: PayoutInput) {
  const proofId = input.proofUrl.split("/").pop()!;
  const proof = await prisma.financeProof.findUnique({ where: { id: proofId }, select: { id: true } });
  if (!proof) throw new SyirkahError(400, "Bukti transfer tidak ditemukan. Unggah ulang buktinya.");
  if (proofPath(proof.id) !== input.proofUrl) throw new SyirkahError(400, "Bukti transfer tidak valid.");
  const today = toYmd(new Date());
  if (input.paidDate > today) throw new SyirkahError(400, "Tanggal pencairan tidak boleh di masa depan.");

  const row = await withCodeRetry(() =>
    prisma.$transaction(async (tx) => {
      const rec = await tx.profitShareRecord.findUnique({ where: { id }, include: { allocations: true, approvedBy: { select: { name: true, fullName: true, role: true } } } });
      if (!rec || rec.deletedAt) throw new SyirkahError(404, "Perhitungan tidak ditemukan.");
      if (rec.status !== "APPROVED_LOCKED") throw new SyirkahError(409, "Pencairan hanya untuk perhitungan yang sudah disetujui & dikunci CEO.");
      const picked = rec.allocations.filter((x) => input.allocationIds.includes(x.id));
      if (picked.length !== new Set(input.allocationIds).size) throw new SyirkahError(400, "Sebagian penerima tidak ditemukan pada perhitungan ini.");
      for (const x of picked) {
        if (x.recipientType === "STUDIO_KAS") throw new SyirkahError(400, "Kas Studio tetap di rekening KaryaKita — tidak perlu dicairkan.");
        if (x.amountIdr <= 0) throw new SyirkahError(400, "Porsi Rp0 tidak perlu dicairkan.");
        if (x.paidAt) throw new SyirkahError(409, "Sebagian porsi sudah tercatat dicairkan.");
        if (x.held) throw new SyirkahError(409, "Porsi tim tahap DP masih menunggu pelunasan & BAST.");
      }
      const paidAt = dateFromInput(input.paidDate);
      const now = new Date();
      let zakatTxnId: string | null = null;
      let founderTxnId: string | null = null;
      if (input.postToLedger) {
        const zakatSum = picked.filter((x) => x.recipientType === "ZAKAT").reduce((a, x) => a + x.amountIdr, 0);
        const founderPicked = picked.filter((x) => x.recipientType === "FOUNDER");
        const founderSum = founderPicked.reduce((a, x) => a + x.amountIdr, 0);
        const base = {
          date: paidAt,
          month: input.paidDate.slice(0, 7),
          type: "PENGELUARAN" as const,
          category: "OPERASIONAL" as const,
          paymentMethod: input.paymentMethod,
          status: "SELESAI" as const,
          proofUrl: input.proofUrl,
          recordedById: user.id,
          recordedByName: user.fullName || user.name,
          verifiedById: rec.approvedById,
          verifiedByName: rec.approvedBy ? rec.approvedBy.fullName || rec.approvedBy.name : null,
          verifiedAt: rec.approvedAt,
          verifiedByRole: verifierRoleLabel(rec.approvedBy?.role ?? "SUPER_ADMIN"),
          verificationNote: "Bagi Hasil Syirkah — disetujui & dikunci CEO (Maker-Checker)",
        };
        const year = Number(input.paidDate.slice(0, 4));
        if (zakatSum > 0) {
          const t = await tx.financeTransaction.create({ data: { ...base, transactionCode: await nextCode(tx, "txn", year), description: `Zakat/Infaq · Zakat 2,5% Bagi Hasil · ${rec.title}`.slice(0, 300), counterparty: "Penyaluran Zakat".slice(0, 160), amountIdr: zakatSum } });
          zakatTxnId = t.id;
        }
        if (founderSum > 0) {
          const t = await tx.financeTransaction.create({ data: { ...base, transactionCode: await nextCode(tx, "txn", year), description: `Bagi Hasil Syirkah · ${rec.title} · ${founderPicked.length} penerima`.slice(0, 300), counterparty: `Co-Founder KaryaKita · ${rec.clientName}`.slice(0, 160), amountIdr: founderSum } });
          founderTxnId = t.id;
        }
      }
      for (const x of picked) {
        const ledgerTxnId = x.recipientType === "ZAKAT" ? zakatTxnId : founderTxnId;
        const res = await tx.profitShareAllocation.updateMany({ where: { id: x.id, paidAt: null }, data: { paidAt, paidById: user.id, transferProofUrl: input.proofUrl, ...(ledgerTxnId ? { ledgerTxnId } : {}) } });
        if (res.count === 0) throw new SyirkahError(409, "Sebagian porsi baru saja dicairkan oleh pengguna lain.");
      }
      const remaining = await tx.profitShareAllocation.count({ where: { recordId: id, paidAt: null, amountIdr: { gt: 0 }, recipientType: { in: ["FOUNDER", "ZAKAT"] } } });
      const label = `Pencairan ${picked.length} porsi (${picked.reduce((a, x) => a + x.amountIdr, 0).toLocaleString("id-ID")})${input.postToLedger ? " · dicatat ke Pembukuan" : ""}`;
      await tx.profitShareRecord.update({
        where: { id },
        data: {
          ...(remaining === 0 ? { status: "DISBURSED", disbursedAt: now } : {}),
          historyJson: [...historyOf(rec.historyJson), entry(user, remaining === 0 ? `${label} — seluruh porsi sudah dicairkan` : label)] as unknown as Prisma.InputJsonValue,
        },
      });
      return tx.profitShareRecord.findUniqueOrThrow({ where: { id }, include: RECORD_INCLUDE });
    })
  );
  return serializeRecord(row, user);
}

/* ───────────────────────── Utilitas ───────────────────────── */

export function errorResponse(err: unknown) {
  if (err instanceof SyirkahError) return json({ error: err.message }, err.status);
  if (err instanceof z.ZodError) return json({ error: err.issues[0]?.message ?? "Data tidak valid." }, 400);
  throw err;
}

export async function readBody(req: Request, max = 64_000): Promise<unknown> {
  const raw = await req.text();
  if (raw.length > max) throw new SyirkahError(413, "Permintaan terlalu besar.");
  try {
    return JSON.parse(raw);
  } catch {
    throw new SyirkahError(400, "Format data tidak valid.");
  }
}

