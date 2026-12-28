// What the editor shows beside the typed text: values of fields, signatures,
// the list of contents, sums of price tables, proposals of the assistant.
import { Extension, type Editor, type JSONContent } from "@tiptap/core";
import { DOMSerializer, type Node as PmNode } from "@tiptap/pm/model";
import { Plugin, PluginKey, TextSelection, type EditorState, type Transaction } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import type { AiChange, Company, Signed, Slot } from "@/lib/documents/types";
import { fieldName, fill } from "@/lib/documents/fields";
import { toBlocks } from "@/lib/documents/html";
import { Contents, Field, Picture, Signs, parts } from "@/lib/documents/schema";
import { back, baseOf, scale, sharesOf, work, type Grid, type Role, type RowKind } from "@/lib/documents/smart";
import { read } from "@/lib/documents/words";
import { address } from "./files";
import { Paging, type Geometry, type Heading, type Laid } from "./paging";

/** Shared between the page around the editor and the pieces inside it. */
export class Live {
  values: Record<string, string> = {};
  signs: Signed[] = [];
  company: Partial<Company> = {};
  headings: Heading[] = [];
  editable = false;
  path: (id: string) => string = (id) => `/docs/files/${id}`;
  onField: (key: string, at: DOMRect) => void = () => {};
  onSigns: (pos: number) => void = () => {};
  onSum: (total: number | null) => void = () => {};
  /** A typed result changed the value of a field, such as the contract price. */
  onValue: (key: string, value: string) => void = () => {};
  /** "rates": a typed total changed the prices; "shares": the stages do not make 100 %. */
  onNote: (what: "rates" | "shares", all: number | null, table: number, row: number) => void = () => {};
  onLaid: (l: Laid) => void = () => {};
  geometry: Geometry | null = null;
  private all = new Set<() => void>();
  /** Values that a table works out right now. */
  sums: Record<string, string> = {};
  value = (key: string) => this.sums[key] ?? this.values[key] ?? "";
  watch(f: () => void) { this.all.add(f); return () => { this.all.delete(f); }; }
  tell() { this.all.forEach((f) => f()); }
  place(g: Geometry) { this.geometry = g; }
  know(values: Record<string, string>, company: Partial<Company>, signs: Signed[]) { this.values = values; this.company = company; this.signs = signs; }
}

/** Places to sign, drawn the same way in the editor, the gallery and the link. */
export function drawSigns(box: HTMLElement, slots: Slot[], l: Pick<Live, "signs" | "company" | "value" | "path">) {
  const done = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
  box.replaceChildren(...slots.map((s) => {
    const e = document.createElement("div");
    e.className = "slot";
    const put = (cls: string, text: string) => { const d = document.createElement("div"); d.className = cls; d.textContent = text; e.append(d); return d; };
    put("label", fill(s.label, l.value));
    const space = put("space", "");
    const sign = l.signs.find((x) => x.slot === s.id);
    const pic = (src: string, cls = "") => { const i = document.createElement("img"); i.className = cls; i.alt = ""; void address(src, l.path).then((u) => { i.src = u; }, () => {}); space.append(i); };
    if (sign) pic(sign.image);
    if (sign && s.who === "company" && l.company.stamp) pic(l.company.stamp, "stamp");
    put("who", sign ? `${sign.name}\nSigned ${done.format(new Date(sign.at))}` : s.who === "company" && s.label.includes("company.name") ? [l.value("company.signatory"), l.value("company.role")].filter(Boolean).join(", ") || "Name, date and signature" : "Name, date and signature").style.whiteSpace = "pre-line";
    return e;
  }));
}
export function drawContents(box: HTMLElement, headings: Heading[], numbers = true) {
  const list = headings.filter((h) => h.level <= 3 && h.text);
  box.replaceChildren(...list.map((h) => {
    const p = document.createElement("p"), a = document.createElement("span"), b = document.createElement("span"), c = document.createElement("span");
    p.className = `l${h.level}`; a.textContent = h.text; b.className = "dots"; c.textContent = numbers ? String(h.page) : "";
    p.append(a, b, c);
    return p;
  }));
  if (!list.length) box.textContent = "The list of contents fills itself from your headings.";
}

// ---------------------------------------------------------------- price tables

export function gridOfNode(table: PmNode): Grid {
  const g: Grid = { roles: [], rows: [] };
  table.forEach((row, _o, i) => {
    let col = 0;
    const cells: Grid["rows"][number]["cells"] = [];
    row.forEach((c) => {
      const span = c.attrs.colspan as number;
      if (i === 0) for (let k = 0; k < span; k++) g.roles.push((c.attrs.role as Role) ?? null);
      cells.push({ col, span, text: c.textContent });
      col += span;
    });
    g.rows.push({ kind: (row.attrs.kind as RowKind) ?? (i > 0 ? "item" : null), fix: row.attrs.fix as string | null, cells });
  });
  return g;
}

