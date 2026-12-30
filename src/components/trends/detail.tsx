"use client";
// One design: the picture or the live room, what it is made of, why it is warm,
// and three ways to have it: in a room of a project, as an exact copy, or as a sheet for the site.
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Dialog as D } from "radix-ui";
import { ArrowLeft, ArrowRight, Box, Check, Copy, FileSpreadsheet, Image as ImageIcon, Printer, Ruler, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { usePlans, useProjects } from "@/hooks/queries";
import { useExactCopy, useFittingHome, usePutInRooms } from "@/hooks/trends";
import { canEdit, useAuth } from "@/lib/auth";
import { formatArea } from "@/lib/format";
import { cn } from "@/lib/utils";
import { comboOf, COMBOS, paint } from "@/lib/trends/combos";
import { KINDS, trendOf } from "@/lib/trends/designs";
import { printSheet, saveCsv } from "@/lib/trends/export";
import type { Warm } from "@/lib/trends/heat";
import { roomsFor } from "@/lib/trends/showroom";
import { type Line, materialName, sheetOf, tonesOf } from "@/lib/trends/spec";
import type { TrendDesign } from "@/lib/trends/types";
import { Change, copyColour, From, Picture, pictureOf, Save, Texture } from "./bits";
import { Shares } from "./lab";
import { TrendStage } from "./stage";

export interface Opened {
  id: string;
  combo?: string;
  at?: { project: string; room: string };
  /** Begin at the choice of the room. */
  use?: boolean;
}

export function Use({ design, combo, at, back, photo }: { design: TrendDesign; combo: string | null; at?: Opened["at"]; back: () => void; /** The photo it is built after. */ photo?: string }) {
  const router = useRouter();
  const projects = useProjects();
  const homes = projects.data ?? [];
  const [picked, setPicked] = React.useState<string | null>(at?.project ?? null);
  const place = design.kind === "front" ? undefined : design.place;
  const fitting = useFittingHome(design.kind, place, picked ? [] : homes);
  const id = picked ?? fitting.data ?? (fitting.isFetching ? "" : (homes[0]?.id ?? ""));
  const plans = usePlans(id);
  const front = design.kind === "front";
  const rooms = plans.data ? roomsFor(design.kind, plans.data, place) : [];
  const [room, setRoom] = React.useState<string | null>(at?.room || null);
  const keyOf = (r: (typeof rooms)[number]) => `${r.plan.id}/${r.room.id}`;
  const chosen = rooms.find((r) => keyOf(r) === room || r.room.id === room) ?? rooms[0];
  // a floor, ceiling or paint can go into many rooms at once
  const part = design.kind !== "front" && !!design.part;
  const usual = rooms.filter((r) => rooms[0] && r.room.kind === rooms[0].room.kind).map(keyOf);
  const [many, setMany] = React.useState<string[] | null>(null);
  const marked = (many ?? (at?.room && rooms.some((r) => r.room.id === at.room) ? rooms.filter((r) => r.room.id === at.room).map(keyOf) : usual)).filter((k) => rooms.some((r) => keyOf(r) === k));
  const put = usePutInRooms();
  const drawn = !!plans.data?.some((p) => p.walls.length);
  const go = () => {
    if (design.kind !== "front" && design.part) return put.mutate({ design, combo, project: id, rooms: marked });
    if (design.kind === "front") return router.push(`/design/${id}?front=${design.look}&trend=${design.id}`);
    router.push(`/design/${id}?concept=${encodeURIComponent(chosen.room.id)}&floor=${chosen.plan.id}&trend=${design.id}${combo ? `&colours=${combo}` : ""}${photo ? `&photo=${photo}` : ""}`);
  };
  return (
    <div className="space-y-4">
      <button type="button" onClick={back} className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> Back</button>
      <h3 className="font-display text-xl font-semibold">{front ? "Which house?" : part ? "Which rooms?" : "Which room?"}</h3>
      {projects.isPending || (homes.length > 0 && !id) ? (
        <Skeleton className="h-10" />
      ) : homes.length === 0 ? (
        <p className="text-sm text-muted-foreground">There is no project yet. <Link href="/projects?new=1" className="text-foreground underline underline-offset-2">Start one with a floor plan</Link>, or take the exact copy.</p>
      ) : (
        <>
          <label className="block space-y-1 text-sm font-medium">
            <span>Project</span>
            <select value={id} onChange={(e) => (setPicked(e.currentTarget.value), setRoom(null), setMany(null))} className="h-10 w-full rounded-lg border bg-card px-3 font-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              {homes.map((p) => <option key={p.id} value={p.id}>{[p.name, p.city].filter(Boolean).join(" · ")}</option>)}
            </select>
          </label>
          {plans.isPending ? (
            <Skeleton className="h-20" />
          ) : front ? (
            !drawn && <p className="text-sm text-muted-foreground">This project has no walls drawn yet, so there is no front to dress.</p>
          ) : rooms.length === 0 ? (
            <p className="text-sm text-muted-foreground">This project has {part ? "no room it fits" : `no ${KINDS.find((k) => k.id === design.kind)?.one.toLowerCase()}`} on its plans. Choose another project, or take the exact copy.</p>
          ) : (
            <ul role={part ? "group" : "radiogroup"} aria-label={part ? "Rooms" : "Room"} className="max-h-72 space-y-1.5 overflow-y-auto">
              {rooms.map(({ room: r, plan, area }) => {
                const k = `${plan.id}/${r.id}`;
                const on = part ? marked.includes(k) : !!chosen && keyOf(chosen) === k;
                return (
                  <li key={`${plan.id}${r.id}`}>
                    <button type="button" role={part ? "checkbox" : "radio"} aria-checked={on} onClick={() => (part ? setMany(on ? marked.filter((x) => x !== k) : [...marked, k]) : setRoom(k))} className={cn("flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-left text-sm transition focus-visible:outline-2 focus-visible:outline-ring", on ? "border-foreground bg-accent" : "hover:bg-accent")}>
                      <span><span className="font-medium">{r.name}</span> <span className="text-muted-foreground">{plan.name}</span></span>
                      <span className="flex items-center gap-2 tabular-nums text-muted-foreground">{formatArea(area)}{on && <Check className="size-4 text-foreground" />}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <Button size="lg" className="w-full" loading={put.isPending} disabled={plans.isPending || (front ? !drawn : part ? !marked.length : !chosen)} onClick={go}>{part ? (marked.length > 1 ? `Put it in ${marked.length} rooms` : "Put it in this room") : "Build it there"} <ArrowRight /></Button>
          <p className="text-sm text-muted-foreground">{front ? "Same finishes and colours, laid out on that house's own doors, windows and balconies." : part ? `Only the ${design.part === "wall" ? "walls and curtains" : design.part} change${design.part === "wall" ? "" : "s"}; furniture and everything else stay. You then see it in 3D.` : "Same materials, colours and pieces, arranged for that room's size, doors and windows. You see it in 3D before you keep it."}</p>
        </>
      )}
    </div>
  );
}

function Rows({ title, list }: { title: string; list: Line[] }) {
  if (!list.length) return null;
  return (
    <div>
      <h4 className="mb-1 text-sm font-semibold">{title}</h4>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <tbody>
            {list.map((l, i) => (
              <tr key={i} className="border-b last:border-0 align-top">
                <td className="w-14 py-2 pr-2"><button type="button" onClick={() => copyColour(l.color)} aria-label={`Copy ${l.color}`} className="flex gap-0.5 rounded focus-visible:outline-2 focus-visible:outline-ring"><span className="size-5 rounded ring-1 ring-black/15" style={{ background: l.color }} />{l.second && <span className="size-5 rounded ring-1 ring-black/15" style={{ background: l.second }} />}</button></td>
                <td className="py-2 pr-3 font-medium">{l.name}<span className="block text-xs font-normal text-muted-foreground">{l.finish} <span className="whitespace-nowrap font-mono uppercase">{l.color}</span></span></td>
                <td className="whitespace-nowrap py-2 text-right text-xs leading-5 tabular-nums">{l.size}<span className="block text-muted-foreground">{l.at}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Body({ opened, w, saved, toggle, pick, close }: { opened: Opened; w: Warm; saved: boolean; toggle: () => void; pick: (t: { id: string; name: string }) => void; close: () => void }) {
  const source = w.design;
  const [combo, setCombo] = React.useState<string | null>(opened.combo ?? null);
  const design = React.useMemo(() => {
    const c = comboOf(combo);
    return c && source.kind !== "front" ? paint(source, c) : source;
  }, [source, combo]);
  const [live, setLive] = React.useState(!!opened.combo);
  const [step, setStep] = React.useState<"look" | "use" | "sheet">(opened.at || opened.use ? "use" : "look");
  const tones = React.useMemo(() => tonesOf(design), [design]);
  const sheet = React.useMemo(() => (step === "sheet" ? sheetOf(design) : null), [step, design]);
  const copy = useExactCopy();
  const may = canEdit(useAuth().user);
  const named = { ...design, name: combo ? `${design.name}, ${comboOf(combo)?.name}` : design.name };
  return (
    <div className="grid h-full max-lg:overflow-y-auto lg:grid-cols-[minmax(0,1fr)_27rem]">
      <div className="relative bg-[#0c1013] max-lg:h-[52vh] lg:h-full">
        {live ? <TrendStage design={named} className="absolute inset-0" /> : <motion.div initial={{ scale: 1.03, opacity: 0.6 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.6, ease: "easeOut" }} className="absolute inset-0"><Picture design={source} sizes="(min-width:1024px) 70vw, 100vw" eager /></motion.div>}
        <div role="radiogroup" aria-label="View" className="absolute left-3 top-3 flex gap-1 rounded-full bg-black/55 p-1 text-white backdrop-blur sm:left-5 sm:top-5">
          {([[false, "Photo", ImageIcon], [true, "Step inside", Box]] as const).map(([v, name, Icon]) => (
            <button key={name} type="button" role="radio" aria-checked={live === v} onClick={() => { setLive(v); if (!v) setCombo(null); }} className={cn("flex h-9 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-white", live === v ? "bg-white text-[#14181c]" : "hover:bg-white/15")}><Icon className="size-4" /> {v && source.kind === "front" ? "See in 3D" : name}</button>
          ))}
        </div>
        <Save on={saved} toggle={toggle} name={source.name} className="absolute right-14 top-3.5 sm:right-16 sm:top-5.5 lg:right-5" />
      </div>
      <div className="flex flex-col gap-6 bg-popover p-5 text-popover-foreground sm:p-6 lg:overflow-y-auto">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={step} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} className="space-y-6">
            {step === "use" ? (
              <Use design={source} combo={combo} at={opened.at} back={() => setStep("look")} />
            ) : step === "sheet" && sheet ? (
              <div className="space-y-5">
                <button type="button" onClick={() => setStep("look")} className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> Back</button>
                <div><h3 className="font-display text-xl font-semibold">Build sheet</h3><p className="text-sm text-muted-foreground">{sheet.size}. Sizes in mm: width × depth × height.</p></div>
                <div className="flex gap-2">
                  <Button variant="outline" onClick={() => { if (!printSheet({ ...sheet, title: named.name }, combo ? null : pictureOf(source.id, 1280))) toast.info("The browser blocked the print window. Allow pop-ups for this page and try again."); }}><Printer /> Print</Button>
                  <Button variant="outline" onClick={() => saveCsv({ ...sheet, title: named.name })}><FileSpreadsheet /> Excel (CSV)</Button>
                </div>
                <Rows title="Surfaces and finishes" list={sheet.surfaces} />
                <Rows title="Pieces" list={sheet.pieces} />
                <p className="text-xs text-muted-foreground">Colour codes are for the screen. Match them with a paint or laminate card before ordering.</p>
              </div>
            ) : (
              <>
                <div className="pr-10">
                  <p className="text-sm text-muted-foreground"><From code={source.country} /></p>
                  <D.Title className="mt-1 font-display text-3xl font-semibold leading-tight tracking-tight">{source.name}</D.Title>
                  <D.Description className="mt-2 text-[15px] text-muted-foreground">{source.about}</D.Description>
                </div>
                {may && (
                  <div className="space-y-2">
                    <Button size="lg" className="w-full" onClick={() => setStep("use")}>{source.kind === "front" ? "Use on my house" : "Use in my property"} <ArrowRight /></Button>
                    <div className="grid grid-cols-2 gap-2">
                      <Button variant="outline" loading={copy.isPending} onClick={() => copy.mutate({ design: source, combo })} title="A project with this very room: same sizes, places, pieces and colours">{!copy.isPending && <Copy />} Exact copy</Button>
                      <Button variant="outline" onClick={() => setStep("sheet")}><Ruler /> Build sheet</Button>
                    </div>
                  </div>
                )}
                {!may && <Button variant="outline" onClick={() => setStep("sheet")}><Ruler /> Build sheet</Button>}
                {source.kind !== "front" && source.facts && (
                  <dl className="divide-y border-y text-sm">
                    {source.facts.map(([k, v]) => <div key={k} className="flex gap-4 py-2"><dt className="w-24 shrink-0 text-muted-foreground">{k}</dt><dd>{v}</dd></div>)}
                  </dl>
                )}
                {source.kind !== "front" && !source.part && (
                  <div>
                    <h3 className="mb-2 text-sm font-semibold">Try other colours</h3>
                    <ul className="grid grid-cols-4 gap-1.5">
                      {COMBOS.slice(0, 12).map((c) => (
                        <li key={c.id}><button type="button" aria-pressed={combo === c.id} aria-label={c.name} title={c.name} onClick={() => { setCombo(combo === c.id ? null : c.id); setLive(true); }} className={cn("block w-full overflow-hidden rounded-lg border-2 transition focus-visible:outline-2 focus-visible:outline-ring", combo === c.id ? "border-foreground" : "border-transparent hover:border-input")}><Shares c={c} className="h-9" /></button></li>
                      ))}
                    </ul>
                    {combo && <p className="mt-2 text-sm text-muted-foreground"><span className="font-medium text-foreground">{comboOf(combo)?.name}.</span> {comboOf(combo)?.why}</p>}
                  </div>
                )}
                <div>
                  <h3 className="mb-2 text-sm font-semibold">Colours and materials</h3>
                  <ul className="grid grid-cols-3 gap-2">
                    {tones.map((t, i) => (
                      <li key={`${t.role}${i}`}><button type="button" onClick={() => copyColour(t.color)} className="group block w-full text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                        <Texture material={t.material} color={t.color} scale={0.7} className="h-16 w-full rounded-lg ring-1 ring-black/10 transition group-hover:scale-[1.03]" />
                        <span className="mt-1 block truncate text-xs font-medium">{t.role}</span>
                        <span className="block truncate text-xs text-muted-foreground">{materialName(t.material)}</span>
                        <span className="block font-mono text-[11px] uppercase text-muted-foreground">{t.color}</span>
                      </button></li>
                    ))}
                  </ul>
                </div>
                {w.score !== null && w.why.length > 0 && (
                  <div>
                    <h3 className="mb-1 text-sm font-semibold">Why it is warm now</h3>
                    <ul>
                      {w.why.slice(0, 5).map((t) => (
                        <li key={t.id}><button type="button" onClick={() => { close(); pick({ id: t.id, name: t.name }); }} className="flex w-full items-center justify-between gap-3 border-b py-2 text-left text-sm hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"><span>{t.name}</span><span className="flex items-center gap-3 tabular-nums text-muted-foreground">{t.articles} articles <Change value={t.change} className="w-12 text-right" /></span></button></li>
                      ))}
                    </ul>
                    {w.why.flatMap((t) => t.latest).length > 0 && <p className="mt-2 text-xs text-muted-foreground">Read more: {[...new Map(w.why.slice(0, 3).flatMap((t) => t.latest.slice(0, 1)).map((a) => [a.link, a])).values()].map((a, i) => <React.Fragment key={a.link}>{i > 0 && "; "}<a href={a.link} target="_blank" rel="noreferrer" className="text-foreground underline underline-offset-2">{a.title}</a> ({a.source})</React.Fragment>)}</p>}
                  </div>
                )}
              </>
            )}
          </motion.div>
        </AnimatePresence>
        {step !== "look" && <D.Title className="sr-only">{source.name}</D.Title>}
      </div>
    </div>
  );
}

export function Detail({ opened, list, saved, toggle, close, pick }: { opened: Opened | null; list: Warm[]; saved: string[]; toggle: (id: string) => void; close: () => void; pick: (t: { id: string; name: string }) => void }) {
  const w = opened && trendOf(opened.id) ? list.find((x) => x.design.id === opened.id) : undefined;
  return (
    <D.Root open={!!w} onOpenChange={(o) => !o && close()}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-black/70 data-[state=open]:animate-in" />
        <D.Content aria-describedby={undefined} className="fixed inset-0 z-50 overflow-hidden bg-popover data-[state=open]:animate-in focus:outline-none sm:inset-3 sm:rounded-3xl lg:inset-5">
          {w && opened && <Body key={`${opened.id}|${opened.combo ?? ""}|${opened.at?.room ?? ""}|${opened.use ? 1 : 0}`} opened={opened} w={w} saved={saved.includes(w.design.id)} toggle={() => toggle(w.design.id)} pick={pick} close={close} />}
          <D.Close aria-label="Close" className="absolute right-3 top-3.5 flex size-9 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur transition hover:bg-black/80 focus-visible:outline-2 focus-visible:outline-white sm:top-5"><X className="size-4" /></D.Close>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
