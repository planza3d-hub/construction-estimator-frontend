"use client";
// Cards of designs: the warmest of all kinds, those of a topic, or the saved ones.
import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Flame, Presentation, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { Warm } from "@/lib/trends/heat";
import { paletteOf } from "@/lib/trends/spec";
import type { Look } from "@/lib/trends/looks";
import { From, Picture, Ribbon, Save, Section } from "./bits";
import { Masonry, useThere, type LookActs } from "./wall";

export function Card({ w, open, saved, toggle, big, rank }: { w: Warm; open: (id: string) => void; saved: boolean; toggle: () => void; big?: boolean; rank?: number }) {
  const d = w.design;
  const palette = React.useMemo(() => paletteOf(d), [d]);
  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-2xl bg-[#0c1013] text-white">
      <button type="button" onClick={() => open(d.id)} aria-label={`Open ${d.name}`} className="relative block min-h-0 flex-1 overflow-hidden text-left focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-brand">
        <span className="absolute inset-0 transition duration-700 ease-out group-hover:scale-[1.045]"><Picture design={d} sizes={big ? "(min-width:1280px) 50vw, 100vw" : "(min-width:1280px) 25vw, (min-width:640px) 50vw, 100vw"} /></span>
        <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/5 via-45% to-black/25" />
        <span className={cn("absolute inset-x-4 bottom-3", big && "sm:inset-x-6 sm:bottom-5")}>
          <span className="block text-xs text-white/75"><From code={d.country} /></span>
          <span className={cn("block font-display font-semibold tracking-tight", big ? "text-2xl sm:text-3xl" : "text-lg")}>{d.name}</span>
          <span className={cn("text-sm text-white/80", big ? "mt-1 line-clamp-2 max-w-lg" : "line-clamp-2 max-h-0 opacity-0 transition-all duration-300 group-focus-within:max-h-12 group-focus-within:opacity-100 group-hover:max-h-12 group-hover:opacity-100 max-sm:max-h-12 max-sm:opacity-100")}>{d.about}</span>
        </span>
      </button>
      {w.score !== null && (
        <span className="absolute left-3 top-3 flex h-7 items-center gap-1 rounded-full bg-black/50 pl-2 pr-2.5 text-xs font-semibold tabular-nums backdrop-blur" title={`Heat ${w.score} of 100: how much the magazines write about ${w.why.slice(0, 3).map((t) => t.name.toLowerCase()).join(", ")}`}>
          <Flame className={cn("size-3.5", w.score > 74 ? "fill-brand text-brand" : "text-white/70")} /> {w.score}
          {rank !== undefined && rank < 3 && <span className="ml-0.5 font-normal text-white/75">No. {rank + 1}</span>}
        </span>
      )}
      <Save on={saved} toggle={toggle} name={d.name} className="absolute right-3 top-3" />
      <Ribbon colours={palette} className={cn("h-2.5 shrink-0 transition-[height] duration-300 group-hover:h-8", big && "h-3")} />
    </article>
  );
}

function Grid({ list, open, saved, toggle, ranks }: { list: Warm[]; open: (id: string) => void; saved: string[]; toggle: (id: string) => void; ranks?: boolean }) {
  return (
    <ul className="grid auto-rows-[17rem] grid-flow-dense grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
      <AnimatePresence mode="popLayout" initial={false}>
        {list.map((w, i) => (
          <motion.li key={w.design.id} layout initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.96 }} transition={{ duration: 0.35, ease: "easeOut" }} className={cn(i === 0 && "sm:col-span-2 sm:row-span-2")}>
            <Card w={w} open={open} saved={saved.includes(w.design.id)} toggle={() => toggle(w.design.id)} big={i === 0} rank={ranks ? i : undefined} />
          </motion.li>
        ))}
      </AnimatePresence>
    </ul>
  );
}

export function Gallery({ list, days, topic, clearTopic, open, saved, toggle }: { list: Warm[]; days: number; topic: { id: string; name: string } | null; clearTopic: () => void; open: (id: string) => void; saved: string[]; toggle: (id: string) => void }) {
  const [all, setAll] = React.useState(false);
  // at most two of a kind among the first, or one colour of the month fills the page
  const mixed = React.useMemo(() => {
    const n = new Map<string, number>();
    const first = list.filter((w) => {
      const k = (n.get(w.design.kind) ?? 0) + 1;
      n.set(w.design.kind, k);
      return k <= 2;
    });
    return first.slice(0, 9);
  }, [list]);
  const found = topic ? list.filter((w) => w.design.tags.includes(topic.id)) : list;
  const shown = topic || all ? found : mixed;
  return (
    <Section
      id="designs"
      title={topic ? `Ready to build with ${topic.name.toLowerCase()}` : "Ready to build in 3D"}
      text={`Our own designs after what is in fashion ${days === 7 ? "this week" : "this month"}. Walk through one, then put it in your rooms.`}
      aside={topic && <button type="button" onClick={clearTopic} className="flex h-10 items-center gap-1.5 rounded-full border bg-card px-4 text-sm font-medium transition hover:bg-accent">{topic.name} <X className="size-3.5" /><span className="sr-only">Remove this filter</span></button>}
    >
      {found.length ? <Grid list={shown} open={open} saved={saved} toggle={toggle} ranks={!topic} /> : <p className="rounded-2xl border border-dashed p-10 text-center text-sm text-muted-foreground">No design uses it yet.</p>}
      {found.length > shown.length && (
        <div className="text-center"><button type="button" onClick={() => setAll(true)} className="h-11 rounded-full border border-input bg-card px-6 text-sm font-medium transition hover:bg-accent">Show all {found.length} designs</button></div>
      )}
    </Section>
  );
}

export function Saved({ list, open, saved, toggle, present, photos, acts }: { list: Warm[]; open: (id: string) => void; saved: string[]; toggle: (id: string) => void; present: () => void; photos: Look[]; acts: LookActs }) {
  const mine = list.filter((w) => saved.includes(w.design.id));
  const there = useThere(photos);
  const n = mine.length + there.length;
  return (
    <Section id="saved" title="Saved" text="Your shortlist, kept in this browser. Show it to a client as full-screen slides." aside={n > 1 && <Button onClick={present}><Presentation /> Show a client</Button>}>
      {there.length > 0 && <Masonry list={there} acts={acts} />}
      {mine.length > 0 && <h3 className="font-display text-xl font-semibold tracking-tight">Ready to build in 3D</h3>}
      {mine.length ? <Grid list={mine} open={open} saved={saved} toggle={toggle} /> : !n && <p className="rounded-2xl border border-dashed p-12 text-center text-sm text-muted-foreground">Nothing saved yet. Press the heart on a photo or design to keep it here.</p>}
    </Section>
  );
}
