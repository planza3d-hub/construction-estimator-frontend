// Turns a FloorPlan into simple 3D pieces (boxes and floor polygons).
// Plan coordinates are metres with Y up (CAD); the scene maps plan (x, y) to
// world (x, ·, -y) so the top view reads exactly like the drawing.
import type { FloorPlan, Opening, Point, ProjectIntake, Room, Wall } from "@/lib/types";
import type { FloorFinish } from "./textures";

export interface Heights {
  wall: number; // clear storey height up to slab soffit (m)
  door: number;
  window: number;
  sill: number;
  ventilator: number;
  ventilatorSill: number;
}

export const DEFAULT_HEIGHTS: Heights = { wall: 2.85, door: 2.1, window: 1.2, sill: 0.9, ventilator: 0.45, ventilatorSill: 1.8 };

/** Clear heights from the project's requirements (floor-to-floor minus slab). */
export function heightsFromIntake(intake?: ProjectIntake | null): Heights {
  if (!intake) return DEFAULT_HEIGHTS;
  const ftf = intake.building?.typical_floor_height ?? 3.0;
  const slab = intake.structure?.slab_thickness ?? 0.125;
  const o = intake.openings;
  return {
    wall: Math.max(2.2, ftf - slab),
    door: o?.door_height ?? DEFAULT_HEIGHTS.door,
    window: o?.window_height ?? DEFAULT_HEIGHTS.window,
    sill: o?.window_sill ?? DEFAULT_HEIGHTS.sill,
    ventilator: o?.ventilator_height ?? DEFAULT_HEIGHTS.ventilator,
    ventilatorSill: o?.ventilator_sill ?? DEFAULT_HEIGHTS.ventilatorSill,
  };
}

/** An oriented box: centre in plan coords, elevation range, length along `angle`. */
export interface Box {
  key: string;
  cx: number;
  cy: number;
  z0: number;
  z1: number;
  length: number;
  depth: number;
  angle: number; // radians, plan frame
  part: "wall" | "lintel" | "sill" | "column" | "glass" | "door" | "frame" | "furniture";
  color?: string;
  wallKind?: Wall["kind"];
}

export interface FloorPiece {
  key: string;
  room: Room;
  finish: FloorFinish | null;
  area: number;
  centroid: Point;
}

const EPS = 1e-6;

/** Door leaves stand open at right angles to the wall, leaving the doorway clear (radians). */
export const DOOR_OPEN = (88 * Math.PI) / 180;

export function polygonArea(poly: Point[]): number {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    a += p.x * q.y - q.x * p.y;
  }
  return a / 2;
}

