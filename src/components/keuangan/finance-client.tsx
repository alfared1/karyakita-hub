"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowDownUp,
  Check,
  ChevronRight,
  ExternalLink,
  HeartHandshake,
  Plus,
  ShieldCheck,
  Wallet,
  X,
} from "lucide-react";
import { FinanceStatus, FinanceType, Role } from "@prisma/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Textarea } from "@/components/ui/textarea";
import { UserAvatar } from "@/components/shared/user-avatar";
import { M_ROW, MBadge, MobilePrimaryButton, MobileSheet, RoundAction } from "@/components/shared/mobile-sheet";
import {
  ContextualEmptyGuide,
  ContextualTipBanner,
} from "@/components/shared/contextual-guide";
import { notifyWorkspaceMutation } from "@/components/shared/auto-live-sync";
import {
  FINANCE_STATUS_META,
  FINANCE_TYPE_META,
  GRADUATION_CASH_TARGET_IDR,
} from "@/lib/constants";
import { cn, formatRupiah, formatTanggalSingkat } from "@/lib/utils";
import { createFinanceSchema } from "@/lib/validators";

export interface FinanceItem {
  id: string;
  type: FinanceType;
  amount: number;
  description: string;
  proofUrl: string;
  createdById: string;
  approvedById: string | null;
  status: FinanceStatus;
  createdAt: string;
  createdBy: {
    id: string;
    name: string;
    fullName: string;
    division: string;
    avatarColor: string;
  };
  approvedBy: {
    id: string;
    name: string;
    fullName: string;
  } | null;
}

interface FinanceClientProps {
  initialRecords: FinanceItem[];
  currentUser: {
    id: string;
    role: Role;
  };
}

type FilterKey = "ALL" | "PENDING" | FinanceType;

