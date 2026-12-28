// Tables that work themselves out. The rules look at the kind of each row and
// the role of each column; the editor and the ready templates share them.
import type { JSONContent } from "@tiptap/core";
import { formatIndian } from "@/lib/format";
import { money, paise, read, rupees } from "./words";

export type Role = "sr" | "what" | "hsn" | "unit" | "qty" | "rate" | "disc" | "gst" | "amount" | "share" | "text" | "add" | "nos" | "len" | "wid" | "high";
export type RowKind = "item" | "section" | "sub" | "pct" | "linetax" | "fixed" | "round" | "total" | "words";
export const ROLES: Record<Role, { name: string; width: number }> = {
  sr: { name: "Running number", width: 40 },
  what: { name: "Description", width: 270 },
  hsn: { name: "HSN / SAC", width: 66 },
  unit: { name: "Unit", width: 54 },
  qty: { name: "Quantity", width: 72 },
  rate: { name: "Rate", width: 88 },
  disc: { name: "Discount %", width: 60 },
  gst: { name: "GST %", width: 50 },
  amount: { name: "Amount", width: 112 },
  share: { name: "Share %", width: 66 },
  text: { name: "Text", width: 100 },
  add: { name: "Figures to add up", width: 96 },
  nos: { name: "Numbers (Nos)", width: 54 },
  len: { name: "Length", width: 66 },
  wid: { name: "Breadth", width: 66 },
  high: { name: "Height", width: 66 },
};

export interface Grid {
  /** Role of each column. */
  roles: (Role | null)[];
  /** `col` is the first column a cell covers. */
  rows: { kind: RowKind | null; fix?: string | null; cells: { col: number; span: number; text: string }[] }[];
}
export interface Sums {
  /** [row, cell, text] of every cell the table fills by itself. */
  set: [number, number, string][];
  /** Typed amounts, written with commas: "100000" is "1,00,000.00". */
  tidy: [number, number, string][];
  total: number | null;
}

const SIZES: Role[] = ["nos", "len", "wid", "high"];
/** Not more digits after the point than the figure needs. */
const short = (n: number, most: number) => { let d = 0; while (d < most && Math.abs(Number(n.toFixed(d)) - n) > 1e-9) d++; return formatIndian(n, d); };
/** A payment typed in rupees keeps its rupees: its share is only shown rounded. Holds for the sum it was typed for. */
const fixed = (fix: string | null | undefined, whole: number, s: number) => {
  const [a, w] = (fix ?? "").split("|").map(Number);
  return fix && w === whole && Math.abs((a / w) * 100 - s) <= 0.005 + 1e-9 ? a : null;
};

const LESS = /^\s*(less|discount|deduct|minus|advance received|tds|retention)/i;

