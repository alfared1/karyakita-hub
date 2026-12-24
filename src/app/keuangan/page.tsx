import { redirect } from "next/navigation";
import { requirePageContext } from "@/lib/server-shell";
import { canReviewSubmissions } from "@/lib/finance-submissions";

export const dynamic = "force-dynamic";

/**
 * Modul lama Keuangan & Kas kini menyatu dengan Pembukuan: CEO & CFO langsung ke antrean Persetujuan Kas,
 * anggota lain ke Laporan Keuangan (tempat mengajukan transaksi).
 */
export default async function KeuanganPage() {
  const { user } = await requirePageContext();
  redirect(canReviewSubmissions(user.role) ? "/spreadsheets?tab=persetujuan" : "/laporan-keuangan");
}
