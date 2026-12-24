export interface CoFounderProfileMeta {
  key: string;
  displayName: string;
  /** Pendiri utama (Founder) — selain itu Mitra Pendiri (Co-Founder). */
  isFounder?: boolean;
  shortTitle: string;
  fullTitle: string;
  businessLines: string[];
  interests?: string;
  passion: string;
  duties: Array<{
    heading: string;
    detail: string;
  }>;
}

export const BUSINESS_LINES = [
  {
    code: "Layanan 01",
    name: "KaryaKita Design",
    focus: "Brand Identity, Desain Grafis & UI/UX",
    lead: "Ahmad, Syarah & Novita",
  },
  {
    code: "Layanan 02",
    name: "KaryaKita WebTech",
    focus: "Web Engineering, Sistem Internal & Scale-Up",
    lead: "Alfatih, Ilham & Novita",
  },
  {
    code: "Layanan 03",
    name: "KaryaKita Assist & Data",
    focus: "Analisis Bisnis, Data & Bantuan Teknis",
    lead: "Ilham, Hilwa, Aywa & Novita",
  },
  {
    code: "Layanan 04",
    name: "KaryaKita Media & Affiliate",
    focus: "Konten Kreatif, Affiliate & Sistem Promosi",
    lead: "Syarah, Aywa, Ahmad & Novita",
  },
  {
    code: "Layanan 05",
    name: "KaryaKita AI Academy",
    focus: "Kurikulum AI, Workshop Publik & In-House",
    lead: "Alfatih, Hilwa & Novita",
  },
] as const;