interface Typing {
  /** Where the cell begins. */
  pos: number;
  /** The paper before the first key: results are always worked back from there. */
  before: PmNode;
  /** Where the cell began in that paper. */
  start: number;
}
const typingKey = new PluginKey<Typing | null>("typing");
const cellPos = (s: EditorState): number | null => {
  const { $from, $to } = s.selection;
  for (let d = $from.depth; d > 1; d--) if ($from.node(d).type.spec.tableRole === "cell") return $to.pos <= $from.end(d) ? $from.before(d) : null;
  return null;
};
/** The figure somebody is typing right now stays as it is typed until the cursor leaves it. */
function typingPlugin(live: Live) {
  return new Plugin<Typing | null>({
    key: typingKey,
    state: {
      init: () => null,
      apply(tr, was, old, state) {
        if (tr.getMeta(typingKey) === "end") return null;
        if (tr.getMeta("ours")) return was && { ...was, pos: tr.mapping.map(was.pos) };
        if (tr.getMeta("history$") || tr.getMeta(proposalKey)) return null;
        const at = cellPos(state);
        if (at === null) return null;
        if (was && tr.mapping.map(was.pos) === at) return { ...was, pos: at };
        if (tr.docChanged && cellPos(old) === at && old.doc.nodeAt(at)?.textContent !== state.doc.nodeAt(at)?.textContent) return { pos: at, start: at, before: old.doc };
        return null;
      },
    },
    props: {
      handleDOMEvents: { blur: (view) => { if (typingKey.getState(view.state)) view.dispatch(view.state.tr.setMeta(typingKey, "end")); return false; } },
    },
    view: () => ({
      update(view, old) {
        const was = typingKey.getState(old);
        if (was && !typingKey.getState(view.state)) queueMicrotask(() => { if (!view.isDestroyed) typed(view.state, was, live); });
      },
    }),
  });
}

const smartTables = (doc: PmNode) => {
  const tables: { node: PmNode; pos: number }[] = [];
  doc.descendants((node, pos) => {
    if (node.type.name === "table") { if (node.attrs.smart) tables.push({ node, pos }); return false; }
    return !node.isTextblock;
  });
  return tables;
};
/** Table, row and cell that begin at a place. */
function placeOf(tables: { node: PmNode; pos: number }[], pos: number) {
  const t = tables.findIndex((x) => pos > x.pos && pos < x.pos + x.node.nodeSize);
  if (t < 0) return null;
  let at = tables[t].pos + 1;
  for (let i = 0; i < tables[t].node.childCount; i++) {
    const row = tables[t].node.child(i);
    if (pos < at + row.nodeSize) { let c = at + 1; for (let k = 0; k < row.childCount; k++) { if (c === pos) return { t, i, k }; c += row.child(k).nodeSize; } return null; }
    at += row.nodeSize;
  }
  return null;
}
/** Tell what a typed total has changed further up, and when stages do not make 100 %. */
function typed(state: EditorState, was: Typing, live: Live) {
  const tables = smartTables(state.doc), old = smartTables(was.before);
  const at = placeOf(old, was.start);
  if (!at || tables.length !== old.length) return;
  const kind = old[at.t].node.child(at.i).attrs.kind;
  const t = tables[at.t];
  const all = sharesOf(gridOfNode(t.node));
  if ((kind ?? "item") === "item") { if (all !== null && !old[at.t].node.eq(t.node)) live.onNote("shares", all, t.pos, at.i); return; }
  if (kind !== "total" && kind !== "sub") return;
  const rates = (n: PmNode) => { const g = gridOfNode(n), c = ["rate", "amount"].map((r) => g.roles.indexOf(r as Role)); return g.rows.filter((r) => r.kind === "item").map((r) => c.map((x) => r.cells.find((y) => y.col === x)?.text ?? "").join()).join("|"); };
  if (tables.some((x, i) => !x.node.attrs.base && rates(x.node) !== rates(old[i].node))) live.onNote("rates", null, t.pos, at.i);
}

