"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Check, Copy, ExternalLink, MapPin, Search, UserRound } from "lucide-react";
import { cn } from "@/lib/utils";

/** Detail kontak calon klien yang dicatat tim internal KaryaKita (CRM internal). */
export interface LeadContactValue {
  contactName: string;
  leadSource: string;
  contactChannel: string;
  contactAddress: string;
}

export const emptyLeadContact = (): LeadContactValue => ({ contactName: "", leadSource: "", contactChannel: "", contactAddress: "" });

export const leadContactFrom = (l: { contactName?: string | null; leadSource?: string | null; contactChannel?: string | null; contactAddress?: string | null }): LeadContactValue => ({
  contactName: l.contactName ?? "",
  leadSource: l.leadSource ?? "",
  contactChannel: l.contactChannel ?? "",
  contactAddress: l.contactAddress ?? "",
});

export const leadContactPayload = (v: LeadContactValue) => ({
  contactName: v.contactName.trim() || null,
  leadSource: v.leadSource.trim() || null,
  contactChannel: v.contactChannel.trim() || null,
  contactAddress: v.contactAddress.trim() || null,
});

const MAPS_URL_RE = /^https?:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps|(www\.)?google\.[a-z.]+\/maps|maps\.google\.[a-z.]+)/i;
export const isMapsUrl = (v: string | null | undefined) => !!v && MAPS_URL_RE.test(v.trim());
export const mapsSearchUrl = (address: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address.trim())}`;

const PH = "placeholder:text-slate-400 dark:placeholder:text-slate-500";
const FIELD = cn(
  "block min-h-[44px] w-full rounded-[12px] border border-transparent bg-[#F5F5F7]/90 px-3.5 py-2.5 text-base text-[#1D1D1F] outline-none transition-all focus:border-[#0F4C3A]/35 focus:bg-white focus:ring-2 focus:ring-[#0F4C3A]/15 md:text-[14px] dark:bg-white/[0.06] dark:text-white dark:focus:bg-white/[0.08]",
  PH
);
const LABEL = "mb-1.5 block text-[12.5px] font-semibold text-[#3A3A3C] dark:text-slate-300";

/** Isian Detail Kontak (Tambah & Edit Prospek). */
export function LeadContactFields({ idPrefix, value, onChange }: { idPrefix: string; value: LeadContactValue; onChange: (v: LeadContactValue) => void }) {
  const set = (k: keyof LeadContactValue, v: string) => onChange({ ...value, [k]: v });
  const area = useRef<HTMLTextAreaElement>(null);
  const grow = useCallback(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight + 2, 220)}px`;
  }, []);
  useLayoutEffect(grow, [grow, value.contactAddress]);

  return (
    <fieldset className="space-y-3" data-lead-contact-fields={idPrefix}>
      <legend className="mb-2 text-[13px] font-semibold text-[#0F4C3A] dark:text-emerald-300">Detail Kontak</legend>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div className="min-w-0">
          <label htmlFor={`${idPrefix}-cname`} className={LABEL}>Nama PIC Calon Klien &amp; Jabatan</label>
          <input id={`${idPrefix}-cname`} value={value.contactName} maxLength={120} onChange={(e) => set("contactName", e.target.value)} placeholder="Contoh: Pak Budi (Owner) / Ustadz Ahmad (Wakasek)" className={FIELD} data-lead-field="contactName" />
        </div>
        <div className="min-w-0">
          <label htmlFor={`${idPrefix}-contact`} className={LABEL}>Kontak Aktif Calon Klien (WA / IG / Email)</label>
          <input id={`${idPrefix}-contact`} value={value.contactChannel} maxLength={160} onChange={(e) => set("contactChannel", e.target.value)} placeholder="Contoh: WA 0812-3456-7890 · IG @namausaha · email@usaha.id" className={FIELD} data-lead-field="contactChannel" />
        </div>
      </div>
      <div className="min-w-0">
        <label htmlFor={`${idPrefix}-source`} className={LABEL}>Sumber / Jalur Perkenalan Prospek</label>
        <input id={`${idPrefix}-source`} value={value.leadSource} maxLength={160} onChange={(e) => set("leadSource", e.target.value)} placeholder="Contoh: Kunjungan lapangan (canvassing), DM IG, kenalan kampus, atau rekomendasi klien" className={FIELD} data-lead-field="leadSource" />
      </div>
      <div className="min-w-0">
        <label htmlFor={`${idPrefix}-address`} className={LABEL}>Alamat Kontak / Lokasi Calon Klien</label>
        <textarea
          ref={area}
          id={`${idPrefix}-address`}
          rows={2}
          value={value.contactAddress}
          maxLength={500}
          onChange={(e) => set("contactAddress", e.target.value)}
          placeholder="Contoh: Jl. Raya Pajajaran No. 45, Bogor Tengah — atau tempel link Google Maps"
          className={cn(FIELD, "resize-none overflow-hidden leading-relaxed")}
          data-lead-field="contactAddress"
        />
        <p className="mt-1.5 text-[12px] leading-snug text-[#6E6E73] dark:text-slate-400">
          Catat alamat lengkap atau link Maps agar tim lain mudah saat follow-up atau kunjungan lapangan.
        </p>
      </div>
    </fieldset>
  );
}

