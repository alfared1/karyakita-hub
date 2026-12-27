/**
 * Sumber tunggal Panduan Halaman KaryaKita Hub: strip sambutan, langkah Tur Singkat, alur kerja, dan tips.
 * Murni data (tanpa React/Prisma) agar dipakai bersama oleh klien (UI) dan server (validasi pageKey).
 *
 * Setiap langkah tur menunjuk elemen `data-tour="<target>"`. Bila elemen tidak ter-render
 * (RBAC, data kosong, breakpoint ponsel), langkah itu dilewati otomatis.
 */

export type GuideRole = "SUPER_ADMIN" | "OPS_ADMIN" | "FINANCE_ADMIN" | "TECH_CRM" | "MEMBER";

export interface TourStep {
  /** Nilai atribut `data-tour` pada elemen sasaran. */
  target: string;
  /** 3–5 kata. */
  title: string;
  /** Maks. 2 kalimat: kegunaan + aksi. */
  body: string;
  /** Batasi langkah untuk peran tertentu (selain dilewati otomatis bila elemen tidak ada). */
  roles?: GuideRole[];
}

export interface PageGuide {
  key: string;
  /** Pola rute: "/", "/tugas", "/studio-data/[id]". */
  pattern: string;
  /** Tautan untuk katalog "Semua Halaman" (rute dinamis menunjuk halaman induknya). */
  href: string;
  title: string;
  /** 1–2 kalimat peran halaman dalam alur kerja. */
  summary: string;
  /** 1 kalimat untuk strip sambutan kunjungan pertama. */
  welcome: string;
  workflow: string[];
  tips: string[];
  steps: TourStep[];
  /** Halaman hanya untuk peran ini (katalog & tur). */
  roles?: GuideRole[];
  /** Halaman khusus Co-Founder (atau CEO/CFO). */
  coFounderOnly?: boolean;
  /** false = halaman berlayar sendiri (tanpa strip & tur), tetap tampil di katalog. */
  inShell?: boolean;
  /** Kata kunci tambahan untuk pencarian katalog. */
  keywords?: string[];
}

const LEDGER: GuideRole[] = ["SUPER_ADMIN", "FINANCE_ADMIN"];

