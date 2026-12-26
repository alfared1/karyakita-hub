/**
 * Lembar Kerja: mesin rumus aman. Kode ini murni dan bisa dipakai di klien maupun server.
 * - Tokenizer dan parser recursive descent. TIDAK memakai eval atau new Function.
 * - Referensi A1, rentang B2:B20, referensi lintas tab (Tab!A1, 'Nama Tab'!A1:B5).
 * - Operator + - * / ^ & %, perbandingan (= <> != > < >= <=), dan tanda kurung.
 * - Fungsi: SUM, AVERAGE, COUNT, COUNTA, MIN, MAX, ROUND, IF, VLOOKUP, SUMIF, COUNTIF,
 *   CONCAT, TEXTJOIN, TODAY, dan IMPORTRANGE (nilainya disediakan resolver yang sudah dicek RBAC-nya).
 * - Galat bergaya spreadsheet: #CYCLE!, #DIV/0!, #VALUE!, #NAME?, #REF!, #ERROR!, #N/A.
 */
import { parseLooseDate, parseLooseNumber } from "./bi-engine";

export const SHEET_MAX_ROWS = 2000;
export const SHEET_MAX_COLS = 52;
export const SHEET_MAX_TABS = 20;
export const SHEET_MAX_RAW = 5000;

export const CELL_FORMATS = ["text", "number", "currency", "percent", "date", "checkbox", "dropdown", "member"] as const;
export type CellFormat = (typeof CELL_FORMATS)[number];
export const CELL_HIGHLIGHTS = ["mint", "amber", "rose", "slate"] as const;
export type CellHighlight = (typeof CELL_HIGHLIGHTS)[number];

export interface CellStyle {
  bold?: boolean;
  italic?: boolean;
  align?: "left" | "center" | "right";
  bg?: CellHighlight;
}
export interface SheetCell {
  raw: string;
  format?: CellFormat;
  options?: string[];
  style?: CellStyle;
}
export type SheetCells = Record<string, SheetCell>;

export interface SheetTabLike {
  name: string;
  rowCount: number;
  colCount: number;
  cells: SheetCells;
}

export interface SheetError {
  error: SheetErrorCode;
  /** Keterangan singkat yang ikut tampil, mis. "Akses Ditolak". */
  detail?: string;
}
export type SheetErrorCode = "#CYCLE!" | "#DIV/0!" | "#VALUE!" | "#NAME?" | "#REF!" | "#ERROR!" | "#N/A" | "#LOADING";
export type SheetValue = number | string | boolean | null | SheetError;

const err = (code: SheetErrorCode, detail?: string): SheetError => (detail ? { error: code, detail } : { error: code });
export const isSheetError = (v: unknown): v is SheetError => !!v && typeof v === "object" && "error" in (v as object);

/* ───────────────────────── Koordinat ───────────────────────── */