export const CO_FOUNDER_PROFILES: Record<string, CoFounderProfileMeta> = {
  Alfatih: {
    key: "Alfatih",
    displayName: "Alfatih",
    isFounder: true,
    shortTitle: "Founder, CEO & CTO",
    fullTitle: "Founder · Chief Executive Officer (CEO) & Chief Technology/AI Officer (CTO)",
    businessLines: ["WebTech", "AI Academy"],
    interests: "Pendidikan, Teknologi, Keuangan, Manajemen",
    passion:
      "AI Content Creation, Prompt Engineering, Editing, Design Graphics, UI/UX, Web Development, Software Engineering",
    duties: [
      {
        heading: "Kepemimpinan Strategis & Visi",
        detail:
          "Memimpin arah strategis KaryaKita, memimpin musyawarah (syura), dan menjadi pengambil keputusan akhir atas arah produk serta disiplin efisiensi ultra-lean bootstrapping.",
      },
      {
        heading: "Arsitektur Teknologi & Web (WebTech)",
        detail:
          "Memimpin pengembangan software engineering, arsitektur website (Zero-Cost Tech Stack hingga scale-up), dan standar UI/UX.",
      },
      {
        heading: "Kepala Akademi & R&D AI (AI Academy)",
        detail:
          "Merancang kurikulum, silabus Prompt Engineering, serta memimpin workshop KaryaKita AI Academy (Batch Publik maupun In-House).",
      },
    ],
  },
  Ilham: {
    key: "Ilham",
    displayName: "Ilham Akbar",
    shortTitle: "CBDO / CDO",
    fullTitle: "Chief Business Development & Data Officer (CBDO / CDO)",
    businessLines: ["Assist & Data", "Kemitraan B2B"],
    interests: "Bisnis, Manajemen, TI, Pengembangan UMKM",
    passion:
      "Business Development, Digital Business Support, Business Analysis, Data Management, UMKM Digitalization",
    duties: [
      {
        heading: "Kemitraan B2B & Akuisisi Klien",
        detail:
          "Memimpin negosiasi komersial, penyusunan proposal B2B, dan akuisisi mitra usaha menengah ke atas serta program naik kelas UMKM.",
      },
      {
        heading: "Analisis Bisnis & Manajemen Data (Assist & Data)",
        detail:
          "Memimpin lini KaryaKita Assist & Data, mengubah data mentah klien menjadi rekomendasi peningkatan valuasi bisnis.",
      },
      {
        heading: "Validasi Pasar",
        detail:
          "Memimpin wawancara uji pengguna dan riset kelayakan usaha mitra yang diinkubasi di dalam KaryaKita Venture Studio.",
      },
    ],
  },
  Hilwa: {
    key: "Hilwa",
    displayName: "Hilwa",
    shortTitle: "COO & Head of PM",
    fullTitle: "Chief Operating Officer (COO) & Head of Project Management",
    businessLines: ["Lintas Layanan", "AI Academy · Event"],
    interests: "Bisnis, Desain, Manajemen",
    passion: "Digital Business Support, Editing, Project/Event Management",
    duties: [
      {
        heading: "Manajemen Operasional & SLA (Lintas Layanan)",
        detail:
          "Mengelola kapasitas produksi harian, penjadwalan sprint (Kanban/Gantt Chart), serta memastikan seluruh proyek selesai tepat waktu dengan standar Itqan.",
      },
      {
        heading: "Direktur Eksekusi Event & Workshop (AI Academy)",
        detail:
          "Mengelola operasional penyelenggaraan kelas/event pelatihan AI (termasuk Pre-Order Batch 1) dari pendaftaran hingga evaluasi peserta.",
      },
      {
        heading: "Dukungan Bisnis Digital (Assist & Data)",
        detail:
          "Mengoordinasikan alur pemenuhan layanan bantuan teknis dan dokumentasi klien.",
      },
    ],
  },
  Syarah: {
    key: "Syarah",
    displayName: "Syarah",
    shortTitle: "CMO",
    fullTitle: "Chief Marketing & Brand Officer (CMO)",
    businessLines: ["Design", "Media & Affiliate"],
    interests: "Bisnis, Manajemen, Pemasaran",
    passion:
      "Food Business, Cooking, Digital Marketing, Content Creation, Product Development, Branding & Promotion",
    duties: [
      {
        heading: "Strategi STP, Branding & Komunikasi (Design & Media)",
        detail:
          "Merancang posisi merek (positioning), narasi storytelling iklan, serta kampanye pemasaran digital Islami organik berbiaya nol (low CAC) selama fase bootstrapping.",
      },
      {
        heading: "Pengembangan Produk & Spesialis Vertikal F&B",
        detail:
          "Memimpin konsultasi product development dan rebranding khusus untuk klien segmen kuliner/F&B menengah ke atas.",
      },
    ],
  },
  Aywa: {
    key: "Aywa",
    displayName: "Aywa",
    shortTitle: "CRO",
    fullTitle: "Chief Revenue & Affiliate Growth Officer (CRO)",
    businessLines: ["Assist & Data", "Media & Affiliate"],
    passion: "Jasa Affiliate, Promosi Barang Online/Offline, Jasa Desain, Editing, Jasa Tugas",
    duties: [
      {
        heading: "Monetisasi Affiliate & Penjualan Omnichannel (Media & Affiliate)",
        detail:
          "Memimpin jaringan pemasaran afiliasi tanpa modal stok, skema promosi online/offline, dan optimasi konversi penjualan produk mitra.",
      },
      {
        heading: "Eksekusi Pemenuhan Tugas & Konten (Assist & Media)",
        detail:
          "Menggerakkan pemenuhan layanan bantuan teknis/tugas (quick cash) serta memproduksi video pendek berorientasi konversi (hard/soft selling).",
      },
    ],
  },
  Novita: {
    key: "Novita",
    displayName: "Novita",
    shortTitle: "CFO / VP Growth Systems",
    fullTitle: "Chief Financial & Systems Promotion Officer (CFO / VP of Growth Systems)",
    businessLines: ["Design", "WebTech", "Assist & Data", "Sistem Promosi & Event"],
    passion:
      "Bisnis, Desain, Sistem Promosi, Data Creation, Editing, Project/Event Management",
    duties: [
      {
        heading: "Tata Kelola Keuangan Ultra-Lean Bootstrapping, Pencatatan & Data",
        detail:
          "Mengelola rekening bank syariah terpisah, arus kas mandiri, pencatatan transaksi (neraca, laba rugi, BEP, qardh modal awal, Graduation Rule laba ditahan, bagi hasil syirkah), serta penyusunan basis data (data creation) pada layanan Assist & Data.",
      },
      {
        heading: "Arsitektur Sistem Promosi & Co-Lead Event (Media & AI Academy)",
        detail:
          "Merancang sistem otomasi promosi terstruktur, mendukung desain kampanye, dan berkolaborasi dengan COO dalam manajemen proyek/event.",
      },
    ],
  },
  Ahmad: {
    key: "Ahmad",
    displayName: "Ahmad",
    shortTitle: "Creative Director",
    fullTitle: "Creative Director & Lead Multimedia Producer",
    businessLines: ["Design", "Media & Affiliate"],
    passion: "Editing, Desain",
    duties: [
      {
        heading: "Produksi Visual & Penjaga Mutu Kreatif (Design & Media)",
        detail:
          "Memimpin eksekusi produksi desain grafis tingkat lanjut, mockup Figma, dan post-production/video editing untuk iklan komersial klien.",
      },
      {
        heading: "Standarisasi Kualitas Visual (Tangibles)",
        detail:
          "Memastikan seluruh luaran desain digital dan video KaryaKita memenuhi standar estetika pasar menengah ke atas serta selaras dengan adab visual syariah.",
      },
    ],
  },
};

export function getCoFounderProfile(name: string, division?: string): CoFounderProfileMeta | null {
  const firstWord = name.trim().split(/\s+/)[0] ?? "";
  if (CO_FOUNDER_PROFILES[firstWord]) {
    return CO_FOUNDER_PROFILES[firstWord];
  }
  if (firstWord.toLowerCase() === "maul") {
    return CO_FOUNDER_PROFILES.Ahmad;
  }
  if (firstWord.toLowerCase() === "nazwa") {
    return CO_FOUNDER_PROFILES.Aywa;
  }

  // Fallback berdasarkan divisi
  const byDivision: Record<string, CoFounderProfileMeta> = {
    PIC: CO_FOUNDER_PROFILES.Alfatih,
    Dashboard: CO_FOUNDER_PROFILES.Ilham,
    Manajemen: CO_FOUNDER_PROFILES.Hilwa,
    "Media Sosial": CO_FOUNDER_PROFILES.Syarah,
    Affiliate: CO_FOUNDER_PROFILES.Aywa,
    Keuangan: CO_FOUNDER_PROFILES.Novita,
    Editing: CO_FOUNDER_PROFILES.Ahmad,
  };
  return division ? byDivision[division] ?? null : null;
}