/** `sum`: the total of the price table, which a payment plan divides. */
export function work(g: Grid, base: string | null, sum: number | null): Sums {
  const set: Sums["set"] = [], tidy: Sums["tidy"] = [];
  const at = (role: Role) => g.roles.indexOf(role);
  const [sr, qty, rate, disc, gst, amount, share] = [at("sr"), at("qty"), at("rate"), at("disc"), at("gst"), at("amount"), at("share")];
  const whole = share >= 0 ? (base === "sum" ? sum : base ? read(base) : null) : null;
  const sizes = SIZES.map(at).filter((c) => c >= 0);
  const adds = g.roles.flatMap((r, c) => (r === "add" ? [{ c, sum: 0, any: false }] : []));
  const lastItem = g.rows.reduce((l, r, i) => (r.kind === "item" ? i : l), -1);
  let loose = 0;
  let n = 0, shares = 0, running = 0, taxable = 0, tax = 0, total: number | null = null, any = false;
  g.rows.forEach((r, i) => {
    if (!r.kind) return;
    const cell = (col: number) => (col < 0 ? -1 : r.cells.findIndex((c) => c.col === col));
    const last = r.cells.length - 1;
    const value = (v: number) => { if (last > 0) set.push([i, last, money(v)]); };
    const label = r.cells[0]?.text ?? "";
    const neat = (k: number, always: boolean) => { const t = r.cells[k]?.text.trim() ?? ""; if (/^\d{4,}(\.\d{1,2})?$/.test(t)) tidy.push([i, k, always || t.includes(".") ? money(Number(t)) : money(Number(t)).replace(/\.00$/, "")]); };
    if (r.kind === "item") {
      n++;
      if (cell(sr) >= 0) set.push([i, cell(sr), String(n)]);
      const num = (col: number) => (cell(col) < 0 ? null : read(r.cells[cell(col)].text));
      // figures of a column of their own; "18%" is that part of what stands above it
      for (const x of adds) {
        const t = cell(x.c) < 0 ? "" : r.cells[cell(x.c)].text, v = read(t);
        if (v === null) continue;
        x.any = true;
        x.sum = paise(x.sum + (/%\s*$/.test(t) ? (x.sum * v) / 100 : LESS.test(label) || LESS.test(r.cells[1]?.text ?? "") ? -Math.abs(v) : v));
        if (!/%\s*$/.test(t)) neat(cell(x.c), false);
      }
      const measured = sizes.map(num).filter((v) => v !== null);
      const size = measured.length ? Math.round(measured.reduce((p, v) => p * v, 1) * 1000) / 1000 : null;
      if (size !== null && cell(qty) >= 0) set.push([i, cell(qty), short(size, 3)]);
      let a: number | null;
      if (whole !== null || (share >= 0 && base)) {
        const s = num(share);
        shares += s ?? 0;
        // the last stage takes what rounding left over, so all stages make the exact total
        if (r.fix) loose++;
        const full = Math.abs(shares - 100) < 1e-6 || (loose > 0 && i === lastItem && Math.abs(shares - 100) <= 0.005 * loose + 1e-6);
        a = s === null || whole === null ? null : full ? paise(whole - running) : (fixed(r.fix, whole, s) ?? paise((whole * s) / 100));
        if (s === null && whole === null) { a = num(amount); neat(cell(amount), true); }
        else if (cell(amount) >= 0) set.push([i, cell(amount), a === null ? "" : money(a)]);
      } else if (qty >= 0 && rate >= 0) {
        const q = size ?? num(qty), p = num(rate);
        a = q === null || p === null ? null : paise(q * p * (1 - (num(disc) ?? 0) / 100));
        // a lump sum: neither quantity nor rate, only the amount
        if (q === null && p === null) { a = num(amount); neat(cell(amount), true); }
        else if (cell(amount) >= 0) set.push([i, cell(amount), a === null ? "" : money(a)]);
      } else { a = num(amount); neat(cell(amount), true); }
      neat(cell(rate), false);
      if (a !== null) {
        any = true;
        running += a;
        tax += (a * (num(gst) ?? 0)) / 100;
      }
      taxable = running;
    } else if (r.kind === "sub") {
      running = taxable = paise(running);
      value(running);
    } else if (r.kind === "pct") {
      const p = Number(label.match(/(\d+(?:\.\d+)?)\s*%/)?.[1] ?? 0);
      const v = paise((taxable * p) / 100) * (LESS.test(label) ? -1 : 1);
      running += v;
      value(v);
    } else if (r.kind === "linetax") {
      const v = paise(/\b[cs]gst\b/i.test(label) ? tax / 2 : tax);
      running += v;
      value(v);
    } else if (r.kind === "fixed") {
      const v = last > 0 ? read(r.cells[last].text) : null;
      neat(last, true);
      if (v !== null) running += LESS.test(label) ? -Math.abs(v) : v;
    } else if (r.kind === "round") {
      const v = paise(Math.round(running) - running);
      running += v;
      value(v);
    } else if (r.kind === "total") {
      total = paise(running);
      for (const x of adds) if (cell(x.c) >= 0) set.push([i, cell(x.c), x.any ? short(x.sum, 2) : ""]);
      if (last > 0 && g.roles[r.cells[last].col] !== "add") value(total);
    } else if (r.kind === "words" && last >= 0) {
      set.push([i, last, any ? rupees(total ?? running) : ""]);
    }
  });
  return { set, tidy, total: any ? (total ?? paise(running)) : null };
}

// ---------------------------------------------------------------- typed results

/** What a figure typed over a result asks for. */
export interface Back {
  /** [row, cell, text] of the figures that lead to it. */
  put: [number, number, string][];
  fix?: [number, string | null];
  /** Another sum to divide, for a payment plan. */
  whole?: number;
}
const copy = (g: Grid): Grid => ({ roles: g.roles, rows: g.rows.map((r) => ({ ...r, cells: r.cells.map((c) => ({ ...c })) })) });
const after = (g: Grid, put: Back["put"]) => { const n = copy(g); for (const [i, k, t] of put) n.rows[i].cells[k].text = t; return n; };
/** The shortest figure for which `ok` holds. */
const exact = (n: number, ok: (v: number) => boolean, most = 6) => { for (let d = 0; d < most; d++) { const v = Number(n.toFixed(d)); if (ok(v)) return v; } return Number(n.toFixed(most)); };
const rateText = (n: number) => { const t = short(n, 6), d = t.split(".")[1]?.length ?? 0; return d === 1 ? formatIndian(n, 2) : t; };
const placed = (g: Grid, i: number, role: Role) => { const c = g.roles.indexOf(role); return c < 0 ? -1 : g.rows[i].cells.findIndex((x) => x.col === c); };

