/**
 * Studio Data — mesin data murni (aman untuk klien & server, tanpa akses database).
 * - Parser rumus Metrik Rumus: tokenizer + recursive descent, TANPA eval / new Function.
 * - Parser CSV (koma / titik koma, kutip ganda) + deteksi tipe kolom.
 * - Agregasi & filter (rentang tanggal, filter halaman, filter silang, filter lokal widget).
 */

export type BiDataType = "string" | "number" | "date";
export type BiNumberFormat = "number" | "currency" | "percent";
export type BiAggregation = "COUNT" | "SUM" | "AVG" | "MIN" | "MAX";
export type BiWidgetType = "SCORECARD" | "BAR" | "LINE" | "DONUT" | "TABLE" | "TEXT";
export type BiPalette = "emerald" | "emeraldAmber" | "slate";
export type BiSourceType = "LIVE_PROSPECTS" | "LIVE_TASKS" | "LIVE_FINANCE" | "CSV_UPLOAD" | "LIVE_SHEET";

export interface BiField {
  key: string;
  label: string;
  dataType: BiDataType;
}

export interface BiCalculatedField {
  id: string;
  key: string;
  label: string;
  expression: string;
  format: BiNumberFormat;
}

export type BiCell = string | number | null;
export type BiRow = Record<string, BiCell>;

export type BiFilterOp = "eq" | "neq" | "contains" | "gt" | "lt";
export interface BiLocalFilter {
  field: string;
  op: BiFilterOp;
  value: string;
}

export interface BiWidgetStyle {
  palette: BiPalette;
  numberFormat: BiNumberFormat;
  showDataLabels: boolean;
  showLegend: boolean;
  subtitle: string;
  textContent: string;
}

export interface BiWidgetConfig {
  dataSourceKey: string | null;
  dimensionField: string | null;
  metricField: string | null;
  aggregation: BiAggregation;
  filters: BiLocalFilter[];
  /** Kolom yang ditampilkan widget Tabel (kosong = 6 kolom pertama). */
  columns?: string[];
  style: BiWidgetStyle;
}

export interface BiDateRange {
  from: string | null; // YYYY-MM-DD (inklusif)
  to: string | null; // YYYY-MM-DD (inklusif)
}

export interface BiPageFilter {
  field: string;
  value: string;
}

export interface BiCrossFilter {
  widgetId: string;
  field: string;
  fieldLabel: string;
  value: string;
}

export const BI_SOURCE_LABEL: Record<BiSourceType, string> = {
  LIVE_PROSPECTS: "Prospek Klien (Live)",
  LIVE_TASKS: "Papan Tugas (Live)",
  LIVE_FINANCE: "Ringkasan Keuangan (Live)",
  CSV_UPLOAD: "Unggahan CSV",
  LIVE_SHEET: "Lembar Kerja (Live)",
};

export const BI_WIDGET_LABEL: Record<BiWidgetType, string> = {
  SCORECARD: "Scorecard KPI",
  BAR: "Bar Chart",
  LINE: "Line / Time Series",
  DONUT: "Donut Chart",
  TABLE: "Tabel Data",
  TEXT: "Teks / Catatan",
};

export const BI_AGG_LABEL: Record<BiAggregation, string> = {
  COUNT: "Jumlah (COUNT)",
  SUM: "Total (SUM)",
  AVG: "Rata-rata (AVG)",
  MIN: "Minimum (MIN)",
  MAX: "Maksimum (MAX)",
};

export const BI_COL_SPANS = [3, 4, 6, 8, 12] as const;
export const BI_CSV_MAX_ROWS = 2000;
export const BI_EMPTY_LABEL = "(Kosong)";

export function defaultWidgetConfig(partial: Partial<BiWidgetConfig> = {}): BiWidgetConfig {
  return {
    dataSourceKey: null,
    dimensionField: null,
    metricField: null,
    aggregation: "COUNT",
    filters: [],
    columns: [],
    ...partial,
    style: {
      palette: "emerald",
      numberFormat: "number",
      showDataLabels: false,
      showLegend: true,
      subtitle: "",
      textContent: "",
      ...(partial.style ?? {}),
    },
  };
}