function sumUp(state: EditorState, live: Live, all = false): Transaction | null {
  const tables = smartTables(state.doc);
  const order = [...tables.filter((x) => !x.node.attrs.base), ...tables.filter((x) => x.node.attrs.base)];
  const base = (t: PmNode) => baseOf(t.attrs.base, live.value);
  const grids = new Map(tables.map((t) => [t, gridOfNode(t.node)]));
  const bases = new Map(tables.map((t) => [t, base(t.node)]));
  const puts = new Map<object, [number, number, string][]>();
  const fixes: { pos: number; fix: string | null }[] = [];
  const newBase: { pos: number; base: string }[] = [];
  let value: [string, string] | null = null;
  const run = () => {
    let sum: number | null = null;
    return new Map(order.map((t) => { const r = work(grids.get(t)!, bases.get(t)!, sum); if (!t.node.attrs.base && sum === null) sum = r.total; return [t, { r, sum }] as const; }));
  };
  const rowPos = (t: { node: PmNode; pos: number }, i: number) => { let p = t.pos + 1; for (let k = 0; k < i; k++) p += t.node.child(k).nodeSize; return p; };
  const put = (t: { node: PmNode; pos: number }, list: [number, number, string][]) => {
    puts.set(t, [...(puts.get(t) ?? []), ...list]);
    for (const [i, k, text] of list) if (grids.get(t)!.rows[i]?.cells[k]) grids.get(t)!.rows[i].cells[k].text = text;
  };

  // a result that is being typed: first the figures that lead to it
  let made = run();
  const typing = typingKey.getState(state) ?? null, at = typing && placeOf(tables, typing.pos);
  if (typing && at) {
    const t = tables[at.t], text = t.node.child(at.i).child(at.k).textContent, v = read(text);
    const result = made.get(t)!.r.set.find((x) => x[0] === at.i && x[1] === at.k)?.[2];
    if (v !== null && result !== undefined && read(result) !== v) {
      const was = smartTables(typing.before), before = was.length === tables.length && was[at.t].node.childCount === t.node.childCount ? was : tables;
      const total = t.node.child(at.i).attrs.kind !== "item" && t.node.child(at.i).attrs.kind;
      const b = back(total ? gridOfNode(before[at.t].node) : grids.get(t)!, bases.get(t)!, made.get(t)!.sum, at.i, at.k, v);
      if (b) {
        put(t, b.put);
        if (b.fix) { fixes.push({ pos: rowPos(t, b.fix[0]), fix: b.fix[1] }); grids.get(t)!.rows[b.fix[0]].fix = b.fix[1]; }
        // the paise that rounding leaves must not start it all over again
        if (b.whole !== undefined && read(bases.get(t) === "sum" ? String(made.get(t)!.sum) : bases.get(t)!) !== b.whole) {
          const own = t.node.attrs.base as string, first = order.find((x) => !x.node.attrs.base && made.get(x)!.r.total !== null);
          if (own !== "sum" && /^[a-z]+\./.test(own)) { value = [own, String(b.whole)]; bases.set(t, String(b.whole)); }
          else {
            // a plan for the price table above: that one follows
            const list = own === "sum" && first ? scale(gridOfNode(before[tables.indexOf(first)].node), b.whole, (r) => r.total) : null;
            if (list && first) put(first, list);
            else { newBase.push({ pos: t.pos, base: String(b.whole) }); bases.set(t, String(b.whole)); }
          }
        }
        made = run();
      }
    }
  }

  const tr = state.tr.setMeta("ours", true);
  const kinds: number[] = [];
  const changes: { from: number; to: number; text: string; cell: PmNode }[] = [];
  const cursor = cellPos(state);
  for (const t of order) {
    const { r } = made.get(t)!, last = new Map<string, [number, number, string, boolean]>();
    for (const [i, k, text] of puts.get(t) ?? []) last.set(`${i},${k}`, [i, k, text, false]);
    for (const [i, k, text] of r.tidy) last.set(`${i},${k}`, [i, k, text, true]);
    for (const [i, k, text] of r.set) last.set(`${i},${k}`, [i, k, text, false]);
    const rowAt: number[] = [];
    t.node.forEach((row, offset, i) => { rowAt[i] = t.pos + 1 + offset; if (i > 0 && !row.attrs.kind) kinds.push(rowAt[i]); });
    for (const [i, k, text] of last.values()) {
      const row = t.node.child(i), cell = row.child(k);
      if (cell.textContent === text || cell.firstChild?.type.name !== "paragraph") continue;
      let from = rowAt[i] + 1;
      for (let n = 0; n < k; n++) from += row.child(n).nodeSize;
      // not while the cursor is still in the cell
      if (!all && from === cursor && (typing || read(cell.textContent) === read(text))) continue;
      changes.push({ from: from + 2, to: from + 2 + cell.firstChild.content.size, text, cell });
    }
  }
  for (const pos of kinds) tr.setNodeMarkup(pos, null, { ...state.doc.nodeAt(pos)!.attrs, kind: "item" });
  for (const f of fixes) if (state.doc.nodeAt(f.pos)!.attrs.fix !== f.fix) tr.setNodeMarkup(f.pos, null, { ...state.doc.nodeAt(f.pos)!.attrs, fix: f.fix });
  for (const b of newBase) tr.setNodeMarkup(b.pos, null, { ...state.doc.nodeAt(b.pos)!.attrs, base: b.base });
  for (const c of changes.sort((a, b) => b.from - a.from)) {
    const marks = c.cell.firstChild!.firstChild?.marks ?? [];
    if (c.text) tr.replaceWith(c.from, c.to, state.schema.text(c.text, marks)); else tr.delete(c.from, c.to);
  }
  if (value) { const [k, v] = value as [string, string]; queueMicrotask(() => live.onValue(k, v)); }
  live.onSum(order.length ? (order.filter((x) => !x.node.attrs.base).map((x) => made.get(x)!.r.total).find((x) => x !== null) ?? null) : null);
  return tr.docChanged ? tr : null;
}

