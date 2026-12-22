import type { ArticleCategory } from "@prisma/client";

export interface ArticleTemplate {
  id: string;
  name: string;
  description: string;
  category: ArticleCategory;
  markdown: string;
}

const ABOUT = `## Tentang KaryaKita AI & Venture Studio

KaryaKita AI & Venture Studio adalah studio digital yang didirikan tujuh mahasiswa Program Studi Sistem Informasi STMIK Tazkia Bogor. KaryaKita membantu pelaku usaha lewat identitas merek, website, analisis data, konten, dan pelatihan AI.

**Kontak:** WhatsApp Bisnis +62 856-5950-6628`;

/** Bagian dalam kurung siku wajib diganti penulis sebelum tayang. */
export const ARTICLE_TEMPLATES: ArticleTemplate[] = [
  {
    id: "press-release",
    name: "Press Release Resmi KaryaKita",
    description: "Pembuka 5W1H, kutipan narasumber, dan profil studio.",
    category: "PRESS_RELEASE",
    markdown: `**[Kota], [tanggal]** — [Siapa melakukan apa, kapan, dan di mana, dalam satu atau dua kalimat.]

[Jelaskan mengapa kabar ini penting bagi pembaca dan siapa yang mendapat manfaatnya.]

## Latar Belakang

[Masalah atau kebutuhan yang mendorong kegiatan ini.]

> "[Kutipan narasumber tentang tujuan kegiatan.]"
>
> [Nama narasumber], [jabatan]

## Rincian Kegiatan

- [Poin utama pertama]
- [Poin utama kedua]
- [Poin utama ketiga]

## Langkah Berikutnya

[Rencana setelah kegiatan ini beserta waktunya.]

---

${ABOUT}`,
  },
  {
    id: "insight-ai",
    name: "Artikel Edukasi & Insight AI",
    description: "Masalah pembaca, konsep, langkah praktik, dan ringkasan.",
    category: "INSIGHT_AI",
    markdown: `[Buka dengan situasi nyata yang dialami pembaca, lalu sebutkan apa yang akan mereka pahami setelah membaca.]

## Apa yang Perlu Dipahami Lebih Dulu

[Jelaskan konsep utamanya dengan bahasa sehari-hari dan satu contoh.]

<!--callout:mint-->

> **Intinya**
>
> [Satu kalimat yang paling perlu diingat pembaca.]

## Cara Menerapkannya

1. **[Langkah pertama]** [Apa yang dilakukan dan hasil yang diharapkan.]
2. **[Langkah kedua]** [Apa yang dilakukan dan hasil yang diharapkan.]
3. **[Langkah ketiga]** [Apa yang dilakukan dan hasil yang diharapkan.]

## Hal yang Perlu Diwaspadai

- [Batasan atau kesalahan umum]
- [Data yang tidak boleh dimasukkan ke alat AI]

## Ringkasan

[Rangkum dalam dua atau tiga kalimat dan ajak pembaca mencoba satu langkah kecil.]`,
  },
  {
    id: "studi-kasus",
    name: "Studi Kasus Klien & Transformasi Digital",
    description: "Kondisi awal, solusi, hasil terukur, dan pelajaran.",
    category: "STUDI_KASUS",
    markdown: `[Perkenalkan klien, bidang usahanya, dan hasil utama proyek dalam dua kalimat.]

<!--callout:amber-->

> **Sebelum tayang**
>
> Pastikan klien sudah menyetujui nama, logo, dan angka yang disebut di artikel ini. Hapus kotak ini setelah disetujui.

## Kondisi Awal

[Proses lama klien dan kendala yang paling terasa.]

## Solusi yang Dikerjakan

[Apa yang dibangun, mengapa pendekatan itu dipilih, dan berapa lama pengerjaannya.]

## Hasil

| Ukuran | Sebelum | Sesudah |
| --- | --- | --- |
| [Metrik pertama] | [Nilai] | [Nilai] |
| [Metrik kedua] | [Nilai] | [Nilai] |

> "[Kutipan klien tentang perubahan yang dirasakan.]"
>
> [Nama klien], [jabatan dan nama usaha]

## Pelajaran dari Proyek Ini

[Hal yang bisa dipakai pelaku usaha lain dengan situasi serupa.]`,
  },
  {
    id: "pengumuman",
    name: "Pengumuman Produk / KaryaKita AI Academy",
    description: "Apa yang baru, untuk siapa, dan cara ikut.",
    category: "KARYAKITA_UPDATE",
    markdown: `[Sebutkan produk atau program baru dan manfaat utamanya dalam satu kalimat.]

## Apa yang Baru

- **[Fitur atau materi pertama]:** [manfaatnya]
- **[Fitur atau materi kedua]:** [manfaatnya]
- **[Fitur atau materi ketiga]:** [manfaatnya]

## Untuk Siapa

[Gambarkan calon pengguna atau peserta dan kebutuhan mereka.]

## Jadwal dan Cara Ikut

| Informasi | Keterangan |
| --- | --- |
| Tanggal | [Tanggal mulai] |
| Tempat | [Lokasi atau daring] |
| Biaya | [Nominal atau gratis] |

<!--callout:mint-->

> **Tanya dulu?**
>
> Hubungi WhatsApp Bisnis KaryaKita di +62 856-5950-6628.`,
  },
];