/** Normalisasi config dari JSON database (toleran terhadap data lama / tidak lengkap). */
export function normalizeWidgetConfig(raw: unknown): BiWidgetConfig {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<BiWidgetConfig>;
  const aggs: BiAggregation[] = ["COUNT", "SUM", "AVG", "MIN", "MAX"];
  return defaultWidgetConfig({
    dataSourceKey: typeof r.dataSourceKey === "string" ? r.dataSourceKey : null,
    dimensionField: typeof r.dimensionField === "string" ? r.dimensionField : null,
    metricField: typeof r.metricField === "string" ? r.metricField : null,
    aggregation: aggs.includes(r.aggregation as BiAggregation) ? (r.aggregation as BiAggregation) : "COUNT",
    filters: Array.isArray(r.filters)
      ? r.filters
          .filter((f): f is BiLocalFilter => !!f && typeof f.field === "string" && typeof f.value === "string")
          .slice(0, 10)
      : [],
    columns: Array.isArray(r.columns) ? r.columns.filter((c): c is string => typeof c === "string").slice(0, 20) : [],
    style: (r.style ?? {}) as BiWidgetStyle,
  });
}

/* ───────────────────────── Format angka ───────────────────────── */

const nfNumber = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 });
const nfCompact = new Intl.NumberFormat("id-ID", { notation: "compact", maximumFractionDigits: 1 });

export function formatBiNumber(value: number, format: BiNumberFormat, compact = false): string {
  if (!Number.isFinite(value)) value = 0;
  if (format === "currency") {
    const abs = Math.abs(value);
    const body = compact && abs >= 1_000_000 ? nfCompact.format(abs) : new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 }).format(Math.round(abs));
    return `${value < 0 ? "−" : ""}Rp ${body}`;
  }
  if (format === "percent") return `${nfNumber.format(Math.round(value * 1000) / 10)}%`;
  return compact && Math.abs(value) >= 10_000 ? nfCompact.format(value) : nfNumber.format(value);
}

/* ───────────────────────── Parser rumus aman ───────────────────────── */

type Tok =
  | { t: "num"; v: number }
  | { t: "str"; v: string }
  | { t: "id"; v: string }
  | { t: "op"; v: string }
  | { t: "("; v: "(" }
  | { t: ")"; v: ")" }
  | { t: ","; v: "," };

type Node =
  | { k: "num"; v: number }
  | { k: "str"; v: string }
  | { k: "ref"; key: string }
  | { k: "neg"; a: Node }
  | { k: "bin"; op: string; a: Node; b: Node }
  | { k: "call"; fn: "ROUND" | "ABS" | "IF"; args: Node[] };

export class BiFormulaError extends Error {}

const MAX_EXPR = 500;
const FUNCS = ["ROUND", "ABS", "IF"] as const;

function tokenize(src: string): Tok[] {
  if (src.length > MAX_EXPR) throw new BiFormulaError(`Rumus terlalu panjang (maks. ${MAX_EXPR} karakter).`);
  const out: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === " " || c === "\t" || c === "\n" || c === "\r") {
      i++;
      continue;
    }
    if (/[0-9]/.test(c) || (c === "." && /[0-9]/.test(src[i + 1] ?? ""))) {
      let j = i;
      while (j < src.length && /[0-9.]/.test(src[j])) j++;
      const raw = src.slice(i, j);
      if (!/^(\d+\.?\d*|\.\d+)$/.test(raw)) throw new BiFormulaError(`Angka tidak valid: ${raw}`);
      out.push({ t: "num", v: Number(raw) });
      i = j;
      continue;
    }
    if (c === '"' || c === "'") {
      let j = i + 1;
      let s = "";
      while (j < src.length && src[j] !== c) s += src[j++];
      if (j >= src.length) throw new BiFormulaError("Tanda kutip teks belum ditutup.");
      out.push({ t: "str", v: s });
      i = j + 1;
      continue;
    }
    if (/[A-Za-z_]/.test(c)) {
      let j = i;
      while (j < src.length && /[A-Za-z0-9_]/.test(src[j])) j++;
      out.push({ t: "id", v: src.slice(i, j) });
      i = j;
      continue;
    }
    const two = src.slice(i, i + 2);
    if (two === "==" || two === "!=" || two === ">=" || two === "<=") {
      out.push({ t: "op", v: two });
      i += 2;
      continue;
    }
    if ("+-*/<>".includes(c)) {
      out.push({ t: "op", v: c });
      i++;
      continue;
    }
    if (c === "=") {
      out.push({ t: "op", v: "==" });
      i++;
      continue;
    }
    if (c === "(" || c === ")" || c === ",") {
      out.push({ t: c, v: c } as Tok);
      i++;
      continue;
    }
    throw new BiFormulaError(`Karakter tidak dikenal: "${c}"`);
  }
  return out;
}