/** The other stages of a payment plan share, in proportion, what is missing to 100 % or too much. */
export function fillShares(editor: Editor, pos: number, keep: number) {
  const t = editor.state.doc.nodeAt(pos);
  if (t?.type.name !== "table") return;
  const g = gridOfNode(t), all = sharesOf(g), c = g.roles.indexOf("share");
  const list = g.rows.flatMap((r, i) => { const k = r.kind === "item" ? r.cells.findIndex((x) => x.col === c) : -1, s = k < 0 ? null : read(r.cells[k].text); return s === null ? [] : [{ i, k, s }]; });
  const others = list.filter((x) => x.i !== keep && x.s > 0), sum = others.reduce((n, x) => n + x.s, 0), aim = 100 - list.filter((x) => x.i === keep).reduce((n, x) => n + x.s, 0);
  if (all === null || !others.length || aim < 0) return;
  let left = Math.round(aim * 100);
  const tr = editor.state.tr.setMeta(typingKey, "end");
  others.forEach((x, n) => {
    const v = n === others.length - 1 ? left : Math.round(((x.s * aim) / sum) * 100);
    left -= v;
    let at = pos + 1;
    for (let m = 0; m < x.i; m++) at += t.child(m).nodeSize;
    at += 1;
    for (let m = 0; m < x.k; m++) at += t.child(x.i).child(m).nodeSize;
    const p = t.child(x.i).child(x.k).firstChild!;
    tr.replaceWith(tr.mapping.map(at + 2, -1), tr.mapping.map(at + 2 + p.content.size), editor.state.schema.text(String(v / 100), p.firstChild?.marks ?? []));
  });
  editor.view.dispatch(tr);
}

const isFigure = (g: Grid, i: number, k: number) => {
  const row = g.rows[i], role = g.roles[row.cells[k].col];
  return row.kind === "item" ? !!role && !["what", "text", "unit", "sr"].includes(role) : row.kind !== "section" && row.kind !== "words" && k > 0;
};
/** The cursor or the marked text is inside one figure of a price table. */
export function inFigure(state: EditorState): boolean {
  const pos = cellPos(state);
  if (pos === null) return false;
  const tables = smartTables(state.doc), at = placeOf(tables, pos);
  return !!at && at.i > 0 && isFigure(gridOfNode(tables[at.t].node), at.i, at.k);
}

/** Enter in a figure goes to the line below, as in a spreadsheet. */
function nextLine(editor: Editor): boolean {
  const { state } = editor, pos = cellPos(state);
  const tables = smartTables(state.doc), at = pos === null ? null : placeOf(tables, pos);
  if (!at || at.i === 0) return false;
  const { node, pos: start } = tables[at.t], g = gridOfNode(node), row = g.rows[at.i];
  if (!isFigure(g, at.i, at.k)) return false;
  const tr = state.tr.setMeta(typingKey, "end");
  // from the last line, and in the sums, the cursor stays: the next key must not change a total by accident
  let j = at.i + 1;
  while (g.rows[j]?.kind === "section") j++;
  const k = row.kind === "item" && g.rows[j]?.kind === "item" ? g.rows[j].cells.findIndex((c) => c.col === row.cells[at.k].col) : -1;
  if (k < 0) { editor.view.dispatch(tr.setSelection(TextSelection.create(tr.doc, state.selection.to))); return true; }
  let p = start + 1;
  for (let n = 0; n < j; n++) p += node.child(n).nodeSize;
  p += 1;
  for (let n = 0; n < k; n++) p += node.child(j).child(n).nodeSize;
  const end = p + node.child(j).child(k).nodeSize;
  editor.view.dispatch(tr.setSelection(TextSelection.between(tr.doc.resolve(p + 1), tr.doc.resolve(end - 1))).scrollIntoView());
  return true;
}

/** Work the tables out again after a field has changed. */
export function sumAgain(editor: Editor, live: Live) {
  const tr = sumUp(editor.state, live);
  if (tr) editor.view.dispatch(tr);
}

