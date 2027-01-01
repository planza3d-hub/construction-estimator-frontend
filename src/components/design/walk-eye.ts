import type { FloorPlan, PlacedObject, Point } from "@/lib/types";

// Six feet measured from the walking surface, not from the scene origin.
export const EYE_HEIGHT = 6 * 0.3048;
export const eyeAt = (floor: number) => floor + EYE_HEIGHT;

/** Flat stone decks can be drawn as custom pieces. The footprint of the
 * whole piece is walkable only if the cap covers it and nothing protrudes. */
export function isDeck(o: PlacedObject, plinth: number) {
  if (o.item !== "custom-piece" || !o.parts?.length || plinth <= 0) return false;
  const top = (o.height ?? 0) + (o.elevation ?? 0);
  if (top > plinth + 0.002 || Math.min(o.width, o.depth) < 0.25) return false;
  return o.parts.some(p => p.shape === "box" && !p.tilt && !p.lean && !p.turn &&
    Math.abs(p.y + p.h - (o.height ?? 0)) < 0.002 &&
    p.w >= o.width - 0.005 && p.d >= o.depth - 0.005);
}

/** A covered entry court is a better starting point than the middle of a
 * furnished room. Face into the property from the paved area by its gate. */
export function courtEntry(plan: FloorPlan, decks: PlacedObject[], plinth: number, blocked: (p: Point) => boolean) {
  const gate = plan.objects?.find(o => o.item === "gate-wicket");
  if (!gate || !decks.length || !plan.walls.length) return null;
  const centre = plan.walls.reduce((p,w) => ({
    x: p.x + (w.start.x + w.end.x) / (2 * plan.walls.length),
    y: p.y + (w.start.y + w.end.y) / (2 * plan.walls.length),
  }), { x: 0, y: 0 });
  let closest = 4;
  let start = null;
  for (const o of decks) {
    if (Math.abs((o.elevation ?? 0) + (o.height ?? 0) - plinth) > .002) continue;
    const distance = Math.hypot(gate.x - o.x, gate.y - o.y);
    if (distance >= closest || Math.min(o.width, o.depth) < .86 || blocked(o)) continue;
    // Leave space to see the first row of furniture, staying inside the paving.
    const offset = Math.min(.28, (Math.min(o.width, o.depth) / 2 - .2) / Math.max(.01, distance));
    const entry = { x: o.x + (gate.x-o.x)*offset, y: o.y + (gate.y-o.y)*offset };
    const p = blocked(entry) ? { x: o.x, y: o.y } : entry;
    closest = distance;
    start = { p, yaw: Math.atan2(p.x - centre.x, centre.y - p.y) };
  }
  return start;
}

/** A straight custom stair has a run of full-width treads with a constant
 * rise. Use the geometry so renaming or rotating it keeps the walk intact. */
export function straightFlight(o: PlacedObject, floor: number, z: number, rise: number) {
  if (o.item !== "custom-piece" || !o.parts || o.width < .6 || o.depth < 1.5) return null;
  const treads = o.parts.filter(p => p.shape === "box" && !p.tilt && !p.lean && !p.turn &&
    p.w >= o.width - .025 && p.d >= .16 && p.d < .5 && p.h < .08).sort((a,b) => b.z-a.z);
  if (treads.length < 6) return null;
  const step = rise / (treads.length + 1);
  const run = o.depth / treads.length;
  if (step < .1 || step > .24 || treads.some((p,i) =>
    Math.abs(p.y+p.h-(i+1)*step) > .012 || Math.abs(p.z-(o.depth/2-(i+.5)*run)) > .05)) return null;
  const a = o.rotation * Math.PI / 180;
  const c = Math.cos(a), s = Math.sin(a);
  return {
    o, floor, z, rise,
    progress(p: Point) {
      const x = p.x-o.x, y = p.y-o.y;
      if (Math.abs(c*x+s*y) > o.width/2 - .18) return null;
      return .5 + (c*y-s*x)/o.depth;
    },
    landing: { x: o.x-s*(o.depth/2+.2), y: o.y+c*(o.depth/2+.2) },
  };
}

export type Flight = NonNullable<ReturnType<typeof straightFlight>>;

/** Called on manual substeps (at most 8 cm). Enter at the foot or the
 * landing and keep the visitor inside the rails until they step off. */
export function stairStep(flight: Flight, floor: number, from: Point, to: Point) {
  const a = flight.progress(from), b = flight.progress(to);
  const on = a !== null && a > 0 && a < 1;
  if (b === null) return on ? false : null;
  const pad = .135 / flight.o.depth;
  if (b < -pad || b > 1 + pad) return null;
  if (!on && (floor === flight.floor ? b > .081/flight.o.depth : b < 1-.081/flight.o.depth)) return false;
  const fraction = Math.max(0, Math.min(b, 1));
  return {
    feet: flight.z + fraction*flight.rise,
    floor: b >= 1 ? flight.floor + 1 : b <= 0 ? flight.floor : floor,
  };
}
