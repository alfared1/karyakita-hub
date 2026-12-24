import type { FinancePaymentMethod } from "@prisma/client";

/**
 * Bukti transaksi & kanal pembayaran (aman dipakai server & klien).
 * Kanal memakai kolom `paymentMethod` yang sudah ada (BSI_7350300672 / QRIS / KAS_TUNAI),
 * jadi data historis langsung punya kanal tanpa kolom ganda.
 */

/** Bukti internal disimpan sebagai path relatif agar tetap sah di domain produksi maupun preview. */
export const PROOF_PATH_RE = /^\/api\/finance\/proofs\/[\w-]{10,64}$/;
export const EXTERNAL_PROOF_RE = /^https?:\/\/\S+$/i;
export const isInternalProof = (url: string | null | undefined): boolean => !!url && PROOF_PATH_RE.test(url);
export const isValidProofUrl = (v: string) => v === "" || EXTERNAL_PROOF_RE.test(v) || PROOF_PATH_RE.test(v);
export const PROOF_URL_MESSAGE = "Bukti harus berupa unggahan Hub atau link yang diawali http:// atau https://.";

export const proofHref = (url: string, download = false) => (isInternalProof(url) && download ? `${url}?download=1` : url);

/** Batas berkas asli 5 MB; gambar dikompresi di browser. Badan permintaan Vercel maks. ±4,5 MB. */
export const PROOF_MAX_ORIGINAL = 5 * 1024 * 1024;
export const PROOF_MAX_UPLOAD = 4 * 1024 * 1024;
export const PROOF_ACCEPT = "image/jpeg,image/png,image/webp,application/pdf";

/** Kas keluar (Pengeluaran / Zakat-Infaq) wajib berbukti; pemasukan dianjurkan. */
export const proofRequiredFor = (type: string) => type === "EXPENSE" || type === "ZAKAT_INFAQ" || type === "PENGELUARAN";
export const PROOF_REQUIRED_MESSAGE = "Lampirkan bukti transaksi: pengeluaran wajib disertai nota atau bukti transfer.";

/** Label kanal untuk pemilih di form. */
export const CHANNEL_LABEL: Record<FinancePaymentMethod, string> = {
  BSI_7350300672: "Rekening BSI Resmi (7350300672)",
  QRIS: "QRIS Resmi KaryaKita (0% Admin)",
  KAS_TUNAI: "Kas Tunai / Rekening Lainnya",
};
/** Badge ringkas di kartu & tabel. */
export const CHANNEL_SHORT: Record<FinancePaymentMethod, string> = {
  BSI_7350300672: "BSI 7350300672",
  QRIS: "QRIS Publik",
  KAS_TUNAI: "Kas / Lainnya",
};
export const isOfficialChannel = (m: string | null | undefined) => m === "BSI_7350300672" || m === "QRIS";

export type ChannelFilter = "ALL" | "BSI_7350300672" | "QRIS" | "KAS_TUNAI";
export const CHANNEL_FILTERS: { id: ChannelFilter; label: string }[] = [
  { id: "ALL", label: "Semua" },
  { id: "BSI_7350300672", label: "BSI 7350300672" },
  { id: "QRIS", label: "QRIS Publik" },
  { id: "KAS_TUNAI", label: "Lainnya" },
];

/** Jabatan verifikator untuk jejak audit. */
export const verifierRoleLabel = (role: string | null | undefined) =>
  role === "SUPER_ADMIN" ? "CEO & Founder" : role === "FINANCE_ADMIN" ? "CFO" : role ? "Anggota Tim" : null;

/** "Diverifikasi oleh Alfatih (CEO & Founder) · 24/12/2026 21.40 WIB · Kanal BSI 7350300672" */
const WIB_LONG = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Jakarta" });

/** "24 Des 2026, 21.40 WIB" — stempel jejak audit verifikasi. */
export function wibLong(iso: string): string {
  const parts = WIB_LONG.formatToParts(new Date(iso));
  const get = (t: Intl.DateTimeFormatPartTypes) => parts.find((x) => x.type === t)?.value ?? "";
  return `${get("day")} ${get("month")} ${get("year")}, ${get("hour")}.${get("minute")} WIB`;
}

/** "Diverifikasi oleh Alfatih (CEO & Founder) · 24 Des 2026, 21.40 WIB · Kanal BSI 7350300672" */
export function verificationLine(v: { name: string | null; role: string | null; at: string | null; channel: FinancePaymentMethod; direct?: boolean }) {
  const who = v.name ? `${v.direct ? "Dicatat & diverifikasi langsung" : "Diverifikasi"} oleh ${v.name}${v.role ? ` (${v.role})` : ""}` : "Diverifikasi";
  return [who, v.at ? wibLong(v.at) : null, `Kanal ${CHANNEL_SHORT[v.channel]}`].filter(Boolean).join(" · ");
}