/** A new line in a table like the one the cursor is in. */
export function addLine(editor: Editor, kind: RowKind | null, where: "after" | "before" = "after"): boolean {
  const { state } = editor, $from = state.selection.$from;
  let d = $from.depth;
  while (d > 0 && $from.node(d).type.name !== "tableRow") d--;
  if (!d) return false;
  const table = $from.node(d - 1), index = $from.index(d - 1), smart = !!table.attrs.smart;
  const columns = gridOfNode(table).roles.length;
  const { tableRow, tableCell, paragraph } = state.schema.nodes;
  const p = (align?: string, text?: string) => paragraph.create({ textAlign: align ?? null }, text ? state.schema.text(text) : null);
  // the line it is modelled on: this one, or the nearest line with the same cells
  let like = index;
  const isLine = (i: number) => i > 0 && (!smart || !table.child(i).attrs.kind || table.child(i).attrs.kind === "item");
  if (!isLine(like)) for (let i = 1; i < table.childCount; i++) if (isLine(i)) { like = i; if (i > index) break; }
  let row: PmNode;
  const adds = gridOfNode(table).roles;
  const sum = (label: string) => adds.includes("add") && kind === "total" ? tableRow.create({ kind }, (() => { const n = adds.indexOf("add"); return [tableCell.create({ colspan: n }, p("right", label)), ...adds.slice(n).map(() => tableCell.create(null, p("right")))]; })()) : tableRow.create({ kind }, [tableCell.create({ colspan: columns - 1 }, p("right", label)), tableCell.create(null, p("right"))]);
  const names: Partial<Record<RowKind, string>> = { sub: "Sub total", pct: "GST 18%", linetax: "GST", fixed: "Less: advance received", round: "Rounding", total: "Total" };
  if (kind === "section") row = tableRow.create({ kind }, tableCell.create({ colspan: columns }, p(undefined, "New part")));
  else if (kind === "words") row = tableRow.create({ kind }, tableCell.create({ colspan: columns }, p()));
  else if (kind && names[kind]) row = sum(names[kind]!);
  else if (isLine(like)) {
    const cells: PmNode[] = [];
    table.child(like).forEach((c) => cells.push(tableCell.create({ ...c.attrs, rowspan: 1 }, p(c.firstChild?.attrs.textAlign))));
    row = tableRow.create({ kind: smart ? "item" : null }, cells);
  } else row = tableRow.create({ kind: smart ? "item" : null }, Array.from({ length: columns }, () => tableCell.create(null, p())));
  let at = index + (where === "after" ? 1 : 0);
  if (at === 0) at = 1;
  // a line never lands below the sums, a sum never above the lines
  if (smart) {
    const sums = (i: number) => ["sub", "pct", "linetax", "fixed", "round", "total", "words"].includes(table.child(i).attrs.kind);
    if (!kind || kind === "item" || kind === "section") while (at > 1 && sums(at - 1)) at--;
    else {
      // above the first of what comes after it on every bill
      const below: string[] = kind === "sub" && !sums(index) ? ["sub", "pct", "linetax", "fixed", "round", "total", "words"] : kind === "words" ? [] : kind === "total" ? ["words"] : kind === "round" ? ["total", "words"] : ["round", "total", "words"];
      const i = Array.from({ length: table.childCount }, (_, k) => k).find((k) => k > 0 && below.includes(table.child(k).attrs.kind));
      at = i ?? table.childCount;
    }
  }
  let pos = $from.start(d - 1);
  for (let i = 0; i < at; i++) pos += table.child(i).nodeSize;
  const tr = state.tr.insert(pos, row);
  let cell = pos + 1;
  if (smart && row.childCount > 1 && (!kind || kind === "item")) cell += row.child(0).nodeSize;
  tr.setSelection(TextSelection.near(tr.doc.resolve(cell + 1)));
  editor.view.dispatch(tr.scrollIntoView());
  return true;
}

// ---------------------------------------------------------------- proposals

export interface Proposal extends AiChange {
  id: number;
  from: number;
  to: number;
  blocks: JSONContent[];
}
const proposalKey = new PluginKey<Proposal[]>("proposals");
const foundKey = new PluginKey<{ hits: { from: number; to: number }[]; now: number }>("found");
let nextId = 1;

