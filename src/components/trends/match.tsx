"use client";
// Match my home: for every room of a project the designs that suit it.
import * as React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { usePlans, useProjects } from "@/hooks/queries";
import { formatArea } from "@/lib/format";
import { cn } from "@/lib/utils";
import { KINDS } from "@/lib/trends/designs";
import type { Warm } from "@/lib/trends/heat";
import { roomsFor } from "@/lib/trends/showroom";
import type { TrendDesign, TrendKind } from "@/lib/trends/types";
import { From, Picture, Section } from "./bits";

const MOODS: { id: string; name: string; tags: string[] }[] = [
  { id: "calm", name: "Calm", tags: ["minimal", "japandi", "cream", "limewash", "sage", "oak"] },
  { id: "warm", name: "Warm", tags: ["walnut", "teak", "terracotta", "brass", "glow", "travertine"] },
  { id: "bold", name: "Bold", tags: ["maximal", "burgundy", "emerald", "aqua", "black", "blush", "butter"] },
  { id: "grand", name: "Grand", tags: ["marble", "classic", "velvet", "brass", "fluted", "glow"] },
  { id: "green", name: "Close to nature", tags: ["plants", "tropical", "cane", "stone", "teak", "olive", "emerald"] },
];

/** Reasons a design suits a room of this size, and how well (0 to 1). */
function fit(d: TrendDesign, area: number | null): { v: number; why: string | null } {
  if (d.kind === "front" || area === null) return { v: 0.5, why: null };
  const k = d.recipe.kitchen;
  if (k?.island) return area >= 15 ? { v: 1, why: "Room for the island" } : { v: 0.35, why: "The island is left out if it does not fit" };
  if (k) return { v: 0.9, why: "Works without an island" };
  const n = d.recipe.furniture.length;
  if (n) return area < 13 ? { v: n > 8 ? 0.45 : 0.9, why: n > 8 ? null : "Few pieces, so a small room stays open" } : { v: 0.9, why: null };
  return { v: 0.8, why: null };
}

export function Match({ list, open }: { list: Warm[]; open: (id: string, combo?: string, at?: { project: string; room: string }) => void }) {
  const projects = useProjects();
  const [picked, setPicked] = React.useState<string | null>(null);
  const homes = projects.data ?? [];
  const id = picked ?? homes.find((p) => p.floors)?.id ?? homes[0]?.id ?? "";
  const plans = usePlans(id);
  const [moods, setMoods] = React.useState<string[]>([]);
  const wanted = new Set(MOODS.filter((m) => moods.includes(m.id)).flatMap((m) => m.tags));
  const best = (kind: TrendKind, area: number | null) =>
    list
      .filter((w) => w.design.kind === kind)
      .map((w) => {
        const hits = w.design.tags.filter((t) => wanted.has(t)).length;
        const f = fit(w.design, area);
        return { w, why: f.why, v: (w.score ?? 50) / 100 + f.v * 0.8 + (wanted.size ? (hits / Math.max(3, Math.min(6, w.design.tags.length))) * 1.8 : 0) };
      })
      .sort((a, b) => b.v - a.v)
      .slice(0, 3);
  const rows: { kind: (typeof KINDS)[number]; room: { id: string; name: string } | null; area: number | null }[] = [];
  for (const kind of plans.data ? KINDS.filter((k) => !["floor", "ceiling", "paint"].includes(k.id)) : []) {
    const largest = kind.id === "front" ? undefined : roomsFor(kind.id, plans.data!)[0];
    if (largest) rows.push({ kind, room: largest.room, area: largest.area });
    else if (kind.id === "front" && plans.data!.some((p) => p.walls.length)) rows.push({ kind, room: null, area: null });
  }
  return (
    <Section
      id="match"
      title="Match a home"
      text="Choose a project and what the family likes. Each room gets the three designs that suit it best."
      aside={
        homes.length > 0 && (
          <label className="flex max-w-full items-center gap-2 text-sm font-medium">
            Home
            <select value={id} onChange={(e) => setPicked(e.currentTarget.value)} className="h-10 min-w-0 max-w-72 flex-1 rounded-lg border bg-card px-3 text-sm font-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              {homes.map((p) => (
                <option key={p.id} value={p.id}>{[p.name, p.city].filter(Boolean).join(" · ")}</option>
              ))}
            </select>
          </label>
        )
      }
    >
      <div role="group" aria-label="What the family likes" className="flex flex-wrap gap-2">
        {MOODS.map((m) => {
          const on = moods.includes(m.id);
          return (
            <button key={m.id} type="button" aria-pressed={on} onClick={() => setMoods((l) => (on ? l.filter((x) => x !== m.id) : [...l, m.id]))} className={cn("flex h-10 items-center gap-1.5 rounded-full border px-4 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-ring", on ? "border-brand bg-brand text-brand-foreground" : "bg-card hover:bg-accent")}>
              {on && <Check className="size-4" />} {m.name}
            </button>
          );
        })}
      </div>
      {projects.isPending || (id && plans.isPending) ? (
        <Skeleton className="h-72 rounded-2xl" />
      ) : rows.length === 0 ? (
        <div className="rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">
          <p>{homes.length ? "This project has no rooms drawn yet." : "Start a project with a floor plan and its rooms are matched here."}</p>
          <Button asChild variant="outline" className="mt-3"><Link href={homes.length ? `/design/${id}` : "/projects?new=1"}>{homes.length ? "Draw the plan" : "Start a project"}</Link></Button>
        </div>
      ) : (
        <ul className="divide-y overflow-hidden rounded-3xl border bg-card">
          {rows.map(({ kind, room, area }) => (
            <li key={kind.id} className="grid gap-4 p-4 sm:p-5 lg:grid-cols-[13rem_1fr] lg:items-center">
              <div>
                <h3 className="font-display text-lg font-semibold">{room?.name || kind.one}</h3>
                <p className="text-sm text-muted-foreground">{area ? formatArea(area) : "Street side"}</p>
              </div>
              <ul className="grid gap-3 sm:grid-cols-3">
                {best(kind.id, area).map(({ w, why }) => (
                  <motion.li key={w.design.id} layout transition={{ duration: 0.3 }}>
                    <button type="button" onClick={() => open(w.design.id, undefined, { project: id, room: room?.id ?? "" })} className="group flex w-full items-center gap-3 rounded-xl p-1.5 text-left transition hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring sm:block">
                      <span className="block h-20 w-28 shrink-0 overflow-hidden rounded-lg sm:h-32 sm:w-full"><Picture design={w.design} sizes="(min-width:640px) 24vw, 112px" className="transition duration-500 group-hover:scale-105" /></span>
                      <span className="min-w-0 sm:mt-2 sm:block sm:px-1">
                        <span className="flex items-center gap-1 text-sm font-semibold"><span className="truncate">{w.design.name}</span><ArrowRight className="size-3.5 shrink-0 opacity-0 transition group-hover:translate-x-0.5 group-hover:opacity-100" /></span>
                        <span className="block truncate text-xs text-muted-foreground">{why ?? <From code={w.design.country} />}</span>
                      </span>
                    </button>
                  </motion.li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
