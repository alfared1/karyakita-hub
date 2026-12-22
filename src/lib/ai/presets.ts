import type { Role } from "@prisma/client";
import type { AiPresetId } from "@/lib/ai/protocol";

/** Metadata preset untuk UI. Isi system prompt tiap preset hanya ada di server (system-prompt.ts). */
export interface AiPresetMeta {
  id: AiPresetId;
  label: string;
  description: string;
  starters: AiStarter[];
}

export interface AiStarter {
  title: string;
  prompt: string;
}

export const AI_PRESETS: AiPresetMeta[] = [
  {
    id: "proposal",
    label: "Drafting Proposal & Penawaran",
    description: "Susun proposal B2B, penawaran, dan pesan pengantar klien.",
    starters: [
      { title: "Proposal website perusahaan", prompt: "Susun proposal website perusahaan untuk calon klien. Tanyakan dulu data yang belum ada." },
      { title: "Penawaran dari data prospek", prompt: "Lihat prospek klien yang tahapnya Diskusi Konsep, lalu buat draf penawaran untuk salah satunya." },
      { title: "Pesan pengantar WhatsApp", prompt: "Tulis pesan WhatsApp singkat untuk mengirim proposal ke calon klien, sopan dan tidak memaksa." },
      { title: "Pesan tindak lanjut", prompt: "Buat pesan tindak lanjut untuk prospek yang belum membalas penawaran selama sepekan." },
    ],
  },
  {
    id: "kontrak",
    label: "Review Kontrak & SOW",
    description: "Periksa klausul, ruang lingkup, dan risiko sebelum ditandatangani.",
    starters: [
      { title: "Review kontrak terlampir", prompt: "Periksa kontrak yang saya lampirkan. Tandai klausul berisiko, yang belum jelas, dan yang belum ada." },
      { title: "Susun SOW proyek web", prompt: "Susun draf SOW untuk proyek website: ruang lingkup, di luar lingkup, jadwal, revisi, dan serah terima." },
      { title: "Cek gharar dan riba", prompt: "Klausul apa saja yang perlu dicek agar kontrak jasa kami bebas gharar dan riba?" },
      { title: "Klausul revisi yang adil", prompt: "Tulis klausul revisi yang adil bagi klien dan tim, dengan batas yang jelas." },
    ],
  },
  {
    id: "copywriting",
    label: "Copywriting Apple Design",
    description: "Kalimat pendek, tenang, dan jelas untuk web, iklan, dan caption.",
    starters: [
      { title: "Headline halaman layanan", prompt: "Tulis 5 pilihan headline dan subheadline untuk halaman KaryaKita WebTech." },
      { title: "Caption Instagram", prompt: "Tulis 3 caption Instagram untuk memperkenalkan KaryaKita Design kepada pemilik UMKM." },
      { title: "Rapikan teks ini", prompt: "Rapikan teks berikut agar lebih singkat dan jelas:\n\n" },
      { title: "Naskah video 30 detik", prompt: "Tulis naskah video vertikal 30 detik tentang AI Academy, lengkap dengan teks layar." },
    ],
  },
  {
    id: "syura",
    label: "Ringkasan Kanban & Rapat Syura",
    description: "Rangkum tugas pekan ini dan siapkan agenda musyawarah.",
    starters: [
      { title: "Ringkas papan tugas", prompt: "Ringkas papan tugas pekan ini: yang selesai, yang berjalan, yang menunggu cek, dan yang lewat tenggat." },
      { title: "Agenda syura pekan ini", prompt: "Susun agenda rapat syura 45 menit berdasarkan kondisi tugas dan prospek saat ini." },
      { title: "Cek beban tiap anggota", prompt: "Bandingkan jumlah tugas aktif tiap anggota dan sarankan pembagian yang lebih seimbang." },
      { title: "Rapikan notulen", prompt: "Ubah catatan rapat berikut menjadi notulen dengan keputusan, penanggung jawab, dan tenggat:\n\n" },
    ],
  },
];

