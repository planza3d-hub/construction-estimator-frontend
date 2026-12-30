"use client";
// One real photo: large, with its colours, its source, more like it, and the
// way into the customer's own property.
import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Dialog as D } from "radix-ui";
import { ArrowRight, Copy, ExternalLink, Heart, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useExactCopy, useLooks } from "@/hooks/trends";
import { canEdit, useAuth } from "@/lib/auth";
import { formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import { countryOf } from "@/lib/trends/countries";
import { coloursOf, kindName, nearest, roomInfo, savedId, type Look } from "@/lib/trends/looks";
import type { Heat } from "@/lib/trends/types";
import { copyColour, Picture } from "./bits";
import { Use } from "./detail";
import { Masonry, Shot, useThere, type LookActs } from "./wall";

function Body({ look, acts, topics, use, section, pickKind, pickTopic }: { look: Look; acts: LookActs; topics: Heat[]; use: boolean; section: string | null; pickKind: (room: string, kind: string) => void; pickTopic: (t: { id: string; name: string }) => void }) {
  const [step, setStep] = React.useState<"look" | "use">(use ? "use" : "look");
  const info = roomInfo(section && look.rooms.includes(section) ? section : look.rooms[0]);
  const design = React.useMemo(() => nearest(look, info), [look, info]);
  const combo = React.useMemo(() => coloursOf(look), [look]);
  const copy = useExactCopy();
  const may = canEdit(useAuth().user);
  const more = useLooks({ like: look.id });
  const like = useThere(React.useMemo(() => (more.data?.pages ?? []).flatMap((p) => p.looks), [more.data]));
  const on = acts.saved.includes(savedId(look.id));
  const country = look.topics.find((t) => /^[A-Z]{2}$/.test(t));
  const named = look.topics.filter((t) => t !== country).flatMap((t) => topics.find((x) => x.id === t) ?? []);
  const scroll = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => { scroll.current?.scrollTo({ top: 0 }); }, [look.id]);
  return (
    <div ref={scroll} className="h-full overflow-y-auto lg:grid lg:grid-cols-[minmax(0,1fr)_25rem] lg:items-start">
      <div className="bg-[#0c1013]">
        <motion.div key={look.id} initial={{ opacity: 0, scale: 1.02 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.45, ease: "easeOut" }} className="relative mx-auto flex max-h-[62vh] items-center justify-center overflow-hidden lg:max-h-[84vh]" style={{ aspectRatio: `${look.w} / ${look.h}` }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- the small one is there at once, the large one comes over it */}
          <img src={look.small} alt="" aria-hidden referrerPolicy="no-referrer" className="absolute inset-0 size-full object-contain" />
          <Shot look={look} large eager className="relative object-contain" />
        </motion.div>
      </div>
      <aside className="bg-popover text-popover-foreground lg:sticky lg:top-0 lg:row-span-2 lg:h-full lg:max-h-[calc(100vh-2.5rem)] lg:overflow-y-auto">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={step} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} className="space-y-6 p-5 sm:p-6">
            {step === "use" ? (
              <>
                <Use design={design} combo={combo} photo={look.id} back={() => setStep("look")} />
                <div className="flex gap-3 border-t pt-5">
                  <span className="block h-20 w-28 shrink-0 overflow-hidden rounded-lg"><Picture design={design} sizes="112px" /></span>
                  <p className="text-sm text-muted-foreground"><span className="font-medium text-foreground">Built from “{design.name}”</span>, the design of ours that comes closest, in the colours of this photo. You can change every part of it afterwards.</p>
                </div>
              </>
            ) : (
              <>
                <div className="pr-10">
                  <p className="text-sm text-muted-foreground">{[info?.name, country && countryOf(country)?.name].filter(Boolean).join(", ")}</p>
                  <D.Title className="mt-1 font-display text-2xl font-semibold leading-tight tracking-tight">{look.title}</D.Title>
                  <a href={look.link} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-start gap-1.5 text-sm text-muted-foreground hover:text-foreground"><span><span className="underline underline-offset-2">{look.article === look.title ? look.source : look.article}</span>{look.article !== look.title && `, ${look.source}`}, {formatRelative(look.published)}</span><ExternalLink className="mt-0.5 size-3.5 shrink-0" /></a>
                </div>
                <div className="space-y-2">
                  {may && <Button size="lg" className="w-full" onClick={() => setStep("use")}>{info?.id === "front" ? "Use on my house" : "Use in my property"} <ArrowRight /></Button>}
                  <div className={cn("grid gap-2", may && "grid-cols-2")}>
                    {may && <Button variant="outline" loading={copy.isPending} onClick={() => copy.mutate({ design, combo, photo: look.id })} title="A new project with this kind of room in the colours of the photo">{!copy.isPending && <Copy />} New project</Button>}
                    <Button variant="outline" aria-pressed={on} onClick={() => acts.toggle(savedId(look.id))}><Heart className={cn(on && "fill-brand text-brand")} /> {on ? "Saved" : "Save"}</Button>
                  </div>
                </div>
                <div>
                  <h3 className="mb-2 text-sm font-semibold">Colours in this photo</h3>
                  <ul className="flex h-20 overflow-hidden rounded-xl">
                    {look.colours.map(([c, n], i) => <li key={i} className="group/c relative transition-[flex-grow] duration-300 hover:!grow-[60]" style={{ background: c, flexGrow: Math.max(12, n), flexBasis: 0 }}><button type="button" onClick={() => copyColour(c)} aria-label={`Copy ${c}, ${n}% of the photo`} className="absolute inset-0 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white"><span className="absolute inset-x-0 bottom-2 text-center font-mono text-[10px] uppercase text-white opacity-0 mix-blend-difference group-focus-within/c:opacity-100 group-hover/c:opacity-100">{c}</span></button></li>)}
                  </ul>
                </div>
                {look.kinds.length + named.length > 0 && (
                  <div>
                    <h3 className="mb-2 text-sm font-semibold">What it shows</h3>
                    <ul className="flex flex-wrap gap-2">
                      {look.kinds.map((k) => <li key={k}><button type="button" onClick={() => pickKind(k.split("/")[0], k)} className="h-9 rounded-full border bg-card px-3.5 text-[13px] font-medium transition hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring">{kindName(k)}</button></li>)}
                      {named.map((t) => <li key={t.id}><button type="button" onClick={() => pickTopic({ id: t.id, name: t.name })} className="h-9 rounded-full border bg-card px-3.5 text-[13px] font-medium transition hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring">{t.name}</button></li>)}
                    </ul>
                  </div>
                )}
                <p className="text-xs leading-relaxed text-muted-foreground">{look.by && <>Credit: {look.by}. </>}The photo belongs to {look.source} and its photographer. It is shown from their site, for reference.</p>
              </>
            )}
          </motion.div>
        </AnimatePresence>
        {step === "use" && <D.Title className="sr-only">{look.title}</D.Title>}
      </aside>
      <div className="space-y-4 bg-popover p-4 text-popover-foreground sm:p-6">
        <h3 className="font-display text-xl font-semibold tracking-tight">More like this</h3>
        {more.isPending ? <Skeleton className="h-64 rounded-2xl" /> : <Masonry list={like} acts={acts} wide={240} />}
        {more.hasNextPage && <div className="text-center"><Button variant="outline" loading={more.isFetchingNextPage} onClick={() => void more.fetchNextPage()}>Show more</Button></div>}
      </div>
    </div>
  );
}

export function LookDetail({ id, known, close, ...rest }: { id: string | null; known: Look | null; close: () => void } & Omit<React.ComponentProps<typeof Body>, "look">) {
  const asked = useLooks({ ids: id ?? "-" }, !!id && known?.id !== id);
  const look = known?.id === id ? known : asked.data?.pages[0]?.looks.find((l) => l.id === id);
  return (
    <D.Root open={!!id} onOpenChange={(o) => !o && close()}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-black/70 data-[state=open]:animate-in" />
        <D.Content aria-describedby={undefined} className="fixed inset-0 z-50 overflow-hidden bg-popover data-[state=open]:animate-in focus:outline-none sm:inset-3 sm:rounded-3xl lg:inset-5">
          {look ? <Body key={look.id} look={look} {...rest} /> : <div className="flex h-full items-center justify-center p-8 text-center text-muted-foreground"><D.Title className="text-base font-normal">{asked.isFetching ? "Opening the photo…" : "This photo is no longer there."}</D.Title></div>}
          <D.Close aria-label="Close" className="absolute right-3 top-3.5 flex size-9 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur transition hover:bg-black/80 focus-visible:outline-2 focus-visible:outline-white sm:top-5"><X className="size-4" /></D.Close>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
