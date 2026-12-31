"use client";
// The drawing set as it prints, and the files an office takes.
import * as React from "react";
import { ChevronLeft, ChevronRight, Download, FileCode2, Maximize, Printer, ZoomIn, ZoomOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { attempt } from "@/components/structure/sheets";
import { safeFilename } from "@/hooks/use-export";
import { viewsToDxf } from "@/lib/permit/dxf";
import { edcr, edcrGaps } from "@/lib/permit/edcr";
import { predcr } from "@/lib/permit/predcr";
import { printSet, sheetsOf, toSvg, views, type Meta } from "@/lib/permit/sheets";
import type { Facts, Setup } from "@/lib/permit/types";
import { save } from "@/lib/structure/sheet";
import { cn } from "@/lib/utils";
import type { ChangeSetup } from "@/hooks/permit";

export const fileName = (m: Meta) => `${safeFilename(m.project)}-approval${m.revision ? `-P${m.revision}` : "-draft"}`;
export const cadFile = (f: Facts, s: Setup, m: Meta) => {
  const v = views(f, s);
  save(viewsToDxf([...v.drawings, ...v.tables]), "application/dxf", `${fileName(m)}.dxf`);
};
export const edcrFile = (f: Facts, s: Setup, m: Meta) => save(edcr(f, s), "application/dxf", `${fileName(m)}-eDCR.dxf`);
export const predcrFile = (f: Facts, s: Setup, m: Meta) => save(predcr(f, s), "application/dxf", `${fileName(m)}-PreDCR.dxf`);

export function Drawings({ f, s, meta, may, change }: { f: Facts; s: Setup; meta: Meta; may: boolean; change: ChangeSetup }) {
  const sheets = React.useMemo(() => sheetsOf(f, s), [f, s]);
  const [no, setNo] = React.useState(0);
  const [zoom, setZoom] = React.useState(1);
  const box = React.useRef<HTMLDivElement>(null);
  const at = Math.min(no, sheets.length - 1);
  const q = sheets[at];
  const html = React.useMemo(() => toSvg(q, f, s, meta, sheets.length), [q, f, s, meta, sheets.length]);
  const go = (n: number) => {
    setNo(Math.max(0, Math.min(sheets.length - 1, n)));
    box.current?.scrollTo({ top: 0, left: 0 });
  };
  const grab = React.useRef<{ x: number; y: number; l: number; t: number } | null>(null);
  const zoomTo = (z: number) => {
    const el = box.current;
    const n = Math.max(1, Math.min(8, z));
    // keep the middle where it is
    const [cx, cy] = el ? [(el.scrollLeft + el.clientWidth / 2) / el.scrollWidth, (el.scrollTop + el.clientHeight / 2) / el.scrollHeight] : [0.5, 0.5];
    setZoom(n);
    requestAnimationFrame(() => el?.scrollTo(cx * el.scrollWidth - el.clientWidth / 2, cy * el.scrollHeight - el.clientHeight / 2));
  };
  const gaps = edcrGaps(f, s);
  const format = s.format ?? f.place.format;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[250px_minmax(0,1fr)]">
      <div className="order-2 space-y-4 lg:order-1">
        <nav aria-label="Sheets" className="hidden rounded-xl border bg-card p-2 lg:block">
          {sheets.map((x, i) => (
            <button key={x.no} aria-current={i === at || undefined} onClick={() => go(i)} className={cn("flex w-full items-baseline gap-2.5 rounded-md px-2 py-1.5 text-left text-[13px] transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", i === at && "bg-primary-soft font-medium")}>
              <span className="shrink-0 text-xs tabular-nums opacity-70">{x.no}</span>
              <span className="min-w-0">{x.title}</span>
            </button>
          ))}
        </nav>
        <fieldset disabled={!may} className="space-y-3 rounded-xl border bg-card p-4">
          <Field label="Paper"><Select aria-label="Paper" value={s.paper || null} onChange={(v) => { setNo(0); change({ paper: v ?? "" }); }} allowNone noneLabel="Smallest that takes all" options={["A0", "A1", "A2", "A3"].map((v) => ({ value: v, label: v }))} /></Field>
          <Field label="Scale of the plans" hint={s.scale ? undefined : "1:50 up to 250 m² of plot, then 1:100, as the model bye-laws ask"}><Select aria-label="Scale of the plans" value={s.scale ? String(s.scale) : null} onChange={(v) => change({ scale: v ? Number(v) : null })} allowNone noneLabel="By the size of the plot" options={[50, 100, 200].map((v) => ({ value: String(v), label: `1:${v}` }))} /></Field>
          <label className="flex items-center gap-2.5 text-[13px]"><Checkbox checked={s.red} onCheckedChange={(v) => change({ red: v === true })} /> New walls in red</label>
        </fieldset>
        <section className="rounded-xl border bg-card p-4">
          <h2 className="text-sm font-semibold">Files for the portal</h2>
          <p className="mt-1 text-xs text-muted-foreground">{f.place.name}: {f.place.format_note}</p>
          <div className="mt-3 space-y-3">
            <PortalFile title="eDCR file" text="One DXF in metres on fixed layers, for portals with OBPS." main={format === "edcr"} onSave={() => attempt(() => edcrFile(f, s, meta))}>
              {gaps.length > 0 && <div className="mt-1.5 text-xs text-warning-soft-foreground"><span className="font-medium">The portal will refuse it without:</span><ul className="mt-1 list-disc pl-4">{gaps.map((g) => <li key={g}>{g}</li>)}</ul></div>}
            </PortalFile>
            <PortalFile title="PreDCR file" text="The PreDCR layers for AutoDCR in Mumbai and Maharashtra. The architect finishes it inside PreDCR." main={format === "predcr"} onSave={() => attempt(() => predcrFile(f, s, meta))} />
          </div>
        </section>
      </div>
      <div className="order-1 min-w-0 lg:order-2">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <Select className="lg:hidden" aria-label="Sheet" value={String(at)} onChange={(v) => go(Number(v))} options={sheets.map((x, i) => ({ value: String(i), label: `${x.no} ${x.title}` }))} />
          <div className="flex items-center gap-1">
            <Button variant="outline" size="icon-sm" aria-label="Sheet before" disabled={at === 0} onClick={() => go(at - 1)}><ChevronLeft /></Button>
            <Button variant="outline" size="icon-sm" aria-label="Next sheet" disabled={at === sheets.length - 1} onClick={() => go(at + 1)}><ChevronRight /></Button>
            <span className="mx-2 text-[13px] tabular-nums text-muted-foreground">{at + 1} of {sheets.length}, {q.paper}</span>
            <Button variant="outline" size="icon-sm" aria-label="Smaller" disabled={zoom <= 1} onClick={() => zoomTo(zoom / 1.5)}><ZoomOut /></Button>
            <Button variant="outline" size="icon-sm" aria-label="Whole sheet" disabled={zoom === 1} onClick={() => setZoom(1)}><Maximize /></Button>
            <Button variant="outline" size="icon-sm" aria-label="Larger" disabled={zoom >= 8} onClick={() => zoomTo(zoom * 1.5)}><ZoomIn /></Button>
          </div>
          <div className="ml-auto flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => attempt(() => cadFile(f, s, meta))}><Download /> CAD drawings</Button>
            <Button size="sm" onClick={() => attempt(() => printSet(sheets, sheets, f, s, meta))}><Printer /> Print or save PDF</Button>
          </div>
        </div>
        <div
          ref={box}
          tabIndex={0}
          role="region"
          aria-label={`Sheet ${q.no}, ${q.title}. Arrow keys turn the sheets.`}
          className={cn("overflow-auto rounded-xl border bg-[#d9d8d2] p-3 outline-none focus-visible:ring-2 focus-visible:ring-ring dark:bg-[#0c0f10] sm:p-5", zoom > 1 && "cursor-grab active:cursor-grabbing")}
          style={{ maxHeight: "calc(100dvh - 7rem)" }}
          onDoubleClick={() => (zoom === 1 ? zoomTo(3) : setZoom(1))}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight" || e.key === "PageDown") e.preventDefault(), go(at + 1);
            else if (e.key === "ArrowLeft" || e.key === "PageUp") e.preventDefault(), go(at - 1);
          }}
          onPointerDown={(e) => {
            if (zoom === 1 || e.pointerType !== "mouse" || !box.current) return;
            grab.current = { x: e.clientX, y: e.clientY, l: box.current.scrollLeft, t: box.current.scrollTop };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            const g = grab.current;
            if (g && box.current) box.current.scrollTo(g.l - (e.clientX - g.x), g.t - (e.clientY - g.y));
          }}
          onPointerUp={() => (grab.current = null)}
        >
          {/* our own drawing code; every word in it is escaped */}
          <div className="mx-auto bg-white shadow-[0_6px_30px_rgb(0_0_0/0.18)] [&_svg]:block [&_svg]:w-full" style={{ width: `${zoom * 100}%` }} dangerouslySetInnerHTML={{ __html: html }} />
        </div>
        <p className="mt-2 text-xs text-muted-foreground">The PDF keeps the scale only when it is printed at 100 % on {q.paper} paper.</p>
      </div>
    </div>
  );
}

function PortalFile({ title, text, main, onSave, children }: { title: string; text: string; main: boolean; onSave: () => void; children?: React.ReactNode }) {
  return (
    <div className={cn("rounded-lg border p-3", main && "border-primary/50 bg-primary-soft/30")}>
      <p className="flex items-center gap-2 text-sm font-medium"><FileCode2 className="size-4 shrink-0 text-muted-foreground" /> {title}</p>
      <p className="mt-0.5 text-xs text-muted-foreground">{text}</p>
      {children}
      <Button size="xs" variant={main ? "default" : "outline"} className="mt-2.5" onClick={onSave}><Download /> Save the file</Button>
    </div>
  );
}