export function getPreset(id: AiPresetId | null | undefined): AiPresetMeta | null {
  return AI_PRESETS.find((p) => p.id === id) ?? null;
}

const MY_TASKS: AiStarter = {
  title: "Tugas saya pekan ini",
  prompt: "Apa saja tugas saya yang belum selesai, dan mana yang sebaiknya dikerjakan lebih dulu?",
};

const BY_ROLE: Partial<Record<Role, AiStarter[]>> = {
  SUPER_ADMIN: [
    { title: "Kondisi studio hari ini", prompt: "Ringkas kondisi studio saat ini: tugas, prospek klien, dan kas. Sebutkan 3 hal yang perlu saya putuskan." },
    { title: "Agenda syura", prompt: "Susun agenda rapat syura pekan ini berdasarkan papan tugas dan prospek klien." },
    { title: "Rencana workshop AI Academy", prompt: "Bantu susun silabus workshop AI Academy 2 jam untuk pemula." },
  ],
  OPS_ADMIN: [
    { title: "Tugas menunggu cek", prompt: "Tugas mana yang menunggu cek atau sudah lewat tenggat? Kelompokkan per penanggung jawab." },
    { title: "Rekap sprint untuk WhatsApp", prompt: "Buat rekap sprint pekan ini dalam format pesan WhatsApp untuk grup tim." },
    { title: "Susun SOP", prompt: "Susun SOP serah terima proyek klien dari pengerjaan sampai pelunasan." },
  ],
  FINANCE_ADMIN: [
    { title: "Posisi kas studio", prompt: "Ringkas posisi kas studio dan jarak ke target kas mandiri." },
    { title: "Transaksi menunggu cek", prompt: "Transaksi apa saja yang masih menunggu persetujuan?" },
    { title: "Pengingat pembayaran", prompt: "Tulis pesan pengingat pembayaran yang sopan untuk klien, lengkap dengan rekening resmi." },
  ],
  TECH_CRM: [
    { title: "Prospek perlu ditindaklanjuti", prompt: "Prospek mana yang paling perlu ditindaklanjuti pekan ini, dan apa langkah berikutnya?" },
    { title: "Pesan perkenalan B2B", prompt: "Tulis pesan perkenalan untuk calon klien B2B lewat WhatsApp." },
    { title: "Pertanyaan discovery", prompt: "Susun daftar pertanyaan discovery untuk klien yang butuh dashboard internal." },
  ],
};

const BY_DIVISION: Record<string, AiStarter[]> = {
  Affiliate: [
    { title: "Ide konten affiliate", prompt: "Beri 5 ide video pendek affiliate yang jujur dan tidak melebih-lebihkan produk." },
    { title: "Naskah soft selling", prompt: "Tulis naskah soft selling 30 detik untuk produk kebutuhan kuliah." },
    { title: "Rekap performa media", prompt: "Ringkas performa media yang tercatat pada sprint terakhir." },
  ],
  "Media Sosial": [
    { title: "Kalender konten", prompt: "Susun kalender konten Instagram dan TikTok KaryaKita untuk 1 pekan." },
    { title: "Caption produk F&B", prompt: "Tulis 3 caption untuk klien kuliner, hangat dan tidak berlebihan." },
    { title: "Rekap performa media", prompt: "Ringkas performa media yang tercatat pada sprint terakhir dan sarankan perbaikan." },
  ],
  Editing: [
    { title: "Brief video", prompt: "Susun brief produksi video vertikal 30 detik: konsep, daftar shot, dan teks layar." },
    { title: "Checklist mutu desain", prompt: "Buat checklist mutu sebelum desain dikirim ke klien." },
    { title: "Tanggapan revisi klien", prompt: "Tulis tanggapan sopan untuk revisi klien yang melebihi batas kesepakatan." },
  ],
};

export function getRoleStarters(role: Role, division: string): AiStarter[] {
  const own = BY_ROLE[role] ?? BY_DIVISION[division] ?? BY_DIVISION["Media Sosial"];
  return [MY_TASKS, ...own].slice(0, 4);
}
