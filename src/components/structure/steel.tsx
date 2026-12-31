"use client";
// Concrete, steel and forms, and every bar to cut and bend.
import * as React from "react";
import { FileSpreadsheet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { safeFilename } from "@/hooks/use-export";
import { builtArea, num, totalConcrete, totalSteel } from "@/lib/structure/read";
import { barsCsv } from "@/lib/structure/report";
import { save, type Meta } from "@/lib/structure/sheet";
import type { Design } from "@/lib/structure/types";
import { cn } from "@/lib/utils";

const PARTS = { footing: "Footings", column: "Columns", beam: "Beams", slab: "Slabs", stair: "Stairs" } as const;
const SHAPE: Record<string, string> = { straight: "M2 8H34", l: "M2 3V13H34", u: "M2 3V13H34V3", crank: "M2 13H13L25 3H34", tie: "M5 12L2 6H34L31 12", link: "M8 2H28V14H8ZM8 2L13 6" };

export function Steel({ d, meta }: { d: Design; meta: Meta }) {
  const [part, setPart] = React.useState<string>("all");
  const [more, setMore] = React.useState(false);
  const steel = totalSteel(d);
  const concrete = totalConcrete(d);
  const most = Math.max(...d.steel.map((s) => s.weight));
  const bars = d.bars.filter((b) => part === "all" || b.part === part);
  const shown = more ? bars : bars.slice(0, 40);
  const vols = d.volumes.filter((v) => v.concrete > 0);
  return (
    <div className="space-y-5">
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <section className="rounded-xl border bg-card p-4">
          <h2 className="font-semibold">Quantities</h2>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full text-sm tabular-nums">
              <thead><tr className="border-b text-xs text-muted-foreground">{["Part", "Concrete m³", "Steel kg", "kg per m³", "Forms m²"].map((h, i) => <th key={h} className={cn("py-2 font-medium", i ? "text-right" : "text-left")}>{h}</th>)}</tr></thead>
              <tbody className="divide-y">{vols.map((v) => <tr key={v.part}><td className="py-2">{v.part}</td><td className="text-right">{v.concrete.toFixed(2)}</td><td className="text-right">{num(v.steel)}</td><td className="text-right">{num(v.steel / v.concrete)}</td><td className="text-right">{num(v.formwork, 1)}</td></tr>)}</tbody>
              <tfoot><tr className="border-t-2 border-foreground font-semibold"><td className="py-2">Total</td><td className="text-right">{concrete.toFixed(2)}</td><td className="text-right">{num(steel)}</td><td className="text-right">{num(steel / concrete)}</td><td className="text-right">{num(vols.reduce((s, v) => s + v.formwork, 0), 1)}</td></tr></tfoot>
            </table>
          </div>
          <p className="mt-2 text-[13px] text-muted-foreground">{num(steel / Math.max(builtArea(d), 1), 1)} kg of steel and {(concrete / Math.max(builtArea(d), 1)).toFixed(2)} m³ of concrete for each m² of slab. Without waste.</p>
        </section>
        <section className="rounded-xl border bg-card p-4">
          <h2 className="font-semibold">Steel by bar size</h2>
          <ul className="mt-3 space-y-2.5">
            {d.steel.map((s) => (
              <li key={s.dia} className="grid grid-cols-[3rem_minmax(0,1fr)_9rem] items-center gap-3 text-sm" title={`${num(s.length)} m, ${num(Math.ceil(s.length / 12))} bars of 12 m`}>
                <span className="font-medium">{s.dia} mm</span>
                <span className="h-3.5"><span className="block h-full rounded-r" style={{ width: `${(s.weight / most) * 100}%`, background: "var(--series-1)" }} /></span>
                <span className="text-right tabular-nums">{num(s.weight)} kg <span className="block text-xs text-muted-foreground">{num(Math.ceil(s.length / 12))} bars of 12 m</span></span>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <section className="rounded-xl border bg-card">
        <header className="flex flex-wrap items-center gap-3 border-b p-4">
          <div className="mr-auto"><h2 className="font-semibold">Bar bending schedule</h2><p className="text-[13px] text-muted-foreground">{num(d.bars.length)} kinds of bars. Cutting lengths to IS 2502.</p></div>
          <Select className="w-36" aria-label="Part of the building" value={part} onChange={(v) => { setPart(v ?? "all"); setMore(false); }} options={[{ value: "all", label: "All parts" }, ...Object.entries(PARTS).filter(([k]) => d.bars.some((b) => b.part === k)).map(([value, label]) => ({ value, label }))]} />
          <Button variant="outline" onClick={() => save(barsCsv(d), "text/csv;charset=utf-8", `${safeFilename(meta.project)}-bars-R${meta.revision}.csv`)}><FileSpreadsheet /> For Excel</Button>
        </header>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-[13px] tabular-nums">
            <thead><tr className="border-b text-xs text-muted-foreground">{["Bar", "Where", "Size", "Shape", "Sides mm", "Cut m", "Bars", "Weight kg"].map((h, i) => <th key={h} className={cn("px-4 py-2 font-medium", i > 4 ? "text-right" : "text-left")}>{h}</th>)}</tr></thead>
            <tbody className="divide-y">
              {shown.map((b) => (
                <tr key={b.mark + b.what}>
                  <td className="px-4 py-1.5 font-medium">{b.mark}</td><td className="px-4">{b.what}</td><td className="px-4">{b.dia} mm</td>
                  <td className="px-4"><svg width={36} height={16} aria-label={b.shape} role="img"><path d={SHAPE[b.shape] ?? SHAPE.straight} fill="none" stroke="var(--foreground)" strokeWidth={1.6} strokeLinejoin="round" /></svg></td>
                  <td className="px-4">{b.sides.length > 3 ? b.sides.slice(0, 2).join(" × ") : b.sides.join(" + ")}</td><td className="px-4 text-right">{b.length.toFixed(2)}</td><td className="px-4 text-right">{num(b.total)}</td><td className="px-4 text-right">{num(b.weight, 1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {bars.length > shown.length && <div className="border-t p-3 text-center"><Button variant="ghost" onClick={() => setMore(true)}>Show all {num(bars.length)}</Button></div>}
      </section>
    </div>
  );
}
