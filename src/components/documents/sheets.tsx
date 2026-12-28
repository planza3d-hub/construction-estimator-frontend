"use client";
// The paper itself: sheets behind, one text in front. Used to write, to look
// at older versions and by the customer.
import * as React from "react";
import { Editor, EditorContent } from "@tiptap/react";
import type { JSONContent } from "@tiptap/core";
import type { Page, Signed } from "@/lib/documents/types";
import { shown, sums } from "@/lib/documents/fields";
import { LOOKS, pageVars, paper } from "@/lib/documents/looks";
import { usePath } from "./files";
import { Foot, Letterhead, SheetBack, sides } from "./frame";
import { Live, paperExtensions, sumAgain } from "./live";
import { GAP, MM, repage, type Laid } from "./paging";
import "./paper.css";

export interface PaperProps {
  start: JSONContent;
  page: Page;
  title: string;
  /** As typed or known; written out nicely here. */
  fields: Record<string, string>;
  signs?: Signed[];
  edit?: boolean;
  zoom: number;
  onReady?: (e: Editor, live: Live) => void;
  onChange?: (e: Editor) => void;
  onLaid?: (l: Laid) => void;
  onSum?: (total: number | null) => void;
  onPart?: (part: "head" | "foot" | "cover") => void;
  label?: string;
}

