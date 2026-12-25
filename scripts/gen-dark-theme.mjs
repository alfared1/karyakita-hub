#!/usr/bin/env node
/**
 * Generator lapisan Mode Gelap "Deep Forest Slate" KaryaKita.
 *
 * Sebagian besar komponen Hub ditulis dengan warna terang tetap (mis. `bg-white`, `text-[#1D1D1F]`).
 * Skrip ini memindai seluruh kelas warna di `src/`, lalu menulis padanan gelapnya ke
 * `src/app/globals.css` (di antara penanda @dark-theme) dengan pemilih
 * `[data-mode="dark"] [class~="kelas"]`:
 *   - spesifisitas 0,2,0 → mengalahkan utilitas biasa (0,1,0);
 *   - diletakkan SEBELUM `@tailwind utilities` → varian `dark:` yang ditulis manual di komponen
 *     (spesifisitas sama, muncul belakangan) tetap menang;
 *   - tanpa kelas di pemilih → tidak dibuang oleh Tailwind;
 *   - subtree `.kk-keep-light` (mis. kode QR) dikecualikan.
 *
 * Jalankan ulang setelah menambah warna baru: `node scripts/gen-dark-theme.mjs` (cek: `--check`).
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");
const SRC = path.join(ROOT, "src");
const CSS = path.join(SRC, "app", "globals.css");
const START = "/* @dark-theme:start — dibuat oleh scripts/gen-dark-theme.mjs, jangan diedit manual */";
const END = "/* @dark-theme:end */";

/* Palet gelap resmi */
const P = {
  canvas: [8, 17, 14],
  card: [15, 29, 25],
  input: [20, 38, 32],
  text: "#F1F5F9",
  text2: "#CBD5E1",
  muted: "#94A3B8",
  emerald: [52, 211, 153],
  emeraldSolid: "#15634D",
  emeraldSolidHover: "#1B7A5E",
  amber: [245, 158, 11],
  red: [248, 113, 113],
  blue: [56, 189, 248],
};

/* Palet Tailwind yang mungkin dipakai dengan nama (bukan hex). */
const NAMED = {
  white: "#ffffff", black: "#000000",
  "slate-50": "#f8fafc", "slate-100": "#f1f5f9", "slate-200": "#e2e8f0", "slate-300": "#cbd5e1", "slate-400": "#94a3b8", "slate-500": "#64748b", "slate-600": "#475569", "slate-700": "#334155", "slate-800": "#1e293b", "slate-900": "#0f172a",
  "gray-50": "#f9fafb", "gray-100": "#f3f4f6", "gray-200": "#e5e7eb", "gray-300": "#d1d5db", "gray-400": "#9ca3af", "gray-500": "#6b7280", "gray-600": "#4b5563", "gray-700": "#374151", "gray-800": "#1f2937", "gray-900": "#111827",
  "zinc-100": "#f4f4f5", "zinc-200": "#e4e4e7", "zinc-400": "#a1a1aa", "zinc-500": "#71717a", "zinc-600": "#52525b", "zinc-700": "#3f3f46", "zinc-900": "#18181b",
  "neutral-100": "#f5f5f5", "neutral-200": "#e5e5e5", "neutral-500": "#737373", "neutral-700": "#404040", "neutral-900": "#171717",
  "red-50": "#fef2f2", "red-100": "#fee2e2", "red-200": "#fecaca", "red-500": "#ef4444", "red-600": "#dc2626", "red-700": "#b91c1c", "red-800": "#991b1b",
  "rose-50": "#fff1f2", "rose-100": "#ffe4e6", "rose-200": "#fecdd3", "rose-300": "#fda4af", "rose-400": "#fb7185", "rose-500": "#f43f5e", "rose-600": "#e11d48", "rose-700": "#be123c", "rose-800": "#9f1239",
  "amber-50": "#fffbeb", "amber-100": "#fef3c7", "amber-200": "#fde68a", "amber-500": "#f59e0b", "amber-600": "#d97706", "amber-700": "#b45309", "amber-800": "#92400e", "amber-900": "#78350f",
  "emerald-50": "#ecfdf5", "emerald-100": "#d1fae5", "emerald-200": "#a7f3d0", "emerald-500": "#10b981", "emerald-600": "#059669", "emerald-700": "#047857", "emerald-800": "#065f46", "emerald-900": "#064e3b",
  "green-50": "#f0fdf4", "green-100": "#dcfce7", "green-600": "#16a34a", "green-700": "#15803d",
  "sky-50": "#f0f9ff", "sky-100": "#e0f2fe", "sky-600": "#0284c7", "sky-700": "#0369a1",
  "blue-50": "#eff6ff", "blue-100": "#dbeafe", "blue-600": "#2563eb", "blue-700": "#1d4ed8",
};

