"use client";
// Which way the building faces: names on the four sides of the drawing and a
// compass to set it.
import * as React from "react";
import type { FloorPlan, Room } from "@/lib/types";
import { DIR_COLOR, DIR_WORD, dirAt, facingOf, northFor, sidesOf, type Dir, type Dir8 } from "@/lib/compass";
import { bboxOf, polygonCentroid } from "@/lib/geometry";
import { cn } from "@/lib/utils";
import { Compass, FacingButtons } from "@/components/common/compass";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { toScreen, type View } from "./use-viewport";

/** NORTH, EAST, SOUTH and WEST beside the building, always inside the view. */
export function SideNames({ plan, view, width, height }: { plan: FloorPlan; view: View; width: number; height: number }) {
  const box = React.useMemo(() => bboxOf([...plan.walls.flatMap((w) => [w.start, w.end]), ...plan.rooms.flatMap((r) => r.polygon)]), [plan.walls, plan.rooms]);
  if (plan.north == null || !box) return null;
  const a = toScreen(view, { x: box.minX, y: box.maxY });
  const b = toScreen(view, { x: box.maxX, y: box.minY });
  if (b.x < 0 || a.x > width || b.y < 0 || a.y > height) return null;
  const keep = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), Math.max(lo, hi));
  // clear of the tool bar on the left and the dimensions around the walls
  const cx = keep((a.x + b.x) / 2, 130, width - 130);
  const cy = keep((a.y + b.y) / 2, 110, height - 110);
  const gap = 46;
  const at: [number, number, number][] = [
    [cx, keep(a.y - gap, 18, height - 18), 0],
    [keep(b.x + gap, 70, width - 18), cy, 90],
    [cx, keep(b.y + gap, 18, height - 18), 0],
    [keep(a.x - gap, 70, width - 18), cy, -90],
  ];
  return (
    <div className="pointer-events-none absolute inset-0 z-[5] overflow-hidden" aria-hidden>
      {sidesOf(plan.north).map((d, i) => (
        <span
          key={i}
          className="absolute whitespace-nowrap rounded-full border bg-card/90 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider shadow-sm"
          style={{ left: at[i][0], top: at[i][1], transform: `translate(-50%, -50%) rotate(${at[i][2]}deg)` }}
        >
          <span className="dark:brightness-150" style={{ color: DIR_COLOR[d as Dir] ?? "var(--foreground)" }}>{DIR_WORD[d]}</span>
          {i === 2 && <span className="ml-1.5 font-medium normal-case tracking-normal text-muted-foreground">front</span>}
        </span>
      ))}
    </div>
  );
}

export function FacingControl({ north, onChange, className }: { north: number | null | undefined; onChange: (north: number | null) => void; className?: string }) {
  const [open, setOpen] = React.useState(false);
  const set = north != null;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          title={set ? `The front faces ${DIR_WORD[facingOf(north)].toLowerCase()}. Click to change` : "Set which way the building faces"}
          aria-label={set ? `Facing: the front faces ${DIR_WORD[facingOf(north)].toLowerCase()}. Change` : "Set which way the building faces"}
          className={cn("group flex flex-col items-center gap-1 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", className)}
        >
          <Compass north={north ?? 0} size={68} className={cn("rounded-full shadow-lg transition group-hover:scale-105", !set && "opacity-45 group-hover:opacity-90")} />
          <span className="rounded-full border bg-card px-2 py-0.5 text-[11px] font-semibold shadow-sm">{set ? `${DIR_WORD[facingOf(north)]} facing` : "Set facing"}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-64 p-3">
        <FacingPanel north={north} onChange={onChange} />
      </PopoverContent>
    </Popover>
  );
}

export function FacingPanel({ north, onChange }: { north: number | null | undefined; onChange: (north: number | null) => void }) {
  const value: Dir8 | null = north == null ? null : facingOf(north);
  return (
    <div className="space-y-2.5">
      <div>
        <p className="text-sm font-semibold">The front looks towards</p>
        <p className="text-xs text-muted-foreground">The front is the bottom of the drawing. It counts for all floors.</p>
      </div>
      <FacingButtons value={value} onChange={(d) => onChange(northFor(d))} />
      {value && (
        <button type="button" onClick={() => onChange(null)} className="text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          Do not show directions
        </button>
      )}
    </div>
  );
}

/** The part of the building a room lies in, "south-east", when north is known. */
export function zoneOf(plan: FloorPlan, room: Room): string | null {
  const box = bboxOf(plan.rooms.flatMap((r) => r.polygon));
  if (plan.north == null || !box || room.polygon.length < 3) return null;
  const c = polygonCentroid(room.polygon);
  const part = (v: number, lo: number, hi: number) => Math.min(2, Math.floor(((v - lo) / Math.max(hi - lo, 0.01)) * 3)) - 1;
  const x = part(c.x, box.minX, box.maxX);
  const y = part(c.y, box.minY, box.maxY);
  return x || y ? DIR_WORD[dirAt((Math.atan2(x, y) * 180) / Math.PI, plan.north)].toLowerCase() : "centre";
}
