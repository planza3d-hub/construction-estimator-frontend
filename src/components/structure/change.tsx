"use client";
// Changing the structure by hand: the state of the change, and the size of
// the member that is picked.
import * as React from "react";
import { Check, CircleAlert, LoaderCircle, Lock, Minus, Plus, Redo2, RotateCcw, Search, Undo2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { Checkbox } from "@/components/ui/checkbox";
import type { Draft } from "@/hooks/structure-live";
import { errorMessage } from "@/lib/api";
import { beamGiven, changes, columnGiven, fixed, sameBeams, sameSlabs, setBeam, setColumn, setSlab, slabGiven } from "@/lib/structure/edit";
import { members, num, totalConcrete, totalSteel } from "@/lib/structure/read";
import type { Design, Pick, Settings } from "@/lib/structure/types";
import { cn } from "@/lib/utils";

export interface Change {
  settings: Settings;
  /** The design in sight, saved or not. */
  d: Design;
  apply: (s: Settings, tag?: string) => void;
  /** Design with other settings without showing it. */
  attempt: (s: Settings) => Promise<Design>;
}

const share = (a: number, b: number) => {
  const p = ((b - a) / a) * 100;
  return Math.abs(p) < 0.05 ? "same" : `${p > 0 ? "+" : "−"}${Math.abs(p) < 10 ? Math.abs(p).toFixed(1) : Math.abs(p).toFixed(0)} %`;
};

/** What the changes do, always in sight while there are any. */
export function LivePanel({ before, saved, draft, busy, onKeep }: { before: Design; saved: Settings; draft: Draft; busy: boolean; onKeep: (note: string) => void }) {
  const { live } = draft;
  const s = draft.draft!;
  const d = live.made?.design;
  const fails = React.useMemo(() => (d ? members(d).filter((m) => !m.ok).length : 0), [d]);
  const stop = d?.remarks.find((r) => r.weight === "stop");
  const stops = d?.remarks.filter((r) => r.weight === "stop").length ?? 0;
  const words = changes(saved, s, before);
  const ready = !!live.made && live.made.settings === s && !live.busy && !live.error;
  return (
    <section className="shrink-0 border-b bg-card p-4" aria-label="Your changes" data-live={live.error ? "error" : ready ? "ready" : "busy"}>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1" aria-live="polite">
          <p className={cn("flex items-center gap-1.5 text-sm font-semibold", d && !d.ok && !live.error && "text-danger")}>
            {live.error ? <><CircleAlert className="size-4 text-danger" /> This cannot be designed</> : !d ? <><LoaderCircle className="size-4 animate-spin" /> Designing with your change…</> : <>{ready ? d.ok ? <Check className="size-4 text-success" /> : <CircleAlert className="size-4" /> : <LoaderCircle className="size-4 animate-spin text-muted-foreground" />}{d.ok ? "Every member passes" : fails ? `${fails} member${fails > 1 ? "s" : ""} fail${fails > 1 ? "" : "s"}` : "Does not pass"}</>}
          </p>
          <p className="mt-0.5 text-[13px] leading-snug text-muted-foreground">{words.join(". ") || "Changed"}. Not saved yet.</p>
        </div>
        <Button variant="ghost" size="icon-xs" aria-label="One step back" title="One step back (Ctrl Z)" disabled={!draft.undo} onClick={() => draft.undo?.()}><Undo2 /></Button>
        <Button variant="ghost" size="icon-xs" aria-label="One step forward" title="One step forward (Ctrl Y)" disabled={!draft.redo} onClick={() => draft.redo?.()}><Redo2 /></Button>
      </div>
      {stop && !live.error && <p className="mt-2 text-[13px] leading-snug text-danger">{stop.text}{stops > 1 ? ` And ${stops - 1} more, listed below.` : ""}</p>}
      {live.error && <Callout tone="danger" className="mt-3">{live.error}</Callout>}
      {d && !live.error && (
        <dl className={cn("mt-3 grid grid-cols-3 gap-3 transition-opacity", !ready && "opacity-60")}>
          {([["Concrete", `${totalConcrete(d).toFixed(1)} m³`, share(totalConcrete(before), totalConcrete(d))], ["Steel", `${num(totalSteel(d))} kg`, share(totalSteel(before), totalSteel(d))], ["Columns", String(d.columns.length), d.columns.length === before.columns.length ? "same" : `${d.columns.length > before.columns.length ? "+" : "−"}${Math.abs(d.columns.length - before.columns.length)}`]] as const).map(([w, v, c]) => <div key={w}><dt className="text-xs text-muted-foreground">{w}</dt><dd className="text-sm font-semibold tabular-nums">{v}</dd><dd className="text-xs tabular-nums text-muted-foreground">{c}</dd></div>)}
        </dl>
      )}
      <div className="mt-3 flex gap-2">
        <Button size="sm" className="flex-1" loading={busy} disabled={!ready} onClick={() => onKeep(words.join(". ").slice(0, 190))}>Keep and save</Button>
        <Button size="sm" variant="outline" disabled={busy} onClick={draft.clear}>Discard</Button>
      </div>
    </section>
  );
}

/** Sizes that stay as they are until somebody lets the app choose again. */
export function FixedSizes({ c, onPick }: { c: Change; onPick: (p: Pick) => void }) {
  const list = fixed(c.settings, c.d);
  if (!list.length) return null;
  return (
    <section className="border-b p-4">
      <h2 className="text-sm font-semibold">Sizes set by hand</h2>
      <ul className="mt-1">
        {list.map((f) => (
          <li key={f.key} className="flex items-center gap-2 py-1 text-[13px]">
            <Lock className="size-3.5 shrink-0 text-muted-foreground" />
            {f.pick ? <button className="min-w-0 flex-1 truncate text-left hover:underline focus-visible:ring-2 focus-visible:ring-ring" onClick={() => onPick(f.pick!)}>{f.name}</button> : <span className="min-w-0 flex-1 truncate">{f.name}</span>}
            <span className="whitespace-nowrap tabular-nums text-muted-foreground">{f.size}</span>
            <Button variant="ghost" size="icon-xs" aria-label={`Let the app size ${f.name}`} title="Let the app size it" onClick={() => c.apply(f.without)}><X /></Button>
          </li>
        ))}
      </ul>
    </section>
  );
}

// ---------------------------------------------------------------- one member

/** Size of the picked beam, column or slab. */
export function SizeEditor({ c, pick }: { c: Change; pick: Pick }) {
  const { d, settings: s } = c;
  const [all, setAll] = React.useState(false);
  const [seeking, setSeeking] = React.useState(false);
  const row = "flex flex-wrap items-end gap-2.5";
  if (pick.kind === "beam") {
    const b = d.beams.find((q) => q.id === pick.id);
    if (!b) return null;
    const own = beamGiven(s, d, b);
    const others = sameBeams(d, b);
    const set = (width: number, depth: number) => c.apply(setBeam(s, d, all ? others : [b], { width, depth }), `beam${b.floor}-${b.line}`);
    const [w, h] = [own?.width ?? b.width, own?.depth ?? b.depth];
    // the whole line has to pass, not only the span that is picked
    const least = Math.max(0, ...d.beams.filter((q) => q.floor === b.floor && q.line === b.line).map((q) => q.design.checks.find((x) => x.name === "Depth that passes every check")?.demand ?? 0));
    const need = own && least > h ? least : 0;
    // a deeper beam is stiffer and draws more load, so each answer is designed again
    const seek = async () => {
      setSeeking(true);
      try {
        for (let depth = need, i = 0; i < 12 && depth <= 1200; i++) {
          const next = setBeam(s, d, all ? others : [b], { width: w, depth });
          const got = await c.attempt(next);
          const line = got.beams.filter((q) => q.floor === b.floor && Math.hypot(q.a[0] - b.a[0], q.a[1] - b.a[1]) < 0.3 && Math.hypot(q.b[0] - b.b[0], q.b[1] - b.b[1]) < 0.3).map((q) => q.line)[0];
          const more = Math.max(0, ...got.beams.filter((q) => q.floor === b.floor && q.line === line).map((q) => q.design.checks.find((x) => x.name === "Depth that passes every check")?.demand ?? 0));
          if (more <= depth) return c.apply(next);
          if (more >= 1200) break;
          depth = more;
        }
        toast.error("No depth passes at this width", { description: "Make the beam wider, or put a column under it." });
      } catch (e) {
        toast.error("That didn’t work", { description: errorMessage(e) });
      } finally {
        setSeeking(false);
      }
    };
    return (
      <Editor own={!!own} what="beam" note="All spans of this line share the size, so the bars run through." onAuto={() => c.apply(setBeam(s, d, all ? others : [b], null))}>
        <div className={row}><Step label="Width" value={w} step={25} lo={200} hi={900} onChange={(v) => set(v, h)} /><Step label="Depth" value={h} step={25} lo={200} hi={1200} onChange={(v) => set(w, v)} /></div>
        {need > 0 && <Button size="sm" variant="outline" className="mt-3" loading={seeking} onClick={seek}>{!seeking && <Search />} Find the depth that passes</Button>}
        {others.length > 1 && <Everywhere on={all} set={setAll} n={others.length} />}
      </Editor>
    );
  }
  if (pick.kind === "slab") {
    const b = d.slabs.find((q) => q.id === pick.id);
    if (!b?.design) return null;
    const own = slabGiven(s, b);
    const others = sameSlabs(d, b);
    return (
      <Editor own={!!own} what="slab" onAuto={() => c.apply(setSlab(s, all ? others : [b], null))}>
        <Step label="Thickness" value={own?.depth ?? b.design.thickness} step={5} lo={100} hi={300} onChange={(v) => c.apply(setSlab(s, all ? others : [b], v), `slab${b.id}`)} />
        {others.length > 1 && <Everywhere on={all} set={setAll} n={others.length} />}
      </Editor>
    );
  }
  if (pick.kind === "column") {
    const b = d.columns.find((q) => q.id === pick.id);
    if (!b) return null;
    const own = columnGiven(s, b.at);
    const set = (bx: number, by: number) => c.apply(setColumn(s, d, b.at, { bx, by }), `column${b.id}`);
    const [x, y] = [own?.bx ? Math.round(own.bx * 1000) : b.bx, own?.by ? Math.round(own.by * 1000) : b.by];
    return (
      <Editor own={!!own} what="column" note="The size holds from the footing to the top of the column." onAuto={() => c.apply(setColumn(s, d, b.at, null))}>
        <div className={row}><Step label="Along X" value={x} step={25} lo={200} hi={1500} onChange={(v) => set(v, y)} /><Step label="Along Y" value={y} step={25} lo={200} hi={1500} onChange={(v) => set(x, v)} /><Button variant="outline" size="sm" className="h-9" onClick={() => set(y, x)}>Turn</Button></div>
      </Editor>
    );
  }
  return null;
}

function Everywhere({ on, set, n }: { on: boolean; set: (v: boolean) => void; n: number }) {
  return <label className="mt-3 flex items-center gap-2.5 text-[13px]"><Checkbox checked={on} onCheckedChange={(v) => set(v === true)} /> Change it on all {n} floors where it stands</label>;
}

function Editor({ own, what, note, onAuto, children }: { own: boolean; what: string; note?: string; onAuto: () => void; children: React.ReactNode }) {
  return (
    <fieldset className="rounded-lg border bg-muted/40 p-3" data-size>
      <legend className="sr-only">Size of the {what}</legend>
      {children}
      <p className="mt-3 flex min-h-6 flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
        {own ? <><Lock className="size-3.5" /> Set by hand.<button type="button" className="inline-flex items-center gap-1 font-medium text-foreground underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-ring" onClick={onAuto}><RotateCcw className="size-3" /> Let the app size it</button></> : `Sized by the app.${note ? ` ${note}` : ""}`}
      </p>
    </fieldset>
  );
}

/** A number in millimetres with buttons for one step more or less. */
function Step({ label, value, step, lo, hi, onChange }: { label: string; value: number; step: number; lo: number; hi: number; onChange: (v: number) => void }) {
  const [text, setText] = React.useState(String(value));
  const [seen, setSeen] = React.useState(value);
  if (seen !== value) {
    setSeen(value);
    setText(String(value));
  }
  const n = Number(text);
  const wrong = !text || n < lo || n > hi;
  const commit = () => {
    if (wrong) setText(String(value));
    else if (n !== value) onChange(n);
  };
  const to = (v: number) => {
    const next = Math.max(lo, Math.min(hi, v));
    if (next !== value) onChange(next);
  };
  const button = "grid h-9 w-8 place-items-center text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:opacity-40 [&_svg]:size-3.5";
  return (
    <div>
      <p className="mb-1 text-xs font-medium">{label}, mm</p>
      <div className={cn("flex h-9 items-center overflow-hidden rounded-md border bg-card", wrong && "border-danger")}>
        <button type="button" className={button} aria-label={`${label} smaller`} disabled={value <= lo} onClick={() => to(Math.ceil(value / step) * step - step)}><Minus /></button>
        <input className="h-full w-11 bg-transparent text-center text-sm font-medium tabular-nums outline-none" aria-label={`${label} in millimetres`} aria-invalid={wrong} inputMode="numeric" value={text} onChange={(e) => setText(e.target.value.replace(/\D/g, "").slice(0, 4))} onBlur={commit} onKeyDown={(e) => {
          if (e.key === "Enter") commit();
          else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
            e.preventDefault();
            to(value + (e.key === "ArrowUp" ? step : -step));
          }
        }} />
        <button type="button" className={button} aria-label={`${label} larger`} disabled={value >= hi} onClick={() => to(Math.floor(value / step) * step + step)}><Plus /></button>
      </div>
      {wrong && <p className="mt-1 text-xs text-danger">{lo} to {hi} mm</p>}
    </div>
  );
}