export const proposals = (e: Editor) => proposalKey.getState(e.state) ?? [];
/** Show changes on the paper without making them. Block n is the n-th piece of the paper as it was sent. */
export function propose(editor: Editor, changes: AiChange[], sent: PmNode): number {
  const { doc } = editor.state;
  const list: Proposal[] = [];
  // the user may have gone on typing: a piece is found again by what is in it
  const at: ({ from: number; to: number } | null)[] = [];
  const now: { node: PmNode; from: number }[] = [];
  doc.forEach((node, from) => now.push({ node, from }));
  let next = 0;
  sent.forEach((n) => {
    let i = now.findIndex((x, k) => k >= next && x.node.eq(n));
    if (i < 0) i = now.findIndex((x) => x.node.eq(n));
    else next = i + 1;
    at.push(i < 0 ? null : { from: now[i].from, to: now[i].from + n.nodeSize });
  });
  for (const c of changes) {
    const place = c.block === 0 ? { from: 0, to: 0 } : at[c.block - 1];
    if (!place) continue;
    const blocks = c.op === "remove" ? [] : toBlocks(c.html);
    if (c.op !== "remove" && !blocks.length) continue;
    list.push({ ...c, id: nextId++, from: c.op === "after" ? place.to : place.from, to: place.to, blocks });
  }
  const tr = editor.state.tr.setMeta(proposalKey, [...proposals(editor), ...list]).setMeta("addToHistory", false);
  if (list[0]) tr.setSelection(TextSelection.near(doc.resolve(Math.min(list[0].from, doc.content.size))));
  editor.view.dispatch(tr);
  return list.length;
}
/** One change that is already in the form of the paper. */
export function proposeBlocks(editor: Editor, from: number, to: number, blocks: JSONContent[], what: string) {
  const p: Proposal = { op: "replace", block: 0, html: "", what: what.split(/[.:]/)[0].slice(0, 90), id: nextId++, from, to, blocks };
  editor.view.dispatch(editor.state.tr.setMeta(proposalKey, [...proposals(editor), p]).setMeta("addToHistory", false).setSelection(TextSelection.near(editor.state.doc.resolve(from))));
}
export function decide(editor: Editor, ids: number[], yes: boolean) {
  const all = proposals(editor), tr = editor.state.tr;
  if (yes) {
    for (const p of all.filter((x) => ids.includes(x.id)).sort((a, b) => b.from - a.from)) {
      const nodes = p.blocks.map((b) => editor.schema.nodeFromJSON(b));
      if (p.op === "remove" && p.to - p.from === tr.doc.content.size) tr.replaceWith(p.from, p.to, editor.schema.nodes.paragraph.create());
      else if (p.op === "remove") tr.delete(p.from, p.to);
      else tr.replaceWith(p.from, p.op === "after" ? p.from : p.to, nodes);
    }
  }
  tr.setMeta(proposalKey, all.filter((x) => !ids.includes(x.id)).map((x) => ({ ...x, from: tr.mapping.map(x.from, 1), to: tr.mapping.map(x.to, -1) })));
  editor.view.dispatch(tr);
  editor.view.focus(); // Ctrl+Z takes the change back at once
}
export function goTo(editor: Editor, pos: number) {
  const dom = editor.view.nodeDOM(pos) ?? editor.view.domAtPos(Math.min(pos + 1, editor.state.doc.content.size)).node;
  (dom instanceof HTMLElement ? dom : dom?.parentElement)?.scrollIntoView({ block: "center", behavior: "smooth" });
}

// ---------------------------------------------------------------- find

export function find(editor: Editor, text: string, exact: boolean): number {
  const hits: { from: number; to: number }[] = [];
  if (text) {
    const want = exact ? text : text.toLowerCase();
    editor.state.doc.descendants((n, pos) => {
      if (!n.isTextblock) return true;
      // fields count as one strange letter, so positions stay right
      const t = n.textBetween(0, n.content.size, undefined, "\uFFFC"), hay = exact ? t : t.toLowerCase();
      for (let i = hay.indexOf(want); i >= 0; i = hay.indexOf(want, i + want.length)) hits.push({ from: pos + 1 + i, to: pos + 1 + i + want.length });
      return false;
    });
  }
  const at = editor.state.selection.from;
  editor.view.dispatch(editor.state.tr.setMeta(foundKey, { hits, now: Math.max(0, hits.findIndex((h) => h.from >= at)) }).setMeta("addToHistory", false));
  return hits.length;
}
export const hits = (e: Editor) => foundKey.getState(e.state) ?? { hits: [], now: 0 };
export function step(editor: Editor, by: number) {
  const f = hits(editor);
  if (!f.hits.length) return;
  const now = (f.now + by + f.hits.length) % f.hits.length;
  editor.view.dispatch(editor.state.tr.setMeta(foundKey, { ...f, now }).setMeta("addToHistory", false));
  goTo(editor, f.hits[now].from);
}
export function replaceHit(editor: Editor, by: string, all: boolean) {
  const f = hits(editor), tr = editor.state.tr;
  const list = all ? f.hits : f.hits.slice(f.now, f.now + 1);
  for (const h of [...list].reverse()) {
    const marks = tr.doc.resolve(h.from + 1).marks();
    if (by) tr.replaceWith(h.from, h.to, editor.schema.text(by, marks)); else tr.delete(h.from, h.to);
  }
  editor.view.dispatch(tr);
}

// ---------------------------------------------------------------- all together

