"use client";
// The model: pick a member, look inside the concrete, pull the floors apart,
// let the earthquake push. Every change by hand designs the building again at once.
import * as React from "react";
import dynamic from "next/dynamic";
import { Activity, Box, Check, Crosshair, Grid2x2, Layers, MapPinPlus, Move, Sparkles, Trash2 } from "lucide-react";
import { useReducedMotion } from "framer-motion";
import { Select } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { structure } from "@/lib/structure/api";
import type { Draft } from "@/hooks/structure-live";
import { planOf } from "@/lib/structure/drawings";
import { columnAt, columnsOf, follow } from "@/lib/structure/edit";
import { FAIL, HEAT, STEPS, find } from "@/lib/structure/read";
import type { Design, Pick, Settings } from "@/lib/structure/types";
import type { FloorPlan } from "@/lib/types";
import { cn } from "@/lib/utils";
import { LivePanel, type Change } from "./change";
import { Inspector } from "./inspector";
import { PlanView, type Editing } from "./plan";
import type { Look } from "./scene";

const Scene = dynamic(() => import("./scene"), { ssr: false, loading: () => <p className="absolute inset-0 grid place-items-center text-sm text-white/60">Building the model…</p> });

export function Model({ id, d, plans, saved, draft, may, busy, onKeep }: { id: string; d: Design; plans: FloorPlan[]; saved: Settings; draft: Draft; may: boolean; busy: boolean; onKeep: (note: string) => void }) {
  const calm = !!useReducedMotion();
  const [view, setView] = React.useState<"3d" | "plan">("3d");
  const [look, setLook] = React.useState<Look>("use");
  const [floor, setFloor] = React.useState<number | null>(null);
  const [gap, setGap] = React.useState(0);
  const [slabs, setSlabs] = React.useState(true);
  const [sway, setSway] = React.useState<0 | 1 | null>(null);
  const [pick, setPick] = React.useState<Pick | null>(null);
  const [hover, setHover] = React.useState<Pick | null>(null);
  const [frame, setFrame] = React.useState(0);
  const [moving, setMoving] = React.useState<{ sel: number | null; adding: boolean } | null>(null);
  const [pos, setPos] = React.useState({ x: 0, y: 0, w: 400 });
  const box = React.useRef<HTMLDivElement>(null);
  const made = draft.live.made;
  const seen = made?.design ?? d;
  const settings = draft.draft ?? saved;
  const [before, setBefore] = React.useState(seen);
  if (before !== seen) {
    // another design: stay on the member that was picked
    setBefore(seen);
    setPick(follow(before, seen, pick));
    setHover(null);
  }
  const change: Change | null = may ? { settings, d: seen, apply: draft.change, attempt: (q) => structure.attempt(id, q) } : null;
  const f = hover && find(seen, hover);
  // on the plan there is always one floor
  const planFloor = Math.min(floor ?? Math.min(1, d.floors.length - 1), d.floors.length - 1);
  const pickAt = (p: Pick | null) => {
    setPick(p);
    if (!p) return;
    // the plan follows a member picked in the list
    const at = p.kind === "beam" ? seen.beams.find((b) => b.id === p.id)?.floor : p.kind === "slab" ? seen.slabs.find((b) => b.id === p.id)?.floor : p.kind === "ledge" ? seen.ledges.find((b) => b.id === p.id)?.floor : p.kind === "column" ? p.floor : undefined;
    if (at !== undefined && (floor !== null || view === "plan")) setFloor(at);
  };
  const columns = columnsOf(settings, d);
  const sel = moving && moving.sel !== null && moving.sel < columns.length ? moving.sel : null;
  const edit: Editing | null = moving && { columns, sel, adding: moving.adding };
  const onEdit = (e: Editing) => {
    setMoving({ sel: e.sel, adding: e.adding });
    // a drag is one step back, however long it took
    if (e.columns !== columns) draft.change({ ...settings, columns: e.columns }, e.columns.length === columns.length ? `move${e.sel}` : "");
  };
  // while a column moves, its checks are those of the last answer
  const held = sel === null ? null : (made?.settings.columns[sel] ?? columns[sel]);
  const holds = held && columnAt(seen.columns.map((c) => ({ x: c.at[0], y: c.at[1] })), [held.x, held.y]);
  const shown: Pick | null = edit ? (typeof holds === "number" ? { kind: "column", id: seen.columns[holds].id } : null) : pick;
  const start = () => {
    setView("plan");
    const at = pick?.kind === "column" ? seen.columns.find((c) => c.id === pick.id)?.at : undefined;
    setMoving({ sel: at ? columnAt(columns, at) : null, adding: false });
    setPick(null);
  };
  const { undo, redo } = draft;
  React.useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || (e.target as Element).closest?.("input, textarea")) return;
      const back = e.key.toLowerCase() === "z" && !e.shiftKey;
      const go = back ? undo : e.key.toLowerCase() === "y" || e.key.toLowerCase() === "z" ? redo : null;
      if (go) {
        e.preventDefault();
        go();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [undo, redo]);
  const chip = "inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[13px] font-medium text-white/75 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f7ce51] aria-pressed:bg-white aria-pressed:text-[#14181c] [&_svg]:size-4";
  const group = "flex items-center gap-0.5 rounded-lg border border-white/15 bg-[#14181c]/85 p-0.5";

  return (
    <div className="grid overflow-hidden rounded-xl border lg:grid-cols-[minmax(0,1fr)_370px]">
      <div ref={box} className="side-menu relative h-[72dvh] min-h-[480px] overflow-hidden lg:h-[calc(100dvh-9rem)] lg:min-h-[600px]" data-model onPointerMove={(e) => {
        const r = box.current!.getBoundingClientRect();
        setPos({ x: e.clientX - r.left, y: e.clientY - r.top, w: r.width });
      }}>
        {view === "3d" ? (
          <Scene d={seen} look={look} floor={floor} gap={gap} slabs={slabs} sway={sway} pick={pick} onPick={pickAt} onHover={setHover} frame={frame} calm={calm} />
        ) : (
          <PlanView d={seen} still={d} plan={planOf(plans, Math.max(planFloor - 1, 0))} floor={planFloor} slabs={slabs} pick={shown} onPick={pickAt} onHover={setHover} edit={edit} onEdit={onEdit} />
        )}
        {/* top: how to look */}
        <div className="pointer-events-none absolute inset-x-3 top-3 flex flex-wrap items-start gap-2 [&>*]:pointer-events-auto">
          <div className={group} role="group" aria-label="View">
            <button className={chip} aria-pressed={view === "3d"} onClick={() => { setView("3d"); if (moving) { setMoving(null); setPick(shown); } }}><Box /> 3D</button>
            <button className={chip} aria-pressed={view === "plan"} onClick={() => setView("plan")}><Grid2x2 /> Plan</button>
          </div>
          {view === "3d" && (
            <div className={group} role="group" aria-label="What to show">
              {([["use", "Strength used"], ["steel", "Steel inside"], ["concrete", "Concrete"]] as const).map(([k, w]) => <button key={k} className={chip} aria-pressed={look === k} onClick={() => setLook(k)}>{w}</button>)}
            </div>
          )}
          <div className={group}><button className={chip} aria-pressed={slabs} onClick={() => setSlabs(!slabs)}><Layers /> Slabs</button></div>
          {view === "3d" && (
            <div className={group} role="group" aria-label="Earthquake">
              <button className={chip} aria-pressed={sway === 0} title="How the building moves when an earthquake pushes along X" onClick={() => setSway(sway === 0 ? null : 0)}><Activity /> Quake X</button>
              <button className={chip} aria-pressed={sway === 1} title="How the building moves when an earthquake pushes along Y" onClick={() => setSway(sway === 1 ? null : 1)}>Y</button>
            </div>
          )}
          {may && !edit && <div className={cn(group, "sm:ml-auto")}><button className={chip} onClick={start}><Move /> Move columns</button></div>}
        </div>
        {/* bottom: floors, legend */}
        {!edit && (
          <div className="pointer-events-none absolute inset-x-3 bottom-3 flex flex-wrap items-end justify-between gap-2 [&>*]:pointer-events-auto">
            <div className="flex flex-wrap items-center gap-2">
              <div className={group}>
                <Select aria-label="Floor" className="h-8 border-0 bg-transparent text-white shadow-none [&_svg]:text-white/70" value={view === "plan" ? String(planFloor) : floor === null ? "all" : String(floor)} onChange={(v) => setFloor(v === "all" ? null : Number(v))} options={[...(view === "3d" ? [{ value: "all", label: "Whole building" }] : []), ...[...d.floors].reverse().map((q) => ({ value: String(q.index), label: q.index ? q.name : "Plinth and footings" }))]} />
              </div>
              {view === "3d" && (
                <>
                  {floor === null && <label className={cn(group, "h-9 gap-2.5 px-3 text-[13px] text-white/75")}><span className="whitespace-nowrap">Pull floors apart</span><Slider className="w-24 [&>span:first-child]:bg-white/25 [&_[role=slider]]:border-[#f7ce51] [&>span:first-child>span]:bg-[#f7ce51]" aria-label="Pull floors apart" min={0} max={4} step={0.1} value={[gap]} onValueChange={([v]) => setGap(v)} /></label>}
                  <div className={group}><button className={chip} aria-label="Whole building in view" title="Whole building in view" onClick={() => setFrame(frame + 1)}><Crosshair /></button></div>
                </>
              )}
            </div>
            {view === "3d" && look === "steel" ? (
              <ul className="flex gap-4 rounded-lg border border-white/15 bg-[#14181c]/85 px-3 py-2 text-xs text-white/80"><li className="flex items-center gap-2"><span className="h-0.5 w-5 bg-[#ff8a73]" /> Main bars</li><li className="flex items-center gap-2"><span className="h-0.5 w-5 bg-[#6db0f2]" /> Links and ties</li></ul>
            ) : look === "use" || view === "plan" ? (
              <div className="rounded-lg border border-white/15 bg-[#14181c]/85 px-3 py-2 text-[11px] text-white/80" aria-label="Colours: how much of its strength a member uses">
                <p className="mb-1.5 text-xs font-medium text-white">Strength used</p>
                <ul className="flex gap-0.5">{STEPS.map((s, i) => <li key={s.name} className="w-11 text-center sm:w-14"><span className="block h-2 rounded-[2px]" style={{ background: HEAT[i] }} /><span className="mt-1 block whitespace-nowrap">{["< 50 %", "70 %", "85 %", "95 %", "100 %"][i]}</span></li>)}<li className="ml-1.5 w-11 text-center"><span className="block h-2 rounded-[2px]" style={{ background: FAIL }} /><span className="mt-1 block">Fails</span></li></ul>
              </div>
            ) : null}
          </div>
        )}
        {sway !== null && view === "3d" && <p className="pointer-events-none absolute left-1/2 top-44 w-max max-w-[80%] -translate-x-1/2 rounded-md bg-[#14181c]/85 px-3 py-1.5 text-center text-xs text-white/85 sm:top-16">Movement drawn much larger than real. The largest between two floors is {(Math.max(...seen.lateral.floors.map((q) => (sway ? q.drift_y : q.drift_x) * 1000))).toFixed(1)} mm for each metre of height; 4 mm is the limit.</p>}
        {f && !edit && <p className="pointer-events-none absolute z-10 rounded-md bg-white px-2.5 py-1.5 text-xs text-[#14181c] shadow-lg" style={{ left: Math.min(pos.x + 14, pos.w - 190), top: Math.max(pos.y - 44, 4) }}><b>{f.title}</b> · {Math.round(f.used * 100)} %<br /><span className="text-[#5d646b]">{f.size}</span></p>}
        {edit && (
          <div className="absolute inset-x-3 bottom-3 flex flex-wrap items-center gap-1 rounded-lg border border-white/15 bg-[#14181c]/95 p-1.5">
            <p className="w-full px-2.5 pb-1 pt-0.5 text-[13px] text-white/70">{edit.adding ? "Click where the new column stands." : sel !== null ? "Drag it, or use the arrow keys. The building is designed again as it moves." : `${columns.length} columns. Drag one to move it.`}</p>
            <button className={chip} aria-pressed={edit.adding} onClick={() => setMoving({ sel: null, adding: !edit.adding })}><MapPinPlus /> Add a column</button>
            <button className={cn(chip, "disabled:opacity-40")} disabled={sel === null || columns.length <= 4} onClick={() => onEdit({ columns: columns.filter((_, i) => i !== sel), sel: null, adding: false })}><Trash2 /> Take away</button>
            {settings.columns.length > 0 && <button className={chip} onClick={() => { setMoving({ sel: null, adding: false }); draft.change({ ...settings, columns: [] }); }}><Sparkles /> Let the app place them</button>}
            <button className={cn(chip, "bg-white/10 sm:ml-auto")} onClick={() => { setMoving(null); setPick(shown); }}><Check /> Done moving</button>
          </div>
        )}
      </div>
      <aside className="flex min-h-0 flex-col border-t lg:h-[calc(100dvh-9rem)] lg:min-h-[600px] lg:border-l lg:border-t-0">
        {draft.draft && <LivePanel before={d} saved={saved} draft={draft} busy={busy} onKeep={onKeep} />}
        <Inspector d={seen} pick={shown} onPick={(p) => { if (moving) setMoving({ sel: null, adding: false }); pickAt(p); if (p && moving) setMoving(null); }} change={change} />
      </aside>
    </div>
  );
}