function parse(tokens: Tok[], knownKeys: Set<string> | null): Node {
  let pos = 0;
  let depth = 0;
  const peek = () => tokens[pos];
  const eat = () => tokens[pos++];
  const expectT = (t: Tok["t"], msg: string) => {
    const tok = eat();
    if (!tok || tok.t !== t) throw new BiFormulaError(msg);
    return tok;
  };

  function comparison(): Node {
    const a = additive();
    const p = peek();
    if (p && p.t === "op" && ["==", "!=", ">", "<", ">=", "<="].includes(p.v)) {
      eat();
      return { k: "bin", op: p.v, a, b: additive() };
    }
    return a;
  }
  function additive(): Node {
    let a = term();
    for (let p = peek(); p && p.t === "op" && (p.v === "+" || p.v === "-"); p = peek()) {
      eat();
      a = { k: "bin", op: p.v, a, b: term() };
    }
    return a;
  }
  function term(): Node {
    let a = unary();
    for (let p = peek(); p && p.t === "op" && (p.v === "*" || p.v === "/"); p = peek()) {
      eat();
      a = { k: "bin", op: p.v, a, b: unary() };
    }
    return a;
  }
  function unary(): Node {
    const p = peek();
    if (p && p.t === "op" && (p.v === "-" || p.v === "+")) {
      eat();
      const a = unary();
      return p.v === "-" ? { k: "neg", a } : a;
    }
    return primary();
  }
  function primary(): Node {
    if (++depth > 40) throw new BiFormulaError("Rumus terlalu bertingkat.");
    try {
      const tok = eat();
      if (!tok) throw new BiFormulaError("Rumus belum lengkap.");
      if (tok.t === "num") return { k: "num", v: tok.v };
      if (tok.t === "str") return { k: "str", v: tok.v };
      if (tok.t === "(") {
        const e = comparison();
        expectT(")", "Kurung tutup ) kurang.");
        return e;
      }
      if (tok.t === "id") {
        const next = peek();
        if (next && next.t === "(") {
          const fn = tok.v.toUpperCase();
          if (!(FUNCS as readonly string[]).includes(fn)) throw new BiFormulaError(`Fungsi ${tok.v} tidak didukung. Gunakan ROUND, ABS, atau IF.`);
          eat();
          const args: Node[] = [];
          if (peek()?.t !== ")") {
            args.push(comparison());
            while (peek()?.t === ",") {
              eat();
              args.push(comparison());
            }
          }
          expectT(")", `Kurung tutup ) untuk ${fn} kurang.`);
          const arity = fn === "IF" ? [3] : fn === "ROUND" ? [1, 2] : [1];
          if (!arity.includes(args.length)) throw new BiFormulaError(`${fn} membutuhkan ${arity.join(" atau ")} argumen.`);
          return { k: "call", fn: fn as "ROUND" | "ABS" | "IF", args };
        }
        if (knownKeys && !knownKeys.has(tok.v)) throw new BiFormulaError(`Kolom "${tok.v}" tidak ditemukan.`);
        return { k: "ref", key: tok.v };
      }
      throw new BiFormulaError(`Simbol "${tok.v}" tidak diharapkan.`);
    } finally {
      depth--;
    }
  }

  if (tokens.length === 0) throw new BiFormulaError("Rumus masih kosong.");
  const root = comparison();
  if (pos < tokens.length) throw new BiFormulaError(`Simbol "${tokens[pos].v}" tidak diharapkan.`);
  return root;
}

type Val = number | string | boolean | null;

const toNum = (v: Val): number => {
  if (typeof v === "number") return Number.isFinite(v) ? v : 0;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (v === null || v === "") return 0;
  const n = parseLooseNumber(v);
  return n ?? 0;
};
const truthy = (v: Val) => (typeof v === "string" ? v.length > 0 : toNum(v) !== 0);
const finite = (n: number) => (Number.isFinite(n) ? n : 0);

