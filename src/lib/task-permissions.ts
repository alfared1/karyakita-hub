/**
 * Hak akses tugas — satu sumber untuk API dan UI (aman diimpor dari klien).
 *
 * A. Definisi tugas (judul, deskripsi, penanggung jawab, cakupan, tenggat, pekan) & hapus:
 *    HANYA pembuat tugas, termasuk bagi CEO. Tugas lama tanpa pencatatan pembuat
 *    (createdById null) boleh diubah CEO / Super Admin agar tidak terkunci permanen.
 * B. Progres & pengumpulan hasil (status, Terkendala, catatan, lampiran, link):
 *    penerima tugas (PIC, atau setiap anggota untuk tugas Seluruh Tim) dan pembuat.
 * C. Catatan review: pembuat, CEO (Super Admin), atau COO (Admin Operasional).
 * D. Keputusan review (Setujui & Selesai / Minta Revisi) & antrean "Perlu Review": pembuat tugas;
 *    tugas lama tanpa pembuat oleh CEO atau COO.
 */
export interface TaskPermissionSubject {
  createdById?: string | null;
  assigneeId?: string | null;
  assignScope: string;
}

export interface TaskPermissionUser {
  id: string;
  role: string;
}

export const DEFINITION_FORBIDDEN = "Hanya pembuat tugas yang dapat mengubah arahan atau menghapus tugas ini.";
export const PROGRESS_FORBIDDEN = "Hanya penerima tugas atau pembuat tugas yang dapat mengumpulkan hasil dan memperbarui status.";
export const REVIEW_FORBIDDEN = "Hanya pembuat tugas, CEO, atau COO yang dapat menulis catatan review.";
export const DECISION_FORBIDDEN = "Hanya pembuat tugas yang dapat menyetujui hasil atau meminta revisi.";

export function taskPermissions(task: TaskPermissionSubject, user: TaskPermissionUser) {
  const isCreator = !!task.createdById && task.createdById === user.id;
  const isLegacy = !task.createdById;
  const legacyOwner = isLegacy && user.role === "SUPER_ADMIN";
  const canEditDefinition = isCreator || legacyOwner;
  const isRecipient = task.assignScope === "ALL_TEAM" || (!!task.assigneeId && task.assigneeId === user.id);
  return {
    isCreator,
    isLegacy,
    isRecipient,
    canEditDefinition,
    canProgress: isRecipient || canEditDefinition,
    canReview: canEditDefinition || user.role === "SUPER_ADMIN" || user.role === "OPS_ADMIN",
    canDecide: isCreator || (isLegacy && (user.role === "SUPER_ADMIN" || user.role === "OPS_ADMIN")),
  };
}

type DateLike = Date | string | null | undefined;
const ms = (d: DateLike) => (d ? new Date(d).getTime() : 0);

export interface ReviewSubject {
  status: string;
  submittedAt?: DateLike;
  reviewedAt?: DateLike;
}

/**
 * Hasil kerja menunggu keputusan pembuat: berstatus Menunggu Review, atau sudah dikumpulkan
 * (belum Selesai) dan belum ditinjau sejak pengumpulan terakhir.
 */
export function isAwaitingReview(task: ReviewSubject) {
  if (task.status === "DONE") return false;
  if (task.status === "IN_REVIEW") return true;
  return !!task.submittedAt && ms(task.reviewedAt) < ms(task.submittedAt);
}

/**
 * Status otomatis saat "Simpan & Kumpulkan Hasil" ditekan tanpa memilih status:
 * - Terkendala, Menunggu Review, atau Selesai → tidak diubah.
 * - Ada bukti hasil: pembuat yang mengerjakan tugasnya sendiri → Selesai; penerima → Menunggu Review;
 *   pembuat yang bukan penerima (mis. menambah referensi) → tidak diubah.
 * - Hanya catatan (tanpa bukti): Belum Mulai → Dikerjakan.
 */
export function autoSubmitStatus(opts: {
  current: string;
  blocked: boolean;
  evidence: boolean;
  isCreator: boolean;
  isRecipient: boolean;
}): string {
  const { current, blocked, evidence, isCreator, isRecipient } = opts;
  if (blocked || current === "IN_REVIEW" || current === "DONE") return current;
  if (evidence) {
    if (isCreator && isRecipient) return "DONE";
    if (isRecipient) return "IN_REVIEW";
    return current;
  }
  return current === "TODO" ? "IN_PROGRESS" : current;
}
