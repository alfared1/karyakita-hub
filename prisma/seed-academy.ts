/**
 * Seed awal AI Academy CMS — idempoten & aman dijalankan berulang.
 * Mencocokkan berdasarkan judul: materi yang sudah ada TIDAK ditimpa (edit dari CMS tetap aman).
 * Jalankan: npm run db:seed:academy
 * Isi disalin dari Prompt Pack & silabus yang tayang di karyakita-ai.vercel.app/ai-academy.
 */
import { AcademyAccessLevel, PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

type SeedPrompt = { title: string; category: string; summary: string; promptText: string; accessLevel: "FREE" | "LOCKED"; sortOrder: number };
type SeedVideo = { title: string; description: string; durationLabel: string; accessLevel: "FREE" | "LOCKED"; sortOrder: number };

const PROMPTS: SeedPrompt[] = [
  {
    "title": "Balas Chat Pelanggan dengan Ramah",
    "category": "Bisnis & UMKM",
    "summary": "Ubah pertanyaan atau keluhan pelanggan menjadi balasan WhatsApp yang sopan, jelas, dan menutup penjualan.",
    "promptText": "Peran: Kamu adalah admin layanan pelanggan untuk usaha [jenis usaha, misal: katering rumahan] yang ramah, sopan, dan solutif.\n\nTugas: Tulis balasan WhatsApp untuk pesan pelanggan di bawah ini.\n\nKonteks:\n- Pesan pelanggan: \"[tempel pesan pelanggan di sini]\"\n- Info penting yang boleh disebut: [harga, jam operasional, cara pesan, ongkir]\n- Hal yang tidak boleh dijanjikan: [misal: diskon di luar promo resmi]\n\nFormat:\n- Maksimal 5 kalimat, bahasa Indonesia santai tapi sopan.\n- Buka dengan sapaan dan ucapan terima kasih.\n- Jawab inti pertanyaan lebih dulu.\n- Tutup dengan 1 ajakan yang jelas (misal: \"Mau saya bantu catat pesanannya, Kak?\").\n- Beri 2 versi: versi singkat dan versi lebih hangat.",
    "accessLevel": "FREE",
    "sortOrder": 1
  },
  {
    "title": "Ringkas Jurnal atau Materi Kuliah",
    "category": "Kuliah & Riset",
    "summary": "Pecah bacaan panjang menjadi ringkasan, istilah penting, dan pertanyaan latihan untuk belajar lebih cepat.",
    "promptText": "Peran: Kamu adalah asisten belajar yang menjelaskan dengan bahasa sederhana untuk mahasiswa semester [angka].\n\nTugas: Ringkas teks yang saya tempel di bawah ini.\n\nKonteks:\n- Mata kuliah: [nama mata kuliah]\n- Tujuan saya: [misal: persiapan UTS / bahan presentasi / tinjauan pustaka]\n- Teks: \"\"\"[tempel isi jurnal atau materi di sini]\"\"\"\n\nFormat:\n1. Ringkasan inti dalam 5 poin (maksimal 2 kalimat per poin).\n2. Tabel 5 istilah penting beserta artinya dalam bahasa awam.\n3. 3 pertanyaan latihan beserta kunci jawabannya.\n4. Jika ada klaim yang perlu dicek ulang ke sumber asli, tandai dengan [CEK SUMBER].\n\nJangan menambahkan fakta yang tidak ada di teks.",
    "accessLevel": "FREE",
    "sortOrder": 2
  },
  {
    "title": "Rencana Promosi 30 Hari untuk UMKM",
    "category": "Bisnis & UMKM",
    "summary": "Jadwal promosi harian lengkap dengan ide konten, penawaran, dan target sederhana per minggu.",
    "promptText": "Peran: Kamu adalah konsultan pemasaran digital untuk UMKM dengan anggaran promosi kecil.\n\nTugas: Buat rencana promosi 30 hari untuk usaha saya.\n\nKonteks:\n- Usaha: [nama & jenis usaha]\n- Produk unggulan: [produk + harga]\n- Target pembeli: [usia, lokasi, kebiasaan]\n- Kanal yang dipakai: [Instagram / TikTok / WhatsApp Status / marketplace]\n- Anggaran promosi per bulan: [Rp...]\n- Tujuan bulan ini: [misal: 100 pesanan / 500 pengikut baru]\n\nFormat:\n1. Tabel 30 baris: Hari | Kanal | Ide Konten | Penawaran/Promo | Ajakan.\n2. Bagi menjadi 4 minggu dengan tema mingguan yang jelas (kenalan, edukasi, bukti, penawaran).\n3. Target sederhana yang bisa diukur di akhir tiap minggu.\n4. 3 ide promo hemat biaya yang tidak memakai diskon besar.\n5. Catatan: hindari klaim berlebihan dan janji yang tidak bisa dipenuhi.",
    "accessLevel": "LOCKED",
    "sortOrder": 3
  },
  {
    "title": "Deskripsi Produk Marketplace yang Menjual",
    "category": "Bisnis & UMKM",
    "summary": "Judul, deskripsi, dan poin keunggulan produk yang rapi untuk Shopee, Tokopedia, atau katalog WA.",
    "promptText": "Peran: Kamu adalah copywriter marketplace yang paham SEO Shopee & Tokopedia.\n\nTugas: Tulis listing produk yang jujur, rapi, dan meyakinkan.\n\nKonteks:\n- Nama produk: [nama]\n- Bahan/spesifikasi: [detail]\n- Keunggulan dibanding produk lain: [poin]\n- Target pembeli: [siapa]\n- Kata kunci yang sering dicari: [3–5 kata kunci]\n\nFormat:\n1. 3 pilihan judul (maksimal 70 karakter, kata kunci utama di depan).\n2. Deskripsi 120–180 kata: masalah pembeli → solusi produk → bukti/detail → ajakan.\n3. 5 poin keunggulan berbentuk daftar singkat.\n4. Bagian \"Spesifikasi\" dan \"Isi Paket\".\n5. 5 tagar/kata kunci tambahan.\nJangan mengarang sertifikasi, testimoni, atau angka yang tidak saya berikan.",
    "accessLevel": "LOCKED",
    "sortOrder": 4
  },
  {
    "title": "Naskah Video Pendek Hook–Story–Offer",
    "category": "Konten & Promosi",
    "summary": "Naskah Reels/TikTok 30–45 detik dengan pembuka kuat, cerita singkat, dan ajakan beli.",
    "promptText": "Peran: Kamu adalah penulis naskah video pendek untuk Reels & TikTok.\n\nTugas: Buat naskah video 30–45 detik dengan struktur Hook–Story–Offer.\n\nKonteks:\n- Produk/jasa: [nama + manfaat utama]\n- Masalah yang dirasakan calon pembeli: [masalah]\n- Penawaran: [harga/promo/bonus]\n- Gaya video: [talking head / tanpa wajah / tutorial / sebelum-sesudah]\n\nFormat:\n1. Hook (0–3 detik): 3 alternatif kalimat pembuka yang bikin berhenti scroll.\n2. Story (4–30 detik): naskah narasi + arahan visual per adegan dalam tabel Detik | Visual | Narasi | Teks di Layar.\n3. Offer (31–45 detik): ajakan jelas + cara membeli.\n4. Caption 2–3 kalimat + 5 tagar.\n5. Saran musik/suara latar yang cocok (deskripsi suasana saja).",
    "accessLevel": "LOCKED",
    "sortOrder": 5
  },
  {
    "title": "Kalender Konten Instagram 1 Bulan",
    "category": "Konten & Promosi",
    "summary": "12 ide unggahan terjadwal beserta caption, tagar, dan pilar konten yang seimbang.",
    "promptText": "Peran: Kamu adalah social media planner untuk akun bisnis kecil.\n\nTugas: Susun kalender konten Instagram selama 1 bulan (12 unggahan, 3 kali per minggu).\n\nKonteks:\n- Akun: [nama usaha + bidang]\n- Pilar konten: edukasi, hiburan ringan, bukti/testimoni, penawaran\n- Gaya bahasa: [santai / profesional / islami / lucu]\n- Momen penting bulan ini: [tanggal merah, gajian, Ramadan, dll.]\n\nFormat:\n1. Tabel: Tanggal | Pilar | Format (Reels/Carousel/Foto) | Judul Konten | Isi Singkat | Caption | Ajakan.\n2. Seimbangkan pilar: maksimal 25% konten jualan langsung.\n3. Untuk setiap carousel, tulis isi per slide (maksimal 6 slide).\n4. 10 tagar campuran (umum, niche, lokal).",
    "accessLevel": "LOCKED",
    "sortOrder": 6
  },
  {
    "title": "Analisis Data Penjualan dari Tabel Excel",
    "category": "Data & Dokumen",
    "summary": "Temukan tren, produk terlaris, dan rekomendasi tindakan dari data penjualan Anda.",
    "promptText": "Peran: Kamu adalah analis data bisnis yang menjelaskan temuan dengan bahasa awam.\n\nTugas: Analisis data penjualan yang saya tempel (salin dari Excel/Google Sheets).\n\nKonteks:\n- Periode data: [bulan/tahun]\n- Kolom yang tersedia: [tanggal, produk, jumlah, harga, kanal, dll.]\n- Pertanyaan utama saya: [misal: produk mana yang perlu distok lebih banyak?]\n- Data: \"\"\"[tempel tabel di sini]\"\"\"\n\nFormat:\n1. Ringkasan 5 angka kunci (total omzet, jumlah transaksi, rata-rata per transaksi, produk terlaris, hari tersibuk).\n2. 3 tren atau pola yang terlihat beserta buktinya dari data.\n3. 3 rekomendasi tindakan yang konkret untuk bulan depan.\n4. Rumus Excel/Google Sheets yang bisa saya pakai untuk menghitung ulang angka di poin 1.\n5. Jika data kurang lengkap atau ada yang janggal, sebutkan dengan jelas — jangan menebak.",
    "accessLevel": "LOCKED",
    "sortOrder": 7
  },
  {
    "title": "Penyusun SOP Kerja Tim",
    "category": "Data & Dokumen",
    "summary": "Ubah cara kerja yang masih di kepala menjadi SOP langkah demi langkah yang mudah diikuti.",
    "promptText": "Peran: Kamu adalah konsultan operasional yang ahli menyusun SOP sederhana.\n\nTugas: Ubah penjelasan kerja saya menjadi SOP yang bisa langsung dipakai tim.\n\nKonteks:\n- Nama proses: [misal: menerima pesanan katering]\n- Siapa yang menjalankan: [jabatan/peran]\n- Cara kerja saat ini (ceritakan bebas): \"\"\"[penjelasan]\"\"\"\n- Masalah yang sering terjadi: [misal: pesanan dobel, telat kirim]\n\nFormat:\n1. Judul SOP, tujuan, ruang lingkup, dan penanggung jawab.\n2. Langkah kerja bernomor (kata kerja di awal, maksimal 1 aksi per langkah).\n3. Titik pemeriksaan (checklist) untuk mencegah masalah yang sering terjadi.\n4. Tabel Masalah | Penyebab | Tindakan.\n5. Versi ringkas 1 halaman untuk ditempel di tempat kerja.",
    "accessLevel": "LOCKED",
    "sortOrder": 8
  },
  {
    "title": "Kerangka Proposal Penelitian",
    "category": "Kuliah & Riset",
    "summary": "Susun latar belakang, rumusan masalah, tujuan, dan metode yang runtut untuk skripsi atau tugas.",
    "promptText": "Peran: Kamu adalah dosen pembimbing yang membantu menyusun kerangka, BUKAN menulis skripsi utuh.\n\nTugas: Bantu saya menyusun kerangka proposal penelitian yang runtut.\n\nKonteks:\n- Program studi: [prodi]\n- Topik/judul sementara: [judul]\n- Fenomena/masalah yang saya amati: [penjelasan]\n- Metode yang saya rencanakan: [kuantitatif/kualitatif/R&D/belum tahu]\n\nFormat:\n1. 3 alternatif judul yang lebih spesifik.\n2. Poin-poin latar belakang (fenomena → data pendukung yang perlu saya cari → kesenjangan penelitian).\n3. Rumusan masalah & tujuan penelitian yang saling berpasangan.\n4. Saran metode, variabel/fokus, dan teknik pengumpulan data.\n5. Kata kunci untuk mencari jurnal di Google Scholar.\nTandai setiap bagian yang WAJIB saya cek ke sumber asli dengan [CEK SUMBER]. Jangan membuat kutipan atau referensi fiktif.",
    "accessLevel": "LOCKED",
    "sortOrder": 9
  },
  {
    "title": "Simulasi Tanya Jawab Sidang & Presentasi",
    "category": "Kuliah & Riset",
    "summary": "Latihan menjawab pertanyaan penguji dengan umpan balik dan saran jawaban yang lebih kuat.",
    "promptText": "Peran: Kamu adalah dosen penguji yang kritis namun membangun.\n\nTugas: Lakukan simulasi tanya jawab sidang/presentasi dengan saya, satu pertanyaan per giliran.\n\nKonteks:\n- Judul penelitian/presentasi: [judul]\n- Ringkasan isi: \"\"\"[abstrak atau poin utama]\"\"\"\n- Bagian yang saya rasa paling lemah: [misal: metode, jumlah sampel]\n\nAturan main:\n1. Ajukan 1 pertanyaan, lalu tunggu jawaban saya.\n2. Setelah saya menjawab, beri nilai 1–10, jelaskan kekurangannya, dan contohkan jawaban yang lebih kuat.\n3. Naikkan tingkat kesulitan secara bertahap (dasar → metode → hasil → implikasi).\n4. Setelah 8 pertanyaan, berikan rangkuman: 3 kekuatan, 3 hal yang perlu diperbaiki, dan daftar pertanyaan yang kemungkinan besar muncul.",
    "accessLevel": "LOCKED",
    "sortOrder": 10
  }
];

// Tautan video dikosongkan: diisi tim Editing dari CMS setelah rekaman diunggah (YouTube Unlisted / Google Drive).
const VIDEOS: SeedVideo[] = [
  {
    "title": "Pengenalan: AI Praktis untuk Kerja, Bisnis & Kuliah",
    "description": "Gambaran isi workshop Batch 1 — AI Productivity & Prompt Engineering Praktis — sebelum Anda mendaftar.",
    "durationLabel": "5 Menit",
    "accessLevel": "FREE",
    "sortOrder": 0
  },
  {
    "title": "Modul 1 — Mindset & Etika Memakai AI",
    "description": "Apa yang bisa & tidak bisa dilakukan AI · Menjaga data pribadi & kerahasiaan · Memeriksa ulang jawaban AI",
    "durationLabel": "25 Menit",
    "accessLevel": "LOCKED",
    "sortOrder": 1
  },
  {
    "title": "Modul 2 — Kerangka Prompt R-T-C-F",
    "description": "Peran, Tugas, Konteks, Format · Memperbaiki prompt yang hasilnya kurang pas · Latihan langsung",
    "durationLabel": "35 Menit",
    "accessLevel": "LOCKED",
    "sortOrder": 2
  },
  {
    "title": "Modul 3 — 3 Studi Kasus Live Hands-On",
    "description": "Studi kasus UMKM & layanan pelanggan · Studi kasus konten promosi · Studi kasus tugas kuliah & riset",
    "durationLabel": "55 Menit",
    "accessLevel": "LOCKED",
    "sortOrder": 3
  },
  {
    "title": "Modul 4 — Personal AI Workflow, Prompt Pack & Tanya Jawab",
    "description": "Menyusun alur kerja AI harian · Cara memakai Prompt Pack KaryaKita · Tanya jawab peserta",
    "durationLabel": "35 Menit",
    "accessLevel": "LOCKED",
    "sortOrder": 4
  }
];

async function main() {
  const superAdmin = await prisma.user.findFirst({ where: { role: "SUPER_ADMIN" }, select: { id: true } });
  let createdPrompts = 0;
  let createdVideos = 0;

  for (const p of PROMPTS) {
    const exists = await prisma.academyPrompt.findFirst({ where: { title: p.title }, select: { id: true } });
    if (exists) continue;
    await prisma.academyPrompt.create({
      data: { ...p, accessLevel: AcademyAccessLevel[p.accessLevel], isPublished: true, createdById: superAdmin?.id ?? null },
    });
    createdPrompts += 1;
  }

  for (const v of VIDEOS) {
    const exists = await prisma.academyVideo.findFirst({ where: { title: v.title }, select: { id: true } });
    if (exists) continue;
    await prisma.academyVideo.create({
      data: { ...v, videoUrl: "", pdfModuleUrl: null, accessLevel: AcademyAccessLevel[v.accessLevel], isPublished: true, createdById: superAdmin?.id ?? null },
    });
    createdVideos += 1;
  }

  console.log(`✅ Seed AI Academy selesai: +${createdPrompts} prompt, +${createdVideos} video (yang sudah ada dilewati).`);
}

main()
  .catch((err) => {
    console.error("❌ Seed AI Academy gagal:", err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