function evalNode(n: Node, row: BiRow): Val {
  switch (n.k) {
    case "num":
      return n.v;
    case "str":
      return n.v;
    case "ref": {
      const v = row[n.key];
      return v === undefined ? null : v;
    }
    case "neg":
      return finite(-toNum(evalNode(n.a, row)));
    case "call": {
      if (n.fn === "IF") return truthy(evalNode(n.args[0], row)) ? evalNode(n.args[1], row) : evalNode(n.args[2], row);
      const x = toNum(evalNode(n.args[0], row));
      if (n.fn === "ABS") return Math.abs(x);
      const digits = Math.max(0, Math.min(6, Math.round(n.args[1] ? toNum(evalNode(n.args[1], row)) : 0)));
      const f = 10 ** digits;
      return finite(Math.round(x * f) / f);
    }
    case "bin": {
      const a = evalNode(n.a, row);
      const b = evalNode(n.b, row);
      if (n.op === "==" || n.op === "!=") {
        const eq =
          typeof a === "string" || typeof b === "string"
            ? String(a ?? "").trim().toLowerCase() === String(b ?? "").trim().toLowerCase()
            : toNum(a) === toNum(b);
        return n.op === "==" ? eq : !eq;
      }
      const x = toNum(a);
      const y = toNum(b);
      switch (n.op) {
        case "+":
          return finite(x + y);
        case "-":
          return finite(x - y);
        case "*":
          return finite(x * y);
        case "/":
          return y === 0 ? 0 : finite(x / y);
        case ">":
          return x > y;
        case "<":
          return x < y;
        case ">=":
          return x >= y;
        case "<=":
          return x <= y;
      }
      return 0;
    }
  }
}

export interface CompiledFormula {
  evaluate: (row: BiRow) => number;
}

/** Kompilasi rumus sekali; lempar BiFormulaError bila sintaks salah atau kolom tidak dikenal. */
export function compileCalculatedField(expression: string, knownKeys?: Iterable<string>): CompiledFormula {
  const ast = parse(tokenize(expression.trim()), knownKeys ? new Set(knownKeys) : null);
  return { evaluate: (row) => toNum(evalNode(ast, row)) };
}

/** Evaluasi satu rumus pada satu baris; selalu mengembalikan angka hingga (tidak pernah NaN/Infinity). */
export function evaluateCalculatedField(expression: string, row: BiRow, knownKeys?: Iterable<string>): number {
  return compileCalculatedField(expression, knownKeys).evaluate(row);
}

/** Pratinjau rumus untuk modal: hasil per baris atau pesan galat yang ramah. */
export function previewCalculatedField(expression: string, rows: BiRow[], knownKeys: Iterable<string>): { ok: true; values: number[] } | { ok: false; error: string } {
  try {
    const f = compileCalculatedField(expression, knownKeys);
    return { ok: true, values: rows.map((r) => f.evaluate(r)) };
  } catch (e) {
    return { ok: false, error: e instanceof BiFormulaError ? e.message : "Rumus tidak valid." };
  }
}

/**
 * Suntikkan hasil Metrik Rumus ke setiap baris (on-the-fly, tidak mengubah data asli).
 * Rumus boleh merujuk rumus lain yang didefinisikan lebih dulu.
 */
export function applyCalculatedFields(rows: BiRow[], fields: BiField[], calcs: BiCalculatedField[]): BiRow[] {
  if (!calcs.length) return rows;
  const known = new Set(fields.map((f) => f.key));
  const compiled: Array<{ key: string; f: CompiledFormula | null }> = [];
  for (const c of calcs) {
    let f: CompiledFormula | null = null;
    try {
      f = compileCalculatedField(c.expression, known);
    } catch {
      f = null;
    }
    compiled.push({ key: c.key, f });
    known.add(c.key);
  }
  return rows.map((r) => {
    const next: BiRow = { ...r };
    for (const c of compiled) next[c.key] = c.f ? c.f.evaluate(next) : 0;
    return next;
  });
}

/** Kunci aman (camelCase ASCII) dari label bebas, unik terhadap kunci yang sudah ada. */
export function makeFieldKey(label: string, taken: Iterable<string>): string {
  const words = label
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  let base = words.map((w, i) => (i === 0 ? w.toLowerCase() : w[0].toUpperCase() + w.slice(1).toLowerCase())).join("") || "kolom";
  if (/^[0-9]/.test(base)) base = `k${base}`;
  if ((FUNCS as readonly string[]).includes(base.toUpperCase())) base = `${base}Nilai`;
  const used = new Set(taken);
  let key = base;
  for (let i = 2; used.has(key); i++) key = `${base}${i}`;
  return key;
}

