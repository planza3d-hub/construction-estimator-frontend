"use client";
// Colour combinations as they look in real homes.
import * as React from "react";
import { motion, useInView } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { useLooks } from "@/hooks/trends";
import { cn } from "@/lib/utils";
import { COMBOS, type Combo } from "@/lib/trends/combos";
import type { Look } from "@/lib/trends/looks";
import { Section } from "./bits";
import { Shares } from "./lab";
import { Shot, useThere } from "./wall";

export const colourOf = (c: Combo) => [c.base, c.second].join(",");

function Pair({ c, on, pick, openLook }: { c: Combo; on: boolean; pick: () => void; openLook: (l: Look) => void }) {
  const box = React.useRef<HTMLLIElement>(null);
  const near = useInView(box, { once: true, margin: "300px" });
  const q = useLooks({ colour: colourOf(c) }, near);
  const list = useThere(q.data?.pages[0]?.looks ?? []).slice(0, 3);
  return (
    <motion.li ref={box} initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-30px" }} transition={{ duration: 0.45 }} className={cn("overflow-hidden rounded-2xl border bg-card transition", on && "ring-2 ring-foreground")}>
      <div className="grid h-60 grid-cols-3 grid-rows-2 gap-0.5" style={{ background: c.base }}>
        {list.map((l, i) => <button key={l.id} type="button" onClick={() => openLook(l)} aria-label={`Open ${l.title}`} className={cn("group overflow-hidden focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white", i === 0 && "col-span-2 row-span-2")} style={{ background: l.colours[0]?.[0] }}><Shot look={l} className="transition-[opacity,transform] duration-700 group-hover:scale-105" /></button>)}
      </div>
      <Shares c={c} className="h-8" />
      <button type="button" onClick={pick} className="group flex w-full items-start justify-between gap-3 p-4 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring">
        <span><span className="block font-display text-lg font-semibold tracking-tight">{c.name}</span><span className="mt-0.5 block text-sm text-muted-foreground">{c.why}</span></span>
        <span className="mt-1 flex shrink-0 items-center gap-1 text-sm font-medium tabular-nums">{q.data?.pages[0]?.total ? `${q.data.pages[0].total} photos` : ""} <ArrowRight className="size-4 transition group-hover:translate-x-0.5" /></span>
      </button>
    </motion.li>
  );
}

export function Pairs({ colour, pick, openLook }: { colour?: string; pick: (colour: string) => void; openLook: (l: Look) => void }) {
  return (
    <Section id="combinations" title="Colour combinations in real homes" text="Each one with rooms that wear it. Choose one to see them all.">
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{COMBOS.map((c) => <Pair key={c.id} c={c} on={colour === colourOf(c)} pick={() => pick(colourOf(c))} openLook={openLook} />)}</ul>
    </Section>
  );
}
