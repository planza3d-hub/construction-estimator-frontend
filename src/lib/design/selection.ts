// Multi-element selection: box select, move / rotate / mirror a group,
// delete it, and copy-paste it (also between floors).
import type { FloorPlan, Point, Wall } from "@/lib/types";
import { bboxOf, columnPolygon, pointInPolygon, roundMm, roundPoint, type BBox, type ElementRef } from "@/lib/geometry";
import { objectCorners } from "@/lib/design/render2d";
import { uid } from "@/lib/utils";

export type Kind = ElementRef["kind"];
export interface Rect {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

const inRect = (p: Point, r: Rect) => p.x >= r.minX && p.x <= r.maxX && p.y >= r.minY && p.y <= r.maxY;

function segHitsRect(a: Point, b: Point, r: Rect): boolean {
  if (inRect(a, r) || inRect(b, r)) return true;
  const c: Point[] = [
    { x: r.minX, y: r.minY },
    { x: r.maxX, y: r.minY },
    { x: r.maxX, y: r.maxY },
    { x: r.minX, y: r.maxY },
  ];
  for (let i = 0; i < 4; i++) if (segsCross(a, b, c[i], c[(i + 1) % 4])) return true;
  return false;
}

function segsCross(a: Point, b: Point, c: Point, d: Point): boolean {
  const o = (p: Point, q: Point, r: Point) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));
  return o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b);
}

function polyHitsRect(poly: Point[], r: Rect): boolean {
  for (let i = 0; i < poly.length; i++) if (segHitsRect(poly[i], poly[(i + 1) % poly.length], r)) return true;
  return pointInPolygon({ x: (r.minX + r.maxX) / 2, y: (r.minY + r.maxY) / 2 }, poly);
}

/** Points that describe an element (for box tests and bounds). */
function shapeOf(plan: FloorPlan, ref: ElementRef): Point[] {
  switch (ref.kind) {
    case "wall": {
      const w = plan.walls.find((x) => x.id === ref.id);
      return w ? [w.start, w.end] : [];
    }
    case "opening": {
      const o = plan.openings.find((x) => x.id === ref.id);
      const w = o && plan.walls.find((x) => x.id === o.wall_id);
      if (!o || !w) return [];
      const L = Math.hypot(w.end.x - w.start.x, w.end.y - w.start.y) || 1;
      const at = (s: number) => ({ x: w.start.x + ((w.end.x - w.start.x) * s) / L, y: w.start.y + ((w.end.y - w.start.y) * s) / L });
      return [at(o.position - o.width / 2), at(o.position + o.width / 2)];
    }
    case "room":
      return plan.rooms.find((x) => x.id === ref.id)?.polygon ?? [];
    case "column": {
      const c = plan.columns.find((x) => x.id === ref.id);
      return c ? columnPolygon(c) : [];
    }
    case "object": {
      const o = plan.objects?.find((x) => x.id === ref.id);
      return o ? objectCorners(o) : [];
    }
    case "annotation": {
      const a = plan.annotations?.find((x) => x.id === ref.id);
      return a ? (a.b ? [a.a, a.b] : [a.a]) : [];
    }
  }
}

export function allRefs(plan: FloorPlan): ElementRef[] {
  return [
    ...plan.walls.map((x) => ({ kind: "wall" as const, id: x.id })),
    ...plan.openings.map((x) => ({ kind: "opening" as const, id: x.id })),
    ...plan.rooms.map((x) => ({ kind: "room" as const, id: x.id })),
    ...plan.columns.map((x) => ({ kind: "column" as const, id: x.id })),
    ...(plan.objects ?? []).map((x) => ({ kind: "object" as const, id: x.id })),
    ...(plan.annotations ?? []).map((x) => ({ kind: "annotation" as const, id: x.id })),
  ];
}

/**
 * Elements in a box. `window` (dragged left → right): fully inside.
 * `crossing` (right → left): anything the box touches.
 */
export function refsInRect(plan: FloorPlan, r: Rect, mode: "window" | "crossing"): ElementRef[] {
  const out: ElementRef[] = [];
  for (const ref of allRefs(plan)) {
    const s = shapeOf(plan, ref);
    if (!s.length) continue;
    let hit: boolean;
    if (mode === "window") hit = s.every((p) => inRect(p, r));
    else if (ref.kind === "wall" || ref.kind === "opening" || (ref.kind === "annotation" && s.length === 2)) hit = segHitsRect(s[0], s[1], r);
    else if (s.length === 1) hit = inRect(s[0], r);
    else hit = polyHitsRect(s, r);
    if (hit) out.push(ref);
  }
  // Openings follow their walls.
  const walls = new Set(out.filter((x) => x.kind === "wall").map((x) => x.id));
  for (const o of plan.openings) if (walls.has(o.wall_id) && !out.some((x) => x.kind === "opening" && x.id === o.id)) out.push({ kind: "opening", id: o.id });
  return out;
}

