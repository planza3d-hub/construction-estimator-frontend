// Turns one long text into pages. The text stays one editable piece; where a
// page is full an invisible gap pushes the next line to the following sheet.
import { Extension } from "@tiptap/core";
import type { Node as PmNode } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";

export const MM = 96 / 25.4;
/** Space between two sheets on the screen, pixels. */
export const GAP = 28;

export interface Geometry {
  w: number;
  h: number;
  left: number;
  right: number;
  /** Where text starts and ends on the first sheet with text, and on the others. */
  top: [number, number];
  bottom: number;
  cover: boolean;
}
export interface Heading {
  pos: number;
  level: number;
  text: string;
  page: number;
}
export interface Laid {
  pages: number;
  headings: Heading[];
}

interface Atom {
  /** Where a gap goes that stands before this piece. */
  pos: number;
  top: number;
  bottom: number;
  keep: boolean;
  force: boolean;
  /** A paragraph that may be cut between two lines. */
  text?: { pos: number; end: number; dom: HTMLElement };
  row?: { columns: number; head: HTMLElement | null; headHeight: number };
  heading?: { level: number; text: string; pos: number };
}

const key = new PluginKey<DecorationSet>("paging");
const SUMS = new Set(["sub", "pct", "linetax", "fixed", "round", "total", "words"]);

function collect(view: EditorView, y: (e: Element, bottom?: boolean) => number): Atom[] {
  const atoms: Atom[] = [];
  let force = false;
  const visit = (node: PmNode, pos: number, before: number) => {
    const dom = view.nodeDOM(pos);
    if (!(dom instanceof HTMLElement)) return;
    if (node.type.name === "pageBreak") { force = true; return; }
    const add = (a: Omit<Atom, "force">) => { atoms.push({ ...a, force }); force = false; };
    if (node.type.name === "table") {
      const table = dom.matches("table") ? dom : dom.querySelector("table");
      if (!table) return;
      let columns = 0;
      node.firstChild?.forEach((c) => { columns += c.attrs.colspan as number; });
      const first = node.firstChild;
      let isHead = !!first && node.childCount > 1;
      first?.forEach((c) => { if (c.type.name !== "tableHeader") isHead = false; });
      let head: HTMLElement | null = null, headHeight = 0;
      node.forEach((row, offset, i) => {
        const at = pos + 1 + offset;
        const tr = view.nodeDOM(at);
        if (!(tr instanceof HTMLElement)) return;
        const top = y(tr), bottom = y(tr, true);
        if (i === 0 && isHead) { head = tr; headHeight = bottom - top; }
        const next = i + 1 < node.childCount ? node.child(i + 1) : null;
        const keep = (i === 0 && isHead) || row.attrs.kind === "section" || (!!next && SUMS.has(next.attrs.kind));
        add({ pos: i === 0 ? before : at, top, bottom, keep, row: i === 0 ? undefined : { columns, head, headHeight } });
      });
      return;
    }
    if (["bulletList", "orderedList", "listItem", "blockquote"].includes(node.type.name) && node.childCount) {
      node.forEach((child, offset, i) => visit(child, pos + 1 + offset, i === 0 ? before : pos + 1 + offset));
      return;
    }
    const heading = node.type.name === "heading" ? { level: node.attrs.level as number, text: node.textContent, pos } : undefined;
    add({ pos: before, top: y(dom), bottom: y(dom, true), keep: !!heading, heading, text: node.isTextblock && !heading ? { pos: pos + 1, end: pos + node.nodeSize - 1, dom } : undefined });
  };
  view.state.doc.forEach((node, offset) => visit(node, offset, offset));
  return atoms;
}

/** Tops of the lines of a paragraph. */
function lines(dom: HTMLElement, y0: number, scale: number): { top: number; bottom: number }[] {
  const range = document.createRange();
  range.selectNodeContents(dom);
  const out: { top: number; bottom: number }[] = [];
  for (const r of range.getClientRects()) {
    if (!r.height) continue;
    const top = (r.top - y0) / scale, bottom = (r.bottom - y0) / scale;
    const last = out[out.length - 1];
    if (last && top < last.bottom - 2) { last.bottom = Math.max(last.bottom, bottom); last.top = Math.min(last.top, top); } else out.push({ top, bottom });
  }
  return out;
}

