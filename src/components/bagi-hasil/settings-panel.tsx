"use client";

import React, { useState } from "react";
import { CheckCircle2, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import { DEFAULT_SYIRKAH_CONFIG, POOL_MODE_LABEL, validateConfig, type PoolMode, type SyirkahConfigValues } from "@/lib/syirkahCalculator";
import { BTN_PRIMARY, BTN_SECONDARY, CARD, Field, fmtDateTime, Notice, pctText, PctInput, type ConfigDTO } from "./bh-ui";

const PARTS: Array<{ key: keyof SyirkahConfigValues; label: string; hint: string }> = [
  { key: "executorPct", label: "Eksekutor", hint: "Pelaksana layanan (dibagi per layanan & bobot realisasi)" },
  { key: "closerPct", label: "Closer", hint: "Penutup penjualan / Co-Closing" },
  { key: "cofounderPoolPct", label: "Pool Co-Founder", hint: "Dibagi rata sesuai mode di bawah" },
  { key: "zakatPct", label: "Zakat", hint: "Ditunaikan dari laba bersih" },
  { key: "studioReservePct", label: "Kas Studio", hint: "Cadangan operasional & pertumbuhan" },
];

export function SettingsPanel({ config, onSaved }: { config: ConfigDTO; onSaved: (c: ConfigDTO) => void }) {
  const [v, setV] = useState<SyirkahConfigValues>(() => ({ ...config }));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "rose" | "emerald"; text: string } | null>(null);
  const err = validateConfig(v);
  const total = Math.round(PARTS.reduce((a, p) => a + (v[p.key] as number), 0) * 100) / 100;
  const set = (k: keyof SyirkahConfigValues, n: number | PoolMode) => setV((cur) => ({ ...cur, [k]: n }));

  async function save() {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/bagi-hasil/config", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(v) });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) return setMsg({ tone: "rose", text: body.error ?? "Gagal menyimpan pengaturan." });
      onSaved(body.config);
      setMsg({ tone: "emerald", text: "Pengaturan tersimpan. Perhitungan lama tetap memakai rasio saat dibuat." });
    } catch {
      setMsg({ tone: "rose", text: "Koneksi bermasalah. Coba lagi." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)]" data-bh-settings="">
      <section className={cn(CARD, "space-y-4")}>
        <div>
          <h3 className="font-heading text-[16px] font-bold text-[#111C18]">Rasio Opsi B (default)</h3>
          <p className="text-[13px] text-[#64748B]">Total lima porsi wajib tepat 100%. Setiap perhitungan membekukan salinan rasio saat dibuat.</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {PARTS.map((p) => (
            <Field key={p.key} label={p.label} hint={p.hint}>
              <PctInput label={`Persentase ${p.label}`} value={v[p.key] as number} onChange={(n) => set(p.key, n)} data-bh-cfg={p.key} />
            </Field>
          ))}
        </div>
        <div className={cn("flex items-center gap-2 rounded-2xl px-3 py-2.5 text-[14px] font-semibold", total === 100 ? "bg-[#E3F4EA] text-[#14532D]" : "bg-[#FDF1DC] text-[#92400E]")} data-bh-cfg-total={total}>
          {total === 100 ? <CheckCircle2 className="h-4 w-4" aria-hidden /> : <TriangleAlert className="h-4 w-4" aria-hidden />}
          Total {pctText(total)} {total === 100 ? "✓" : "— harus tepat 100%"}
        </div>
      </section>
      <section className={cn(CARD, "space-y-4")}>
        <h3 className="font-heading text-[16px] font-bold text-[#111C18]">Sewa Terkelola & Pool</h3>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Closer recurring" hint="Bulan 2 s.d. batas">
            <PctInput label="Persentase Closer recurring" value={v.recurringCloserPct} onChange={(n) => set("recurringCloserPct", n)} data-bh-cfg="recurringCloserPct" />
          </Field>
          <Field label="Batas bulan" hint="Setelahnya ke Kas Studio">
            <input className="h-11 w-full rounded-xl border border-[#0F4C3A]/15 bg-white px-3 text-right text-[16px] tabular-nums outline-none focus:border-[#0F4C3A]/40 md:h-10 md:text-[14px]" inputMode="numeric" value={v.recurringCloserMonths || ""} onChange={(e) => set("recurringCloserMonths", Number(e.target.value.replace(/\D/g, "").slice(0, 2)) || 0)} aria-label="Batas bulan komisi recurring" data-bh-cfg="recurringCloserMonths" />
          </Field>
        </div>
        <fieldset className="space-y-2">
          <legend className="text-[12.5px] font-semibold text-[#475569]">Mode Pool Co-Founder</legend>
          {(Object.keys(POOL_MODE_LABEL) as PoolMode[]).map((m) => (
            <label key={m} className={cn("flex min-h-[48px] cursor-pointer items-center gap-3 rounded-2xl border px-3", v.poolDistributionMode === m ? "border-[#0F4C3A] bg-[#EEF5F2]" : "border-[#E2EAE6]")}>
              <input type="radio" name="pool-mode" className="h-5 w-5 accent-[#0F4C3A]" checked={v.poolDistributionMode === m} onChange={() => set("poolDistributionMode", m)} data-bh-cfg-mode={m} />
              <span className="text-[14px] font-medium text-[#111C18]">{POOL_MODE_LABEL[m]}</span>
            </label>
          ))}
        </fieldset>
        {config.updatedAt && <p className="text-[12px] text-[#64748B]">Terakhir diubah {config.updatedByName ?? "–"} · {fmtDateTime(config.updatedAt)}</p>}
        {err && total === 100 && <Notice tone="amber">{err}</Notice>}
        {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className={BTN_SECONDARY} onClick={() => setV({ ...DEFAULT_SYIRKAH_CONFIG })}>Kembalikan Opsi B</button>
          <button type="button" className={BTN_PRIMARY} disabled={busy || !!err} onClick={() => void save()} data-bh-cfg-save="">{busy ? "Menyimpan…" : "Simpan Pengaturan"}</button>
        </div>
      </section>
    </div>
  );
}
