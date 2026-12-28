// What a paper can hold: the usual text of a word processor plus fields,
// price tables, places to sign and page breaks.
import { Extension, Mark, Node, mergeAttributes, type Extensions } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { Table, TableCell, TableHeader, TableRow } from "@tiptap/extension-table";
import { TextStyleKit } from "@tiptap/extension-text-style";
import TextAlign from "@tiptap/extension-text-align";
import Highlight from "@tiptap/extension-highlight";
import Subscript from "@tiptap/extension-subscript";
import Superscript from "@tiptap/extension-superscript";
import Image from "@tiptap/extension-image";
import type { Node as PmNode } from "@tiptap/pm/model";
import type { NodeView } from "@tiptap/pm/view";
import type { Slot } from "./types";

const num = (v: string | null) => (v === null || v === "" || Number.isNaN(Number(v)) ? null : Number(v));
const data = (name: string, style?: (v: string) => string) => ({
  default: null as string | null,
  parseHTML: (e: HTMLElement) => e.getAttribute(`data-${name}`),
  renderHTML: (a: Record<string, unknown>) => (a[name] ? { [`data-${name}`]: a[name], ...(style ? { style: style(String(a[name])) } : {}) } : {}),
});

/** Space around and before a paragraph. */
const Spacing = Extension.create({
  name: "spacing",
  addGlobalAttributes: () => [{
    types: ["paragraph", "heading"],
    attributes: {
      indent: { default: 0, parseHTML: (e) => num(e.getAttribute("data-indent")) ?? 0, renderHTML: (a) => (a.indent ? { "data-indent": a.indent, style: `margin-left:${a.indent * 8}mm` } : {}) },
      before: { default: null, parseHTML: (e) => num(e.getAttribute("data-before")), renderHTML: (a) => (a.before !== null ? { "data-before": a.before, style: `padding-top:${a.before}pt` } : {}) },
      after: { default: null, parseHTML: (e) => num(e.getAttribute("data-after")), renderHTML: (a) => (a.after !== null ? { "data-after": a.after, style: `margin-bottom:${a.after}pt` } : {}) },
    },
  }],
});

export const Field = Node.create({
  name: "field",
  group: "inline",
  inline: true,
  atom: true,
  marks: "_",
  addAttributes: () => ({ key: { default: "", parseHTML: (e: HTMLElement) => e.getAttribute("data-field") ?? "", renderHTML: (a) => ({ "data-field": a.key }) } }),
  parseHTML: () => [{ tag: "span[data-field]" }],
  renderHTML: ({ node, HTMLAttributes }) => ["span", mergeAttributes(HTMLAttributes, { class: "field" }), `{{${node.attrs.key}}}`],
  renderText: ({ node }) => `{{${node.attrs.key}}}`,
});

export const PageBreak = Node.create({
  name: "pageBreak",
  group: "block",
  atom: true,
  selectable: true,
  parseHTML: () => [{ tag: "page-break" }, { tag: "div[data-page-break]" }],
  renderHTML: () => ["div", { "data-page-break": "", class: "page-break" }, ["span", {}, "New page"]],
});

export const Contents = Node.create({
  name: "contents",
  group: "block",
  atom: true,
  parseHTML: () => [{ tag: "div[data-contents]" }],
  renderHTML: () => ["div", { "data-contents": "", class: "contents" }],
});

export function readSlots(text: string): Slot[] {
  return text.split("|").map((s, i) => {
    const [who, ...label] = s.split(":");
    const w = who.trim().toLowerCase();
    return { id: `s${i + 1}`, who: (w === "company" || w === "witness" ? w : "client") as Slot["who"], label: label.join(":").trim() };
  }).filter((s) => s.label);
}
export const Signs = Node.create({
  name: "signs",
  group: "block",
  atom: true,
  draggable: true,
  addAttributes: () => ({
    slots: {
      default: [] as Slot[],
      parseHTML: (e: HTMLElement) => readSlots(e.getAttribute("data-slots") ?? ""),
      renderHTML: (a) => ({ "data-slots": (a.slots as Slot[]).map((s) => `${s.who}:${s.label}`).join("|") }),
    },
  }),
  parseHTML: () => [{ tag: "doc-signs" }],
  renderHTML: ({ HTMLAttributes }) => ["doc-signs", HTMLAttributes],
});

/** A remark between colleagues; never printed. */
export const Remarked = Mark.create({
  name: "remark",
  inclusive: false,
  excludes: "",
  addAttributes: () => ({ id: { default: null, parseHTML: (e: HTMLElement) => e.getAttribute("data-remark"), renderHTML: (a) => ({ "data-remark": a.id }) } }),
  parseHTML: () => [{ tag: "span[data-remark]" }],
  renderHTML: ({ HTMLAttributes }) => ["span", mergeAttributes(HTMLAttributes, { class: "remark" }), 0],
});

export const Picture = Image.extend({
  draggable: true,
  addAttributes() {
    return {
      src: { default: null }, alt: { default: "" },
      width: { default: 60, parseHTML: (e) => num(e.getAttribute("data-width")) ?? 60, renderHTML: (a) => ({ "data-width": a.width, style: `width:${a.width}%` }) },
      side: { ...data("side"), default: "center", renderHTML: (a) => ({ "data-side": a.side }) },
    };
  },
});

const cell = {
  role: data("role"),
  fill: data("fill", (v) => `background-color:${v}`),
  valign: data("valign", (v) => `vertical-align:${v}`),
  edge: data("edge"),
};
const PaperTable = Table.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      look: data("look"),
      smart: { default: null, parseHTML: (e: HTMLElement) => (e.hasAttribute("data-smart") ? "1" : null), renderHTML: (a: Record<string, unknown>) => (a.smart ? { "data-smart": "1" } : {}) },
      base: data("base"),
    };
  },
});
const Cell = TableCell.extend({ addAttributes() { return { ...this.parent?.(), ...cell }; } });
const Header = TableHeader.extend({ addAttributes() { return { ...this.parent?.(), ...cell }; } });
const Row = TableRow.extend({ addAttributes() { return { ...this.parent?.(), kind: data("kind"), fix: data("fix") }; } });

/** `replace`: nodes that the editor shows in its own way. */
export function parts(replace: { field?: Extensions[number]; signs?: Extensions[number]; contents?: Extensions[number]; picture?: Extensions[number]; tableView?: new (node: PmNode) => NodeView; edit?: boolean } = {}): Extensions {
  return [
    StarterKit.configure({ heading: { levels: [1, 2, 3, 4] }, code: false, codeBlock: false, link: { openOnClick: false, HTMLAttributes: { rel: "noopener noreferrer nofollow", target: "_blank" } }, dropcursor: { color: "#1f6fc4", width: 2 }, undoRedo: { depth: 300 } }),
    TextStyleKit, Highlight.configure({ multicolor: true }), Subscript, Superscript, Remarked,
    TextAlign.configure({ types: ["heading", "paragraph"], alignments: ["left", "center", "right", "justify"] }),
    Spacing,
    (replace.tableView ? PaperTable.extend({ addNodeView: () => ({ node }) => new replace.tableView!(node) }) : PaperTable).configure({ resizable: !!replace.edit, cellMinWidth: 24, lastColumnResizable: false, ...(replace.tableView ? { View: replace.tableView as never } : {}) }),
    Row, Header, Cell,
    replace.picture ?? Picture.configure({ allowBase64: false }), replace.field ?? Field, PageBreak, replace.contents ?? Contents, replace.signs ?? Signs,
  ];
}
