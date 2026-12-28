// Builds a front design on a real house: every element is fitted to the walls,
// balconies and openings that are there, doors and the car way stay clear, and
// what it takes is measured on the way. The result is plain shapes in metres,
// drawn in 3D and as an elevation from the same list.
import type { FrontDesign, FrontElement } from "@/lib/types";
import { type Face, type FrontSheet, railed, type Rect, balconies, cut, measureFront, meet, openingsSeen, over, solid, waysThrough } from "./front-sheet";
import type { Heights } from "@/components/plan3d/model";
import type { Storey } from "./storeys";

/** x to the right, v away from the street, z up. */
export type Shape = { material: string; color: string; of: string; /** Grain or courses run level instead of upright. */ /** Part of a covered surface: no outline of its own on the drawing. */ skin?: boolean; level?: boolean; glow?: boolean } & (
  | { s: "box"; x0: number; x1: number; v0: number; v1: number; z0: number; z1: number; tilt?: number; turn?: number }
  | { s: "poly"; points: [number, number][]; holes?: [number, number][][]; v0: number; v1: number }
  /** A profile (v, z) drawn along x. */
  | { s: "side"; points: [number, number][]; x0: number; x1: number }
  | { s: "cyl"; x: number; v: number; z0: number; z1: number; r0: number; r1: number }
  | { s: "dome"; x: number; v: number; z: number; r: number; h: number }
  | { s: "text"; text: string; x0: number; x1: number; v: number; z0: number; z1: number }
);

export interface Lamp {
  x: number;
  v: number;
  z: number;
  power: number;
}

export interface FittedFront {
  sheet: FrontSheet;
  design: FrontDesign;
  shapes: Shape[];
  lamps: Lamp[];
  measured: { code: string; quantity: number }[];
  /** The plan's own balcony walls and front parapet are replaced. */
  replaces: { rails: boolean; parapet: boolean; shades: boolean };
  /** The plan has no compound wall; the one shown stands for the wall that is usual there and is not in the cost. */
  usualWall: boolean;
}

/** Ground kept free around a building that has no compound wall of its own. */
export const YARD = 3;

const DARK = "#2a2b2d";
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16) || 0;
  return `#${[16, 8, 0].map((b) => Math.round(clamp(((n >> b) & 255) * k, 0, 255)).toString(16).padStart(2, "0")).join("")}`;
}

/** Edges that tell where things are along the front: ends of walls, balconies and ways through. */
export function madeFor(sheet: FrontSheet): FrontDesign["made_for"] {
  const x = [0, sheet.width];
  for (const f of [...balconies(sheet), ...waysThrough(sheet)]) x.push(f.x0, f.x1);
  const out: number[] = [];
  for (const v of x.sort((a, b) => a - b)) if (!out.length || v - out[out.length - 1] > 0.12) out.push(Math.round(v * 1000) / 1000);
  return { x: out, z: [...sheet.levels, sheet.top].map((v) => Math.round(v * 1000) / 1000) };
}

function along(from: number[], to: number[], v: number): number {
  if (v <= from[0]) return to[0] + (v - from[0]);
  for (let i = 0; i + 1 < from.length; i++) if (v <= from[i + 1]) return to[i] + ((v - from[i]) * (to[i + 1] - to[i])) / Math.max(1e-6, from[i + 1] - from[i]);
  return to[to.length - 1] + (v - from[from.length - 1]);
}

/** The same design for a house that is wider, narrower, taller or cut differently. */
export function refit(design: FrontDesign, sheet: FrontSheet): FrontDesign {
  const now = madeFor(sheet);
  const old = design.made_for;
  if (old.x.length < 2 || old.z.length < 4) return { ...design, made_for: now };
  const near = (a: number[], b: number[]) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) < 0.02);
  if (near(old.x, now.x) && near(old.z, now.z)) return design;
  const ends = (l: number[]) => [l[0], l[l.length - 1]];
  const [xa, xb] = old.x.length === now.x.length ? [old.x, now.x] : [ends(old.x), ends(now.x)];
  // ground floor to ground floor, parapet to parapet, the floors between in proportion
  const key = (z: number[]) => (z.length > 4 ? [z[0], z[1], z[2], z[z.length - 2], z[z.length - 1]] : null);
  const [ka, kb] = [key(old.z), key(now.z)];
  const roofOld = old.z[old.z.length - 2];
  const roofNow = now.z[now.z.length - 2];
  let mapZ: (z: number) => number;
  let keep: (e: FrontElement) => boolean = () => true;
  if (old.z.length === now.z.length) mapZ = (z) => along(old.z, now.z, z);
  else if (ka && kb) mapZ = (z) => along(ka, kb, z);
  else if (!kb) {
    // an upper floor was taken away: its elements go, the roof line comes down
    keep = (e) => e.z0 < old.z[2] - 0.1 || e.z0 > roofOld - 0.4;
    mapZ = (z) => (z > roofOld - 0.4 ? roofNow + (z - roofOld) : along([old.z[0], old.z[1], old.z[2]], [now.z[0], now.z[1], now.z[2]], Math.min(z, old.z[2])));
  } else {
    // a floor was added: what stood over the ground floor goes to the new roof
    mapZ = (z) => (z > roofOld - 0.4 ? roofNow + (z - roofOld) : along(old.z.slice(0, 3), now.z.slice(0, 3), z));
  }
  const r3 = (v: number) => Math.round(v * 1000) / 1000;
  return {
    ...design,
    made_for: now,
    elements: design.elements.filter(keep).map((e) => ({ ...e, x0: r3(along(xa, xb, e.x0)), x1: r3(along(xa, xb, e.x1)), z0: r3(mapZ(e.z0)), z1: r3(mapZ(e.z1)) })),
  };
}

/** Numbers within what can be built; nothing upside down or off the house. */
export function tidyElement(e: FrontElement, sheet: FrontSheet): FrontElement | null {
  const n = (v: number, d: number) => (Number.isFinite(v) ? v : d);
  let [x0, x1, z0, z1] = [n(e.x0, 0), n(e.x1, 0), n(e.z0, 0), n(e.z1, 0)];
  if (x0 > x1) [x0, x1] = [x1, x0];
  if (z0 > z1) [z0, z1] = [z1, z0];
  const wide = e.kind === "roof" || e.kind === "canopy" || e.kind === "cornice" ? 0.9 : 0.3;
  x0 = clamp(x0, -wide, sheet.width + wide);
  x1 = clamp(x1, -wide, sheet.width + wide);
  z0 = clamp(z0, 0, sheet.top + 3);
  z1 = clamp(z1, 0, sheet.top + 4.5);
  if (x1 - x0 < 0.02) [x0, x1] = [x0 - 0.05, x1 + 0.05];
  if (z1 - z0 < 0.02) [z0, z1] = [z0 - 0.03, z1 + 0.03];
  if (x1 <= 0.01 || x0 >= sheet.width - 0.01) if (e.kind !== "roof" && e.kind !== "canopy") return null;
  const room = sheet.free != null ? Math.max(0.15, sheet.free - 0.3) : 1.5;
  const far = z0 > 2.2 ? Math.min(2.4, room) : Math.min(e.kind === "column" || e.kind === "planter" ? 1.6 : 0.6, room);
  return { ...e, x0, x1, z0, z1, out: clamp(n(e.out, 0.1), 0, far), size: clamp(n(e.size, 0), 0, 1.2), pitch: clamp(n(e.pitch, 0), 0, 3), count: Math.round(clamp(n(e.count, 1), 1, 30)) };
}

type Hole = "round" | "diamond" | "star" | "leaf" | "square";
function holeAt(kind: Hole, x: number, z: number, r: number): [number, number][] {
  const ring = (n: number, f: (i: number) => number, a0 = 0): [number, number][] => Array.from({ length: n }, (_, i) => [x + Math.cos(a0 + (i / n) * 2 * Math.PI) * f(i), z + Math.sin(a0 + (i / n) * 2 * Math.PI) * f(i)]);
  if (kind === "square") return [[x - r, z - r], [x + r, z - r], [x + r, z + r], [x - r, z + r]];
  if (kind === "diamond") return ring(4, () => r * 1.12);
  if (kind === "star") return ring(16, (i) => (i % 2 ? r * 0.66 : r * 1.08));
  if (kind === "leaf") return Array.from({ length: 14 }, (_, i): [number, number] => {
      const t = (i / 14) * 2 * Math.PI;
      const w = Math.sin(t) * Math.abs(Math.sin(t / 2 + 0.2)) * 0.62;
      const [a, b] = [Math.cos(t) * r * 1.15, w * r * 1.15];
      return [x + a * 0.7 - b * 0.7, z + a * 0.7 + b * 0.7];
    });
  return ring(18, () => r);
}

