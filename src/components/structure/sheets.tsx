"use client";
// The drawing set: looks as it prints. Paper, PDF and CAD come from one source.
import * as React from "react";
import { ChevronLeft, ChevronRight, Download, FileText, Maximize, Printer, ZoomIn, ZoomOut } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { errorMessage } from "@/lib/api";
import { printReport } from "@/lib/structure/report";
import { printSheets, save, toDxf, toSvg, type Meta, type Sheet } from "@/lib/structure/sheet";
import type { Design } from "@/lib/structure/types";
import { safeFilename } from "@/hooks/use-export";
import { cn } from "@/lib/utils";

export const attempt = (f: () => void) => {
  try {
    f();
  } catch (e) {
    toast.error("That didn’t work", { description: errorMessage(e) });
  }
};

export function Drawings({ d, sheets, meta }: { d: Design; sheets: Sheet[]; meta: Meta }) {
  const [no, setNo] = React.useState(0);
  const [zoom, setZoom] = React.useState(1);
  const box = React.useRef<HTMLDivElement>(null);
  const at = Math.min(no, sheets.length - 1);
  const s = sheets[at];
  const html = React.useMemo(() => toSvg(s, meta, sheets.length, at), [s, meta, sheets.length, at]);
  const go = (n: number) => {
    setNo(Math.max(0, Math.min(sheets.length - 1, n)));
    box.current?.scrollTo({ top: 0, left: 0 });
  };
  const groups = [...new Set(sheets.map((q) => q.group))];
  const file = `${safeFilename(meta.project)}-structure-R${meta.revision}`;
  // drag to move the paper
  const grab = React.useRef<{ x: number; y: number; l: number; t: number } | null>(null);
  return (
    <div className="grid gap-4 lg:grid-cols-[250px_minmax(0,1fr)]">
      <nav aria-label="Sheets" className="hidden max-h-[calc(100dvh-9rem)] overflow-y-auto rounded-xl border bg-card p-2 lg:block">
        {groups.map((g) => (
          <div key={g} className="mb-2">
            <p className="px-2 pb-1 pt-2 text-xs font-medium text-muted-foreground">{g}</p>
            {sheets.map((q, i) =>
              q.group !== g ? null : (
                <button key={q.no} aria-current={i === at || undefined} onClick={() => go(i)} className={cn("flex w-full items-baseline gap-2.5 rounded-md px-2 py-1.5 text-left text-[13px] transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", i === at && "bg-foreground text-background hover:bg-foreground")}>
                  <span className="shrink-0 text-xs tabular-nums opacity-70">{q.no}</span>
                  <span className="min-w-0 truncate">{q.title}</span>
                </button>
              ),
            )}
          </div>
        ))}
      </nav>
      <div className="min-w-0">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <Select className="lg:hidden" aria-label="Sheet" value={String(at)} onChange={(v) => go(Number(v))} options={sheets.map((q, i) => ({ value: String(i), label: `${q.no} ${q.title}` }))} />
          <div className="flex items-center gap-1">
            <Button variant="outline" size="icon-sm" aria-label="Sheet before" disabled={at === 0} onClick={() => go(at - 1)}><ChevronLeft /></Button>
            <Button variant="outline" size="icon-sm" aria-label="Next sheet" disabled={at === sheets.length - 1} onClick={() => go(at + 1)}><ChevronRight /></Button>
            <span className="mx-2 text-[13px] tabular-nums text-muted-foreground">{at + 1} of {sheets.length}</span>
            <Button variant="outline" size="icon-sm" aria-label="Smaller" disabled={zoom <= 1} onClick={() => setZoom((z) => Math.max(1, z / 1.4))}><ZoomOut /></Button>
            <Button variant="outline" size="icon-sm" aria-label="Whole sheet" disabled={zoom === 1} onClick={() => setZoom(1)}><Maximize /></Button>
            <Button variant="outline" size="icon-sm" aria-label="Larger" disabled={zoom >= 5} onClick={() => setZoom((z) => Math.min(5, z * 1.4))}><ZoomIn /></Button>
          </div>
          <div className="ml-auto flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => attempt(() => printReport(d, meta))}><FileText /> Calculations</Button>
            <Button variant="outline" size="sm" onClick={() => attempt(() => save(toDxf([s], sheets, meta), "application/dxf", `${file}-${s.no}.dxf`))}><Download /> CAD, this sheet</Button>
            <Button variant="outline" size="sm" onClick={() => attempt(() => save(toDxf(sheets, sheets, meta), "application/dxf", `${file}.dxf`))}><Download /> CAD, all</Button>
            <Button size="sm" onClick={() => attempt(() => printSheets(sheets, sheets, meta))}><Printer /> Print or save PDF</Button>
          </div>
        </div>
        <div
          ref={box}
          tabIndex={0}
          aria-label={`${s.no} ${s.title}. Arrow keys turn the sheets.`}
          className={cn("overflow-auto rounded-xl border bg-[#d9d8d2] p-3 outline-none focus-visible:ring-2 focus-visible:ring-ring dark:bg-[#0c0f10] sm:p-5", zoom > 1 && "cursor-grab active:cursor-grabbing")}
          style={{ maxHeight: "calc(100dvh - 9rem)" }}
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
          <div className="mx-auto bg-white shadow-[0_6px_30px_rgb(0_0_0/0.18)] [&_svg]:block [&_svg]:w-full" style={{ width: `${zoom * 100}%`, maxWidth: zoom === 1 ? "calc((100dvh - 12rem) * 1.414)" : undefined }} dangerouslySetInnerHTML={{ __html: html }} />
        </div>
      </div>
    </div>
  );
}