export function groupBBox(plan: FloorPlan, refs: ElementRef[]): BBox | null {
  return bboxOf(refs.flatMap((r) => shapeOf(plan, r)));
}

const idsOf = (refs: ElementRef[], k: Kind) => new Set(refs.filter((r) => r.kind === k).map((r) => r.id));

/** Apply a point transform to every element of the group (objects also get `obj`). */
function transform(
  plan: FloorPlan,
  refs: ElementRef[],
  f: (p: Point) => Point,
  obj: (o: NonNullable<FloorPlan["objects"]>[number]) => Partial<NonNullable<FloorPlan["objects"]>[number]> = () => ({}),
  col: (c: FloorPlan["columns"][number]) => Partial<FloorPlan["columns"][number]> = () => ({}),
): FloorPlan {
  const W = idsOf(refs, "wall");
  const R = idsOf(refs, "room");
  const C = idsOf(refs, "column");
  const O = idsOf(refs, "object");
  const A = idsOf(refs, "annotation");
  const fp = (p: Point) => roundPoint(f(p));
  return {
    ...plan,
    walls: plan.walls.map((w) => (W.has(w.id) ? { ...w, start: fp(w.start), end: fp(w.end) } : w)),
    rooms: plan.rooms.map((r) => (R.has(r.id) ? { ...r, polygon: r.polygon.map(fp) } : r)),
    columns: plan.columns.map((c) => (C.has(c.id) ? { ...c, center: fp(c.center), ...col(c) } : c)),
    objects: plan.objects?.map((o) => {
      if (!O.has(o.id)) return o;
      const q = fp({ x: o.x, y: o.y });
      return { ...o, x: q.x, y: q.y, ...obj(o) };
    }),
    annotations: plan.annotations?.map((a) => (A.has(a.id) ? { ...a, a: fp(a.a), b: a.b ? fp(a.b) : a.b } : a)),
  };
}

export const translateGroup = (plan: FloorPlan, refs: ElementRef[], d: Point): FloorPlan =>
  d.x === 0 && d.y === 0 ? plan : transform(plan, refs, (p) => ({ x: p.x + d.x, y: p.y + d.y }));

const norm360 = (a: number) => ((Math.round(a * 10) / 10) % 360 + 360) % 360;

/** Rotate 90° counter-clockwise (or clockwise) about the group's centre. */
export function rotateGroup(plan: FloorPlan, refs: ElementRef[], cw = false): FloorPlan {
  const b = groupBBox(plan, refs);
  if (!b) return plan;
  const c = { x: roundMm((b.minX + b.maxX) / 2), y: roundMm((b.minY + b.maxY) / 2) };
  const s = cw ? -1 : 1;
  return transform(
    plan,
    refs,
    (p) => ({ x: c.x - s * (p.y - c.y), y: c.y + s * (p.x - c.x) }),
    (o) => ({ rotation: norm360(o.rotation + 90 * s) }),
    (col) => ({ width: col.depth, depth: col.width }),
  );
}

/** Mirror left ↔ right ("x") or top ↔ bottom ("y") about the group's centre. */
export function mirrorGroup(plan: FloorPlan, refs: ElementRef[], axis: "x" | "y"): FloorPlan {
  const b = groupBBox(plan, refs);
  if (!b) return plan;
  const cx = b.minX + b.maxX;
  const cy = b.minY + b.maxY;
  const out = transform(
    plan,
    refs,
    (p) => (axis === "x" ? { x: cx - p.x, y: p.y } : { x: p.x, y: cy - p.y }),
    (o) => ({ rotation: norm360(axis === "x" ? -o.rotation : 180 - o.rotation), mirrored: !o.mirrored }),
  );
  // Mirroring reverses polygon winding; keep rooms counter-clockwise.
  const R = idsOf(refs, "room");
  return { ...out, rooms: out.rooms.map((r) => (R.has(r.id) ? { ...r, polygon: [...r.polygon].reverse() } : r)) };
}

export function removeGroup(plan: FloorPlan, refs: ElementRef[]): FloorPlan {
  const W = idsOf(refs, "wall");
  const Op = idsOf(refs, "opening");
  const R = idsOf(refs, "room");
  const C = idsOf(refs, "column");
  const O = idsOf(refs, "object");
  const A = idsOf(refs, "annotation");
  return {
    ...plan,
    walls: plan.walls.filter((w) => !W.has(w.id)),
    openings: plan.openings.filter((o) => !Op.has(o.id) && !W.has(o.wall_id)),
    rooms: plan.rooms.filter((r) => !R.has(r.id)),
    columns: plan.columns.filter((c) => !C.has(c.id)),
    objects: plan.objects?.filter((o) => !O.has(o.id)),
    annotations: plan.annotations?.filter((a) => !A.has(a.id)),
  };
}