/** Top edge of an opening of this form over `x0..x1`, from the right spring point to the left one. */
function archLine(style: string, x0: number, x1: number, spring: number, crown: number): [number, number][] {
  const m = (x0 + x1) / 2;
  const w = (x1 - x0) / 2;
  const h = crown - spring;
  const N = style === "lobed" ? 60 : 28;
  return Array.from({ length: N + 1 }, (_, i): [number, number] => {
    const t = (i / N) * Math.PI;
    const c = Math.cos(t);
    if (style === "pointed") return [m + w * c, spring + h * (1 - Math.pow(Math.abs(c), 1.6)) * (0.82 + 0.18 * (1 - Math.abs(c)))];
    if (style === "lobed") {
      // five scallops that meet in points
      const k = 1 - 0.11 * (1 - Math.abs(Math.sin(t * 5)));
      return [m + w * c * (i === 0 || i === N ? 1 : k), spring + h * Math.sin(t) * k];
    }
    return [m + w * c, spring + h * Math.sin(t)];
  });
}

interface Coat extends Rect {
  face: Face;
  out: number;
  material: string;
  color: string;
  style: string;
  of: string;
  /** Joints and planks start here. */
  from: Rect;
}

const CLAD_CODE: Record<string, string> = {
  texture_paint: "fe_texture",
  concrete: "fe_texture",
  stone: "fe_stone",
  granite: "fe_granite",
  travertine: "fe_granite",
  marble_white: "fe_granite",
  brick: "fe_brick",
  teak: "fe_wood",
  walnut: "fe_wood",
  oak: "fe_wood",
  metal: "fe_metal_panel",
  glass: "fe_metal_panel",
  roof_tile: "fe_brick",
  leaf: "fe_green",
};

