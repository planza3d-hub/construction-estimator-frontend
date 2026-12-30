"use client";
// The way around: a bar that stays on top, and the sections as large photos.
import * as React from "react";
import { motion } from "framer-motion";
import { ArrowUpRight, Armchair, Baby, Bath, BedDouble, BookOpen, Building2, Car, CookingPot, DoorOpen, Footprints, Grid2x2, Heart, Lamp, LayoutGrid, PaintRoller, Shirt, Sparkle, SwatchBook, TreePalm, Utensils, WashingMachine } from "lucide-react";
import { cn } from "@/lib/utils";
import { COMBOS } from "@/lib/trends/combos";
import { ROOMS, type Look, type LookRooms, type RoomId } from "@/lib/trends/looks";
import type { Pulse } from "@/lib/trends/types";
import { Change, Section } from "./bits";
import { Shares } from "./lab";
import { Shot, useThere } from "./wall";

export type Where = "all" | "saved" | "colours" | RoomId;
export const ICON: Record<Where, typeof Bath> = { all: LayoutGrid, saved: Heart, colours: SwatchBook, kitchen: CookingPot, tv: Armchair, wardrobe: Shirt, pooja: Sparkle, bath: Bath, front: Building2, floor: Grid2x2, ceiling: Lamp, paint: PaintRoller, bedroom: BedDouble, dining: Utensils, stairs: Footprints, door: DoorOpen, balcony: TreePalm, parking: Car, utility: WashingMachine, kids: Baby, study: BookOpen };
export const isWhere = (v: string | null): v is Where => !!v && Object.hasOwn(ICON, v);

export function SectionBar({ where, go, saved }: { where: Where; go: (w: Where) => void; saved: number }) {
  const list: { id: Where; name: string }[] = [{ id: "all", name: "Overview" }, { id: "saved", name: saved ? `Saved (${saved})` : "Saved" }, { id: "colours", name: "Colours" }, ...ROOMS.map((k) => ({ id: k.id as Where, name: k.name }))];
  const box = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    // bring the open section into view without moving the page
    const b = box.current;
    const on = b?.querySelector<HTMLElement>("[aria-current=page]");
    if (b && on) b.scrollTo({ left: on.offsetLeft - b.clientWidth / 2 + on.clientWidth / 2, behavior: "smooth" });
  }, [where]);
  return (
    <nav aria-label="Trend sections" className="sticky top-14 z-20 -mx-4 bg-background/85 px-4 py-2 backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
      <div ref={box} className="relative flex gap-1 overflow-x-auto rounded-full bg-muted p-1 [mask-image:linear-gradient(90deg,#000_calc(100%-3rem),transparent)] [scrollbar-width:none]">
        {list.map(({ id, name }) => {
          const Icon = ICON[id];
          const on = where === id;
          return (
            <button key={id} type="button" aria-current={on ? "page" : undefined} onClick={() => go(id)} className={cn("relative flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-3.5 text-sm font-medium transition-colors last:mr-10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring", on ? "text-white dark:text-[#14181c]" : "text-muted-foreground hover:text-foreground")}>
              {on && <motion.span layoutId="trend-section" className="absolute inset-0 rounded-full bg-[#14181c] dark:bg-brand" transition={{ type: "spring", bounce: 0.16, duration: 0.45 }} />}
              <Icon className="relative size-4" /> <span className="relative">{name}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

/** Places in the grid: a few large tiles among small ones. */
const SPAN: Partial<Record<Where, string>> = { kitchen: "sm:col-span-2 sm:row-span-2", front: "sm:col-span-2 sm:row-span-2", floor: "sm:col-span-2", tv: "sm:col-span-2", balcony: "sm:col-span-2", bedroom: "sm:col-span-2", stairs: "sm:col-span-2", paint: "sm:col-span-2" };

function Faces({ list, big }: { list: Look[]; big: boolean }) {
  const there = useThere(list);
  return there.slice(0, 2).map((l, n) => <span key={l.id} className={cn("absolute inset-0 -z-10 transition duration-700 ease-out group-hover:scale-105", n === 1 && "opacity-0 group-hover:opacity-100")}><Shot look={l} large={big} /></span>);
}

export function SectionIndex({ rooms, pulse, go }: { rooms?: LookRooms; pulse?: Pulse; go: (w: Where) => void }) {
  return (
    <Section id="sections" title="What are you choosing?" text="Every section is a wall of real photos, sorted by kind.">
      <ul className="grid auto-rows-[11rem] grid-flow-dense grid-cols-2 gap-3 sm:auto-rows-[12.5rem] sm:gap-4 lg:grid-cols-4">
        {ROOMS.map((k, i) => {
          const mine = rooms?.rooms.find((r) => r.id === k.id);
          const heat = pulse?.topics.find((t) => t.id === k.id);
          const Icon = ICON[k.id];
          return (
            <motion.li key={k.id} className={SPAN[k.id]} initial={{ opacity: 0, y: 26 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-40px" }} transition={{ duration: 0.5, delay: (i % 4) * 0.06, ease: "easeOut" }}>
              <button type="button" onClick={() => go(k.id)} className="group relative isolate block size-full overflow-hidden rounded-2xl bg-[#0c1013] text-left text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                <Faces list={mine?.covers ?? []} big={!!SPAN[k.id]} />
                <span aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-black/80 via-black/10 via-60% to-transparent" />
                <span className="absolute right-3 top-3 flex size-9 items-center justify-center rounded-full bg-black/45 backdrop-blur transition group-hover:bg-brand group-hover:text-brand-foreground"><Icon className="size-4 transition group-hover:scale-0" /><ArrowUpRight className="absolute size-4 scale-0 transition group-hover:scale-100" /></span>
                <span className="absolute inset-x-4 bottom-3.5 flex items-end justify-between gap-3">
                  <span>
                    <span className={cn("block font-display font-semibold tracking-tight", SPAN[k.id] ? "text-2xl sm:text-3xl" : "text-lg sm:text-xl")}>{k.name}</span>
                    {!!mine?.count && <span className="block text-xs tabular-nums text-white/80 sm:text-sm">{mine.count.toLocaleString("en-IN")} photos</span>}
                  </span>
                  {SPAN[k.id] && heat && heat.articles > 0 && <span className="hidden text-right text-xs text-white/80 sm:block">{heat.articles} articles <Change value={heat.change} className="!text-white" /></span>}
                </span>
              </button>
            </motion.li>
          );
        })}
        <motion.li className="col-span-2" initial={{ opacity: 0, y: 26 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.5, delay: 0.12 }}>
          <button type="button" onClick={() => go("colours")} className="group relative flex size-full flex-col overflow-hidden rounded-2xl bg-[#0c1013] text-left text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
            <span className="flex min-h-0 flex-1 flex-col">
              {COMBOS.slice(0, 4).map((c) => <Shares key={c.id} c={c} className="flex-1 transition-[flex-grow] duration-500 hover:grow-[2] group-hover:[&:nth-child(2)]:grow-[1.8]" />)}
            </span>
            <span className="px-4 py-3">
              <span className="block font-display text-lg font-semibold tracking-tight sm:text-xl">Colour combinations</span>
              <span className="block text-xs text-white/75 sm:text-sm">{COMBOS.length} combinations, in real rooms and in 3D</span>
            </span>
          </button>
        </motion.li>
      </ul>
    </Section>
  );
}
