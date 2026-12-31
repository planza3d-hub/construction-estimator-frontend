"use client";
// What one member is, how much of its strength it uses and why.
import * as React from "react";
import { ArrowLeft, Check as Tick, CircleAlert, Eye, Info, OctagonAlert, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { beamSection, columnSection } from "@/lib/structure/drawings";
import { columnFloors, find, members, num, passes, pickOf } from "@/lib/structure/read";
import { steelOf } from "@/lib/structure/report";
import { Pen, sketch } from "@/lib/structure/sheet";
import type { Beam, Check, ColumnStorey, Design, P, Pick } from "@/lib/structure/types";
import { cn } from "@/lib/utils";
import { FixedSizes, SizeEditor, type Change } from "./change";

const pct = (v: number) => `${Math.round(v * 100)} %`;

export function Inspector({ d, pick, onPick, change }: { d: Design; pick: Pick | null; onPick: (p: Pick | null) => void; change?: Change | null }) {
  const f = pick && find(d, pick);
  return (
    <div className="flex min-h-0 flex-1 flex-col bg-card" data-inspector>
      {f ? <Member key={`${f.pick.kind}${f.pick.id}${f.pick.floor}`} d={d} f={f} onPick={onPick} change={change} /> : <Overview d={d} onPick={onPick} change={change} />}
    </div>
  );
}

// ---------------------------------------------------------------- nothing picked

const REMARK = { stop: { Icon: OctagonAlert, cls: "text-danger" }, look: { Icon: Eye, cls: "text-warning" }, note: { Icon: Info, cls: "text-muted-foreground" } } as const;

function Overview({ d, onPick, change }: { d: Design; onPick: (p: Pick) => void; change?: Change | null }) {
  const list = React.useMemo(() => {
    const seen = new Set<string>();
    return members(d).sort((a, b) => Number(a.ok) - Number(b.ok) || b.used - a.used).filter((m) => {
      const k = `${m.title}${m.pick.kind === "column" ? m.pick.id : ""}`;
      return !seen.has(k) && !!seen.add(k);
    }).slice(0, 10);
  }, [d]);
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      {change && <FixedSizes c={change} onPick={onPick} />}
      <section className="border-b p-4">
        <h2 className="text-sm font-semibold">What needs your eye</h2>
        <ul className="mt-2 space-y-1">
          {d.remarks.map((r, i) => {
            const { Icon, cls } = REMARK[r.weight];
            const p = pickOf(d, r);
            const body = <><Icon className={cn("mt-0.5 size-4 shrink-0", cls)} aria-label={{ stop: "Solve", look: "Look at", note: "Note" }[r.weight]} /><span>{r.text}</span></>;
            return <li key={i}>{p ? <button className="-mx-2 flex w-[calc(100%+1rem)] gap-2.5 rounded-lg p-2 text-left text-[13px] leading-snug transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={() => onPick(p)}>{body}</button> : <div className="flex gap-2.5 py-2 text-[13px] leading-snug">{body}</div>}</li>;
          })}
          {!d.remarks.length && <li className="flex gap-2.5 py-2 text-[13px]"><Tick className="mt-0.5 size-4 text-success" /> Nothing special.</li>}
        </ul>
      </section>
      <section className="p-4">
        <h2 className="text-sm font-semibold">Hardest working members</h2>
        <p className="mt-0.5 text-xs text-muted-foreground">Pick one here or in the model to see its checks.</p>
        <ul className="mt-2">
          {list.map((m) => (
            <li key={`${m.pick.kind}${m.pick.id}${m.pick.floor}`}>
              <button className="-mx-2 grid w-[calc(100%+1rem)] grid-cols-[1fr_auto] items-center gap-x-3 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={() => onPick(m.pick)}>
                <span className="min-w-0"><span className="text-[13px] font-medium">{m.title}</span> <span className="text-xs text-muted-foreground">{m.where.split(" · ")[m.pick.kind === "column" ? 1 : 0]}</span></span>
                <span className="text-[13px] font-semibold tabular-nums">{m.ok ? pct(m.used) : <span className="inline-flex items-center gap-1 text-danger"><CircleAlert className="size-3.5" />{pct(m.used)}</span>}</span>
                <Bar used={m.used} ok={m.ok} className="col-span-2" />
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function Bar({ used, ok, className }: { used: number; ok: boolean; className?: string }) {
  return (
    <span className={cn("mt-1 block h-1 overflow-hidden rounded-full bg-muted", className)} aria-hidden>
      <span className="block h-full rounded-full" style={{ width: `${Math.min(used, 1) * 100}%`, background: ok ? "var(--series-1)" : "var(--danger)" }} />
    </span>
  );
}

// ---------------------------------------------------------------- one member

function Member({ d, f, onPick, change }: { d: Design; f: NonNullable<ReturnType<typeof find>>; onPick: (p: Pick | null) => void; change?: Change | null }) {
  const p = f.pick;
  const beam = p.kind === "beam" ? d.beams.find((b) => b.id === p.id) : undefined;
  const column = p.kind === "column" ? d.columns.find((c) => c.id === p.id) : undefined;
  const storey = column?.storeys.find((s) => s.floor === p.floor);
  const strength = f.checks.filter((c) => !c.detail);
  const rules = f.checks.filter((c) => c.detail);
  return (
    <>
      <header className="flex items-start gap-2 border-b p-4">
        <Button variant="ghost" size="icon-xs" aria-label="Back to the overview" onClick={() => onPick(null)}><ArrowLeft /></Button>
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-lg font-semibold leading-tight">{f.title}</h2>
          <p className="text-[13px] text-muted-foreground">{f.where}</p>
        </div>
        <div className="text-right">
          <p className={cn("font-display text-2xl font-semibold leading-none tabular-nums", !f.ok && "text-danger")}>{pct(f.used)}</p>
          <p className="mt-1 text-[11px] text-muted-foreground">of its strength</p>
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="space-y-4 p-4">
          <p className="text-sm font-medium">{f.size}</p>
          {change && <SizeEditor c={change} pick={p} />}
          {column && column.storeys.length > 1 && (
            <div className="flex flex-wrap gap-1" role="group" aria-label="Storey">
              {[...column.storeys].reverse().map((s) => <button key={s.floor} aria-pressed={s.floor === p.floor} onClick={() => onPick({ ...p, floor: s.floor })} className="rounded-md border px-2 py-1 text-xs transition-colors hover:bg-accent aria-pressed:border-foreground aria-pressed:bg-foreground aria-pressed:text-background">{columnFloors(d, s.floor)}</button>)}
            </div>
          )}
          {(beam || (column && storey)) && <Section d={d} beam={beam} column={column} storey={storey} />}
          <p className="text-[13px] leading-relaxed">{steelOf(d, p)}</p>
          {beam && <Envelope b={beam} />}
          {storey && <Strength s={storey} />}
        </div>
        <Checks title="Strength and movement" list={strength} />
        {rules.length > 0 && <Checks title="Rules of detailing" list={rules} />}
      </div>
    </>
  );
}

function Section({ d, beam, column, storey }: { d: Design; beam?: Beam; column?: Design["columns"][number]; storey?: ColumnStorey }) {
  const html = React.useMemo(() => {
    const p = new Pen();
    if (beam) {
      const k = Math.min(30 / beam.depth, 26 / beam.width);
      (["start", "middle", "end"] as const).forEach((w, i) => {
        beamSection(p, d, beam, w, 20 + i * 38, 5, k, beam.floor > 0);
        p.text(20 + i * 38, 5 + beam.depth * k + 5, { start: "Left end", middle: "Middle", end: "Right end" }[w], { size: 3, at: "middle", ink: "#5d646b" });
      });
      return sketch(p, 116, 5 + beam.depth * k + 8, `Beam ${beam.mark} cut through at both ends and in the middle`);
    }
    if (column && storey) {
      const k = Math.min(80 / column.bx, 44 / column.by);
      const [w, h] = [column.bx * k, column.by * k];
      columnSection(p, d, column, storey, 58, 4 + h / 2, k);
      p.dim(58 - w / 2, 9 + h, 58 + w / 2, 9 + h, String(column.bx), 3);
      p.dim(58 - w / 2 - 5, 4, 58 - w / 2 - 5, 4 + h, String(column.by), 3);
      return sketch(p, 116, h + 13, `Column ${column.name} cut through`);
    }
    return "";
  }, [d, beam, column, storey]);
  // our own drawing code; every word in it is escaped
  return <div className="rounded-lg border bg-white p-2 [&_svg]:block [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: html }} />;
}

function Checks({ title, list }: { title: string; list: Check[] }) {
  return (
    <section className="border-t p-4">
      <h3 className="text-[13px] font-semibold">{title}</h3>
      <ul className="mt-1 divide-y">
        {list.map((c, i) => {
          const ok = passes(c);
          const v = (x: number) => (Math.abs(x) >= 100 ? num(x) : Math.abs(x) >= 1 ? x.toFixed(1) : x.toFixed(4).replace(/0+$/, "").replace(/\.$/, ""));
          return (
            <li key={i} className="py-2">
              <div className="flex items-baseline gap-2">
                {ok ? <Tick className="size-3.5 shrink-0 self-center text-success" aria-label="Passes" /> : <X className="size-3.5 shrink-0 self-center text-danger" aria-label="Fails" />}
                <span className="min-w-0 flex-1 text-[13px] leading-snug">{c.name}</span>
                <span className="whitespace-nowrap text-[13px] font-medium tabular-nums">{v(c.demand)} <span className="font-normal text-muted-foreground">/ {v(c.limit)} {c.unit}</span></span>
              </div>
              {!c.detail && <Bar used={c.ratio} ok={ok} className="ml-[22px]" />}
              <p className="ml-[22px] mt-1 text-[11px] text-muted-foreground">{c.clause}</p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// ---------------------------------------------------------------- charts

const W = 320;

/** Largest moments along the beam against what it can carry. */
function Envelope({ b }: { b: Beam }) {
  const [at, setAt] = React.useState<number | null>(null);
  const H = 150;
  const [l, r, t, m] = [34, 8, 10, 20];
  const c = b.curve;
  // hogging strength over the left and right support, sagging strength in the middle
  const over = [b.design.strength[0][0], b.design.strength[1][0]];
  const mid = b.design.checks.find((x) => x.name === "Bending in the middle")?.limit ?? 0;
  const top = Math.max(...c.map((q) => q[2]), ...over) * 1.08;
  const low = Math.max(...c.map((q) => q[1]), mid) * 1.08;
  const X = (x: number) => l + (x / b.length) * (W - l - r);
  const Y = (v: number) => t + ((top - v) / (top + low)) * (H - t - m); // hogging up
  const path = (k: 1 | 2) => c.map((q, i) => `${i ? "L" : "M"}${X(q[0]).toFixed(1)} ${Y(k === 2 ? q[2] : -q[1]).toFixed(1)}`).join("");
  const q = at === null ? null : c[at];
  return (
    <figure>
      <figcaption className="flex items-baseline justify-between gap-2 text-[13px] font-medium"><span>Moment along the beam, kNm</span><span className="text-xs font-normal tabular-nums text-muted-foreground">{q ? `at ${q[0].toFixed(2)} m: ${num(q[2], 1)} above, ${num(q[1], 1)} below, shear ${num(q[3], 1)} kN` : ""}</span></figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-1 block w-full" role="img" aria-label={`Largest moment ${num(Math.max(...c.map((x) => Math.max(x[1], x[2]))), 1)} kNm`} onPointerLeave={() => setAt(null)} onPointerMove={(e) => {
        const box = e.currentTarget.getBoundingClientRect();
        const x = (((e.clientX - box.left) / box.width) * W - l) / (W - l - r);
        setAt(Math.max(0, Math.min(c.length - 1, c.reduce((a, _, i) => (Math.abs(c[i][0] / b.length - x) < Math.abs(c[a][0] / b.length - x) ? i : a), 0))));
      }}>
        <line x1={l} x2={W - r} y1={Y(0)} y2={Y(0)} stroke="var(--chart-axis)" />
        {[Math.round(top * 0.8), -Math.round(low * 0.8)].filter((v) => Math.abs(v) >= 1).map((v) => <g key={v}><line x1={l} x2={W - r} y1={Y(v)} y2={Y(v)} stroke="var(--chart-grid)" /><text x={l - 4} y={Y(v) + 3} textAnchor="end" fontSize={9} fill="var(--chart-ink-2)">{Math.abs(v)}</text></g>)}
        <text x={l - 4} y={Y(0) + 3} textAnchor="end" fontSize={9} fill="var(--chart-ink-2)">0</text>
        {[2, 1].map((k) => <path key={k} d={`${path(k as 1 | 2)}L${X(c[c.length - 1][0])} ${Y(0)}L${X(c[0][0])} ${Y(0)}Z`} fill="var(--series-1)" fillOpacity={0.12} />)}
        {[2, 1].map((k) => <path key={k} d={path(k as 1 | 2)} fill="none" stroke="var(--series-1)" strokeWidth={2} />)}
        {/* what the steel at the ends and in the middle can carry */}
        <g stroke="var(--chart-ink)" strokeWidth={1.5} strokeDasharray="5 3">
          <line x1={X(0)} x2={X(b.length * 0.3)} y1={Y(over[0])} y2={Y(over[0])} />
          <line x1={X(b.length * 0.7)} x2={X(b.length)} y1={Y(over[1])} y2={Y(over[1])} />
          <line x1={X(b.length * 0.15)} x2={X(b.length * 0.85)} y1={Y(-mid)} y2={Y(-mid)} />
        </g>
        {q && <g><line x1={X(q[0])} x2={X(q[0])} y1={t} y2={H - m} stroke="var(--chart-ink-2)" strokeWidth={1} /><circle cx={X(q[0])} cy={Y(q[2])} r={4} fill="var(--series-1)" stroke="var(--card)" strokeWidth={2} /><circle cx={X(q[0])} cy={Y(-q[1])} r={4} fill="var(--series-1)" stroke="var(--card)" strokeWidth={2} /></g>}
        <text x={l} y={H - 6} fontSize={9} fill="var(--chart-ink-2)">0 m</text>
        <text x={W - r} y={H - 6} textAnchor="end" fontSize={9} fill="var(--chart-ink-2)">{b.length.toFixed(2)} m</text>
      </svg>
      <Key items={[["line", "Needed, all load combinations"], ["dash", "What the steel carries"]]} />
    </figure>
  );
}

/** Axial force against moment: the point has to stay inside the curve. */
function Strength({ s }: { s: ColumnStorey }) {
  const g = s.design;
  const [p, mx, my] = g.act;
  const alongX = Math.abs(mx) >= Math.abs(my);
  const curve: P[] = alongX ? g.curve_x : g.curve_y;
  const act = Math.abs(alongX ? mx : my);
  const H = 170;
  const [l, r, t, m] = [38, 10, 10, 26];
  const [P1, P0] = [Math.max(...curve.map((q) => q[0]), p) * 1.05, Math.min(0, ...curve.map((q) => q[0]))];
  const M1 = Math.max(...curve.map((q) => q[1]), act) * 1.08;
  const X = (v: number) => l + (v / M1) * (W - l - r);
  const Y = (v: number) => t + ((P1 - v) / (P1 - P0)) * (H - t - m);
  const line = curve.map((q, i) => `${i ? "L" : "M"}${X(q[1]).toFixed(1)} ${Y(q[0]).toFixed(1)}`).join("");
  return (
    <figure>
      <figcaption className="text-[13px] font-medium">Strength against load, bending along {alongX ? "X" : "Y"}</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-1 block w-full" role="img" aria-label={`Hardest load ${num(p)} kN with ${num(act, 1)} kNm`}>
        {[0.5, 1].map((f) => Math.round((P1 * f) / 1.05 / 10) * 10).map((v) => <g key={v}><line x1={l} x2={W - r} y1={Y(v)} y2={Y(v)} stroke="var(--chart-grid)" /><text x={l - 4} y={Y(v) + 3} textAnchor="end" fontSize={9} fill="var(--chart-ink-2)">{num(v)}</text></g>)}
        <line x1={l} x2={W - r} y1={Y(0)} y2={Y(0)} stroke="var(--chart-axis)" />
        <text x={l - 4} y={Y(0) + 3} textAnchor="end" fontSize={9} fill="var(--chart-ink-2)">0</text>
        <path d={`${line}L${X(0)} ${Y(curve[curve.length - 1][0])}L${X(0)} ${Y(curve[0][0])}Z`} fill="var(--series-1)" fillOpacity={0.12} />
        <path d={line} fill="none" stroke="var(--series-1)" strokeWidth={2} />
        <circle cx={X(act)} cy={Y(p)} r={5} fill="var(--chart-ink)" stroke="var(--card)" strokeWidth={2} />
        <text x={X(act) + (act > M1 * 0.6 ? -9 : 9)} y={Y(p) + 3} textAnchor={act > M1 * 0.6 ? "end" : "start"} fontSize={10} fontWeight={600} fill="var(--chart-ink)">{num(p)} kN, {num(act, 1)} kNm</text>
        <text x={W - r} y={H - 5} textAnchor="end" fontSize={9} fill="var(--chart-ink-2)">Moment, up to {num(M1 / 1.08)} kNm</text>
        <text x={l} y={H - 5} fontSize={9} fill="var(--chart-ink-2)">Axial force in kN</text>
      </svg>
      <Key items={[["line", "Limit of the section"], ["dot", "Hardest combination"]]} />
      <p className="mt-1 text-xs text-muted-foreground">Together with {num(Math.abs(alongX ? my : mx), 1)} kNm along {alongX ? "Y" : "X"} the column uses {pct(s.used)}.</p>
    </figure>
  );
}

function Key({ items }: { items: ["line" | "dash" | "dot", string][] }) {
  return (
    <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {items.map(([k, w]) => (
        <li key={w} className="flex items-center gap-1.5">
          <svg width={18} height={8} aria-hidden>{k === "dot" ? <circle cx={9} cy={4} r={3.5} fill="var(--chart-ink)" /> : <line x1={0} x2={18} y1={4} y2={4} stroke={k === "line" ? "var(--series-1)" : "var(--chart-ink)"} strokeWidth={2} strokeDasharray={k === "dash" ? "5 3" : undefined} />}</svg>
          {w}
        </li>
      ))}
    </ul>
  );
}

