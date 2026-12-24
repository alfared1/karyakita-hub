import "server-only";
import { createHash } from "node:crypto";
import { Prisma, Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { OFFICIAL_BANK, OFFICIAL_WHATSAPP, type QrisAuditDTO, type QrisDTO } from "@/lib/payment-qris-shared";

/** Hanya CEO (SUPER_ADMIN) dan CFO (FINANCE_ADMIN) yang boleh mengganti/menonaktifkan QRIS. */
export const QRIS_MANAGER_ROLES: Role[] = [Role.SUPER_ADMIN, Role.FINANCE_ADMIN];
export const canManageQris = (role: Role | string | null | undefined) => QRIS_MANAGER_ROLES.includes(role as Role);
export const QRIS_FORBIDDEN = "Hanya CEO atau CFO yang dapat mengubah QRIS resmi.";

/** Kunci advisory lock Postgres agar dua unggahan bersamaan tidak sama-sama aktif. */
const QRIS_LOCK_KEY = 7350300672;

const qrisSelect = {
  id: true,
  merchantName: true,
  nmid: true,
  mimeType: true,
  size: true,
  width: true,
  height: true,
  createdAt: true,
  uploadedBy: { select: { name: true } },
} as const;
type QrisRow = Prisma.PaymentQrisGetPayload<{ select: typeof qrisSelect }>;

export const qrisImagePath = (id: string, at: Date) => `/api/public/qris/image/${id}?v=${at.getTime()}`;

export function serializeQris(r: QrisRow): QrisDTO {
  return {
    id: r.id,
    merchantName: r.merchantName,
    nmid: r.nmid,
    mimeType: r.mimeType,
    size: r.size,
    width: r.width,
    height: r.height,
    imageUrl: qrisImagePath(r.id, r.createdAt),
    updatedAt: r.createdAt.toISOString(),
    uploadedBy: { name: r.uploadedBy.name },
  };
}

export async function getActiveQris(): Promise<QrisDTO | null> {
  const row = await prisma.paymentQris.findFirst({ where: { isActive: true }, orderBy: { createdAt: "desc" }, select: qrisSelect });
  return row ? serializeQris(row) : null;
}

export async function listQrisAudit(take = 50): Promise<QrisAuditDTO[]> {
  const rows = await prisma.paymentQrisAudit.findMany({
    orderBy: { createdAt: "desc" },
    take,
    select: { id: true, action: true, merchantName: true, nmid: true, note: true, createdAt: true, qrisId: true, actor: { select: { name: true } } },
  });
  return rows.map((r) => ({
    id: r.id,
    action: r.action,
    merchantName: r.merchantName,
    nmid: r.nmid,
    note: r.note,
    createdAt: r.createdAt.toISOString(),
    actor: { name: r.actor.name },
    imageUrl: `/api/payment-settings/qris/${r.qrisId}/image`,
  }));
}

export class QrisError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export async function activateQris(input: {
  data: Buffer;
  mimeType: string;
  width: number | null;
  height: number | null;
  merchantName: string;
  nmid: string | null;
  note: string;
  actorId: string;
}): Promise<QrisDTO> {
  const sha256 = createHash("sha256").update(input.data).digest("hex");
  const row = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${QRIS_LOCK_KEY}::bigint)`;
    const current = await tx.paymentQris.findFirst({ where: { isActive: true }, select: { id: true, sha256: true, merchantName: true, nmid: true } });
    if (current && current.sha256 === sha256 && current.merchantName === input.merchantName && current.nmid === input.nmid) {
      throw new QrisError(409, "QRIS dengan gambar dan data merchant yang sama sudah aktif.");
    }
    const now = new Date();
    await tx.paymentQris.updateMany({ where: { isActive: true }, data: { isActive: false, deactivatedAt: now } });
    const created = await tx.paymentQris.create({
      data: {
        mimeType: input.mimeType,
        size: input.data.length,
        width: input.width,
        height: input.height,
        sha256,
        data: new Uint8Array(input.data),
        merchantName: input.merchantName,
        nmid: input.nmid,
        isActive: true,
        uploadedById: input.actorId,
        createdAt: now,
      },
      select: qrisSelect,
    });
    await tx.paymentQrisAudit.create({
      data: { action: "ACTIVATE", qrisId: created.id, actorId: input.actorId, merchantName: input.merchantName, nmid: input.nmid, note: input.note, createdAt: now },
    });
    return created;
  });
  return serializeQris(row);
}

export async function deactivateQris(actorId: string, note: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${QRIS_LOCK_KEY}::bigint)`;
    const current = await tx.paymentQris.findFirst({ where: { isActive: true }, select: { id: true, merchantName: true, nmid: true } });
    if (!current) throw new QrisError(409, "Tidak ada QRIS aktif untuk dinonaktifkan.");
    const now = new Date();
    await tx.paymentQris.updateMany({ where: { isActive: true }, data: { isActive: false, deactivatedAt: now } });
    await tx.paymentQrisAudit.create({
      data: { action: "DEACTIVATE", qrisId: current.id, actorId, merchantName: current.merchantName, nmid: current.nmid, note, createdAt: now },
    });
  });
}

/** Isi endpoint publik website: QRIS aktif (bila ada) + data cadangan resmi. */
export async function buildPublicPaymentPayload(origin: string) {
  const [active, lastAudit] = await Promise.all([
    prisma.paymentQris.findFirst({ where: { isActive: true }, orderBy: { createdAt: "desc" }, select: { id: true, merchantName: true, nmid: true, mimeType: true, width: true, height: true, createdAt: true } }),
    prisma.paymentQrisAudit.findFirst({ orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
  ]);
  return {
    qris: active
      ? {
          available: true as const,
          imageUrl: `${origin}${qrisImagePath(active.id, active.createdAt)}`,
          merchantName: active.merchantName,
          nmid: active.nmid,
          mimeType: active.mimeType,
          width: active.width,
          height: active.height,
          updatedAt: active.createdAt.toISOString(),
        }
      : { available: false as const },
    fallback: {
      bankTransfer: { ...OFFICIAL_BANK },
      whatsapp: { ...OFFICIAL_WHATSAPP },
    },
    /** Berubah setiap kali QRIS diganti atau dinonaktifkan; pakai sebagai kunci cache di website. */
    updatedAt: (lastAudit?.createdAt ?? null)?.toISOString() ?? null,
  };
}