function gap(height: number): HTMLElement {
  const d = document.createElement("div");
  d.className = "gap";
  d.contentEditable = "false";
  d.style.height = `${height}px`;
  return d;
}
function inlineGap(height: number): HTMLElement {
  const d = document.createElement("span");
  d.className = "gap gap-line";
  d.contentEditable = "false";
  d.style.height = `${height}px`;
  return d;
}
function rowGap(height: number, columns: number): HTMLElement {
  const tr = document.createElement("tr"), td = document.createElement("td");
  tr.className = "gap gap-row";
  tr.contentEditable = "false";
  td.colSpan = columns;
  td.style.height = `${height}px`;
  tr.append(td);
  return tr;
}
function headAgain(head: HTMLElement): HTMLElement {
  const tr = head.cloneNode(true) as HTMLElement;
  tr.className = "gap gap-head";
  tr.contentEditable = "false";
  tr.querySelectorAll(".column-resize-handle").forEach((e) => e.remove());
  return tr;
}

function lay(view: EditorView, g: Geometry): { set: DecorationSet; laid: Laid; sign: string } {
  const root = view.dom as HTMLElement;
  root.classList.add("measuring");
  const box = root.getBoundingClientRect();
  const scale = box.width / root.offsetWidth || 1;
  const y0 = box.top + parseFloat(getComputedStyle(root).paddingTop) * scale;
  const y = (e: Element, bottom = false) => { const r = e.getBoundingClientRect(); return ((bottom ? r.bottom : r.top) - y0) / scale; };
  const atoms = collect(view, y);
  const pitch = g.h + GAP;
  const firstPage = g.cover ? 1 : 0;
  const top = (k: number) => k * pitch + (k === firstPage ? g.top[0] : g.top[1]);
  const end = (k: number) => k * pitch + g.h - g.bottom;
  const decorations: Decoration[] = [], sign: string[] = [];
  const headings: Heading[] = [];
  const shiftAt: number[] = [], pageAt: number[] = [], opens: boolean[] = [];
  const undo: number[] = []; // number of decorations before each atom
  let k = firstPage, shift = top(firstPage);
  const put = (d: Decoration, s: string) => { decorations.push(d); sign.push(s); };
  /** Move atom i to the top of the next sheet. */
  const breakAt = (i: number) => {
    const a = atoms[i];
    k++;
    let add = top(k) - (a.top + shift);
    if (a.row) {
      const again = a.row.head;
      put(Decoration.widget(a.pos, () => rowGap(add, a.row!.columns), { side: -2, key: `r${a.pos}-${Math.round(add)}`, ignoreSelection: true }), `r${a.pos}:${add.toFixed(1)}`);
      if (again) {
        put(Decoration.widget(a.pos, () => headAgain(again), { side: -1, key: `h${a.pos}-${again.textContent}`, ignoreSelection: true }), `h${a.pos}${again.textContent}`);
        add += a.row.headHeight;
      }
    } else put(Decoration.widget(a.pos, () => gap(add), { side: -1, key: `b${a.pos}-${Math.round(add)}`, ignoreSelection: true }), `b${a.pos}:${add.toFixed(1)}`);
    shift += add;
    opens[i] = true;
  };
  for (let i = 0; i < atoms.length; i++) {
    const a = atoms[i];
    if (!opens[i]) { shiftAt[i] = shift; pageAt[i] = k; undo[i] = decorations.length; if (a.force) breakAt(i); }
    const room = end(k) + 0.6;
    if (a.bottom + shift > room) {
      const atTop = opens[i] || i === 0;
      const ls = a.text ? lines(a.text.dom, y0, scale) : [];
      let fit = ls.filter((l) => l.bottom + shift <= room).length;
      // never one line alone on either side
      if (fit > 0 && ls.length - fit < 2) fit = ls.length - 2;
      if (a.text && ls.length > 3 && fit >= 2) {
        // cut the paragraph, more than once when it is very long
        let from = fit;
        while (from < ls.length) {
          const l = ls[from];
          let lo = a.text.pos, hi = a.text.end;
          while (lo < hi) { const mid = (lo + hi) >> 1; if ((view.coordsAtPos(mid, 1).top - y0) / scale >= l.top - 1.5) hi = mid; else lo = mid + 1; }
          k++;
          const add = top(k) - (l.top + shift), pos = lo;
          put(Decoration.widget(pos, () => inlineGap(add), { side: -1, key: `l${pos}-${Math.round(add)}`, ignoreSelection: true }), `l${pos}:${add.toFixed(1)}`);
          shift += add;
          const more = ls.findIndex((x, n) => n > from && x.bottom + shift > end(k) + 0.6);
          if (more < 0) break;
          from = more;
        }
      } else if (!atTop) {
        // a heading or a table head never stays behind alone
        let j = i;
        while (j > 0 && atoms[j - 1].keep && !opens[j] && pageAt[j] === k && !(j - 1 === 0) && !opens[j - 1]) j--;
        if (j > 0 && opens[j]) j = i;
        shift = shiftAt[j]; k = pageAt[j];
        decorations.length = undo[j]; sign.length = undo[j];
        while (headings.length && headings[headings.length - 1].pos >= atoms[j].pos) headings.pop();
        breakAt(j);
        i = j - 1;
        continue;
      } else {
        // taller than a sheet: it runs on, and what follows starts below it
        while (a.bottom + shift > end(k) + 0.6 && k < 2000) k++;
      }
    }
    if (a.heading) headings.push({ ...a.heading, page: k + 1 });
  }
  root.classList.remove("measuring");
  return { set: DecorationSet.create(view.state.doc, decorations), laid: { pages: k + 1, headings }, sign: sign.join("|") };
}

