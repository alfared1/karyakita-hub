import { createHash, randomUUID } from "node:crypto";
import { Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { sniffImage } from "@/lib/media-shared";
import { PROOF_MAX_UPLOAD } from "@/lib/finance-proof-shared";
import { withUploadQuota } from "@/lib/upload-guard";

/** Bukti transaksi: gambar (pengenal isi yang sama dengan artikel/QRIS, tanpa GIF) atau PDF. */
export function sniffProof(b: Buffer): string | null {
  const img = sniffImage(b);
  if (img && img !== "image/gif") return img;
  if (b.length > 5 && b.toString("latin1", 0, 5) === "%PDF-") return "application/pdf";
  return null;
}

export const proofPath = (id: string) => `/api/finance/proofs/${id}`;

export class ProofError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function storeProof(input: { data: Buffer<ArrayBuffer>; name: string; width: number | null; height: number | null; uploadedById: string }) {
  if (input.data.length === 0) throw new ProofError(400, "Berkas bukti kosong.");
  if (input.data.length > PROOF_MAX_UPLOAD) throw new ProofError(413, "Ukuran bukti maksimal 4 MB setelah dikompresi. PDF yang lebih besar perlu diperkecil dulu.");
  const mimeType = sniffProof(input.data);
  if (!mimeType) throw new ProofError(415, "Format bukti harus JPG, PNG, WebP, atau PDF.");
  const id = randomUUID();
  const row = await withUploadQuota(input.uploadedById, input.data.length, (tx) => tx.financeProof.create({
    data: {
      id,
      name: input.name.slice(0, 120) || "bukti",
      mimeType,
      size: input.data.length,
      width: mimeType === "application/pdf" ? null : input.width,
      height: mimeType === "application/pdf" ? null : input.height,
      sha256: createHash("sha256").update(input.data).digest("hex"),
      data: input.data,
      uploadedById: input.uploadedById,
    },
    select: { id: true, mimeType: true, size: true, width: true, height: true, name: true },
  }));
  return { ...row, url: proofPath(row.id) };
}

/**
 * Hak lihat bukti: CEO & CFO (pemeriksa) melihat semua; anggota lain hanya bukti yang ia unggah
 * atau yang melekat pada pengajuannya sendiri. Bukti tidak pernah publik.
 */
export async function canViewProof(user: { id: string; role: Role | string }, proof: { id: string; uploadedById: string }) {
  if (user.role === Role.SUPER_ADMIN || user.role === Role.FINANCE_ADMIN) return true;
  if (proof.uploadedById === user.id) return true;
  const own = await prisma.financeRecord.count({ where: { createdById: user.id, proofUrl: proofPath(proof.id) } });
  if (own > 0) return true;
  // Bukti transfer Bagi Hasil Syirkah: penerima porsi boleh melihat bukti pencairannya sendiri.
  const payout = await prisma.profitShareAllocation.count({ where: { userId: user.id, transferProofUrl: proofPath(proof.id) } });
  return payout > 0;
}
