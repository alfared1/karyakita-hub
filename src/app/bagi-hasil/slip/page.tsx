import React from "react";
import { redirect } from "next/navigation";
import { getActiveSession } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { canMakeSyirkah, canViewSyirkah, loadSyirkahUser } from "@/lib/syirkah-server";
import { PROJECT_TYPE_LABEL, type RoleCategory } from "@/lib/syirkahCalculator";
import { KaryaLogo } from "@/components/shared/karya-logo";
import { PrintButton } from "@/components/bagi-hasil/print-button";

export const dynamic = "force-dynamic";
export const metadata = { title: "Slip Bagi Hasil Syirkah — KaryaKita Hub" };

const idr = (n: number) => `Rp${Math.round(n).toLocaleString("id-ID")}`;
const DATE = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta" });
const DT = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" });
const ROLE: Record<RoleCategory, string> = { EXECUTOR: "Eksekutor", CLOSER: "Closer", COFOUNDER_POOL: "Pool Co-Founder", ZAKAT: "Zakat", STUDIO_KAS: "Kas Studio" };
const pct = (n: number) => `${n.toLocaleString("id-ID", { maximumFractionDigits: 2 })}%`;

/**
 * Slip Bagi Hasil (A4 potret) untuk satu proyek (`?id=`) atau rekap semua proyek terkunci.
 * Co-Founder hanya dapat mencetak slip miliknya; CFO/CEO boleh memilih penerima lewat `?user=`.
 */
