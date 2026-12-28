// Between the small HTML that templates and Claude write, and the paper as it
// is stored. The schema of the editor drops everything it does not know.
import { generateHTML, generateJSON, type Extensions, type JSONContent } from "@tiptap/core";
import { parts } from "./schema";
import { ROLES, workPaper, type Role } from "./smart";

let kit: Extensions | null = null;
export const schemaParts = () => (kit ??= parts());

function clean(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/\{\{\s*([a-z]+\.[a-z0-9_]+)\s*\}\}/g, (all, key: string, at: number, whole: string) => {
      // inside a tag it stays as it is (labels of places to sign)
      const open = whole.lastIndexOf("<", at), close = whole.lastIndexOf(">", at);
      return open > close ? `{{${key}}}` : `<span data-field="${key}"></span>`;
    })
    .replace(/data-align="(center|right|justify)"/g, 'style="text-align:$1"');
}

/** Columns without a width get a sensible one from what they hold. */
function widths(n: JSONContent) {
  if (n.type === "table" && n.content?.length) {
    const first = n.content[0].content ?? [];
    const roles = first.map((c) => c.attrs?.role as Role | null);
    const facts = n.attrs?.look === "facts";
    if (n.attrs?.smart || facts) {
      const by = facts ? [150, 420] : roles.map((r) => ROLES[r ?? "text"]?.width ?? 100);
      for (const row of n.content) {
        let col = 0;
        for (const c of row.content ?? []) {
          const span = Number(c.attrs?.colspan ?? 1);
          if (c.attrs && !c.attrs.colwidth) c.attrs.colwidth = Array.from({ length: span }, (_, k) => by[col + k] ?? 100);
          col += span;
        }
      }
    }
  }
  n.content?.forEach(widths);
}
const RIGHT = new Set(["qty", "rate", "disc", "gst", "amount", "share", "add", "nos", "len", "wid", "high"]);
/** Figures stand on the right, as in every account book. */
function align(n: JSONContent) {
  if (n.type === "table" && n.attrs?.smart) {
    const roles = (n.content?.[0]?.content ?? []).map((c) => c.attrs?.role as string | null);
    for (const [i, row] of (n.content ?? []).entries()) {
      let col = 0;
      const kind = row.attrs?.kind as string | null;
      const cells = row.content ?? [];
      cells.forEach((c, k) => {
        const role = roles[col];
        const figure = kind && kind !== "item" && kind !== "section" ? kind !== "words" && (k === cells.length - 1 || cells.length === 2 || (k > 0 && role === "add")) : RIGHT.has(role ?? "");
        const centre = (role === "sr" || role === "unit") && (i === 0 || kind === "item");
        for (const p of c.content ?? []) if (p.type === "paragraph" && (figure || centre) && !p.attrs?.textAlign) p.attrs = { ...p.attrs, textAlign: figure ? "right" : "center" };
        col += Number(c.attrs?.colspan ?? 1);
      });
    }
  }
  n.content?.forEach(align);
}

export function toPaper(html: string): JSONContent {
  const doc = generateJSON(clean(html), schemaParts()) as JSONContent;
  widths(doc);
  align(doc);
  workPaper(doc);
  return doc;
}
/** One or more blocks for the place of another one. */
export const toBlocks = (html: string): JSONContent[] => (toPaper(html).content ?? []).filter((n, i, all) => !(all.length > 1 && i === all.length - 1 && n.type === "paragraph" && !n.content));

const DROP = /^(colspan|rowspan|data-(look|smart|base|role|kind|slots|field|contents|page-break|n|indent|side|fill|fix))$/;
/** The paper in the small HTML, short enough to send to Claude. `number`: with data-n on each block. */
export function toHtml(doc: JSONContent, number = false): string {
  const box = document.createElement("div");
  // a page that is not shown: pictures are not loaded from it
  const page = new DOMParser().parseFromString(generateHTML({ type: "doc", content: doc.content ?? [] }, schemaParts()), "text/html");
  box.append(...page.body.childNodes);
  [...box.children].forEach((e, i) => { if (number) e.setAttribute("data-n", String(i + 1)); });
  box.querySelectorAll("colgroup").forEach((e) => e.remove());
  box.querySelectorAll("tbody").forEach((e) => e.replaceWith(...e.childNodes));
  box.querySelectorAll("[data-page-break]").forEach((e) => { const p = page.createElement("page-break"); const n = e.getAttribute("data-n"); if (n) p.setAttribute("data-n", n); e.replaceWith(p); });
  box.querySelectorAll("[data-remark]").forEach((e) => e.replaceWith(...e.childNodes));
  box.querySelectorAll<HTMLElement>("*").forEach((e) => {
    const side = e.style.textAlign, smart = e.closest("table[data-smart]");
    for (const a of [...e.attributes]) if (!DROP.test(a.name) || ((a.name === "colspan" || a.name === "rowspan") && a.value === "1")) e.removeAttribute(a.name);
    if ((side === "center" || side === "right") && !smart) e.setAttribute("data-align", side);
  });
  box.querySelectorAll("td > p:only-child, th > p:only-child").forEach((p) => { if (!p.attributes.length) p.replaceWith(...p.childNodes); });
  box.querySelectorAll("span:not([data-field])").forEach((e) => e.replaceWith(...e.childNodes));
  return box.innerHTML.replace(/<span data-field="([^"]+)">[^<]*<\/span>/g, "{{$1}}").replace(/data-smart=""/g, 'data-smart="1"');
}

/** What Claude has written so far, closed so that it can be shown. */
export function partial(text: string): { title: string; html: string; ask: string[]; problem: string } {
  const get = (name: string) => text.match(new RegExp(`<!--\\s*${name}:\\s*([\\s\\S]*?)-->`))?.[1].trim() ?? "";
  let html = text.replace(/^\s*```(?:html)?/, "").replace(/```\s*$/, "").replace(/<!--[\s\S]*?-->/g, "").replace(/<!--[\s\S]*$/, "").replace(/<[^>]*$/, "").replace(/\{\{[^}]*\}?$/, "");
  const first = html.indexOf("<");
  if (first > 0) html = html.slice(first);
  return { title: get("title"), html, ask: get("ask").split("|").map((s) => s.trim()).filter(Boolean), problem: get("problem") };
}
