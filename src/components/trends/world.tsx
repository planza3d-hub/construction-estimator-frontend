"use client";
// Design languages by country: a globe, and what the chosen place is known for.
import * as React from "react";
import dynamic from "next/dynamic";
import { AnimatePresence, motion, useInView, useReducedMotion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { COUNTRIES, countryOf } from "@/lib/trends/countries";
import { KINDS } from "@/lib/trends/designs";
import type { Warm } from "@/lib/trends/heat";
import type { CountryCode, Pulse } from "@/lib/trends/types";
import type { Look } from "@/lib/trends/looks";
import { useLooks } from "@/hooks/trends";
import { Shot, useThere } from "./wall";
import { Change, Picture, Ribbon, Spark } from "./bits";

const Globe = dynamic(() => import("./globe-scene"), { ssr: false });

export function World({ list, pulse, open, days, openLook, all }: { list: Warm[]; pulse?: Pulse; open: (id: string) => void; days: number; openLook: (l: Look) => void; all: (c: { id: string; name: string }) => void }) {
  const [picked, setPicked] = React.useState<CountryCode>("IT");
  const box = React.useRef<HTMLDivElement>(null);
  const near = useInView(box, { margin: "300px" });
  const seen = useInView(box, { once: true, margin: "300px" });
  const still = useReducedMotion() ?? false;
  const topics = React.useMemo(() => new Map((pulse?.topics ?? []).filter((t) => t.kind === "country").map((t) => [t.id, t])), [pulse]);
  const heat = React.useMemo(() => {
    const top = Math.max(...[...topics.values()].map((t) => t.share), 1);
    return Object.fromEntries([...topics.values()].map((t) => [t.id, t.share / top]));
  }, [topics]);
  const order = [...COUNTRIES].sort((a, b) => (topics.get(b.code)?.share ?? 0) - (topics.get(a.code)?.share ?? 0));
  const c = countryOf(picked);
  const t = topics.get(picked);
  const q = useLooks({ country: picked, days }, seen);
  const photos = useThere(React.useMemo(() => q.data?.pages[0]?.looks.filter((l) => l.topics.includes(picked)) ?? [], [q.data, picked])).slice(0, 5);
  const mine = photos.length >= 3 ? [] : list.filter((w) => w.design.country === picked);
  return (
    <section id="world" aria-labelledby="world-title" className="scroll-mt-20 overflow-hidden rounded-3xl bg-[#0e1316] text-white">
      <div className="grid lg:grid-cols-[1.05fr_1fr]">
        <div className="flex flex-col p-5 sm:p-8">
          <h2 id="world-title" className="font-display text-2xl font-semibold tracking-tight sm:text-[2rem] sm:leading-tight">Design around the world</h2>
          <p className="mt-1.5 max-w-md text-sm text-white/65 sm:text-base">Turn the globe or choose a country to see how it builds.</p>
          <div ref={box} className="relative mx-auto my-2 aspect-square w-full max-w-[34rem]">{seen && <Globe picked={picked} pick={setPicked} heat={heat} still={still} active={near} />}</div>
          <ul className="flex flex-wrap gap-1.5">
            {order.map((x) => (
              <li key={x.code}>
                <button type="button" aria-pressed={x.code === picked} onClick={() => setPicked(x.code)} className={cn("h-8 rounded-full px-3 text-[13px] font-medium transition focus-visible:outline-2 focus-visible:outline-white", x.code === picked ? "bg-brand text-brand-foreground" : "bg-white/8 text-white/80 hover:bg-white/16")}>
                  {x.name}
                </button>
              </li>
            ))}
          </ul>
        </div>
        <div className="relative flex min-h-[34rem] flex-col border-white/10 p-5 max-lg:border-t sm:p-8 lg:border-l">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={picked} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }} transition={{ duration: 0.28, ease: "easeOut" }} className="flex flex-1 flex-col">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h3 className="font-display text-4xl font-semibold tracking-tight [font-stretch:115%] sm:text-5xl">{c.name}</h3>
                  <p className="mt-2 max-w-sm text-white/75">{c.signature}.</p>
                </div>
                {t && t.articles > 0 && (
                  <div className="shrink-0 text-right">
                    <Spark line={t.line} className="ml-auto h-6 w-20 text-brand" />
                    <p className="mt-1 text-sm tabular-nums">{t.articles} articles</p>
                    <p className="text-xs text-white/60">{t.change === null ? `in ${days} days` : <><Change value={t.change} className={t.change > 0 ? "text-[#7fd8a4]" : "text-white/60"} /> on the {days} days before</>}</p>
                  </div>
                )}
              </div>
              <Ribbon colours={c.colours} className="mt-5 h-12 rounded-xl" />
              {photos.length >= 3 && (
                <ul className="mt-5 grid flex-1 grid-cols-2 gap-3">
                  {photos.map((l, i) => (
                    <motion.li key={l.id} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.06 * i + 0.08 }} className={cn(photos.length % 2 === 1 && i === 0 && "col-span-2")}>
                      <button type="button" onClick={() => openLook(l)} aria-label={`Open ${l.title}`} className="group relative block h-full min-h-36 w-full overflow-hidden rounded-xl text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand" style={{ background: l.colours[0]?.[0] }}>
                        <span className="absolute inset-0 transition duration-700 ease-out group-hover:scale-105"><Shot look={l} large={photos.length % 2 === 1 && i === 0} /></span>
                        <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                        <span className="absolute inset-x-3 bottom-2.5"><span className="block truncate text-sm font-semibold">{l.title}</span><span className="block truncate text-xs text-white/70">{l.source}</span></span>
                      </button>
                    </motion.li>
                  ))}
                </ul>
              )}
              {photos.length >= 3 && <button type="button" onClick={() => all({ id: picked, name: c.name })} className="mt-4 flex h-10 items-center gap-1.5 self-start rounded-full bg-white/10 px-4 text-sm font-medium transition hover:bg-white/18 focus-visible:outline-2 focus-visible:outline-white">All photos from {c.name} <ArrowRight className="size-4" /></button>}
              <ul className={cn("mt-5 grid flex-1 grid-cols-2 gap-3", !mine.length && "hidden")}>
                {mine.slice(0, 4).map((w, i) => (
                  <motion.li key={w.design.id} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.06 * i + 0.08 }} className={cn(mine.length === 3 && i === 0 && "col-span-2", mine.length === 1 && "col-span-2")}>
                    <button type="button" onClick={() => open(w.design.id)} className="group relative block h-full min-h-36 w-full overflow-hidden rounded-xl text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
                      <span className="absolute inset-0 transition duration-700 ease-out group-hover:scale-105"><Picture design={w.design} sizes="(min-width:1024px) 24vw, 48vw" /></span>
                      <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-transparent" />
                      <span className="absolute inset-x-3 bottom-2.5 flex items-end justify-between gap-2">
                        <span className="min-w-0"><span className="block text-xs text-white/70">{KINDS.find((k) => k.id === w.design.kind)?.one}</span><span className="block truncate text-sm font-semibold">{w.design.name}</span></span>
                        <ArrowRight className="size-4 shrink-0 -translate-x-1 opacity-0 transition group-hover:translate-x-0 group-hover:opacity-100" />
                      </span>
                    </button>
                  </motion.li>
                ))}
              </ul>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}
