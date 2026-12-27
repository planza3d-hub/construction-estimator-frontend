// Puts a front design into the plans and takes it out again. The design lives
// on the lowest plan; windows it resizes change in their plan, and the sizes
// they had are remembered.
import type { FloorPlan, FrontDesign, FrontOpening, Opening } from "@/lib/types";
import { DEFAULT_HEIGHTS, openingSize } from "@/components/plan3d/model";

/** Opening ids repeat from floor to floor, so the plan's number goes with them. */
export const openingKey = (plan: number, id: string) => `${plan}/${id}`;

export const frontOf = (plans: FloorPlan[]): FrontDesign | undefined => plans[0]?.front ?? undefined;

/** The nearest size that fits: clear of corners, crossing walls, other openings and the ceiling. */
function fitted(plan: FloorPlan, o: Opening, want: FrontOpening, ceiling: number): Opening {
  const w = plan.walls.find((x) => x.id === o.wall_id);
  if (!w || ![want.width, want.height, want.sill].every(Number.isFinite)) return o;
  const L = Math.hypot(w.end.x - w.start.x, w.end.y - w.start.y);
  const u = { x: (w.end.x - w.start.x) / L, y: (w.end.y - w.start.y) / L };
  let [a, b] = [w.thickness / 2 + 0.1, L - w.thickness / 2 - 0.1];
  const stop = (from: number, to: number) => {
    if (to <= o.position) a = Math.max(a, to);
    else if (from >= o.position) b = Math.min(b, from);
  };
  for (const x of plan.openings) if (x !== o && x.wall_id === w.id) stop(x.position - x.width / 2 - 0.15, x.position + x.width / 2 + 0.15);
  for (const x of plan.walls) {
    if (x === w) continue;
    for (const e of [x.start, x.end]) {
      const d = { x: e.x - w.start.x, y: e.y - w.start.y };
      const at = d.x * u.x + d.y * u.y;
      if (Math.abs(d.x * u.y - d.y * u.x) < w.thickness / 2 + 0.1 && at > 0.05 && at < L - 0.05) stop(at - x.thickness / 2 - 0.1, at + x.thickness / 2 + 0.1);
    }
  }
  // it may move a little to one side to use the room it has
  const width = Math.min(Math.max(0.4, want.width), Math.max(o.width, b - a));
  const position = Math.min(Math.max(o.position, a + width / 2), Math.max(b - width / 2, a + width / 2));
  const door = o.kind === "door" || o.kind === "sliding_door";
  const sill = door ? 0 : Math.min(Math.max(0, want.sill), ceiling - 0.8);
  const height = Math.min(Math.max(door ? 2 : 0.4, want.height), ceiling - 0.3 - sill);
  const r = (v: number) => Math.round(v * 1000) / 1000;
  return { ...o, width: r(width), position: r(width > o.width ? position : o.position), height: r(height), ...(door ? {} : { sill: r(sill) }) };
}

/** Plans with this front (null = without any); only plans that change are new objects. */
export function applyFront(plans: FloorPlan[], design: FrontDesign | null, ceiling = 2.85): FloorPlan[] {
  const back = new Map((plans[0]?.front?.before ?? []).map((o) => [o.id, o]));
  let next = plans.map((p, i) => {
    if (!p.openings.some((o) => back.has(openingKey(i, o.id)))) return p;
    return {
      ...p,
      openings: p.openings.map((o) => {
        const b = back.get(openingKey(i, o.id));
        return b ? { ...o, width: b.width, height: b.height, ...(b.position !== undefined ? { position: b.position } : {}), ...(o.kind === "door" || o.kind === "sliding_door" ? {} : { sill: b.sill }) } : o;
      }),
    };
  });
  if (!next.length) return next;
  if (!design) {
    if (!next[0].front) return next;
    const first = { ...next[0] };
    delete first.front;
    return [first, ...next.slice(1)];
  }
  const before: FrontOpening[] = [];
  const wanted = new Map((design.openings ?? []).map((o) => [o.id, o]));
  if (wanted.size)
    next = next.map((p, i) => {
      if (!p.openings.some((o) => wanted.has(openingKey(i, o.id)))) return p;
      return {
        ...p,
        openings: p.openings.map((o) => {
          const w = wanted.get(openingKey(i, o.id));
          if (!w || o.kind === "opening") return o;
          const { sill, top } = openingSize(o, DEFAULT_HEIGHTS);
          before.push({ id: w.id, width: o.width, height: o.height ?? top - sill, sill, position: o.position });
          return fitted(p, o, w, ceiling);
        }),
      };
    });
  const kept: FrontDesign = { ...design, before };
  if (!before.length) delete kept.before;
  if (!design.openings?.length) delete kept.openings;
  return [{ ...next[0], front: kept }, ...next.slice(1)];
}