export function Paper({ start, page, title, fields, signs, edit = false, zoom, onReady, onChange, onLaid, onSum, onPart, label = "Document" }: PaperProps) {
  const path = usePath();
  const [laid, setLaid] = React.useState<Laid>({ pages: page.cover ? 2 : 1, headings: [] });
  const [sum, setSum] = React.useState<number | null>(null);
  const [made, setMade] = React.useState<{ editor: Editor; live: Live } | null>(null);
  const calls = React.useRef({ onReady, onChange, onLaid, onSum });
  React.useEffect(() => { calls.current = { onReady, onChange, onLaid, onSum }; });

  // one editor for the life of the paper; the place around it changes
  React.useEffect(() => {
    const live = new Live();
    live.path = path;
    live.editable = edit;
    live.onLaid = (l) => { live.headings = l.headings; live.tell(); setLaid(l); calls.current.onLaid?.(l); };
    let last: number | null | undefined;
    live.onSum = (t) => {
      if (t === last) return;
      last = t;
      live.sums = sums(t);
      // not in the middle of a change of the text
      queueMicrotask(() => { live.tell(); setSum(t); calls.current.onSum?.(t); });
    };
    const editor = new Editor({
      extensions: paperExtensions(live, edit), content: start, editable: edit, enableContentCheck: false,
      editorProps: { attributes: { class: "words", spellcheck: "true", "aria-label": label, role: "textbox", "aria-multiline": "true" } },
      onUpdate: ({ editor: e }) => calls.current.onChange?.(e),
    });
    setMade({ editor, live });
    calls.current.onReady?.(editor, live);
    return () => editor.destroy();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const { w, h } = paper(page);
  const W = w * MM, H = h * MM, pitch = H + GAP;
  const box = React.useRef<HTMLDivElement>(null);
  const [g, setG] = React.useState<[number, number, number]>([0, 0, 0]);
  // how much room letterhead and foot take
  React.useLayoutEffect(() => {
    const e = box.current!;
    const look = () => setG((old) => { const n = [...e.children].map((c) => (c as HTMLElement).offsetHeight) as [number, number, number]; return n.every((v, i) => v === old[i]) ? old : n; });
    const o = new ResizeObserver(look);
    [...e.children].forEach((c) => o.observe(c));
    look();
    return () => o.disconnect();
  }, []);
  const top0 = Math.max(page.margin.t * MM, g[0] ? g[0] + 5.5 * MM : 0), topN = Math.max(page.margin.t * MM, g[1] ? g[1] + 5 * MM : 0), bottom = Math.max(page.margin.b * MM, g[2] ? g[2] + 3 * MM : 0);
  const cover = !!page.cover;

  React.useLayoutEffect(() => {
    if (!made) return;
    const { editor, live } = made;
    live.place({ w: W, h: H, left: page.margin.l * MM, right: page.margin.r * MM, top: [top0, topN], bottom, cover });
    dress(editor.view.dom, page, `${(cover ? pitch : 0) + top0}px ${page.margin.r * MM}px ${bottom}px ${page.margin.l * MM}px`, (cover ? pitch : 0) + H);
    repage(editor.view);
  }, [made, W, H, pitch, page, top0, topN, bottom, cover]);

  React.useEffect(() => {
    if (!made) return;
    made.live.know(Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, shown(k, v)])), page.company ?? {}, signs ?? []);
    if (edit) sumAgain(made.editor, made.live);
    made.live.tell();
    repage(made.editor.view);
  }, [made, fields, page.company, signs, edit]);

  const value = React.useCallback((k: string) => sums(sum)[k] ?? shown(k, fields[k] ?? ""), [fields, sum]);
  const vars = { ...pageVars(page), ...sides(page) } as React.CSSProperties;
  const all = laid.pages * pitch - GAP;
  return (
    <div className="stage relative" data-edit={edit} style={{ width: W * zoom, height: all * zoom }}>
      <div className="absolute left-0 top-0" style={{ width: W, height: all, transform: `scale(${zoom})`, transformOrigin: "0 0", ...vars }}>
        {Array.from({ length: laid.pages }, (_, i) => (
          <div key={i} data-sheet={i + 1} className="sheet shadow-[0_1px_3px_rgb(20_24_28/0.14),0_10px_34px_-8px_rgb(20_24_28/0.22)]" style={{ position: "absolute", left: 0, top: i * pitch, width: W, height: H }}>
            <SheetBack page={page} nr={i + 1} of={laid.pages} title={title} value={value} first={i === (cover ? 1 : 0)} />
          </div>
        ))}
        {made && <EditorContent editor={made.editor} className="relative" />}
        {/* letterhead, foot and cover open their settings */}
        {edit && onPart && Array.from({ length: laid.pages }, (_, i) => {
          const isCover = cover && i === 0;
          const b = "absolute left-0 rounded-sm outline-offset-[-2px] transition hover:bg-[#1f6fc4]/8 hover:outline-2 hover:outline-[#1f6fc4]/60";
          return isCover ? <button key={i} type="button" tabIndex={-1} aria-label="Change the cover" title="Change the cover" className={b} style={{ top: 0, width: W, height: H }} onClick={() => onPart("cover")} /> : (
            <React.Fragment key={i}>
              <button type="button" tabIndex={-1} aria-label="Change the letterhead" title="Change the letterhead" className={b} style={{ top: i * pitch, width: W, height: Math.max(8 * MM, (i === (cover ? 1 : 0) ? g[0] : g[1]) || 0) }} onClick={() => onPart("head")} />
              <button type="button" tabIndex={-1} aria-label="Change the foot of the page" title="Change the foot of the page" className={b} style={{ top: i * pitch + H - Math.max(8 * MM, bottom), width: W, height: Math.max(8 * MM, bottom) }} onClick={() => onPart("foot")} />
            </React.Fragment>
          );
        })}
        <div ref={box} aria-hidden className="pointer-events-none invisible absolute left-0 top-0 -z-10" style={{ width: W, fontFamily: "var(--body)" }}>
          <div style={{ display: "flow-root" }}><Letterhead page={page} title={title} /></div>
          <div style={{ display: "flow-root" }}><Letterhead page={page} title={title} later /></div>
          <div className="[&>.lf]:static"><Foot page={page} nr={88} of={88} value={value} /></div>
        </div>
      </div>
    </div>
  );
}