export function centroid(poly: Point[]): Point {
  const a = polygonArea(poly);
  if (Math.abs(a) < EPS) {
    const n = poly.length || 1;
    return { x: poly.reduce((s, p) => s + p.x, 0) / n, y: poly.reduce((s, p) => s + p.y, 0) / n };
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

export function openingSize(o: Opening, h: Heights): { sill: number; top: number } {
  switch (o.kind) {
    case "window":
      return { sill: o.sill ?? h.sill, top: (o.sill ?? h.sill) + (o.height ?? h.window) };
    case "ventilator":
      return { sill: o.sill ?? h.ventilatorSill, top: (o.sill ?? h.ventilatorSill) + (o.height ?? h.ventilator) };
    default:
      return { sill: o.sill ?? 0, top: o.height ?? h.door };
  }
}

/** Wall runs between openings, plus sills, lintels, glass and door leaves. */
export function wallPieces(plan: FloorPlan, h: Heights, cut: number): Box[] {
  const out: Box[] = [];
  const byWall = new Map<string, Opening[]>();
  for (const o of plan.openings) byWall.set(o.wall_id, [...(byWall.get(o.wall_id) ?? []), o]);

  for (const w of plan.walls) {
    const dx = w.end.x - w.start.x;
    const dy = w.end.y - w.start.y;
    const L = Math.hypot(dx, dy);
    if (L < 0.01) continue;
    const ux = dx / L;
    const uy = dy / L;
    const angle = Math.atan2(dy, dx);
    const H = Math.min(w.height ?? h.wall, cut);
    const t = w.thickness;
    const at = (s: number) => ({ x: w.start.x + ux * s, y: w.start.y + uy * s });
    const box = (key: string, a: number, b: number, z0: number, z1: number, part: Box["part"], depth = t, extra: Partial<Box> = {}) => {
      if (b - a < 0.005 || z1 - z0 < 0.005) return;
      const c = at((a + b) / 2);
      out.push({ key, cx: c.x, cy: c.y, z0, z1, length: b - a, depth, angle, part, wallKind: w.kind, ...extra });
    };

    const ops = (byWall.get(w.id) ?? [])
      .map((o) => ({ o, a: Math.max(0, o.position - o.width / 2), b: Math.min(L, o.position + o.width / 2) }))
      .filter((x) => x.b - x.a > 0.05)
      .sort((p, q) => p.a - q.a);

    // Solid runs; ends extended by half the thickness to close corners.
    let s = -t / 2;
    ops.forEach(({ a, b }, i) => {
      box(`${w.id}-run${i}`, s, a, 0, H, "wall");
      s = b;
    });
    box(`${w.id}-runEnd`, s, L + t / 2, 0, H, "wall");

    for (const { o, a, b } of ops) {
      const { sill, top } = openingSize(o, h);
      const k = `${w.id}-${o.id}`;
      box(`${k}-sill`, a, b, 0, Math.min(sill, H), "sill");
      if (top < H) box(`${k}-lintel`, a, b, top, H, "lintel");
      const glassTop = Math.min(top, H);
      if (o.kind === "window" || o.kind === "ventilator" || o.kind === "sliding_door") {
        if (glassTop > sill) {
          box(`${k}-glass`, a, b, sill, glassTop, "glass", 0.012);
          // frame: head, sill and jambs
          box(`${k}-fh`, a, b, Math.max(sill, glassTop - 0.05), glassTop, "frame", 0.07);
          box(`${k}-fs`, a, b, sill, Math.min(glassTop, sill + 0.05), "frame", 0.07);
          box(`${k}-fj1`, a, a + 0.05, sill, glassTop, "frame", 0.07);
          box(`${k}-fj2`, b - 0.05, b, sill, glassTop, "frame", 0.07);
          if (o.kind === "sliding_door" || b - a > 1.1) box(`${k}-mull`, (a + b) / 2 - 0.025, (a + b) / 2 + 0.025, sill, glassTop, "frame", 0.07);
        }
      } else if (o.kind === "door") {
        // Leaf hinged at the start jamb, swung open towards the wall's left side.
        const leafW = b - a - 0.08;
        const open = DOOR_OPEN;
        const hinge = at(a + 0.04);
        const nx = -uy;
        const ny = ux;
        const dirX = ux * Math.cos(open) + nx * Math.sin(open);
        const dirY = uy * Math.cos(open) + ny * Math.sin(open);
        const leafTop = Math.min(top - 0.03, H);
        if (leafTop > 0.1 && leafW > 0.2) {
          out.push({
            key: `${k}-leaf`,
            cx: hinge.x + (dirX * leafW) / 2 + nx * (t / 2),
            cy: hinge.y + (dirY * leafW) / 2 + ny * (t / 2),
            z0: 0.01,
            z1: leafTop,
            length: leafW,
            depth: 0.04,
            angle: Math.atan2(dirY, dirX),
            part: "door",
          });
        }
        box(`${k}-dj1`, a, a + 0.06, 0, Math.min(top, H), "frame", t + 0.02);
        box(`${k}-dj2`, b - 0.06, b, 0, Math.min(top, H), "frame", t + 0.02);
      }
    }
  }

  for (const c of plan.columns) {
    out.push({ key: `col-${c.id}`, cx: c.center.x, cy: c.center.y, z0: 0, z1: Math.min(h.wall, cut), length: c.width, depth: c.depth, angle: 0, part: "column" });
  }
  return out;
}

export function floorPieces(plan: FloorPlan, finishFor: (kind: string) => FloorFinish | null): FloorPiece[] {
  return plan.rooms
    .filter((r) => r.polygon.length >= 3)
    .map((r) => ({ key: r.id, room: r, finish: finishFor(r.kind), area: Math.abs(polygonArea(r.polygon)), centroid: centroid(r.polygon) }));
}

// ───────────────────────────── furniture ─────────────────────────────

interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

type Side = "bottom" | "top" | "left" | "right";

/** Doors and openings near a room side make it a poor place for furniture. */
function sideBlocked(plan: FloorPlan, r: Rect, side: Side, windowsToo = false): number {
  const pts = plan.openings
    .filter((o) => windowsToo || o.kind === "door" || o.kind === "sliding_door" || o.kind === "opening")
    .map((o) => {
      const w = plan.walls.find((x) => x.id === o.wall_id);
      if (!w) return null;
      const L = Math.hypot(w.end.x - w.start.x, w.end.y - w.start.y) || 1;
      return { x: w.start.x + ((w.end.x - w.start.x) * o.position) / L, y: w.start.y + ((w.end.y - w.start.y) * o.position) / L, half: o.width / 2 + 0.25 };
    })
    .filter((p): p is { x: number; y: number; half: number } => !!p);
  let hits = 0;
  for (const p of pts) {
    const near = 0.5;
    if (side === "bottom" && Math.abs(p.y - r.y0) < near && p.x > r.x0 - p.half && p.x < r.x1 + p.half) hits++;
    if (side === "top" && Math.abs(p.y - r.y1) < near && p.x > r.x0 - p.half && p.x < r.x1 + p.half) hits++;
    if (side === "left" && Math.abs(p.x - r.x0) < near && p.y > r.y0 - p.half && p.y < r.y1 + p.half) hits++;
    if (side === "right" && Math.abs(p.x - r.x1) < near && p.y > r.y0 - p.half && p.y < r.y1 + p.half) hits++;
  }
  return hits;
}

/**
 * Place an item of size (w along the wall, d into the room) against a side,
 * offset `along` from the side's centre. Returns a box in plan coordinates.
 */
function against(r: Rect, side: Side, w: number, d: number, along = 0, gap = 0.02) {
  const cx = (r.x0 + r.x1) / 2;
  const cy = (r.y0 + r.y1) / 2;
  switch (side) {
    case "bottom":
      return { cx: cx + along, cy: r.y0 + gap + d / 2, length: w, depth: d, angle: 0 };
    case "top":
      return { cx: cx + along, cy: r.y1 - gap - d / 2, length: w, depth: d, angle: 0 };
    case "left":
      return { cx: r.x0 + gap + d / 2, cy: cy + along, length: w, depth: d, angle: Math.PI / 2 };
    case "right":
      return { cx: r.x1 - gap - d / 2, cy: cy + along, length: w, depth: d, angle: Math.PI / 2 };
  }
}

/** Point `dist` metres from a side, towards the room centre. */
function inward(r: Rect, side: Side, dist: number, along = 0): Point {
  const cx = (r.x0 + r.x1) / 2;
  const cy = (r.y0 + r.y1) / 2;
  if (side === "bottom") return { x: cx + along, y: r.y0 + dist };
  if (side === "top") return { x: cx + along, y: r.y1 - dist };
  if (side === "left") return { x: r.x0 + dist, y: cy + along };
  return { x: r.x1 - dist, y: cy + along };
}

const OPPOSITE: Record<Side, Side> = { bottom: "top", top: "bottom", left: "right", right: "left" };

/** Simple, scale-true furniture so each room reads at a glance. */
export function furniture(plan: FloorPlan): Box[] {
  const out: Box[] = [];
  for (const room of plan.rooms) {
    if (room.polygon.length < 3) continue;
    const xs = room.polygon.map((p) => p.x);
    const ys = room.polygon.map((p) => p.y);
    const r: Rect = { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
    const W = r.x1 - r.x0;
    const D = r.y1 - r.y0;
    // Only furnish (nearly) rectangular rooms – irregular shapes are skipped.
    if (Math.abs(polygonArea(room.polygon)) < 0.85 * W * D || W < 1.2 || D < 1.2) continue;

    const sides: Side[] = ["top", "bottom", "left", "right"];
    const spanOf = (s: Side) => (s === "top" || s === "bottom" ? W : D);
    const depthOf = (s: Side) => (s === "top" || s === "bottom" ? D : W);
    const best = (minSpan: number, minDepth: number, prefer: (s: Side) => number = () => 0) =>
      sides
        .filter((s) => spanOf(s) >= minSpan && depthOf(s) >= minDepth)
        .sort((a, b) => sideBlocked(plan, r, a) - sideBlocked(plan, r, b) || prefer(b) - prefer(a))[0];
    const add = (key: string, b: ReturnType<typeof against>, z0: number, z1: number, color: string) =>
      out.push({ key: `${room.id}-${key}`, ...b, z0, z1, part: "furniture", color });
    const at = (key: string, p: Point, w: number, d: number, angle: number, z0: number, z1: number, color: string) =>
      out.push({ key: `${room.id}-${key}`, cx: p.x, cy: p.y, length: w, depth: d, angle, z0, z1, part: "furniture", color });
    const angleOf = (s: Side) => (s === "left" || s === "right" ? Math.PI / 2 : 0);

    switch (room.kind) {
      case "bedroom": {
        const double = Math.min(W, D) >= 2.7;
        const bw = double ? 1.8 : 1.0;
        const s = best(bw + 0.2, 2.6, spanOf);
        if (!s) break;
        add("headboard", against(r, s, bw + 0.1, 0.08), 0, 1.0, "#6b5443");
        add("bed", against(r, s, bw, 2.0, 0, 0.1), 0, 0.42, "#ece7df");
        add("duvet", against(r, s, bw - 0.04, 1.35, 0, 0.75), 0.42, 0.5, "#8aa3b8");
        add("pillow1", against(r, s, bw / 2 - 0.12, 0.35, -bw / 4, 0.16), 0.42, 0.56, "#ffffff");
        if (double) add("pillow2", against(r, s, bw / 2 - 0.12, 0.35, bw / 4, 0.16), 0.42, 0.56, "#ffffff");
        if (spanOf(s) >= bw + 1.3) {
          add("side1", against(r, s, 0.45, 0.4, -(bw / 2 + 0.3)), 0, 0.5, "#8a6a4f");
          add("side2", against(r, s, 0.45, 0.4, bw / 2 + 0.3), 0, 0.5, "#8a6a4f");
        }
        // Wardrobe on a side wall, clear of the bed (0.6 deep + 0.5 m passage) and of doors/windows.
        const clear = (spanOf(s) - bw) / 2 >= 1.1;
        const ws = clear ? sides.find((x) => x !== s && x !== OPPOSITE[s] && spanOf(x) >= 1.6 && sideBlocked(plan, r, x, true) === 0) : undefined;
        if (ws) add("wardrobe", against(r, ws, Math.min(2.0, spanOf(ws) - 0.6), 0.6), 0, 2.1, "#b9a58f");
        break;
      }
      case "living":
      case "hall": {
        const s = best(2.4, 3.0, spanOf);
        if (!s) break;
        add("sofa", against(r, s, 2.2, 0.9), 0, 0.42, "#7c8a95");
        add("sofaBack", against(r, s, 2.2, 0.2), 0.42, 0.85, "#6e7b85");
        add("rug", against(r, s, 2.0, 1.5, 0, 1.0), 0, 0.012, "#d8c9b2");
        add("table", against(r, s, 1.0, 0.55, 0, 1.45), 0, 0.42, "#6b5443");
        const tv = OPPOSITE[s];
        if (sideBlocked(plan, r, tv) === 0) {
          add("tvUnit", against(r, tv, 1.8, 0.4), 0, 0.45, "#4a4038");
          add("tv", against(r, tv, 1.3, 0.05, 0, 0.12), 0.75, 1.5, "#1c1c1e");
        }
        break;
      }
      case "dining": {
        if (W < 2.4 || D < 2.2) break;
        const long = W >= D;
        const c = { x: (r.x0 + r.x1) / 2, y: (r.y0 + r.y1) / 2 };
        at("table", c, 1.6, 0.9, long ? 0 : Math.PI / 2, 0, 0.75, "#7a5a40");
        for (const [i, off] of [-0.5, 0, 0.5].entries())
          for (const sgn of [-1, 1]) {
            const p = long ? { x: c.x + off, y: c.y + sgn * 0.7 } : { x: c.x + sgn * 0.7, y: c.y + off };
            at(`chair${i}${sgn}`, p, 0.42, 0.42, 0, 0, 0.45, "#a88a6c");
          }
        break;
      }
      case "kitchen": {
        const s = best(1.8, 1.5, spanOf);
        if (!s) break;
        const len = spanOf(s) - 0.1;
        add("counter", against(r, s, len, 0.6), 0, 0.85, "#e8e3da");
        add("top", against(r, s, len + 0.02, 0.62), 0.85, 0.89, "#2f2d2c");
        add("hob", against(r, s, 0.6, 0.45, len / 4, 0.08), 0.89, 0.9, "#111111");
        add("sink", against(r, s, 0.6, 0.42, -len / 4, 0.09), 0.86, 0.895, "#c9ced2");
        add("wallCab", against(r, s, len, 0.35), 1.5, 2.2, "#d9d2c6");
        break;
      }
      case "toilet":
      case "bathroom": {
        const s = best(1.0, 1.2);
        if (!s) break;
        const span = spanOf(s);
        add("wc", against(r, s, 0.38, 0.65, span / 2 - 0.35), 0, 0.42, "#ffffff");
        add("cistern", against(r, s, 0.45, 0.18, span / 2 - 0.35), 0.42, 0.8, "#f6f6f6");
        if (span >= 1.6) add("basin", against(r, s, 0.55, 0.42, -(span / 2 - 0.4)), 0.78, 0.86, "#ffffff");
        const sh = OPPOSITE[s];
        if (depthOf(s) >= 1.9) add("shower", against(r, sh, Math.min(0.9, spanOf(sh) - 0.1), 0.9), 0, 0.03, "#b7c2c8");
        break;
      }
      case "study":
      case "office":
      case "cabin": {
        const s = best(1.4, 1.6);
        if (!s) break;
        add("desk", against(r, s, 1.3, 0.65), 0.72, 0.76, "#8a6a4f");
        add("chair", against(r, s, 0.5, 0.5, 0, 0.8), 0, 0.48, "#3b3f45");
        break;
      }
      case "balcony":
      case "verandah":
      case "terrace": {
        if (W < 1.2 || D < 1.0) break;
        const s = best(1.2, 1.0) ?? "top";
        at("planter1", inward(r, s, 0.25, -spanOf(s) / 2 + 0.3), 0.35, 0.35, angleOf(s), 0, 0.5, "#6f8f5a");
        at("planter2", inward(r, s, 0.25, spanOf(s) / 2 - 0.3), 0.35, 0.35, angleOf(s), 0, 0.5, "#6f8f5a");
        break;
      }
      case "pooja": {
        const s = best(0.8, 0.8);
        if (s) add("mandir", against(r, s, 0.7, 0.45), 0, 1.2, "#caa472");
        break;
      }
    }
  }
  return out;
}

/** Plan bounding box (walls, rooms and columns). */
export function planBounds(plan: FloorPlan) {
  const pts: Point[] = [
    ...plan.walls.flatMap((w) => [w.start, w.end]),
    ...plan.rooms.flatMap((r) => r.polygon),
    ...plan.columns.map((c) => c.center),
    ...(plan.objects ?? []).flatMap((o) => {
      // a long wall standing across is not as wide as it is long
      const a = (o.rotation * Math.PI) / 180;
      const [c, s] = [Math.abs(Math.cos(a)), Math.abs(Math.sin(a))];
      const w = (o.width * c + o.depth * s) / 2;
      const d = (o.width * s + o.depth * c) / 2;
      return [
        { x: o.x - w, y: o.y - d },
        { x: o.x + w, y: o.y + d },
      ];
    }),
  ];
  if (pts.length === 0) return { x0: -5, y0: -5, x1: 5, y1: 5 };
  return {
    x0: Math.min(...pts.map((p) => p.x)),
    y0: Math.min(...pts.map((p) => p.y)),
    x1: Math.max(...pts.map((p) => p.x)),
    y1: Math.max(...pts.map((p) => p.y)),
  };
}