/** 0 → "A", 25 → "Z", 26 → "AA". */
export function colLabel(c: number): string {
  let s = "";
  let n = c + 1;
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

/** "A" → 0, "AA" → 26; -1 bila tidak valid. */
export function colIndex(label: string): number {
  if (!/^[A-Za-z]{1,3}$/.test(label)) return -1;
  let n = 0;
  for (const ch of label.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

/** c & r berbasis 0 → "B3". */
export const cellKey = (c: number, r: number) => `${colLabel(c)}${r + 1}`;

export function parseCellKey(key: string): { c: number; r: number } | null {
  const m = /^\$?([A-Za-z]{1,3})\$?(\d{1,5})$/.exec(key.trim());
  if (!m) return null;
  const c = colIndex(m[1]);
  const r = Number(m[2]) - 1;
  if (c < 0 || r < 0) return null;
  return { c, r };
}

/* ───────────────────────── Nilai literal ───────────────────────── */

const PLAIN_NUMBER = /^[-+]?(\d+(\.\d+)?|\.\d+)(e[-+]?\d+)?$/i;
const ID_NUMBER = /^[-+]?\d{1,3}(\.\d{3})+(,\d+)?$|^[-+]?\d+,\d+$/;

/** Nilai sel non-rumus sesuai format. */
export function literalValue(cell: SheetCell | undefined): SheetValue {
  if (!cell) return null;
  const raw = cell.raw ?? "";
  const t = raw.trim();
  switch (cell.format) {
    case "checkbox":
      // Kotak centang di baris yang belum diisi (raw kosong) dianggap sel kosong.
      return t === "" ? null : t.toUpperCase() === "TRUE";
    case "number":
    case "currency":
    case "percent": {
      if (t === "") return null;
      const n = parseLooseNumber(t);
      return n === null ? raw : n;
    }
    case "date":
      return t === "" ? null : parseLooseDate(t) ?? raw;
    case "member":
      return t === "" ? null : t.replace(/^@/, "");
    default:
      if (t === "") return null;
      if (PLAIN_NUMBER.test(t)) return Number(t);
      if (ID_NUMBER.test(t)) return parseLooseNumber(t);
      if (/^(true|false)$/i.test(t) && cell.format !== "text" && cell.format !== "dropdown") return t.toUpperCase() === "TRUE";
      return raw;
  }
}

/* ───────────────────────── Tokenizer ───────────────────────── */

type Tok =
  | { k: "num"; v: number }
  | { k: "str"; v: string }
  | { k: "ref"; v: string; sheet?: string }
  | { k: "ident"; v: string }
  | { k: "op"; v: string }
  | { k: "("; v: "(" }
  | { k: ")"; v: ")" }
  | { k: "sep"; v: string }
  | { k: ":"; v: ":" };

class FormulaSyntaxError extends Error {}

function tokenize(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  const n = src.length;
  while (i < n) {
    const ch = src[i];
    if (ch === " " || ch === "\t" || ch === "\n" || ch === "\r") {
      i++;
      continue;
    }
    if (ch === '"') {
      let s = "";
      i++;
      for (;;) {
        if (i >= n) throw new FormulaSyntaxError("Teks belum ditutup");
        if (src[i] === '"') {
          if (src[i + 1] === '"') {
            s += '"';
            i += 2;
            continue;
          }
          i++;
          break;
        }
        s += src[i++];
      }
      out.push({ k: "str", v: s });
      continue;
    }
    if (ch === "'") {
      // 'Nama Tab'!A1
      let s = "";
      i++;
      for (;;) {
        if (i >= n) throw new FormulaSyntaxError("Nama tab belum ditutup");
        if (src[i] === "'") {
          if (src[i + 1] === "'") {
            s += "'";
            i += 2;
            continue;
          }
          i++;
          break;
        }
        s += src[i++];
      }
      if (src[i] !== "!") throw new FormulaSyntaxError("Nama tab harus diikuti !");
      i++;
      const m = /^\$?[A-Za-z]{1,3}\$?\d{1,5}/.exec(src.slice(i));
      if (!m) throw new FormulaSyntaxError("Referensi sel tidak valid");
      out.push({ k: "ref", v: m[0].replace(/\$/g, "").toUpperCase(), sheet: s });
      i += m[0].length;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      const m = /^(\d+(\.\d*)?|\.\d+)(e[-+]?\d+)?/i.exec(src.slice(i));
      if (!m) throw new FormulaSyntaxError("Angka tidak valid");
      out.push({ k: "num", v: Number(m[0]) });
      i += m[0].length;
      continue;
    }
    if (/[A-Za-z_$]/.test(ch)) {
      const m = /^[A-Za-z_$][A-Za-z0-9_.$]*/.exec(src.slice(i))!;
      const word = m[0];
      i += word.length;
      if (src[i] === "!") {
        // Tab1!A1 (nama tab tanpa spasi)
        i++;
        const r = /^\$?[A-Za-z]{1,3}\$?\d{1,5}/.exec(src.slice(i));
        if (!r) throw new FormulaSyntaxError("Referensi sel tidak valid");
        out.push({ k: "ref", v: r[0].replace(/\$/g, "").toUpperCase(), sheet: word });
        i += r[0].length;
        continue;
      }
      const clean = word.replace(/\$/g, "");
      if (/^[A-Za-z]{1,3}\d{1,5}$/.test(clean) && src[i] !== "(") out.push({ k: "ref", v: clean.toUpperCase() });
      else out.push({ k: "ident", v: word.toUpperCase() });
      continue;
    }
    const two = src.slice(i, i + 2);
    if (two === ">=" || two === "<=" || two === "<>" || two === "!=") {
      out.push({ k: "op", v: two === "!=" ? "<>" : two });
      i += 2;
      continue;
    }
    if ("+-*/^&=<>%".includes(ch)) {
      out.push({ k: "op", v: ch });
      i++;
      continue;
    }
    if (ch === "(" || ch === ")") {
      out.push({ k: ch, v: ch } as Tok);
      i++;
      continue;
    }
    if (ch === "," || ch === ";") {
      out.push({ k: "sep", v: ch });
      i++;
      continue;
    }
    if (ch === ":") {
      out.push({ k: ":", v: ":" });
      i++;
      continue;
    }
    throw new FormulaSyntaxError(`Karakter tidak dikenal: ${ch}`);
  }
  return out;
}

/* ───────────────────────── Parser ───────────────────────── */

export type Node =
  | { t: "num"; v: number }
  | { t: "str"; v: string }
  | { t: "bool"; v: boolean }
  | { t: "ref"; sheet?: string; c: number; r: number }
  | { t: "range"; sheet?: string; c1: number; r1: number; c2: number; r2: number }
  | { t: "fn"; name: string; args: Node[] }
  | { t: "un"; op: "-" | "+"; a: Node }
  | { t: "pct"; a: Node }
  | { t: "bin"; op: string; a: Node; b: Node };

const MAX_DEPTH = 60;

function parseTokens(toks: Tok[]): Node {
  let p = 0;
  let depth = 0;
  const peek = () => toks[p];
  const isOp = (v: string) => peek()?.k === "op" && peek()!.v === v;
  const opText = () => String(toks[p++].v);
  const enter = () => {
    if (++depth > MAX_DEPTH) throw new FormulaSyntaxError("Rumus terlalu dalam");
  };

  function comparison(): Node {
    let a = concat();
    while (peek()?.k === "op" && ["=", "<>", ">", "<", ">=", "<="].includes(String(peek()!.v))) {
      const op = opText();
      a = { t: "bin", op, a, b: concat() };
    }
    return a;
  }
  function concat(): Node {
    let a = additive();
    while (isOp("&")) {
      p++;
      a = { t: "bin", op: "&", a, b: additive() };
    }
    return a;
  }
  function additive(): Node {
    let a = term();
    while (isOp("+") || isOp("-")) {
      const op = opText();
      a = { t: "bin", op, a, b: term() };
    }
    return a;
  }
  function term(): Node {
    let a = unary();
    while (isOp("*") || isOp("/")) {
      const op = opText();
      a = { t: "bin", op, a, b: unary() };
    }
    return a;
  }
  function unary(): Node {
    if (isOp("-") || isOp("+")) {
      const op = toks[p++].v as "-" | "+";
      enter();
      const a = unary();
      depth--;
      return { t: "un", op, a };
    }
    return power();
  }
  function power(): Node {
    const a = postfix();
    if (isOp("^")) {
      p++;
      return { t: "bin", op: "^", a, b: unary() };
    }
    return a;
  }
  function postfix(): Node {
    let a = primary();
    while (isOp("%")) {
      p++;
      a = { t: "pct", a };
    }
    return a;
  }
  function primary(): Node {
    const tk = toks[p++];
    if (!tk) throw new FormulaSyntaxError("Rumus tidak lengkap");
    if (tk.k === "num") return { t: "num", v: tk.v };
    if (tk.k === "str") return { t: "str", v: tk.v };
    if (tk.k === "ref") {
      const a = parseCellKey(tk.v);
      if (!a) throw new FormulaSyntaxError("Referensi tidak valid");
      if (peek()?.k === ":") {
        p++;
        const nx = toks[p++];
        if (!nx || nx.k !== "ref" || (nx.sheet !== undefined && nx.sheet !== tk.sheet)) throw new FormulaSyntaxError("Rentang tidak valid");
        const b = parseCellKey(nx.v);
        if (!b) throw new FormulaSyntaxError("Rentang tidak valid");
        return { t: "range", sheet: tk.sheet, c1: Math.min(a.c, b.c), r1: Math.min(a.r, b.r), c2: Math.max(a.c, b.c), r2: Math.max(a.r, b.r) };
      }
      return { t: "ref", sheet: tk.sheet, c: a.c, r: a.r };
    }
    if (tk.k === "ident") {
      if (peek()?.k === "(") {
        p++;
        enter();
        const args: Node[] = [];
        if (peek()?.k !== ")") {
          for (;;) {
            args.push(comparison());
            if (peek()?.k === "sep") {
              p++;
              continue;
            }
            break;
          }
        }
        if (peek()?.k !== ")") throw new FormulaSyntaxError("Kurung tutup kurang");
        p++;
        depth--;
        return { t: "fn", name: tk.v, args };
      }
      if (tk.v === "TRUE" || tk.v === "FALSE") return { t: "bool", v: tk.v === "TRUE" };
      return { t: "fn", name: `#NAME:${tk.v}`, args: [] };
    }
    if (tk.k === "(") {
      enter();
      const e = comparison();
      depth--;
      if (peek()?.k !== ")") throw new FormulaSyntaxError("Kurung tutup kurang");
      p++;
      return e;
    }
    throw new FormulaSyntaxError("Rumus tidak valid");
  }

  const node = comparison();
  if (p < toks.length) throw new FormulaSyntaxError("Ada sisa karakter yang tidak dikenali");
  return node;
}

const PARSE_CACHE = new Map<string, Node | null>();

/** Parse rumus (tanpa tanda "=" di depan). Kembalikan null bila sintaks salah. */
export function parseFormula(src: string): Node | null {
  const hit = PARSE_CACHE.get(src);
  if (hit !== undefined) return hit;
  let node: Node | null;
  try {
    node = parseTokens(tokenize(src));
  } catch {
    node = null;
  }
  if (PARSE_CACHE.size > 4000) PARSE_CACHE.clear();
  PARSE_CACHE.set(src, node);
  return node;
}

/* ───────────────────────── Evaluator ───────────────────────── */

export const SHEET_FUNCTIONS: Array<{ name: string; syntax: string; hint: string }> = [
  { name: "SUM", syntax: "SUM(B2:B20)", hint: "Menjumlahkan angka dalam rentang" },
  { name: "AVERAGE", syntax: "AVERAGE(B2:B20)", hint: "Rata-rata angka dalam rentang" },
  { name: "COUNT", syntax: "COUNT(B2:B20)", hint: "Menghitung sel berisi angka" },
  { name: "COUNTA", syntax: "COUNTA(B2:B20)", hint: "Menghitung sel yang tidak kosong" },
  { name: "MIN", syntax: "MIN(B2:B20)", hint: "Nilai terkecil" },
  { name: "MAX", syntax: "MAX(B2:B20)", hint: "Nilai terbesar" },
  { name: "ROUND", syntax: "ROUND(nilai; digit)", hint: "Membulatkan angka" },
  { name: "IF", syntax: "IF(kondisi; jika_benar; jika_salah)", hint: "Pilih nilai sesuai kondisi" },
  { name: "VLOOKUP", syntax: "VLOOKUP(kunci; A2:D20; 3; FALSE)", hint: "Cari kunci di kolom pertama, ambil kolom ke-n (#N/A bila tidak ada)" },
  { name: "SUMIF", syntax: 'SUMIF(F2:F20; "Terbit"; H2:H20)', hint: 'Jumlahkan yang memenuhi kriteria (teks, angka, ">1000000")' },
  { name: "COUNTIF", syntax: 'COUNTIF(F2:F20; ">=5")', hint: "Hitung sel yang memenuhi kriteria" },
  { name: "CONCAT", syntax: 'CONCAT(A2; " - "; B2)', hint: "Gabungkan beberapa teks" },
  { name: "TEXTJOIN", syntax: 'TEXTJOIN(", "; TRUE; B2:B10)', hint: "Gabungkan rentang dengan pemisah" },
  { name: "TODAY", syntax: "TODAY()", hint: "Tanggal hari ini (WIB), format YYYY-MM-DD" },
  { name: "IMPORTRANGE", syntax: 'IMPORTRANGE("id-lembar-kerja"; "Tab!A1:D20")', hint: "Ambil data dari Lembar Kerja lain yang boleh Anda lihat" },
];

/** Penyedia data IMPORTRANGE. undefined = belum dimuat (sel tampil "Memuat…"). */
export type ImportResolver = (workbookId: string, range: string) => SheetValue[][] | SheetError | undefined;
export interface EvaluatorOptions {
  /** Tanggal hari ini (YYYY-MM-DD). Default: hari ini di zona WIB. */
  today?: string;
  imports?: ImportResolver;
}

export const importKey = (workbookId: string, range: string) => `${workbookId}|${range.trim()}`;

/** Terima ID mentah atau tautan /lembar-kerja/<id>. */
export function extractWorkbookId(text: string): string | null {
  const t = text.trim();
  const m = /\/lembar-kerja\/([A-Za-z0-9_-]{6,40})/.exec(t);
  if (m) return m[1];
  return /^[A-Za-z0-9_-]{6,40}$/.test(t) ? t : null;
}

/** "Tab!A1:D20", "'Nama Tab'!B2", atau "A1:C5" → koordinat rentang (berbasis 0). */
export function parseRangeRef(text: string): { sheet?: string; c1: number; r1: number; c2: number; r2: number } | null {
  if (text.length > 200) return null;
  const node = parseFormula(text.trim());
  if (!node) return null;
  if (node.t === "ref") return { sheet: node.sheet, c1: node.c, r1: node.r, c2: node.c, r2: node.r };
  if (node.t === "range") return { sheet: node.sheet, c1: node.c1, r1: node.r1, c2: node.c2, r2: node.r2 };
  return null;
}

/** Tanggal hari ini di WIB (UTC+7) dalam format YYYY-MM-DD. */
export function todayWib(now: Date = new Date()): string {
  return new Date(now.getTime() + 7 * 3600_000).toISOString().slice(0, 10);
}

/** Pencocokan wildcard * dan ? tanpa regex (aman dari backtracking berlebihan). */
function globMatch(text: string, pattern: string): boolean {
  let t = 0;
  let p = 0;
  let star = -1;
  let mark = 0;
  while (t < text.length) {
    if (p < pattern.length && (pattern[p] === "?" || pattern[p] === text[t])) {
      t++;
      p++;
    } else if (p < pattern.length && pattern[p] === "*") {
      star = p++;
      mark = t;
    } else if (star >= 0) {
      p = star + 1;
      t = ++mark;
    } else return false;
  }
  while (p < pattern.length && pattern[p] === "*") p++;
  return p === pattern.length;
}

function numberLike(s: string): number | null {
  const t = s.trim();
  if (t === "") return null;
  if (PLAIN_NUMBER.test(t)) return Number(t);
  return parseLooseNumber(t);
}

/** Kriteria SUMIF/COUNTIF: "Terbit", 5, ">1000000", "<=5", "<>Batal", "Rev*", "" (kosong). */
function makeCriteria(crit: SheetValue): (v: SheetValue) => boolean {
  if (crit === null) return (v) => v === null || v === "";
  if (typeof crit === "number") return (v) => (typeof v === "number" ? v === crit : typeof v === "string" && numberLike(v) === crit);
  if (typeof crit === "boolean") return (v) => v === crit;
  if (isSheetError(crit)) return (v) => isSheetError(v) && v.error === crit.error;
  const m = /^(<=|>=|<>|=|<|>)?([\s\S]*)$/.exec(crit.slice(0, 255))!;
  const op = m[1] ?? "=";
  const operand = m[2];
  const num = numberLike(operand);
  if (num !== null) {
    return (v) => {
      const x = typeof v === "number" ? v : typeof v === "string" && op === "=" ? numberLike(v) : null;
      if (x === null) return op === "<>";
      switch (op) {
        case "=":
          return x === num;
        case "<>":
          return x !== num;
        case ">":
          return x > num;
        case "<":
          return x < num;
        case ">=":
          return x >= num;
        default:
          return x <= num;
      }
    };
  }
  const pattern = operand.toLowerCase().replace(/\*+/g, "*");
  if (op === "=" || op === "<>") {
    const eq = (v: SheetValue) => {
      if (pattern === "") return v === null || v === "";
      if (v === null || isSheetError(v)) return false;
      const text = (typeof v === "boolean" ? (v ? "TRUE" : "FALSE") : String(v)).toLowerCase();
      return pattern.includes("*") || pattern.includes("?") ? globMatch(text, pattern) : text === pattern;
    };
    return op === "=" ? eq : (v) => !eq(v);
  }
  return (v) => {
    if (typeof v !== "string") return false;
    const c = v.toLowerCase() < pattern ? -1 : v.toLowerCase() > pattern ? 1 : 0;
    return op === ">" ? c > 0 : op === "<" ? c < 0 : op === ">=" ? c >= 0 : c <= 0;
  };
}

const MAX_TEXT = 50_000;
const MAX_IMPORT_CELLS = 20_000;

/**
 * Ubah referensi baris di dalam rumus (untuk sortir baris). Hanya referensi tanpa nama tab
 * dan tanpa $ pada baris yang diubah; teks dalam tanda kutip tidak disentuh.
 */
export function rewriteRowRefs(raw: string, mapRow: (r: number) => number): string {
  if (!raw.startsWith("=")) return raw;
  let out = "=";
  let i = 1;
  const n = raw.length;
  while (i < n) {
    const ch = raw[i];
    if (ch === '"' || ch === "'") {
      let j = i + 1;
      while (j < n) {
        if (raw[j] === ch) {
          if (raw[j + 1] === ch) {
            j += 2;
            continue;
          }
          break;
        }
        j++;
      }
      j = Math.min(n, j + 1);
      // 'Tab'!A1 → referensi tab lain tidak digeser
      if (ch === "'" && raw[j] === "!") {
        const m = /^!\$?[A-Za-z]{1,3}\$?\d{1,5}(:\$?[A-Za-z]{1,3}\$?\d{1,5})?/.exec(raw.slice(j));
        if (m) j += m[0].length;
      }
      out += raw.slice(i, j);
      i = j;
      continue;
    }
    if (/[A-Za-z_$]/.test(ch) && !/[A-Za-z0-9_.]/.test(raw[i - 1] ?? "")) {
      const m = /^[A-Za-z_$][A-Za-z0-9_.$]*/.exec(raw.slice(i))!;
      const word = m[0];
      let j = i + word.length;
      if (raw[j] === "!") {
        const r = /^!\$?[A-Za-z]{1,3}\$?\d{1,5}(:\$?[A-Za-z]{1,3}\$?\d{1,5})?/.exec(raw.slice(j));
        if (r) j += r[0].length;
        out += raw.slice(i, j);
        i = j;
        continue;
      }
      const ref = /^(\$?[A-Za-z]{1,3})(\$?)(\d{1,5})$/.exec(word);
      // Ujung rentang (B2:B6) tidak digeser agar rentang agregat tetap utuh.
      const inRange = raw[j] === ":" || raw[i - 1] === ":";
      if (ref && raw[j] !== "(" && !ref[2] && !inRange) {
        const r0 = Number(ref[3]) - 1;
        out += `${ref[1]}${mapRow(r0) + 1}`;
      } else out += word;
      i = j;
      continue;
    }
    out += ch;
    i++;
  }
  return out;
}

type RangeVal = { range: SheetValue[][] };
type EvalVal = SheetValue | RangeVal;
const isRange = (v: EvalVal): v is RangeVal => !!v && typeof v === "object" && "range" in (v as object);

function toNumber(v: SheetValue): number | SheetError {
  if (v === null) return 0;
  if (typeof v === "number") return v;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (isSheetError(v)) return v;
  const t = v.trim();
  if (t === "") return 0;
  const n = parseLooseNumber(t);
  return n === null ? err("#VALUE!") : n;
}

function toText(v: SheetValue): string {
  if (v === null) return "";
  if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
  if (typeof v === "number") return String(Math.round(v * 1e10) / 1e10);
  if (isSheetError(v)) return v.error;
  return v;
}

function toBool(v: SheetValue): boolean | SheetError {
  if (v === null) return false;
  if (typeof v === "boolean") return v;
  if (typeof v === "number") return v !== 0;
  if (isSheetError(v)) return v;
  const t = v.trim().toUpperCase();
  if (t === "TRUE") return true;
  if (t === "FALSE" || t === "") return false;
  return err("#VALUE!");
}

/** Urutan tipe ala spreadsheet: angka < teks < boolean. */
function compare(a: SheetValue, b: SheetValue): number {
  const rank = (v: SheetValue) => (typeof v === "number" ? 0 : typeof v === "string" ? 1 : typeof v === "boolean" ? 2 : 0);
  if (a === null) a = typeof b === "string" ? "" : typeof b === "boolean" ? false : 0;
  if (b === null) b = typeof a === "string" ? "" : typeof a === "boolean" ? false : 0;
  const ra = rank(a);
  const rb = rank(b);
  if (ra !== rb) return ra - rb;
  if (typeof a === "number" && typeof b === "number") return a === b ? 0 : a < b ? -1 : 1;
  if (typeof a === "boolean" && typeof b === "boolean") return a === b ? 0 : a ? 1 : -1;
  const x = String(a).toLowerCase();
  const y = String(b).toLowerCase();
  return x === y ? 0 : x < y ? -1 : 1;
}

/** Kesamaan untuk VLOOKUP pencocokan persis: tipe harus sama, teks tidak peka huruf besar/kecil. */
function compareSameType(a: SheetValue, b: SheetValue): boolean {
  if (typeof a !== typeof b) return false;
  return compare(a, b) === 0;
}

function roundHalfAway(n: number, digits: number): number {
  const f = Math.pow(10, digits);
  const v = Math.abs(n) * f;
  const r = Math.round(v + 1e-9 * Math.max(1, v));
  return (Math.sign(n) * r) / f;
}

/**
 * Evaluator satu workbook. Nilai sel di-cache, jadi setiap sel dihitung sekali per evaluasi.
 * Siklus referensi menghasilkan #CYCLE!.
 */
export class SheetEvaluator {
  private cache = new Map<string, SheetValue>();
  private visiting = new Set<string>();
  private byName = new Map<string, number>();

  /** IMPORTRANGE yang belum tersedia di resolver (perlu diambil dari server). */
  readonly pendingImports = new Map<string, { workbookId: string; range: string }>();
  /** Semua IMPORTRANGE yang dipakai pada evaluasi ini. */
  readonly usedImports = new Set<string>();

  constructor(
    private tabs: SheetTabLike[],
    private opts: EvaluatorOptions = {}
  ) {
    tabs.forEach((t, i) => this.byName.set(t.name.trim().toLowerCase(), i));
  }

  /** Nilai terhitung satu sel (tab berbasis indeks, c/r berbasis 0). */
  value(tabIdx: number, c: number, r: number): SheetValue {
    const tab = this.tabs[tabIdx];
    if (!tab) return err("#REF!");
    const key = cellKey(c, r);
    const id = `${tabIdx}:${key}`;
    const hit = this.cache.get(id);
    if (hit !== undefined) return hit;
    if (this.visiting.has(id)) return err("#CYCLE!");
    const cell = tab.cells[key];
    let out: SheetValue;
    if (cell && typeof cell.raw === "string" && cell.raw.startsWith("=") && cell.raw.length > 1) {
      this.visiting.add(id);
      try {
        const node = parseFormula(cell.raw.slice(1));
        if (!node) out = err("#ERROR!");
        else {
          const v = this.evalNode(node, tabIdx);
          // IMPORTRANGE langsung di sel menampilkan nilai kiri-atas rentang.
          out = isRange(v) ? (v.range.length === 1 && v.range[0].length === 1 ? v.range[0][0] : node.t === "fn" && node.name === "IMPORTRANGE" ? (v.range[0]?.[0] ?? null) : err("#VALUE!")) : v;
        }
      } catch (e) {
        // Rantai referensi yang sangat panjang: hentikan dengan aman alih-alih membuat halaman crash.
        if (e instanceof RangeError) out = err("#ERROR!");
        else throw e;
      } finally {
        this.visiting.delete(id);
      }
    } else {
      out = literalValue(cell);
    }
    this.cache.set(id, out);
    return out;
  }

  /** Hitung seluruh sel terisi satu tab dari atas-kiri ke bawah-kanan (cache hangat, rekursi dangkal). */
  evaluateTab(tabIdx: number): Map<string, SheetValue> {
    const tab = this.tabs[tabIdx];
    const out = new Map<string, SheetValue>();
    if (!tab) return out;
    const keys = Object.keys(tab.cells)
      .map((k) => ({ k, p: parseCellKey(k) }))
      .filter((x): x is { k: string; p: { c: number; r: number } } => !!x.p && x.p.r < tab.rowCount && x.p.c < tab.colCount)
      .sort((a, b) => a.p.r - b.p.r || a.p.c - b.p.c);
    for (const { k, p } of keys) out.set(k, this.value(tabIdx, p.c, p.r));
    return out;
  }

  private tabOf(sheet: string | undefined, current: number): number {
    if (sheet === undefined) return current;
    const idx = this.byName.get(sheet.trim().toLowerCase());
    return idx === undefined ? -1 : idx;
  }

  private evalNode(node: Node, tabIdx: number): EvalVal {
    switch (node.t) {
      case "num":
        return node.v;
      case "str":
        return node.v;
      case "bool":
        return node.v;
      case "ref": {
        const t = this.tabOf(node.sheet, tabIdx);
        if (t < 0) return err("#REF!");
        return this.value(t, node.c, node.r);
      }
      case "range": {
        const t = this.tabOf(node.sheet, tabIdx);
        if (t < 0) return err("#REF!");
        const tab = this.tabs[t];
        const r2 = Math.min(node.r2, Math.max(tab.rowCount, node.r1 + 1) - 1, SHEET_MAX_ROWS - 1);
        const c2 = Math.min(node.c2, Math.max(tab.colCount, node.c1 + 1) - 1, SHEET_MAX_COLS - 1);
        const rows: SheetValue[][] = [];
        for (let r = node.r1; r <= r2; r++) {
          const row: SheetValue[] = [];
          for (let c = node.c1; c <= c2; c++) row.push(this.value(t, c, r));
          rows.push(row);
        }
        return { range: rows };
      }
      case "un": {
        const a = this.scalar(node.a, tabIdx);
        if (isSheetError(a)) return a;
        const n = toNumber(a);
        if (isSheetError(n)) return n;
        return node.op === "-" ? -n : n;
      }
      case "pct": {
        const n = toNumber(this.scalar(node.a, tabIdx));
        return isSheetError(n) ? n : n / 100;
      }
      case "bin":
        return this.binary(node.op, node.a, node.b, tabIdx);
      case "fn":
        return this.call(node.name, node.args, tabIdx);
    }
  }

  private scalar(node: Node, tabIdx: number): SheetValue {
    const v = this.evalNode(node, tabIdx);
    if (!isRange(v)) return v;
    return v.range.length === 1 && v.range[0].length === 1 ? v.range[0][0] : err("#VALUE!");
  }

  private binary(op: string, an: Node, bn: Node, tabIdx: number): SheetValue {
    const a = this.scalar(an, tabIdx);
    if (isSheetError(a)) return a;
    const b = this.scalar(bn, tabIdx);
    if (isSheetError(b)) return b;
    if (op === "&") return toText(a) + toText(b);
    if (["=", "<>", ">", "<", ">=", "<="].includes(op)) {
      const c = compare(a, b);
      switch (op) {
        case "=":
          return c === 0;
        case "<>":
          return c !== 0;
        case ">":
          return c > 0;
        case "<":
          return c < 0;
        case ">=":
          return c >= 0;
        default:
          return c <= 0;
      }
    }
    const x = toNumber(a);
    if (isSheetError(x)) return x;
    const y = toNumber(b);
    if (isSheetError(y)) return y;
    let out: number;
    switch (op) {
      case "+":
        out = x + y;
        break;
      case "-":
        out = x - y;
        break;
      case "*":
        out = x * y;
        break;
      case "/":
        if (y === 0) return err("#DIV/0!");
        out = x / y;
        break;
      case "^":
        out = Math.pow(x, y);
        break;
      default:
        return err("#ERROR!");
    }
    return Number.isFinite(out) ? out : err("#VALUE!");
  }

  /** Kumpulkan angka dari argumen: rentang mengabaikan teks/kosong, argumen langsung dikonversi. */
  private numbers(args: Node[], tabIdx: number): number[] | SheetError {
    const out: number[] = [];
    for (const a of args) {
      const v = this.evalNode(a, tabIdx);
      if (isRange(v)) {
        for (const row of v.range)
          for (const x of row) {
            if (isSheetError(x)) return x;
            if (typeof x === "number") out.push(x);
          }
      } else {
        if (isSheetError(v)) return v;
        if (v === null) continue;
        const n = toNumber(v);
        if (isSheetError(n)) return n;
        out.push(n);
      }
    }
    return out;
  }

  private matrix(node: Node, tabIdx: number): SheetValue[][] | SheetError {
    const v = this.evalNode(node, tabIdx);
    if (isRange(v)) return v.range;
    return isSheetError(v) ? v : [[v]];
  }

  private importRange(args: Node[], tabIdx: number): EvalVal {
    if (args.length !== 2) return err("#VALUE!");
    const idv = this.scalar(args[0], tabIdx);
    if (isSheetError(idv)) return idv;
    const rv = this.scalar(args[1], tabIdx);
    if (isSheetError(rv)) return rv;
    const workbookId = extractWorkbookId(toText(idv));
    const range = toText(rv).trim();
    if (!workbookId) return err("#REF!", "ID Lembar Kerja tidak valid");
    const ref = parseRangeRef(range);
    if (!ref) return err("#REF!", "Rentang tidak valid");
    if ((ref.r2 - ref.r1 + 1) * (ref.c2 - ref.c1 + 1) > MAX_IMPORT_CELLS) return err("#REF!", "Rentang terlalu besar");
    if (!this.opts.imports) return err("#REF!", "IMPORTRANGE tidak tersedia di sini");
    const key = importKey(workbookId, range);
    this.usedImports.add(key);
    const got = this.opts.imports(workbookId, range);
    if (got === undefined) {
      this.pendingImports.set(key, { workbookId, range });
      return err("#LOADING");
    }
    return isSheetError(got) ? got : { range: got };
  }

  private call(name: string, args: Node[], tabIdx: number): EvalVal {
    if (name.startsWith("#NAME:")) return err("#NAME?");
    switch (name) {
      case "SUM": {
        const ns = this.numbers(args, tabIdx);
        return isSheetError(ns) ? ns : ns.reduce((s, n) => s + n, 0);
      }
      case "AVERAGE": {
        const ns = this.numbers(args, tabIdx);
        if (isSheetError(ns)) return ns;
        return ns.length ? ns.reduce((s, n) => s + n, 0) / ns.length : err("#DIV/0!");
      }
      case "MIN":
      case "MAX": {
        const ns = this.numbers(args, tabIdx);
        if (isSheetError(ns)) return ns;
        if (!ns.length) return 0;
        return name === "MIN" ? Math.min(...ns) : Math.max(...ns);
      }
      case "COUNT":
      case "COUNTA": {
        let count = 0;
        for (const a of args) {
          const v = this.evalNode(a, tabIdx);
          const list = isRange(v) ? v.range.flat() : [v];
          for (const x of list) {
            if (name === "COUNT" ? typeof x === "number" : x !== null && x !== "") count++;
          }
        }
        return count;
      }
      case "ROUND": {
        if (args.length < 1 || args.length > 2) return err("#VALUE!");
        const n = toNumber(this.scalar(args[0], tabIdx));
        if (isSheetError(n)) return n;
        const d = args[1] ? toNumber(this.scalar(args[1], tabIdx)) : 0;
        if (isSheetError(d)) return d;
        return roundHalfAway(n, Math.trunc(d));
      }
      case "IF": {
        if (args.length < 2 || args.length > 3) return err("#VALUE!");
        const cond = toBool(this.scalar(args[0], tabIdx));
        if (isSheetError(cond)) return cond;
        if (cond) return this.scalar(args[1], tabIdx);
        return args[2] ? this.scalar(args[2], tabIdx) : false;
      }
      case "VLOOKUP": {
        if (args.length < 3 || args.length > 4) return err("#VALUE!");
        const key = this.scalar(args[0], tabIdx);
        if (isSheetError(key)) return key;
        const table = this.matrix(args[1], tabIdx);
        if (isSheetError(table)) return table;
        const col = toNumber(this.scalar(args[2], tabIdx));
        if (isSheetError(col)) return col;
        const ci = Math.trunc(col);
        if (ci < 1) return err("#VALUE!");
        if (ci > (table[0]?.length ?? 0)) return err("#REF!");
        const sorted = args[3] ? toBool(this.scalar(args[3], tabIdx)) : true;
        if (isSheetError(sorted)) return sorted;
        if (!sorted) {
          const wild = typeof key === "string" && /[*?]/.test(key);
          const pat = typeof key === "string" ? key.toLowerCase() : "";
          for (const row of table) {
            const first = row[0];
            if (isSheetError(first) || first === null) continue;
            const hit = wild ? typeof first === "string" && globMatch(first.toLowerCase(), pat) : compareSameType(first, key);
            if (hit) return row[ci - 1] ?? null;
          }
          return err("#N/A");
        }
        let found = -1;
        for (let i = 0; i < table.length; i++) {
          const first = table[i][0];
          if (first === null || isSheetError(first) || typeof first !== typeof key) continue;
          if (compare(first, key) <= 0) found = i;
          else break;
        }
        return found < 0 ? err("#N/A") : (table[found][ci - 1] ?? null);
      }
      case "SUMIF":
      case "COUNTIF": {
        if (name === "COUNTIF" ? args.length !== 2 : args.length < 2 || args.length > 3) return err("#VALUE!");
        const range = this.matrix(args[0], tabIdx);
        if (isSheetError(range)) return range;
        const crit = this.scalar(args[1], tabIdx);
        if (isSheetError(crit)) return crit;
        const test = makeCriteria(crit);
        if (name === "COUNTIF") {
          let n = 0;
          for (const row of range) for (const v of row) if (test(v)) n++;
          return n;
        }
        const sums = args[2] ? this.matrix(args[2], tabIdx) : range;
        if (isSheetError(sums)) return sums;
        let total = 0;
        for (let i = 0; i < range.length; i++)
          for (let j = 0; j < range[i].length; j++) {
            if (!test(range[i][j])) continue;
            const v = sums[i]?.[j];
            if (isSheetError(v)) return v;
            if (typeof v === "number") total += v;
          }
        return total;
      }
      case "CONCAT":
      case "CONCATENATE": {
        let out = "";
        for (const a of args) {
          const m = this.matrix(a, tabIdx);
          if (isSheetError(m)) return m;
          for (const row of m)
            for (const v of row) {
              if (isSheetError(v)) return v;
              out += toText(v);
            }
          if (out.length > MAX_TEXT) return err("#VALUE!");
        }
        return out;
      }
      case "TEXTJOIN": {
        if (args.length < 3) return err("#VALUE!");
        const delim = this.scalar(args[0], tabIdx);
        if (isSheetError(delim)) return delim;
        const ignore = toBool(this.scalar(args[1], tabIdx));
        if (isSheetError(ignore)) return ignore;
        const parts: string[] = [];
        for (const a of args.slice(2)) {
          const m = this.matrix(a, tabIdx);
          if (isSheetError(m)) return m;
          for (const row of m)
            for (const v of row) {
              if (isSheetError(v)) return v;
              const t = toText(v);
              if (ignore && t === "") continue;
              parts.push(t);
            }
        }
        const out = parts.join(toText(delim));
        return out.length > MAX_TEXT ? err("#VALUE!") : out;
      }
      case "TODAY":
        if (args.length) return err("#VALUE!");
        return this.opts.today ?? todayWib();
      case "IMPORTRANGE":
        return this.importRange(args, tabIdx);
      default:
        return err("#NAME?");
    }
  }
}

/* ───────────────────────── Tampilan ───────────────────────── */

const NUM_PLAIN = new Intl.NumberFormat("id-ID", { useGrouping: false, maximumFractionDigits: 10 });
const NUM_GROUPED = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 });
const RUPIAH = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 });
const PCT = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 });
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

