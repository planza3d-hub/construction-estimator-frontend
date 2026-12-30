"use client";
// The material board: samples you can almost touch, with how much is written about them.
import * as React from "react";
import { motion, useMotionValue, useSpring, useTransform } from "framer-motion";
import { cn } from "@/lib/utils";
import type { Pulse } from "@/lib/trends/types";
import { Change, Section, Spark, Texture } from "./bits";

const BOARD: { id: string; name: string; material: string; color: string; use: string; care: string }[] = [
  { id: "walnut", name: "Walnut", material: "walnut", color: "#7b5438", use: "Kitchens, TV walls, wardrobes", care: "Veneer on ply; oil or matte PU" },
  { id: "marble", name: "Marble", material: "marble_white", color: "#ece9e4", use: "Worktops, mandirs, TV slabs", care: "Seal yearly, keep off lemon and turmeric" },
  { id: "brass", name: "Brass", material: "metal", color: "#b8935a", use: "Handles, taps, lamps, inlay", care: "Leave unlacquered to age, or PVD to stay bright" },
  { id: "travertine", name: "Travertine", material: "travertine", color: "#d9c8ad", use: "Baths, floors, wash stands", care: "Fill the pores and seal in wet rooms" },
  { id: "oak", name: "Oak", material: "oak", color: "#cbaa7c", use: "Quiet kitchens, beds, slats", care: "Matte finish keeps it from turning yellow" },
  { id: "tile", name: "Glazed tile", material: "tile", color: "#5f9a98", use: "Splashbacks, shower walls", care: "Epoxy grout where it gets oily" },
  { id: "limewash", name: "Limewash", material: "texture_paint", color: "#d9a684", use: "Feature walls, arches", care: "Touch up in patches; not behind the stove" },
  { id: "teak", name: "Teak", material: "teak", color: "#935a33", use: "Mandirs, doors, louvres outside", care: "Oil twice a year outdoors" },
  { id: "stone", name: "Natural stone", material: "stone", color: "#b8a385", use: "House fronts, compound walls", care: "Water repellent before the first monsoon" },
  { id: "velvet", name: "Velvet", material: "velvet", color: "#5f2430", use: "One sofa or headboard", care: "Vacuum with the pile; keep from hard sun" },
  { id: "boucle", name: "Bouclé", material: "boucle", color: "#ece6da", use: "Rounded sofas, armchairs", care: "Not for cats; loose covers help" },
  { id: "brick", name: "Exposed brick", material: "brick", color: "#a65a40", use: "Fronts, screens, one inner wall", care: "Clear silicone coat outside" },
  { id: "concrete", name: "Concrete", material: "stone_sheet", color: "#b5b1a9", use: "Fronts, plain living rooms", care: "Microcement gives the look at 3 mm" },
  { id: "cane", name: "Cane", material: "weave", color: "#d2ae78", use: "Bed heads, shutters, chairs", care: "Mist lightly in dry months" },
];

function Sample({ b, wide, share, change, line, articles, onPick }: { b: (typeof BOARD)[number]; wide: boolean; share?: number; change: number | null; line: (number | null)[]; articles: number; onPick: () => void }) {
  const [x, y] = [useMotionValue(0.5), useMotionValue(0.5)];
  const soft = { stiffness: 220, damping: 22 };
  const rx = useSpring(useTransform(y, [0, 1], [7, -7]), soft);
  const ry = useSpring(useTransform(x, [0, 1], [-7, 7]), soft);
  const sx = useTransform(x, (v) => `${v * 100}%`);
  const sy = useTransform(y, (v) => `${v * 100}%`);
  const light = useTransform([sx, sy], ([a, c]) => `radial-gradient(22rem circle at ${a} ${c}, rgb(255 255 255 / .38), transparent 60%)`);
  return (
    <motion.li
      className={cn("[perspective:900px]", wide && "sm:col-span-2")}
      onPointerMove={(e) => {
        if (e.pointerType !== "mouse") return;
        const r = e.currentTarget.getBoundingClientRect();
        x.set((e.clientX - r.left) / r.width);
        y.set((e.clientY - r.top) / r.height);
      }}
      onPointerLeave={() => (x.set(0.5), y.set(0.5))}
    >
      <motion.button type="button" onClick={onPick} aria-label={`${b.name}: show rooms with it`} style={{ rotateX: rx, rotateY: ry }} className="group relative block h-60 w-full ring-1 ring-black/8 dark:ring-white/10 overflow-hidden rounded-2xl text-left shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
        <Texture material={b.material} color={b.color} className="absolute inset-0" />
        <motion.span aria-hidden className="absolute inset-0 opacity-0 mix-blend-soft-light transition-opacity duration-300 group-hover:opacity-100" style={{ background: light }} />
        <span className="absolute inset-x-2 bottom-2 rounded-xl bg-card/95 p-3 text-card-foreground">
          <span className="flex items-baseline justify-between gap-2"><span className="truncate font-display text-base font-semibold">{b.name}</span>{share !== undefined && <Change value={change} className="text-xs" />}</span>
          <span className="block truncate text-xs text-muted-foreground">{b.use}</span>
          <span className="grid grid-rows-[0fr] transition-[grid-template-rows] duration-300 group-hover:grid-rows-[1fr] group-focus-visible:grid-rows-[1fr] max-sm:grid-rows-[1fr]">
            <span className="overflow-hidden">
              <span className="mt-2 block text-xs">{b.care}</span>
              <span className="mt-1.5 flex items-center justify-between text-xs text-muted-foreground">
                <span>{articles > 0 ? `${articles} articles, ` : ""}see the rooms</span>
                <Spark line={line} className="h-4 w-14 text-foreground" />
              </span>
            </span>
          </span>
        </span>
      </motion.button>
    </motion.li>
  );
}

export function Materials({ pulse, pick }: { pulse?: Pulse; pick: (t: { id: string; name: string }) => void }) {
  const topics = new Map((pulse?.topics ?? []).map((t) => [t.id, t]));
  const list = [...BOARD].sort((a, b) => (topics.get(b.id)?.share ?? 0) - (topics.get(a.id)?.share ?? 0));
  return (
    <Section id="materials" title="Material board" text="Sorted by how much is written about each. Choose one to see real rooms with it.">
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
        {list.map((b, i) => {
          const t = topics.get(b.id);
          return <Sample key={b.id} b={b} wide={i < 2} share={t?.share} change={t?.change ?? null} line={t?.line ?? []} articles={t?.articles ?? 0} onPick={() => pick({ id: b.id, name: b.name })} />;
        })}
      </ul>
    </Section>
  );
}
