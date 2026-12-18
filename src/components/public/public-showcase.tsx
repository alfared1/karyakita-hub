import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  BriefcaseBusiness,
  CheckCircle2,
  CheckSquare,
  Columns3,
  GraduationCap,
  Lock,
  Search,
  ShieldCheck,
  Sparkles,
  Users,
  Wallet,
} from "lucide-react";
import { KaryaLogo } from "@/components/shared/karya-logo";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { BUSINESS_LINES } from "@/lib/team-profiles";

interface PublicShowcaseProps {
  isAuthenticated?: boolean;
}

const CORE_MODULES = [
  {
    title: "Beranda Ringkas (< 90 Detik)",
    desc: "Pantau progres tugas tim, jumlah prospek aktif, dan saldo kas studio beserta sisihan Zakat/Infaq 2,5% dalam satu layar tenang.",
    icon: Sparkles,
    badge: "Ringkasan",
  },
  {
    title: "Papan Tugas & Gerbang Bukti Drive",
    desc: "Mode Split Screen & Kanban 4 tahap dengan validasi otomatis: tugas tidak dapat diajukan selesai sebelum Link Google Drive dilampirkan.",
    icon: CheckSquare,
    badge: "Split Screen",
  },
  {
    title: "Program Kerja 7 Divisi",
    desc: "Transparansi rasio penyelesaian tugas masing-masing Co-Founder agar ritme kuliah dan proyek klien tetap seimbang.",
    icon: Users,
    badge: "Transparansi",
  },
  {
    title: "Prospek Klien Umpan Cepat",
    desc: "Pipeline Master-Detail untuk melacak calon mitra UMKM dari tahap Riset, Demo Siap, hingga Deal dengan 1 klik tautan demo.",
    icon: BriefcaseBusiness,
    badge: "CRM UMKM",
  },
  {
    title: "Keuangan Kas & Maker-Checker",
    desc: "Pencatatan pemasukan, pengeluaran, dan zakat berbasis bukti transfer. Pencatat tidak dapat menyetujui transaksinya sendiri.",
    icon: Wallet,
    badge: "Akuntabel",
  },
  {
    title: "Media & Laporan Monev",
    desc: "Dokumentasi eksposur media, Press Release, sakelar Mode Ujian (H-7 UTS/UAS), dan salin ringkasan laporan siap presentasi.",
    icon: BarChart3,
    badge: "Evaluasi",
  },
];

const TEAM_PUBLIC = [
  {
    name: "Alfatih",
    fullName: "Alfatih",
    role: "Chief Executive Officer (CEO) & Chief Technology/AI Officer (CTO)",
    focus: "Strategi Studio, Arsitektur Web (Lini 2) & AI Academy (Lini 5)",
    color: "#0F4C3A",
  },
  {
    name: "Ilham",
    fullName: "Ilham Akbar",
    role: "Chief Business Development & Data Officer (CBDO / CDO)",
    focus: "Kemitraan B2B, Validasi Pasar & Assist & Data (Lini 3)",
    color: "#0369A1",
  },
  {
    name: "Hilwa",
    fullName: "Hilwa",
    role: "Chief Operating Officer (COO) & Head of Project Management",
    focus: "Operasional & SLA (Lini 1–5) & Eksekusi Event (Lini 5)",
    color: "#14532D",
  },
  {
    name: "Syarah",
    fullName: "Syarah",
    role: "Chief Marketing & Brand Officer (CMO)",
    focus: "Branding, Pemasaran Digital Organik & Spesialis F&B (Lini 1 & 4)",
    color: "#BE185D",
  },
  {
    name: "Aywa",
    fullName: "Aywa",
    role: "Chief Revenue & Affiliate Growth Officer (CRO)",
    focus: "Monetisasi Affiliate & Omnichannel (Lini 3 & 4)",
    color: "#4338CA",
  },
  {
    name: "Novita",
    fullName: "Novita",
    role: "Chief Financial & Systems Promotion Officer (CFO / VP Growth Systems)",
    focus: "Keuangan Syariah Ultra-Lean, Data & Sistem Promosi (Lini 3–5)",
    color: "#B45309",
  },
  {
    name: "Ahmad",
    fullName: "Ahmad",
    role: "Creative Director & Lead Multimedia Producer",
    focus: "Produksi Visual, Desain Grafis, Figma & Video Editing (Lini 1 & 4)",
    color: "#0F766E",
  },
];

