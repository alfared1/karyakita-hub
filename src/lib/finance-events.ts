/** Event klien: jumlah pengajuan Maker-Checker PENDING terbaru (badge menu Pembukuan). */
export const FINANCE_PENDING_EVENT = "kk:finance-pending";

export function emitFinancePending(count: number) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<number>(FINANCE_PENDING_EVENT, { detail: count }));
}
