"use client";
// One section: its leading designs tried in a room, one tap apart, with the
// photo, the live room, or two of them side by side.
import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Box, ChevronsLeftRight, Image as ImageIcon, SplitSquareHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { canEdit, useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { type KindInfo } from "@/lib/trends/designs";
import type { Warm } from "@/lib/trends/heat";
import { materialName, tonesOf } from "@/lib/trends/spec";
import type { TrendDesign } from "@/lib/trends/types";
import { Change, copyColour, From, Picture, Save, Texture } from "./bits";
import { TrendStage } from "./stage";

/** Two pictures from the same spot; drag the line between them. */
function Compare({ a, b }: { a: TrendDesign; b: TrendDesign }) {
  const [at, setAt] = React.useState(50);
  return (
    <div className="absolute inset-0 select-none">
      <Picture design={b} sizes="70vw" eager />
      <div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - at}% 0 0)` }}><Picture design={a} sizes="70vw" eager /></div>
      <span className="absolute bottom-4 left-4 rounded-full bg-black/60 px-3 py-1.5 text-xs font-medium backdrop-blur">{a.name}</span>
      <span className="absolute bottom-4 right-4 rounded-full bg-black/60 px-3 py-1.5 text-xs font-medium backdrop-blur">{b.name}</span>
      <div aria-hidden className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-white" style={{ left: `${at}%` }}>
        <span className="absolute left-1/2 top-1/2 flex size-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white text-[#14181c] shadow-lg"><ChevronsLeftRight className="size-5" /></span>
      </div>
      <input type="range" min={0} max={100} value={at} onChange={(e) => setAt(Number(e.target.value))} aria-label={`Compare ${a.name} with ${b.name}`} className="absolute inset-0 size-full cursor-ew-resize touch-pan-y opacity-0" />
    </div>
  );
}

type Mode = "photo" | "live" | "compare";

export function Studio({ kind, list, open, use, saved, toggle }: { kind: KindInfo; list: Warm[]; open: (id: string) => void; use: (id: string) => void; saved: string[]; toggle: (id: string) => void }) {
  const [picked, setPicked] = React.useState<string | null>(null);
  const [other, setOther] = React.useState<string | null>(null);
  const [mode, setMode] = React.useState<Mode>("photo");
  const may = canEdit(useAuth().user);
  const now = list.find((w) => w.design.id === picked) ?? list[0];
  const d = now.design;
  // side by side only makes sense from the same spot in the same room
  const same = (t: TrendDesign) => t.kind === d.kind && (t.kind === "front" || (d.kind !== "front" && !!t.part && t.place === d.place));
  const pairs = list.filter((w) => w.design.id !== d.id && same(w.design));
  const second = pairs.find((w) => w.design.id === other) ?? pairs[0];
  const how: Mode = mode === "compare" && !second ? "photo" : mode;
  const tones = React.useMemo(() => tonesOf(d).slice(0, 6), [d]);
  const facts = d.kind === "front" ? [] : (d.facts ?? []);
  const modes: [Mode, string, typeof Box][] = [["photo", "Photo", ImageIcon], ["live", d.kind === "front" ? "3D" : "Step inside", Box], ...(pairs.length ? [["compare", "Compare", SplitSquareHorizontal] as [Mode, string, typeof Box]] : [])];
  return (
    <div className="overflow-hidden rounded-3xl bg-[#0c1013] text-white">
      <div className="grid lg:grid-cols-[minmax(0,1.9fr)_minmax(19rem,1fr)]">
        <div className="relative h-[21rem] overflow-hidden sm:h-[30rem] lg:h-[36rem]">
          {how === "live" ? (
            // the same room keeps standing while its floor or colours change
            <TrendStage key={d.kind !== "front" && d.part ? `${d.kind}${d.place}` : d.id} design={d} className="absolute inset-0" />
          ) : how === "compare" ? (
            <Compare a={d} b={second.design} />
          ) : (
            <AnimatePresence initial={false}>
              <motion.div key={d.id} className="absolute inset-0" initial={{ clipPath: "inset(0 0 0 100%)" }} animate={{ clipPath: "inset(0 0 0 0%)" }} exit={{ opacity: 0.99 }} transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}><Picture design={d} sizes="(min-width:1024px) 60vw, 100vw" eager /></motion.div>
            </AnimatePresence>
          )}
          <div role="radiogroup" aria-label="View" className="absolute left-3 top-3 flex gap-1 rounded-full bg-black/55 p-1 backdrop-blur max-sm:[&_svg]:hidden sm:left-5 sm:top-5">
            {modes.map(([id, name, Icon]) => <button key={id} type="button" role="radio" aria-checked={how === id} onClick={() => setMode(id)} className={cn("flex h-9 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-white", how === id ? "bg-white text-[#14181c]" : "hover:bg-white/15")}><Icon className="size-4" /> {name}</button>)}
          </div>
          <Save on={saved.includes(d.id)} toggle={() => toggle(d.id)} name={d.name} className="absolute right-3 top-3.5 sm:right-5 sm:top-5.5" />
        </div>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={d.id} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.22 }} className="flex flex-col gap-5 p-5 sm:p-7">
            <div>
              <p className="text-sm text-white/65"><From code={d.country} /></p>
              <h3 className="mt-0.5 font-display text-3xl font-semibold leading-tight tracking-tight">{d.name}</h3>
              <p className="mt-2 text-[15px] text-white/80">{d.about}</p>
            </div>
            <ul className={cn("grid gap-2", tones.length < 3 ? "grid-cols-2" : tones.length === 4 ? "grid-cols-4" : "grid-cols-3")}>
              {tones.map((t, i) => (
                <li key={`${t.role}${i}`} className={tones.length === 1 ? "col-span-2" : undefined}>
                  <button type="button" onClick={() => copyColour(t.color)} aria-label={`${t.role}, ${materialName(t.material)}: copy ${t.color}`} className="group block w-full text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
                    <Texture material={t.material} color={t.color} scale={0.8} className={cn("w-full rounded-lg transition group-hover:scale-[1.02]", tones.length < 3 ? "h-20" : "h-14")} />
                    <span className="mt-1 block truncate text-xs">{tones.length < 3 ? materialName(t.material) : t.role}</span>
                    <span className="block font-mono text-[11px] uppercase text-white/60">{t.color}</span>
                  </button>
                </li>
              ))}
            </ul>
            {facts.length > 0 && (
              <dl className="divide-y divide-white/12 border-y border-white/12 text-sm">
                {facts.map(([k, v]) => <div key={k} className="flex gap-4 py-2"><dt className="w-24 shrink-0 text-white/60">{k}</dt><dd>{v}</dd></div>)}
              </dl>
            )}
            {facts.length === 0 && now.why.length > 0 && (
              <ul className="divide-y divide-white/12 border-y border-white/12 text-sm">
                {now.why.slice(0, 3).map((t) => <li key={t.id} className="flex justify-between gap-4 py-2"><span>{t.name}</span><span className="tabular-nums text-white/65">{t.articles} articles <Change value={t.change} className="ml-1 !text-white" /></span></li>)}
              </ul>
            )}
            <div className="mt-auto flex flex-wrap gap-2">
              {may && <Button size="lg" onClick={() => use(d.id)}>Use in my property <ArrowRight /></Button>}
              <button type="button" onClick={() => open(d.id)} className="h-11 rounded-lg px-4 text-sm font-medium ring-1 ring-white/25 transition hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-white">All details</button>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>
      <div className="border-t border-white/10 p-3 sm:p-4">
        {how === "compare" && <p className="mb-2 px-1 text-sm text-white/70">Choose what to put beside {d.name}.</p>}
        <ul aria-label={kind.name} className="flex snap-x gap-2.5 overflow-x-auto pb-1 [scrollbar-color:rgb(255_255_255/.25)_transparent] [scrollbar-width:thin]">
          {(how === "compare" ? pairs : list).map((w) => {
            const on = how === "compare" ? w === second : w === now;
            return (
              <li key={w.design.id} className="snap-start">
                <button type="button" aria-pressed={on} onClick={() => (how === "compare" ? setOther(w.design.id) : setPicked(w.design.id))} className="group block w-36 text-left focus-visible:outline-2 focus-visible:outline-white sm:w-44">
                  <span className={cn("block h-20 overflow-hidden rounded-xl ring-2 transition sm:h-24", on ? "ring-brand" : "opacity-70 ring-transparent group-hover:opacity-100")}><Picture design={w.design} sizes="176px" className="transition duration-500 group-hover:scale-105" /></span>
                  <span className={cn("mt-1.5 block truncate px-0.5 text-[13px]", on ? "font-semibold" : "text-white/75")}>{w.design.name}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

/** Our own designs of a section, a band between the photos. */
export function KindPage({ kind, list, group, setGroup, open, use, saved, toggle }: { kind: KindInfo; list: Warm[]; group: string | null; setGroup: (g: string | null) => void; open: (id: string) => void; use: (id: string) => void; saved: string[]; toggle: (id: string) => void }) {
  const mine = list.filter((w) => w.design.kind === kind.id);
  const groups = kind.groups.map((g) => ({ ...g, n: mine.filter((w) => g.has(w.design)).length })).filter((g) => g.n > 0);
  const on = groups.find((g) => g.id === group);
  const shown = on ? mine.filter((w) => on.has(w.design)) : mine;
  return (
    <section aria-labelledby="kind-title" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <div>
          <h2 id="kind-title" className="font-display text-2xl font-semibold tracking-tight sm:text-[2rem] sm:leading-tight">Ready to build in 3D</h2>
          <p className="mt-1 text-muted-foreground">Step inside, compare two, and put one in your property with every size and finish.</p>
        </div>
        {groups.length > 1 && (
          <div role="radiogroup" aria-label={`${kind.name}: designs`} className="flex flex-wrap gap-2">
            {[{ id: "", name: "All" }, ...groups].map((g) => {
              const now = (on?.id ?? "") === g.id;
              return <button key={g.id} type="button" role="radio" aria-checked={now} onClick={() => setGroup(g.id || null)} className={cn("h-9 rounded-full border px-3.5 text-[13px] font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring", now ? "border-brand bg-brand text-brand-foreground" : "bg-card hover:bg-accent")}>{g.name}</button>;
            })}
          </div>
        )}
      </div>
      <Studio key={`${kind.id}${on?.id ?? ""}`} kind={kind} list={shown} open={open} use={use} saved={saved} toggle={toggle} />
    </section>
  );
}
