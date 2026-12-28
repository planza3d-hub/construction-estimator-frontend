// Tables that work themselves out. The rules look at the kind of each row and
// the role of each column; the editor and the ready templates share them.
import type { JSONContent } from "@tiptap/core";
import { money, paise, read, rupees } from "./words";

export type Role = "sr" | "what" | "hsn" | "unit" | "qty" | "rate" | "disc" | "gst" | "amount" | "share" | "text";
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
};

export interface Grid {
  /** Role of each column. */
  roles: (Role | null)[];
  /** `col` is the first column a cell covers. */
  rows: { kind: RowKind | null; cells: { col: number; span: number; text: string }[] }[];
}
export interface Sums {
  /** [row, cell, text] of every cell the table fills by itself. */
  set: [number, number, string][];
  /** Typed amounts, written with commas: "100000" is "1,00,000.00". */
  tidy: [number, number, string][];
  total: number | null;
}

const LESS = /^\s*(less|discount|deduct|minus|advance received|tds|retention)/i;

/** `sum`: the total of the price table, which a payment plan divides. */
export function work(g: Grid, base: string | null, sum: number | null): Sums {
  const set: Sums["set"] = [], tidy: Sums["tidy"] = [];
  const at = (role: Role) => g.roles.indexOf(role);
  const [sr, qty, rate, disc, gst, amount, share] = [at("sr"), at("qty"), at("rate"), at("disc"), at("gst"), at("amount"), at("share")];
  const whole = share >= 0 ? (base === "sum" ? sum : base ? read(base) : null) : null;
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
      let a: number | null;
      if (whole !== null || (share >= 0 && base)) {
        const s = num(share);
        shares += s ?? 0;
        // the last stage takes what rounding left over, so all stages make the exact total
        a = s === null || whole === null ? null : Math.abs(shares - 100) < 1e-6 ? paise(whole - running) : paise((whole * s) / 100);
        if (cell(amount) >= 0) set.push([i, cell(amount), a === null ? "" : money(a)]);
      } else if (qty >= 0 && rate >= 0) {
        const q = num(qty), p = num(rate);
        a = q === null || p === null ? null : paise(q * p * (1 - (num(disc) ?? 0) / 100));
        if (cell(amount) >= 0) set.push([i, cell(amount), a === null ? "" : money(a)]);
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
      value(total);
    } else if (r.kind === "words" && last >= 0) {
      set.push([i, last, any ? rupees(total ?? running) : ""]);
    }
  });
  return { set, tidy, total: any ? (total ?? paise(running)) : null };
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
    g.rows.push({ kind: (row.attrs?.kind as RowKind) ?? null, cells });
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
