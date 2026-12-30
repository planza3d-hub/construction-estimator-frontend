"use client";
// The opening: real homes, one after the other, and a search over all of them.
import * as React from "react";
import { AnimatePresence, motion, useMotionValue, useReducedMotion, useSpring } from "framer-motion";
import { ArrowRight, Pause, Play, Presentation, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import { cn } from "@/lib/utils";
import { roomInfo, type Look, type LookRooms } from "@/lib/trends/looks";
import type { Days } from "@/lib/trends/types";
import { Ribbon } from "./bits";
import { Shot, useThere } from "./wall";

const EVERY = 6500;
/** Sections in the order they open the page. */
const FIRST = ["kitchen", "front", "tv", "pooja", "wardrobe", "ceiling", "bath"];

export function Hero({ rooms, days, setDays, open, use, present, search }: { rooms?: LookRooms; days: Days; setDays: (d: Days) => void; open: (l: Look) => void; use?: (l: Look) => void; present?: () => void; search: (q: string) => void }) {
  const still = useReducedMotion();
  const [at, setAt] = React.useState(0);
  const [playing, setPlaying] = React.useState(true);
  const [words, setWords] = React.useState("");
  const run = playing && !still;
  const all = React.useMemo(() => FIRST.flatMap((id) => rooms?.rooms.find((r) => r.id === id)?.covers.map((look) => ({ id, look })) ?? []), [rooms]);
  const there = useThere(React.useMemo(() => all.map((x) => x.look), [all]));
  const list = FIRST.flatMap((id) => all.find((x) => x.id === id && there.includes(x.look)) ?? []).slice(0, 6);
  // the room leans a little towards the pointer
  const soft = { stiffness: 60, damping: 18 };
  const [px, py] = [useSpring(useMotionValue(0), soft), useSpring(useMotionValue(0), soft)];
  React.useEffect(() => {
    if (!run || list.length < 2) return;
    const t = setTimeout(() => setAt((i) => (i + 1) % list.length), EVERY);
    return () => clearTimeout(t);
  }, [run, at, list.length]);
  const now = list[Math.min(at, list.length - 1)];
  const next = list[(at + 1) % (list.length || 1)];
  return (
    <section
      aria-label="Real homes"
      onPointerMove={(e) => {
        if (still || e.pointerType !== "mouse") return;
        const r = e.currentTarget.getBoundingClientRect();
        px.set(((e.clientX - r.left) / r.width - 0.5) * -22);
        py.set(((e.clientY - r.top) / r.height - 0.5) * -14);
      }}
      onPointerLeave={() => (px.set(0), py.set(0))}
      className="relative isolate flex min-h-[38rem] flex-col justify-between overflow-hidden rounded-3xl bg-[#0c1013] text-white sm:min-h-[44rem] short:min-h-[34rem]">
      <AnimatePresence initial={false}>
        {now && (
          <motion.div key={now.look.id} className="absolute inset-0 -z-20" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 1.1, ease: "easeInOut" }}>
            <motion.div className="size-full" style={{ x: px, y: py }} initial={{ scale: 1.12 }} animate={{ scale: 1.04 }} transition={{ duration: still ? 0 : 8, ease: "easeOut" }}>
              <Shot look={now.look} large eager />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      {/* the next one is fetched while this one is seen */}
      {next && next !== now && <link rel="preload" as="image" href={next.look.src} referrerPolicy="no-referrer" />}
      <div aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(0deg,rgb(8_11_13/.9),rgb(8_11_13/.35)_38%,transparent_62%),linear-gradient(80deg,rgb(8_11_13/.8),rgb(8_11_13/.55)_38%,transparent_70%)] max-sm:bg-[linear-gradient(0deg,rgb(8_11_13/.92),rgb(8_11_13/.6)_45%,rgb(8_11_13/.5))]" />

      <div className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-7">
        <Segmented<"7" | "30"> aria-label="Time" value={String(days) as "7" | "30"} onChange={(v) => setDays(Number(v) as Days)} options={[{ value: "7", label: "This week" }, { value: "30", label: "This month" }]} className="dark bg-black/45 text-white backdrop-blur" />
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setPlaying((v) => !v)} aria-label={run ? "Stop the pictures" : "Play the pictures"} className="flex size-9 items-center justify-center rounded-full bg-black/45 backdrop-blur transition hover:bg-black/65 focus-visible:outline-2 focus-visible:outline-white">
            {run ? <Pause className="size-4" /> : <Play className="size-4" />}
          </button>
          {present && (
            <button type="button" onClick={present} className="flex h-9 items-center gap-2 rounded-full bg-black/45 px-4 text-sm font-medium backdrop-blur transition hover:bg-black/65 focus-visible:outline-2 focus-visible:outline-white">
              <Presentation className="size-4" /> Show a client
            </button>
          )}
        </div>
      </div>

      <div className="p-4 sm:p-7">
        <h1 className="max-w-4xl font-display text-[2.6rem] font-semibold leading-[0.98] tracking-tight text-balance [font-stretch:112%] sm:text-7xl">{days === 7 ? "What the world is building this week" : "What the world is building this month"}</h1>
        <p className="mt-3 max-w-xl text-sm text-white/80 sm:text-base">{rooms?.total ? `${rooms.total.toLocaleString("en-IN")} photos of real homes from ${rooms.magazines} design magazines, with new ones every day. Find one you like and use it in your property.` : "Photos of real homes from design magazines around the world. Find one you like and use it in your property."}</p>
        <form role="search" onSubmit={(e) => { e.preventDefault(); if (words.trim()) search(words.trim()); }} className="mt-6 flex h-14 max-w-xl items-center rounded-full bg-white p-1.5 pl-5 text-[#14181c] focus-within:ring-4 focus-within:ring-white/35">
          <Search aria-hidden className="size-5 shrink-0 opacity-60" />
          <input value={words} onChange={(e) => setWords(e.target.value)} aria-label="Search photos" placeholder="Walnut kitchen with island" className="min-w-0 flex-1 bg-transparent px-3 text-base outline-none placeholder:text-[#14181c]/55" />
          <Button type="submit" size="lg" className="rounded-full">Search</Button>
        </form>
        <div className="mt-8 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <AnimatePresence mode="wait" initial={false}>
            {now && (
              <motion.div key={now.look.id} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.35 }} className="w-full max-w-sm">
                <p className="line-clamp-1 font-display text-lg font-semibold">{now.look.title}</p>
                <a href={now.look.link} target="_blank" rel="noreferrer" className="text-sm text-white/75 hover:text-white hover:underline">{now.look.by ? `${now.look.by}, ` : "Photo from "}{now.look.source}</a>
                <Ribbon colours={now.look.colours.map((c) => c[0])} className="mt-3 h-8 rounded-lg" />
                <div className="mt-3 flex gap-2">
                  {use && <Button onClick={() => use(now.look)}>Use in my property <ArrowRight /></Button>}
                  <button type="button" onClick={() => open(now.look)} className="h-10 rounded-lg px-4 text-sm font-medium ring-1 ring-white/35 transition hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-white">Open</button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
          <ul className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
            {list.map((x, i) => (
              <li key={x.look.id}>
                <button type="button" aria-current={i === at} onClick={() => setAt(i)} className={cn("relative block h-20 w-28 overflow-hidden rounded-xl text-left ring-2 transition focus-visible:outline-2 focus-visible:outline-white sm:h-24 sm:w-36", i === at ? "ring-white" : "opacity-75 ring-transparent hover:opacity-100")}>
                  <Shot look={x.look} />
                  <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/75 to-transparent" />
                  <span className="absolute inset-x-2.5 bottom-1.5 truncate text-xs font-medium">{roomInfo(x.id)?.name}</span>
                  {i === at && run && <motion.span key={`${at}bar`} aria-hidden className="absolute inset-x-0 bottom-0 h-1 origin-left bg-brand" initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: EVERY / 1000, ease: "linear" }} />}
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