export function FinanceClient({ initialRecords, currentUser }: FinanceClientProps) {
  const router = useRouter();
  const [records, setRecords] = useState<FinanceItem[]>(initialRecords);
  const [filter, setFilter] = useState<FilterKey>("ALL");
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    setRecords(initialRecords);
  }, [initialRecords]);

  // Modal create
  const [createOpen, setCreateOpen] = useState(false);
  const [newType, setNewType] = useState<FinanceType>(FinanceType.INCOME);
  const [newAmount, setNewAmount] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newProofUrl, setNewProofUrl] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const canApprove =
    currentUser.role === Role.SUPER_ADMIN || currentUser.role === Role.FINANCE_ADMIN;

  const summary = useMemo(() => {
    let income = 0;
    let expense = 0;
    let zakat = 0;
    let pending = 0;

    for (const r of records) {
      if (r.status === FinanceStatus.PENDING) {
        pending += 1;
        continue;
      }
      if (r.status !== FinanceStatus.APPROVED) continue;
      if (r.type === FinanceType.INCOME) income += r.amount;
      if (r.type === FinanceType.EXPENSE) expense += r.amount;
      if (r.type === FinanceType.ZAKAT_INFAQ) zakat += r.amount;
    }

    const net = income - expense - zakat;
    const zakatAllowance = Math.max(0, Math.round(net * 0.025));
    const targetPct = Math.min(
      100,
      Math.max(0, Math.round((net / GRADUATION_CASH_TARGET_IDR) * 100))
    );

    return { income, expense, zakat, zakatAllowance, net, pending, targetPct };
  }, [records]);

  const filteredRecords = useMemo(() => {
    return records.filter((r) => {
      if (filter === "ALL") return true;
      if (filter === "PENDING") return r.status === FinanceStatus.PENDING;
      return r.type === filter;
    });
  }, [records, filter]);

  async function handleReview(id: string, status: "APPROVED" | "REJECTED") {
    setProcessingId(id);
    setActionError(null);
    try {
      const res = await fetch(`/api/finance/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = await res.json();
      if (!res.ok) {
        setActionError(data.error ?? "Gagal memproses persetujuan transaksi.");
        return;
      }
      setRecords((prev) => prev.map((r) => (r.id === id ? data.record : r)));
      notifyWorkspaceMutation();
      router.refresh();
    } catch {
      setActionError("Gangguan koneksi saat memproses verifikasi.");
    } finally {
      setProcessingId(null);
    }
  }

  async function handleCreateFinance(e: React.FormEvent) {
    e.preventDefault();
    const payload = {
      type: newType,
      amount: Number(newAmount),
      description: newDescription,
      proofUrl: newProofUrl,
    };

    const parsed = createFinanceSchema.safeParse(payload);
    if (!parsed.success) {
      setCreateError(parsed.error.issues[0]?.message ?? "Periksa kembali data transaksi.");
      return;
    }

    setCreating(true);
    setCreateError(null);

    try {
      const res = await fetch("/api/finance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setCreateError(data.error ?? "Gagal mencatat transaksi.");
        return;
      }

      setRecords((prev) => [data.record, ...prev]);
      setCreateOpen(false);
      setNewAmount("");
      setNewDescription("");
      setNewProofUrl("");
      notifyWorkspaceMutation();
      router.refresh();
    } catch {
      setCreateError("Gagal menghubungi server saat menyimpan transaksi.");
    } finally {
      setCreating(false);
    }
  }

  const hasOwnPendingRecord = records.some(
    (item) => item.status === FinanceStatus.PENDING && item.createdById === currentUser.id
  );

  return (
    <div className="space-y-6">
      {/* 3 Kartu KPI Keuangan */}
      <section className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4">
        <div className="apple-card p-5 max-md:rounded-2xl max-md:p-3.5 max-md:shadow-[0_2px_10px_-4px_rgba(15,76,58,0.08)]">
          <div className="flex items-center justify-between max-md:flex-row-reverse max-md:justify-end max-md:gap-2.5">
            <span className="text-[13px] font-medium text-[#6E6E73] max-md:text-xs max-md:font-normal max-md:leading-snug max-md:text-[#64748B]">
              Saldo Kas Disetujui
            </span>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#EEF5F2] text-[#0F4C3A] max-md:h-9 max-md:w-9 max-md:rounded-full">
              <Wallet className="h-4 w-4" strokeWidth={1.75} />
            </span>
          </div>
          <p className="mt-3 font-heading text-[26px] font-bold text-[#1D1D1F] tabular-nums max-md:mt-2 max-md:text-base max-md:text-[#0F172A]">
            {formatRupiah(summary.net)}
          </p>
          <div className="mt-3 space-y-1.5">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#F0F0F3]">
              <div
                className="h-full rounded-full bg-[#0F4C3A] transition-all"
                style={{ width: `${summary.targetPct}%` }}
              />
            </div>
            <p className="text-[12px] text-[#6E6E73] tabular-nums max-md:text-[11.5px] max-md:leading-snug max-md:text-[#64748B]">
              {summary.targetPct}% dari target kemandirian Rp3.500.000
            </p>
          </div>
        </div>

        <div className="apple-card p-5 max-md:rounded-2xl max-md:p-3.5 max-md:shadow-[0_2px_10px_-4px_rgba(15,76,58,0.08)]">
          <div className="flex items-center justify-between max-md:flex-row-reverse max-md:justify-end max-md:gap-2.5">
            <span className="text-[13px] font-medium text-[#6E6E73] max-md:text-xs max-md:font-normal max-md:leading-snug max-md:text-[#64748B]">
              Arus Kas (Masuk &amp; Keluar)
            </span>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-700 max-md:h-9 max-md:w-9 max-md:rounded-full max-md:bg-[#EEF5F2] max-md:text-[#0F4C3A]">
              <ArrowDownUp className="h-4 w-4" strokeWidth={1.75} />
            </span>
          </div>
          <p className="mt-3 font-heading text-[24px] font-bold text-[#0F4C3A] tabular-nums max-md:mt-2 max-md:text-base">
            + {formatRupiah(summary.income)}
          </p>
          <p className="mt-3 text-[13px] text-[#6E6E73] tabular-nums max-md:mt-1.5 max-md:text-[11.5px] max-md:leading-snug max-md:text-[#64748B]">
            Pengeluaran disetujui:{" "}
            <span className="font-semibold text-[#1D1D1F]">
              - {formatRupiah(summary.expense)}
            </span>
          </p>
        </div>

        <div className="apple-card p-5 max-md:col-span-2 max-md:rounded-2xl max-md:p-3.5 max-md:shadow-[0_2px_10px_-4px_rgba(15,76,58,0.08)]">
          <div className="flex items-center justify-between max-md:flex-row-reverse max-md:justify-end max-md:gap-2.5">
            <span className="text-[13px] font-medium text-[#6E6E73] max-md:text-xs max-md:font-normal max-md:leading-snug max-md:text-[#64748B]">
              Sisihan Zakat &amp; Infaq (2,5%)
            </span>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#FEF3C7] text-[#B45309] max-md:h-9 max-md:w-9 max-md:rounded-full">
              <HeartHandshake className="h-4 w-4" strokeWidth={1.75} />
            </span>
          </div>
          <p className="mt-3 font-heading text-[24px] font-bold text-[#B45309] tabular-nums max-md:mt-2 max-md:text-base">
            {formatRupiah(summary.zakatAllowance)}
          </p>
          <p className="mt-3 text-[12.5px] text-[#6E6E73] tabular-nums max-md:mt-1.5 max-md:text-[11.5px] max-md:leading-snug max-md:text-[#64748B]">
            Sudah disalurkan: {formatRupiah(summary.zakat)} · {summary.pending} menunggu cek
          </p>
        </div>
      </section>

      {actionError && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-[13.5px] text-rose-700">
          {actionError}
        </div>
      )}

      <div className="apple-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <SegmentedControl
          value={filter}
          onChange={setFilter}
          options={[
            { value: "ALL", label: "Semua" },
            { value: "PENDING", label: `Menunggu Cek (${summary.pending})` },
            { value: FinanceType.INCOME, label: "Pemasukan" },
            { value: FinanceType.EXPENSE, label: "Pengeluaran" },
            { value: FinanceType.ZAKAT_INFAQ, label: "Zakat & Infaq" },
          ]}
        />

        <Button data-fab-action="" data-fab-label="Catat Transaksi" type="button" variant="filled" shape="capsule" onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" strokeWidth={1.75} />
          Catat Transaksi
        </Button>
      </div>

      {hasOwnPendingRecord && (
        <ContextualTipBanner
          tipId="keuangan-maker-checker"
          tone="amber"
          icon={<ShieldCheck className="h-4 w-4" strokeWidth={1.75} />}
          title="Menunggu Verifikasi Rekan (Prinsip Maker-Checker)"
          description="Anda memiliki transaksi berstatus Menunggu Cek. Sesuai aturan syariah Maker-Checker, pencatat transaksi tidak dapat menyetujui catatannya sendiri dan perlu diverifikasi oleh Admin Keuangan atau Super Admin lain."
        />
      )}

      {/* Tabel Bersih Tanpa Garis Vertikal (Tinggi Baris Lega 56px+) */}
      {records.length === 0 ? (
        <ContextualEmptyGuide
          icon={<Wallet className="h-5 w-5" strokeWidth={1.75} />}
          badgeLabel="Panduan Kontekstual · Keuangan & Kas"
          title="Belum Ada Catatan Kas Studio"
          description="Semua pemasukan DP klien, pengeluaran operasional, dan penyaluran Zakat/Infaq dicatat transparan dengan bukti transfer dan verifikasi Maker-Checker."
          steps={[
            "Catat transaksi beserta nominal dan tautan bukti transfer/nota",
            "Rekan Admin Keuangan atau Super Admin lain memverifikasi transaksi",
            "Sistem otomatis menghitung saldo bersih dan sisihan Zakat/Infaq 2,5%",
          ]}
          actionLabel="Catat Transaksi Pertama"
          onAction={() => setCreateOpen(true)}
        />
      ) : (
      <>
      {/* Mobile: daftar kartu sentuh + sheet detail dengan aksi Maker-Checker */}
      <ul className="divide-y divide-[#0F4C3A]/[0.06] overflow-hidden rounded-2xl border border-[#0F4C3A]/10 bg-white md:hidden" data-finance-mobile="">
        {filteredRecords.length === 0 ? (
          <li className="px-4 py-10 text-center text-[13px] text-[#64748B]">Belum ada catatan keuangan pada kategori ini.</li>
        ) : (
          filteredRecords.map((item) => {
            const statusTone = item.status === FinanceStatus.APPROVED ? "emerald" : item.status === FinanceStatus.PENDING ? "amber" : "slate";
            return (
              <li key={item.id}>
                <button type="button" className={M_ROW} onClick={() => setDetailId(item.id)} data-finance-card={item.id}>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-semibold text-[#0F172A]">{item.description}</span>
                    <span className="mt-0.5 block truncate text-xs tabular-nums text-[#64748B]">
                      {formatTanggalSingkat(item.createdAt)} · {FINANCE_TYPE_META[item.type].label} · {item.createdBy.name}
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1">
                    <span className={cn("text-[14px] font-bold tabular-nums", item.type === FinanceType.INCOME ? "text-[#0F4C3A]" : "text-[#B45309]")}>
                      {FINANCE_TYPE_META[item.type].sign}
                      {formatRupiah(item.amount)}
                    </span>
                    <MBadge tone={statusTone}>{FINANCE_STATUS_META[item.status].label}</MBadge>
                  </span>
                  <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-slate-400" />
                </button>
              </li>
            );
          })
        )}
      </ul>
      {(() => {
        const item = records.find((r) => r.id === detailId);
        const reviewable = item && item.status === FinanceStatus.PENDING && canApprove && item.createdById !== currentUser.id;
        return (
          <MobileSheet
            open={Boolean(item)}
            onOpenChange={(o) => !o && setDetailId(null)}
            title={item?.description ?? ""}
            description={item ? `${FINANCE_TYPE_META[item.type].label} · ${formatTanggalSingkat(item.createdAt)}` : undefined}
            dataSheet="finance-detail"
            floating={
              reviewable && item ? (
                <RoundAction label="Tolak transaksi" tone="amber" disabled={processingId === item.id} onClick={() => void handleReview(item.id, FinanceStatus.REJECTED)}>
                  <X className="h-[18px] w-[18px]" />
                </RoundAction>
              ) : undefined
            }
            footer={
              item ? (
                reviewable ? (
                  <MobilePrimaryButton disabled={processingId === item.id} onClick={() => void handleReview(item.id, FinanceStatus.APPROVED)}>
                    <Check className="h-4 w-4" /> Setujui Transaksi
                  </MobilePrimaryButton>
                ) : (
                  <MobilePrimaryButton onClick={() => window.open(item.proofUrl, "_blank", "noopener,noreferrer")}>
                    <ExternalLink className="h-4 w-4" /> Lihat Bukti Transfer
                  </MobilePrimaryButton>
                )
              ) : undefined
            }
          >
            {actionError && <p role="alert" className="mb-3 rounded-xl bg-[#FEF6E7] px-3 py-2 text-[13px] font-medium text-[#92400E]">{actionError}</p>}
            {item && (
              <dl className="divide-y divide-[#0F4C3A]/[0.06] rounded-2xl border border-[#0F4C3A]/10 text-[13.5px]">
                {[
                  ["Nominal", `${FINANCE_TYPE_META[item.type].sign} ${formatRupiah(item.amount)}`],
                  ["Status", FINANCE_STATUS_META[item.status].label],
                  ["Pencatat", item.createdBy.name],
                  ["Pemeriksa", item.approvedBy?.name ?? (item.status === FinanceStatus.PENDING ? (item.createdById === currentUser.id ? "Menunggu pemeriksa lain" : "Belum diperiksa") : "—")],
                ].map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-3 px-3.5 py-2.5">
                    <dt className="text-[#64748B]">{k}</dt>
                    <dd className="text-right font-semibold tabular-nums text-[#0F172A]">{v}</dd>
                  </div>
                ))}
              </dl>
            )}
          </MobileSheet>
        );
      })()}
      <div className="apple-card hidden overflow-hidden md:block">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-black/[0.06] bg-[#FAFAFB] text-[12px] font-semibold uppercase tracking-wider text-[#6E6E73]">
                <th className="px-5 py-3.5">Keterangan</th>
                <th className="px-4 py-3.5">Jenis</th>
                <th className="px-4 py-3.5">Nominal</th>
                <th className="px-4 py-3.5">Pencatat &amp; Bukti</th>
                <th className="px-4 py-3.5">Verifikasi Maker-Checker</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/[0.06] text-[14px]">
              {filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-[#6E6E73]">
                    Belum ada catatan keuangan pada kategori ini.
                  </td>
                </tr>
              ) : (
                filteredRecords.map((item) => {
                  const typeMeta = FINANCE_TYPE_META[item.type];
                  const statusMeta = FINANCE_STATUS_META[item.status];
                  const isSelfRecord = item.createdById === currentUser.id;

                  return (
                    <tr key={item.id} className="h-14 transition-colors hover:bg-[#FAFAFB]">
                      <td className="px-5 py-3.5">
                        <p className="font-medium text-[#1D1D1F]">{item.description}</p>
                        <p className="mt-0.5 text-[12px] text-[#6E6E73] tabular-nums">
                          {formatTanggalSingkat(item.createdAt)}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <Badge className={typeMeta.badgeClass}>{typeMeta.label}</Badge>
                      </td>
                      <td className="px-4 py-3.5 font-heading font-semibold tabular-nums">
                        <span
                          className={
                            item.type === FinanceType.INCOME
                              ? "text-[#0F4C3A]"
                              : "text-[#1D1D1F]"
                          }
                        >
                          {typeMeta.sign} {formatRupiah(item.amount)}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <UserAvatar
                            name={item.createdBy.name}
                            avatarColor={item.createdBy.avatarColor}
                            size="sm"
                          />
                          <div>
                            <p className="text-[13px] font-medium text-[#1D1D1F]">
                              {item.createdBy.name}
                            </p>
                            <a
                              href={item.proofUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-[12px] font-medium text-[#0F4C3A] hover:underline"
                            >
                              Lihat Bukti
                              <ExternalLink className="h-3 w-3" strokeWidth={1.75} />
                            </a>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge className={statusMeta.badgeClass}>{statusMeta.label}</Badge>

                          {item.status === FinanceStatus.PENDING && canApprove && !isSelfRecord && (
                            <div className="flex items-center gap-1.5">
                              <Button
                                type="button"
                                variant="filled"
                                shape="square"
                                size="sm"
                                disabled={processingId === item.id}
                                onClick={() => handleReview(item.id, FinanceStatus.APPROVED)}
                                className="h-8 px-3 text-[12px]"
                              >
                                <Check className="h-3.5 w-3.5" strokeWidth={1.75} />
                                Setujui
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="destructive"
                                shape="square"
                                disabled={processingId === item.id}
                                onClick={() => handleReview(item.id, FinanceStatus.REJECTED)}
                                className="h-8 px-3 text-[12px]"
                              >
                                <X className="h-3.5 w-3.5" strokeWidth={1.75} />
                                Tolak
                              </Button>
                            </div>
                          )}

                          {item.status === FinanceStatus.PENDING && isSelfRecord && (
                            <span className="text-[11.5px] text-[#6E6E73]">
                              Menunggu pemeriksa lain
                            </span>
                          )}

                          {item.approvedBy && item.status !== FinanceStatus.PENDING && (
                            <span className="text-[12px] text-[#6E6E73]">
                              oleh {item.approvedBy.name}
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
      </>
      )}

      {/* Modal Catat Transaksi */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Catat Transaksi Keuangan</DialogTitle>
            <DialogDescription>
              Setiap pengajuan berstatus Menunggu Cek sampai disetujui pemeriksa lain (Maker-Checker).
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateFinance} className="space-y-4">
            {createError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[13px] text-rose-700">
                {createError}
              </div>
            )}

            <div>
              <Label>Jenis Transaksi</Label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    FinanceType.INCOME,
                    FinanceType.EXPENSE,
                    FinanceType.ZAKAT_INFAQ,
                  ] as const
                ).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setNewType(t)}
                    className={cn(
                      "min-h-[44px] sm:min-h-0 rounded-[12px] px-3 py-2 text-[13px] font-medium transition-all active:scale-[0.97]",
                      newType === t
                        ? "bg-[#0F4C3A]/[0.12] text-[#0F4C3A] ring-2 ring-[#0F4C3A]/20"
                        : "bg-[#F5F5F7]/90 text-[#1D1D1F] hover:bg-[#ECECF0]"
                    )}
                  >
                    {FINANCE_TYPE_META[t].label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <Label htmlFor="finAmount">Nominal (Rupiah)</Label>
              <Input
                id="finAmount"
                type="number"
                min={1000}
                step={500}
                required
                value={newAmount}
                onChange={(e) => setNewAmount(e.target.value)}
                placeholder="Contoh: 500000"
                className="tabular-nums"
              />
            </div>

            <div>
              <Label htmlFor="finDesc">Keterangan Transaksi</Label>
              <Textarea
                id="finDesc"
                required
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                placeholder="Contoh: DP 50% Pembuatan Website Kafe Sentul"
              />
            </div>

            <div>
              <Label htmlFor="finProof">Link Bukti Transfer / Nota (Google Drive)</Label>
              <Input
                id="finProof"
                type="url"
                required
                value={newProofUrl}
                onChange={(e) => setNewProofUrl(e.target.value)}
                placeholder="https://drive.google.com/file/d/..."
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="plain" shape="roundedRect" onClick={() => setCreateOpen(false)}>
                Batal
              </Button>
              <Button type="submit" variant="filled" shape="roundedRect" disabled={creating}>
                {creating ? "Mengirim..." : "Ajukan Catatan"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