export function paperExtensions(live: Live, edit: boolean) {
  const field = Field.extend({
    addNodeView: () => ({ node, getPos, editor }) => {
      const dom = document.createElement("span");
      let key = node.attrs.key as string;
      const draw = () => {
        const v = live.value(key);
        dom.className = v ? "field" : "field open";
        dom.textContent = v || fieldName(key);
        dom.title = live.editable ? `${fieldName(key)}: click to change` : "";
        dom.dataset.field = key;
      };
      draw();
      const off = live.watch(draw);
      dom.addEventListener("click", () => { if (live.editable && editor.isEditable) live.onField(key, dom.getBoundingClientRect()); void getPos; });
      return { dom, update: (n) => { if (n.type.name !== "field") return false; key = n.attrs.key; draw(); return true; }, destroy: off, ignoreMutation: () => true };
    },
  });
  const signs = Signs.extend({
    addNodeView: () => ({ node, getPos }) => {
      const dom = document.createElement("doc-signs");
      let slots = node.attrs.slots as Slot[];
      const draw = () => drawSigns(dom, slots, live);
      draw();
      const off = live.watch(draw);
      dom.addEventListener("click", () => { const p = getPos(); if (live.editable && p !== undefined) live.onSigns(p); });
      return { dom, update: (n) => { if (n.type.name !== "signs") return false; if (n.attrs.slots !== slots) { slots = n.attrs.slots; draw(); } return true; }, destroy: off, ignoreMutation: () => true };
    },
  });
  const contents = Contents.extend({
    addNodeView: () => () => {
      const dom = document.createElement("div");
      dom.className = "contents";
      const draw = () => drawContents(dom, live.headings);
      draw();
      return { dom, destroy: live.watch(draw), ignoreMutation: () => true };
    },
  });
  const picture = Picture.configure({ allowBase64: false }).extend({
    addNodeView: () => ({ node, getPos, editor }) => {
      const dom = document.createElement("span"), img = document.createElement("img");
      dom.className = "pic";
      let now = node;
      const draw = () => {
        dom.dataset.side = now.attrs.side; dom.style.width = `${now.attrs.width}%`; img.alt = now.attrs.alt ?? "";
        if (img.dataset.of !== now.attrs.src) { img.dataset.of = now.attrs.src; void address(now.attrs.src ?? "", live.path).then((u) => { img.src = u; }, () => { img.alt = "This picture could not be loaded"; }); }
      };
      dom.append(img);
      if (edit) {
        const grip = document.createElement("span");
        grip.className = "grip";
        grip.addEventListener("pointerdown", (e) => {
          e.preventDefault(); e.stopPropagation(); grip.setPointerCapture(e.pointerId);
          const full = dom.parentElement!.getBoundingClientRect().width, start = dom.getBoundingClientRect().width, x = e.clientX, twice = now.attrs.side === "center" ? 2 : 1;
          let w = now.attrs.width as number;
          const move = (m: PointerEvent) => { w = Math.round(Math.min(100, Math.max(8, ((start + (m.clientX - x) * twice) / full) * 100))); dom.style.width = `${w}%`; };
          grip.addEventListener("pointermove", move);
          grip.addEventListener("pointerup", () => { grip.removeEventListener("pointermove", move); const p = getPos(); if (p !== undefined) editor.view.dispatch(editor.state.tr.setNodeMarkup(p, null, { ...now.attrs, width: w })); }, { once: true });
        });
        dom.append(grip);
      }
      draw();
      return { dom, update: (n) => { if (n.type.name !== "image") return false; now = n; draw(); return true; }, ignoreMutation: () => true };
    },
  });
  const extra = Extension.create({
    name: "paperExtra",
    addKeyboardShortcuts: () => ({
      Tab: ({ editor }) => {
        if (editor.isActive("table")) {
          const { $from } = editor.state.selection;
          let d = $from.depth;
          while (d && $from.node(d).type.name !== "tableRow") d--;
          const row = $from.node(d), table = $from.node(d - 1), i = $from.index(d - 1);
          const lastCell = $from.index(d) === row.childCount - 1;
          const next = i + 1 < table.childCount ? table.child(i + 1).attrs.kind : null;
          // from the last cell of the last line a new line opens
          if (table.attrs.smart && lastCell && row.attrs.kind === "item" && next !== "item" && next !== "section") return addLine(editor, "item");
          if (editor.commands.goToNextCell()) return true;
          return addLine(editor, null);
        }
        if (editor.commands.sinkListItem("listItem")) return true;
        if (editor.isActive("listItem")) return true;
        return editor.chain().updateAttributes("paragraph", { indent: Math.min(8, ((editor.getAttributes("paragraph").indent as number) ?? 0) + 1) }).run();
      },
      Enter: ({ editor }) => editor.isEditable && nextLine(editor),
      "Shift-Tab": ({ editor }) => {
        if (editor.isActive("table")) return editor.commands.goToPreviousCell();
        if (editor.commands.liftListItem("listItem")) return true;
        return editor.chain().updateAttributes("paragraph", { indent: Math.max(0, ((editor.getAttributes("paragraph").indent as number) ?? 0) - 1) }).run();
      },
      "Mod-Enter": ({ editor }) => editor.isEditable && editor.chain().insertContent([{ type: "pageBreak" }, { type: "paragraph" }]).run(),
    }),
    addProseMirrorPlugins() {
      const s = DOMSerializer.fromSchema(this.editor.schema);
      return [
        ...(edit ? [typingPlugin(live)] : []),
        new Plugin({
          appendTransaction: (trs, _old, state) => (edit && trs.some((t) => t.docChanged || t.selectionSet || t.getMeta(typingKey)) ? sumUp(state, live, trs.some((t) => t.getMeta(typingKey) === "end")) : null),
          view: (view) => { queueMicrotask(() => { if (view.isDestroyed) return; const tr = sumUp(view.state, live); if (tr && edit) view.dispatch(tr.setMeta("addToHistory", false)); }); return {}; },
        }),
        new Plugin<Proposal[]>({
          key: proposalKey,
          state: {
            init: () => [],
            apply: (tr, old) => (tr.getMeta(proposalKey) as Proposal[] | undefined) ?? (tr.docChanged && old.length ? old.map((p) => ({ ...p, from: tr.mapping.map(p.from, 1), to: Math.max(tr.mapping.map(p.from, 1), tr.mapping.map(p.to, -1)) })) : old),
          },
          props: {
            decorations: (state) => {
              const list = proposalKey.getState(state)!;
              if (!list.length) return null;
              const out: Decoration[] = [];
              for (const p of list) {
                if (p.op !== "after" && p.to > p.from) state.doc.forEach((n, at) => { if (at >= p.from && at < p.to) out.push(Decoration.node(at, at + n.nodeSize, { class: "going" })); });
                if (p.blocks.length) out.push(Decoration.widget(p.op === "after" ? p.from : p.to, () => {
                  const d = document.createElement("div");
                  d.className = "ghost"; d.contentEditable = "false";
                  for (const b of p.blocks) d.append(s.serializeNode(state.schema.nodeFromJSON(b)));
                  d.querySelectorAll<HTMLElement>("[data-field]").forEach((f) => { f.textContent = live.value(f.dataset.field!) || fieldName(f.dataset.field!); });
                  return d;
                }, { side: 1, key: `g${p.id}`, ignoreSelection: true }));
              }
              return DecorationSet.create(state.doc, out);
            },
          },
        }),
        new Plugin<{ hits: { from: number; to: number }[]; now: number }>({
          key: foundKey,
          state: {
            init: () => ({ hits: [], now: 0 }),
            apply: (tr, old) => tr.getMeta(foundKey) ?? (tr.docChanged && old.hits.length ? { ...old, hits: old.hits.map((h) => ({ from: tr.mapping.map(h.from, 1), to: tr.mapping.map(h.to, -1) })).filter((h) => h.to > h.from) } : old),
          },
          props: { decorations: (state) => { const f = foundKey.getState(state)!; return f.hits.length ? DecorationSet.create(state.doc, f.hits.map((h, i) => Decoration.inline(h.from, h.to, { class: i === f.now ? "found now" : "found" }))) : null; } },
        }),
      ];
    },
  });
  return [...parts({ field, signs, contents, picture, edit, tableView: PaperTableView }), extra, Paging.configure({ geometry: () => live.geometry, onLaid: (l) => live.onLaid(l) })];
}