// ---------------------------------------------------------------- clipboard

export interface Clip {
  sourcePlanId: string;
  walls: Wall[];
  openings: FloorPlan["openings"];
  rooms: FloorPlan["rooms"];
  columns: FloorPlan["columns"];
  objects: NonNullable<FloorPlan["objects"]>;
  annotations: NonNullable<FloorPlan["annotations"]>;
}

let clipboard: Clip | null = null;
export const getClipboard = () => clipboard;

export function copyGroup(plan: FloorPlan, refs: ElementRef[]): number {
  clipboard = makeClip(plan, refs);
  const c = clipboard;
  return c.walls.length + c.rooms.length + c.columns.length + c.objects.length + c.annotations.length;
}

export function makeClip(plan: FloorPlan, refs: ElementRef[]): Clip {
  const W = idsOf(refs, "wall");
  const walls = plan.walls.filter((w) => W.has(w.id));
  return {
    sourcePlanId: plan.id,
    walls,
    // an opening only travels with its wall
    openings: plan.openings.filter((o) => W.has(o.wall_id)),
    rooms: plan.rooms.filter((r) => idsOf(refs, "room").has(r.id)),
    columns: plan.columns.filter((c) => idsOf(refs, "column").has(c.id)),
    objects: (plan.objects ?? []).filter((o) => idsOf(refs, "object").has(o.id)),
    annotations: (plan.annotations ?? []).filter((a) => idsOf(refs, "annotation").has(a.id)),
  };
}

/** Paste the clipboard with fresh ids, shifted by `d`. Returns the new plan and the pasted refs. */
export function pasteClip(plan: FloorPlan, clip: Clip, d: Point): { plan: FloorPlan; refs: ElementRef[] } {
  const mv = (p: Point) => roundPoint({ x: p.x + d.x, y: p.y + d.y });
  const wallIds = new Map<string, string>();
  const walls = clip.walls.map((w) => {
    const id = uid("w");
    wallIds.set(w.id, id);
    return { ...w, id, start: mv(w.start), end: mv(w.end) };
  });
  const openings = clip.openings.filter((o) => wallIds.has(o.wall_id)).map((o) => ({ ...o, id: uid("o"), wall_id: wallIds.get(o.wall_id)! }));
  const rooms = clip.rooms.map((r) => ({ ...r, id: uid("r"), polygon: r.polygon.map(mv) }));
  const columns = clip.columns.map((c) => ({ ...c, id: uid("c"), center: mv(c.center) }));
  const objects = clip.objects.map((o) => {
    const q = mv({ x: o.x, y: o.y });
    return { ...o, id: uid("ob"), x: q.x, y: q.y };
  });
  const annotations = clip.annotations.map((a) => ({ ...a, id: uid("an"), a: mv(a.a), b: a.b ? mv(a.b) : a.b }));
  const refs: ElementRef[] = [
    ...walls.map((x) => ({ kind: "wall" as const, id: x.id })),
    ...openings.map((x) => ({ kind: "opening" as const, id: x.id })),
    ...rooms.map((x) => ({ kind: "room" as const, id: x.id })),
    ...columns.map((x) => ({ kind: "column" as const, id: x.id })),
    ...objects.map((x) => ({ kind: "object" as const, id: x.id })),
    ...annotations.map((x) => ({ kind: "annotation" as const, id: x.id })),
  ];
  return {
    plan: {
      ...plan,
      walls: [...plan.walls, ...walls],
      openings: [...plan.openings, ...openings],
      rooms: [...plan.rooms, ...rooms],
      columns: [...plan.columns, ...columns],
      objects: [...(plan.objects ?? []), ...objects],
      annotations: [...(plan.annotations ?? []), ...annotations],
    },
    refs,
  };
}

export function describeGroup(refs: ElementRef[]): string {
  const names: Record<Kind, [string, string]> = {
    wall: ["wall", "walls"],
    opening: ["opening", "openings"],
    room: ["room", "rooms"],
    column: ["column", "columns"],
    object: ["item", "items"],
    annotation: ["note", "notes"],
  };
  const parts: string[] = [];
  for (const k of Object.keys(names) as Kind[]) {
    const n = refs.filter((r) => r.kind === k).length;
    if (n) parts.push(`${n} ${names[k][n === 1 ? 0 : 1]}`);
  }
  return parts.join(" · ");
}
