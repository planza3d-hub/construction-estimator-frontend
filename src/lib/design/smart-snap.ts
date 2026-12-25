// CAD-style inference snapping: endpoints, midpoints, walls, parallel /
// perpendicular / horizontal / vertical directions from an anchor, and
// alignment with other points. Returns the snapped point plus the guides
// the canvas draws so the user sees *why* it snapped.
import type { Point, Wall } from "@/lib/types";
import { add, dist, dot, normalize, perp, projectOnSegment, roundMm, roundPoint, scale, snapPointToGrid, sub, type SnapResult } from "@/lib/geometry";

export type GuideKind = "parallel" | "perpendicular" | "horizontal" | "vertical" | "align" | "extension";

export interface Guide {
  kind: GuideKind;
  a: Point;
  b: Point;
}

export interface GuideRef {
  wall: Wall;
  mark: "parallel" | "perpendicular";
}

export interface SmartSnapOptions {
  walls: Wall[];
  /** Other points to snap to (draft vertices, dimension ends, columns). */
  points?: Point[];
  /** Snap radius in metres. */
  radius: number;
  /** Where the segment being drawn starts (wall draft, dragged wall's other end). */
  anchor?: Point | null;
  /** Shift: only horizontal / vertical from the anchor. */
  ortho?: boolean;
  /** Turn grid snapping off (Alt). */
  free?: boolean;
}

interface Direction {
  d: Point;
  kind: "horizontal" | "vertical" | "parallel" | "perpendicular";
  refs: GuideRef[];
}

const angleKey = (d: Point) => {
  let a = (Math.atan2(d.y, d.x) * 180) / Math.PI;
  a = ((a % 180) + 180) % 180;
  return Math.round(a * 10) % 1800;
};

function directions(walls: Wall[], ortho: boolean): Direction[] {
  const byKey = new Map<number, Direction>();
  const put = (d: Point, kind: Direction["kind"], ref?: GuideRef) => {
    const k = angleKey(d);
    let e = byKey.get(k);
    if (!e) {
      e = { d, kind, refs: [] };
      byKey.set(k, e);
    }
    if (ref) e.refs.push(ref);
  };
  put({ x: 1, y: 0 }, "horizontal");
  put({ x: 0, y: 1 }, "vertical");
  if (!ortho) {
    for (const w of walls) {
      const v = sub(w.end, w.start);
      if (Math.hypot(v.x, v.y) < 0.05) continue;
      const d = normalize(v);
      put(d, "parallel", { wall: w, mark: "parallel" });
      put(perp(d), "perpendicular", { wall: w, mark: "perpendicular" });
    }
  }
  return [...byKey.values()];
}

/** Intersection of the infinite line (o, d) with segment ab, as a parameter t along d. */
function lineSegment(o: Point, d: Point, a: Point, b: Point): number | null {
  const e = sub(b, a);
  const den = d.x * e.y - d.y * e.x;
  if (Math.abs(den) < 1e-9) return null;
  const w = sub(a, o);
  const t = (w.x * e.y - w.y * e.x) / den;
  const u = (w.x * d.y - w.y * d.x) / den;
  return u >= -1e-6 && u <= 1 + 1e-6 ? t : null;
}

const LABEL: Record<string, string> = {
  endpoint: "Endpoint",
  midpoint: "Midpoint",
  wall: "On wall",
  intersection: "Intersection",
  horizontal: "Horizontal",
  vertical: "Vertical",
  parallel: "Parallel",
  perpendicular: "Perpendicular",
  align: "Aligned",
};

