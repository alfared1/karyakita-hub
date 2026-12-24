import { createHash, randomUUID } from "node:crypto";
import { withUploadQuota } from "@/lib/upload-guard";
import { sniffImage } from "@/lib/media-shared";
import { MEETING_PHOTO_MAX_UPLOAD, meetingPhotoPath } from "@/lib/monev-meeting-shared";

export class MeetingPhotoError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/** Simpan foto bukti meeting: hanya JPG/PNG/WebP (dicek dari isi berkas), maks. 4 MB setelah kompresi. */
export async function storeMeetingPhoto(input: { data: Buffer<ArrayBuffer>; width: number | null; height: number | null; uploadedById: string }) {
  if (input.data.length === 0) throw new MeetingPhotoError(400, "Berkas foto kosong.");
  if (input.data.length > MEETING_PHOTO_MAX_UPLOAD) throw new MeetingPhotoError(413, "Ukuran foto maksimal 4 MB setelah dikompresi.");
  const mimeType = sniffImage(input.data);
  if (!mimeType || mimeType === "image/gif") throw new MeetingPhotoError(415, "Format foto harus JPG, PNG, atau WebP.");
  const row = await withUploadQuota(input.uploadedById, input.data.length, (tx) => tx.monevMeetingPhoto.create({
    data: {
      id: randomUUID(),
      mimeType,
      size: input.data.length,
      width: input.width,
      height: input.height,
      sha256: createHash("sha256").update(input.data).digest("hex"),
      data: input.data,
      uploadedById: input.uploadedById,
    },
    select: { id: true, mimeType: true, size: true, width: true, height: true },
  }));
  return { ...row, url: meetingPhotoPath(row.id) };
}