export function fitFront(design0: FrontDesign, storeys: Storey[], heights: Heights): FittedFront | null {
  const sheet = measureFront(storeys, heights, design0.side);
  if (!sheet) return null;
  let design = refit(design0, sheet);
  // a sloping roof over the house takes the place of the parapet
  if (design.elements.some((e) => e.kind === "roof" && e.style !== "lean" && e.x1 - e.x0 > sheet.width * 0.6 && e.z1 > sheet.top - 0.2 && e.z0 > sheet.levels[sheet.levels.length - 1] - 1)) design = { ...design, parapet: { ...design.parapet, style: "none" } };
  const shapes: Shape[] = [];
  const lamps: Lamp[] = [];
  const sum = new Map<string, number>();
  const count = (code: string, q: number) => q > 0 && sum.set(code, (sum.get(code) ?? 0) + q);
  const ways = waysThrough(sheet).map((f) => ({ ...f, x0: f.x0 - 0.02, x1: f.x1 + 0.02, z0: 0 }));
  const rails = design.railing.style !== "solid";
  /** What is there once railings stand in place of the low walls. */
  const real = { ...sheet, faces: rails ? sheet.open : sheet.faces };
  // whole, also where a low wall hides their lower part
  const windows = openingsSeen({ ...sheet, faces: sheet.open }, ["window"]);
  const roof = sheet.levels[sheet.levels.length - 1];

  // ---- where things stand
  /** Nearest surface behind this place. */
  const plane = (r: Rect): number => {
    const size = Math.max(1e-6, (r.x1 - r.x0) * (r.z1 - r.z0));
    let v = Infinity;
    for (const f of sheet.faces) if (f.kind !== "plinth" && f.v < v && over(f, r) > 0.05 * size) v = f.v;
    if (v < Infinity) return v;
    const below = sheet.faces.filter((f) => f.kind === "parapet" && f.x1 > r.x0 && f.x0 < r.x1).map((f) => f.v);
    return below.length ? Math.min(...below) : sheet.front;
  };
  const box = (of: string, material: string, color: string, x0: number, x1: number, v0: number, v1: number, z0: number, z1: number, more: Partial<Extract<Shape, { s: "box" }>> = {}, clear = true) => {
    if (x1 - x0 < 0.004 || z1 - z0 < 0.004 || v1 - v0 < 0.002) return;
    let list: Rect[] = [{ x0, x1, z0, z1 }];
    if (clear && !more.tilt)
      for (const w of ways) list = list.flatMap((r) => cut(r, w));
    else if (clear && ways.some((w) => over(w, { x0, x1, z0, z1 }) > 0)) return;
    for (const r of list) shapes.push({ s: "box", ...r, v0, v1, material, color, of, ...more } as Shape);
  };
  /** Moves an upright so that it does not stand before a window or in a way through. */
  const beside = (x0: number, x1: number, r: Rect): [number, number] => {
    const stops = [...windows, ...ways].filter((o) => o.z0 < r.z1 - 0.05 && o.z1 > r.z0 + 0.05);
    const free = (d: number) => !stops.some((o) => o.x0 < x1 + d - 0.01 && o.x1 > x0 + d + 0.01);
    for (let d = 0; d <= 0.9; d += 0.03) for (const k of [d, -d]) if (free(k) && x0 + k > -0.35 && x1 + k < sheet.width + 0.35) return [x0 + k, x1 + k];
    return [x0, x1];
  };

  // ---- surfaces
  const coats: Coat[] = [];
  const coat = (rect: Rect, f: Face, c: Omit<Coat, keyof Rect | "face" | "from">, from: Rect) => {
    const m = meet(rect, f);
    if (!m) return;
    for (let i = coats.length - 1; i >= 0; i--) if (coats[i].face === f && meet(coats[i], m)) coats.splice(i, 1, ...cut(coats[i], m));
    coats.push({ ...m, ...c, face: f, from });
  };
  const near = (f: Face) => f.v < sheet.front + 7;
  const all: Rect = { x0: 0, x1: sheet.width, z0: 0, z1: sheet.top };
  const base = design.wall;
  if (base.material !== "paint") for (const f of real.faces) if (solid(f) && near(f)) coat(f, f, { out: 0.02, ...base, style: "plain", of: "Walls" }, all);
  if (design.ground) {
    const g = { x0: 0, x1: sheet.width, z0: sheet.levels[1], z1: sheet.levels[2] };
    for (const f of real.faces) if (f.storey === 0 && solid(f) && f.kind !== "parapet" && near(f)) coat(g, f, { out: 0.03, ...design.ground, style: "plain", of: "Ground floor" }, g);
  }
  for (const f of real.faces) if (f.kind === "plinth" && near(f)) coat(f, f, { out: 0.035, ...design.plinth, style: "plain", of: "Plinth" }, all);

  const elements = design.elements.map((e) => tidyElement(e, sheet)).filter((e): e is FrontElement => !!e);
  for (const e of elements)
    if (e.kind === "cladding") {
      const o = clamp(e.out, 0.025, 0.45);
      for (const f of real.faces) if ((solid(f) || f.kind === "plinth") && near(f)) coat(e, f, { out: o, material: e.material, color: e.color, style: e.style, of: e.name }, e);
    }
  for (const c of coats) {
    const area = (c.x1 - c.x0) * (c.z1 - c.z0);
    if (c.material !== "paint") {
      count(CLAD_CODE[c.material] ?? "fe_texture", area);
      count("fe_covered", area);
    }
    const [v0, v1] = [c.face.v - c.out, c.face.v + 0.004];
    const put = (r: Rect, d = 0, level = false, color = c.color) => shapes.push({ s: "box", ...r, v0: v0 + d, v1, material: c.material, color, of: c.of, level, skin: true });
    /** Pieces in rows and columns that start at the corner of the whole field. */
    const tiles = (w: number, h: number, gap: number, level: boolean, shift = 0, tones = 0) => {
      put(c, Math.min(0.012, c.out * 0.5), level, shade(c.color, 0.5));
      const [i0, i1] = [Math.floor((c.x0 - c.from.x0) / w) - 1, Math.ceil((c.x1 - c.from.x0) / w)];
      const [k0, k1] = [Math.floor((c.z0 - c.from.z0) / h), Math.ceil((c.z1 - c.from.z0) / h)];
      for (let k = k0; k < k1; k++)
        for (let i = i0; i < i1; i++) {
          const x = c.from.x0 + (i + (k % 2 ? shift : 0)) * w;
          const z = c.from.z0 + k * h;
          const m = meet({ x0: x + gap / 2, x1: x + w - gap / 2, z0: z + gap / 2, z1: z + h - gap / 2 }, c);
          const tone = tones ? [1, 1 - tones, 1 + tones * 0.7, 1 - tones * 0.5][Math.abs(i * 7 + k * 3) % 4] : 1;
          if (m) put(m, 0, level, tone === 1 ? c.color : shade(c.color, tone));
        }
    };
    const [W, H] = [c.from.x1 - c.from.x0, c.from.z1 - c.from.z0];
    const fit = (len: number, want: number) => len / Math.max(1, Math.round(len / want));
    if (c.style === "planks") tiles(400, 0.145, 0.008, true);
    else if (c.style === "boards") tiles(fit(W, 0.15), 400, 0.008, false);
    else if (c.style === "panels") tiles(fit(W, 1.2), fit(H, 0.6), 0.01, false);
    else if (c.style === "blocks") tiles(0.6, 0.3, 0.008, false, 0.5, 0.07);
    else if (c.style === "fluted") {
      put(c, 0.02, false, shade(c.color, 0.72));
      const w = fit(W, Math.max(0.05, W / 260));
      for (let i = Math.floor((c.x0 - c.from.x0) / w); i * w + c.from.x0 < c.x1; i++) {
        const m = meet({ x0: c.from.x0 + (i + 0.14) * w, x1: c.from.x0 + (i + 0.86) * w, z0: c.z0, z1: c.z1 }, c);
        if (m) shapes.push({ s: "box", ...m, v0: v0 - 0.02, v1, material: c.material, color: c.color, of: c.of });
      }
    } else put(c);
  }
  /** Surface of the wall that stands at `v`, with what covers it at this place. */
  const covered = (v: number, r: Rect) => v - coats.reduce((o, c) => (Math.abs(c.face.v - v) < 0.02 && over(c, r) > 0 ? Math.max(o, c.out) : o), 0);
  /** Outermost surface at this place. */
  const skin = (r: Rect) => covered(plane(r), r);

  // ---- railings, used by balconies, ledges and the parapet
  /** Between two points; `n` thin posts and glass stand on the line. */
  const railing = (of: string, style: string, color: string, a: { x: number; v: number }, b: { x: number; v: number }, z0: number, z1: number) => {
    const L = Math.hypot(b.x - a.x, b.v - a.v);
    if (L < 0.12) return;
    const turn = Math.atan2(b.v - a.v, b.x - a.x);
    const bar = (at: number, len: number, za: number, zb: number, d: number, material = "metal", c = color) => {
      const [x, v] = [a.x + ((b.x - a.x) * at) / L, a.v + ((b.v - a.v) * at) / L];
      shapes.push({ s: "box", x0: x - len / 2, x1: x + len / 2, v0: v - d / 2, v1: v + d / 2, z0: za, z1: zb, turn, material, color: c, of });
    };
    const H = z1 - z0;
    if (style === "glass") {
      const n = Math.max(1, Math.round(L / 1.25));
      for (let i = 0; i < n; i++) bar(((i + 0.5) * L) / n, L / n - 0.025, z0 + 0.03, z1 - 0.045, 0.014, "glass", "#bfd3d6");
      bar(L / 2, L, z0, z0 + 0.06, 0.06);
      bar(L / 2, L, z1 - 0.045, z1, 0.055);
      count("fe_rail_glass", L);
      return;
    }
    if (style === "solid") {
      bar(L / 2, L, z0, z1, 0.115, "paint", design.wall.color);
      count("fe_rail_metal", L);
      return;
    }
    bar(L / 2, L, z1 - 0.04, z1, 0.05);
    const posts = Math.max(1, Math.round(L / 1.4));
    for (let i = 0; i <= posts; i++) bar(clamp((i * L) / posts, 0.02, L - 0.02), 0.04, z0, z1, 0.04);
    if (style === "bars") {
      bar(L / 2, L, z0 + 0.07, z0 + 0.1, 0.03);
      const n = Math.max(2, Math.round(L / 0.11));
      for (let i = 1; i < n; i++) bar((i * L) / n, 0.014, z0 + 0.08, z1 - 0.03, 0.014);
    } else if (style === "lines") for (let k = 1; k <= Math.round(H / 0.14); k++) bar(L / 2, L, z0 + ((k - 0.3) * H) / Math.round(H / 0.14) - 0.012, z0 + ((k - 0.3) * H) / Math.round(H / 0.14) + 0.012, 0.024);
    else {
      const n = Math.max(1, Math.round(L / 0.24));
      for (let i = 0; i < n; i++) {
        const c = ((i + 0.5) * L) / n;
        bar(c, 0.03, z0, z1, 0.03);
        for (let k = 0; k < Math.round(H / 0.2); k++) bar(c, L / n, z0 + (k + 0.5) * 0.2 - 0.013, z0 + (k + 0.5) * 0.2 + 0.013, 0.03);
      }
    }
    count("fe_rail_metal", L);
  };

  if (rails)
    sheet.storeys.forEach((s) => {
      for (const w of s.plan.walls) {
        if (w.kind !== "external" || w.height == null || !railed(w.height)) continue;
        const [a, b] = [sheet.turn.to(w.start), sheet.turn.to(w.end)];
        if (Math.min(a.v, b.v) > sheet.front + 4.5) continue;
        const [p, q] = [{ x: a.u, v: a.v }, { x: b.u, v: b.v }];
        const L = Math.hypot(q.x - p.x, q.v - p.v);
        const turn = Math.atan2(q.v - p.v, q.x - p.x);
        shapes.push({ s: "box", x0: (p.x + q.x) / 2 - L / 2 - 0.05, x1: (p.x + q.x) / 2 + L / 2 + 0.05, v0: (p.v + q.v) / 2 - 0.06, v1: (p.v + q.v) / 2 + 0.06, z0: s.z - 0.02, z1: s.z + 0.12, turn, material: "paint", color: design.trim, of: "Balcony railing" });
        railing("Balcony railing", design.railing.style, design.railing.color, p, q, s.z + 0.12, s.z + w.height);
      }
    });
  const parapet = design.parapet.style !== "solid";
  if (parapet && design.parapet.style !== "none")
    for (const f of sheet.faces) {
      if (f.kind !== "parapet" || !near(f) || f.x1 - f.x0 < 0.2) continue;
      shapes.push({ s: "box", x0: f.x0, x1: f.x1, v0: f.v, v1: f.v + 0.15, z0: f.z0, z1: f.z0 + 0.3, material: "paint", color: design.wall.color, of: "Parapet" });
      railing("Parapet", design.parapet.style, design.parapet.color, { x: f.x0, v: f.v + 0.075 }, { x: f.x1, v: f.v + 0.075 }, f.z0 + 0.3, f.z1);
    }

  // ---- windows, sunshades and the door
  const W = design.windows;
  for (const o of windows) {
    if (!near(o)) continue;
    const v = o.v;
    // its own wall, not what stands before it
    const at = covered(v, { x0: o.x0 - 0.15, x1: o.x1 + 0.15, z0: o.z0 - 0.1, z1: o.z1 + 0.1 });
    const c = W.surround_color;
    const side = (x0: number, x1: number, z0: number, z1: number, d: number) => box("Window trims", "paint", c, x0, x1, at - d, v + 0.02, z0, z1);
    if (W.surround === "flat" || W.surround === "box") {
      const [t, d] = W.surround === "flat" ? [0.1, 0.03] : [0.06, 0.3];
      side(o.x0 - t, o.x0, o.z0 - t, o.z1 + t, d);
      side(o.x1, o.x1 + t, o.z0 - t, o.z1 + t, d);
      side(o.x0, o.x1, o.z1, o.z1 + t, d);
      side(o.x0, o.x1, o.z0 - t, o.z0, d);
      count("fe_moulding", 2 * (o.x1 - o.x0 + o.z1 - o.z0));
    } else if (W.surround === "arch") {
      const h = Math.min(0.45, (o.x1 - o.x0) * 0.4, sheet.top - o.z1 - 0.1);
      const outer = archLine("round", o.x0 - 0.12, o.x1 + 0.12, o.z1, o.z1 + h + 0.1);
      const inner = archLine("round", o.x0, o.x1, o.z1, o.z1 + h);
      shapes.push({ s: "poly", points: [...outer, ...inner.reverse()], v0: at - 0.05, v1: v, material: "paint", color: c, of: "Window trims" });
      side(o.x0 - 0.12, o.x0, o.z0 - 0.08, o.z1, 0.05);
      side(o.x1, o.x1 + 0.12, o.z0 - 0.08, o.z1, 0.05);
      side(o.x0 - 0.18, o.x1 + 0.18, o.z0 - 0.08, o.z0, 0.09);
      count("fe_moulding", 2 * (o.z1 - o.z0) + (o.x1 - o.x0) * 1.6);
    }
    if (W.shade !== "none" && W.surround !== "box" && !(o.v > sheet.front + 0.6)) {
      const top = o.z1 + (W.surround === "arch" ? 0.6 : 0.12);
      // a roof or canopy just above already gives shade
      if (elements.some((e) => (e.kind === "roof" || e.kind === "canopy") && e.out > 0.4 && e.x0 < o.x0 + 0.1 && e.x1 > o.x1 - 0.1 && e.z1 > top && e.z0 < top + 0.9)) continue;
      if (W.shade === "slab") box("Sunshades", "paint", design.trim, o.x0 - 0.2, o.x1 + 0.2, at - 0.45, v, top, top + 0.09, {}, false);
      else {
        shapes.push({ s: "side", points: [[at - 0.55, top - 0.02], [at, top + 0.3], [at, top + 0.24], [at - 0.55, top - 0.08]], x0: o.x0 - 0.25, x1: o.x1 + 0.25, material: "roof_tile", color: "#a8583a", of: "Sunshades" });
        count("fe_roof_tile", (o.x1 - o.x0 + 0.5) * 0.65);
      }
    }
    if (W.bars !== "none") {
      const bar = (x0: number, x1: number, z0: number, z1: number) => shapes.push({ s: "box", x0, x1, z0, z1, v0: v + 0.02, v1: v + 0.035, material: "metal", color: W.frame, of: "Window grilles" });
      if (W.bars !== "horizontal") for (let x = o.x0 + 0.13; x < o.x1 - 0.06; x += 0.13) bar(x - 0.006, x + 0.006, o.z0, o.z1);
      if (W.bars !== "vertical") for (let z = o.z0 + 0.13; z < o.z1 - 0.06; z += W.bars === "grid" ? 0.26 : 0.13) bar(o.x0, o.x1, z - 0.006, z + 0.006);
    }
  }
  const doors = openingsSeen(sheet, ["door"]).filter((f) => f.storey === 0 && near(f));
  const main = doors.sort((a, b) => b.x1 - b.x0 - (a.x1 - a.x0))[0];
  if (main) {
    const D = design.door;
    const v = main.v + 0.06;
    const put = (x0: number, x1: number, z0: number, z1: number, v0: number, material: string, color: string, level = false) => box("Main door", material, color, x0, x1, v0, v + 0.05, z0, z1, { level }, false);
    const [x0, x1, z0, z1] = [main.x0 + 0.06, main.x1 - 0.06, main.z0, main.z1 - 0.06];
    put(main.x0, main.x0 + 0.06, z0, main.z1, v - 0.05, D.material, shade(D.color, 0.82));
    put(main.x1 - 0.06, main.x1, z0, main.z1, v - 0.05, D.material, shade(D.color, 0.82));
    put(x0, x1, z1, main.z1, v - 0.05, D.material, shade(D.color, 0.82));
    put(x0, x1, z0, z1, v, D.material, D.color);
    const m = (x0 + x1) / 2;
    const two = x1 - x0 > 1.15;
    if (two) put(m - 0.004, m + 0.004, z0, z1, v - 0.003, "paint", DARK);
    for (const [a, b] of two ? [[x0, m], [m, x1]] : [[x0, x1]]) {
      const w = b - a;
      if (D.style === "panel") for (const [p, q] of [[0.08, 0.42], [0.48, 0.92]]) put(a + 0.12 * w, b - 0.12 * w, z0 + p * (z1 - z0), z0 + q * (z1 - z0), v - 0.016, D.material, shade(D.color, 1.12));
      else if (D.style === "slats") for (let k = 1; k < 9; k++) put(a + 0.03, b - 0.03, z0 + (k * (z1 - z0)) / 9 - 0.005, z0 + (k * (z1 - z0)) / 9 + 0.005, v - 0.003, "paint", shade(D.color, 0.4));
      else if (D.style === "glass") put(a + 0.3 * w, b - 0.3 * w, z0 + 0.35, z1 - 0.25, v - 0.004, "glass", "#4a5b62");
    }
    box("Main door", "metal", "#b7b2a6", two ? m + 0.05 : x1 - 0.12, two ? m + 0.075 : x1 - 0.095, v - 0.06, v - 0.03, z0 + 0.75, z0 + 1.45, {}, false);
  }

  // doors further up are glazed; where no balcony lies before them a railing makes them safe
  for (const o of openingsSeen({ ...sheet, faces: sheet.open }, ["door"])) {
    if (o === main || (main && o.id === main.id && o.storey === main.storey) || !near(o)) continue;
    const v = o.v + 0.06;
    const put = (x0: number, x1: number, z0: number, z1: number, material: string, color: string) => shapes.push({ s: "box", x0, x1, v0: v, v1: v + (material === "glass" ? 0.012 : 0.05), z0, z1, material, color, of: "Doors" });
    const [f, t] = [design.windows.frame, 0.06];
    put(o.x0, o.x0 + t, o.z0, o.z1, "metal", f);
    put(o.x1 - t, o.x1, o.z0, o.z1, "metal", f);
    put(o.x0 + t, o.x1 - t, o.z1 - t, o.z1, "metal", f);
    put(o.x0 + t, o.x1 - t, o.z0, o.z0 + 0.1, "metal", f);
    put(o.x0 + t, o.x1 - t, o.z0 + 0.1, o.z1 - t, "metal", shade("#7d8b93", 0.9));
    const deck = sheet.storeys[o.storey].plan.rooms.some((r) => r.polygon.some((p) => sheet.turn.to(p).v < o.v - 0.3) && Math.min(...r.polygon.map((p) => sheet.turn.to(p).u)) < o.x1 && Math.max(...r.polygon.map((p) => sheet.turn.to(p).u)) > o.x0);
    if (o.storey > 0 && !deck) railing("Door guard", rails ? design.railing.style : "bars", design.railing.color, { x: o.x0 - 0.04, v: covered(o.v, o) - 0.05 }, { x: o.x1 + 0.04, v: covered(o.v, o) - 0.05 }, o.z0 + 0.02, o.z0 + 1.05);
  }

  // ---- everything else
  const mats = (e: FrontElement) => [e.material, e.color] as const;
  for (const e of elements) {
    const [m, c] = mats(e);
    const w = e.x1 - e.x0;
    const h = e.z1 - e.z0;
    const at = skin(e);
    const behind = plane(e) + 0.01;
    const solidOut = Math.max(e.out, 0.03);
    switch (e.kind) {
      case "frame": {
        const t = clamp(e.size || 0.2, 0.06, Math.min(w, h) / 2.2);
        const d = Math.max(e.out, 0.1);
        const has = { l: !/right$/.test(e.style), r: !/left$/.test(e.style), t: e.style !== "open_top", b: e.style !== "open_bottom" && !/^l_/.test(e.style) };
        const [lx0, lx1] = has.l ? beside(e.x0, e.x0 + t, { ...e, z0: e.z0 + t }) : [e.x0, e.x0];
        const [rx0, rx1] = has.r ? beside(e.x1 - t, e.x1, { ...e, z0: e.z0 + t }) : [e.x1, e.x1];
        const level = true;
        if (has.t) box(e.name, m, c, lx0, rx1, at - d, behind, e.z1 - t, e.z1, { level });
        if (has.b) box(e.name, m, c, lx0, rx1, at - d, behind, e.z0, e.z0 + t, { level });
        const [z0, z1] = [has.b ? e.z0 + t : e.z0, has.t ? e.z1 - t : e.z1];
        if (has.l) box(e.name, m, c, lx0, lx1, at - d, behind, z0, z1);
        if (has.r) box(e.name, m, c, rx0, rx1, at - d, behind, z0, z1);
        const len = (has.t ? rx1 - lx0 : 0) + (has.b ? rx1 - lx0 : 0) + (has.l ? h : 0) + (has.r ? h : 0);
        count("fe_projection", len * (t + 2 * d));
        if (m !== "paint" && m !== "texture_paint") count(CLAD_CODE[m] ?? "fe_texture", len * (t + d));
        if (e.glow && has.t) {
          shapes.push({ s: "box", x0: lx1 + 0.03, x1: rx0 - 0.03, v0: at - d * 0.55, v1: at - d * 0.55 + 0.03, z0: e.z1 - t - 0.012, z1: e.z1 - t + 0.002, material: "light", color: "#ffdca8", of: e.name, glow: true });
          count("fe_strip", Math.max(0, rx0 - lx1));
          lamps.push({ x: (lx0 + rx1) / 2, v: at - d - 0.3, z: e.z1 - t - 0.3, power: 1.2 });
        }
        break;
      }
      case "fins": {
        const fw = clamp(e.size || 0.05, 0.02, 0.4);
        const step = Math.max(e.pitch || 0.16, fw * 1.25, w / 90);
        const n = Math.max(1, Math.round((w - fw) / step));
        const d = Math.max(e.out, 0.05);
        for (let i = 0; i <= n; i++) {
          const x = e.x0 + fw / 2 + ((w - fw) * i) / n;
          if (e.style === "round") {
            if (!ways.some((q) => x > q.x0 && x < q.x1 && e.z0 < q.z1)) shapes.push({ s: "cyl", x, v: at - d / 2, z0: e.z0, z1: e.z1, r0: fw / 2, r1: fw / 2, material: m, color: c, of: e.name });
          } else box(e.name, m, c, x - fw / 2, x + fw / 2, at - d, at - (d > 0.09 ? 0.03 : 0), e.z0, e.z1, e.style === "turned" ? { turn: 0.6 } : {});
        }
        // the rails they are fixed to
        for (const z of [e.z0 + 0.12, e.z1 - 0.16]) box(e.name, "metal", DARK, e.x0, e.x1, at - 0.05, at, z, z + 0.04);
        count("fe_louvre", w * h);
        break;
      }
      case "louvres": {
        const t = clamp(e.size || 0.05, 0.02, 0.4);
        const step = Math.max(e.pitch || 0.15, t * 1.25, h / 90);
        const n = Math.max(1, Math.round((h - t) / step));
        const d = Math.max(e.out, 0.05);
        for (let i = 0; i <= n; i++) {
          const z = e.z0 + ((h - t) * i) / n;
          if (e.style === "turned") shapes.push({ s: "side", points: [[at - d, z], [at - 0.03, z + d * 0.55], [at - 0.03, z + d * 0.55 + 0.02], [at - d, z + 0.02]], x0: e.x0, x1: e.x1, material: m, color: c, of: e.name, level: true });
          else box(e.name, m, c, e.x0, e.x1, at - d, at - (d > 0.09 ? 0.03 : 0), z, z + t, { level: true });
        }
        const ups = Math.max(1, Math.round(w / 1.5));
        for (let i = 0; i <= ups; i++) {
          const x = clamp(e.x0 + (w * i) / ups, e.x0 + 0.03, e.x1 - 0.03);
          box(e.name, "metal", DARK, x - 0.02, x + 0.02, at - 0.05, at, e.z0, e.z1);
        }
        count("fe_louvre", w * h);
        break;
      }
      case "screen": {
        const d = clamp(e.size || 0.04, 0.02, 0.12);
        const v0 = at - Math.max(e.out, 0.06);
        let list: Rect[] = [{ x0: e.x0, x1: e.x1, z0: e.z0, z1: e.z1 }];
        for (const q of ways) list = list.flatMap((r) => cut(r, q));
        for (const r of list) {
          const [rw, rh] = [r.x1 - r.x0, r.z1 - r.z0];
          if (rw < 0.15 || rh < 0.15) continue;
          const b = 0.05;
          for (const [a0, a1, b0, b1] of [[r.x0, r.x1, r.z0, r.z0 + b], [r.x0, r.x1, r.z1 - b, r.z1], [r.x0, r.x0 + b, r.z0 + b, r.z1 - b], [r.x1 - b, r.x1, r.z0 + b, r.z1 - b]]) shapes.push({ s: "box", x0: a0, x1: a1, z0: b0, z1: b1, v0: v0 - 0.01, v1: v0 + d + 0.01, material: m, color: c, of: e.name });
          const [iw, ih] = [rw - 2 * b, rh - 2 * b];
          const cell = Math.max(e.pitch || 0.25, 0.1, Math.sqrt((iw * ih) / 700));
          const [nx, nz] = [Math.max(1, Math.round(iw / cell)), Math.max(1, Math.round(ih / cell))];
          const [cw, ch] = [iw / nx, ih / nz];
          const kind: Hole = e.style === "diamond" ? "diamond" : e.style === "star" ? "star" : e.style === "circles" ? "round" : e.style === "leaf" ? "leaf" : "square";
          const k = kind === "square" ? 0.38 : kind === "diamond" ? 0.41 : 0.42;
          for (let j = 0; j < nz; j++) {
            const shift = e.style === "brick" && j % 2 ? 0.5 : 0;
            const holes: [number, number][][] = [];
            for (let i = 0; i < nx - (shift ? 1 : 0); i++) holes.push(holeAt(kind, r.x0 + b + (i + 0.5 + shift) * cw, r.z0 + b + (j + 0.5) * ch, Math.min(cw, ch) * k));
            shapes.push({ s: "poly", points: [[r.x0 + b, r.z0 + b + j * ch], [r.x1 - b, r.z0 + b + j * ch], [r.x1 - b, r.z0 + b + (j + 1) * ch], [r.x0 + b, r.z0 + b + (j + 1) * ch]], holes, v0, v1: v0 + d, material: m, color: c, of: e.name });
          }
          count("fe_jaali", rw * rh);
        }
        break;
      }
      case "grooves": {
        const step = Math.max(e.pitch || 0.6, 0.08);
        const g = clamp(e.size || 0.012, 0.006, 0.04);
        for (const f of real.faces) {
          if (!solid(f) || !near(f)) continue;
          const r = meet(e, f);
          if (!r) continue;
          const v = covered(f.v, { x0: r.x0 + 0.01, x1: r.x1 - 0.01, z0: r.z0 + 0.01, z1: r.z1 - 0.01 });
          const line = (q: Rect) => shapes.push({ s: "box", ...q, v0: v - 0.003, v1: v + 0.002, material: "paint", color: shade(c, 0.55), of: e.name });
          if (e.style !== "vertical") for (let z = e.z0 + step; z < r.z1 - 0.02; z += step) if (z > r.z0 + 0.02) line({ ...r, z0: z - g / 2, z1: z + g / 2 });
          if (e.style !== "horizontal") for (let x = e.x0 + step; x < r.x1 - 0.02; x += step) if (x > r.x0 + 0.02) line({ ...r, x0: x - g / 2, x1: x + g / 2 });
        }
        count("fe_moulding", e.style === "vertical" ? (w / step) * h : e.style === "horizontal" ? (h / step) * w : (w / step) * h + (h / step) * w);
        break;
      }
      case "band": {
        // follows the wall back into recesses instead of bridging them
        const done: Rect[] = [];
        for (const f of real.faces) {
          if (!solid(f) || !near(f)) continue;
          const r = meet(e, f);
          if (!r || r.x1 - r.x0 < 0.1) continue;
          const v = covered(f.v, r);
          box(e.name, m, c, r.x0, r.x1, v - solidOut, f.v, r.z0, r.z1, { level: true });
          done.push(r);
        }
        const len = done.reduce((t, r) => t + ((r.x1 - r.x0) * (r.z1 - r.z0)) / h, 0);
        if (!done.length) box(e.name, m, c, e.x0, e.x1, at - solidOut, behind + 0.1, e.z0, e.z1, { level: true });
        count("fe_moulding", len || w);
        break;
      }
      case "cornice": {
        const n = 4;
        const d = Math.max(e.out, 0.12);
        for (let i = 0; i < n; i++) box(e.name, m, c, e.x0 - (d * i) / n / 2, e.x1 + (d * i) / n / 2, at - (d * (i + 1)) / n, behind, e.z0 + (h * i) / n, e.z0 + (h * (i + 1)) / n);
        if (e.style === "brackets") {
          const k = Math.max(2, Math.round(w / Math.max(e.pitch || 0.6, 0.3)));
          for (let i = 0; i <= k; i++) {
            const x = clamp(e.x0 + (w * i) / k, e.x0 + 0.06, e.x1 - 0.06);
            const drop = Math.max(0.2, h);
            if (!ways.some((q) => x > q.x0 && x < q.x1 && e.z0 - drop < q.z1)) shapes.push({ s: "side", points: [[at - d * 0.8, e.z0], [at, e.z0], [at, e.z0 - drop], [at - d * 0.3, e.z0 - drop * 0.55]], x0: x - 0.05, x1: x + 0.05, material: m, color: c, of: e.name });
          }
        }
        count("fe_moulding", w * 2);
        break;
      }
      case "canopy": {
        const d = Math.max(e.out, 0.3);
        const t = clamp(h, 0.05, 0.6);
        // over the doors it covers, never across them
        const over0 = Math.max(0, ...ways.filter((q) => q.x0 < e.x1 && q.x1 > e.x0 && q.z1 > e.z1 - t && q.z1 - e.z1 < 0.7).map((q) => q.z1 + 0.06));
        const z1 = Math.max(e.z1, over0 && over0 + t);
        if (e.style === "glass") {
          box(e.name, "glass", "#bcd0d3", e.x0, e.x1, at - d, behind, z1 - 0.02, z1, {}, false);
          const k = Math.max(1, Math.round(w / 1.3));
          for (let i = 0; i <= k; i++) {
            const x = clamp(e.x0 + (w * i) / k, e.x0 + 0.03, e.x1 - 0.03);
            shapes.push({ s: "side", points: [[at - d, z1 - 0.03], [at, z1 - 0.03], [at, z1 - 0.18], [at - d, z1 - 0.06]], x0: x - 0.02, x1: x + 0.02, material: "metal", color: c, of: e.name });
          }
        } else if (e.style === "wedge") shapes.push({ s: "side", points: [[at - d, z1 - 0.08], [at - d, z1], [behind, z1], [behind, z1 - t]], x0: e.x0, x1: e.x1, material: m, color: c, of: e.name, level: true });
        else {
          box(e.name, m, c, e.x0, e.x1, at - d, behind, z1 - t, z1, { level: true }, false);
          if (e.second) box(e.name, "teak", e.second, e.x0 + 0.05, e.x1 - 0.05, at - d + 0.05, behind, z1 - t - 0.012, z1 - t, { level: true }, false);
        }
        if (e.glow) {
          const k = clamp(Math.round(w / 1.4), 1, 6);
          for (let i = 0; i < k; i++) {
            const x = e.x0 + (w * (i + 0.5)) / k;
            shapes.push({ s: "cyl", x, v: at - d / 2, z0: z1 - t - 0.02, z1: z1 - t - 0.013, r0: 0.05, r1: 0.05, material: "light", color: "#ffe2b8", of: e.name, glow: true });
          }
          count("fe_lamp", k);
          lamps.push({ x: (e.x0 + e.x1) / 2, v: at - d / 2, z: z1 - t - 0.25, power: 1.6 });
        }
        count(e.style === "glass" ? "fe_canopy_glass" : "fe_canopy", w * d);
        break;
      }
      case "balcony": {
        const d = Math.max(e.out, 0.35);
        const t = 0.12;
        box(e.name, m, c, e.x0, e.x1, at - d, behind, e.z0, e.z0 + t, { level: true }, false);
        const [a, b, v] = [e.x0 + 0.05, e.x1 - 0.05, at - d + 0.05];
        const top = Math.max(e.z0 + 0.9, Math.min(e.z1, e.z0 + 1.2));
        const colour = e.second ?? design.railing.color;
        railing(e.name, e.style, colour, { x: a, v }, { x: b, v }, e.z0 + t, top);
        railing(e.name, e.style, colour, { x: a, v }, { x: a, v: at }, e.z0 + t, top);
        railing(e.name, e.style, colour, { x: b, v }, { x: b, v: at }, e.z0 + t, top);
        count("fe_canopy", w * d);
        break;
      }
      case "pergola": {
        const bw = clamp(e.size || 0.08, 0.04, 0.2);
        const t = clamp(h, 0.08, 0.3);
        const d = Math.max(e.out, 0.4);
        const k = Math.max(2, Math.round(w / Math.max(e.pitch || 0.4, bw * 2)));
        // above the roof it stands on the terrace, else it leans out from the wall
        const high = e.z1 > roof + 0.8;
        const [v0, v1] = high ? [at - Math.min(d, 0.5), at + Math.max(1.8, d)] : [at - d, behind];
        for (let i = 0; i <= k; i++) {
          const x = e.x0 + bw / 2 + ((w - bw) * i) / k;
          box(e.name, m, c, x - bw / 2, x + bw / 2, v0, v1, e.z1 - t, e.z1, { level: true }, false);
        }
        box(e.name, m, c, e.x0, e.x1, v0 + 0.1, v0 + 0.1 + bw, e.z1 - t * 2, e.z1 - t, { level: true }, false);
        if (high)
          for (const x of [e.x0 + bw, e.x1 - bw])
            for (const v of [at + 0.12, v1 - 0.15]) box(e.name, m, c, x - bw * 0.8, x + bw * 0.8, v - bw * 0.8, v + bw * 0.8, roof, e.z1 - t, {}, false);
        count("fe_pergola", w * (v1 - v0));
        break;
      }
      case "roof": {
        const t = 0.1;
        const over0 = Math.max(e.out, 0.3);
        const top = e.z0 > roof - 0.35;
        const tile = (points: [number, number][], x0 = e.x0, x1 = e.x1) => shapes.push({ s: "side", points, x0, x1, material: m, color: c, of: e.name });
        const depth = sheet.rear - sheet.front;
        const whole = e.style !== "lean" && top;
        if (!whole) {
          // a roof strip: against the wall, or over the parapet
          const run = top ? Math.min(2.2, h / 0.55) : over0;
          const [v0, v1] = top ? [at - over0, at - over0 + run + 0.3] : [at - run, behind];
          tile([[v0, e.z0], [v1, e.z1], [v1, e.z1 - t], [v0, e.z0 - t]]);
          box(e.name, "paint", design.trim, e.x0, e.x1, v0 - 0.025, v0, e.z0 - 0.16, e.z0 + 0.02, {}, false);
          if (top) tile([[v1, e.z1], [v1 + run * 0.8, e.z0 + 0.1], [v1 + run * 0.8, e.z0], [v1, e.z1 - t]]);
          count("fe_roof_tile", w * Math.hypot(v1 - v0, h) * (top ? 1.8 : 1));
        } else if (e.style === "gable") {
          // the triangle faces the street
          const mid = (e.x0 + e.x1) / 2;
          const [v0, v1] = [at - over0, at + Math.min(depth, 9)];
          const plate = (a: [number, number], b: [number, number]) => shapes.push({ s: "poly", points: [a, b, [b[0], b[1] + t], [a[0], a[1] + t]], v0, v1, material: m, color: c, of: e.name });
          plate([e.x0, e.z0], [mid, e.z1 - t]);
          plate([mid, e.z1 - t], [e.x1, e.z0]);
          shapes.push({ s: "poly", points: [[e.x0 + over0 * 0.7, e.z0 + 0.02], [e.x1 - over0 * 0.7, e.z0 + 0.02], [mid, e.z1 - t - 0.05]], v0: at, v1: at + 0.12, material: "paint", color: e.second ?? design.wall.color, of: e.name });
          for (const [a, b] of [[[e.x0, e.z0 - 0.1], [mid, e.z1 - t - 0.1]], [[mid, e.z1 - t - 0.1], [e.x1, e.z0 - 0.1]]] as [number, number][][]) shapes.push({ s: "poly", points: [a, b, [b[0], b[1] + 0.12], [a[0], a[1] + 0.12]], v0: v0 - 0.03, v1: v0, material: "paint", color: design.trim, of: e.name });
          count("fe_roof_tile", 2 * Math.hypot(w / 2, h) * (v1 - v0));
        } else {
          // over the whole house, sloping to the street and to the back
          const [v0, v1] = [at - over0, sheet.rear + over0];
          const mid = (v0 + v1) / 2;
          tile([[v0, e.z0], [mid, e.z1], [mid, e.z1 - t], [v0, e.z0 - t]]);
          tile([[mid, e.z1], [v1, e.z0], [v1, e.z0 - t], [mid, e.z1 - t]]);
          box(e.name, m, shade(c, 0.8), e.x0, e.x1, mid - 0.12, mid + 0.12, e.z1 - 0.06, e.z1 + 0.06, {}, false);
          box(e.name, "paint", design.trim, e.x0, e.x1, v0 - 0.025, v0, e.z0 - 0.16, e.z0 + 0.02, {}, false);
          for (const x of [e.x0 + 0.35, e.x1 - 0.47]) shapes.push({ s: "side", points: [[v0 + 0.5, e.z0], [mid, e.z1 - t], [v1 - 0.5, e.z0]], x0: x, x1: x + 0.12, material: "paint", color: design.wall.color, of: e.name });
          count("fe_roof_tile", 2 * Math.hypot(mid - v0, h) * w);
        }
        break;
      }
      case "pediment": {
        const mid = (e.x0 + e.x1) / 2;
        const d = Math.max(e.out, 0.12);
        const outline: [number, number][] = e.style === "curve" ? archLine("flat", e.x0, e.x1, e.z0, e.z1) : [[e.x0, e.z0], [e.x1, e.z0], [mid, e.z1]];
        shapes.push({ s: "poly", points: outline, v0: at - d * 0.4, v1: behind + 0.1, material: m, color: c, of: e.name });
        const edge = e.second ?? design.trim;
        const inner = outline.map(([x, z]): [number, number] => [mid + (x - mid) * 0.82, e.z0 + h * 0.09 + (z - e.z0) * 0.78]);
        shapes.push({ s: "poly", points: outline, holes: [inner], v0: at - d, v1: at - d * 0.4, material: "paint", color: edge, of: e.name });
        count("fe_projection", (w * h) / 2);
        count("fe_moulding", w * 2.2);
        break;
      }
      case "arch": {
        const d = Math.max(e.out, 0.08);
        // the plate stands around the opening it belongs to
        const inside = [...ways, ...windows].filter((o) => over(o, e) > 0.5 * (o.x1 - o.x0) * (Math.min(o.z1, e.z1) - Math.max(o.z0, e.z0))).sort((a, b) => over(b, e) - over(a, e))[0];
        const side = clamp(e.size || 0.2, 0.08, w * 0.3);
        const [x0, x1] = inside ? [Math.min(inside.x0, e.x0 + side), Math.max(inside.x1, e.x1 - side)] : [e.x0 + side, e.x1 - side];
        const [X0, X1] = [Math.min(e.x0, x0 - 0.08), Math.max(e.x1, x1 + 0.08)];
        const crown = e.z1 - Math.min(0.25, h * 0.12);
        const rise = Math.min(e.style === "flat" ? (x1 - x0) * 0.18 : (x1 - x0) / 2, h * 0.45);
        const spring = crown - rise;
        const z0 = Math.max(e.z0, 0);
        const line = archLine(e.style, x0, x1, spring, crown);
        shapes.push({ s: "poly", points: [[X0, z0], [x0, z0], ...line.reverse(), [x1, z0], [X1, z0], [X1, e.z1], [X0, e.z1]], v0: at - d, v1: behind, material: m, color: c, of: e.name });
        count("fe_projection", (X1 - X0) * (e.z1 - z0) - (x1 - x0) * (spring - z0) - (x1 - x0) * rise * 0.78);
        break;
      }
      case "column": {
        const n = e.count;
        const thick = clamp(e.size || (n === 1 ? w : 0.3), 0.12, 0.9);
        for (let i = 0; i < n; i++) {
          const mid = n === 1 ? (e.x0 + e.x1) / 2 : e.x0 + thick / 2 + ((w - thick) * i) / (n - 1);
          const [x0, x1] = beside(mid - thick / 2, mid + thick / 2, e);
          const x = (x0 + x1) / 2;
          const v = at - Math.max(e.out, thick / 2) + (e.out > thick ? thick / 2 : 0);
          if (ways.some((q) => (e.style === "square" ? x > q.x0 && x < q.x1 : x + thick * 0.4 > q.x0 && x - thick * 0.4 < q.x1) && q.z0 < e.z1 && q.z1 > e.z0)) continue;
          if (e.style === "square") box(e.name, m, c, x0, x1, v - thick / 2, v + thick / 2, e.z0, e.z1);
          else {
            const cap = e.style === "classic" ? Math.min(0.22, h * 0.08) : 0;
            const r = thick / 2;
            shapes.push({ s: "cyl", x, v, z0: e.z0 + cap, z1: e.z1 - cap, r0: e.style === "tapered" ? r * 0.62 : r * 0.86, r1: e.style === "tapered" ? r : e.style === "classic" ? r * 0.72 : r * 0.86, material: m, color: c, of: e.name });
            if (cap) {
              for (const [a, b, k] of [[e.z0, e.z0 + cap * 0.5, 1.15], [e.z1 - cap * 0.45, e.z1, 1.2]] as const) box(e.name, m, c, x - r * k, x + r * k, v - r * k, v + r * k, a, b, {}, false);
              for (const [a, b] of [[e.z0 + cap * 0.5, e.z0 + cap], [e.z1 - cap, e.z1 - cap * 0.45]]) shapes.push({ s: "cyl", x, v, z0: a, z1: b, r0: r, r1: r, material: m, color: c, of: e.name });
            }
          }
          count("fe_column", h);
        }
        break;
      }
      case "dome": {
        const r = clamp(w / 2, 0.3, 2.2);
        const x = (e.x0 + e.x1) / 2;
        const v = plane(e) + r + 0.1;
        const drum = e.style === "chhatri" ? Math.max(0.8, h - r * 1.1) : Math.max(0.1, h - r * 1.15);
        const foot = Math.max(e.z0, 0);
        if (e.style === "chhatri") {
          for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) shapes.push({ s: "cyl", x: x + a * r * 0.62, v: v + b * r * 0.62, z0: foot, z1: foot + drum, r0: 0.075, r1: 0.06, material: m, color: c, of: e.name });
          shapes.push({ s: "cyl", x, v, z0: foot, z1: foot + 0.12, r0: r * 1.05, r1: r * 1.05, material: m, color: c, of: e.name });
        } else shapes.push({ s: "cyl", x, v, z0: foot, z1: foot + drum, r0: r, r1: r, material: m, color: c, of: e.name });
        shapes.push({ s: "cyl", x, v, z0: foot + drum, z1: foot + drum + 0.08, r0: r * 1.18, r1: r * 1.12, material: m, color: c, of: e.name });
        shapes.push({ s: "dome", x, v, z: foot + drum + 0.08, r: r * 0.98, h: r * 1.05, material: m, color: e.second ?? c, of: e.name });
        shapes.push({ s: "cyl", x, v, z0: foot + drum + r * 1.05, z1: foot + drum + r * 1.05 + 0.4, r0: 0.05, r1: 0.01, material: "metal", color: "#b08a45", of: e.name });
        count("fe_dome", 1);
        break;
      }
      case "planter": {
        const d = clamp(e.out, 0.25, 0.8);
        const t = clamp(h, 0.2, 1);
        let list: Rect[] = [{ x0: e.x0, x1: e.x1, z0: e.z0, z1: e.z0 + t }];
        for (const q of [...ways, ...windows]) list = list.flatMap((r) => cut(r, q));
        for (const r of list) {
          if (r.x1 - r.x0 < 0.25) continue;
          shapes.push({ s: "box", ...r, v0: at - d, v1: at, material: m, color: c, of: e.name });
          shapes.push({ s: "box", x0: r.x0 + 0.05, x1: r.x1 - 0.05, v0: at - d + 0.05, v1: at - 0.03, z0: r.z1 - 0.04, z1: r.z1 + 0.3, material: "leaf", color: "#5f7f45", of: e.name });
          count("fe_planter", r.x1 - r.x0);
        }
        break;
      }
      case "lamp": {
        const z = (e.z0 + e.z1) / 2;
        for (let i = 0; i < e.count; i++) {
          const mid = e.count === 1 ? (e.x0 + e.x1) / 2 : e.x0 + (w * i) / (e.count - 1);
          const [a, b] = beside(mid - 0.07, mid + 0.07, { ...e, z0: z - 0.15, z1: z + 0.15 });
          const x = (a + b) / 2;
          const v = skin({ x0: a, x1: b, z0: z - 0.1, z1: z + 0.1 });
          if (e.style === "globe") {
            shapes.push({ s: "dome", x, v: v - 0.14, z: z, r: 0.1, h: 0.1, material: "light", color: "#ffe2b8", of: e.name, glow: true });
            shapes.push({ s: "box", x0: x - 0.03, x1: x + 0.03, v0: v - 0.14, v1: v, z0: z - 0.04, z1: z, material: "metal", color: c, of: e.name });
          } else if (e.style === "lantern") {
            shapes.push({ s: "box", x0: x - 0.07, x1: x + 0.07, v0: v - 0.18, v1: v - 0.04, z0: z - 0.12, z1: z + 0.1, material: "light", color: "#ffdca8", of: e.name, glow: true });
            for (const q of [z - 0.14, z + 0.1]) shapes.push({ s: "box", x0: x - 0.09, x1: x + 0.09, v0: v - 0.2, v1: v - 0.01, z0: q, z1: q + 0.03, material: "metal", color: c, of: e.name });
          } else {
            shapes.push({ s: "box", x0: x - 0.05, x1: x + 0.05, v0: v - 0.12, v1: v, z0: z - 0.11, z1: z + 0.11, material: "metal", color: c, of: e.name });
            for (const q of e.style === "spot" ? [z - 0.114] : [z - 0.114, z + 0.108]) shapes.push({ s: "box", x0: x - 0.035, x1: x + 0.035, v0: v - 0.1, v1: v - 0.03, z0: q, z1: q + 0.006, material: "light", color: "#ffe2b8", of: e.name, glow: true });
          }
          lamps.push({ x, v: v - 0.35, z: z + (e.style === "spot" ? -0.35 : 0), power: 0.8 });
          count("fe_lamp", 1);
        }
        break;
      }
      case "strip": {
        const flat = w >= h;
        const mid = flat ? (e.z0 + e.z1) / 2 : (e.x0 + e.x1) / 2;
        const v = at - Math.max(0.012, e.out);
        const r = flat ? { x0: e.x0, x1: e.x1, z0: mid - 0.012, z1: mid + 0.012 } : { x0: mid - 0.012, x1: mid + 0.012, z0: e.z0, z1: e.z1 };
        box(e.name, "light", "#ffdca8", r.x0, r.x1, v - 0.012, v, r.z0, r.z1, { glow: true });
        count("fe_strip", Math.max(w, h));
        lamps.push({ x: (e.x0 + e.x1) / 2, v: v - 0.4, z: (e.z0 + e.z1) / 2, power: 1 });
        break;
      }
      case "plate": {
        const [pw, ph] = [clamp(w, 0.3, 3), clamp(h, 0.12, 0.8)];
        const [x0, x1] = beside((e.x0 + e.x1) / 2 - pw / 2, (e.x0 + e.x1) / 2 + pw / 2, e);
        shapes.push({ s: "box", x0, x1, v0: at - 0.03, v1: at, z0: e.z0, z1: e.z0 + ph, material: m, color: c, of: e.name });
        if (e.text) shapes.push({ s: "text", text: e.text.slice(0, 28), x0: x0 + 0.03, x1: x1 - 0.03, v: at - 0.034, z0: e.z0 + 0.02, z1: e.z0 + ph - 0.02, material: "text", color: e.second ?? "#f3ead8", of: e.name });
        count("fe_plate", 1);
        break;
      }
      default: {
        // block: any other volume; windows stay free
        const d = solidOut;
        if (e.style === "cylinder") shapes.push({ s: "cyl", x: (e.x0 + e.x1) / 2, v: at - Math.min(d, w / 2) + w / 2, z0: e.z0, z1: e.z1, r0: w / 2, r1: w / 2, material: m, color: c, of: e.name });
        else if (e.style === "slope_left" || e.style === "slope_right") shapes.push({ s: "poly", points: e.style === "slope_left" ? [[e.x0, e.z0], [e.x1, e.z0], [e.x1, e.z1]] : [[e.x0, e.z0], [e.x1, e.z0], [e.x0, e.z1]], v0: at - d, v1: behind + 0.12, material: m, color: c, of: e.name });
        else {
          let list: Rect[] = [{ x0: e.x0, x1: e.x1, z0: e.z0, z1: e.z1 }];
          for (const q of [...ways, ...windows]) list = list.flatMap((r) => cut(r, q));
          // above the roof it needs a back of its own
          const back = e.z1 > sheet.top + 0.05 ? behind + 0.15 : behind;
          for (const r of list) shapes.push({ s: "box", ...r, v0: at - d, v1: back, material: m, color: c, of: e.name });
        }
        count("fe_projection", w * h + 2 * d * (w + h));
        if (m !== "paint" && m !== "texture_paint") count(CLAD_CODE[m] ?? "fe_texture", w * h);
      }
      case "cladding":
    }
  }

  // ---- gate and compound wall
  const G = design.gate;
  interface Stretch {
    gate: boolean;
    p: { u: number; v: number };
    /** Direction of its length, turned to the street. */
    turn: number;
    L: number;
    H: number;
    depth: number;
  }
  const items = sheet.storeys[0].plan.objects ?? [];
  const stretches: Stretch[] = items.flatMap((o) => {
    const gate = o.item === "gate-double" || o.item === "gate-wicket" || o.item === "gate-sliding";
    if (!gate && o.item !== "compound-wall") return [];
    const p = sheet.turn.to(o);
    const a = (o.rotation * Math.PI) / 180;
    const e = sheet.turn.to({ x: o.x + Math.cos(a), y: o.y + Math.sin(a) });
    return [{ gate, p, turn: Math.atan2(e.v - p.v, e.u - p.u), L: o.width, H: o.height ?? (gate ? 1.8 : 1.5), depth: o.depth }];
  });
  const usualWall = !stretches.length && !items.some((o) => o.item === "fence");
  if (usualWall) {
    const ends = sheet.storeys.flatMap((s) => s.plan.walls.flatMap((w) => [sheet.turn.to(w.start), sheet.turn.to(w.end)]));
    const [u0, u1] = [Math.min(...ends.map((p) => p.u)) - YARD, Math.max(...ends.map((p) => p.u)) + YARD];
    const [v0, v1] = [Math.min(...ends.map((p) => p.v)) - YARD, Math.max(...ends.map((p) => p.v)) + YARD];
    const way = 3.6;
    // the gate stands before the main door, else before the middle of the ground floor
    const low = sheet.storeys[0].plan.walls.flatMap((w) => [sheet.turn.to(w.start).u, sheet.turn.to(w.end).u]);
    const mid = clamp(main ? (main.x0 + main.x1) / 2 : (Math.min(...low) + Math.max(...low)) / 2, u0 + way / 2 + 0.5, u1 - way / 2 - 0.5);
    const wall = (u: number, v: number, L: number, turn = 0) => stretches.push({ gate: false, p: { u, v }, turn, L, H: 1.25, depth: 0.15 });
    wall((u0 + u1) / 2, v1, u1 - u0);
    for (const u of [u0, u1]) wall(u, (v0 + v1) / 2, v1 - v0, Math.PI / 2);
    for (const [a, b] of [[u0, mid - way / 2], [mid + way / 2, u1]]) wall((a + b) / 2, v0, b - a);
    stretches.push({ gate: true, p: { u: mid, v: v0 }, turn: 0, L: way, H: 1.4, depth: 0.1 });
  }
  for (const { gate, p, turn, L, H, depth } of stretches) {
    const put = (at: number, len: number, z0: number, z1: number, d: number, material: string, color: string, level = false) => {
      const [x, v] = [p.u + Math.cos(turn) * at, p.v + Math.sin(turn) * at];
      shapes.push({ s: "box", x0: x - len / 2, x1: x + len / 2, v0: v - d / 2, v1: v + d / 2, z0, z1, turn, material, color, of: gate ? "Gate" : "Compound wall", level });
    };
    if (!gate) {
      put(0, L, 0, H, depth, design.compound.material, design.compound.color);
      put(0, L + 0.02, H, H + 0.06, depth + 0.08, "paint", design.trim);
      continue;
    }
    const post = Math.min(0.3, L * 0.12);
    for (const s of [-1, 1]) {
      put(s * (L / 2 - post / 2), post, 0, H + 0.15, 0.3, design.compound.material, design.compound.color);
      put(s * (L / 2 - post / 2), post + 0.06, H + 0.15, H + 0.21, 0.36, "paint", design.trim);
      put(s * (L / 2 - post / 2), 0.14, H + 0.21, H + 0.36, 0.14, "light", "#ffe2b8");
    }
    // gates, pillars and their lamps are priced with the site items
    const inner = L - 2 * post - 0.04;
    const leaves = L > 2 ? 2 : 1;
    for (let k = 0; k < leaves; k++) {
      const w = inner / leaves - 0.02;
      const c = -inner / 2 + (k + 0.5) * (inner / leaves);
      for (const s of [-1, 1]) put(c + s * (w / 2 - 0.025), 0.05, 0.08, H, 0.05, "metal", DARK);
      for (const z of [0.08, H - 0.05]) put(c, w, z, z + 0.05, 0.05, "metal", DARK);
      if (G.style === "bars") for (let x = -w / 2 + 0.12; x < w / 2 - 0.06; x += 0.11) put(c + x, 0.018, 0.1, H, 0.018, G.material, G.color);
      else if (G.style === "solid") put(c, w - 0.08, 0.13, H - 0.05, 0.03, G.material, G.color);
      else if (G.style === "slats") for (let z = 0.16; z < H - 0.1; z += 0.13) put(c, w - 0.08, z, z + 0.095, 0.025, G.material, G.color, true);
      else {
        for (let x = -w / 2 + 0.14; x < w / 2 - 0.06; x += 0.16) put(c + x, 0.03, 0.1, H, 0.03, G.material, G.color);
        for (let z = 0.24; z < H - 0.08; z += 0.16) put(c, w - 0.06, z, z + 0.03, 0.03, G.material, G.color);
      }
    }
  }

  const measured = [...sum].map(([code, q]) => ({ code, quantity: Math.round(q * 100) / 100 })).filter((q) => q.quantity > 0).sort((a, b) => a.code.localeCompare(b.code));
  return { sheet, design, shapes, lamps: lamps.sort((a, b) => b.power - a.power).slice(0, 8), measured, replaces: { rails, parapet, shades: true }, usualWall };
}

/** Highest point of the front. */
export const crownOf = (front: FittedFront) => Math.max(front.sheet.top, ...front.shapes.map((s) => (s.s === "poly" || s.s === "side" ? Math.max(...s.points.map((p) => p[1])) : s.s === "dome" ? s.z + s.h : s.z1)));