export function smartSnap(p: Point, o: SmartSnapOptions): SnapResult {
  const r = o.radius;
  const anchor = o.anchor ?? null;
  const ends: Point[] = [...(o.points ?? [])];
  for (const w of o.walls) ends.push(w.start, w.end);
  const others = anchor ? ends.filter((c) => dist(c, anchor) > 1e-3) : ends;

  // 1. endpoints, 2. midpoints – exact points win over everything else.
  let best: Point | null = null;
  let bestD = r;
  for (const c of ends) {
    const d = dist(c, p);
    if (d <= bestD) [best, bestD] = [c, d];
  }
  if (best) return { point: best, kind: "endpoint", label: LABEL.endpoint, guides: alignGuidesFor(best, others, r, anchor) };
  bestD = r * 0.8;
  for (const w of o.walls) {
    const m = { x: (w.start.x + w.end.x) / 2, y: (w.start.y + w.end.y) / 2 };
    const d = dist(m, p);
    if (d <= bestD) [best, bestD] = [m, d];
  }
  if (best) return { point: roundPoint(best), kind: "midpoint", label: LABEL.midpoint };

  // 3. a direction from the anchor
  if (anchor && dist(anchor, p) > r) {
    const v = sub(p, anchor);
    let lock: Direction | null = null;
    let off = o.ortho ? Infinity : r;
    for (const c of directions(o.walls, !!o.ortho)) {
      const along = dot(v, c.d);
      const q = add(anchor, scale(c.d, along));
      const d = dist(q, p);
      if (d <= off) [lock, off] = [c, d];
    }
    if (lock) {
      // Point on the guide: prefer a crossing (another point's alignment, a wall),
      // else round the length.
      const d = lock.d;
      let q: Point | null = null;
      let qD = r;
      let extra: Guide | null = null;
      let kind: SnapResult["kind"] = "guide";
      for (const c of others) {
        for (const axis of ["x", "y"] as const) {
          const comp = axis === "x" ? d.x : d.y;
          if (Math.abs(comp) < 0.05) continue;
          const t = ((axis === "x" ? c.x - anchor.x : c.y - anchor.y) / comp);
          const at = add(anchor, scale(d, t));
          const dd = dist(at, p);
          if (dd < qD) {
            [q, qD] = [at, dd];
            extra = { kind: "align", a: c, b: at };
            kind = "guide";
          }
        }
      }
      for (const w of o.walls) {
        const t = lineSegment(anchor, d, w.start, w.end);
        if (t == null || t <= 1e-3) continue;
        const at = add(anchor, scale(d, t));
        const dd = dist(at, p);
        if (dd < qD) {
          [q, qD] = [at, dd];
          extra = null;
          kind = "intersection";
        }
      }
      if (!q) {
        const step = o.free ? 0.001 : r < 0.03 ? 0.01 : 0.05;
        const L = Math.round(dot(v, d) / step) * step;
        q = add(anchor, scale(d, L));
      }
      const point = roundPoint(q);
      // Reference wall nearest to the cursor gets the ∥ / ⊥ badge.
      const ref = lock.refs.length
        ? [...lock.refs].sort((a, b) => projectOnSegment(p, a.wall.start, a.wall.end).distance - projectOnSegment(p, b.wall.start, b.wall.end).distance)[0]
        : null;
      const kindLabel = ref ? ref.mark : lock.kind;
      const guides: Guide[] = [{ kind: kindLabel, a: anchor, b: point }];
      if (extra) guides.push(extra);
      return {
        point,
        kind,
        label: kind === "intersection" ? `${LABEL[kindLabel]} · on wall` : extra ? `${LABEL[kindLabel]} · aligned` : LABEL[kindLabel],
        guides,
        refs: ref ? [ref] : [],
        anchor,
      };
    }
  }

  // 4. on a wall
  let onWall: Point | null = null;
  bestD = r * 0.8;
  for (const w of o.walls) {
    const pr = projectOnSegment(p, w.start, w.end);
    if (pr.distance <= bestD && pr.t > 0 && pr.t < 1) [onWall, bestD] = [pr.point, pr.distance];
  }
  if (onWall) return { point: roundPoint(onWall), kind: "wall", label: LABEL.wall };

  // 5. aligned with other points (x and/or y), grid for the free axis
  const g = o.free ? p : snapPointToGrid(p);
  let x = g.x;
  let y = g.y;
  let ax: Point | null = null;
  let ay: Point | null = null;
  let dx = r;
  let dy = r;
  for (const c of others) {
    if (Math.abs(c.x - p.x) < dx) [ax, dx] = [c, Math.abs(c.x - p.x)];
    if (Math.abs(c.y - p.y) < dy) [ay, dy] = [c, Math.abs(c.y - p.y)];
  }
  if (ax) x = ax.x;
  if (ay) y = ay.y;
  const point = { x: roundMm(x), y: roundMm(y) };
  const guides: Guide[] = [];
  if (ax) guides.push({ kind: "align", a: ax, b: point });
  if (ay) guides.push({ kind: "align", a: ay, b: point });
  if (guides.length) return { point, kind: "align", label: LABEL.align, guides };
  return { point, kind: o.free ? "none" : "grid" };
}

/** Alignment guides through a snapped endpoint (purely visual). */
function alignGuidesFor(pt: Point, others: Point[], r: number, anchor: Point | null): Guide[] {
  if (!anchor) return [];
  const out: Guide[] = [];
  if (Math.abs(anchor.y - pt.y) < 1e-3) out.push({ kind: "horizontal", a: anchor, b: pt });
  else if (Math.abs(anchor.x - pt.x) < 1e-3) out.push({ kind: "vertical", a: anchor, b: pt });
  void others;
  void r;
  return out;
}
