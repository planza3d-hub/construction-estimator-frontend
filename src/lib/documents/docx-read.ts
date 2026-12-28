// Opens a Word file: text with its formatting, lists, tables, pictures. What
// has no counterpart here (text boxes, charts, tracked deletions) is left out
// and counted, so the user is told.
import type { JSONContent } from "@tiptap/core";
import { unzip } from "./zip";

const all = (e: Element | null | undefined, name: string) => (e ? [...e.children].filter((c) => c.localName === name) : []);
const one = (e: Element | null | undefined, name: string) => all(e, name)[0] ?? null;
const val = (e: Element | null | undefined, name = "val") => (e ? (e.getAttribute(`w:${name}`) ?? e.getAttributeNS("http://schemas.openxmlformats.org/wordprocessingml/2006/main", name)) : null);
const on = (e: Element | null) => !!e && !["0", "false", "none"].includes(val(e) ?? "1");
const HIGHLIGHT: Record<string, string> = { yellow: "#fff59d", green: "#b9f6ca", cyan: "#b2ebf2", magenta: "#f8bbd0", red: "#ffab91", blue: "#bbdefb", lightGray: "#e0e0e0", darkYellow: "#ffe082" };

export interface FromWord {
  content: JSONContent;
  title: string;
  /** Things that could not be taken over. */
  left: string[];
}