export const PAGE_GUIDES: PageGuide[] = [
  {
    key: "beranda",
    pattern: "/",
    href: "/",
    title: "Beranda",
    summary: "Ruang kendali harian: ringkasan sprint pekan ini, tugas Anda, kalender tenggat, dan pintasan alat kerja tim.",
    welcome: "Selamat datang di Beranda — pantau sprint pekan ini, tenggat terdekat, dan pintasan kerja dalam satu layar.",
    workflow: [
      "Cek ringkasan sprint & KPI tugas di bagian atas.",
      "Buka Kalender Tugas untuk melihat tenggat dan agenda Monev.",
      "Klik tugas di \u201cTugas Saya Pekan Ini\u201d untuk melampirkan bukti kerja.",
      "Ketik di kolom Cari & AI: pilih halaman/tugas, ketik \u201cbuka \u2026\u201d, atau tekan Enter untuk bertanya ke AI Assistant.",
    ],
    tips: [
      "Pengingat tenggat otomatis dikirim H-1 dan 5 jam sebelum batas waktu.",
      "Mode Ujian (H-7 UTS/UAS) melonggarkan ritme kerja; sakelarnya ada di sidebar.",
      "Klik nama rekan di Transparansi 7 Co-Founder untuk memfilter Papan Tugas.",
    ],
    steps: [
      { target: "dashboard-ai-search", title: "Cari atau tanya AI", body: "Ketik nama halaman, tugas, atau perintah seperti \u201cbuka syirkah\u201d. Kalimat bebas langsung dikirim ke AI Assistant." },
      { target: "home-kpi", title: "Angka kunci tugas", body: "Total tugas, yang sedang dikerjakan, dan yang menunggu review. Ketuk kartu untuk membuka Papan Tugas." },
      { target: "home-calendar", title: "Kalender tenggat", body: "Tenggat tugas dan agenda Monev dalam satu kalender WIB. Pilih tanggal untuk menambah tugas di hari itu." },
      { target: "home-my-tasks", title: "Tugas Anda", body: "Daftar tugas pekan ini yang ditugaskan kepada Anda. Klik untuk melampirkan bukti kerja." },
      { target: "shell-help", title: "Panduan selalu siap", body: "Buka Panduan kapan saja untuk alur kerja halaman aktif dan cara pakai halaman lain." },
    ],
    keywords: ["dashboard", "kpi", "kalender", "sprint", "cari", "ai assistant", "command bar"],
  },
  {
    key: "tugas",
    pattern: "/tugas",
    href: "/tugas",
    title: "Papan Tugas",
    summary: "Tempat seluruh tugas sprint dibuat, dikerjakan, dikumpulkan buktinya, dan direview oleh pembuat tugas.",
    welcome: "Selamat datang di Papan Tugas — buat tugas, kumpulkan bukti kerja, dan pantau progres tim dengan rapi.",
    workflow: [
      "Tekan Tambah Tugas, isi judul, tenggat, dan PIC (bisa seluruh tim).",
      "Status berubah otomatis: dibuka penerima menjadi Dikerjakan.",
      "Kumpulkan bukti berupa file atau link sebelum Menunggu Review.",
      "Pembuat tugas memeriksa lalu menandai Selesai atau meminta revisi.",
    ],
    tips: [
      "Hanya pembuat tugas yang dapat menandai Selesai (creator lock).",
      "Tab Perlu Review menampung hasil kerja yang menunggu keputusan Anda.",
      "Tugas yang dihapus masuk Sampah & Arsip dan terhapus permanen setelah 30 hari.",
      "Pengingat tenggat dikirim H-1 dan 5 jam sebelum batas waktu.",
    ],
    steps: [
      { target: "tugas-filters", title: "Fokus & filter", body: "Pilih cakupan (Tugas Saya, Seluruh Tim, Perlu Review) dan filter pekan atau divisi. Daftar langsung menyesuaikan." },
      { target: "tugas-new", title: "Buat tugas baru", body: "Tambahkan tugas lengkap dengan tenggat dan PIC. Tugas tim akan menampilkan progres tiap anggota." },
      { target: "tugas-list", title: "Daftar tugas", body: "Semua tugas sesuai filter tampil di sini, terbaru di atas. Label Terlambat muncul otomatis bila lewat tenggat." },
      { target: "tugas-card", title: "Buka detail tugas", body: "Klik kartu untuk membaca brief, mengumpulkan bukti file atau link, dan melihat jejak status." },
    ],
    keywords: ["proyek", "task", "kanban", "bukti", "review"],
  },
  {
    key: "tim",
    pattern: "/tim",
    href: "/tim",
    title: "Program Kerja Tim",
    summary: "Profil 7 Co-Founder, struktur 5 layanan, dan matriks peran (RBAC) yang menentukan akses tiap akun.",
    welcome: "Selamat datang di Program Kerja Tim — kenali peran, layanan, dan tanggung jawab setiap Co-Founder.",
    workflow: [
      "Baca Struktur 5 Layanan untuk memahami PIC tiap unit.",
      "Lihat kartu anggota untuk jabatan dan kontak kerja.",
      "Pelajari Matriks Peran untuk tahu siapa boleh mengakses modul apa.",
    ],
    tips: [
      "Peran akun: CEO (Super Admin), CFO (Finance), Ops, Tech & CRM, dan Member.",
      "Penambahan anggota & perubahan peran hanya oleh CEO/Ops dan tercatat di Riwayat Perubahan Tim.",
      "Login memakai Gmail yang sudah diikat; minta CEO melepas ikatan bila ganti akun.",
    ],
    steps: [
      { target: "tim-admin", title: "Kelola anggota", body: "Tambah anggota, ubah peran, atau nonaktifkan akun dari sini. Setiap perubahan tercatat permanen.", roles: ["SUPER_ADMIN", "OPS_ADMIN"] },
      { target: "tim-services", title: "Struktur 5 layanan", body: "Peta layanan studio dan PIC-nya. Gunakan sebagai rujukan saat membagi tugas." },
      { target: "tim-members", title: "Kartu Co-Founder", body: "Jabatan, unit, dan status akun tiap anggota. Lencana menunjukkan akun yang belum aktif." },
      { target: "tim-roles", title: "Matriks peran", body: "Ringkasan hak akses per peran. Tur dan menu menyesuaikan otomatis dengan peran Anda." },
    ],
    keywords: ["anggota", "rbac", "peran", "profil", "pengaturan akun"],
  },
  {
    key: "klien",
    pattern: "/klien",
    href: "/klien",
    title: "Prospek Klien",
    summary: "Pipeline CRM untuk mencatat prospek UMKM, memperbarui tahap penawaran hingga closing, dan menyimpan catatan demo.",
    welcome: "Selamat datang di Prospek Klien — catat prospek dan dorong setiap penawaran sampai closing.",
    workflow: [
      "Tekan Prospek Baru, isi nama usaha, kategori, dan kontak.",
      "Perbarui tahapnya seiring progres: Riset, Demo Siap, Menunggu Feedback, Diskusi Konsep, hingga Deal.",
      "Simpan catatan & tautan demo di panel detail.",
      "Saat deal, buat tugas pengerjaan dan catat kas masuk lewat CFO.",
    ],
    tips: [
      "Filter tahap di bagian atas membantu fokus pada prospek yang perlu ditindaklanjuti.",
      "Prospek yang dihapus masuk Sampah & Arsip (30 hari) sehingga masih bisa dipulihkan.",
      "Pembayaran klien hanya melalui BSI 7350300672 atau QRIS Resmi KaryaKita.",
    ],
    steps: [
      { target: "klien-search", title: "Cari prospek", body: "Ketik nama usaha atau kategori untuk menemukan prospek dengan cepat." },
      { target: "klien-new", title: "Tambah prospek", body: "Catat prospek baru lengkap dengan kategori dan kontak. Prospek langsung masuk pipeline." },
      { target: "klien-stages", title: "Filter tahap", body: "Saring pipeline per tahap penawaran. Angka di tiap tombol menunjukkan jumlah prospek." },
      { target: "klien-list", title: "Umpan cepat prospek", body: "Pilih prospek untuk membuka detail, memperbarui tahap, dan menulis catatan demo." },
    ],
    keywords: ["crm", "pipeline", "lead", "penawaran", "closing", "umkm"],
  },
  {
    key: "monev",
    pattern: "/monev",
    href: "/monev",
    title: "Media & Monev",
    summary: "Monitoring & evaluasi sprint pekanan, catatan meeting, dan bukti eksposur media untuk laporan ke pembimbing.",
    welcome: "Selamat datang di Media & Monev — rangkum progres sprint, catat meeting, dan simpan bukti publikasi.",
    workflow: [
      "Pilih sprint, lalu baca ringkasan angka pekanan.",
      "Tulis catatan evaluasi dan salin ringkasan Monev untuk dosen pembimbing.",
      "Catat publikasi media beserta tautan buktinya.",
      "Buka tab Catatan Meeting untuk notulen dan tindak lanjut.",
    ],
    tips: [
      "Agenda Monev berstatus Rencana tampil juga di Kalender Beranda.",
      "Ringkasan yang disalin otomatis menandai bila Mode Ujian aktif pada sprint itu.",
    ],
    steps: [
      { target: "monev-actions", title: "Aksi sprint", body: "Salin ringkasan Monev, atur Mode Ujian, atau buat sprint baru dari sini." },
      { target: "monev-tabs", title: "Laporan & meeting", body: "Beralih antara Laporan Sprint dan Catatan Meeting tanpa pindah halaman." },
      { target: "monev-stats", title: "Angka pekanan", body: "Ringkasan tugas selesai, berjalan, dan publikasi pada sprint terpilih." },
      { target: "monev-notes", title: "Catatan evaluasi", body: "Tulis refleksi pekanan dan rekap status tugas sebagai bahan laporan." },
      { target: "monev-media", title: "Catat publikasi", body: "Simpan press release dan bukti eksposur media lengkap dengan tautannya." },
    ],
    keywords: ["monitoring", "evaluasi", "meeting", "notulen", "media", "press release"],
  },
  {
    key: "pembukuan",
    pattern: "/spreadsheets",
    href: "/spreadsheets",
    title: "Pembukuan",
    roles: LEDGER,
    summary: "Buku kas resmi studio (khusus CEO & CFO): transaksi masuk/keluar, Persetujuan Kas Maker-Checker, dan ekspor ke Google Sheets/Excel.",
    welcome: "Selamat datang di Pembukuan — catat kas masuk & keluar dan verifikasi pengajuan dengan Maker-Checker.",
    workflow: [
      "Catat transaksi dengan kanal BSI 7350300672, QRIS, atau kas tunai beserta bukti.",
      "Periksa tab Persetujuan untuk pengajuan anggota yang menunggu verifikasi.",
      "Setujui atau tolak dengan catatan; transaksi terverifikasi masuk laporan.",
      "Ekspor tab aktif ke Google Sheets, Excel, atau PDF untuk arsip.",
    ],
    tips: [
      "Transaksi tidak dihapus permanen: gunakan pembatalan dengan alasan agar jejak audit utuh.",
      "Kode transaksi KK-2026-xxx dibuat otomatis dan berurutan.",
      "Tidak ada kanal pembayaran lain selain BSI dan QRIS Resmi KaryaKita.",
    ],
    steps: [
      { target: "pembukuan-tabs", title: "Tab pembukuan", body: "Catat Transaksi, Persetujuan Kas, Ringkasan, Langganan Sewa, Daftar Harga, hingga Sampah dalam satu baris tab. Angka di Persetujuan Kas menandai antrean." },
      { target: "pembukuan-quick", title: "Catat cepat", body: "Pintasan ponsel untuk mencatat kas masuk atau keluar dalam beberapa ketukan." },
      { target: "pembukuan-export", title: "Ekspor & cetak", body: "Salin tab aktif ke Google Sheets, unduh Excel, atau cetak PDF berkop resmi." },
      { target: "pembukuan-status", title: "Ringkasan baris", body: "Jumlah baris dan total nominal tab aktif selalu terlihat di bilah bawah." },
    ],
    keywords: ["keuangan", "kas", "transaksi", "maker-checker", "persetujuan", "spreadsheet"],
  },
  {
    key: "laporan",
    pattern: "/laporan-keuangan",
    href: "/laporan-keuangan",
    title: "Laporan Keuangan",
    summary: "Laporan eksekutif baca-saja (SSOT) untuk seluruh Co-Founder: arus kas terverifikasi, kas cadangan, zakat, dan proyeksi.",
    welcome: "Selamat datang di Laporan Keuangan — baca arus kas terverifikasi tanpa risiko mengubah data mentah.",
    workflow: [
      "Pilih periode bulan atau Semua 2026.",
      "Baca ringkasan arus kas, kas cadangan, dan zakat 2,5%.",
      "Ajukan transaksi bila Anda menerima atau mengeluarkan uang studio.",
      "Cetak laporan PDF untuk rapat atau arsip.",
    ],
    tips: [
      "Hanya transaksi yang sudah diverifikasi CEO/CFO yang dihitung di laporan.",
      "Pengajuan anggota masuk antrean Maker-Checker CFO sebelum tercatat.",
    ],
    steps: [
      { target: "laporan-stamp", title: "Stempel verifikasi", body: "Menunjukkan data sudah diverifikasi CFO/CEO beserta waktu pembaruan terakhir." },
      { target: "laporan-actions", title: "Ajukan, periode & cetak", body: "Ajukan transaksi untuk diverifikasi, ganti periode, atau cetak PDF berkop resmi." },
      { target: "laporan-syirkah", title: "Estimasi syirkah", body: "Gambaran pembagian kas cadangan, zakat, dan bagi hasil dari kas terverifikasi." },
      { target: "laporan-projection", title: "Proyeksi kas", body: "Perkiraan arus kas ke depan berdasarkan data yang sudah tercatat." },
    ],
    keywords: ["ssot", "laba rugi", "arus kas", "zakat", "laporan"],
  },
  {
    key: "bagi-hasil",
    pattern: "/bagi-hasil",
    href: "/bagi-hasil",
    title: "Bagi Hasil Syirkah",
    coFounderOnly: true,
    summary: "Pembagian laba bersih per proyek (akad Syirkah \u2018Abdan, Opsi B): Eksekutor 40%, Closer 20%, Pool Co-Founder 20%, Zakat 2,5%, Kas Studio 17,5% \u2014 berbasis kas masuk.",
    welcome: "Selamat datang di Bagi Hasil Syirkah — lihat slip pribadi, ledger proyek terkunci, dan simulasikan pembagian laba.",
    workflow: [
      "CFO menyusun perhitungan per proyek dari kas masuk Pembukuan (laba bersih = omzet \u2212 at-cost).",
      "CFO mengajukan; CEO memeriksa lalu Setujui & Kunci atau mengembalikan ke draf.",
      "Setelah terkunci, CFO mencatat pencairan per penerima dengan bukti BSI/QRIS.",
      "Setiap Co-Founder membaca slip pribadinya dan mencetak Slip PDF A4.",
    ],
    tips: [
      "Penyetuju tidak boleh sama dengan pengaju (Maker-Checker).",
      "Tahap DP 50%: porsi tim ditahan sampai pelunasan & BAST dikonfirmasi CEO.",
      "Pool dibagi rata ke Co-Founder aktif yang bukan pelaksana; porsi Non-Aktif masuk Kas Studio.",
      "Pembulatan Rupiah selalu masuk Kas Studio sehingga total tepat 100% laba bersih.",
    ],
    steps: [
      { target: "bh-kpis", title: "Ringkasan syirkah", body: "Total laba terbagi, zakat, progres Kas Studio menuju target, dan dana menunggu pencairan." },
      { target: "bh-tabs", title: "Empat bagian", body: "Slip Saya, Ledger Proyek, Simulator, dan Pengaturan (CFO/CEO). Geser tab di ponsel." },
      { target: "bh-balance", title: "Saldo pribadi", body: "Total bagi hasil yang sudah cair dan yang menunggu pencairan untuk akun Anda." },
      { target: "bh-print", title: "Cetak slip", body: "Unduh rekap slip bagi hasil berformat A4 lengkap dengan status verifikasi CFO/CEO." },
    ],
    keywords: ["syirkah", "profit sharing", "slip", "40/20/20/20", "zakat", "maker-checker"],
  },
  {
    key: "studio",
    pattern: "/studio-data",
    href: "/studio-data",
    title: "Studio Data",
    summary: "Susun laporan visual (grafik, tabel, KPI) dari data operasional dan Lembar Kerja, lalu ekspor ke PDF.",
    welcome: "Selamat datang di Studio Data — susun laporan visual dari data operasional dan ekspor ke PDF dengan cepat.",
    workflow: [
      "Pilih template atau laporan kosong.",
      "Tambahkan widget grafik/tabel dan pilih sumber datanya.",
      "Atur filter tanggal & kategori agar laporan fokus.",
      "Cetak atau simpan sebagai PDF A4 lanskap.",
    ],
    tips: [
      "Laporan yang dihapus masuk Sampah & Arsip; arsipkan bila hanya ingin menyembunyikan.",
      "Sumber Lembar Kerja selalu membaca nilai rumus terbaru.",
    ],
    steps: [
      { target: "studio-create", title: "Buat laporan", body: "Mulai dari template siap pakai atau laporan kosong." },
      { target: "studio-list", title: "Daftar laporan", body: "Semua laporan yang boleh Anda buka. Menu kartu berisi Arsipkan dan Hapus." },
      { target: "studio-card", title: "Buka laporan", body: "Klik kartu untuk membuka editor visual laporan tersebut." },
    ],
    keywords: ["dashboard", "grafik", "chart", "laporan visual", "pdf"],
  },
  {
    key: "studio-editor",
    pattern: "/studio-data/[id]",
    href: "/studio-data",
    title: "Editor Studio Data",
    summary: "Kanvas laporan: tambah halaman & widget, hubungkan sumber data, atur filter, lalu ekspor PDF.",
    welcome: "Ini editor Studio Data — atur widget di kanvas, pilih sumber data, dan ekspor PDF.",
    workflow: [
      "Aktifkan mode Edit untuk menambah atau memindah widget.",
      "Pilih sumber data tiap widget (operasional atau Lembar Kerja).",
      "Gunakan filter tanggal & kategori untuk seluruh halaman.",
      "Kembali ke mode Lihat lalu Cetak PDF.",
    ],
    tips: ["Perubahan tersimpan otomatis; indikator simpan ada di bilah alat.", "Halaman laporan bisa ditambah, diganti nama, atau dihapus."],
    steps: [
      { target: "studio-toolbar", title: "Bilah alat", body: "Judul laporan, status simpan otomatis, dan aksi utama ada di sini." },
      { target: "studio-mode", title: "Mode Lihat / Edit", body: "Beralih ke Edit untuk menyusun widget, lalu kembali ke Lihat untuk presentasi." },
      { target: "studio-filters", title: "Filter laporan", body: "Saring seluruh widget berdasarkan rentang tanggal dan kategori." },
      { target: "studio-canvas", title: "Kanvas widget", body: "Area grafik dan tabel laporan. Di mode Edit, setiap widget bisa diatur lebarnya." },
      { target: "studio-print", title: "Ekspor PDF", body: "Cetak laporan berkop resmi dalam format A4 lanskap." },
    ],
    keywords: ["widget", "kanvas", "editor laporan"],
  },
  {
    key: "lembar",
    pattern: "/lembar-kerja",
    href: "/lembar-kerja",
    title: "Lembar Kerja",
    summary: "Spreadsheet kolaboratif tim dengan rumus, template divisi, hak akses per lembar, dan ekspor xlsx.",
    welcome: "Selamat datang di Lembar Kerja — buat spreadsheet tim dari template atau lembar kosong.",
    workflow: [
      "Pilih template divisi atau buat lembar kosong.",
      "Atur akses: publik tim atau terbatas per anggota.",
      "Isi data bersama secara langsung; perubahan tersimpan per sel.",
      "Ekspor ke xlsx/CSV atau jadikan sumber Studio Data.",
    ],
    tips: ["Lembar yang dihapus masuk Sampah & Arsip selama 30 hari.", "Lembar keuangan CFO dibatasi aksesnya secara default."],
    steps: [
      { target: "lembar-create", title: "Lembar kosong", body: "Buat spreadsheet baru dari nol untuk divisi Anda." },
      { target: "lembar-templates", title: "Template siap pakai", body: "Mulai lebih cepat dengan template kolom yang sudah disiapkan per kebutuhan." },
      { target: "lembar-filters", title: "Filter divisi", body: "Tampilkan lembar per divisi agar daftar tetap ringkas." },
      { target: "lembar-list", title: "Daftar lembar", body: "Lembar yang boleh Anda buka; lencana menunjukkan akses dan divisi." },
    ],
    keywords: ["spreadsheet", "excel", "rumus", "template", "xlsx"],
  },
  {
    key: "lembar-editor",
    pattern: "/lembar-kerja/[id]",
    href: "/lembar-kerja",
    title: "Editor Lembar Kerja",
    summary: "Grid spreadsheet kolaboratif: rumus (SUMIF, VLOOKUP, IMPORTRANGE berizin), multi-kursor, komentar, sortir/filter.",
    welcome: "Ini editor Lembar Kerja — sunting bersama tim secara langsung dengan rumus dan komentar.",
    workflow: [
      "Klik sel lalu ketik; awali dengan = untuk rumus.",
      "Gunakan tab bawah untuk beberapa lembar dalam satu berkas.",
      "Lihat kursor rekan yang sedang membuka lembar yang sama.",
      "Ekspor xlsx/CSV dari menu ekspor.",
    ],
    tips: ["Perubahan dikirim per sel sehingga suntingan bersamaan tidak saling menimpa.", "IMPORTRANGE hanya membaca lembar yang boleh Anda akses."],
    steps: [
      { target: "lembar-toolbar", title: "Bilah format", body: "Tebal, miring, perataan, sorot warna, kotak centang, dan dropdown sel." },
      { target: "lembar-formula", title: "Bilah rumus", body: "Lihat dan sunting isi sel aktif; ketik = untuk memulai rumus." },
      { target: "lembar-tabs", title: "Tab lembar", body: "Tambah, ganti nama, warnai, atau gandakan tab dalam berkas ini." },
      { target: "lembar-presence", title: "Rekan aktif", body: "Avatar rekan yang sedang membuka lembar ini secara langsung." },
      { target: "lembar-export", title: "Ekspor", body: "Unduh berkas sebagai xlsx atau CSV." },
    ],
    keywords: ["sel", "rumus", "formula", "kolaborasi"],
  },
  {
    key: "sampah",
    pattern: "/sampah",
    href: "/sampah",
    title: "Sampah & Arsip",
    summary: "Tempat item yang dihapus (Sampah, terhapus permanen otomatis setelah 30 hari) dan item yang disimpan rapi (Arsip, tidak pernah dihapus).",
    welcome: "Selamat datang di Sampah & Arsip — pulihkan item terhapus sebelum 30 hari atau buka arsip kapan saja.",
    workflow: [
      "Pilih tampilan Sampah atau Arsip.",
      "Saring per jenis: tugas, prospek, laporan, lembar kerja, atau keuangan.",
      "Tekan Pulihkan untuk mengembalikan item ke tempat asalnya.",
    ],
    tips: [
      "Arsip = disimpan tanpa dihapus; Sampah = terhapus permanen setelah 30 hari.",
      "Hitung mundur di tiap item menunjukkan sisa hari sebelum terhapus.",
      "Sampah Keuangan hanya terlihat oleh CEO & CFO.",
    ],
    steps: [
      { target: "sampah-retention", title: "Masa simpan 30 hari", body: "Item di Sampah terhapus permanen otomatis setelah 30 hari." },
      { target: "sampah-views", title: "Sampah vs Arsip", body: "Arsip menyimpan item tanpa batas waktu; Sampah menampung item yang dihapus." },
      { target: "sampah-filters", title: "Filter jenis", body: "Tampilkan hanya tugas, prospek, laporan, lembar, atau keuangan." },
      { target: "sampah-list", title: "Daftar item", body: "Setiap item menampilkan asal dan sisa hari sebelum terhapus." },
      { target: "sampah-restore", title: "Pulihkan", body: "Kembalikan item ke halaman asalnya dalam satu ketukan." },
    ],
    keywords: ["trash", "hapus", "pulihkan", "restore", "arsip", "30 hari"],
  },
  {
    key: "pembayaran",
    pattern: "/pengaturan-pembayaran",
    href: "/pengaturan-pembayaran",
    title: "Pengaturan Pembayaran",
    summary: "Kanal pembayaran resmi studio: QRIS Resmi KaryaKita (0% admin) dan rekening BSI 7350300672, yang juga dibaca website publik.",
    welcome: "Selamat datang di Pengaturan Pembayaran — kelola QRIS resmi dan rekening BSI yang tampil ke klien.",
    workflow: [
      "Periksa QRIS aktif dan data rekening BSI.",
      "Unggah QRIS baru bila merchant berganti (CEO/CFO).",
      "Cek riwayat perubahan sebelum membagikan ke klien.",
    ],
    tips: [
      "Kanal resmi hanya BSI 7350300672 a.n. Syauqi Muhammad Al Fatih dan QRIS Resmi KaryaKita.",
      "Perubahan QRIS langsung dipakai website publik karyakita-ai.vercel.app.",
    ],
    steps: [
      { target: "pembayaran-qris", title: "QRIS aktif", body: "QRIS Resmi KaryaKita yang sedang dipakai, lengkap dengan nama merchant dan NMID." },
      { target: "pembayaran-upload", title: "Ganti QRIS", body: "Unggah QRIS baru; versi lama tetap tercatat di riwayat.", roles: ["SUPER_ADMIN", "FINANCE_ADMIN"] },
      { target: "pembayaran-bank", title: "Rekening BSI", body: "Nomor rekening resmi untuk transfer klien." },
      { target: "pembayaran-audit", title: "Riwayat perubahan", body: "Jejak siapa mengubah QRIS dan kapan." },
    ],
    keywords: ["qris", "bsi", "rekening", "transfer", "pembayaran"],
  },
  {
    key: "academy",
    pattern: "/ai-academy-cms",
    href: "/ai-academy-cms",
    title: "AI Academy CMS",
    summary: "Kelola peserta & kode akses, Prompt Pack, serta video webinar dan PDF untuk website publik AI Academy.",
    welcome: "Selamat datang di AI Academy CMS — kelola peserta, Prompt Pack, dan materi webinar.",
    workflow: [
      "Verifikasi peserta dan bagikan kode akses.",
      "Tambah atau perbarui Prompt Pack.",
      "Unggah tautan video webinar dan PDF materi.",
      "Cek tampilan di halaman publik.",
    ],
    tips: ["Konten yang dipublikasikan langsung dibaca website publik AI Academy."],
    steps: [
      { target: "academy-tabs", title: "Tiga bagian CMS", body: "Peserta & Kode Akses, Prompt Pack, serta Video Webinar & PDF." },
      { target: "academy-public", title: "Halaman publik", body: "Buka halaman AI Academy untuk melihat hasilnya seperti peserta." },
      { target: "academy-content", title: "Area kelola", body: "Daftar dan formulir untuk bagian yang sedang aktif." },
    ],
    keywords: ["academy", "peserta", "prompt", "webinar"],
  },
  {
    key: "artikel",
    pattern: "/articles",
    href: "/articles",
    title: "Artikel & Rilis",
    summary: "Newsroom studio: tulis, review, dan publikasikan artikel serta press release ke karyakita-ai.vercel.app/artikel.",
    welcome: "Selamat datang di Artikel & Rilis — tulis dan publikasikan cerita studio ke website publik.",
    workflow: [
      "Tekan Artikel Baru dan tulis di editor blok.",
      "Ajukan review; editor memberi catatan bila perlu.",
      "Publikasikan; website publik langsung diperbarui.",
    ],
    tips: ["Editor artikel memiliki tur 5 langkah sendiri saat pertama dibuka.", "Gunakan filter status untuk melihat draf, review, dan terbit."],
    steps: [
      { target: "artikel-stats", title: "Ringkasan status", body: "Jumlah artikel draf, menunggu review, dan terbit." },
      { target: "artikel-new", title: "Artikel baru", body: "Mulai menulis artikel atau press release baru di editor blok." },
      { target: "artikel-chips", title: "Filter status", body: "Saring daftar berdasarkan status artikel." },
      { target: "artikel-list", title: "Daftar artikel", body: "Klik artikel untuk membuka editor." },
    ],
    keywords: ["artikel", "newsroom", "press release", "blog", "cms"],
  },
  {
    key: "artikel-editor",
    pattern: "/articles/[id]",
    href: "/articles",
    title: "Editor Artikel",
    inShell: false,
    summary: "Editor blok untuk artikel & press release dengan autosave, panel Review, dan tombol Publikasikan.",
    welcome: "",
    workflow: ["Tulis dengan blok (judul, paragraf, gambar, kutipan).", "Perubahan tersimpan otomatis.", "Buka panel Review untuk catatan editor, lalu Publikasikan."],
    tips: ["Tur editor 5 langkah muncul pertama kali dan bisa diulang dari editor."],
    steps: [],
    keywords: ["tiptap", "editor", "tulis"],
  },
  {
    key: "asisten",
    pattern: "/asisten",
    href: "/asisten",
    title: "Asisten AI",
    inShell: false,
    summary: "Ruang kerja AI untuk menyusun draf tugas, ringkasan, dan ide konten berbasis konteks studio.",
    welcome: "",
    workflow: ["Ketik pertanyaan atau permintaan draf.", "Tinjau jawaban dan salin ke tugas atau dokumen.", "Gunakan riwayat percakapan untuk melanjutkan."],
    tips: ["Asisten juga bisa dibuka dari ikon KaryaKita AI di bilah atas."],
    steps: [],
    keywords: ["ai", "chat", "asisten", "draf"],
  },
];

