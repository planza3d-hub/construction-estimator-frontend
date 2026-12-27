// Measures the street side of a house from its plans: which surface is seen
// where, how far it stands back, and where windows, doors, balconies and the
// car way are. Everything on a front elevation is placed on these surfaces.
import type { FloorPlan, FrontSide, Point } from "@/lib/types";
import { pointInPolygon } from "@/lib/geometry";
import { openingSize, type Heights } from "@/components/plan3d/model";
import type { Storey } from "./storeys";

export const PARAPET = 1.0;
export const SLAB = 0.15;
/** Lower outside walls are railings of balconies. */
const LOW = 1.6;

export interface Rect {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}
export type FaceKind = "wall" | "rail" | "edge" | "plinth" | "parapet" | "window" | "door" | "gap";
/** A piece of surface seen from the street. `v` = distance behind the plan's zero line; larger is further back. */
export interface Face extends Rect {
  v: number;
  kind: FaceKind;
  storey: number;
  /** The opening in the plan. */
  id?: string;
}

/** Turns plan points so that the street lies below: u to the right as seen from there, v away from it. */
export interface Turn {
  side: FrontSide;
  to: (p: Point) => { u: number; v: number };
  back: (u: number, v: number) => Point;
}

export interface FrontSheet {
  side: FrontSide;
  turn: Turn;
  width: number;
  /** Ground, plinth top, every floor, roof slab top. */
  levels: number[];
  /** Top of the parapet. */
  top: number;
  storeys: Storey[];
  faces: Face[];
  /** The same without the low walls of balconies, which railings can replace. */
  open: Face[];
  /** Nearest surface. */
  front: number;
  /** Rear of the house. */
  rear: number;
  /** Free depth in front, up to the plot's edge; null when the plan has no compound wall. */
  free: number | null;
  /** Rooms along the front. */
  rooms: (Rect & { name: string; kind: string; storey: number; back: number })[];
}

const flip: Record<FrontSide, (p: Point) => { u: number; v: number }> = {
  bottom: (p) => ({ u: p.x, v: p.y }),
  top: (p) => ({ u: -p.x, v: -p.y }),
  right: (p) => ({ u: p.y, v: -p.x }),
  left: (p) => ({ u: -p.y, v: p.x }),
};

function turnOf(side: FrontSide, plans: FloorPlan[]): Turn {
  const f = flip[side];
  let min = Infinity;
  for (const p of plans)
    for (const w of p.walls)
      for (const e of [w.start, w.end]) {
        const q = f(e);
        // a wall reaches half its thickness beyond its line
        min = Math.min(min, q.u - w.thickness / 2);
      }
  if (!Number.isFinite(min)) min = 0;
  return {
    side,
    to: (p) => {
      const q = f(p);
      return { u: q.u - min, v: q.v };
    },
    back: (u0, v) => {
      const u = u0 + min;
      return side === "bottom" ? { x: u, y: v } : side === "top" ? { x: -u, y: -v } : side === "right" ? { x: -v, y: u } : { x: v, y: -u };
    },
  };
}

const OUTSIDE = /^(gate-|compound-wall|driveway|fence)/;
/** Where the street is: at the gate, else at the entrance, else below as drawn. */
export function guessSide(plan: FloorPlan): FrontSide {
  const pts = plan.walls.flatMap((w) => [w.start, w.end]);
  if (!pts.length) return "bottom";
  const b = { x0: Math.min(...pts.map((p) => p.x)), x1: Math.max(...pts.map((p) => p.x)), y0: Math.min(...pts.map((p) => p.y)), y1: Math.max(...pts.map((p) => p.y)) };
  const near = (p: Point): FrontSide => {
    const d: [FrontSide, number][] = [["bottom", p.y - b.y0], ["top", b.y1 - p.y], ["left", p.x - b.x0], ["right", b.x1 - p.x]];
    return d.reduce((m, x) => (x[1] < m[1] - 1e-6 ? x : m))[0];
  };
  const gate = (plan.objects ?? []).find((o) => o.item.startsWith("gate-"));
  if (gate) return near(gate);
  const doors = plan.openings.flatMap((o) => {
    const w = plan.walls.find((x) => x.id === o.wall_id);
    if (!w || w.kind !== "external" || o.kind !== "door") return [];
    const L = Math.hypot(w.end.x - w.start.x, w.end.y - w.start.y) || 1;
    const at = { x: w.start.x + ((w.end.x - w.start.x) * o.position) / L, y: w.start.y + ((w.end.y - w.start.y) * o.position) / L };
    const n = { x: -(w.end.y - w.start.y) / L, y: (w.end.x - w.start.x) / L };
    const rooms = plan.rooms.filter((r) => r.polygon.length >= 3 && [-1, 1].some((s) => pointInPolygon({ x: at.x + n.x * s * 0.4, y: at.y + n.y * s * 0.4 }, r.polygon)));
    const good = rooms.some((r) => ["living", "hall", "lobby", "passage", "verandah", "dining"].includes(r.kind)) ? 2 : rooms.some((r) => ["kitchen", "utility", "toilet", "bathroom", "balcony"].includes(r.kind)) ? 0 : 1;
    return [{ at, score: good * 10 + o.width }];
  });
  const main = doors.sort((p, q) => q.score - p.score)[0];
  return main && main.score > 20 ? near(main.at) : "bottom";
}