export function PublicShowcase({ isAuthenticated = false }: PublicShowcaseProps) {
  return (
    <div className="min-h-screen bg-[#F5F5F7] text-[#1D1D1F]">
      {/* Sticky Glass Header */}
      <header className="apple-glass sticky top-0 z-30 border-b border-black/[0.06]">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Link href="/" className="flex items-center gap-2.5">
            <KaryaLogo size={32} className="shadow-sm" />
            <div className="flex items-center gap-2">
              <span className="font-heading text-[15px] font-bold tracking-[-0.02em] text-[#1D1D1F]">
                KaryaKita Hub
              </span>
              <Badge shape="square" className="bg-[#EEF5F2] text-[#0F4C3A] ring-1 ring-inset ring-[#0F4C3A]/20 text-[11px]">
                v2.0
              </Badge>
            </div>
          </Link>

          <nav className="hidden items-center gap-6 text-[13.5px] font-medium text-[#6E6E73] md:flex">
            <a href="#modul" className="transition-colors hover:text-[#1D1D1F]">
              6 Modul Inti
            </a>
            <a href="#tata-kelola" className="transition-colors hover:text-[#1D1D1F]">
              Tata Kelola
            </a>
            <a href="#tim" className="transition-colors hover:text-[#1D1D1F]">
              Tim Co-Founder
            </a>
          </nav>

          <Button asChild size="sm" className="rounded-full px-4">
            <Link href={isAuthenticated ? "/" : "/login"}>
              <Lock className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>{isAuthenticated ? "Buka Workspace" : "Masuk Co-Founder"}</span>
            </Link>
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-14 px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
        {/* Hero Section (.aurora-card) */}
        <section className="aurora-card p-7 sm:p-11">
          <div className="mx-auto max-w-3xl text-center">
            <Badge shape="capsule" className="ios-liquid-glass text-[#0F4C3A] px-3.5 py-1.5">
              Portofolio Produk Internal · KaryaKita AI &amp; Venture Studio
            </Badge>

            <h1 className="mt-5 font-heading text-[30px] sm:text-[42px] font-bold leading-[1.15] tracking-[-0.03em] text-[#1D1D1F]">
              Sistem Operasi Internal untuk 7 Co-Founder KaryaKita.
            </h1>

            <p className="mt-4 text-[15px] sm:text-[16.5px] leading-relaxed text-[#6E6E73]">
              KaryaKita Hub v2.0 adalah aplikasi web operasional yang kami bangun sendiri untuk
              mengelola sprint mingguan, pipeline klien UMKM, keuangan Maker-Checker, dan laporan
              Monev — dirancang dengan estetika Apple Minimalist yang tenang dan 100% berbahasa
              Indonesia.
            </p>

            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <Button asChild size="lg" variant="filled" shape="capsule">
                <Link href={isAuthenticated ? "/" : "/login"}>
                  {isAuthenticated ? "Masuk ke Dashboard" : "Masuk Workspace (Google)"}
                  <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
                </Link>
              </Button>
              <Button asChild size="lg" variant="liquidGlass" shape="capsule">
                <a href="#modul">Pelajari Arsitektur Sistem</a>
              </Button>
            </div>
          </div>

          {/* Pratinjau Antarmuka Ilustratif (Zero Data Rahasia) */}
          <div className="mt-10 rounded-[20px] border border-black/[0.08] bg-white/95 p-4 sm:p-6 shadow-apple">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/[0.06] pb-4">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-rose-400/80" />
                <span className="h-2.5 w-2.5 rounded-full bg-amber-400/80" />
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-500/80" />
                <span className="ml-2 text-[12px] font-medium text-[#6E6E73]">
                  Pratinjau Antarmuka · Mode Split Screen
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[8px] bg-[#767680]/[0.1] px-2.5 py-1 text-[11.5px] font-semibold text-[#3A3A3C]">
                  <Search className="h-3 w-3" strokeWidth={1.75} />
                  Cari Cepat ⌘K
                </span>
                <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[8px] bg-[#F59E0B]/[0.15] px-2.5 py-1 text-[11.5px] font-semibold text-[#B45309]">
                  <GraduationCap className="h-3 w-3" strokeWidth={1.75} />
                  Mode Ujian H-7
                </span>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12">
              <div className="rounded-2xl border border-black/[0.06] bg-[#FAFAFB] p-4 lg:col-span-6 space-y-2.5">
                <p className="text-[12px] font-semibold uppercase tracking-wider text-[#6E6E73]">
                  Alur Papan Tugas (Contoh Tampilan)
                </p>
                {[
                  {
                    title: "Finalisasi Demo Landing Page UMKM",
                    status: "Selesai",
                    pill: "bg-emerald-50 text-[#0F4C3A] border-emerald-200",
                    drive: true,
                  },
                  {
                    title: "Editing Video Reels Studi Kasus Klien",
                    status: "Menunggu Cek",
                    pill: "bg-amber-50 text-amber-800 border-amber-200",
                    drive: true,
                  },
                  {
                    title: "Riset Prospek Bisnis Kuliner Lokal",
                    status: "Sedang Dikerjakan",
                    pill: "bg-sky-50 text-sky-700 border-sky-200",
                    drive: false,
                  },
                ].map((row) => (
                  <div
                    key={row.title}
                    className="flex items-center justify-between gap-3 rounded-xl border border-black/[0.05] bg-white px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-medium text-[#1D1D1F]">
                        {row.title}
                      </p>
                      <span
                        className={
                          row.drive
                            ? "text-[11px] font-medium text-[#0F4C3A]"
                            : "text-[11px] text-[#6E6E73]"
                        }
                      >
                        {row.drive ? "Bukti Drive ✓" : "Belum ada bukti"}
                      </span>
                    </div>
                    <Badge className={row.pill}>{row.status}</Badge>
                  </div>
                ))}
              </div>

              <div className="rounded-2xl border border-black/[0.06] bg-[#FAFAFB] p-4 lg:col-span-6 flex flex-col justify-between space-y-3">
                <div>
                  <div className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wider text-[#0F4C3A]">
                    <Columns3 className="h-3.5 w-3.5" strokeWidth={1.75} />
                    Inspektor Panel Kanan
                  </div>
                  <p className="mt-2 text-[13.5px] font-semibold text-[#1D1D1F]">
                    Validasi Gerbang Link Google Drive
                  </p>
                  <p className="mt-1 text-[12.5px] leading-relaxed text-[#6E6E73]">
                    Setiap perpindahan status ke <strong>Menunggu Cek</strong> atau{" "}
                    <strong>Selesai</strong> divalidasi di antarmuka dan API server agar seluruh
                    hasil kerja terdokumentasi rapi.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <div className="rounded-xl bg-white border border-black/[0.06] p-3">
                    <p className="text-[11.5px] text-[#6E6E73]">Aturan Kas</p>
                    <p className="mt-0.5 text-[13px] font-semibold text-[#1D1D1F]">
                      Maker-Checker
                    </p>
                  </div>
                  <div className="rounded-xl bg-white border border-black/[0.06] p-3">
                    <p className="text-[11.5px] text-[#6E6E73]">Sisihan Sosial</p>
                    <p className="mt-0.5 text-[13px] font-semibold text-[#B45309]">
                      Zakat &amp; Infaq 2,5%
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 6 Modul Inti */}
        <section id="modul" className="space-y-6 scroll-mt-20">
          <div className="max-w-2xl">
            <p className="text-[12.5px] font-semibold uppercase tracking-wider text-[#0F4C3A]">
              Arsitektur Aplikasi
            </p>
            <h2 className="mt-1 font-heading text-[24px] sm:text-[28px] font-bold tracking-[-0.02em] text-[#1D1D1F]">
              6 Modul Terintegrasi Tanpa Kerumitan
            </h2>
            <p className="mt-2 text-[14.5px] text-[#6E6E73]">
              Seluruh operasional studio mahasiswa diringkas menjadi 6 ruang kerja yang cepat dipindai
              di laptop maupun ponsel.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {CORE_MODULES.map((mod) => {
              const Icon = mod.icon;
              return (
                <div key={mod.title} className="apple-card p-6 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#EEF5F2] text-[#0F4C3A]">
                      <Icon className="h-5 w-5" strokeWidth={1.75} />
                    </span>
                    <Badge shape="square" className="bg-[#F5F5F7] text-[#3A3A3C] ring-1 ring-inset ring-black/[0.08]">
                      {mod.badge}
                    </Badge>
                  </div>
                  <h3 className="font-heading text-[16.5px] font-semibold text-[#1D1D1F]">
                    {mod.title}
                  </h3>
                  <p className="text-[13.5px] leading-relaxed text-[#6E6E73]">{mod.desc}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Tata Kelola & Tech Stack */}
        <section id="tata-kelola" className="grid grid-cols-1 gap-6 lg:grid-cols-12 scroll-mt-20">
          <div className="apple-card p-6 sm:p-8 lg:col-span-7 space-y-4">
            <div className="flex items-center gap-2.5 text-[#0F4C3A]">
              <ShieldCheck className="h-5 w-5" strokeWidth={1.75} />
              <span className="text-[13px] font-semibold uppercase tracking-wider">
                Keamanan &amp; Tata Kelola Studio
              </span>
            </div>
            <h2 className="font-heading text-[22px] font-bold text-[#1D1D1F]">
              Dibangun untuk Kolaborasi Nyata Mahasiswa Sistem Informasi
            </h2>
            <div className="space-y-3 pt-1">
              {[
                {
                  title: "Google OAuth + Self-Onboarding Kode Undangan",
                  desc: "Hanya 7 Co-Founder yang memiliki kode undangan tim yang dapat mengklaim profil perannya masing-masing.",
                },
                {
                  title: "Kontrol Akses Berbasis Peran (RBAC)",
                  desc: "Pemisahan izin antara Super Admin, Operasional, Keuangan, Teknologi & CRM, dan Anggota.",
                },
                {
                  title: "Validasi Ganda Frontend & Backend (Zod)",
                  desc: "Seluruh formulir tugas, prospek klien, dan transaksi kas tervalidasi ketat di browser maupun API server.",
                },
              ].map((item) => (
                <div
                  key={item.title}
                  className="flex items-start gap-3 rounded-2xl bg-[#FAFAFB] border border-black/[0.05] p-3.5"
                >
                  <CheckCircle2
                    className="mt-0.5 h-[18px] w-[18px] shrink-0 text-[#0F4C3A]"
                    strokeWidth={1.75}
                  />
                  <div>
                    <p className="text-[14px] font-semibold text-[#1D1D1F]">{item.title}</p>
                    <p className="mt-0.5 text-[13px] text-[#6E6E73]">{item.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="apple-card p-6 sm:p-8 lg:col-span-5 flex flex-col justify-between space-y-5">
            <div>
              <p className="text-[12.5px] font-semibold uppercase tracking-wider text-[#B45309]">
                Fondasi Teknologi
              </p>
              <h3 className="mt-1 font-heading text-[20px] font-bold text-[#1D1D1F]">
                Tech Stack Produksi
              </h3>
              <p className="mt-2 text-[13.5px] text-[#6E6E73]">
                Dikembangkan dengan standar arsitektur web modern yang ringan, aman, dan cepat.
              </p>

              <div className="mt-5 flex flex-wrap gap-2">
                {[
                  "Next.js App Router",
                  "TypeScript Strict",
                  "Tailwind CSS",
                  "PostgreSQL (Neon)",
                  "Prisma ORM",
                  "Auth.js v5 (Google)",
                  "Zod Validation",
                  "Vercel Cloud",
                ].map((tech) => (
                  <span
                    key={tech}
                    className="whitespace-nowrap rounded-[8px] bg-[#767680]/[0.1] px-3 py-1.5 text-[12.5px] font-medium text-[#1D1D1F]"
                  >
                    {tech}
                  </span>
                ))}
              </div>
            </div>

            <div className="rounded-2xl bg-[#EEF5F2] p-4">
              <p className="text-[13px] font-semibold text-[#0F4C3A]">
                Butuh sistem internal atau website bisnis serupa untuk UMKM Anda?
              </p>
              <p className="mt-1 text-[12.5px] text-[#1D1D1F]/80">
                KaryaKita AI &amp; Venture Studio siap membantu membangun solusi web, otomasi, dan
                identitas digital sesuai kebutuhan bisnis Anda.
              </p>
            </div>
          </div>
        </section>

        {/* 5 Lini Bisnis KaryaKita */}
        <section className="space-y-5">
          <div className="max-w-2xl">
            <p className="text-[12.5px] font-semibold uppercase tracking-wider text-[#B45309]">
              Ekosistem KaryaKita
            </p>
            <h2 className="mt-1 font-heading text-[24px] sm:text-[28px] font-bold tracking-[-0.02em] text-[#1D1D1F]">
              Menggerakkan 5 Lini Bisnis dalam Satu Sistem
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
            {BUSINESS_LINES.map((line) => (
              <div key={line.code} className="apple-card p-5 space-y-2">
                <Badge shape="square" className="bg-[#EEF5F2] text-[#0F4C3A] ring-1 ring-inset ring-[#0F4C3A]/20 text-[11px]">
                  {line.code}
                </Badge>
                <h3 className="font-heading text-[15px] font-semibold text-[#1D1D1F]">
                  {line.name}
                </h3>
                <p className="text-[12.5px] leading-relaxed text-[#6E6E73]">
                  {line.focus}
                </p>
                <p className="pt-1 text-[11.5px] font-medium text-[#0F4C3A]">
                  Lead: {line.lead}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Tim 7 Co-Founder */}
        <section id="tim" className="space-y-5 scroll-mt-20">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-[12.5px] font-semibold uppercase tracking-wider text-[#0F4C3A]">
                Penggerak Studio
              </p>
              <h2 className="mt-1 font-heading text-[24px] font-bold tracking-[-0.02em] text-[#1D1D1F]">
                7 Co-Founder Mahasiswa Sistem Informasi STMIK Tazkia
              </h2>
            </div>
            <Button asChild variant="gray" shape="capsule" size="sm">
              <Link href={isAuthenticated ? "/" : "/login"}>
                {isAuthenticated ? "Masuk ke Dashboard" : "Akses Internal Co-Founder"}
              </Link>
            </Button>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            {TEAM_PUBLIC.map((person) => (
              <div key={person.name} className="apple-card flex items-start gap-3.5 p-5">
                <UserAvatar name={person.name} avatarColor={person.color} size="md" />
                <div className="min-w-0">
                  <p className="font-heading text-[15px] font-semibold text-[#1D1D1F]">
                    {person.fullName}
                  </p>
                  <p className="mt-0.5 text-[12.5px] font-medium text-[#0F4C3A] leading-snug">
                    {person.role}
                  </p>
                  <p className="mt-1 text-[12px] text-[#6E6E73] leading-relaxed">
                    {person.focus}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-black/[0.06] bg-white/60 py-7">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 text-[13px] text-[#6E6E73] sm:flex-row sm:px-6 lg:px-8">
          <div className="flex items-center gap-2">
            <KaryaLogo size={22} />
            <span>KaryaKita Hub v2.0 · KaryaKita AI &amp; Venture Studio</span>
          </div>
          <Link
            href={isAuthenticated ? "/" : "/login"}
            className="font-medium text-[#0F4C3A] hover:underline"
          >
            {isAuthenticated ? "Kembali ke Workspace" : "Masuk Workspace Co-Founder →"}
          </Link>
        </div>
      </footer>
    </div>
  );
}
