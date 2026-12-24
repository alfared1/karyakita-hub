import { createHash, randomUUID } from "node:crypto";
import { withUploadQuota } from "@/lib/upload-guard";
import { sniffProof } from "@/lib/finance-proof";
import { TASK_ATTACH_MAX_UPLOAD, taskAttachmentPath, type TaskAttachmentItem } from "@/lib/task-submission-shared";

export class TaskAttachmentError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/** Simpan lampiran hasil kerja: JPG/PNG/WebP (tanpa GIF) atau PDF, dicek dari isi berkas. */
export async function storeTaskAttachment(input: {
  data: Buffer<ArrayBuffer>;
  name: string;
  width: number | null;
  height: number | null;
  uploadedById: string;
}): Promise<TaskAttachmentItem> {
  if (input.data.length === 0) throw new TaskAttachmentError(400, "Berkas lampiran kosong.");
  if (input.data.length > TASK_ATTACH_MAX_UPLOAD) {
    throw new TaskAttachmentError(413, "Ukuran lampiran maksimal 4 MB setelah dikompresi. PDF yang lebih besar perlu diperkecil dulu.");
  }
  const mimeType = sniffProof(input.data);
  if (!mimeType) throw new TaskAttachmentError(415, "Format lampiran harus JPG, PNG, WebP, atau PDF.");
  const pdf = mimeType === "application/pdf";
  const row = await withUploadQuota(input.uploadedById, input.data.length, (tx) => tx.taskAttachment.create({
    data: {
      id: randomUUID(),
      name: input.name.slice(0, 120) || (pdf ? "lampiran.pdf" : "lampiran"),
      mimeType,
      size: input.data.length,
      width: pdf ? null : input.width,
      height: pdf ? null : input.height,
      sha256: createHash("sha256").update(input.data).digest("hex"),
      data: input.data,
      uploadedById: input.uploadedById,
    },
    select: { id: true, name: true, mimeType: true, size: true },
  }));
  return { ...row, url: taskAttachmentPath(row.id) };
}
