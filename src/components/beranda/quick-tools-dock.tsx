"use client";

import React, { useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { PlatformLogo } from "@/components/beranda/platform-logo";
import { ROLE_ORDER, ROLE_TOOLS, SHARED_TOOLS, type RoleTool, type ToolAudience, type ToolRoleKey } from "@/lib/role-tools";
import { cn } from "@/lib/utils";

type Tab = "role" | "shared" | "all";

const PILL =
  "inline-flex h-9 shrink-0 items-center rounded-full px-3.5 text-[13px] font-semibold transition active:scale-[0.97] md:h-8 md:text-[12.5px]";
const PILL_ON = "bg-[#0F4C3A] text-white shadow-[0_2px_8px_-2px_rgba(15,76,58,0.35)] dark:bg-[#34D399] dark:text-[#08110E]";
const PILL_OFF = "bg-[#F2F7F5] text-[#0F4C3A] hover:bg-[#E6F0EC] dark:bg-white/[0.06] dark:text-slate-200 dark:hover:bg-white/[0.1]";

function ToolTile({ tool }: { tool: RoleTool }) {
  return (
    <a
      href={tool.href}
      target="_blank"
      rel="noopener noreferrer"
      title={`${tool.name} — ${tool.sub}`}
      className="group flex min-w-0 flex-col items-center rounded-2xl text-center outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/30 md:px-1 md:py-2 dark:focus-visible:ring-[#34D399]/40"
      data-tool-tile={tool.id}
    >
      <span
        className={cn(
          "relative flex h-14 w-14 items-center justify-center rounded-[18px] transition-all duration-200 sm:h-16 sm:w-16 sm:rounded-[20px]",
          "border border-[#0F4C3A]/[0.12] bg-gradient-to-b from-white to-[#F2F7F5] shadow-[0_4px_12px_rgba(15,76,58,0.06),inset_0_1px_0_rgba(255,255,255,0.95)]",
          "group-hover:-translate-y-0.5 group-hover:border-[#0F4C3A]/35 group-hover:shadow-[0_8px_20px_rgba(15,76,58,0.12)] group-active:scale-95",
          "dark:border-white/[0.14] dark:from-[#152822] dark:to-[#0E1C18] dark:shadow-[0_6px_16px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.14)] dark:group-hover:border-[#34D399]/40"
        )}
        data-tool-squircle=""
      >
        <PlatformLogo logo={tool.logo} />
        <ArrowUpRight
          className="absolute right-1 top-1 h-3 w-3 text-[#0F4C3A]/70 opacity-0 transition-opacity duration-200 md:group-hover:opacity-100 md:group-focus-visible:opacity-100 dark:text-[#34D399]"
          strokeWidth={2.4}
          aria-hidden="true"
        />
      </span>
      <span className="mt-1.5 w-full truncate text-[11px] font-medium leading-tight text-[#0F172A] sm:text-xs dark:text-[#F1F5F9]" data-tool-name="">
        {tool.name}
      </span>
      <span className="hidden w-full truncate text-[10.5px] leading-tight text-[#64748B] sm:block dark:text-[#94A3B8]" data-tool-sub="">
        {tool.sub}
      </span>
      <span className="sr-only">(buka di tab baru)</span>
    </a>
  );
}

/** Kartu Perangkat Kerja Cepat: pintasan platform kerja sesuai jabatan akun yang login. */
export function QuickToolsDock({ audience, canSeeAll }: { audience: ToolAudience; canSeeAll: boolean }) {
  const hasRole = audience !== "general";
  const [tab, setTab] = useState<Tab>(hasRole ? "role" : "shared");
  const [division, setDivision] = useState<ToolRoleKey>(hasRole ? (audience as ToolRoleKey) : "ceo");

  const tools =
    tab === "shared" ? SHARED_TOOLS : tab === "all" ? ROLE_TOOLS[division].tools : hasRole ? ROLE_TOOLS[audience as ToolRoleKey].tools : SHARED_TOOLS;

  const subtitle =
    tab === "shared"
      ? "Platform kolaborasi lintas tim untuk semua anggota"
      : tab === "all"
        ? `Alat kerja divisi ${ROLE_TOOLS[division].audience}`
        : `Alat kerja pilihan untuk ${ROLE_TOOLS[audience as ToolRoleKey].audience}`;

  const tabs: Array<[Tab, string]> = [
    ...(hasRole ? ([["role", "Untuk Role Saya"]] as Array<[Tab, string]>) : []),
    ["shared", "Alat Bersama"],
    ...(canSeeAll ? ([["all", "Semua Divisi"]] as Array<[Tab, string]>) : []),
  ];

  return (
    <section
      className="rounded-3xl border border-[#0F4C3A]/10 bg-white p-4 shadow-sm sm:p-5 dark:border-white/10 dark:bg-[#0C1714]"
      aria-labelledby="quick-tools-title"
      data-quick-tools={audience}
    >
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="min-w-0">
          <h2 id="quick-tools-title" className="font-heading text-[16px] font-bold tracking-[-0.01em] text-[#0F172A] sm:text-[17px] dark:text-white">
            Perangkat Kerja Cepat
          </h2>
          <p className="mt-0.5 truncate text-[12.5px] text-[#64748B] dark:text-[#94A3B8]" data-quick-tools-subtitle="">
            {subtitle}
          </p>
        </div>
        <div
          role="tablist"
          aria-label="Filter perangkat kerja"
          className="-mx-1 flex items-center gap-2 overflow-x-auto px-1 py-0.5 [scrollbar-width:none] md:mx-0 md:px-0 [&::-webkit-scrollbar]:hidden"
          data-quick-tools-tabs=""
        >
          {tabs.map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              onClick={() => setTab(key)}
              className={cn(PILL, tab === key ? PILL_ON : PILL_OFF)}
              data-quick-tab={key}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {tab === "all" && (
        <div
          className="-mx-1 mt-3 flex items-center gap-1.5 overflow-x-auto px-1 py-0.5 [scrollbar-width:none] md:mx-0 md:flex-wrap md:px-0 [&::-webkit-scrollbar]:hidden"
          aria-label="Pilih divisi"
          data-quick-divisions=""
        >
          {ROLE_ORDER.map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={division === key}
              onClick={() => setDivision(key)}
              className={cn(
                "inline-flex h-8 shrink-0 items-center rounded-full border px-3 text-[12px] font-medium transition active:scale-[0.97]",
                division === key
                  ? "border-[#0F4C3A]/30 bg-[#0F4C3A]/[0.08] text-[#0F4C3A] dark:border-[#34D399]/40 dark:bg-[#34D399]/10 dark:text-[#34D399]"
                  : "border-black/[0.06] bg-white text-[#475569] hover:border-[#0F4C3A]/20 dark:border-white/10 dark:bg-transparent dark:text-slate-300"
              )}
              data-quick-division={key}
            >
              {ROLE_TOOLS[key].label}
            </button>
          ))}
        </div>
      )}

      <div
        role="tabpanel"
        className="mt-4 grid grid-cols-4 gap-x-2.5 gap-y-4 md:grid-cols-5 md:gap-3.5 lg:grid-cols-6"
        data-quick-tools-grid=""
      >
        {tools.map((tool) => (
          <ToolTile key={tool.id} tool={tool} />
        ))}
      </div>
    </section>
  );
}