interface Raw extends Rect {
  v: number;
  kind: FaceKind;
  id?: string;
}

/** Low walls that a railing can take the place of. */
export const railed = (height: number) => height < LOW && height >= 0.5;

/** Every surface parallel to the street, one behind the other. */
function surfaces(s: Storey, turn: Turn, heights: Heights, first: boolean, last: boolean, open = false): Raw[] {
  const out: Raw[] = [];
  const [z, H] = [s.z, s.ftf];
  const add = (x0: number, x1: number, z0: number, z1: number, v: number, kind: FaceKind, id?: string) => {
    if (x1 - x0 > 0.004 && z1 - z0 > 0.004) out.push({ x0, x1, z0, z1, v, kind, id });
  };
  let shell = Infinity;
  for (const w of s.plan.walls) {
    let a = turn.to(w.start);
    let b = turn.to(w.end);
    const L = Math.hypot(b.u - a.u, b.v - a.v);
    if (L < 0.01) continue;
    const t = w.thickness / 2;
    const low = w.height != null && w.height < LOW;
    if (open && w.kind === "external" && w.height != null && railed(w.height)) continue;
    const h = Math.min(w.height ?? H, H);
    const kind: FaceKind = low ? "rail" : "wall";
    if (w.kind === "external") shell = Math.min(shell, a.v - t, b.v - t);
    const flat = Math.abs(b.v - a.v) < 0.08 * L;
    if (flat) {
      const turned = a.u > b.u;
      if (turned) [a, b] = [b, a];
      const v = Math.min(a.v, b.v) - t;
      const ops = s.plan.openings
        .filter((o) => o.wall_id === w.id)
        .map((o) => {
          const c = a.u + (turned ? L - o.position : o.position);
          const { sill, top } = openingSize(o, heights);
          return { o, x0: Math.max(a.u, c - o.width / 2), x1: Math.min(b.u, c + o.width / 2), sill, top: Math.min(top, h) };
        })
        .sort((p, q) => p.x0 - q.x0);
      let x = a.u - t;
      for (const o of ops) {
        add(x, o.x0, z, z + h, v, kind);
        add(o.x0, o.x1, z, z + o.sill, v, kind);
        add(o.x0, o.x1, z + o.top, z + h, v, kind);
        add(o.x0, o.x1, z + o.sill, z + o.top, v, o.o.kind === "door" ? "door" : o.o.kind === "opening" ? "gap" : "window", o.o.id);
        x = Math.max(x, o.x1);
      }
      add(x, b.u + t, z, z + h, v, kind);
      if (first && w.kind === "external") add(a.u - t, b.u + t, 0, z, v, "plinth");
      if (last && w.kind === "external") add(a.u - t, b.u + t, z + H, z + H + PARAPET, v, "parapet");
    } else {
      // walls that run away from the street show their end; slanting ones are taken in strips
      const steep = Math.abs(b.u - a.u) < 0.08 * L;
      const n = steep ? 1 : Math.max(2, Math.ceil(Math.abs(b.u - a.u) / 0.3));
      for (let k = 0; k < n; k++) {
        const p = steep ? a : { u: a.u + ((b.u - a.u) * k) / n, v: a.v + ((b.v - a.v) * k) / n };
        const q = steep ? b : { u: a.u + ((b.u - a.u) * (k + 1)) / n, v: a.v + ((b.v - a.v) * (k + 1)) / n };
        const [x0, x1, v] = [Math.min(p.u, q.u) - (steep ? t : 0), Math.max(p.u, q.u) + (steep ? t : 0), Math.min(p.v, q.v) - t];
        add(x0, x1, z, z + h, v, kind);
        if (first && w.kind === "external") add(x0, x1, 0, z, v, "plinth");
        if (last && w.kind === "external") add(x0, x1, z + H, z + H + PARAPET, v, "parapet");
      }
    }
  }
  // the slab over open rooms: balconies, sit-outs, car parking without a front wall
  for (const r of s.plan.rooms) {
    if (r.polygon.length < 3) continue;
    const q = r.polygon.map(turn.to);
    const v = Math.min(...q.map((p) => p.v));
    const edge = q.filter((p) => p.v < v + 0.1).map((p) => p.u);
    if (edge.length > 1) add(Math.min(...edge), Math.max(...edge), z + H - SLAB, z + H, v, "edge");
  }
  return out;
}

