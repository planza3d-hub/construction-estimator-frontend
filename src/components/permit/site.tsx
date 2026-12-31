"use client";
import * as React from "react";
import { Plus, RotateCw, Sparkles, Trash2, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Segmented } from "@/components/ui/segmented";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { DIR_WORD, DIRS8, facingOf, northFor, type Dir8 } from "@/lib/compass";
import { four, gaps, marksOf, placeFor, rect, usual } from "@/lib/permit/place";
import { MARKS, num, SIDES, type Facts, type MarkKind, type Plot, type Road, type Setup } from "@/lib/permit/types";
import type { ChangeSetup, SettleHouse } from "@/hooks/permit";
import { Length, Meter, Panel, Words, type Unit } from "./bits";
import { Board, Setbacks } from "./board";

interface Props {
  f: Facts;
  s: Setup;
  may: boolean;
  change: ChangeSetup;
  settle: SettleHouse;
}

export function Site({ f, s, may, change, settle }: Props) {
  const [unit, setUnit] = React.useState<Unit>("m");
  const [picked, setPicked] = React.useState<string | null>(null);
  const t = f.totals;
  const L = f.limits;
  const height = L.height_without_stilt ? (f.heights.without_stilt ?? f.heights.roof) : f.heights.roof;
  const lim = (l: typeof L.far, u = "") => (l.value === null ? (l.unknown ? "limit not known here" : "no limit") : `${num(l.value, l.value % 1 ? 2 : 0)}${u} allowed`);
  const share = (have: number, l: typeof L.far) => (l.value ? have / l.value : null);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 xl:grid-cols-[minmax(0,1fr)_23rem]">
      <div className="space-y-3 xl:sticky xl:top-4">
        <Setbacks f={f} />
        <Board f={f} s={s} may={may} change={change} picked={picked} onPick={setPicked} />
        <Picked f={f} s={s} may={may} change={change} settle={settle} picked={picked} onPick={setPicked} unit={unit} />
        <div className="grid grid-cols-2 gap-x-6 gap-y-4 rounded-xl border bg-card p-4 md:grid-cols-4">
          <Meter label="Ground covered" have={`${num(t.cover, 1)} %`} limit={lim(L.cover, " %")} share={share(t.cover, L.cover)} />
          <Meter label="Floor area ratio" have={num(t.far)} limit={lim(L.far)} share={share(t.far, L.far)} />
          <Meter label="Height" have={`${num(height)} m`} limit={lim(L.height, " m")} share={share(height, L.height)} note={L.height_without_stilt && f.heights.without_stilt !== null ? "without stilt" : undefined} />
          <Cars f={f} />
        </div>
      </div>
      <fieldset disabled={!may} className="min-w-0 space-y-4">
        <PlotForm f={f} s={s} may={may} change={change} settle={settle} unit={unit} setUnit={setUnit} />
        <Around f={f} s={s} may={may} change={change} settle={settle} unit={unit} />
        <Things f={f} s={s} may={may} change={change} settle={settle} onPick={setPicked} />
        <Near f={f} s={s} may={may} change={change} settle={settle} />
      </fieldset>
    </div>
  );
}

function Cars({ f }: { f: Facts }) {
  const need = f.limits.cars.value;
  const short = need !== null && f.totals.cars < need;
  return (
    <div className="min-w-0">
      <div className="flex items-baseline justify-between gap-2 text-[13px]"><span className="text-muted-foreground">Car spaces</span><span className={short ? "font-semibold text-danger" : "font-semibold"}>{f.totals.cars}</span></div>
      <div className="mt-1.5 flex h-1.5 gap-0.5" aria-hidden>{Array.from({ length: Math.min(12, Math.max(need ?? 0, f.totals.cars, 1)) }, (_, i) => <span key={i} className={`h-full flex-1 rounded-full ${i < f.totals.cars ? "bg-primary" : i < (need ?? 0) ? "bg-danger/50" : "bg-muted"}`} />)}</div>
      <p className={short ? "mt-1 text-xs font-medium text-danger" : "mt-1 text-xs text-muted-foreground"}>{need === null ? "limit not known here" : need === 0 ? "none asked for" : `${need} asked for`}</p>
    </div>
  );
}

// ---------------------------------------------------------------- what is picked