export default async function SlipPage({ searchParams }: { searchParams: Promise<{ id?: string; user?: string }> }) {
  const sp = await searchParams;
  const session = await getActiveSession();
  if (!session?.user?.id) redirect("/login");
  const viewer = await loadSyirkahUser(session.user.id);
  if (!viewer || !canViewSyirkah(viewer)) redirect("/bagi-hasil");
  const targetId = sp.user && canMakeSyirkah(viewer.role) && /^[A-Za-z0-9_-]{6,40}$/.test(sp.user) ? sp.user : viewer.id;
  const target = await prisma.user.findUnique({ where: { id: targetId }, select: { id: true, name: true, fullName: true, title: true, unit: true } });
  if (!target) redirect("/bagi-hasil");
  const recordId = sp.id && /^[A-Za-z0-9_-]{6,40}$/.test(sp.id) ? sp.id : null;

  const records = await prisma.profitShareRecord.findMany({
    where: { deletedAt: null, status: { in: ["APPROVED_LOCKED", "DISBURSED"] }, allocations: { some: { userId: target.id } }, ...(recordId ? { id: recordId } : {}) },
    orderBy: { approvedAt: "asc" },
    include: {
      allocations: { where: { userId: target.id }, orderBy: { order: "asc" } },
      createdBy: { select: { name: true, fullName: true } },
      submittedBy: { select: { name: true, fullName: true } },
      approvedBy: { select: { name: true, fullName: true } },
    },
  });
  const total = records.reduce((s, r) => s + r.allocations.reduce((a, x) => a + x.amountIdr, 0), 0);
  const paid = records.reduce((s, r) => s + r.allocations.filter((x) => x.paidAt).reduce((a, x) => a + x.amountIdr, 0), 0);
  const single = recordId ? records[0] : null;
  const number = single ? `SLIP-${single.id.slice(-8).toUpperCase()}-${target.id.slice(-4).toUpperCase()}` : `REKAP-${target.id.slice(-6).toUpperCase()}`;
  const now = new Date();
  const nm = (u: { name: string; fullName: string } | null) => (u ? u.fullName || u.name : "–");

  return (
    <main className="kk-keep-light min-h-screen bg-[#EEF2F0] py-6 print:bg-white print:py-0" data-slip-page="">
      <style>{`@media print { @page { size: A4 portrait; margin: 14mm; } body { background: #fff !important; } [data-slip-sheet] { box-shadow: none !important; border: 0 !important; padding: 0 !important; max-width: none !important; } }`}</style>
      <div className="mx-auto mb-4 flex max-w-[794px] flex-wrap items-center gap-2 px-4 print:hidden">
        <a href="/bagi-hasil" className="inline-flex min-h-[44px] items-center justify-center whitespace-nowrap rounded-2xl border border-[#0F4C3A]/20 bg-white px-4 text-[14px] font-semibold text-[#0F4C3A]">Kembali</a>
        <PrintButton />
      </div>
      <article data-slip-sheet="" className="mx-auto max-w-[794px] bg-white p-6 text-[#111C18] shadow-sm sm:p-10" style={{ printColorAdjust: "exact", WebkitPrintColorAdjust: "exact" }}>
        <header className="flex items-start gap-4 border-b-2 border-[#0F4C3A] pb-4">
          <KaryaLogo size={52} />
          <div className="min-w-0 flex-1">
            <p className="font-heading text-[18px] font-bold text-[#0F4C3A]">KaryaKita AI &amp; Venture Studio</p>
            <p className="text-[11.5px] leading-snug text-[#475569]">Rekening BSI 7350300672 a.n. Syauqi Muhammad Al Fatih · QRIS Resmi KaryaKita (0% Admin)</p>
          </div>
          <div className="text-right">
            <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">No. Slip</p>
            <p className="font-mono text-[12px] font-semibold">{number}</p>
          </div>
        </header>

        <h1 className="mt-5 font-heading text-[20px] font-bold">{single ? "Slip Bagi Hasil Syirkah" : "Rekap Slip Bagi Hasil Syirkah"}</h1>
        <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1.5 text-[13px]">
          <div><dt className="text-[#64748B]">Penerima</dt><dd className="font-semibold" data-slip-recipient="">{target.fullName || target.name}</dd></div>
          <div><dt className="text-[#64748B]">Peran</dt><dd className="font-semibold">Co-Founder{target.title ? ` · ${target.title}` : ""}</dd></div>
          <div><dt className="text-[#64748B]">{single ? "Proyek" : "Cakupan"}</dt><dd className="font-semibold">{single ? `${single.title} — ${single.clientName}` : `${records.length} proyek terkunci`}</dd></div>
          <div><dt className="text-[#64748B]">Dicetak</dt><dd className="font-semibold tabular-nums">{DT.format(now)} WIB</dd></div>
        </dl>

        {records.length === 0 ? (
          <p className="mt-8 rounded-xl border border-[#E2EAE6] p-4 text-[13px] text-[#475569]" data-slip-empty="">Belum ada perhitungan terkunci yang melibatkan penerima ini.</p>
        ) : (
          <table className="mt-6 w-full border-collapse text-[12.5px]" data-slip-table="">
            <thead>
              <tr className="border-b border-[#CBD5D0] text-left text-[11px] font-semibold uppercase tracking-[0.04em] text-[#475569]">
                <th className="py-2 pr-2">Proyek</th>
                <th className="py-2 pr-2">Porsi</th>
                <th className="py-2 pr-2 text-right">Efektif</th>
                <th className="py-2 pr-2 text-right">Nominal</th>
                <th className="py-2">Status</th>
              </tr>
            </thead>
            <tbody>
              {records.flatMap((r) =>
                r.allocations.map((a, i) => (
                  <tr key={a.id} className="border-b border-[#EDF2EF] align-top" style={{ breakInside: "avoid" }}>
                    <td className="py-2 pr-2">
                      {i === 0 && (
                        <>
                          <span className="font-semibold">{r.title}</span>
                          <span className="block text-[11px] text-[#64748B]">{PROJECT_TYPE_LABEL[r.projectType]} · laba bersih {idr(r.netProfit)}</span>
                        </>
                      )}
                    </td>
                    <td className="py-2 pr-2">
                      {ROLE[a.roleCategory]}
                      {a.serviceUnit ? ` · ${a.serviceUnit}` : ""}
                      {!a.isActiveSyirkah && <span className="block text-[11px] text-[#B45309]">Non-Aktif: {a.inactiveReason}</span>}
                    </td>
                    <td className="py-2 pr-2 text-right tabular-nums">{pct(a.effectivePct)}</td>
                    <td className="py-2 pr-2 text-right font-semibold tabular-nums">{idr(a.amountIdr)}</td>
                    <td className="py-2 text-[11.5px]">{a.paidAt ? `Cair ${DATE.format(a.paidAt)}` : a.held ? "Menunggu Pelunasan & BAST" : a.amountIdr === 0 ? "Dialihkan ke Kas" : "Menunggu pencairan"}</td>
                  </tr>
                ))
              )}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-[#0F4C3A] font-bold">
                <td className="py-2.5" colSpan={3}>Total bagi hasil</td>
                <td className="py-2.5 pr-2 text-right tabular-nums" data-slip-total={total}>{idr(total)}</td>
                <td className="py-2.5 text-[11.5px] font-semibold">Cair {idr(paid)}</td>
              </tr>
            </tfoot>
          </table>
        )}

        <section className="mt-6 grid gap-3 sm:grid-cols-2 print:grid-cols-2" style={{ breakInside: "avoid" }}>
          <div className="rounded-xl border border-[#E2EAE6] p-3 text-[12px]" data-slip-verification="">
            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.05em] text-[#475569]">Status verifikasi</p>
            {single ? (
              <ul className="space-y-1">
                <li>Disusun CFO: <b>{nm(single.submittedBy ?? single.createdBy)}</b>{single.submittedAt ? ` · ${DATE.format(single.submittedAt)}` : ""}</li>
                <li>Disetujui &amp; dikunci CEO: <b>{nm(single.approvedBy)}</b>{single.approvedAt ? ` · ${DATE.format(single.approvedAt)}` : ""}</li>
                <li>Status: <b>{single.status === "DISBURSED" ? "Sudah Dicairkan" : "Terkunci, menunggu pencairan"}</b></li>
              </ul>
            ) : (
              <p>Seluruh baris berasal dari perhitungan berstatus <b>Terkunci</b> atau <b>Sudah Dicairkan</b> yang disusun CFO dan disetujui CEO (Maker-Checker).</p>
            )}
          </div>
          <div className="rounded-xl border border-[#E2EAE6] bg-[#F8FAF9] p-3 text-[11.5px] leading-relaxed text-[#334155]" data-slip-akad="">
            <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.05em] text-[#475569]">Akad Syirkah &lsquo;Abdan</p>
            Bagi hasil ini merupakan pembagian keuntungan atas kerja sama keahlian dan tenaga para mitra pendiri KaryaKita (Syirkah &lsquo;Abdan), dihitung dari laba bersih
            setelah biaya at-cost, dengan nisbah yang disepakati bersama. Zakat 2,5% ditunaikan dari laba bersih dan Kas Studio disisihkan untuk keberlanjutan usaha.
          </div>
        </section>
        <p className="mt-6 text-center text-[10.5px] text-[#64748B]">Dokumen dibuat otomatis oleh KaryaKita Hub. Pencairan resmi hanya melalui BSI 7350300672 atau QRIS Resmi KaryaKita.</p>
      </article>
    </main>
  );
}