/** Tombol pintasan alamat: Buka/Cari di Maps + Salin (simetris 2 kolom). */
export function LeadAddressActions({ address }: { address: string }) {
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(t);
  }, [copied]);
  const link = isMapsUrl(address);
  const href = link ? address.trim() : mapsSearchUrl(address);
  const btn =
    "inline-flex h-11 w-full min-w-0 items-center justify-center gap-1.5 rounded-2xl px-3 text-[13px] font-semibold transition active:scale-[0.99] md:h-9 md:rounded-xl";
  return (
    <div className="space-y-1.5">
      <div className="grid w-full grid-cols-2 gap-2" data-lead-address-actions="">
        <a href={href} target="_blank" rel="noopener noreferrer nofollow" className={cn(btn, "bg-[#0F4C3A] text-white hover:bg-[#15634D]")} data-lead-maps={link ? "open" : "search"}>
          {link ? <ExternalLink className="h-4 w-4 shrink-0" /> : <Search className="h-4 w-4 shrink-0" />}
          <span className="truncate">{link ? "Buka di Google Maps" : "Cari di Maps"}</span>
        </a>
        <button
          type="button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(address.trim());
              setCopied(true);
              setFailed(false);
            } catch {
              setFailed(true);
            }
          }}
          className={cn(btn, "border border-[#0F4C3A]/15 bg-[#F2F7F5] text-[#0F4C3A] hover:bg-[#EEF5F2] dark:border-white/10 dark:bg-white/[0.08] dark:text-white")}
          data-lead-copy-address=""
        >
          {copied ? <Check className="h-4 w-4 shrink-0" /> : <Copy className="h-4 w-4 shrink-0" />}
          <span className="truncate">{copied ? "Tersalin ✓" : link ? "Salin Tautan" : "Salin Alamat"}</span>
        </button>
      </div>
      {failed && <p role="alert" className="text-[12px] font-medium text-[#B45309]">Browser menolak akses clipboard. Salin manual dari kolom alamat.</p>}
    </div>
  );
}

/** Blok ringkas Detail Kontak Calon Klien di panel Detail Prospek. */
export function LeadContactSummary({
  lead,
}: {
  lead: { contactName?: string | null; leadSource?: string | null; contactChannel?: string | null; contactAddress?: string | null; createdByName?: string | null; pic: { name: string } };
}) {
  const row = (label: string, value: string | null | undefined, key: string) => (
    <div className="min-w-0" data-lead-summary={key}>
      <dt className="text-[11.5px] font-medium text-[#6E6E73]">{label}</dt>
      <dd className={cn("mt-0.5 break-words text-[13.5px] leading-snug", value?.trim() ? "text-[#1D1D1F] dark:text-white" : "text-[#AEAEB2]")}>{value?.trim() || "Belum dicatat"}</dd>
    </div>
  );
  const address = lead.contactAddress?.trim() ?? "";
  return (
    <section className="space-y-3 rounded-2xl border border-[#0F4C3A]/10 bg-white p-4 dark:border-white/10 dark:bg-white/[0.03]" data-lead-contact-summary="">
      <h4 className="flex items-center gap-1.5 text-[13px] font-semibold text-[#0F4C3A] dark:text-emerald-300">
        <UserRound className="h-4 w-4" strokeWidth={1.9} /> Detail Kontak Calon Klien
      </h4>
      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {row("Nama PIC Calon Klien", lead.contactName, "name")}
        {row("Kontak Aktif", lead.contactChannel, "contact")}
        <div className="sm:col-span-2">{row("Sumber / Jalur Perkenalan", lead.leadSource, "source")}</div>
      </dl>
      <div className="space-y-2" data-lead-summary="address">
        <p className="text-[11.5px] font-medium text-[#6E6E73]">Alamat Kontak / Lokasi</p>
        <p className={cn("flex items-start gap-1.5 text-[13.5px] leading-snug", address ? "text-[#1D1D1F] dark:text-white" : "text-[#AEAEB2]")}>
          <MapPin className={cn("mt-0.5 h-4 w-4 shrink-0", address ? "text-[#0F4C3A]" : "text-[#AEAEB2]")} strokeWidth={1.9} />
          <span className="min-w-0 break-words [overflow-wrap:anywhere]" data-lead-address-text="">{address || "Alamat belum dicatat"}</span>
        </p>
        {address && <LeadAddressActions address={address} />}
      </div>
      <p className="border-t border-black/[0.05] pt-2.5 text-[12px] text-[#6E6E73] dark:border-white/10" data-lead-owner="">
        Dipegang oleh <span className="font-semibold text-[#1D1D1F] dark:text-white">{lead.pic.name}</span>
        {lead.createdByName ? (
          <>
            {" "}· Dicatat oleh <span className="font-semibold text-[#1D1D1F] dark:text-white">{lead.createdByName}</span>
          </>
        ) : null}
      </p>
    </section>
  );
}