/* ───────────────────────── CSV ───────────────────────── */

/** Angka gaya Indonesia/internasional: "1.250.000", "1,5", "Rp 2.000", "12%"; null bila bukan angka. */
export function parseLooseNumber(raw: string): number | null {
  let s = raw.trim().replace(/^rp\.?\s*/i, "").replace(/\s/g, "");
  let pct = false;
  if (s.endsWith("%")) {
    pct = true;
    s = s.slice(0, -1);
  }
  if (!s || !/^[-+]?[0-9.,]+$/.test(s)) return null;
  const lastDot = s.lastIndexOf(".");
  const lastComma = s.lastIndexOf(",");
  if (lastDot >= 0 && lastComma >= 0) {
    s = lastComma > lastDot ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  } else if (lastComma >= 0) {
    s = /,\d{3}$/.test(s) && (s.match(/,/g)?.length ?? 0) >= 1 && !/^[-+]?0,/.test(s) ? s.replace(/,/g, "") : s.replace(",", ".");
  } else if ((s.match(/\./g)?.length ?? 0) > 1 || /^[-+]?\d{1,3}\.\d{3}$/.test(s)) {
    s = s.replace(/\./g, "");
  }
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  return pct ? n / 100 : n;
}

/** Tanggal ke YYYY-MM-DD: ISO, "DD/MM/YYYY", "DD-MM-YYYY"; null bila bukan tanggal. */
export function parseLooseDate(raw: string): string | null {
  const s = raw.trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s].*)?$/);
  let y: number, mo: number, d: number;
  if (m) {
    y = +m[1];
    mo = +m[2];
    d = +m[3];
  } else {
    m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
    if (!m) return null;
    d = +m[1];
    mo = +m[2];
    y = +m[3];
  }
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || y < 1900 || y > 2200) return null;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCMonth() !== mo - 1) return null;
  return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function detectDelimiter(text: string): "," | ";" {
  const head = text.split(/\r?\n/, 1)[0] ?? "";
  let commas = 0;
  let semis = 0;
  let q = false;
  for (const c of head) {
    if (c === '"') q = !q;
    else if (!q && c === ",") commas++;
    else if (!q && c === ";") semis++;
  }
  return semis > commas ? ";" : ",";
}

/** Parse CSV RFC-4180 sederhana (kutip ganda, "" sebagai escape, baris baru di dalam kutip). */
export function parseCsvMatrix(text: string, maxRows = BI_CSV_MAX_ROWS + 1): { rows: string[][]; truncated: boolean } {
  const src = text.replace(/^\uFEFF/, "");
  const delim = detectDelimiter(src);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let q = false;
  let truncated = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (q) {
      if (c === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i++;
        } else q = false;
      } else cell += c;
      continue;
    }
    if (c === '"' && cell === "") {
      q = true;
    } else if (c === delim) {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(cell);
      cell = "";
      if (row.some((x) => x.trim() !== "")) rows.push(row);
      row = [];
      if (rows.length > maxRows) {
        truncated = true;
        break;
      }
    } else cell += c;
  }
  if (!truncated && (cell !== "" || row.length)) {
    row.push(cell);
    if (row.some((x) => x.trim() !== "")) rows.push(row);
  }
  return { rows, truncated };
}

export interface CsvParseResult {
  fields: BiField[];
  rows: BiRow[];
}

/** CSV → skema + baris bertipe. Lempar Error dengan pesan Indonesia bila tidak valid. */
export function parseCsvDataset(text: string, maxRows = BI_CSV_MAX_ROWS): CsvParseResult {
  if (!text.trim()) throw new Error("File CSV kosong.");
  const { rows: matrix, truncated } = parseCsvMatrix(text, maxRows + 1);
  if (matrix.length < 2) throw new Error("CSV minimal berisi 1 baris judul kolom dan 1 baris data.");
  const header = matrix[0].map((h) => h.trim());
  if (header.length > 50) throw new Error("CSV maksimal 50 kolom.");
  const body = matrix.slice(1);
  if (truncated || body.length > maxRows) throw new Error(`CSV maksimal ${maxRows.toLocaleString("id-ID")} baris data.`);
  const taken: string[] = [];
  const fields: BiField[] = header.map((h, i) => {
    const label = h || `Kolom ${i + 1}`;
    const key = makeFieldKey(label, taken);
    taken.push(key);
    const values = body.map((r) => (r[i] ?? "").trim()).filter((v) => v !== "");
    let dataType: BiDataType = "string";
    if (values.length && values.every((v) => parseLooseNumber(v) !== null)) dataType = "number";
    else if (values.length && values.every((v) => parseLooseDate(v) !== null)) dataType = "date";
    return { key, label: label.slice(0, 80), dataType };
  });
  const rows: BiRow[] = body.map((r) => {
    const out: BiRow = {};
    fields.forEach((f, i) => {
      const raw = (r[i] ?? "").trim();
      if (raw === "") out[f.key] = null;
      else if (f.dataType === "number") out[f.key] = parseLooseNumber(raw);
      else if (f.dataType === "date") out[f.key] = parseLooseDate(raw);
      else out[f.key] = raw.slice(0, 500);
    });
    return out;
  });
  return { fields, rows };
}

