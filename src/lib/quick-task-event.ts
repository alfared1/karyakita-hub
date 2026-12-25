/** Buka Split Composer "Tambah Tugas" milik AppShell dari komponen mana pun (mis. Kalender Beranda). */
export const QUICK_TASK_EVENT = "karyakita:quick-task";

export interface QuickTaskRequest {
  /** Tanggal tenggat `YYYY-MM-DD` (WIB); Pekan Sprint dihitung dari tanggal ini. */
  dueDate: string;
  /** true = setelah tersimpan tetap di halaman ini (tidak pindah ke Papan Tugas). */
  stay?: boolean;
}

export function requestQuickTask(detail: QuickTaskRequest) {
  window.dispatchEvent(new CustomEvent<QuickTaskRequest>(QUICK_TASK_EVENT, { detail }));
}
