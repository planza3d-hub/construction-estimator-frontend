// Storage fixed to the wall around the television, sofa or bed: "small open
// boxes on the left of the TV and above it". Sizes come from what it stands
// beside, so nothing covers the screen, a window or a door.
import { pointInPolygon } from "@/lib/geometry";
import type { PlacedObject, Point, Room, StorageDesign } from "@/lib/types";
import type { Furnisher } from "./auto-furnish";

export const STORAGE_DEPTH = 0.26;
/** Gap between the screen and what hangs beside or above it. */
const GAP = 0.1;
const WIDE = { small: 0.42, medium: 0.6, large: 0.95 } as const;
const HIGH = { small: 0.75, medium: 1.1, large: 1.5 } as const;
const ROW = { small: 0.3, medium: 0.36, large: 0.44 } as const;
const NAME = { tv: "television", sofa: "sofa", bed: "bed", wall: "wall" } as const;

/** The screen above a television unit (drawn by `designed.ts`): its size, and the top of the unit below it. */
export function screenOf(style: string, width: number): { w: number; bottom: number; top: number; unit: number } {
  if (style === "wall") return { w: width, bottom: 0.8, top: 9, unit: 0.51 };
  const [unit, gap, w] = style === "capsule" ? [0.51, 0.22, Math.min(1.24, width * 0.6)] : [style === "floating" ? 0.58 : 0.52, 0.18, Math.min(1.45, width * 0.78)];
  const h = w * 0.565;
  const mid = Math.max(1.12, unit + gap + h / 2);
  return { w, bottom: mid - h / 2, top: mid + h / 2, unit };
}

export interface StorageJob {
  list: StorageDesign[];
  /** The television stands in a round-cornered niche, which the storage must not leave. */
  niche: boolean;
  /** What found no place, in words for the customer. */
  missed: string[];
}

const r2 = (v: number) => Math.round(v * 100) / 100;

/** Hangs the storage meant for this piece of furniture. */
export function hangStorage(f: Furnisher, room: Room, job: StorageJob | undefined, place: "tv" | "sofa" | "bed", o: PlacedObject | null, clear: number) {
  const jobs = job?.list.filter((s) => s.place === place) ?? [];
  if (!job || !jobs.length) return;
  const miss = (s: StorageDesign, side: string) => job.missed.push(`Storage ${side === "above" ? "above" : `on the ${side} of`} the ${NAME[s.place]}`);
  if (!o) {
    for (const s of jobs) miss(s, s.side === "both" ? "left" : s.side);
    return;
  }
  const a = (o.rotation * Math.PI) / 180;
  const n: Point = { x: Math.sin(a), y: -Math.cos(a) };
  const u: Point = { x: Math.cos(a), y: Math.sin(a) };
  /** x along the wall (right is positive, seen from the room), from z0 to z1. */
  const hang = (s: StorageDesign, x0: number, x1: number, z0: number, z1: number): boolean => {
    const [w, k] = [x1 - x0, (x0 + x1) / 2];
    const back = -o.depth / 2 + STORAGE_DEPTH / 2 + 0.005;
    const at = { x: o.x + u.x * k + n.x * back, y: o.y + u.y * k + n.y * back, rotation: o.rotation };
    if (w < 0.28 || z1 - z0 < 0.22 || !f.hangs({ ...at, width: w, depth: STORAGE_DEPTH }, z0, z1, o)) return false;
    const got = f.put("wall-storage", at, { width: r2(w), depth: STORAGE_DEPTH, height: r2(z1 - z0), elevation: r2(z0) });
    if (got) Object.assign(got, { material: s.material, color: s.color, second: s.second ?? null, style: `design:${s.style}${s.glow ? "-lit" : ""}` });
    return !!got;
  };
  const tv = place === "tv";
  const screen = tv ? screenOf(o.style?.slice(7) ?? "standing", o.width) : null;
  // half the width that must stay free, and where the rows begin
  const half = screen ? screen.w / 2 + GAP : o.width / 2 + 0.06;
  const from = screen ? screen.bottom : place === "sofa" ? 0.95 : 1.0;
  const over = screen ? screen.top + GAP : place === "sofa" ? 1.4 : Math.max(1.45, (o.height ?? 1) + 0.3);
  const ceiling = job.niche && tv ? clear - 0.26 - 0.1 : clear - 0.08;
  const edge = job.niche && tv ? Math.max(1, o.width / 2 + 0.22) + 0.05 : Infinity;
  const behind = { x: o.x - n.x * (o.depth / 2 + 0.12), y: o.y - n.y * (o.depth / 2 + 0.12) };
  if (pointInPolygon(behind, room.polygon)) {
    // it stands free in the room: there is no wall to hang anything on
    for (const s of jobs) miss(s, s.side === "both" ? "left" : s.side);
    return;
  }
  const row = jobs.find((s) => s.side === "above");
  const top = row ? Math.min(ceiling, over + ROW[row.size]) : 0;
  for (const s of jobs) {
    if (s.side === "above") {
      // as wide as the screen, or two thirds of the sofa or bed
      let done = false;
      for (const k of [1, 0.8, 0.6, 0.45]) {
        const w = (screen ? screen.w / 2 + GAP : o.width * 0.36) * k;
        if ((done = hang(s, -w, w, over, top))) break;
      }
      if (!done) miss(s, "above");
      continue;
    }
    for (const side of s.side === "both" ? (["left", "right"] as const) : [s.side]) {
      const sign = side === "left" ? -1 : 1;
      // above the unit it belongs to when that leaves enough room, otherwise a little beyond its end
      const beside = o.width / 2 - half;
      const wide = Math.min(edge - half, tv && s.size !== "large" && beside >= 0.34 ? Math.min(WIDE[s.size], beside) : WIDE[s.size]);
      // it ends level with the row above the screen
      const high = row ? top : Math.min(ceiling, from + HIGH[s.size]);
      let done = false;
      for (let w = wide; w >= 0.28 && !done; w -= 0.06) done = sign < 0 ? hang(s, -half - w, -half, from, high) : hang(s, half, half + w, from, high);
      if (!done) miss(s, side);
      // the small pots of the long unit move to its other end
      else if (tv && o.style === "design:capsule" && side === "left" && s.side === "left") o.mirrored = true;
    }
  }
}

/** Storage on any free wall. */
export function hangOnFreeWall(f: Furnisher, job: StorageJob | undefined, clear: number) {
  for (const s of job?.list.filter((x) => x.place === "wall") ?? []) {
    let done = false;
    for (const w of [WIDE[s.size] * 2, WIDE[s.size] * 1.5, WIDE[s.size]]) {
      const [z0, z1] = [1.15, Math.min(clear - 0.1, 1.15 + HIGH[s.size])];
      const spot = f
        .spots(w, STORAGE_DEPTH, false)
        .filter((p) => f.hangs({ ...p, width: w, depth: STORAGE_DEPTH }, z0, z1))
        .sort((p, q) => Math.abs(p.along - p.edge.L / 2) - Math.abs(q.along - q.edge.L / 2))[0];
      const got = spot && f.put("wall-storage", spot, { width: r2(w), depth: STORAGE_DEPTH, height: r2(z1 - z0), elevation: z0 });
      if (!got) continue;
      Object.assign(got, { material: s.material, color: s.color, second: s.second ?? null, style: `design:${s.style}${s.glow ? "-lit" : ""}` });
      done = true;
      break;
    }
    if (!done) job!.missed.push("Storage on a free wall");
  }
}