function Picked({ f, s, may, change, settle, picked, onPick, unit }: Props & { picked: string | null; onPick: (id: string | null) => void; unit: Unit }) {
  const own = marksOf(f, s);
  const m = own.find((x) => x.id === picked);
  const set = (by: object) => change({ marks: own.map((x) => (x.id === picked ? { ...x, ...by } : x)) });
  if (m) {
    const k = MARKS[m.kind];
    const g = gaps(f, m);
    return (
      <div className="flex flex-wrap items-end gap-3 rounded-xl border bg-card p-3">
        <div className="mr-auto min-w-40 self-center">
          <p className="text-sm font-semibold">{k.name}</p>
          <p className="text-xs text-muted-foreground tabular-nums">{g.map((q) => `${SIDES[q.side]} ${q.gap.toFixed(2)} m`).join(", ")}</p>
        </div>
        {may && (
          <>
            <Field label="Width" className="w-24"><Length label="Width" unit={unit} value={m.width ?? k.w} onChange={(v) => v && set({ width: v })} /></Field>
            <Field label="Depth" className="w-24"><Length label="Depth" unit={unit} value={m.depth ?? k.d} onChange={(v) => v && set({ depth: v })} /></Field>
            <Button variant="outline" size="sm" onClick={() => set({ turn: (m.turn + 1) % 4 })}><RotateCw /> Turn</Button>
            <Button variant="outline" size="sm" onClick={() => { onPick(null); change({ marks: own.filter((x) => x.id !== m.id) }); }}><Trash2 /> Remove</Button>
          </>
        )}
      </div>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-card p-3">
      <p className="mr-auto min-w-0 text-[13px] text-muted-foreground">{may ? "Drag the house or anything on the plot. The arrow keys move in steps of 5 cm." : "Only people who can edit projects may change the site plan."}</p>
      {may && (
        <>
          <Button variant="outline" size="sm" onClick={() => settle({ turn: ((s.turn ?? f.turn) + 1) % 4, at: null }, 1)}><RotateCw /> Turn the house</Button>
          <Button variant="outline" size="sm" disabled={!s.at} onClick={() => settle({ at: null })}><Undo2 /> Behind the setback lines</Button>
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- the plot

const NAMES = ["Front", "Right", "Back", "Left", "Diagonal"];

function PlotForm({ f, s, change, settle, unit, setUnit }: Props & { unit: Unit; setUnit: (u: Unit) => void }) {
  const kept = s.plot;
  const [shape, setShape] = React.useState<Plot["shape"]>(kept?.shape || "rect");
  const { width: w, depth: d } = f.plot;
  const [sides, setSides] = React.useState<(number | null)[]>(kept?.shape === "four" ? kept.sizes : [w, d, w, d, Math.round(Math.hypot(w, d) * 1000) / 1000]);
  const [wrong, setWrong] = React.useState(false);
  const put = (p: Plot) => void settle({ plot: p, at: null });
  const size = kept?.shape === "rect" ? kept.sizes : [w, d];
  const pick = (v: Plot["shape"]) => {
    setShape(v);
    if (v === "points") put({ shape: "points", sizes: [], corners: f.plot.corners.map(([x, y]) => ({ x, y })), sides: f.plot.edges.map((e) => e.side) });
  };
  const typed = (k: number, v: number | null) => {
    const n = sides.map((x, i) => (i === k ? v : x));
    setSides(n);
    const p = n.every((x) => x && x > 0) ? four(n as number[]) : null;
    setWrong(!p);
    if (p) put(p);
  };
  const corner = (k: number, by: { x?: number; y?: number }) => kept && put({ ...kept, corners: kept.corners.map((c, i) => (i === k ? { ...c, ...by } : c)) });
  return (
    <Panel
      title="Your plot"
      text="As it is measured in the title deed or survey sketch."
      aside={<Segmented aria-label="Unit" size="xs" value={unit === "ft" ? "ft" : "m"} onChange={(v) => setUnit(v)} options={[{ value: "m", label: "m" }, { value: "ft", label: "ft" }]} />}
    >
      <Segmented aria-label="Shape of the plot" className="mb-4 w-full [&>button]:flex-1 [&>button]:justify-center" value={shape || "rect"} onChange={(v) => pick(v)} options={[{ value: "rect", label: "Rectangle" }, { value: "four", label: "Four sides" }, { value: "points", label: "Corners" }]} />
      {shape === "rect" && (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Along the road"><Length label="Along the road" unit={unit} value={size[0]} onChange={(v) => v && v > 0 && put(rect(v, size[1]))} /></Field>
          <Field label="Depth"><Length label="Depth of the plot" unit={unit} value={size[1]} onChange={(v) => v && v > 0 && put(rect(size[0], v))} /></Field>
        </div>
      )}
      {shape === "four" && (
        <>
          <div className="grid grid-cols-2 gap-3">
            {NAMES.map((n, k) => <Field key={n} label={n} hint={k === 4 ? "Front left to back right" : undefined} className={k === 4 ? "col-span-2" : undefined}><Length label={n} unit={unit} value={sides[k]} onChange={(v) => typed(k, v)} /></Field>)}
          </div>
          {wrong && <p className="mt-2 text-xs font-medium text-danger" role="alert">These lengths do not meet in four corners. Check the diagonal.</p>}
        </>
      )}
      {shape === "points" && kept?.shape === "points" && (
        <div className="space-y-2">
          <p className="text-xs text-muted-foreground">From the front-left corner, against the clock. Each line names the side from this corner to the next.</p>
          {kept.corners.map((c, k) => (
            <div key={k} className="grid grid-cols-[1fr_1fr_6.2rem_2rem] items-center gap-1.5">
              <Length label={`Corner ${k + 1}, across`} unit={unit} value={c.x} onChange={(v) => v !== null && corner(k, { x: v })} />
              <Length label={`Corner ${k + 1}, up`} unit={unit} value={c.y} onChange={(v) => v !== null && corner(k, { y: v })} />
              <Select aria-label={`Side after corner ${k + 1}`} value={String(kept.sides[k])} onChange={(v) => put({ ...kept, sides: kept.sides.map((x, i) => (i === k ? Number(v) : x)) })} options={SIDES.map((n, i) => ({ value: String(i), label: n }))} />
              <Button variant="ghost" size="icon-sm" aria-label={`Remove corner ${k + 1}`} disabled={kept.corners.length <= 3} onClick={() => put({ ...kept, corners: kept.corners.filter((_, i) => i !== k), sides: kept.sides.filter((_, i) => i !== k) })}><Trash2 /></Button>
            </div>
          ))}
          <Button variant="outline" size="sm" disabled={kept.corners.length >= 24} onClick={() => {
            // halfway along the last side
            const [a, z] = [kept.corners[kept.corners.length - 1], kept.corners[0]];
            put({ ...kept, corners: [...kept.corners, { x: Math.round((a.x + z.x) * 50) / 100, y: Math.round((a.y + z.y) * 50) / 100 }], sides: [...kept.sides, kept.sides[kept.sides.length - 1]] });
          }}><Plus /> Add a corner</Button>
        </div>
      )}
      {!f.plot.given && (
        <div className="mt-4 rounded-lg border border-warning/30 bg-warning-soft p-3 text-[13px] text-warning-soft-foreground">
          <p>{f.plot.drawn ? "This size comes from the compound wall in your plan." : "This size is only a guess around the house."}</p>
          <Button size="sm" className="mt-2" onClick={() => put(rect(w, d))}>It is {num(w)} × {num(d)} m</Button>
        </div>
      )}
      <div className="mt-4 grid grid-cols-2 gap-3">
        <Field label="Area in the deed" hint={`Measured: ${num(f.plot.measured)} m²`}><Length label="Area in the deed" unit="m²" value={s.deed_area} onChange={(v) => change({ deed_area: v })} /></Field>
        <Field label="The front looks" hint="North follows from it">
          <Select aria-label="The front of the plot looks to" value={f.north === null ? null : facingOf(f.north)} onChange={(v) => v && change({ north: northFor(v as Dir8) })} placeholder="Choose" options={DIRS8.map((d) => ({ value: d, label: DIR_WORD[d] }))} />
        </Field>
        <Field className="col-span-2" label="North, exact" optional hint="Degrees clockwise from the top of the drawing"><Length label="North in degrees" unit="°" digits={1} value={s.north} onChange={(v) => change({ north: v === null ? null : ((v % 360) + 360) % 360 })} /></Field>
      </div>
    </Panel>
  );
}

// ---------------------------------------------------------------- roads and neighbours

function Around({ f, s, change, unit }: Props & { unit: Unit }) {
  const has = new Set(f.plot.edges.map((e) => e.side));
  const set = (side: number, by: Partial<Road>) => change((n) => ({ roads: n.roads.some((r) => r.side === side) ? n.roads.map((r) => (r.side === side ? { ...r, ...by } : r)) : [...n.roads, { side, width: 0, planned: null, name: "", ...by }] }));
  return (
    <Panel title="Around the plot" text="The width of the road decides how high and how large you may build.">
      <div className="space-y-4">
        {SIDES.map((n, k) => {
          if (!has.has(k)) return null;
          const r = s.roads.find((x) => x.side === k);
          return (
            <div key={n}>
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-sm font-medium">{n}</span>
                <Segmented aria-label={`${n} of the plot`} size="xs" value={r ? "road" : "land"} onChange={(v) => (v === "road" ? set(k, { width: 9 }) : change({ roads: s.roads.filter((x) => x.side !== k) }))} options={[{ value: "road", label: "Road" }, { value: "land", label: "Neighbour" }]} />
              </div>
              {r ? (
                <div className="grid grid-cols-2 gap-2">
                  <Field label="Width today"><Length label={`Width of the road, ${n}`} unit={unit} value={r.width || null} onChange={(v) => set(k, { width: v ?? 0 })} /></Field>
                  <Field label="Planned width"><Length label={`Planned width of the road, ${n}`} unit={unit} value={r.planned} onChange={(v) => set(k, { planned: v })} /></Field>
                  <Words className="col-span-2" aria-label={`Name of the road, ${n}`} placeholder="Name of the road" maxLength={120} value={r.name} onChange={(v) => set(k, { name: v })} />
                </div>
              ) : (
                <Words aria-label={`Neighbour, ${n}`} placeholder="Site no. 12, Mr Rao’s house…" maxLength={120} value={s.neighbours[k]} onChange={(v) => change((q) => ({ neighbours: q.neighbours.map((x, i) => (i === k ? v : x)) as Setup["neighbours"] }))} />
              )}
            </div>
          );
        })}
      </div>
    </Panel>
  );
}

// ---------------------------------------------------------------- things on the plot

function Things({ f, s, change, onPick }: Props & { onPick: (id: string) => void }) {
  const own = marksOf(f, s);
  const add = (k: MarkKind) => {
    const m = placeFor(f, s, k, own);
    change({ marks: [...own, m] });
    onPick(m.id);
  };
  const more = usualMissing(f, s);
  return (
    <Panel title="On the plot" text="Tanks, gates and parking belong on the site plan. Each one goes to a free place; drag it from there.">
      {more > 0 && <Button size="sm" className="mb-3" onClick={() => change({ marks: usual(f, s) })}><Sparkles /> Place what usually belongs there</Button>}
      <div className="flex flex-wrap gap-1.5">
        {(Object.keys(MARKS) as MarkKind[]).map((k) => {
          const n = own.filter((m) => m.kind === k).length;
          return <Button key={k} variant="outline" size="xs" onClick={() => add(k)}><Plus /> {MARKS[k].name}{n > 0 && <span className="rounded bg-muted px-1 tabular-nums text-muted-foreground">{n}</span>}</Button>;
        })}
      </div>
    </Panel>
  );
}
const usualMissing = (f: Facts, s: Setup) => {
  const kinds = new Set(marksOf(f, s).map((m) => m.kind));
  return (["gate", "sump", "rwh", ...(s.drain === "septic" ? ["septic", "soak"] : [])] as MarkKind[]).filter((k) => !kinds.has(k)).length;
};

// ---------------------------------------------------------------- landmarks, power line

function Near({ s, change }: Props) {
  const l = s.landmarks;
  const set = (k: number, by: object) => change({ landmarks: l.map((x, i) => (i === k ? { ...x, ...by } : x)) });
  const dir = (b: number) => DIRS8[Math.round((((b % 360) + 360) % 360) / 45) % 8];
  return (
    <Panel title="Nearby" text="Two known places let the inspector find the plot. They appear on the key plan.">
      <div className="space-y-3">
        {l.map((x, k) => (
          <div key={k} className="grid grid-cols-[1fr_2rem] gap-1.5">
            <Words aria-label={`Landmark ${k + 1}`} placeholder="School, temple, bus stop…" maxLength={80} value={x.name} onChange={(v) => set(k, { name: v })} />
            <Button variant="ghost" size="icon-sm" className="self-center" aria-label={`Remove landmark ${k + 1}`} onClick={() => change({ landmarks: l.filter((_, i) => i !== k) })}><Trash2 /></Button>
            <div className="grid grid-cols-2 gap-1.5">
              <Length label={`Distance to landmark ${k + 1}`} unit="m" digits={0} value={x.distance} onChange={(v) => set(k, { distance: v ?? 0 })} />
              <Select aria-label={`Direction of landmark ${k + 1}`} value={dir(x.bearing)} onChange={(v) => v && set(k, { bearing: DIRS8.indexOf(v as Dir8) * 45 })} options={DIRS8.map((d) => ({ value: d, label: DIR_WORD[d] }))} />
            </div>
          </div>
        ))}
        <Button variant="outline" size="sm" disabled={l.length >= 12} onClick={() => change({ landmarks: [...l, { name: "", distance: 200, bearing: 0 }] })}><Plus /> Add a landmark</Button>
      </div>
      <div className="mt-5 border-t pt-4">
        <label className="flex items-center justify-between gap-3 text-sm font-medium">Power line near the house<Switch checked={s.line.near} onCheckedChange={(near) => change({ line: { ...s.line, near, kv: s.line.kv || 11 } })} /></label>
        {s.line.near && (
          <div className="mt-3 grid grid-cols-3 gap-2">
            <Field label="Voltage"><Length label="Voltage" unit="kV" value={s.line.kv} onChange={(v) => change({ line: { ...s.line, kv: v ?? 0 } })} /></Field>
            <Field label="Beside"><Length label="Distance beside" unit="m" value={s.line.across} onChange={(v) => change({ line: { ...s.line, across: v ?? 0 } })} /></Field>
            <Field label="Above"><Length label="Distance above" unit="m" value={s.line.above} onChange={(v) => change({ line: { ...s.line, above: v ?? 0 } })} /></Field>
          </div>
        )}
      </div>
    </Panel>
  );
}