/** Rates (or lump sums) in the same proportion, so that `measure` comes to `aim`. */
export function scale(g: Grid, aim: number, measure: (s: Sums) => number | null): Back["put"] | null {
  const lines = g.rows.flatMap((r, i) => {
    if (r.kind !== "item") return [];
    const k = placed(g, i, "rate"), a = placed(g, i, "amount");
    const p = k < 0 ? null : read(r.cells[k].text), v = a < 0 ? null : read(work(g, null, null).set.find((x) => x[0] === i && x[1] === a)?.[2] ?? r.cells[a].text);
    return v ? [p === null ? { i, k: a, n: v, a: v } : { i, k, n: p, a: v }] : [];
  });
  if (!lines.length) return null;
  const at = (f: number): Back["put"] => lines.map((l) => [l.i, l.k, rateText(paise(l.n * f))]);
  const got = (put: Back["put"]) => measure(work(after(g, put), null, null));
  const one = got(at(1)), none = got(at(0));
  if (one === null || none === null || one === none) return null;
  const f = (aim - none) / (one - none);
  if (!(f >= 0) || !Number.isFinite(f)) return null;
  const put = at(f), all = lines.reduce((s, l) => s + l.a, 0);
  // what rounding left over goes into the largest line
  const big = lines.reduce((b, l, i) => (l.a > lines[b].a ? i : b), 0), l = lines[big];
  for (let turn = 0; turn < 4; turn++) {
    const rest = aim - (got(put) ?? aim);
    if (Math.abs(rest) < 0.005) break;
    const per = l.a / l.n;
    const now = read(put[big][2])! + (rest * all) / (one - none) / per;
    put[big][2] = l.k === placed(g, l.i, "amount") ? money(now) : rateText(Number(now.toFixed(6)));
  }
  // two taxes that are each rounded can miss by a paisa: a neighbouring price may fit
  if (Math.abs(aim - (got(put) ?? aim)) > 0.004) {
    const is = put[big][2], per = l.a / l.n, isRate = l.k !== placed(g, l.i, "amount");
    for (const n of [1, -1, 2, -2, 3, -3, 4, -4]) {
      const v = read(is)! + (n * 0.01) / per;
      put[big][2] = isRate ? rateText(Number(v.toFixed(6))) : money(v);
      if (Math.abs(aim - (got(put) ?? 0)) <= 0.004) break;
      put[big][2] = is;
    }
  }
  // no more digits than the sum needs: rounding to the rupee forgives a lot
  if (l.k !== placed(g, l.i, "amount")) {
    const long = read(put[big][2])!, hit = got(put);
    for (let d = 2; d < 6; d++) { const t = rateText(Number(long.toFixed(d))); if (got(put.map((x, i) => (i === big ? [x[0], x[1], t] : x))) === hit) { put[big][2] = t; break; } }
  }
  return put;
}