/* ───────────────────────── Filter & agregasi ───────────────────────── */

const cellText = (v: BiCell | undefined) => (v === null || v === undefined || v === "" ? BI_EMPTY_LABEL : String(v));

function matchLocal(row: BiRow, f: BiLocalFilter, type: BiDataType | undefined): boolean {
  const v = row[f.field];
  if (f.op === "gt" || f.op === "lt") {
    if (type === "date") {
      const a = typeof v === "string" ? v : "";
      return f.op === "gt" ? a > f.value : a !== "" && a < f.value;
    }
    const n = typeof v === "number" ? v : parseLooseNumber(String(v ?? ""));
    const t = parseLooseNumber(f.value);
    if (n === null || t === null) return false;
    return f.op === "gt" ? n > t : n < t;
  }
  const a = cellText(v).toLowerCase();
  const b = f.value.trim().toLowerCase();
  if (f.op === "contains") return a.includes(b);
  return f.op === "eq" ? a === b : a !== b;
}

export interface BiFilterContext {
  fields: BiField[];
  dateField: string | null;
  dateRange: BiDateRange;
  pageFilter: BiPageFilter | null;
  crossFilter: BiCrossFilter | null;
  widgetId: string;
}

/** Terapkan rentang tanggal, filter halaman, filter silang (kecuali widget sumber klik), dan filter lokal. */
export function filterRows(rows: BiRow[], config: BiWidgetConfig, ctx: BiFilterContext): BiRow[] {
  const keys = new Set(ctx.fields.map((f) => f.key));
  const typeOf = new Map(ctx.fields.map((f) => [f.key, f.dataType]));
  const { from, to } = ctx.dateRange;
  const useDate = !!ctx.dateField && keys.has(ctx.dateField) && (!!from || !!to);
  const page = ctx.pageFilter && keys.has(ctx.pageFilter.field) ? ctx.pageFilter : null;
  const cross = ctx.crossFilter && ctx.crossFilter.widgetId !== ctx.widgetId && keys.has(ctx.crossFilter.field) ? ctx.crossFilter : null;
  const locals = config.filters.filter((f) => keys.has(f.field) && f.value.trim() !== "");
  return rows.filter((r) => {
    if (useDate) {
      const d = r[ctx.dateField!];
      if (typeof d !== "string" || !d) return false;
      const day = d.slice(0, 10);
      if (from && day < from) return false;
      if (to && day > to) return false;
    }
    if (page && cellText(r[page.field]) !== page.value) return false;
    if (cross && cellText(r[cross.field]) !== cross.value) return false;
    for (const f of locals) if (!matchLocal(r, f, typeOf.get(f.field))) return false;
    return true;
  });
}

export function aggregate(rows: BiRow[], metricField: string | null, agg: BiAggregation): number {
  if (agg === "COUNT") {
    if (!metricField) return rows.length;
    return rows.filter((r) => r[metricField] !== null && r[metricField] !== undefined && r[metricField] !== "").length;
  }
  if (!metricField) return rows.length;
  const nums: number[] = [];
  for (const r of rows) {
    const v = r[metricField];
    const n = typeof v === "number" ? v : typeof v === "string" ? parseLooseNumber(v) : null;
    if (n !== null && Number.isFinite(n)) nums.push(n);
  }
  if (!nums.length) return 0;
  switch (agg) {
    case "SUM":
      return nums.reduce((a, b) => a + b, 0);
    case "AVG":
      return nums.reduce((a, b) => a + b, 0) / nums.length;
    case "MIN":
      return Math.min(...nums);
    case "MAX":
      return Math.max(...nums);
  }
  return 0;
}

