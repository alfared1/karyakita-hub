import { marked, type Token, type Tokens } from "marked";

/**
 * Jembatan Tiptap ↔ Markdown untuk editor artikel.
 *
 * Kontrak penyimpanan tetap Markdown (Article.contentMarkdown) karena website publik merendernya dengan
 * react-markdown + remark-gfm + skipHtml. Blok khusus disimpan dalam bentuk yang tetap terbaca sebagai Markdown
 * biasa, lalu diberi tampilan sendiri oleh remarkArticleBlocks (article-remark.ts):
 * - Callout      → komentar <!--callout:mint--> lalu blockquote.
 * - Gambar       → ![alt](src) dan keterangan miring di baris berikutnya.
 * - Galeri       → tabel satu baris berisi dua gambar.
 * - Video        → tautan "Tonton video di YouTube" pada paragraf sendiri.
 * - Garis bawah & highlight → <u>/<mark>.
 */

export interface DocMark {
  type: string;
  attrs?: Record<string, unknown>;
}
export interface DocNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: DocNode[];
  marks?: DocMark[];
  text?: string;
}

export type CalloutTone = "mint" | "amber";
export const HIGHLIGHT_COLORS: Record<CalloutTone, string> = { mint: "#D8EBE2", amber: "#FDECC8" };
export const VIDEO_LINK_TEXT = "Tonton video di YouTube";