/** What is seen from the street, the nearest surface in every place. */
function visible(raw: Raw[], storey: number): Face[] {
  const xs = [...new Set(raw.flatMap((r) => [r.x0, r.x1]).map((x) => Math.round(x * 1000) / 1000))].sort((a, b) => a - b);
  const out: Face[] = [];
  let before: Face[] = [];
  for (let i = 0; i + 1 < xs.length; i++) {
    const [x0, x1] = [xs[i], xs[i + 1]];
    const m = (x0 + x1) / 2;
    const here = raw.filter((r) => r.x0 < m && r.x1 > m);
    const zs = [...new Set(here.flatMap((r) => [r.z0, r.z1]).map((z) => Math.round(z * 1000) / 1000))].sort((a, b) => a - b);
    const col: Face[] = [];
    for (let k = 0; k + 1 < zs.length; k++) {
      const c = (zs[k] + zs[k + 1]) / 2;
      let near: Raw | undefined;
      for (const r of here) if (r.z0 < c && r.z1 > c && (!near || r.v < near.v - 1e-4)) near = r;
      if (!near) continue;
      const last = col[col.length - 1];
      if (last && last.kind === near.kind && last.id === near.id && Math.abs(last.v - near.v) < 0.012 && Math.abs(last.z1 - zs[k]) < 1e-6) last.z1 = zs[k + 1];
      else col.push({ x0, x1, z0: zs[k], z1: zs[k + 1], v: near.v, kind: near.kind, id: near.id, storey });
    }
    // joined with the same piece in the strip before
    const now: Face[] = [];
    for (const f of col) {
      const p = before.find((q) => q.kind === f.kind && q.id === f.id && Math.abs(q.v - f.v) < 0.012 && Math.abs(q.z0 - f.z0) < 1e-6 && Math.abs(q.z1 - f.z1) < 1e-6 && Math.abs(q.x1 - f.x0) < 1e-6);
      if (p) {
        p.x1 = f.x1;
        now.push(p);
      } else {
        out.push(f);
        now.push(f);
      }
    }
    before = now;
  }
  return out;
}

export const solid = (f: Face) => f.kind === "wall" || f.kind === "rail" || f.kind === "edge" || f.kind === "parapet";
export const over = (a: Rect, b: Rect) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0));
export const meet = (a: Rect, b: Rect): Rect | null => {
  const r = { x0: Math.max(a.x0, b.x0), x1: Math.min(a.x1, b.x1), z0: Math.max(a.z0, b.z0), z1: Math.min(a.z1, b.z1) };
  return r.x1 - r.x0 > 0.005 && r.z1 - r.z0 > 0.005 ? r : null;
};
/** `a` without `b`. */
export function cut<T extends Rect>(a: T, b: Rect): T[] {
  const m = meet(a, b);
  if (!m) return [a];
  return [
    { ...a, x1: m.x0 },
    { ...a, x0: m.x1 },
    { ...a, x0: m.x0, x1: m.x1, z1: m.z0 },
    { ...a, x0: m.x0, x1: m.x1, z0: m.z1 },
  ].filter((r) => r.x1 - r.x0 > 0.005 && r.z1 - r.z0 > 0.005);
}

export function measureFront(storeys: Storey[], heights: Heights, side?: FrontSide): FrontSheet | null {
  if (!storeys.length || !storeys.some((s) => s.plan.walls.length)) return null;
  const ground = storeys[0].plan;
  const at = side ?? guessSide(ground);
  const turn = turnOf(at, [...new Set(storeys.map((s) => s.plan))]);
  const faces = storeys.flatMap((s, i) => visible(surfaces(s, turn, heights, i === 0, i === storeys.length - 1), i));
  if (!faces.length) return null;
  const open = storeys.flatMap((s, i) => visible(surfaces(s, turn, heights, i === 0, i === storeys.length - 1, true), i));
  const shut = faces.filter((f) => f.kind !== "gap");
  const front = Math.min(...shut.map((f) => f.v));
  const width = Math.max(...shut.map((f) => f.x1));
  const rear = Math.max(...storeys.flatMap((s) => s.plan.walls.flatMap((w) => [turn.to(w.start).v, turn.to(w.end).v])));
  const last = storeys[storeys.length - 1];
  const roof = last.z + last.ftf;
  const line = (ground.objects ?? []).filter((o) => /^(gate-|compound-wall)/.test(o.item)).map((o) => turn.to(o).v).filter((v) => v < front);
  const rooms = storeys.flatMap((s, i) =>
    s.plan.rooms.flatMap((r) => {
      if (r.polygon.length < 3) return [];
      const q = r.polygon.map(turn.to);
      const v = Math.min(...q.map((p) => p.v));
      const edge = q.filter((p) => p.v < v + 0.15).map((p) => p.u);
      const rect = { x0: Math.min(...edge), x1: Math.max(...edge), z0: s.z, z1: s.z + s.ftf };
      // seen only when no other room stands in front
      const mine = faces.filter((f) => f.storey === i && f.v < v + 0.3 && f.v > v - 0.6 && over(f, rect) > 0).reduce((t, f) => t + over(f, rect), 0);
      if (mine < 0.3 * (rect.x1 - rect.x0) * s.ftf) return [];
      return [{ ...rect, name: r.name, kind: r.kind, storey: i, back: Math.max(0, v - front - 0.23) }];
    }),
  );
  return { side: at, turn, width, levels: [0, ...storeys.map((s) => s.z), roof], top: roof + PARAPET, storeys, faces, open, front, rear, free: line.length ? Math.max(0.2, front - Math.max(...line)) : null, rooms };
}