export interface BiGroup {
  key: string;
  value: number;
}

export interface BiWidgetData {
  rows: BiRow[];
  total: number;
  groups: BiGroup[];
}

/** Kelompokkan tanggal per hari bila rentang ≤ 62 hari, selain itu per bulan. */
function dateBucket(rows: BiRow[], field: string): (v: string) => string {
  const days = rows.map((r) => r[field]).filter((v): v is string => typeof v === "string" && v.length >= 10).sort();
  if (days.length < 2) return (v) => v.slice(0, 10);
  const span = (Date.parse(days[days.length - 1].slice(0, 10)) - Date.parse(days[0].slice(0, 10))) / 86_400_000;
  return span <= 62 ? (v) => v.slice(0, 10) : (v) => v.slice(0, 7);
}

/**
 * Data siap render untuk satu widget. COUNT tanpa metrik = jumlah baris.
 * Untuk LINE dengan dimensi tanggal, grup diurutkan kronologis; selain itu nilai terbesar dulu.
 */
export function computeWidgetData(
  rows: BiRow[],
  config: BiWidgetConfig,
  ctx: BiFilterContext & { type: BiWidgetType }
): BiWidgetData {
  const filtered = filterRows(rows, config, ctx);
  const total = aggregate(filtered, config.metricField, config.aggregation);
  const dim = config.dimensionField;
  if (!dim || ctx.type === "SCORECARD" || ctx.type === "TABLE" || ctx.type === "TEXT") return { rows: filtered, total, groups: [] };
  const dimType = ctx.fields.find((f) => f.key === dim)?.dataType;
  const bucket = dimType === "date" ? dateBucket(filtered, dim) : null;
  const buckets = new Map<string, BiRow[]>();
  for (const r of filtered) {
    const raw = r[dim];
    const key = bucket && typeof raw === "string" && raw ? bucket(raw) : cellText(raw);
    const list = buckets.get(key);
    if (list) list.push(r);
    else buckets.set(key, [r]);
  }
  let groups: BiGroup[] = [...buckets.entries()].map(([key, list]) => ({ key, value: aggregate(list, config.metricField, config.aggregation) }));
  if (ctx.type === "LINE" || dimType === "date") groups.sort((a, b) => a.key.localeCompare(b.key));
  else groups.sort((a, b) => b.value - a.value || a.key.localeCompare(b.key));
  if (ctx.type === "DONUT" && groups.length > 8) {
    const head = groups.slice(0, 7);
    const rest = groups.slice(7).reduce((s, g) => s + g.value, 0);
    groups = [...head, { key: "Lainnya", value: rest }];
  }
  if (ctx.type === "BAR" && groups.length > 20) groups = groups.slice(0, 20);
  return { rows: filtered, total, groups };
}

/* ───────────────────────── Rentang tanggal ───────────────────────── */

export type BiDatePreset = "ALL" | "7D" | "30D" | "MONTH" | "QUARTER" | "CUSTOM";
export const BI_DATE_PRESET_LABEL: Record<BiDatePreset, string> = {
  ALL: "Semua Waktu",
  "7D": "7 Hari Terakhir",
  "30D": "30 Hari Terakhir",
  MONTH: "Bulan Ini",
  QUARTER: "Kuartal Ini",
  CUSTOM: "Kustom",
};

/** Tanggal hari ini menurut WIB (UTC+7) dalam format YYYY-MM-DD. */
export function todayWib(now: Date = new Date()): string {
  return new Date(now.getTime() + 7 * 3_600_000).toISOString().slice(0, 10);
}

export function presetRange(preset: BiDatePreset, now: Date = new Date()): BiDateRange {
  const today = todayWib(now);
  const [y, m] = today.split("-").map(Number);
  const back = (days: number) => new Date(Date.parse(today) - days * 86_400_000).toISOString().slice(0, 10);
  switch (preset) {
    case "7D":
      return { from: back(6), to: today };
    case "30D":
      return { from: back(29), to: today };
    case "MONTH":
      return { from: `${y}-${String(m).padStart(2, "0")}-01`, to: today };
    case "QUARTER": {
      const qm = Math.floor((m - 1) / 3) * 3 + 1;
      return { from: `${y}-${String(qm).padStart(2, "0")}-01`, to: today };
    }
    default:
      return { from: null, to: null };
  }
}