const compiled = PAGE_GUIDES.map((g) => ({
  guide: g,
  re: new RegExp("^" + g.pattern.replace(/\[[^\]]+\]/g, "[^/]+").replace(/\/$/, "") + "/?$"),
  specificity: g.pattern.split("/").length * 10 - (g.pattern.includes("[") ? 1 : 0),
})).sort((a, b) => b.specificity - a.specificity);

/** Cocokkan rute aktif (termasuk rute dinamis) dengan panduannya. */
export function guideForPath(pathname: string): PageGuide | null {
  const p = pathname.split("?")[0] || "/";
  if (p === "/") return PAGE_GUIDES.find((g) => g.key === "beranda") ?? null;
  if (p === "/articles/baru") return PAGE_GUIDES.find((g) => g.key === "artikel-editor") ?? null;
  for (const c of compiled) if (c.guide.pattern !== "/" && c.re.test(p)) return c.guide;
  return null;
}

export const GUIDE_KEYS = PAGE_GUIDES.map((g) => g.key);

export function canSeeGuide(g: PageGuide, viewer: { role: string; isCoFounder?: boolean }): boolean {
  if (g.roles && !g.roles.includes(viewer.role as GuideRole)) return false;
  if (g.coFounderOnly && !(viewer.isCoFounder || viewer.role === "SUPER_ADMIN" || viewer.role === "FINANCE_ADMIN")) return false;
  return true;
}

export function stepsFor(g: PageGuide, role: string): TourStep[] {
  return g.steps.filter((s) => !s.roles || s.roles.includes(role as GuideRole));
}
