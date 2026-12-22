import type { ChainedCommands } from "@tiptap/core";
import {
  Code2,
  Columns2,
  Heading1,
  Heading2,
  Heading3,
  Image as ImageIcon,
  Info,
  List,
  ListOrdered,
  Minus,
  Pilcrow,
  Quote,
  Table as TableIcon,
  TriangleAlert,
  Video,
} from "lucide-react";
import type { CalloutTone, DocNode } from "@/lib/article-markdown";

export interface EditorDialogs {
  image: () => void;
  gallery: () => void;
  video: () => void;
}

export interface BlockItem {
  group: "Tipografi" | "Media" | "Struktur";
  label: string;
  hint: string;
  keywords: string;
  icon: React.ElementType;
  run: (chain: ChainedCommands, dialogs: EditorDialogs) => void;
}

export const calloutNode = (tone: CalloutTone, text?: string): DocNode => ({
  type: "callout",
  attrs: { tone },
  content: [{ type: "paragraph", ...(text ? { content: [{ type: "text", text }] } : {}) }],
});

const heading = (level: 1 | 2 | 3) => (chain: ChainedCommands) => void chain.setNode("heading", { level }).run();

const insertCallout = (tone: CalloutTone) => (chain: ChainedCommands) =>
  void chain.wrapIn("callout", { tone }).run();

export const BLOCK_ITEMS: BlockItem[] = [
  { group: "Tipografi", label: "Heading 1", hint: "Bagian terbesar", keywords: "h1 judul besar", icon: Heading1, run: heading(1) },
  { group: "Tipografi", label: "Heading 2", hint: "Subjudul utama", keywords: "h2 subjudul", icon: Heading2, run: heading(2) },
  { group: "Tipografi", label: "Heading 3", hint: "Subjudul kecil", keywords: "h3 subjudul", icon: Heading3, run: heading(3) },
  { group: "Tipografi", label: "Paragraf", hint: "Teks biasa", keywords: "teks text p", icon: Pilcrow, run: (c) => void c.setParagraph().run() },
  { group: "Tipografi", label: "Kutipan", hint: "Ucapan narasumber", keywords: "quote blockquote", icon: Quote, run: (c) => void c.wrapIn("blockquote").run() },
  { group: "Media", label: "Gambar", hint: "Unggah atau URL", keywords: "image foto upload", icon: ImageIcon, run: (c, d) => (c.run(), d.image()) },
  { group: "Media", label: "Galeri 2 Kolom", hint: "Dua gambar berdampingan", keywords: "gallery foto kolom", icon: Columns2, run: (c, d) => (c.run(), d.gallery()) },
  { group: "Media", label: "Video", hint: "Tautan YouTube", keywords: "youtube embed", icon: Video, run: (c, d) => (c.run(), d.video()) },
  { group: "Media", label: "Blok Kode", hint: "Potongan kode", keywords: "code block", icon: Code2, run: (c) => void c.setNode("codeBlock").run() },
  { group: "Struktur", label: "Daftar Poin", hint: "Daftar tanpa urutan", keywords: "bullet list ul", icon: List, run: (c) => void c.toggleBulletList().run() },
  { group: "Struktur", label: "Daftar Bernomor", hint: "Langkah berurutan", keywords: "ordered list ol angka", icon: ListOrdered, run: (c) => void c.toggleOrderedList().run() },
  { group: "Struktur", label: "Tabel", hint: "3 kolom dengan judul", keywords: "table data", icon: TableIcon, run: (c) => void c.insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run() },
  { group: "Struktur", label: "Garis Pemisah", hint: "Pisahkan bagian", keywords: "divider hr", icon: Minus, run: (c) => void c.setHorizontalRule().run() },
  { group: "Struktur", label: "Callout Mint", hint: "Info penting", keywords: "info box catatan", icon: Info, run: insertCallout("mint") },
  { group: "Struktur", label: "Callout Amber", hint: "Peringatan", keywords: "info box warning perhatian", icon: TriangleAlert, run: insertCallout("amber") },
];

export function searchBlocks(query: string): BlockItem[] {
  const q = query.trim().toLowerCase();
  return q ? BLOCK_ITEMS.filter((b) => `${b.label} ${b.keywords}`.toLowerCase().includes(q)) : BLOCK_ITEMS;
}