export async function readWord(file: File, keep: (b: Blob, name: string) => Promise<string>): Promise<FromWord> {
  let files: Map<string, Uint8Array<ArrayBuffer>>;
  try { files = await unzip(await file.arrayBuffer(), (n) => /^word\/(document|styles|numbering|_rels\/document\.xml)\.(xml|rels)$/.test(n) || /^word\/media\/.+\.(png|jpe?g)$/i.test(n)); } catch { throw new Error("This file is not a Word document (.docx). Older .doc files: open them in Word and save them as .docx first."); }
  const xml = (n: string) => { const b = files.get(n); return b ? new DOMParser().parseFromString(new TextDecoder().decode(b), "application/xml") : null; };
  const body = one(xml("word/document.xml")?.documentElement, "body");
  if (!body) throw new Error("This Word file has no text in it.");
  const styles = new Map(all(xml("word/styles.xml")?.documentElement, "style").map((s) => [val(s, "styleId") ?? "", { name: (val(one(s, "name")) ?? "").toLowerCase(), s }]));
  const rels = new Map([...(xml("word/_rels/document.xml.rels")?.documentElement.children ?? [])].map((r) => [r.getAttribute("Id") ?? "", r.getAttribute("Target") ?? ""]));
  const num = xml("word/numbering.xml")?.documentElement, abstract = new Map(all(num, "abstractNum").map((a) => [val(a, "abstractNumId"), a]));
  const lists = new Map(all(num, "num").map((n) => [val(n, "numId"), abstract.get(val(one(n, "abstractNumId")))]));
  const left = new Set<string>();
  const pictures = new Map<string, Promise<string>>();
  let heading1 = "";

  const level = (p: Element): number => {
    const id = val(one(one(p, "pPr"), "pStyle")), n = styles.get(id ?? "")?.name ?? (id ?? "").toLowerCase();
    if (n === "title") return 1;
    return Number(n.match(/^heading\s*([1-4])/)?.[1] ?? 0);
  };
  const marks = (r: Element, heading: boolean, base: Element | null): JSONContent["marks"] => {
    const get = (n: string) => one(one(r, "rPr"), n) ?? one(base, n);
    const m: NonNullable<JSONContent["marks"]> = [];
    if (on(get("b")) && !heading) m.push({ type: "bold" });
    if (on(get("i"))) m.push({ type: "italic" });
    if (get("u") && val(get("u")) !== "none") m.push({ type: "underline" });
    if (on(get("strike"))) m.push({ type: "strike" });
    const up = val(get("vertAlign"));
    if (up === "superscript" || up === "subscript") m.push({ type: up });
    const h = HIGHLIGHT[val(get("highlight")) ?? ""];
    if (h) m.push({ type: "highlight", attrs: { color: h } });
    const color = val(get("color")), size = Number(val(one(one(r, "rPr"), "sz")) ?? 0), attrs: Record<string, string> = {};
    if (color && /^[0-9a-f]{6}$/i.test(color) && color !== "000000") attrs.color = `#${color}`;
    if (size && !heading) attrs.fontSize = `${size / 2}pt`;
    if (Object.keys(attrs).length) m.push({ type: "textStyle", attrs });
    return m;
  };
  const inline = async (e: Element, heading: boolean, base: Element | null, out: JSONContent[], images: JSONContent[], link?: string): Promise<boolean> => {
    let page = false;
    for (const r of e.children) {
      if (r.localName === "hyperlink") { const to = rels.get(r.getAttribute("r:id") ?? ""); page = (await inline(r, heading, base, out, images, to && /^(https?|mailto|tel):/i.test(to) ? to : undefined)) || page; continue; }
      if (["ins", "smartTag", "sdt", "sdtContent", "fldSimple"].includes(r.localName)) { page = (await inline(r, heading, base, out, images, link)) || page; continue; }
      if (r.localName === "del") { left.add("text that was marked as deleted"); continue; }
      if (r.localName !== "r") continue;
      const m = marks(r, heading, base) ?? [];
      if (link) m.push({ type: "link", attrs: { href: link } });
      const text = (t: string) => { if (t) out.push({ type: "text", text: t, ...(m.length ? { marks: m } : {}) }); };
      for (const c of r.children) {
        if (c.localName === "t") text(c.textContent ?? "");
        else if (c.localName === "tab") text("\u2003");
        else if (c.localName === "noBreakHyphen") text("-");
        else if (c.localName === "br") { if (val(c, "type") === "page") page = true; else out.push({ type: "hardBreak" }); }
        else if (c.localName === "drawing" || c.localName === "pict") {
          const blip = [...c.getElementsByTagName("*")].find((x) => x.localName === "blip"), to = rels.get(blip?.getAttribute("r:embed") ?? ""), data = to ? files.get(`word/${to.replace(/^\/?word\//, "")}`) : null;
          if (!data) { left.add("a drawing or text box"); continue; }
          const extent = [...c.getElementsByTagName("*")].find((x) => x.localName === "extent"), cm = Number(extent?.getAttribute("cx") ?? 0) / 360000;
          const mime = /\.png$/i.test(to!) ? "image/png" : "image/jpeg";
          let p = pictures.get(to!);
          if (!p) { p = keep(new Blob([data], { type: mime }), to!.split("/").pop()!); pictures.set(to!, p); }
          try { images.push({ type: "image", attrs: { src: await p, alt: "", width: cm ? Math.min(100, Math.max(8, Math.round((cm / 17) * 100))) : 60, side: "center" } }); } catch { left.add("a picture"); }
        }
      }
    }
    return page;
  };

  type Item = { ordered: boolean; depth: number; node: JSONContent };
  const nest = (items: Item[]): JSONContent[] => {
    const out: JSONContent[] = [];
    let i = 0;
    while (i < items.length) {
      const d = items[i].depth, ordered = items[i].ordered, li: JSONContent[] = [];
      while (i < items.length && items[i].depth >= d && (items[i].depth > d || items[i].ordered === ordered)) {
        if (items[i].depth > d) { const from = i; while (i < items.length && items[i].depth > d) i++; const sub = nest(items.slice(from, i)); if (li.length) li[li.length - 1].content!.push(...sub); else li.push({ type: "listItem", content: [{ type: "paragraph" }, ...sub] }); }
        else li.push({ type: "listItem", content: [items[i++].node] });
      }
      out.push({ type: ordered ? "orderedList" : "bulletList", content: li });
    }
    return out;
  };
  const blocks = async (e: Element): Promise<JSONContent[]> => {
    const out: JSONContent[] = [];
    let items: Item[] = [];
    const flush = () => { if (items.length) { out.push(...nest(items)); items = []; } };
    for (const c of e.children) {
      if (c.localName === "sdt") { flush(); const inner = one(c, "sdtContent"); if (inner) out.push(...(await blocks(inner))); continue; }
      if (c.localName === "p") {
        const pr = one(c, "pPr"), h = level(c), style = styles.get(val(one(pr, "pStyle")) ?? "")?.s, content: JSONContent[] = [], images: JSONContent[] = [];
        const page = await inline(c, !!h, one(style, "rPr"), content, images);
        const jc = val(one(pr, "jc")) ?? val(one(one(style, "pPr"), "jc")), align = jc === "center" ? "center" : jc === "right" || jc === "end" ? "right" : jc === "both" ? "justify" : null;
        if (h === 1 && !heading1) heading1 = content.map((x) => x.text ?? "").join("").trim();
        const node: JSONContent = h ? { type: "heading", attrs: { level: h, textAlign: align }, content } : { type: "paragraph", attrs: { textAlign: align }, content };
        const np = one(pr, "numPr") ?? one(one(style, "pPr"), "numPr"), id = val(one(np, "numId")), depth = Number(val(one(np, "ilvl")) ?? 0);
        if (one(pr, "pageBreakBefore") && on(one(pr, "pageBreakBefore")) && out.length) { flush(); out.push({ type: "pageBreak" }); }
        if (np && id !== "0" && !h && content.length) {
          const lvl = all(lists.get(id), "lvl").find((l) => Number(val(l, "ilvl")) === depth);
          items.push({ depth, ordered: (val(one(lvl, "numFmt")) ?? "bullet") !== "bullet", node });
        } else {
          flush();
          if (content.length || !images.length) out.push(node);
        }
        if (images.length) { flush(); out.push(...images); }
        if (page) { flush(); out.push({ type: "pageBreak" }); }
      } else if (c.localName === "tbl") {
        flush();
        const grid = all(one(c, "tblGrid"), "gridCol").map((g) => Math.max(24, Math.round(Number(val(g, "w") ?? 1440) / 15)));
        const open = new Map<number, JSONContent>(), rows: JSONContent[] = [];
        for (const [ri, tr] of all(c, "tr").entries()) {
          let col = 0;
          const cells: JSONContent[] = [], isHead = !!one(one(tr, "trPr"), "tblHeader");
          for (const tc of all(tr, "tc")) {
            const pr = one(tc, "tcPr"), span = Number(val(one(pr, "gridSpan")) ?? 1), vm = one(pr, "vMerge"), going = !!vm && val(vm) !== "restart";
            if (going && open.has(col)) { open.get(col)!.attrs!.rowspan++; col += span; continue; }
            const fill = val(one(pr, "shd"), "fill"), inner = await blocks(tc);
            const cell: JSONContent = { type: isHead && ri === 0 ? "tableHeader" : "tableCell", attrs: { colspan: span, rowspan: 1, colwidth: grid.length >= col + span ? grid.slice(col, col + span) : null, fill: fill && /^[0-9a-f]{6}$/i.test(fill) && fill !== "FFFFFF" ? `#${fill}` : null }, content: inner.length ? inner : [{ type: "paragraph" }] };
            if (vm) open.set(col, cell); else open.delete(col);
            cells.push(cell);
            col += span;
          }
          if (cells.length) rows.push({ type: "tableRow", content: cells });
        }
        if (rows.length) out.push({ type: "table", attrs: { look: "grid" }, content: rows });
      }
    }
    flush();
    return out;
  };
  const content = await blocks(body);
  return { content: { type: "doc", content: content.length ? content : [{ type: "paragraph" }] }, title: heading1 || file.name.replace(/\.docx$/i, ""), left: [...left] };
}