export function formatDateId(ymd: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!m) return ymd;
  return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}`;
}

export const sheetErrorText = (e: SheetError) => (e.error === "#LOADING" ? "Memuat…" : e.detail ? `${e.error} ${e.detail}` : e.error);

/** Teks tampilan sel sesuai format (Rupiah, persen, tanggal Indonesia). */
export function formatSheetValue(v: SheetValue, format?: CellFormat): string {
  if (v === null) return "";
  if (isSheetError(v)) return sheetErrorText(v);
  if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
  if (typeof v === "number") {
    switch (format) {
      case "currency":
        return `${v < 0 ? "-" : ""}Rp ${RUPIAH.format(Math.abs(Math.round(v)))}`;
      case "percent":
        return `${PCT.format(v * 100)}%`;
      case "number":
        return NUM_GROUPED.format(v);
      default:
        return NUM_PLAIN.format(v);
    }
  }
  if (format === "date") return formatDateId(v);
  return v;
}

export const isNumericFormat = (f?: CellFormat) => f === "number" || f === "currency" || f === "percent";

/* ───────────────────────── Ekspor tabel ───────────────────────── */

export interface SheetTable {
  headers: string[];
  /** Nilai terhitung per baris (baris 2 dst.), panjang sama dengan headers. */
  rows: SheetValue[][];
  /** Format sel pertama yang terisi per kolom (dipakai untuk deteksi tipe). */
  formats: (CellFormat | undefined)[];
}

/** Kolom & baris terakhir yang berisi data (berbasis 0; -1 bila kosong). */
export function usedBounds(tab: SheetTabLike): { lastCol: number; lastRow: number } {
  let lastCol = -1;
  let lastRow = -1;
  for (const [key, cell] of Object.entries(tab.cells)) {
    if (!cell || (cell.raw ?? "") === "") continue;
    const p = parseCellKey(key);
    if (!p || p.r >= tab.rowCount || p.c >= tab.colCount) continue;
    if (p.c > lastCol) lastCol = p.c;
    if (p.r > lastRow) lastRow = p.r;
  }
  return { lastCol, lastRow };
}

/**
 * Baris 1 menjadi judul kolom, baris 2 dst. menjadi nilai terhitung.
 * - mode "data" (Studio Data): blok data berkesinambungan dari baris 2 sampai baris kosong pertama,
 *   jadi baris ringkasan/total di bawah blok tidak ikut dihitung dua kali.
 * - mode "all" (Ekspor CSV): seluruh area terpakai.
 */
export function evaluateSheetToTable(tabs: SheetTabLike[], tabIdx: number, mode: "data" | "all" = "all", evaluator?: SheetEvaluator): SheetTable {
  const tab = tabs[tabIdx];
  const ev = evaluator ?? new SheetEvaluator(tabs);
  if (!tab) return { headers: [], rows: [], formats: [] };
  ev.evaluateTab(tabIdx);
  const { lastCol: usedCol, lastRow } = usedBounds(tab);
  // Lebar tabel mengikuti baris judul; kolom tanpa judul di kanan diabaikan pada mode data.
  let lastCol = usedCol;
  if (mode === "data") {
    lastCol = -1;
    for (let c = 0; c <= usedCol; c++) if ((tab.cells[cellKey(c, 0)]?.raw ?? "").trim() !== "") lastCol = c;
  }
  const headers: string[] = [];
  for (let c = 0; c <= lastCol; c++) {
    const h = formatSheetValue(ev.value(tabIdx, c, 0), tab.cells[cellKey(c, 0)]?.format).trim();
    headers.push(h || (mode === "data" ? `Kolom ${colLabel(c)}` : ""));
  }
  const rows: SheetValue[][] = [];
  const formats: (CellFormat | undefined)[] = headers.map(() => undefined);
  for (let r = 1; r <= lastRow; r++) {
    const row: SheetValue[] = [];
    let empty = true;
    for (let c = 0; c <= lastCol; c++) {
      const cell = tab.cells[cellKey(c, r)];
      const v = ev.value(tabIdx, c, r);
      // Mode data: baris dianggap kosong bila seluruh nilai terhitungnya kosong
      // (mis. rumus =IF(D6="", "", D6-E6) di baris yang belum diisi).
      const filled = mode === "data" ? v !== null && v !== "" : !!cell && (cell.raw ?? "") !== "";
      if (filled) {
        empty = false;
        if (formats[c] === undefined && cell?.format) formats[c] = cell.format;
      }
      row.push(v);
    }
    if (empty) {
      if (mode === "data") break;
      rows.push(row.map(() => null));
      continue;
    }
    rows.push(row);
  }
  return { headers, rows, formats };
}

/* ───────────────────────── TSV / CSV ───────────────────────── */

/** Parse teks clipboard Excel/Google Sheets (TSV, kutip ganda untuk sel multi-baris). */
export function parseTsv(text: string): string[][] {
  const src = text.replace(/\r\n?/g, "\n").replace(/\n$/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let cur = "";
  let i = 0;
  let quoted = false;
  let atStart = true;
  while (i < src.length) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cur += '"';
          i += 2;
          continue;
        }
        quoted = false;
        i++;
        continue;
      }
      cur += ch;
      i++;
      continue;
    }
    if (ch === '"' && atStart) {
      quoted = true;
      atStart = false;
      i++;
      continue;
    }
    if (ch === "\t") {
      row.push(cur);
      cur = "";
      atStart = true;
      i++;
      continue;
    }
    if (ch === "\n") {
      row.push(cur);
      rows.push(row);
      row = [];
      cur = "";
      atStart = true;
      i++;
      continue;
    }
    cur += ch;
    atStart = false;
    i++;
  }
  row.push(cur);
  rows.push(row);
  return rows;
}

export function toTsv(matrix: string[][]): string {
  return matrix.map((r) => r.map((v) => (/[\t\n"]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)).join("\t")).join("\n");
}

/** CSV RFC-4180 (koma) + BOM agar Excel membaca UTF-8. */
export function toCsv(matrix: string[][]): string {
  const esc = (v: string) => {
    // Cegah CSV injection saat dibuka di Excel.
    const safe = /^[=+\-@\t\r]/.test(v) && !/^[-+]?\d/.test(v) ? `'${v}` : v;
    return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  return "\uFEFF" + matrix.map((r) => r.map(esc).join(",")).join("\r\n");
}
