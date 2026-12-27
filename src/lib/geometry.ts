// Pure 2D geometry helpers for floor plans.
// World units are metres with the Y axis pointing UP (CAD convention).
import type { Column, FloorPlan, Opening, Point, Room, Wall } from "./types";

export const EPS = 1e-9;
export const GRID_SNAP = 0.05; // metres

// ---------------------------------------------------------------- units

export const mToMm = (m: number): number => Math.round(m * 1000);
export const mmToM = (mm: number): number => mm / 1000;

/** Round to millimetre precision to avoid float noise in saved geometry. */
export const roundMm = (m: number): number => Math.round(m * 1000) / 1000;
export const roundPoint = (p: Point): Point => ({ x: roundMm(p.x), y: roundMm(p.y) });

// ---------------------------------------------------------------- vectors

export const vec = (x: number, y: number): Point => ({ x, y });
export const add = (a: Point, b: Point): Point => ({ x: a.x + b.x, y: a.y + b.y });
export const sub = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y });
export const scale = (a: Point, k: number): Point => ({ x: a.x * k, y: a.y * k });
export const dot = (a: Point, b: Point): number => a.x * b.x + a.y * b.y;
export const cross = (a: Point, b: Point): number => a.x * b.y - a.y * b.x;
export const len = (a: Point): number => Math.hypot(a.x, a.y);
export const dist = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);
export const lerp = (a: Point, b: Point, t: number): Point => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
export const samePoint = (a: Point, b: Point, tol = 1e-3): boolean => dist(a, b) <= tol;

export function normalize(a: Point): Point {
  const l = len(a);
  return l < EPS ? { x: 0, y: 0 } : { x: a.x / l, y: a.y / l };
}

/** Left-hand normal (rotate +90°). */
export const perp = (a: Point): Point => ({ x: -a.y, y: a.x });

export function angleDeg(a: Point, b: Point): number {
  return (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
}

// ---------------------------------------------------------------- segments

export interface Projection {
  /** Closest point on the segment. */
  point: Point;
  /** Parameter 0..1 along the segment (clamped). */
  t: number;
  /** Distance along the segment from its start (m). */
  along: number;
  /** Distance from the query point to the segment. */
  distance: number;
}

export function projectOnSegment(p: Point, a: Point, b: Point): Projection {
  const ab = sub(b, a);
  const l2 = dot(ab, ab);
  const t = l2 < EPS ? 0 : Math.max(0, Math.min(1, dot(sub(p, a), ab) / l2));
  const point = lerp(a, b, t);
  return { point, t, along: t * Math.sqrt(l2), distance: dist(p, point) };
}

export const wallLength = (w: Wall): number => dist(w.start, w.end);
export const wallDir = (w: Wall): Point => normalize(sub(w.end, w.start));
export const pointAlongWall = (w: Wall, along: number): Point => add(w.start, scale(wallDir(w), along));

/** Rectangle around the centre-line segment [from, to] (distances along the wall). */
export function wallSegmentPolygon(w: Wall, from: number, to: number): Point[] {
  const d = wallDir(w);
  const n = scale(perp(d), w.thickness / 2);
  const a = add(w.start, scale(d, from));
  const b = add(w.start, scale(d, to));
  return [add(a, n), add(b, n), sub(b, n), sub(a, n)];
}

/** Full wall outline from centre-line ± thickness/2. */
export function wallPolygon(w: Wall): Point[] {
  return wallSegmentPolygon(w, 0, wallLength(w));
}

/** True if another wall shares this endpoint (within tolerance). */
export function endpointJoined(walls: Wall[], self: Wall, p: Point, tol = 0.01): boolean {
  return walls.some(
    (o) => o.id !== self.id && (samePoint(o.start, p, tol) || samePoint(o.end, p, tol) || projectOnSegment(p, o.start, o.end).distance <= tol),
  );
}

export interface Interval {
  from: number;
  to: number;
}

/** Interval along the wall occupied by an opening (clamped to the wall). */
export function openingInterval(o: Opening, wallLen: number): Interval {
  const from = Math.max(0, o.position - o.width / 2);
  const to = Math.min(wallLen, o.position + o.width / 2);
  return { from, to };
}

/**
 * Solid pieces of a wall after cutting out openings. Ends are extended by
 * thickness/2 where the wall joins another one, so L and T corners close cleanly.
 */
export function wallSolidIntervals(w: Wall, openings: Opening[], walls: Wall[]): Interval[] {
  const L = wallLength(w);
  const startExt = endpointJoined(walls, w, w.start) ? w.thickness / 2 : 0;
  const endExt = endpointJoined(walls, w, w.end) ? w.thickness / 2 : 0;
  const cuts = openings
    .filter((o) => o.wall_id === w.id)
    .map((o) => openingInterval(o, L))
    .filter((i) => i.to - i.from > EPS)
    .sort((a, b) => a.from - b.from);
  const out: Interval[] = [];
  let cursor = -startExt;
  for (const c of cuts) {
    if (c.from > cursor + EPS) out.push({ from: cursor, to: c.from });
    cursor = Math.max(cursor, c.to);
  }
  if (L + endExt > cursor + EPS) out.push({ from: cursor, to: L + endExt });
  return out;
}

/** Clamp an opening centre so the opening stays within its wall. */
export function clampOpeningPosition(position: number, width: number, wallLen: number): number {
  const half = width / 2;
  if (wallLen <= width) return wallLen / 2;
  return Math.max(half, Math.min(wallLen - half, position));
}

// ---------------------------------------------------------------- polygons

/** Signed area (positive when counter-clockwise). */
export function signedArea(poly: Point[]): number {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    a += p.x * q.y - q.x * p.y;
  }
  return a / 2;
}