const YOUTUBE_ID =
  /^https?:\/\/(?:www\.|m\.)?(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#]*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})(?![\w-])/;

export function youtubeId(url: string): string | null {
  return YOUTUBE_ID.exec(url.trim())?.[1] ?? null;
}

export function isSafeHref(href: string): boolean {
  return /^(https?:\/\/|mailto:|tel:|\/(?!\/)|#)/i.test(href.trim());
}

/* ───────────── Markdown → dokumen Tiptap ───────────── */

const NAMED_ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00a0" };

function decodeEntities(s: string): string {
  return s.replace(/&(#x[\da-f]{1,6}|#\d{1,7}|\w+);/gi, (all, body: string) => {
    if (body[0] !== "#") return NAMED_ENTITIES[body.toLowerCase()] ?? all;
    const code = /^#x/i.test(body) ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : all;
  });
}

function textNode(text: string, marks: DocMark[]): DocNode[] {
  return text ? [{ type: "text", text, ...(marks.length ? { marks } : {}) }] : [];
}

/** Satukan potongan teks bersebelahan yang penandanya sama (marked memecahnya di tiap karakter escape). */
function mergeText(nodes: DocNode[]): DocNode[] {
  const out: DocNode[] = [];
  for (const node of nodes) {
    const prev = out[out.length - 1];
    if (node.type === "text" && prev?.type === "text" && JSON.stringify(prev.marks) === JSON.stringify(node.marks)) {
      out[out.length - 1] = { ...prev, text: `${prev.text}${node.text}` };
    } else out.push(node);
  }
  return out;
}

function parseInline(tokens: Token[] | undefined, marks: DocMark[] = []): DocNode[] {
  const out: DocNode[] = [];
  let active = marks;
  const withMark = (m: DocMark) => (active.some((x) => x.type === m.type) ? active : [...active, m]);

  for (const token of tokens ?? []) {
    const t = token as Tokens.Generic;
    switch (t.type) {
      case "strong":
        out.push(...parseInline(t.tokens, withMark({ type: "bold" })));
        break;
      case "em":
        out.push(...parseInline(t.tokens, withMark({ type: "italic" })));
        break;
      case "del":
        out.push(...parseInline(t.tokens, withMark({ type: "strike" })));
        break;
      case "codespan":
        out.push(...textNode(t.text, withMark({ type: "code" })));
        break;
      case "link":
        out.push(
          ...parseInline(
            t.tokens,
            isSafeHref(t.href) ? withMark({ type: "link", attrs: { href: t.href } }) : active
          )
        );
        break;
      case "image":
        out.push(imageNode(t));
        break;
      case "br":
        out.push({ type: "hardBreak" });
        break;
      case "html": {
        const tag = t.raw.trim();
        if (/^<u>$/i.test(tag)) active = withMark({ type: "underline" });
        else if (/^<mark\b/i.test(tag)) {
          const tone: CalloutTone = /amber/.test(tag) ? "amber" : "mint";
          active = withMark({ type: "highlight", attrs: { color: HIGHLIGHT_COLORS[tone] } });
        } else if (/^<\/u>$/i.test(tag)) active = active.filter((m) => m.type !== "underline");
        else if (/^<\/mark>$/i.test(tag)) active = active.filter((m) => m.type !== "highlight");
        // HTML lain dibuang, sama seperti di website publik.
        break;
      }
      case "escape":
        out.push(...textNode(decodeEntities(t.text), active));
        break;
      case "checkbox":
        break;
      default:
        if (t.tokens?.length) out.push(...parseInline(t.tokens, active));
        else out.push(...textNode(decodeEntities(String(t.text ?? "")).replace(/ *\n */g, " "), active));
    }
  }
  return mergeText(out);
}

function imageNode(t: Tokens.Generic): DocNode {
  return { type: "figureImage", attrs: { src: t.href, alt: decodeEntities(t.text ?? ""), caption: decodeEntities(t.title ?? "") } };
}

/** Paragraf yang memuat gambar dipecah menjadi blok paragraf & blok gambar. */
function parseParagraph(tokens: Token[] | undefined): DocNode[] {
  const list = (tokens ?? []) as Tokens.Generic[];
  const solid = list.filter((t) => !(t.type === "text" && !t.text.trim()));

  if (solid.length === 1 && solid[0].type === "link" && solid[0].text === VIDEO_LINK_TEXT) {
    const id = youtubeId(solid[0].href);
    if (id) return [{ type: "videoEmbed", attrs: { videoId: id } }];
  }
  if (solid.length === 2 && solid[0].type === "image" && solid[1].type === "em") {
    const img = imageNode(solid[0]);
    const caption = parseInline(solid[1].tokens)
      .map((n) => n.text ?? "")
      .join("");
    return [{ ...img, attrs: { ...img.attrs, caption } }];
  }

  const blocks: DocNode[] = [];
  let run: DocNode[] = [];
  const flush = () => {
    if (run.some((n) => n.type !== "text" || n.text?.trim())) blocks.push({ type: "paragraph", content: run });
    run = [];
  };
  for (const node of parseInline(list)) {
    if (node.type === "figureImage") {
      flush();
      blocks.push(node);
    } else run.push(node);
  }
  flush();
  return blocks;
}

/** Isi inline saja (judul & sel tabel): gambar di dalamnya diganti teks alternatif. */
function inlineOnly(tokens: Token[] | undefined): DocNode[] {
  return parseInline(tokens).flatMap((n) => (n.type === "figureImage" ? textNode(String(n.attrs?.alt ?? ""), []) : [n]));
}

function singleImage(cell: Tokens.TableCell): Tokens.Generic | null {
  const solid = (cell.tokens as Tokens.Generic[]).filter((t) => !(t.type === "text" && !t.text.trim()));
  return solid.length === 1 && solid[0].type === "image" ? solid[0] : null;
}

function parseTable(t: Tokens.Table): DocNode {
  if (t.rows.length === 0 && t.header.length === 2) {
    const images = t.header.map(singleImage);
    if (images[0] && images[1]) {
      return {
        type: "imageGallery",
        attrs: { images: images.map((i) => ({ src: i!.href, alt: decodeEntities(i!.text ?? "") })) },
      };
    }
  }
  const row = (cells: Tokens.TableCell[], type: string): DocNode => ({
    type: "tableRow",
    content: cells.map((c) => ({ type, content: [{ type: "paragraph", content: inlineOnly(c.tokens) }] })),
  });
  return { type: "table", content: [row(t.header, "tableHeader"), ...t.rows.map((r) => row(r, "tableCell"))] };
}

function parseBlocks(tokens: Token[]): DocNode[] {
  const out: DocNode[] = [];
  let callout: CalloutTone | null = null;

  for (const token of tokens) {
    const t = token as Tokens.Generic;
    if (t.type === "space") continue;
    if (t.type === "html") {
      const m = /^\s*<!--\s*callout:(mint|amber)\s*-->\s*$/.exec(t.raw);
      callout = m ? (m[1] as CalloutTone) : null;
      continue;
    }
    const tone = callout;
    callout = null;

    switch (t.type) {
      case "heading":
        out.push({ type: "heading", attrs: { level: t.depth }, content: inlineOnly(t.tokens) });
        break;
      case "paragraph":
        out.push(...parseParagraph(t.tokens));
        break;
      case "text":
        out.push(...parseParagraph(t.tokens ?? [t as Token]));
        break;
      case "blockquote": {
        const content = nonEmpty(parseBlocks(t.tokens ?? []));
        out.push(tone ? { type: "callout", attrs: { tone }, content } : { type: "blockquote", content });
        break;
      }
      case "list": {
        const list = t as unknown as Tokens.List;
        out.push({
          type: list.ordered ? "orderedList" : "bulletList",
          ...(list.ordered ? { attrs: { start: Number(list.start) || 1 } } : {}),
          content: list.items.map((item) => {
            const content = parseBlocks(item.tokens);
            if (content[0]?.type !== "paragraph") content.unshift({ type: "paragraph" });
            return { type: "listItem", content };
          }),
        });
        break;
      }
      case "code":
        out.push({
          type: "codeBlock",
          attrs: { language: t.lang || null },
          content: textNode(t.text, []),
        });
        break;
      case "hr":
        out.push({ type: "horizontalRule" });
        break;
      case "table":
        out.push(parseTable(t as unknown as Tokens.Table));
        break;
      default:
        break;
    }
  }
  return out;
}

const nonEmpty = (blocks: DocNode[]): DocNode[] => (blocks.length ? blocks : [{ type: "paragraph" }]);

export function markdownToDoc(markdown: string): DocNode {
  return { type: "doc", content: nonEmpty(parseBlocks(marked.lexer(markdown, { gfm: true }))) };
}

/* ───────────── Dokumen Tiptap → Markdown ───────────── */

function escapeText(s: string): string {
  return s
    .replace(/\u00a0/g, " ")
    .replace(/\\/g, "\\\\")
    .replace(/([`*[\]<~])/g, "\\$1")
    .replace(/&(?=#?\w+;)/g, "&amp;")
    .replace(/_/g, (_m, i: number, all: string) =>
      /[\p{L}\p{N}]/u.test(all[i - 1] ?? "") && /[\p{L}\p{N}]/u.test(all[i + 1] ?? "") ? "_" : "\\_"
    );
}

/** Cegah awal baris terbaca sebagai judul, daftar, kutipan, atau garis pemisah. */
function escapeLineStart(line: string): string {
  return line
    .replace(/^\s+/, "")
    .replace(/^(#{1,6}|[+-])(?=\s|$)/, "\\$1")
    .replace(/^>/, "\\>")
    .replace(/^(\d{1,9})([.)])(?=\s|$)/, "$1\\$2")
    .replace(/^([-=])(?=\1*\s*$)/, "\\$1");
}

const hasMark = (n: DocNode, type: string) => Boolean(n.marks?.some((m) => m.type === type));
const dropMark = (n: DocNode, type: string): DocNode => ({ ...n, marks: n.marks?.filter((m) => m.type !== type) });

const EMPHASIS = ["bold", "italic", "strike"];
const MARK_ORDER = ["link", ...EMPHASIS, "underline", "highlight", "code"];

/**
 * Penanda seperti ** hanya sah bila menempel pada kata. Spasi (dan tanda baca yang langsung disusul huruf)
 * di tepi teks tebal/miring dipindah ke luar penanda.
 */
function tidyEmphasis(nodes: DocNode[]): DocNode[] {
  let list = nodes;
  for (const mark of EMPHASIS) {
    const next: DocNode[] = [];
    list.forEach((node, i) => {
      if (node.type !== "text" || !hasMark(node, mark) || hasMark(node, "code")) {
        next.push(node);
        return;
      }
      let text = node.text ?? "";
      let lead = "";
      let trail = "";
      const prev = list[i - 1];
      const after = list[i + 1];
      if (!prev || !hasMark(prev, mark)) {
        const wordBefore = /[\p{L}\p{N}]$/u.test(prev?.text ?? "");
        lead = (wordBefore ? /^[\s\p{P}\p{S}]+/u : /^\s+/).exec(text)?.[0] ?? "";
        text = text.slice(lead.length);
      }
      if (!after || !hasMark(after, mark)) {
        const wordAfter = /^[\p{L}\p{N}]/u.test(after?.text ?? "");
        trail = (wordAfter ? /[\s\p{P}\p{S}]+$/u : /\s+$/).exec(text)?.[0] ?? "";
        text = text.slice(0, text.length - trail.length);
      }
      if (lead) next.push(dropMark({ ...node, text: lead }, mark));
      if (text) next.push({ ...node, text });
      if (trail) next.push(dropMark({ ...node, text: trail }, mark));
    });
    list = next;
  }
  return list;
}

function wrapMark(mark: DocMark, inner: string): string {
  switch (mark.type) {
    case "bold":
      return `**${inner}**`;
    case "italic":
      return `*${inner}*`;
    case "strike":
      return `~~${inner}~~`;
    case "underline":
      return `<u>${inner}</u>`;
    case "highlight":
      return mark.attrs?.color === HIGHLIGHT_COLORS.amber
        ? `<mark data-tone="amber">${inner}</mark>`
        : `<mark>${inner}</mark>`;
    case "link": {
      const href = String(mark.attrs?.href ?? "");
      return isSafeHref(href) ? `[${inner}](${linkTarget(href)})` : inner;
    }
    default:
      return inner;
  }
}

const linkTarget = (href: string) => (/[\s()<>]/.test(href) ? `<${href.replace(/[<>\n]/g, encodeURIComponent)}>` : href);

function codeSpan(text: string): string {
  const longest = Math.max(0, ...(text.match(/`+/g) ?? []).map((s) => s.length));
  const fence = "`".repeat(longest + 1);
  const pad = /^`|`$/.test(text) ? " " : "";
  return `${fence}${pad}${text}${pad}${fence}`;
}

function renderRun(nodes: DocNode[], order: string[], breakText: string): string {
  if (order.length === 0) {
    return nodes.map((n) => (n.type === "hardBreak" ? breakText : escapeText(n.text ?? ""))).join("");
  }
  const [mark, ...rest] = order;
  let out = "";
  for (let i = 0; i < nodes.length; ) {
    const current = nodes[i].marks?.find((m) => m.type === mark);
    const key = JSON.stringify(current?.attrs ?? null);
    let j = i + 1;
    while (j < nodes.length) {
      const other = nodes[j].marks?.find((m) => m.type === mark);
      if (Boolean(other) !== Boolean(current) || JSON.stringify(other?.attrs ?? null) !== key) break;
      j++;
    }
    const group = nodes.slice(i, j);
    if (!current) out += renderRun(group, rest, breakText);
    else if (mark === "code") out += codeSpan(group.map((n) => n.text ?? "").join(""));
    else out += wrapMark(current, renderRun(group, rest, breakText));
    i = j;
  }
  return out;
}

const renderInline = (nodes: DocNode[] | undefined, breakText: string) =>
  renderRun(tidyEmphasis(nodes ?? []), MARK_ORDER, breakText).trim();

function renderParagraph(node: DocNode): string {
  return renderInline(node.content, "\\\n").split("\n").map(escapeLineStart).join("\n").replace(/\\$/, (m, i: number, s: string) =>
    // Jeda baris di ujung paragraf tidak bermakna di Markdown.
    s[i - 1] === "\\" ? m : ""
  );
}

function renderImage(attrs: Record<string, unknown> | undefined): string {
  const alt = escapeText(String(attrs?.alt ?? "").replace(/\s+/g, " ").trim());
  return `![${alt}](${linkTarget(String(attrs?.src ?? ""))})`;
}

const escapePipes = (s: string) => s.replace(/\\?\|/g, "\\|");

function renderTable(node: DocNode): string {
  const rows = (node.content ?? []).map((row) =>
    (row.content ?? []).map((cell) =>
      escapePipes((cell.content ?? []).map((p) => renderInline(p.content, " ")).join(" ")).trim()
    )
  );
  const width = Math.max(1, ...rows.map((r) => r.length));
  const line = (cells: string[]) => `| ${Array.from({ length: width }, (_, i) => cells[i] ?? "").join(" | ")} |`;
  return [line(rows[0] ?? []), line(Array(width).fill("---")), ...rows.slice(1).map(line)].join("\n");
}

function renderListItem(item: DocNode, marker: string): string {
  const pad = " ".repeat(marker.length + 1);
  const parts = (item.content ?? []).map((block, i, all) => {
    const text = renderBlock(block, i > 0 && all[i - 1].type === block.type);
    const tight = i > 0 && (block.type === "bulletList" || block.type === "orderedList");
    return i === 0 ? text : `${tight ? "\n" : "\n\n"}${text}`;
  });
  const body = parts
    .join("")
    .split("\n")
    .map((l, i) => (i === 0 || !l ? l : pad + l))
    .join("\n");
  return `${marker} ${body}`.trimEnd();
}

function renderBlock(node: DocNode, alternate: boolean): string {
  switch (node.type) {
    case "paragraph":
      return renderParagraph(node);
    case "heading": {
      const text = renderInline(node.content, " ");
      return text ? `${"#".repeat(Number(node.attrs?.level) || 2)} ${text.replace(/(#+)$/, "\\$1")}` : "";
    }
    case "blockquote":
    case "callout": {
      const quote = renderBlocks(node.content)
        .split("\n")
        .map((l) => (l ? `> ${l}` : ">"))
        .join("\n");
      return node.type === "callout" ? `<!--callout:${node.attrs?.tone === "amber" ? "amber" : "mint"}-->\n\n${quote}` : quote;
    }
    case "bulletList":
      // Dua daftar bersebelahan memakai penanda berbeda agar tidak menyatu.
      return (node.content ?? []).map((item) => renderListItem(item, alternate ? "*" : "-")).join("\n");
    case "orderedList": {
      const start = Number(node.attrs?.start) || 1;
      return (node.content ?? []).map((item, i) => renderListItem(item, `${start + i}${alternate ? ")" : "."}`)).join("\n");
    }
    case "codeBlock": {
      const text = (node.content ?? []).map((n) => n.text ?? "").join("");
      const fence = "`".repeat(Math.max(3, ...(text.match(/`+/g) ?? []).map((s) => s.length + 1)));
      return `${fence}${node.attrs?.language ?? ""}\n${text}\n${fence}`;
    }
    case "horizontalRule":
      return "---";
    case "figureImage": {
      if (!node.attrs?.src) return "";
      const caption = escapeText(String(node.attrs.caption ?? "").replace(/\s+/g, " ").trim());
      return caption ? `${renderImage(node.attrs)}\n*${caption}*` : renderImage(node.attrs);
    }
    case "imageGallery": {
      const images = (node.attrs?.images ?? []) as Record<string, unknown>[];
      return images.length === 2 ? `| ${images.map((i) => escapePipes(renderImage(i))).join(" | ")} |\n| --- | --- |` : "";
    }
    case "videoEmbed":
      return `[${VIDEO_LINK_TEXT}](https://www.youtube.com/watch?v=${node.attrs?.videoId})`;
    case "table":
      return renderTable(node);
    default:
      return node.content ? renderBlocks(node.content) : "";
  }
}

function renderBlocks(nodes: DocNode[] | undefined): string {
  const out: string[] = [];
  let prevType = "";
  let alternate = false;
  for (const node of nodes ?? []) {
    alternate = node.type === prevType ? !alternate : false;
    const text = renderBlock(node, alternate);
    if (!text) continue;
    out.push(text);
    prevType = node.type;
  }
  return out.join("\n\n");
}

export function docToMarkdown(doc: DocNode): string {
  return renderBlocks(doc.content).trim();
}
