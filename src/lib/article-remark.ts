/**
 * Plugin remark untuk blok khusus editor artikel KaryaKita Hub.
 *
 * Isi artikel tetap Markdown biasa dan HTML mentah tetap dibuang (skipHtml). Plugin ini hanya mengenali
 * pola tetap yang ditulis editor lalu memberinya elemen sendiri:
 * - <!--callout:mint|amber--> diikuti kutipan  → kotak callout
 * - <u>…</u>, <mark>…</mark>                   → garis bawah & highlight
 * - gambar diikuti teks miring                 → figure + figcaption
 * - tabel satu baris berisi dua gambar         → galeri dua kolom
 * - tautan "Tonton video di YouTube"           → pemutar video
 *
 * Berkas ini ada di karyakita-web dan karyakita-hub (pratinjau); ubah keduanya bersamaan.
 */
interface MdNode {
  type: string;
  value?: string;
  url?: string;
  children?: MdNode[];
  data?: { hName?: string; hProperties?: Record<string, string> };
}

const VIDEO_LINK_TEXT = "Tonton video di YouTube";
const YOUTUBE_WATCH = /^https:\/\/www\.youtube\.com\/watch\?v=([\w-]{11})$/;
const INLINE_OPEN = /^<(u|mark)(?: data-tone="(amber)")?>$/;

const isBlank = (n: MdNode) => n.type === "text" && !n.value?.trim();
const solid = (n: MdNode) => (n.children ?? []).filter((c) => !isBlank(c));

function element(hName: string, children: MdNode[], hProperties: Record<string, string> = {}): MdNode {
  return { type: "paragraph", data: { hName, hProperties }, children };
}

/** Pasangkan tag pembuka & penutup yang bersaudara; tag tanpa pasangan dibiarkan lalu dibuang skipHtml. */
function wrapInline(nodes: MdNode[]): MdNode[] {
  const out: MdNode[] = [];
  for (let i = 0; i < nodes.length; i++) {
    const open = nodes[i].type === "html" ? INLINE_OPEN.exec(nodes[i].value ?? "") : null;
    const end = open ? nodes.findIndex((n, j) => j > i && n.type === "html" && n.value === `</${open[1]}>`) : -1;
    if (!open || end < 0) {
      out.push(nodes[i]);
      continue;
    }
    out.push({
      type: "emphasis",
      data: { hName: open[1], hProperties: open[2] ? { "data-tone": open[2] } : {} },
      children: wrapInline(nodes.slice(i + 1, end)),
    });
    i = end;
  }
  return out;
}

function transformBlock(node: MdNode): MdNode {
  const parts = solid(node);
  if (node.type === "paragraph") {
    const [first, second] = parts;
    if (parts.length === 1 && first.type === "link" && first.children?.[0]?.value === VIDEO_LINK_TEXT) {
      const id = YOUTUBE_WATCH.exec(first.url ?? "")?.[1];
      if (id) return element("div", [], { "data-video": id });
    }
    if (parts.length === 2 && first.type === "image" && second.type === "emphasis" && !second.data) {
      return element("figure", [first, element("figcaption", second.children ?? [])]);
    }
  }
  if (node.type === "table" && node.children?.length === 1) {
    const cells = (node.children[0].children ?? []).map(solid);
    if (cells.length === 2 && cells.every((c) => c.length === 1 && c[0].type === "image")) {
      return element("div", cells.flat(), { "data-gallery": "" });
    }
  }
  return node;
}

function transform(parent: MdNode) {
  if (!parent.children) return;
  const out: MdNode[] = [];
  let tone: string | undefined;
  for (const child of wrapInline(parent.children)) {
    const marker = child.type === "html" ? /^<!--callout:(mint|amber)-->$/.exec(child.value?.trim() ?? "") : null;
    if (marker) {
      tone = marker[1];
      continue;
    }
    transform(child);
    out.push(
      tone && child.type === "blockquote" ? element("div", child.children ?? [], { "data-callout": tone }) : transformBlock(child)
    );
    tone = undefined;
  }
  parent.children = out;
}

export function remarkArticleBlocks() {
  return (tree: unknown) => transform(tree as MdNode);
}