export const polygonArea = (poly: Point[]): number => Math.abs(signedArea(poly));

export function polygonPerimeter(poly: Point[]): number {
  let s = 0;
  for (let i = 0; i < poly.length; i++) s += dist(poly[i], poly[(i + 1) % poly.length]);
  return s;
}

export function polygonCentroid(poly: Point[]): Point {
  const a = signedArea(poly);
  if (Math.abs(a) < EPS) {
    const n = Math.max(poly.length, 1);
    return poly.reduce((acc, p) => ({ x: acc.x + p.x / n, y: acc.y + p.y / n }), { x: 0, y: 0 });
  }
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    const f = p.x * q.y - q.x * p.y;
    cx += (p.x + q.x) * f;
    cy += (p.y + q.y) * f;
  }
  return { x: cx / (6 * a), y: cy / (6 * a) };
}

export function pointInPolygon(p: Point, poly: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

export function columnPolygon(c: Column): Point[] {
  const hw = c.width / 2;
  const hd = c.depth / 2;
  return [
    { x: c.center.x - hw, y: c.center.y - hd },
    { x: c.center.x + hw, y: c.center.y - hd },
    { x: c.center.x + hw, y: c.center.y + hd },
    { x: c.center.x - hw, y: c.center.y + hd },
  ];
}

// ---------------------------------------------------------------- bounds

export interface BBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export function bboxOf(points: Point[]): BBox | null {
  if (points.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  return { minX, minY, maxX, maxY };
}

export function unionBBox(a: BBox | null, b: BBox | null): BBox | null {
  if (!a) return b;
  if (!b) return a;
  return {
    minX: Math.min(a.minX, b.minX),
    minY: Math.min(a.minY, b.minY),
    maxX: Math.max(a.maxX, b.maxX),
    maxY: Math.max(a.maxY, b.maxY),
  };
}

/** Bounds of all plan geometry (walls incl. thickness, rooms, columns). */
export function planBBox(plan: Pick<FloorPlan, "walls" | "rooms" | "columns" | "objects" | "annotations">): BBox | null {
  const pts: Point[] = [];
  for (const w of plan.walls) pts.push(...wallPolygon(w));
  for (const r of plan.rooms) pts.push(...r.polygon);
  for (const c of plan.columns) pts.push(...columnPolygon(c));
  for (const o of plan.objects ?? []) {
    // the turned outline: a long compound wall must not count as wide as it is long
    const t = (o.rotation * Math.PI) / 180;
    const c = Math.abs(Math.cos(t));
    const n = Math.abs(Math.sin(t));
    const hx = (o.width * c + o.depth * n) / 2;
    const hy = (o.width * n + o.depth * c) / 2;
    pts.push({ x: o.x - hx, y: o.y - hy }, { x: o.x + hx, y: o.y + hy });
  }
  for (const a of plan.annotations ?? []) {
    pts.push(a.a);
    if (a.b) pts.push(a.b);
  }
  return bboxOf(pts);
}

// ---------------------------------------------------------------- snapping

export const snapToGrid = (v: number, step = GRID_SNAP): number => Math.round(v / step) * step;
export const snapPointToGrid = (p: Point, step = GRID_SNAP): Point =>
  roundPoint({ x: snapToGrid(p.x, step), y: snapToGrid(p.y, step) });

/** Constrain `p` so the segment from `anchor` is horizontal or vertical. */
export function orthoConstrain(anchor: Point, p: Point): Point {
  const dx = Math.abs(p.x - anchor.x);
  const dy = Math.abs(p.y - anchor.y);
  return dx >= dy ? { x: p.x, y: anchor.y } : { x: anchor.x, y: p.y };
}

export interface SnapResult {
  point: Point;
  kind: "endpoint" | "midpoint" | "wall" | "intersection" | "guide" | "align" | "grid" | "none";
  /** Short text shown by the cursor ("Parallel", "Endpoint"…). */
  label?: string;
  /** Inference lines to draw (smart guides). */
  guides?: { kind: "parallel" | "perpendicular" | "horizontal" | "vertical" | "align" | "extension"; a: Point; b: Point }[];
  /** Walls the result is parallel / perpendicular to. */
  refs?: { wall: Wall; mark: "parallel" | "perpendicular" }[];
  anchor?: Point | null;
}

export interface SnapOptions {
  walls: Wall[];
  /** Extra candidate points (e.g. the in-progress polyline vertices). */
  extraPoints?: Point[];
  /** Snap radius in metres (convert from pixels with the current zoom). */
  radius: number;
  grid?: boolean;
  /** Anchor for orthogonal constraint (Shift). */
  orthoFrom?: Point | null;
}

/** Snap priority: endpoints → (ortho constraint) → grid. */
export function snapPoint(p: Point, opts: SnapOptions): SnapResult {
  const candidates: Point[] = [...(opts.extraPoints ?? [])];
  for (const w of opts.walls) candidates.push(w.start, w.end);

  let best: Point | null = null;
  let bestD = opts.radius;
  for (const c of candidates) {
    const d = dist(c, p);
    if (d <= bestD) {
      best = c;
      bestD = d;
    }
  }
  if (best) {
    // Respect ortho if requested and the endpoint breaks it noticeably.
    if (opts.orthoFrom) {
      const o = orthoConstrain(opts.orthoFrom, best);
      if (dist(o, best) < 1e-3) return { point: best, kind: "endpoint" };
    } else {
      return { point: best, kind: "endpoint" };
    }
  }

  let q = opts.orthoFrom ? orthoConstrain(opts.orthoFrom, p) : p;
  if (opts.grid !== false) {
    q = opts.orthoFrom
      ? Math.abs(q.y - opts.orthoFrom.y) < EPS
        ? { x: snapToGrid(q.x), y: q.y }
        : { x: q.x, y: snapToGrid(q.y) }
      : snapPointToGrid(q);
    return { point: roundPoint(q), kind: "grid" };
  }
  return { point: q, kind: "none" };
}

// ---------------------------------------------------------------- hit testing

export type ElementRef =
  | { kind: "wall"; id: string }
  | { kind: "opening"; id: string }
  | { kind: "room"; id: string }
  | { kind: "column"; id: string }
  | { kind: "object"; id: string }
  | { kind: "annotation"; id: string };

export interface HitOptions {
  /** Pick tolerance in metres. */
  tolerance: number;
  rooms?: boolean;
}

/** Topmost element under p: openings → columns → walls → rooms. */
export function hitTest(plan: FloorPlan, p: Point, opts: HitOptions): ElementRef | null {
  const wallsById = new Map(plan.walls.map((w) => [w.id, w]));

  for (const o of plan.openings) {
    const w = wallsById.get(o.wall_id);
    if (!w) continue;
    const pr = projectOnSegment(p, w.start, w.end);
    if (pr.distance <= w.thickness / 2 + opts.tolerance && Math.abs(pr.along - o.position) <= o.width / 2) {
      return { kind: "opening", id: o.id };
    }
  }
  for (const c of plan.columns) {
    if (
      Math.abs(p.x - c.center.x) <= c.width / 2 + opts.tolerance &&
      Math.abs(p.y - c.center.y) <= c.depth / 2 + opts.tolerance
    )
      return { kind: "column", id: c.id };
  }
  let bestWall: Wall | null = null;
  let bestD = Infinity;
  for (const w of plan.walls) {
    const d = projectOnSegment(p, w.start, w.end).distance;
    if (d <= w.thickness / 2 + opts.tolerance && d < bestD) {
      bestWall = w;
      bestD = d;
    }
  }
  if (bestWall) return { kind: "wall", id: bestWall.id };
  if (opts.rooms !== false) {
    // Smallest containing room wins (nested polygons).
    let best: Room | null = null;
    let bestArea = Infinity;
    for (const r of plan.rooms) {
      if (r.polygon.length >= 3 && pointInPolygon(p, r.polygon)) {
        const a = polygonArea(r.polygon);
        if (a < bestArea) {
          best = r;
          bestArea = a;
        }
      }
    }
    if (best) return { kind: "room", id: best.id };
  }
  return null;
}

/** Nearest wall to p within tolerance (for placing openings). */
export function nearestWall(walls: Wall[], p: Point, tolerance: number): { wall: Wall; proj: Projection } | null {
  let best: { wall: Wall; proj: Projection } | null = null;
  for (const w of walls) {
    const proj = projectOnSegment(p, w.start, w.end);
    if (proj.distance <= w.thickness / 2 + tolerance && (!best || proj.distance < best.proj.distance)) {
      best = { wall: w, proj };
    }
  }
  return best;
}

// ---------------------------------------------------------------- misc

/** Next free tag with a prefix, e.g. D1, D2 … */
export function nextTag(openings: Opening[], prefix: string): string {
  let max = 0;
  const re = new RegExp(`^${prefix}(\\d+)$`, "i");
  for (const o of openings) {
    const m = o.tag ? re.exec(o.tag) : null;
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `${prefix}${max + 1}`;
}

export function emptyPlan(name: string, levels: number): FloorPlan {
  return {
    id: "",
    name,
    levels,
    walls: [],
    openings: [],
    rooms: [],
    columns: [],
    staircases: 0,
    source: { kind: "manual", file_id: null, file_name: null, detected_unit: null },
    underlay: null,
  };
}