export const gatesOf = (p: FloorPlan) => (p.objects ?? []).filter((o) => OUTSIDE.test(o.item));

/** Openings of the plan as they are seen, whole. */
export function openingsSeen(sheet: FrontSheet, kinds: FaceKind[]): Face[] {
  const m = new Map<string, Face>();
  for (const f of sheet.faces) {
    if (!kinds.includes(f.kind) || !f.id) continue;
    const k = `${f.storey}|${f.id}`;
    const o = m.get(k);
    if (o) {
      o.x0 = Math.min(o.x0, f.x0);
      o.x1 = Math.max(o.x1, f.x1);
      o.z0 = Math.min(o.z0, f.z0);
      o.z1 = Math.max(o.z1, f.z1);
    } else m.set(k, { ...f });
  }
  return [...m.values()];
}

/** Places people and cars pass through at the ground. */
export const waysThrough = (sheet: FrontSheet) => openingsSeen(sheet, ["door", "gap"]).filter((f) => f.storey === 0);

/** Balconies: their railing as seen. */
export function balconies(sheet: FrontSheet): Face[] {
  const out: Face[] = [];
  for (const f of sheet.faces.filter((x) => x.kind === "rail" && x.x1 - x.x0 > 0.25).sort((a, b) => a.x0 - b.x0)) {
    const l = out.find((o) => o.storey === f.storey && Math.abs(o.v - f.v) < 0.05 && f.x0 - o.x1 < 0.3);
    if (l) l.x1 = Math.max(l.x1, f.x1);
    else out.push({ ...f });
  }
  return out.filter((f) => f.x1 - f.x0 > 0.6);
}

const n2 = (v: number) => (Math.round(v * 100) / 100).toString();
const span = (r: Rect) => `x ${n2(r.x0)}–${n2(r.x1)}, z ${n2(r.z0)}–${n2(r.z1)}`;

/** The front in words and numbers, for Claude. */
export function describeFront(sheet: FrontSheet): string {
  const L: string[] = [];
  L.push(`Front ${n2(sheet.width)} m wide, ${sheet.storeys.length} storey(s), ${n2(sheet.top)} m to the top of the parapet (parapet from z ${n2(sheet.levels[sheet.levels.length - 1])}).`);
  L.push(`Floor levels z: ${sheet.levels.slice(1, -1).map(n2).join(", ")}; roof slab top z ${n2(sheet.levels[sheet.levels.length - 1])}. Ground is z 0, the plinth reaches z ${n2(sheet.levels[1])}.`);
  L.push(sheet.free != null ? `Open ground between the front and the plot's edge: ${n2(sheet.free)} m.` : "The plot's edge is not drawn.");
  const plans = [...new Set(sheet.storeys.map((s) => s.plan))];
  sheet.storeys.forEach((s, i) => {
    L.push(`${s.label} (z ${n2(s.z)}–${n2(s.z + s.ftf)}):`);
    for (const r of sheet.rooms.filter((q) => q.storey === i).sort((a, b) => a.x0 - b.x0)) L.push(`- room "${r.name}" (${r.kind}) x ${n2(r.x0)}–${n2(r.x1)}, ${r.back < 0.1 ? "at the very front" : `its front stands ${n2(r.back)} m further back`}`);
    for (const b of balconies(sheet).filter((q) => q.storey === i)) L.push(`- balcony railing ${span(b)}`);
    for (const o of openingsSeen(sheet, ["window", "door", "gap"]).filter((q) => q.storey === i)) L.push(`- ${o.kind === "gap" ? "open passage" : o.kind} id ${plans.indexOf(s.plan)}/${o.id} ${span(o)}${o.v > sheet.front + 0.1 ? `, ${n2(o.v - sheet.front)} m back` : ""}`);
  });
  return L.join("\n");
}