const VARIANTS = "hover|focus|focus-visible|focus-within|active|disabled|group-hover|placeholder|aria-[a-z]+|data-\\[[a-z-]+(?:=[a-z-]+)?\\]";
const PROPS = "bg|text|border|border-[trblxy]|ring|divide|from|via|to|fill|stroke|outline|decoration|caret";
const COLOR = "white|black|\\[#[0-9a-fA-F]{3,8}\\]|\\[rgba?\\([0-9., ]+\\)\\]|(?:slate|gray|zinc|neutral|red|rose|amber|emerald|green|sky|blue)-\\d{2,3}";
const TOKEN_RE = new RegExp(
  `(?<![\\w:/\\[-])((?:(?:${VARIANTS}):)*)(${PROPS})-(${COLOR})(?:\\/(\\d{1,3}|\\[[\\d.]+\\]))?(?![\\w\\[\\]#-])`,
  "g"
);

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(tsx?|jsx?)$/.test(e.name)) out.push(p);
  }
  return out;
}

const hexToRgb = (hex) => {
  let h = hex.replace("#", "");
  if (h.length === 3 || h.length === 4) h = [...h].map((c) => c + c).join("");
  const n = parseInt(h.slice(0, 6), 16);
  const a = h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1;
  return { rgb: [(n >> 16) & 255, (n >> 8) & 255, n & 255], a };
};
const lum = ([r, g, b]) => {
  const f = (c) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
function hue([r, g, b]) {
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  if (d < 6) return "neutral";
  let h;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  const sat = d / max;
  const L = lum([r, g, b]);
  // Warna sangat terang: rona tipis (#FEF2F2, #FEF3C7) tetap dianggap tint; #EEF5F2 netral.
  if (L > 0.82) {
    if (d < 10) return "neutral";
  } else {
    // Abu-abu kehijauan/kebiruan (mis. #5F6B66, slate #94A3B8, #0F172A) diperlakukan netral.
    if (sat < 0.3) return "neutral";
    if (h >= 185 && h < 260 && (sat < 0.45 || L < 0.03)) return "neutral";
  }
  if (h < 18 || h >= 320) return "red";
  if (h < 70) return "amber";
  if (h < 185) return "emerald";
  return "blue";
}
const rgba = (rgb, a) => (a >= 0.999 ? `rgb(${rgb.join(" ")})` : `rgb(${rgb.join(" ")} / ${+a.toFixed(3)})`);
const withA = (hex, a) => (a >= 0.999 ? hex : rgba(hexToRgb(hex).rgb, a));
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const TINT = { emerald: P.emerald, amber: P.amber, red: P.red, blue: P.blue };

/** Warna gelap untuk satu (properti, warna, alfa); null = biarkan apa adanya. */
function mapColor(kind, rgb, a, raw) {
  const L = lum(rgb);
  const h = hue(rgb);
  if (kind === "text") {
    if (L > 0.6) return null; // teks putih/terang tetap
    if (h === "neutral") return withA(L < 0.03 ? P.text : L < 0.12 ? P.text2 : P.muted, a);
    if (L > 0.4) return null;
    if (h === "emerald") return withA(L < 0.02 ? "#6EE7B7" : "#34D399", a);
    if (h === "amber") return withA(L < 0.1 ? "#FBBF24" : "#F59E0B", a);
    if (h === "red") return withA("#F87171", a);
    return withA("#38BDF8", a);
  }
  if (kind === "bg") {
    if (L > 0.82) {
      if (h === "neutral") {
        if (raw === "white" || L > 0.995) return a >= 0.6 ? rgba(P.card, a) : null; // white/xx tipis = lapisan di atas warna
        return rgba(P.input, a);
      }
      return rgba(TINT[h], clamp(0.13 * a + 0.01, 0.06, 0.16));
    }
    if (h === "neutral") {
      if (L > 0.4) return rgba([255, 255, 255], clamp(0.12 * a, 0.06, 0.14));
      // Hitam/abu pekat ≥ 20% = latar gelap modal / scrim → biarkan; isian tipis → isian putih tipis.
      return a < 0.2 ? rgba([255, 255, 255], clamp(a * 1.5, 0.04, 0.16)) : null;
    }
    if (a < 0.6) return a >= 0.3 ? null : rgba(TINT[h], clamp(a * 1.4, 0.08, 0.3)); // ≥30% = scrim berwarna
    if (L > 0.12) return null; // warna jenuh pekat (titik, indikator, tombol) tetap
    if (h === "emerald") return L < 0.02 ? null : L < 0.07 ? withA(P.emeraldSolid, a) : withA(P.emeraldSolidHover, a);
    return null; // tombol amber/merah/gelap pekat tetap terbaca dengan teks putih
  }
  if (kind === "border") {
    if (h === "neutral") {
      if (L > 0.995 && a < 0.5) return null; // garis putih tipis di atas warna pekat
      return rgba([255, 255, 255], L > 0.6 ? 0.1 : clamp(a * 1.4, 0.08, 0.16));
    }
    if (L > 0.75) return rgba(TINT[h], 0.28);
    if (a >= 0.999 && L < 0.4) return rgba(TINT[h], h === "emerald" ? 0.75 : 0.7);
    return rgba(TINT[h], clamp(a * 1.6, 0.18, 0.5));
  }
  return null;
}

const KIND = { bg: "bg", text: "text", fill: "text", stroke: "text", decoration: "text", caret: "text", border: "border", ring: "border", divide: "border", outline: "border", from: "bg", via: "bg", to: "bg" };

function declarations(prop, color) {
  const base = prop.startsWith("border-") ? "border" : prop;
  const sideProp = { "border-t": "border-top-color", "border-r": "border-right-color", "border-b": "border-bottom-color", "border-l": "border-left-color" };
  switch (base) {
    case "bg": return `background-color: ${color}`;
    case "text": return `color: ${color}`;
    case "fill": return `fill: ${color}`;
    case "stroke": return `stroke: ${color}`;
    case "decoration": return `text-decoration-color: ${color}`;
    case "caret": return `caret-color: ${color}`;
    case "outline": return `outline-color: ${color}`;
    case "ring": return `--tw-ring-color: ${color}`;
    case "divide": return null; // ditangani pemilih anak
    case "border":
      if (prop === "border-x") return `border-left-color: ${color}; border-right-color: ${color}`;
      if (prop === "border-y") return `border-top-color: ${color}; border-bottom-color: ${color}`;
      return `${sideProp[prop] ?? "border-color"}: ${color}`;
    case "from": return `--tw-gradient-from: ${color} var(--tw-gradient-from-position); --tw-gradient-to: ${transparentOf(color)} var(--tw-gradient-to-position); --tw-gradient-stops: var(--tw-gradient-from), var(--tw-gradient-to)`;
    case "via": return `--tw-gradient-to: ${transparentOf(color)} var(--tw-gradient-to-position); --tw-gradient-stops: var(--tw-gradient-from), ${color} var(--tw-gradient-via-position), var(--tw-gradient-to)`;
    case "to": return `--tw-gradient-to: ${color} var(--tw-gradient-to-position)`;
  }
  return null;
}
function transparentOf(color) {
  const m = /rgb\((\d+) (\d+) (\d+)/.exec(color);
  if (m) return `rgb(${m[1]} ${m[2]} ${m[3]} / 0)`;
  const { rgb } = hexToRgb(color);
  return `rgb(${rgb.join(" ")} / 0)`;
}

const NOT_KEEP = ":not(:where(.kk-keep-light, .kk-keep-light *))";
function selector(variants, token, prop) {
  const attr = `[class~="${token}"]`;
  let pre = '[data-mode="dark"] ';
  let suf = "";
  for (const v of variants) {
    if (v === "group-hover") pre += ".group:hover ";
    else if (v === "placeholder") suf += "::placeholder";
    else if (v.startsWith("aria-")) suf += `[${v}="true"]`;
    else if (v.startsWith("data-[")) {
      const [, k, val] = /^data-\[([a-z-]+)(?:=([a-z-]+))?\]$/.exec(v);
      suf += val ? `[data-${k}="${val}"]` : `[data-${k}]`;
    } else suf += `:${v}`;
  }
  const el = `${attr}${NOT_KEEP}`;
  if (prop === "divide") {
    // > * + * seperti Tailwind; placeholder tidak relevan untuk divide.
    return `${pre}${el}${suf.replace("::placeholder", "")} > :not([hidden]) ~ :not([hidden])`;
  }
  // ::placeholder harus di akhir
  const pseudoEl = suf.includes("::placeholder") ? "::placeholder" : "";
  return `${pre}${el}${suf.replace("::placeholder", "")}${pseudoEl}`;
}

const tokens = new Map();
for (const file of walk(SRC)) {
  const text = fs.readFileSync(file, "utf8");
  for (const m of text.matchAll(TOKEN_RE)) tokens.set(m[0], m);
}

const rules = [];
const skipped = [];
for (const [token, m] of [...tokens].sort(([a], [b]) => a.localeCompare(b))) {
  const variants = m[1] ? m[1].slice(0, -1).split(":") : [];
  const prop = m[2];
  const rawColor = m[3];
  const alphaRaw = m[4];
  let rgb, hexA;
  const fn = /^\[rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)\]$/.exec(rawColor);
  if (fn) {
    rgb = [+fn[1], +fn[2], +fn[3]];
    hexA = fn[4] === undefined ? 1 : +fn[4];
  } else {
    const hex = rawColor.startsWith("[") ? rawColor.slice(1, -1) : NAMED[rawColor];
    if (!hex) {
      skipped.push(token);
      continue;
    }
    ({ rgb, a: hexA } = hexToRgb(hex));
  }
  const a = (alphaRaw ? (alphaRaw.startsWith("[") ? parseFloat(alphaRaw.slice(1, -1)) : parseInt(alphaRaw, 10) / 100) : 1) * hexA;
  const kind = KIND[prop.startsWith("border-") ? "border" : prop];
  const color = mapColor(kind, rgb, a, rawColor);
  if (!color) continue;
  const decl = prop === "divide" ? `border-color: ${color}` : declarations(prop, color);
  if (!decl) continue;
  rules.push(`${selector(variants, token, prop)} { ${decl}; }`);
}

const block = `${START}\n/* ${rules.length} aturan dari ${tokens.size} kelas warna. */\n${rules.join("\n")}\n${END}`;
const css = fs.readFileSync(CSS, "utf8");
let next;
if (css.includes(START)) {
  next = css.replace(new RegExp(`${START.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")}[\\s\\S]*?${END.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")}`), block);
} else {
  next = css.replace("@tailwind components;\n", `@tailwind components;\n\n${block}\n\n`);
  if (next === css) throw new Error("Penanda '@tailwind components;' tidak ditemukan di globals.css");
}
if (process.argv.includes("--check")) {
  if (next !== css) {
    console.error("Lapisan Mode Gelap usang. Jalankan: node scripts/gen-dark-theme.mjs");
    process.exit(1);
  }
  console.log("Lapisan Mode Gelap mutakhir.");
} else {
  fs.writeFileSync(CSS, next);
  console.log(`Ditulis ${rules.length} aturan Mode Gelap (${tokens.size} kelas dipindai${skipped.length ? `, ${skipped.length} dilewati: ${skipped.slice(0, 8).join(" ")}` : ""}).`);
}