function dress(d: HTMLElement, page: Page, padding: string, height: number) {
  d.dataset.look = page.look;
  d.dataset.table = LOOKS[page.look].table;
  d.style.padding = padding;
  d.style.minHeight = `${height}px`;
}

/** Print exactly what is on the screen, sheet by sheet. */
export async function printPaper(stage: HTMLElement, page: Page, name: string) {
  const words = stage.querySelector<HTMLElement>(".words")!;
  const frame = words.closest<HTMLElement>('[style*="scale"]')!;
  const { w, h } = paper(page);
  const W = w * MM, H = h * MM, pitch = H + GAP;
  const box = words.getBoundingClientRect(), scale = box.width / words.offsetWidth;
  const at = (e: Element) => { const r = e.getBoundingClientRect(); return { top: (r.top - box.top) / scale, bottom: (r.bottom - box.top) / scale, left: (r.left - box.left) / scale, width: r.width / scale }; };
  const old = document.getElementById("print-sheets");
  old?.remove();
  const out = document.createElement("div");
  out.id = "print-sheets";
  const style = document.createElement("style");
  style.textContent = `@page { size: ${w}mm ${h}mm; margin: 0 } `;
  out.append(style);
  const sheets = [...stage.querySelectorAll<HTMLElement>(".sheet")];
  const pieces = [...words.children].map((e) => ({ e, ...at(e) }));
  sheets.forEach((s, i) => {
    const sheet = s.cloneNode(true) as HTMLElement;
    sheet.className = "sheet print-sheet";
    // a hair less than the paper, so rounding never makes an empty page
    sheet.style.cssText = `${frame.style.cssText};transform:none;position:relative;top:0;left:0;width:${W}px;height:${H - 0.6}px`;
    const text = document.createElement("div");
    text.className = "words";
    text.dataset.look = words.dataset.look; text.dataset.table = words.dataset.table;
    text.style.cssText = "position:absolute;inset:0";
    const from = i * pitch, to = from + H;
    for (const p of pieces) {
      if (p.bottom <= from + 1 || p.top >= to - 1 || p.e.classList.contains("gap") || p.e.classList.contains("page-break")) continue;
      const c = p.e.cloneNode(true) as HTMLElement;
      let top = p.top;
      const table = c.querySelector(":scope > table");
      if (table) {
        // only the lines on this sheet
        const was = [...p.e.querySelectorAll(":scope > table > tbody > tr")], now = [...table.querySelectorAll(":scope > tbody > tr")];
        let first = true;
        was.forEach((r, k) => { const a = at(r); if (a.bottom <= from + 1 || a.top >= to - 1 || r.classList.contains("gap-row")) now[k].remove(); else if (first) { first = false; top = a.top; } });
        if (first) continue;
      }
      c.style.position = "absolute"; c.style.margin = "0"; c.style.top = `${top - from}px`; c.style.left = `${p.left}px`; c.style.width = `${p.width}px`;
      text.append(c);
    }
    text.querySelectorAll("[contenteditable]").forEach((e) => e.removeAttribute("contenteditable"));
    text.querySelectorAll(".remark,.found,.selectedCell").forEach((e) => e.classList.remove("remark", "found", "now", "selectedCell"));
    text.querySelectorAll(".grip,.column-resize-handle,.ProseMirror-trailingBreak,.ProseMirror-gapcursor").forEach((e) => e.remove());
    text.querySelectorAll(".field").forEach((e) => { if (e.classList.contains("open")) e.textContent = "____________"; e.className = "field"; });
    sheet.append(text);
    out.append(sheet);
  });
  document.body.append(out);
  await Promise.all([...out.querySelectorAll("img")].map((i) => i.decode().catch(() => {})));
  const title = document.title;
  document.title = name.replace(/[\\/:*?"<>|]+/g, "-");
  const done = () => { out.remove(); document.title = title; };
  window.addEventListener("afterprint", done, { once: true });
  return { print: () => window.print(), done };
}
