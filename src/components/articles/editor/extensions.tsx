"use client";

import React, { useSyncExternalStore } from "react";
import { Extension, Node, mergeAttributes, type Editor, type Range } from "@tiptap/core";
import { PluginKey } from "@tiptap/pm/state";
import { NodeViewContent, NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Highlight from "@tiptap/extension-highlight";
import Link from "@tiptap/extension-link";
import Placeholder from "@tiptap/extension-placeholder";
import { Table } from "@tiptap/extension-table";
import { TableCell } from "@tiptap/extension-table-cell";
import { TableHeader } from "@tiptap/extension-table-header";
import { TableRow } from "@tiptap/extension-table-row";
import Underline from "@tiptap/extension-underline";
import Suggestion, { type SuggestionProps } from "@tiptap/suggestion";
import { isSafeHref, type CalloutTone } from "@/lib/article-markdown";
import { searchBlocks, type BlockItem, type EditorDialogs } from "@/components/articles/editor/blocks";

/* ───────────── Callout ───────────── */

const Callout = Node.create({
  name: "callout",
  group: "block",
  content: "block+",
  defining: true,
  addAttributes() {
    return {
      tone: {
        default: "mint" as CalloutTone,
        parseHTML: (el) => (el.getAttribute("data-callout") === "amber" ? "amber" : "mint"),
        renderHTML: (attrs) => ({ "data-callout": attrs.tone }),
      },
    };
  },
  parseHTML: () => [{ tag: "div[data-callout]" }],
  renderHTML: ({ HTMLAttributes }) => ["div", mergeAttributes(HTMLAttributes), 0],
});

/* ───────────── Gambar dengan alt & keterangan ───────────── */

const fieldClass =
  "w-full rounded-[8px] border-0 bg-transparent px-2 py-1 text-[13px] leading-5 text-[var(--ke-muted)] outline-none placeholder:text-[color:color-mix(in_srgb,var(--ke-muted)_70%,transparent)] focus:bg-[var(--ke-tint)] focus:text-[var(--ke-ink)]";

function FigureImageView({ node, updateAttributes, selected }: NodeViewProps) {
  return (
    <NodeViewWrapper className="kk-figure" data-selected={selected || undefined}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={node.attrs.src} alt={node.attrs.alt} draggable={false} />
      <div className="mt-1.5 grid gap-1 sm:grid-cols-2" contentEditable={false}>
        <input
          className={fieldClass}
          value={node.attrs.caption}
          onChange={(e) => updateAttributes({ caption: e.target.value })}
          placeholder="Keterangan gambar"
          aria-label="Keterangan gambar"
          maxLength={200}
        />
        <input
          className={fieldClass}
          value={node.attrs.alt}
          onChange={(e) => updateAttributes({ alt: e.target.value })}
          placeholder="Alt text (SEO)"
          aria-label="Alt text gambar"
          maxLength={200}
        />
      </div>
    </NodeViewWrapper>
  );
}

const FigureImage = Node.create({
  name: "figureImage",
  group: "block",
  atom: true,
  draggable: true,
  addAttributes: () => ({ src: { default: "" }, alt: { default: "" }, caption: { default: "" } }),
  parseHTML: () => [
    {
      tag: "img[src]",
      // Gambar tempelan berformat data:/blob: tidak bisa disimpan; penulis perlu mengunggahnya.
      getAttrs: (el) => (/^https:\/\//.test(el.getAttribute("src") ?? "") ? null : false),
    },
  ],
  renderHTML: ({ node }) => ["img", { src: node.attrs.src, alt: node.attrs.alt }],
  addNodeView: () => ReactNodeViewRenderer(FigureImageView),
});

/* ───────────── Galeri dua kolom ───────────── */

interface GalleryImage {
  src: string;
  alt: string;
}

function GalleryView({ node, updateAttributes, selected }: NodeViewProps) {
  const images = node.attrs.images as GalleryImage[];
  return (
    <NodeViewWrapper className="kk-gallery" data-selected={selected || undefined}>
      {images.map((img, i) => (
        <div key={i} contentEditable={false}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={img.src} alt={img.alt} draggable={false} />
          <input
            className={`mt-1 ${fieldClass}`}
            value={img.alt}
            onChange={(e) =>
              updateAttributes({ images: images.map((x, j) => (j === i ? { ...x, alt: e.target.value } : x)) })
            }
            placeholder="Alt text (SEO)"
            aria-label={`Alt text gambar ${i + 1}`}
            maxLength={200}
          />
        </div>
      ))}
    </NodeViewWrapper>
  );
}

const ImageGallery = Node.create({
  name: "imageGallery",
  group: "block",
  atom: true,
  draggable: true,
  addAttributes: () => ({
    images: {
      default: [] as GalleryImage[],
      parseHTML: (el) => {
        try {
          return JSON.parse(el.getAttribute("data-images") ?? "[]");
        } catch {
          return [];
        }
      },
      renderHTML: (attrs) => ({ "data-images": JSON.stringify(attrs.images) }),
    },
  }),
  parseHTML: () => [{ tag: "div[data-images]" }],
  renderHTML: ({ HTMLAttributes }) => ["div", HTMLAttributes],
  addNodeView: () => ReactNodeViewRenderer(GalleryView),
});

/* ───────────── Video YouTube ───────────── */

const VideoEmbed = Node.create({
  name: "videoEmbed",
  group: "block",
  atom: true,
  draggable: true,
  addAttributes: () => ({
    videoId: {
      default: "",
      parseHTML: (el) => el.getAttribute("data-video"),
      renderHTML: (attrs) => ({ "data-video": attrs.videoId }),
    },
  }),
  parseHTML: () => [{ tag: "div[data-video]" }],
  renderHTML: ({ node, HTMLAttributes }) => [
    "div",
    mergeAttributes(HTMLAttributes, { class: "kk-video" }),
    [
      "iframe",
      {
        src: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(node.attrs.videoId)}`,
        title: "Video YouTube",
        loading: "lazy",
        allowfullscreen: "true",
        referrerpolicy: "strict-origin-when-cross-origin",
      },
    ],
  ],
});

/* ───────────── Kode: label bahasa ───────────── */

function CodeBlockView({ node, updateAttributes }: NodeViewProps) {
  return (
    <NodeViewWrapper className="relative">
      <input
        contentEditable={false}
        className="absolute right-2 top-2 w-24 rounded-[7px] bg-white/10 px-2 py-0.5 text-right text-[11px] text-white/70 outline-none placeholder:text-white/40 focus:bg-white/20"
        value={node.attrs.language ?? ""}
        onChange={(e) => updateAttributes({ language: e.target.value.replace(/[^\w+#-]/g, "") || null })}
        placeholder="bahasa"
        aria-label="Bahasa pemrograman"
      />
      <pre>
        <NodeViewContent<"code"> as="code" />
      </pre>
    </NodeViewWrapper>
  );
}

/* ───────────── Slash command ───────────── */

export type SlashState = SuggestionProps<BlockItem, BlockItem> | null;

/** Jembatan kecil antara plugin ProseMirror (Suggestion) dan komponen React menu "/". */
export class SlashStore {
  private state: SlashState = null;
  private listeners = new Set<() => void>();
  onKey: ((e: KeyboardEvent) => boolean) | null = null;

  set(next: SlashState) {
    this.state = next;
    this.listeners.forEach((l) => l());
  }
  get = () => this.state;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
}

export const useSlashState = (store: SlashStore) => useSyncExternalStore(store.subscribe, store.get, () => null);

const insideTable = (editor: Editor) => editor.isActive("table");

function slashCommand(store: SlashStore, dialogs: EditorDialogs) {
  return Extension.create({
    name: "slashCommand",
    addProseMirrorPlugins() {
      return [
        Suggestion<BlockItem, BlockItem>({
          editor: this.editor,
          pluginKey: new PluginKey("slashCommand"),
          char: "/",
          startOfLine: true,
          allowSpaces: true,
          // Sel tabel Markdown hanya memuat teks, dan "/" di dalam kode adalah kode.
          allow: ({ editor }) => !insideTable(editor) && !editor.isActive("codeBlock"),
          items: ({ query }) => searchBlocks(query),
          command: ({ editor, range, props }: { editor: Editor; range: Range; props: BlockItem }) =>
            props.run(editor.chain().focus().deleteRange(range), dialogs),
          render: () => ({
            onStart: (props) => store.set(props),
            onUpdate: (props) => store.set(props),
            onExit: () => store.set(null),
            onKeyDown: ({ event }) => store.onKey?.(event) ?? false,
          }),
        }),
      ];
    },
  });
}

/* ───────────── Paket ekstensi ───────────── */

// Sel tabel Markdown hanya bisa memuat satu paragraf teks.
const cellOptions = { content: "paragraph" };

export function createExtensions(store: SlashStore, dialogs: EditorDialogs) {
  return [
    StarterKit.configure({
      link: false,
      underline: false,
      codeBlock: { HTMLAttributes: { spellcheck: "false" } },
      dropcursor: { color: "#0F4C3A", width: 3 },
    }).extend({
      addExtensions() {
        return (this.parent?.() ?? []).map((ext) =>
          ext.name === "codeBlock" ? ext.extend({ addNodeView: () => ReactNodeViewRenderer(CodeBlockView) }) : ext
        );
      },
    }),
    Underline,
    Link.configure({
      openOnClick: false,
      autolink: true,
      defaultProtocol: "https",
      isAllowedUri: (url) => isSafeHref(url),
      HTMLAttributes: { target: null, rel: null },
    }),
    Highlight.configure({ multicolor: true }),
    Placeholder.configure({
      includeChildren: true,
      placeholder: ({ node }) =>
        node.type.name === "heading" ? "Judul bagian" : "Mulai menulis, atau ketik / untuk menyisipkan blok",
    }),
    Table.configure({ resizable: false }),
    TableRow,
    TableHeader.extend(cellOptions),
    TableCell.extend(cellOptions),
    Callout,
    FigureImage,
    ImageGallery,
    VideoEmbed,
    slashCommand(store, dialogs),
  ];
}
