"use client";
// Colour lab: a room in 3D that takes on each combination at once.
import * as React from "react";
import { motion, useInView } from "framer-motion";
import { ArrowRight, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { COMBOS, paint, type Combo } from "@/lib/trends/combos";
import { trendOf } from "@/lib/trends/designs";
import { strength } from "@/lib/trends/heat";
import type { Pulse, RoomTrend } from "@/lib/trends/types";
import { Change, copyColour, Section, Texture } from "./bits";
import { TrendStage } from "./stage";

const ROOMS = [
  ["Kitchen", "cotswold-sage"],
  ["Living room", "hygge-butter"],
  ["Bedroom", "bondi"],
  ["TV wall", "bombay-media"],
] as const;

/** 60, 30 and 10 percent, then wood and metal. */
export function Shares({ c, className }: { c: Combo; className?: string }) {
  return (
    <span aria-hidden className={cn("flex overflow-hidden", className)}>
      <span className="basis-[48%]" style={{ background: c.base }} />
      <span className="basis-[24%]" style={{ background: c.second }} />
      <span className="basis-[8%]" style={{ background: c.accent }} />
      <Texture material={c.wood.material} color={c.wood.color} scale={0.5} className="basis-[13%]" />
      <Texture material="metal" color={c.metal} className="basis-[7%]" />
    </span>
  );
}

export function Lab({ pulse, open }: { pulse?: Pulse; open: (id: string, combo?: string) => void }) {
  const [room, setRoom] = React.useState<string>(ROOMS[0][1]);
  const list = React.useMemo(() => {
    const topics = pulse?.topics ?? [];
    if (!pulse?.articles) return COMBOS;
    const heat = (c: Combo) => c.tags.reduce((s, id) => s + (topics.find((t) => t.id === id) ? strength(topics.find((t) => t.id === id)!, topics) : 0), 0) / c.tags.length + (c.source ? 0.25 : 0);
    return [...COMBOS].sort((a, b) => heat(b) - heat(a));
  }, [pulse]);
  const [chosen, setChosen] = React.useState<string | null>(null);
  const c = COMBOS.find((x) => x.id === chosen) ?? list[0];
  const design = React.useMemo(() => paint(trendOf(room) as RoomTrend, c), [room, c]);
  const box = React.useRef<HTMLDivElement>(null);
  const seen = useInView(box, { once: true, margin: "200px" });
  const main = pulse?.topics.find((t) => t.id === c.tags[0]);
  const parts: [string, string, string, string][] = [
    ["60%", "Walls and large pieces", c.base, "paint"],
    ["30%", "Cabinets, chairs, curtains", c.second, "matte"],
    ["10%", "Cushions and art", c.accent, "velvet"],
    ["", c.wood.material === "oak" ? "Oak" : c.wood.material === "teak" ? "Teak" : "Walnut", c.wood.color, c.wood.material],
    ["", "Metal", c.metal, "metal"],
  ];
  return (
    <Section id="colours" title="Colour lab" text="Pick a combination and the room repaints itself in 3D. Walk around in it.">
      <div className="grid overflow-hidden rounded-3xl border bg-card lg:grid-cols-[minmax(0,1.55fr)_minmax(20rem,1fr)]">
        <div ref={box} className="relative min-h-[24rem] bg-[#0c1013] sm:min-h-[34rem]">
          {seen && <TrendStage key={room} design={design} className="absolute inset-0" />}
          <div role="radiogroup" aria-label="Room to colour" className="absolute left-3 top-3 flex max-w-[calc(100%-1.5rem)] gap-1 overflow-x-auto rounded-full bg-black/55 p-1 backdrop-blur [scrollbar-width:none]">
            {ROOMS.map(([name, id]) => (
              <button key={id} type="button" role="radio" aria-checked={room === id} onClick={() => setRoom(id)} className={cn("h-8 whitespace-nowrap rounded-full px-3 text-xs font-medium text-white transition focus-visible:outline-2 focus-visible:outline-white", room === id ? "bg-white !text-[#14181c]" : "hover:bg-white/15")}>{name}</button>
            ))}
          </div>
        </div>
        <div className="flex flex-col gap-5 p-5 sm:p-6">
          <div>
            <h3 className="font-display text-2xl font-semibold tracking-tight">{c.name}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{c.why}{c.source && <> <a href={c.source.link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-foreground underline underline-offset-2">{c.source.name} <ExternalLink className="size-3" /></a></>}</p>
            {main && main.articles > 0 && <p className="mt-2 text-sm"><Change value={main.change} /> <span className="text-muted-foreground">{main.name}, in {main.articles} articles of the last {pulse!.days} days</span></p>}
          </div>
          <ul className="space-y-1.5">
            {parts.map(([share, name, color, material]) => (
              <li key={name}>
                <button type="button" onClick={() => copyColour(color)} className="group flex w-full items-center gap-3 rounded-lg p-1 text-left transition hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring">
                  <motion.span layout className="block"><Texture material={material} color={color} scale={0.5} className="h-9 w-16 rounded-md" /></motion.span>
                  <span className="min-w-0 flex-1 truncate text-sm">{share && <span className="mr-1.5 font-semibold tabular-nums">{share}</span>}{name}</span>
                  <span className="font-mono text-xs uppercase text-muted-foreground group-hover:text-foreground">{color}</span>
                </button>
              </li>
            ))}
          </ul>
          <Button className="mt-auto self-start" onClick={() => open(room, c.id)}>Use these colours <ArrowRight /></Button>
        </div>
        <ul className="flex gap-2 overflow-x-auto border-t p-3 lg:col-span-2 lg:grid lg:grid-cols-6 lg:overflow-visible">
          {list.map((x) => (
            <li key={x.id} className="w-40 shrink-0 lg:w-auto">
              <button type="button" aria-pressed={x.id === c.id} onClick={() => setChosen(x.id)} className={cn("block w-full overflow-hidden rounded-xl border-2 text-left transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring", x.id === c.id ? "border-foreground" : "border-transparent hover:border-input")}>
                <Shares c={x} className="h-14" />
                <span className="block truncate px-2 py-1.5 text-[13px] font-medium">{x.name}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </Section>
  );
}
