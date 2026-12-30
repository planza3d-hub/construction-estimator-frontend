"use client";
// Full-screen slides for a client: one photo or design at a time, nothing else.
import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Dialog as D } from "radix-ui";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { savedId, type Look } from "@/lib/trends/looks";
import { materialName, tonesOf } from "@/lib/trends/spec";
import type { TrendDesign } from "@/lib/trends/types";
import { From, Picture, Save, Texture } from "./bits";
import { Shot, useThere } from "./wall";

export type Slide = Look | TrendDesign;
const isLook = (s: Slide): s is Look => "src" in s;

export function Present({ list: every, open, onClose, saved, toggle }: { list: Slide[]; open: boolean; onClose: () => void; saved: string[]; toggle: (id: string) => void }) {
  const [at, setAt] = React.useState(0);
  const box = React.useRef<HTMLDivElement>(null);
  const looks = useThere(React.useMemo(() => every.filter(isLook), [every]));
  const list = every.filter((s) => !isLook(s) || looks.includes(s));
  const s = list[at % (list.length || 1)];
  const move = (n: number) => setAt((i) => (i + n + list.length) % list.length);
  if (!s) return null;
  const id = isLook(s) ? savedId(s.id) : s.id;
  const name = isLook(s) ? s.title : s.name;
  const next = list[(at + 1) % list.length];
  return (
    <D.Root open={open} onOpenChange={(o) => { if (!o) { if (document.fullscreenElement) void document.exitFullscreen(); onClose(); } }}>
      <D.Portal>
        <D.Content ref={box} aria-describedby={undefined} onOpenAutoFocus={() => void box.current?.requestFullscreen?.().catch(() => undefined)} onKeyDown={(e) => { if (e.key === "ArrowRight" || e.key === " ") { e.preventDefault(); move(1); } if (e.key === "ArrowLeft") move(-1); }} className="fixed inset-0 z-50 overflow-hidden bg-[#0c1013] text-white focus:outline-none">
          <AnimatePresence initial={false}>
            <motion.div key={id} className="absolute inset-0" initial={{ opacity: 0, scale: 1.04 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.8 }}>
              {isLook(s) ? (
                <>
                  {/* a tall photo stands in front of its own colours */}
                  <span aria-hidden className="absolute inset-0 scale-110 blur-3xl brightness-50"><Shot look={s} eager /></span>
                  <Shot look={s} large eager className={s.w / s.h > 1.2 ? "relative" : "relative object-contain"} />
                </>
              ) : (
                <Picture design={s} sizes="100vw" eager />
              )}
            </motion.div>
          </AnimatePresence>
          {next && isLook(next) && <link rel="preload" as="image" href={next.src} referrerPolicy="no-referrer" />}
          <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent via-50%" />
          <div className="absolute inset-x-5 bottom-6 flex flex-wrap items-end justify-between gap-6 sm:inset-x-10 sm:bottom-10">
            <div className="max-w-2xl">
              <p className="text-white/75">{isLook(s) ? `Photo from ${s.source}` : <From code={s.country} />}</p>
              <D.Title className={isLook(s) ? "line-clamp-3 font-display text-2xl font-semibold tracking-tight sm:text-4xl" : "font-display text-4xl font-semibold tracking-tight sm:text-6xl"}>{name}</D.Title>
              {!isLook(s) && <p className="mt-2 text-white/85 sm:text-lg">{s.about}</p>}
            </div>
            <ul className="flex gap-3">
              {(isLook(s) ? s.colours.slice(0, 5).map(([color]) => ({ color, material: "paint" })) : tonesOf(s).slice(0, 5)).map((t, i) => (
                <motion.li key={`${id}${i}`} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 + i * 0.07 }} className="w-14 sm:w-20"><Texture material={t.material} color={t.color} scale={0.8} className="h-14 rounded-xl sm:h-20" /><span className="mt-1.5 block truncate text-xs uppercase text-white/85">{isLook(s) ? t.color : <span className="normal-case">{materialName(t.material)}</span>}</span></motion.li>
              ))}
            </ul>
          </div>
          <div className="absolute right-4 top-4 flex items-center gap-2">
            <span className="rounded-full bg-black/45 px-3 py-2 text-xs tabular-nums backdrop-blur">{(at % list.length) + 1} of {list.length}</span>
            <Save on={saved.includes(id)} toggle={() => toggle(id)} name={name} />
            {([["Back", ChevronLeft, -1], ["Next", ChevronRight, 1]] as const).map(([name, Icon, n]) => <button key={name} type="button" aria-label={name} onClick={() => move(n)} className="flex size-9 items-center justify-center rounded-full bg-black/45 backdrop-blur transition hover:bg-black/70 focus-visible:outline-2 focus-visible:outline-white"><Icon className="size-5" /></button>)}
            <D.Close aria-label="Close" className="flex size-9 items-center justify-center rounded-full bg-black/45 backdrop-blur transition hover:bg-black/70 focus-visible:outline-2 focus-visible:outline-white"><X className="size-4" /></D.Close>
          </div>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
