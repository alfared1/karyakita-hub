import type {
  FinanceCategory,
  FinancePaymentMethod,
  FinanceTxnStatus,
  FinanceTxnType,
  IjarahBillingCycle,
  IjarahPackage,
  IjarahStatus,
} from "@prisma/client";

/** Bentuk baris Data_Transaksi yang dikirim server ke workspace (tanggal sebagai ISO string). */
export interface TxnItem {
  id: string;
  transactionCode: string;
  date: string;
  month: string;
  type: FinanceTxnType;
  category: FinanceCategory;
  description: string;
  counterparty: string;
  paymentMethod: FinancePaymentMethod;
  amountIdr: number;
  status: FinanceTxnStatus;
  proofUrl: string | null;
  recordedById: string;
  recordedByName: string;
  cancelReason: string | null;
  updatedById: string | null;
  /** Jejak audit verifikasi; null pada baris lama (verifikator = pencatat CEO/CFO). */
  verifiedById?: string | null;
  verifiedByName?: string | null;
  verifiedByRole?: string | null;
  verifiedAt?: string | null;
  verificationNote?: string | null;
  archivedAt: string | null;
  archivedById: string | null;
  archivedByName: string | null;
  deletedAt: string | null;
  deletedById: string | null;
  deletedByName: string | null;
  deleteReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LeaseItem {
  id: string;
  contractCode: string;
  clientName: string;
  packageType: IjarahPackage;
  billingCycle: IjarahBillingCycle;
  setupFeeIdr: number;
  recurringFeeIdr: number;
  startDate: string;
  nextDueDate: string;
  status: IjarahStatus;
  notes: string | null;
  createdById: string;
  updatedById: string | null;
  archivedAt: string | null;
  archivedById: string | null;
  archivedByName: string | null;
  deletedAt: string | null;
  deletedById: string | null;
  deletedByName: string | null;
  deleteReason: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Baris gabungan tab Sampah & Arsip (dari GET /api/finance/trash-archive). */
export interface TrashArchiveItem {
  kind: "txn" | "lease";
  id: string;
  code: string;
  title: string;
  subtitle: string;
  amountIdr: number;
  /** Arah nominal untuk transaksi; kontrak sewa selalu "lease". */
  flow: "in" | "out" | "lease";
  state: "trash" | "archive";
  actorName: string | null;
  at: string;
  reason: string | null;
  cancelled: boolean;
}

/** Target aksi Sampah/Arsip dari tab Catat Transaksi atau Langganan Sewa. */
export type BinTarget = { kind: "txn"; item: TxnItem } | { kind: "lease"; item: LeaseItem };

export type SheetId = "transaksi" | "persetujuan" | "aruskas" | "syirkah" | "sewa" | "harga" | "sampah";

/** `label` tampil di tab Hub; `name` dipakai sebagai nama sheet di file .xlsx agar sama dengan Google Sheet. */
export const SHEETS: { id: SheetId; label: string; name: string }[] = [
  { id: "transaksi", label: "Catat Transaksi", name: "Data_Transaksi" },
  { id: "persetujuan", label: "Persetujuan Kas", name: "Persetujuan_Kas" },
  { id: "aruskas", label: "Ringkasan Keuangan", name: "Arus_Kas_&_Laba_Rugi" },
  { id: "syirkah", label: "Bagi Hasil Tim", name: "Bagi_Hasil_Syirkah" },
  { id: "sewa", label: "Langganan Sewa", name: "Tracker_Sewa_Terkelola" },
  { id: "harga", label: "Daftar Harga", name: "Master_Harga_&_Bundling" },
  { id: "sampah", label: "Sampah & Arsip", name: "Sampah_&_Arsip" },
];

export async function apiJson<T>(url: string, init?: RequestInit): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  try {
    const res = await fetch(url, { ...init, headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) } });
    const data = await res.json().catch(() => null);
    if (!res.ok) return { ok: false, error: data?.error ?? `Permintaan gagal (${res.status}).` };
    return { ok: true, data: data as T };
  } catch {
    return { ok: false, error: "Koneksi terputus. Periksa jaringan lalu coba lagi." };
  }
}
