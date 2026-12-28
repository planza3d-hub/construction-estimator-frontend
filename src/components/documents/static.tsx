"use client";
// A paper as a small picture: the first sheet, drawn for real and scaled down.
import * as React from "react";
import { generateHTML, type JSONContent } from "@tiptap/core";
import type { Company, DocData, Signed, Slot } from "@/lib/documents/types";
import { fieldName, known, onPaper, shown } from "@/lib/documents/fields";
import { schemaParts } from "@/lib/documents/html";
import { LOOKS, pageVars, paper } from "@/lib/documents/looks";
import { cn } from "@/lib/utils";
import { address, usePath } from "./files";
import { Letterhead as LetterheadOnly, SheetBack, mm, sides } from "./frame";
import { drawContents, drawSigns } from "./live";
import { MM } from "./paging";
import "./paper.css";

type Shown = Pick<DocData, "content" | "page" | "fields">;

/** Fields become plain words. */
export function spoken(n: JSONContent, value: (key: string) => string, open: (key: string) => string): JSONContent {
  if (n.type === "field") { const k = String(n.attrs?.key); return { type: "text", text: value(k) || open(k), marks: n.marks }; }
  return n.content ? { ...n, content: n.content.map((c) => spoken(c, value, open)) } : n;
}

export function StaticText({ data, company, signs = [] }: { data: Shown; company?: Partial<Company> | null; signs?: Signed[] }) {
  const ref = React.useRef<HTMLDivElement>(null);
  const path = usePath();
  React.useEffect(() => {
    const box = ref.current;
    if (!box) return;
    const value = (k: string) => shown(k, data.fields[k] ?? "");
    let html = "";
    try { html = generateHTML(spoken({ type: "doc", content: data.content.content ?? [] }, value, (k) => `[${fieldName(k)}]`), schemaParts()); } catch { html = "<p>This page cannot be shown.</p>"; }
    // a page of its own first, so nothing in it is loaded or run
    const page = new DOMParser().parseFromString(html, "text/html");
    page.querySelectorAll("img").forEach((i) => { const src = i.getAttribute("src") ?? ""; i.removeAttribute("src"); i.dataset.of = src; });
    page.querySelectorAll("colgroup").forEach((g) => {
      const cols = [...g.children] as HTMLElement[], w = cols.map((c) => parseFloat(c.style.width) || 100), all = w.reduce((a, b) => a + b, 0);
      cols.forEach((c, i) => { c.style.cssText = `width:${(w[i] / all) * 100}%`; });
    });
    box.replaceChildren(...page.body.childNodes);
    box.querySelectorAll<HTMLImageElement>("img").forEach((i) => { void address(i.dataset.of ?? "", path).then((u) => { i.src = u; }, () => {}); });
    const slots: Slot[][] = [], heads: { pos: number; level: number; text: string; page: number }[] = [];
    const walk = (n: JSONContent) => { if (n.type === "signs") slots.push(n.attrs?.slots ?? []); if (n.type === "heading") heads.push({ pos: 0, level: n.attrs?.level ?? 1, text: (n.content ?? []).map((c) => c.text ?? "").join(""), page: 1 }); n.content?.forEach(walk); };
    walk(data.content);
    box.querySelectorAll<HTMLElement>("doc-signs").forEach((e, i) => drawSigns(e, slots[i] ?? [], { signs, company: company ?? {}, value, path }));
    box.querySelectorAll<HTMLElement>(".contents").forEach((e) => drawContents(e, heads, false));
  }, [data, company, signs, path]);
  const p = data.page;
  return <div ref={ref} className="words" data-look={p.look} data-table={LOOKS[p.look]?.table} />;
}

/** Fits the width it is given. Built only when it comes into view. */
export function Mini({ data, company, title, className, blank }: { data: Shown; company?: Company | null; title: string; className?: string; /** show the company of today */ blank?: boolean }) {
  const box = React.useRef<HTMLDivElement>(null);
  const [scale, setScale] = React.useState(0);
  const [seen, setSeen] = React.useState(false);
  const page = React.useMemo(() => ({ ...data.page, company: (blank ? company : data.page.company) ?? company ?? undefined }), [data.page, company, blank]);
  const { w, h } = paper(page);
  React.useEffect(() => {
    const e = box.current!;
    const size = new ResizeObserver(() => setScale(e.clientWidth / (w * MM)));
    const view = new IntersectionObserver((x) => { if (x.some((y) => y.isIntersecting)) { setSeen(true); view.disconnect(); } }, { rootMargin: "300px" });
    size.observe(e); view.observe(e);
    return () => { size.disconnect(); view.disconnect(); };
  }, [w]);
  const value = (k: string) => shown(k, data.fields[k] ?? "");
  return (
    <div ref={box} aria-hidden className={cn("mini relative overflow-hidden bg-white", className)} style={{ aspectRatio: `${w} / ${h}` }}>
      {seen && scale > 0 && (
        <div className="sheet pointer-events-none absolute left-0 top-0 select-none" style={{ width: mm(w), height: mm(h), transform: `scale(${scale})`, transformOrigin: "0 0", ...pageVars(page), ...sides(page) }}>
          <SheetBack page={page} nr={1} of={1} title={title} value={value} first />
          {!page.cover && (
            <div className="absolute inset-0 flex flex-col">
              <div className="invisible shrink-0"><SheetTop page={page} title={title} /></div>
              <div className="min-h-0 flex-1 overflow-hidden" style={{ padding: `5mm ${mm(page.margin.r)} 0 ${mm(page.margin.l)}`, marginBottom: "14mm" }}><StaticText data={{ ...data, page }} company={page.company} /></div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
function SheetTop({ page, title }: { page: DocData["page"]; title: string }) {
  return page.head.style === "none" ? <div style={{ height: `calc(${mm(page.margin.t)} - 5mm)` }} /> : <LetterheadOnly page={page} title={title} />;
}

/** The values a paper would have now, for a template in the gallery. */
export function sample(d: Pick<DocData, "content" | "page">, company: Company | null): Record<string, string> {
  const have = known({ company }, "other");
  return Object.fromEntries(onPaper(d).filter((k) => have[k]).map((k) => [k, have[k]]));
}