/** Columns share the width of the page: their stored widths are only the proportion. */
class PaperTableView {
  node: PmNode;
  dom = document.createElement("div");
  table = document.createElement("table");
  colgroup = document.createElement("colgroup");
  contentDOM = document.createElement("tbody");
  constructor(node: PmNode) {
    this.node = node;
    this.dom.className = "tableWrapper";
    this.table.append(this.colgroup, this.contentDOM);
    this.dom.append(this.table);
    this.draw();
  }
  draw() {
    const t = this.table, a = this.node.attrs;
    for (const [k, v] of [["data-look", a.look], ["data-smart", a.smart], ["data-base", a.base]] as const) { if (v) t.setAttribute(k, v); else t.removeAttribute(k); }
    const w: number[] = [];
    this.node.firstChild?.forEach((c) => { for (let i = 0; i < c.attrs.colspan; i++) w.push(c.attrs.colwidth?.[i] ?? 0); });
    const known = w.filter(Boolean), usual = known.length ? known.reduce((x, y) => x + y, 0) / known.length : 100;
    const all = w.map((x) => x || usual), sum = all.reduce((x, y) => x + y, 0) || 1;
    while (this.colgroup.children.length > all.length) this.colgroup.lastChild!.remove();
    all.forEach((x, i) => { const c = (this.colgroup.children[i] as HTMLElement) ?? this.colgroup.appendChild(document.createElement("col")); c.style.width = `${((x / sum) * 100).toFixed(3)}%`; });
    t.style.width = ""; t.style.minWidth = "";
  }
  update(node: PmNode) {
    if (node.type !== this.node.type) return false;
    this.node = node;
    this.draw();
    return true;
  }
  ignoreMutation(m: { type: string; target: Node }) {
    return this.dom.contains(m.target) && !this.contentDOM.contains(m.target) && m.type !== "selection";
  }
}