/** `g`: the table as it was before the typing began, `v`: the figure now in that cell. */
export function back(g: Grid, base: string | null, sum: number | null, row: number, cell: number, v: number): Back | null {
  const r = g.rows[row], c = r?.cells[cell];
  if (!r || !c) return null;
  const num = (role: Role) => { const k = placed(g, row, role); return k < 0 ? null : read(r.cells[k].text); };
  const share = g.roles.includes("share");
  if (r.kind === "item") {
    if (g.roles[c.col] !== "amount") return null;
    if (share && base) {
      const whole = base === "sum" ? sum : read(base), k = placed(g, row, "share");
      if (!whole) { const s = num("share"); return s ? { put: [], whole: paise((v * 100) / s) } : null; }
      const s = (v / whole) * 100, near = paise(s), same = paise((whole * near) / 100) === paise(v);
      return { put: [[row, k, same ? String(near) : near.toFixed(2)]], fix: [row, same ? null : `${paise(v)}|${whole}`] };
    }
    const q = num("qty"), p = num("rate"), less = 1 - (num("disc") ?? 0) / 100;
    if (placed(g, row, "qty") < 0 || placed(g, row, "rate") < 0 || less <= 0) return null;
    if (q) return { put: [[row, placed(g, row, "rate"), rateText(exact(v / q / less, (x) => paise(q * x * less) === paise(v)))]] };
    if (p) return { put: [[row, placed(g, row, "qty"), short(exact(v / p / less, (x) => paise(x * p * less) === paise(v)), 6)]] };
    return null;
  }
  if (cell !== r.cells.length - 1 || cell === 0) return null;
  const here = (s: Sums) => read(s.set.find((x) => x[0] === row && x[1] === cell)?.[2] ?? "");
  if (r.kind === "pct" && LESS.test(r.cells[0].text)) {
    // a discount or retention in rupees: its percent follows
    const label = r.cells[0].text, of = (p: string) => (/\d+(?:\.\d+)?\s*%/.test(label) ? label.replace(/\d+(?:\.\d+)?(\s*%)/, `${p}$1`) : `${label.trimEnd()} ${p}%`);
    const full = here(work(after(g, [[row, 0, of("100")]]), base, sum));
    if (!full) return null;
    const p = exact(Math.abs(v / full) * 100, (x) => paise((Math.abs(full) * x) / 100) === paise(Math.abs(v)));
    return { put: [[row, 0, of(String(p))]] };
  }
  if (r.kind !== "total" && r.kind !== "sub") return null;
  if (share && base) {
    const of = (w: number) => here(work(g, w.toFixed(2), null)), one = of(1e10), none = of(0);
    if (one === null || none === null || one === none) return null;
    const first = paise(((v - none) / (one - none)) * 1e10), miss = (w: number) => Math.abs((of(w) ?? 0) - v);
    // every stage is rounded: of the sums close by, the one that fits best
    let whole = first;
    for (let n = 1; n <= 8 && miss(whole) > 0.004; n++) for (const w of [paise(first + n / 100), paise(first - n / 100)]) if (miss(w) < miss(whole)) whole = w;
    return { put: [], whole };
  }
  const put = scale(g, v, here);
  return put && { put };
}

/** How far the shares of a payment plan are from 100; null when they fit or there are none. */
export function sharesOf(g: Grid): number | null {
  if (!g.roles.includes("share")) return null;
  let all = 0, some = 0, any = false;
  g.rows.forEach((r, i) => { const k = r.kind === "item" ? placed(g, i, "share") : -1, s = k < 0 ? null : read(r.cells[k].text); if (s !== null) { all += s; any = true; } if (r.fix) some++; });
  return any && Math.abs(all - 100) > 0.005 * some + 1e-6 ? all : null;
}

// ---------------------------------------------------------------- on stored papers

export const textOf = (n: JSONContent): string => (n.type === "text" ? (n.text ?? "") : (n.content ?? []).map(textOf).join(n.type === "doc" || n.type === "tableCell" || n.type === "tableHeader" ? " " : ""));

export function gridOf(table: JSONContent): Grid {
  const g: Grid = { roles: [], rows: [] };
  for (const [i, row] of (table.content ?? []).entries()) {
    let col = 0;
    const cells = (row.content ?? []).map((c) => {
      const span = Number(c.attrs?.colspan ?? 1);
      const at = col;
      if (i === 0) for (let k = 0; k < span; k++) g.roles.push((c.attrs?.role as Role) ?? null);
      col += span;
      return { col: at, span, text: textOf(c) };
    });
    g.rows.push({ kind: (row.attrs?.kind as RowKind) ?? null, fix: row.attrs?.fix as string | null, cells });
  }
  return g;
}

/** A payment plan can divide a sum that stands in a field. */
export const baseOf = (base: string | null, value: (key: string) => string) => (base && /^[a-z]+\./.test(base) ? value(base) || "?" : base);

/** Fill every price table of a paper. Gives back the total of the first one. */
export function workPaper(doc: JSONContent, value: (key: string) => string = () => ""): number | null {
  const tables: JSONContent[] = [];
  const walk = (n: JSONContent) => { if (n.type === "table" && n.attrs?.smart) tables.push(n); else n.content?.forEach(walk); };
  walk(doc);
  let sum: number | null = null;
  const plans = tables.filter((t) => t.attrs?.base);
  for (const t of [...tables.filter((x) => !x.attrs?.base), ...plans]) {
    const r = work(gridOf(t), baseOf((t.attrs?.base as string) ?? null, value), sum);
    for (const [i, k, text] of [...r.tidy, ...r.set]) {
      const cell = t.content![i].content![k];
      const p = cell.content?.[0]?.type === "paragraph" ? cell.content[0] : { type: "paragraph" };
      const marks = p.content?.find((x) => x.type === "text")?.marks;
      cell.content = [{ ...p, content: text ? [{ type: "text", text, ...(marks ? { marks } : {}) }] : undefined }];
    }
    if (!t.attrs?.base && sum === null) sum = r.total;
  }
  return sum;
}
