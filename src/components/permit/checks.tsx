"use client";
import * as React from "react";
import Link from "next/link";
import { ChevronDown, ExternalLink, PencilRuler } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import { Textarea } from "@/components/ui/input";
import type { Check, Facts, From, Setup } from "@/lib/permit/types";
import { cn } from "@/lib/utils";
import type { ChangeSetup } from "@/hooks/permit";
import { many, openChecks, STATUS } from "./bits";

const GROUPS: [Check["group"], string][] = [["plot", "Plot and open spaces"], ["size", "Size and height"], ["rooms", "Rooms"], ["light", "Light and air"], ["stairs", "Stairs"], ["site", "Parking, water and safety"]];
const WEIGHT = { fail: 0, ask: 1, look: 2, ok: 3 } as const;
/** Which part of the page a point is put right on. */
const WHERE: Partial<Record<Check["group"], "site" | "plans">> = { rooms: "plans", light: "plans", stairs: "plans" };

export function Source({ from }: { from: From }) {
  if (!from.text) return null;
  return (
    <span className="text-xs text-muted-foreground">
      {from.kind === "own" ? "Your figure: " : ""}
      {from.link ? <a href={from.link} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-foreground">{from.text} <ExternalLink className="inline size-3 align-[-1px]" aria-label="opens a new tab" /></a> : from.text}
      {!from.sure && ". Confirm it with the office"}
    </span>
  );
}

export function Checks({ id, f, s, may, change, go }: { id: string; f: Facts; s: Setup; may: boolean; change: ChangeSetup; go: (v: string) => void }) {
  const open = openChecks(f);
  const [all, setAll] = React.useState<"open" | "all">("open");
  const shown = all === "all" ? f.checks : open;
  const settled = f.checks.filter((c) => c.settled).length;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <p className="mr-auto max-w-2xl text-[13px] text-muted-foreground">
          Compared with the rules of {f.place.name} we could find, and with the Model Building Bye-Laws 2016 where there is none. The office’s own check decides.
        </p>
        <Segmented aria-label="Which checks" value={all} onChange={setAll} options={[{ value: "open", label: `Open (${open.length})` }, { value: "all", label: `All (${f.checks.length})` }]} />
      </div>
      {!shown.length && (
        <div className="rounded-xl border bg-card px-6 py-12 text-center">
          <STATUS.ok.icon className="mx-auto size-9 text-success" />
          <h2 className="font-display mt-3 text-xl font-semibold">Nothing is open</h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">{many(f.checks.length, "point")} checked{settled ? `, ${settled} of them settled by a remark` : ""}. Now the architect goes through the drawings.</p>
        </div>
      )}
      {GROUPS.map(([g, title]) => {
        const l = shown.filter((c) => c.group === g).sort((a, b) => Number(!!a.settled) - Number(!!b.settled) || WEIGHT[a.status] - WEIGHT[b.status]);
        if (!l.length) return null;
        return (
          <section key={g} className="overflow-hidden rounded-xl border bg-card">
            <h2 className="border-b px-4 py-3 text-sm font-semibold sm:px-5">{title}</h2>
            <ul className="divide-y">{l.map((c) => <Row key={c.key} id={id} c={c} s={s} may={may} change={change} go={go} />)}</ul>
          </section>
        );
      })}
    </div>
  );
}

function Row({ id, c, s, may, change, go }: { id: string; c: Check; s: Setup; may: boolean; change: ChangeSetup; go: (v: string) => void }) {
  const [open, setOpen] = React.useState(false);
  const [words, setWords] = React.useState("");
  const kind = STATUS[c.settled ? "ok" : c.status];
  const box = React.useId();
  const to = target(c);
  return (
    <li>
      <button aria-expanded={open} aria-controls={box} onClick={() => setOpen((o) => !o)} className="grid w-full grid-cols-[1.25rem_minmax(0,1fr)_1rem] items-center gap-x-3 gap-y-1 px-4 py-3 text-left transition-colors hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:grid-cols-[1.25rem_minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)_1rem] sm:px-5">
        <kind.icon className={cn("size-[18px]", kind.ink)} aria-label={c.settled ? "Settled" : kind.label} />
        <span className="min-w-0 text-sm"><span className="font-medium">{c.title}</span>{c.place && <span className="text-muted-foreground"> {c.place}</span>}</span>
        <span className={cn("col-start-2 text-[13px] tabular-nums sm:col-start-3 sm:row-start-1", c.status === "fail" && !c.settled ? "font-medium text-danger" : "")}>{c.have}</span>
        <span className="col-start-2 text-[13px] tabular-nums text-muted-foreground sm:col-start-4 sm:row-start-1">{c.need}</span>
        <ChevronDown className={cn("col-start-3 row-start-1 size-4 text-muted-foreground transition-transform sm:col-start-5", open && "rotate-180")} />
      </button>
      {open && (
        <div id={box} className="space-y-3 px-4 pb-4 pl-12 sm:pl-13">
          {c.fix && c.status !== "ok" && <p className="max-w-prose text-sm">{c.fix}</p>}
          <p><Source from={c.from} /></p>
          {c.settled ? (
            <div className="flex flex-wrap items-center gap-3 text-[13px]">
              <span className="rounded-lg bg-muted px-3 py-2">Settled: {c.settled}</span>
              {may && <Button size="xs" variant="outline" onClick={() => change((q) => { const n = { ...q.settled }; delete n[c.key]; return { settled: n }; })}>Open it again</Button>}
            </div>
          ) : (
            c.status !== "ok" && may && (
              <div className="flex flex-wrap items-start gap-2">
                {to.page ? <Button asChild size="sm" variant="outline"><Link href={`/projects/${id}/${to.page}`}><PencilRuler /> {to.page === "plans" ? "Change the plan" : "Open the requirements"}</Link></Button> : <Button size="sm" variant="outline" onClick={() => go(to.view!)}>{c.status === "ask" ? "Enter it" : "Put it right"}</Button>}
                <details className="min-w-0 flex-1 basis-64 text-[13px]">
                  <summary className="inline-flex h-8 cursor-pointer items-center text-muted-foreground hover:text-foreground">It is right as it is</summary>
                  <form className="mt-2 max-w-md space-y-2" onSubmit={(e) => { e.preventDefault(); if (words.trim()) change({ settled: { ...s.settled, [c.key]: words.trim() } }); }}>
                    <Textarea aria-label={`Why ${c.title} is right as it is`} rows={2} maxLength={400} placeholder="Say why, for example: relaxation granted by letter no. 214 of 3 May" value={words} onChange={(e) => setWords(e.target.value)} />
                    <Button size="sm" type="submit" disabled={!words.trim()}>Settle this point</Button>
                  </form>
                </details>
              </div>
            )
          )}
        </div>
      )}
    </li>
  );
}
/** The page or tab where a point is put right. */
function target(c: Check): { page?: string; view?: string } {
  if (WHERE[c.group] === "plans" || c.key.startsWith("moved:") || c.key.startsWith("balcony:")) return { page: "plans" };
  if (["plinth", "parapet"].includes(c.key)) return { page: "requirements" };
  if (["far", "cover", "height"].includes(c.key)) return c.status === "ask" ? { view: "details" } : { page: "plans" };
  return { view: ["drain", "solar", "units", "mumty"].includes(c.key) || (c.key === "cars" && c.status === "ask") ? "details" : "site" };
}