export interface PagingOptions {
  geometry: () => Geometry | null;
  onLaid: (l: Laid) => void;
}
export const Paging = Extension.create<PagingOptions>({
  name: "paging",
  addOptions: () => ({ geometry: () => null, onLaid: () => {} }),
  addProseMirrorPlugins() {
    const o = this.options;
    return [
      new Plugin<DecorationSet>({
        key,
        state: {
          init: () => DecorationSet.empty,
          apply: (tr, old) => (tr.getMeta(key) as DecorationSet | undefined) ?? (tr.docChanged ? old.map(tr.mapping, tr.doc) : old),
        },
        props: { decorations: (s) => key.getState(s) },
        view: (view) => {
          let frame = 0, last = "", gone = false, said = "";
          const now = () => {
            frame = 0;
            const g = o.geometry();
            if (gone || !g || !view.dom.isConnected || view.composing) { if (view.composing) frame = requestAnimationFrame(now); return; }
            const r = lay(view, g);
            if (r.sign !== last || key.getState(view.state)!.find().length !== (r.sign ? r.sign.split("|").length : 0)) {
              last = r.sign;
              view.dispatch(view.state.tr.setMeta(key, r.set).setMeta("addToHistory", false));
            }
            const say = JSON.stringify(r.laid);
            if (say !== said) { said = say; o.onLaid(r.laid); }
          };
          const later = () => { if (!frame) frame = requestAnimationFrame(now); };
          view.dom.addEventListener("repage", later);
          // pictures and fonts arrive later and change the heights
          view.dom.addEventListener("load", later, true);
          document.fonts?.ready.then(later);
          later();
          return {
            update: (v, prev) => { if (!v.state.doc.eq(prev.doc)) later(); },
            destroy: () => { gone = true; cancelAnimationFrame(frame); view.dom.removeEventListener("repage", later); view.dom.removeEventListener("load", later, true); },
          };
        },
      }),
    ];
  },
});
export const repage = (view: EditorView) => view.dom.dispatchEvent(new Event("repage"));
