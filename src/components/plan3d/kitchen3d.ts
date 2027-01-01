"use client";
// A fitted kitchen in detail: shutters, worktops cut out for the sink, chimney,
// lit shelves and appliances. Each unit is an object of the plan; `KitchenSetting`
// tells it about its neighbours. Frame as in designed.ts: x right, y up from the
// unit's base, z towards the front, the wall 2 cm behind it.
import * as THREE from "three";
import type { DesignFinish, FloorPlan, KitchenDesign, PlacedObject, Point } from "@/lib/types";
import { dist, pointInPolygon } from "@/lib/geometry";
import { KITCHEN, KITCHEN_DEFAULT, KITCHEN_ITEMS } from "@/lib/design/arrange-kitchen";
import { gloss, tube } from "./built-ins";
import { disc, lathe, rod, type Put } from "./designed";
import { pothos } from "./greenery";
import { glowMaterial, libraryMaterial } from "./library";
import { shade } from "./pictures";
import { roundedBox } from "./realism";
import { TONE, haloMaterial, poolMaterial } from "./room-surfaces";

export interface KitchenSetting {
  k: KitchenDesign;
  /** The other units of this kitchen. */
  mates: PlacedObject[];
  windows: { x: number; y: number; half: number; sill: number; head: number }[];
  /** Height below the ceiling. */
  top: number;
  tone: string;
  /** Lamps hang over the island. */
  pendants: boolean;
}

const settings = new WeakMap<FloorPlan, Map<string, KitchenSetting>>();
/** The kitchen an object belongs to; one answer per room, so it can be compared cheaply. */
export function kitchenOf(plan: FloorPlan, p: Point, top: number): KitchenSetting | undefined {
  const room = plan.rooms.find((r) => r.kind === "kitchen" && r.polygon.length >= 3 && pointInPolygon(p, r.polygon));
  if (!room) return undefined;
  let known = settings.get(plan);
  if (!known) settings.set(plan, (known = new Map()));
  let s = known.get(`${room.id}|${top}`);
  if (s) return s;
  const design = plan.designs?.find((d) => d.room_id === room.id);
  const windows = plan.openings.flatMap((o) => {
    const w = (o.kind === "window" || o.kind === "ventilator") && plan.walls.find((x) => x.id === o.wall_id);
    if (!w) return [];
    const L = dist(w.start, w.end) || 1;
    const sill = o.sill ?? (o.kind === "window" ? 0.9 : 1.8);
    return [{ x: w.start.x + ((w.end.x - w.start.x) * o.position) / L, y: w.start.y + ((w.end.y - w.start.y) * o.position) / L, half: o.width / 2, sill, head: sill + (o.height ?? (o.kind === "window" ? 1.2 : 0.45)) }];
  });
  s = {
    k: design?.kitchen ?? KITCHEN_DEFAULT,
    mates: (plan.objects ?? []).filter((o) => KITCHEN_ITEMS.has(o.item) && pointInPolygon(o, room.polygon)),
    windows,
    top: design && design.ceiling.style !== "plain" ? top - 0.17 : top,
    tone: TONE[design?.light.tone ?? "warm"],
    pendants: design?.light.fixture === "pendant",
  };
  known.set(`${room.id}|${top}`, s);
  return s;
}

const mats = new Map<string, THREE.MeshPhysicalMaterial>();
const plain = (key: string, p: THREE.MeshPhysicalMaterialParameters) => {
  let m = mats.get(key);
  if (!m) mats.set(key, (m = new THREE.MeshPhysicalMaterial(p)));
  return m;
};
export function kitchenMaterial({ material, color }: DesignFinish): THREE.MeshPhysicalMaterial {
  if (material === "gloss") return gloss(color);
  if (material === "matte") return plain(`matte|${color}`, { color, roughness: 0.52, sheen: 0.15, sheenRoughness: 0.5 });
  if (material === "quartz") return plain(`quartz|${color}`, { color, roughness: 0.24, clearcoat: 0.35, clearcoatRoughness: 0.12 });
  return libraryMaterial(material, color, { polish: true });
}
const steel = () => plain("steel", { color: "#c3c5c6", metalness: 1, roughness: 0.32 });
const dark = () => plain("gap", { color: "#1b1917", roughness: 0.95 });
const glassBlack = () => plain("glassblack", { color: "#0b0c0d", roughness: 0.07, clearcoat: 1, clearcoatRoughness: 0.04 });
const clearGlass = () => plain("clear", { color: "#e8efee", roughness: 0.03, transparent: true, opacity: 0.16, depthWrite: false });
const china = (c = "#f4f1ea") => plain(`china|${c}`, { color: c, roughness: 0.3, clearcoat: 0.5, clearcoatRoughness: 0.2 });
const iron = () => plain("iron", { color: "#202122", roughness: 0.6, metalness: 0.4 });

const quad = new THREE.PlaneGeometry(1, 1);
const quads = new Map<string, THREE.BufferGeometry>();
const sheet = (w: number, h: number) => {
  const key = `${w.toFixed(3)}|${h.toFixed(3)}`;
  let g = quads.get(key);
  if (!g) quads.set(key, (g = quad.clone().scale(w, h, 1)));
  return g;
};

type Span = [number, number];
const without = (from: Span[], [a, b]: Span): Span[] => from.flatMap(([p, q]) => (b <= p || a >= q ? [[p, q] as Span] : ([[p, a], [b, q]] as Span[]).filter(([x, y]) => y - x > 0.01)));

/** A point of the plan in the unit's own frame: x along it, z in front of its middle. */
function local(o: PlacedObject, p: Point): { x: number; z: number } {
  const a = (o.rotation * Math.PI) / 180;
  const [dx, dy] = [p.x - o.x, p.y - o.y];
  return { x: (dx * Math.cos(a) + dy * Math.sin(a)) * (o.mirrored ? -1 : 1), z: dx * Math.sin(a) - dy * Math.cos(a) };
}

const FRONT = 0.02;
/** One door or drawer front, its middle at (x, y), its back at `z`. */
function shutter(put: Put, k: KitchenDesign, f: DesignFinish, x: number, y: number, z: number, w0: number, h0: number, grip: "top" | "bottom" | "left" | "right" | null) {
  const [w, h] = [w0 - 0.003, h0 - 0.003];
  const m = kitchenMaterial(f);
  if (w < 0.04 || h < 0.04) return;
  if (k.front === "shaker" && w > 0.2 && h > 0.13) {
    const e = Math.min(0.062, h * 0.26);
    put(roundedBox(w, h, 0.013, 0.002), m, [x, y, z + 0.0065]);
    for (const s of [-1, 1]) {
      put(roundedBox(w, e, 0.01, 0.0025), m, [x, y + s * (h / 2 - e / 2), z + 0.017]);
      put(roundedBox(e, h - 2 * e, 0.01, 0.0025), m, [x + s * (w / 2 - e / 2), y, z + 0.017]);
    }
  } else if (k.front === "fluted") {
    put(roundedBox(w, h, 0.012, 0.002), m, [x, y, z + 0.006]);
    const n = Math.max(3, Math.round(w / 0.028));
    const p = w / n;
    for (let i = 0; i < n; i++) put(roundedBox(p * 0.8, h, 0.012, 0.0055), m, [x - w / 2 + p * (i + 0.5), y, z + 0.0155], undefined, false);
  } else put(roundedBox(w, h, FRONT, 0.002), m, [x, y, z + FRONT / 2]);
  if (!grip || k.handle === "none") return;
  const metal = libraryMaterial("metal", k.metal);
  const across = grip === "top" || grip === "bottom";
  const zf = z + FRONT + (k.front === "shaker" ? 0.002 : 0);
  const gx = across ? x : x + (grip === "left" ? -1 : 1) * (w / 2 - 0.035);
  const gy = across ? y + (grip === "top" ? 1 : -1) * (h / 2 - 0.035) : y + (y > 1 ? -1 : 1) * (h / 2 - Math.min(0.14, h * 0.3));
  if (k.handle === "knob") put(lathe([[0, 0], [0.006, 0], [0.006, 0.014], [0.014, 0.018], [0.015, 0.024], [0.012, 0.029], [0, 0.03]], 24), metal, [gx, gy, zf], [Math.PI / 2, 0, 0]);
  else if (k.handle === "bar") {
    const L = across ? Math.min(0.32, w * 0.5) : Math.min(0.22, h * 0.5);
    put(roundedBox(across ? L : 0.01, across ? 0.01 : L, 0.01, 0.003), metal, [gx, gy, zf + 0.026]);
    for (const s of [-1, 1]) put(roundedBox(0.008, 0.008, 0.026, 0.002), metal, [gx + (across ? s * (L / 2 - 0.02) : 0), gy + (across ? 0 : s * (L / 2 - 0.02)), zf + 0.013], undefined, false);
  } else {
    // a folded metal edge
    const ey = across ? y + (grip === "top" ? 1 : -1) * (h / 2 - 0.004) : y;
    const ex = across ? x : x + (grip === "left" ? -1 : 1) * (w / 2 - 0.004);
    put(roundedBox(across ? Math.min(0.2, w * 0.6) : 0.008, across ? 0.008 : Math.min(0.2, h * 0.5), 0.03, 0.002), metal, [ex, ey, zf + 0.006], undefined, false);
  }
}

/** Splits a width into fronts of about `goal`, keeping units given by `fixed` whole. */
function modules(from: Span[], goal: number, fixed: { at: Span; kind: string }[]): { at: Span; kind: string }[] {
  const out: { at: Span; kind: string }[] = [];
  let free = from;
  for (const f of fixed) {
    const host = free.find(([a, b]) => f.at[0] < b - 0.15 && f.at[1] > a + 0.15);
    if (!host) continue;
    const at: Span = [Math.max(host[0], f.at[0]), Math.min(host[1], f.at[1])];
    // no slivers next to it
    if (at[0] - host[0] < 0.22) at[0] = host[0];
    if (host[1] - at[1] < 0.22) at[1] = host[1];
    out.push({ at, kind: f.kind });
    free = without(free, at);
  }
  let k = 0;
  for (const [a, b] of free) {
    const n = Math.max(1, Math.round((b - a) / goal));
    for (let i = 0; i < n; i++) out.push({ at: [a + ((b - a) * i) / n, a + ((b - a) * (i + 1)) / n], kind: b - a < 0.35 || k++ % 3 !== 1 ? "doors" : "drawers" });
  }
  return out;
}

const bowlDepth = 0.2;

/** Base units with their fronts at z = `zf`; `h` is the underside of the worktop. */
function baseUnits(put: Put, k: KitchenDesign, spans: Span[], fixed: { at: Span; kind: string }[], h: number, zf: number, back: number, sink?: Span) {
  const plinth = 0.1;
  const rail = k.handle === "none" ? 0.028 : 0.004;
  const alu = libraryMaterial("metal", k.metal);
  const f = k.lower_finish;
  for (const [a, b] of spans) {
    const [c, w] = [(a + b) / 2, b - a];
    // Leave the basin clear of the solid cabinet body, including its drain.
    const body = (left: number, right: number, top: number) => {
      // Recess the core behind the finished end panels to avoid depth flicker.
      const width = right - left - 0.004;
      if (width < 0.001 || top <= plinth) return;
      put(roundedBox(width, top - plinth, zf - back - 0.002, 0.002), dark(), [(left + right) / 2, (plinth + top) / 2, (zf + back) / 2 - 0.001]);
    };
    if (sink && sink[0] < b && sink[1] > a) {
      const left = Math.max(a, sink[0]), right = Math.min(b, sink[1]);
      body(a, left, h);
      body(left, right, h - bowlDepth);
      body(right, b, h);
    } else body(a, b, h);
    put(roundedBox(w, plinth, 0.016, 0.002), kitchenMaterial({ ...f, color: shade(f.color, 0.55) }), [c, plinth / 2, zf - 0.055], undefined, false);
    // finger groove below the worktop
    if (k.handle === "none") put(roundedBox(w, 0.02, 0.01, 0.002), alu, [c, h - 0.012, zf - 0.012], undefined, false);
  }
  const [y0, y1] = [plinth, h - rail];
  for (const { at: [a, b], kind } of modules(spans, 0.55, fixed)) {
    const [c, w, H] = [(a + b) / 2, b - a, y1 - y0];
    if (kind === "drawers") {
      const parts = [0.4, 0.38, 0.22];
      let y = y0;
      const g = k.handle === "none" ? 0.022 : 0.0;
      parts.forEach((p, i) => {
        const ph = (H - 2 * g) * p;
        shutter(put, k, f, c, y + ph / 2, zf, w, ph, "top");
        y += ph;
        if (g && i < 2) put(roundedBox(w, 0.016, 0.01, 0.002), alu, [c, y + g / 2, zf - 0.008], undefined, false);
        y += g;
      });
    } else {
      const n = w > 0.52 ? 2 : 1;
      for (let i = 0; i < n; i++) shutter(put, k, f, a + (w * (i + 0.5)) / n, (y0 + y1) / 2, zf, w / n, H, n === 1 ? "right" : i ? "left" : "right");
    }
  }
}

/** Boards, jars and a bowl on a free stretch of worktop. */
function still(put: Put, x: number, y: number, z: number, w: number, k: KitchenDesign, kind: number) {
  const wood = libraryMaterial("oak", "#b98a58");
  if (kind === 0) {
    put(roundedBox(0.26, 0.38, 0.018, 0.008), wood, [x - 0.08, y + 0.186, z - 0.2], [-0.16, 0, 0]);
    put(disc(0.13, 0.016), libraryMaterial("walnut", "#74492f"), [x + 0.08, y + 0.13, z - 0.165], [Math.PI / 2 - 0.2, 0, 0]);
    if (w > 0.7) for (const [dx, r, h] of [[0.29, 0.045, 0.17], [0.4, 0.045, 0.13]]) {
      put(lathe([[0, 0], [r, 0], [r, h], [r - 0.006, h + 0.004], [0, h + 0.004]], 32), china(shade(k.lower_finish.color, 1.12)), [x + dx, y, z - 0.17]);
      put(disc(r + 0.002, 0.016), wood, [x + dx, y + h + 0.004, z - 0.17]);
    }
  } else if (kind === 1) {
    put(lathe([[0, 0], [0.05, 0], [0.11, 0.035], [0.135, 0.075], [0.128, 0.075], [0.1, 0.04], [0.045, 0.01], [0, 0.01]], 40), china(), [x, y, z - 0.08]);
    for (const [i, [dx, dz, c]] of ([[0.03, 0.02, "#d9822b"], [-0.045, 0.015, "#e09a3c"], [0, -0.045, "#cf6f26"], [0.0, 0.0, "#dd8d31"]] as [number, number, string][]).entries()) put(new THREE.SphereGeometry(0.037, 24, 16), plain(`fruit|${c}`, { color: c, roughness: 0.5 }), [x + dx, y + (i === 3 ? 0.1 : 0.056), z - 0.08 + dz]);
  } else {
    put(lathe([[0, 0], [0.05, 0], [0.062, 0.1], [0.056, 0.1], [0.046, 0.02], [0, 0.02]], 32), china(shade(k.splash.color, 0.8)), [x, y, z - 0.15]);
    const g = pothos(0.062, 0.4);
    put(g.dark, plain("leafd", { color: "#47702b", roughness: 0.5, side: THREE.DoubleSide }), [x, y + 0.09, z - 0.15]);
    put(g.light, plain("leafl", { color: "#7aa33c", roughness: 0.5, side: THREE.DoubleSide }), [x, y + 0.09, z - 0.15]);
    put(g.stems, plain("leafs", { color: "#8ea04a", roughness: 0.6, side: THREE.DoubleSide }), [x, y + 0.09, z - 0.15]);
  }
}

function counter(put: Put, o: PlacedObject, s: KitchenSetting, w: number, d: number) {
  const { k } = s;
  const top = o.height ?? KITCHEN.top;
  const T = 0.03;
  const stone = kitchenMaterial(k.counter);
  const [z0, zf] = [-d / 2 - 0.018, d / 2 - 0.035];
  // neighbours in this unit's frame
  const near = s.mates.filter((m) => m !== o && m.id !== o.id).map((m) => ({ m, ...local(o, m), square: Math.abs(Math.sin(((m.rotation - o.rotation) * Math.PI) / 180)) > 0.9 }));
  // a run that starts against this one hides part of the fronts
  let shown: Span[] = [[-w / 2, w / 2]];
  let corner = 0;
  const fillers: Span[] = [];
  for (const n of near) {
    if (n.m.item !== "counter" || !n.square) continue;
    const alongZ = [n.z - n.m.width / 2, n.z + n.m.width / 2];
    if (Math.abs(n.x) < w / 2 + 0.05 && alongZ[0] < d / 2 + 0.08 && alongZ[0] > d / 2 - 0.1) {
      const hid: Span = [n.x - n.m.depth / 2 - 0.05, n.x + n.m.depth / 2 + 0.05];
      shown = without(shown, hid);
      fillers.push([Math.max(-w / 2, hid[0]), Math.min(w / 2, hid[1])]);
    }
    // or this one starts against it: its splash reaches round the corner
    if (Math.abs(Math.abs(n.x) - w / 2 - n.m.depth / 2) < 0.1 && Math.abs(n.z) < n.m.width) corner = Math.sign(n.x);
  }
  const ends = (x: number) => near.some((n) => ["fridge", "tall-unit"].includes(n.m.item) && Math.abs(n.x - x) < n.m.width / 2 + 0.06 && Math.abs(n.z) < 0.2) || near.some((n) => n.square && n.m.item === "counter" && Math.abs(n.x - x) < n.m.depth / 2 + 0.06);
  const inside = near.filter((n) => Math.abs(n.x) < w / 2 && Math.abs(n.z) < d / 2);
  const sink = inside.find((n) => n.m.item === "sink");
  const hob = inside.find((n) => n.m.item === "hob");
  const cut: Span | undefined = sink && [sink.x - sink.m.width / 2, sink.x + sink.m.width / 2];
  baseUnits(put, k, shown, [...(hob ? [{ at: [hob.x - 0.45, hob.x + 0.45] as Span, kind: "drawers" }] : []), ...(sink ? [{ at: [sink.x - 0.4, sink.x + 0.4] as Span, kind: "doors" }] : [])], top - T, zf, z0, cut);
  // closed corner where the fronts of two runs meet
  for (const [p, q] of fillers) {
    put(roundedBox(q - p, top - T - 0.128, 0.02, 0.002), kitchenMaterial(k.lower_finish), [(p + q) / 2, 0.1 + (top - T - 0.128) / 2, zf - 0.004]);
    put(roundedBox(q - p, 0.1, 0.016, 0.002), kitchenMaterial({ ...k.lower_finish, color: shade(k.lower_finish.color, 0.55) }), [(p + q) / 2, 0.05, zf - 0.055], undefined, false);
  }
  // finished ends
  for (const side of [-1, 1]) if (!ends((side * w) / 2)) put(roundedBox(0.018, top - T, zf - z0 + 0.018, 0.002), kitchenMaterial(k.lower_finish), [side * (w / 2 - 0.009), (top - T) / 2, (zf + z0) / 2 + 0.009]);
  // worktop, open where the sink is let in
  const [a, b] = [-w / 2 - (ends(-w / 2) ? 0 : 0.012), w / 2 + (ends(w / 2) ? 0 : 0.012)];
  const edge = d / 2;
  const slab = (x0: number, x1: number, za: number, zb: number) => x1 - x0 > 0.01 && zb - za > 0.01 && put(roundedBox(x1 - x0, T, zb - za, 0.003), stone, [(x0 + x1) / 2, top - T / 2, (za + zb) / 2]);
  if (sink) {
    const [sw, sd] = [sink.m.width / 2, sink.m.depth / 2];
    slab(a, sink.x - sw, z0, edge);
    slab(sink.x + sw, b, z0, edge);
    slab(sink.x - sw, sink.x + sw, z0, sink.z - sd);
    slab(sink.x - sw, sink.x + sw, sink.z + sd, edge);
  } else slab(a, b, z0, edge);
  // wall covering up to the wall units, up to the chimney behind the hob, below windows
  const cover = kitchenMaterial(k.splash);
  const wall = -d / 2 - 0.012;
  const hood = near.find((n) => n.m.item === "chimney" && Math.abs(n.x) < w / 2 + 0.3 && Math.abs(n.z) < d / 2 + 0.1);
  const [s0, s1] = [-w / 2 - (corner < 0 ? 0.62 : 0), w / 2 + (corner > 0 ? 0.62 : 0)];
  const cuts = new Set([s0, s1]);
  const holes = s.windows.flatMap((n) => {
    const p = local(o, n);
    return Math.abs(p.z + d / 2 + 0.1) < 0.3 && p.x + n.half > s0 && p.x - n.half < s1 ? [{ a: p.x - n.half - 0.05, b: p.x + n.half + 0.05, sill: n.sill - 0.03, head: n.head }] : [];
  });
  const bare = k.upper === "none";
  const clamp = (v: number) => Math.min(s1, Math.max(s0, v));
  for (const h of holes) cuts.add(clamp(h.a)).add(clamp(h.b));
  if (hood) cuts.add(clamp(hood.x - hood.m.width / 2)).add(clamp(hood.x + hood.m.width / 2));
  const xs = [...cuts].sort((p, q) => p - q);
  for (let i = 1; i < xs.length; i++) {
    const [p, q] = [xs[i - 1], xs[i]];
    const m = (p + q) / 2;
    if (q - p < 0.01) continue;
    const hole = holes.find((h) => m > h.a && m < h.b);
    const up = hood && k.hood !== "hidden" && Math.abs(m - hood.x) < hood.m.width / 2 ? s.top : k.upper === "shelves" || k.upper === "mixed" ? KITCHEN.wallFrom + 0.72 : bare ? top + 0.6 : KITCHEN.wallFrom + 0.02;
    const y1 = hole ? Math.min(up, hole.sill) : up;
    if (y1 - top > 0.02) put(roundedBox(q - p, y1 - top, 0.012, 0.002), cover, [m, (y1 + top) / 2, wall], undefined, false);
  }
  // small things where nothing else stands
  let free: Span[] = shown.map(([p, q]) => [p + 0.15, q - 0.15]);
  for (const n of inside) free = without(free, [n.x - n.m.width / 2 - 0.12, n.x + n.m.width / 2 + 0.12]);
  free = free.filter(([p, q]) => q - p > 0.3).sort((p, q) => q[1] - q[0] - (p[1] - p[0]));
  const start = Math.round(Math.abs(o.x * 7 + o.y * 3)) % 2;
  free.slice(0, 2).forEach(([p, q], i) => still(put, q - p > 0.8 ? p + 0.25 : (p + q) / 2, top, 0, q - p, k, (start + i) % 2 ? 1 : 0));
  if (free[0] && free[0][1] - free[0][0] > 1.3) still(put, free[0][1] - 0.15, top, 0, 1, k, 2);
}

function sinkBowl(put: Put, w: number, d: number, metal: string) {
  const m = steel();
  const [t, h] = [0.012, bowlDepth];
  put(roundedBox(w, t, d, 0.004), m, [0, -h, 0], undefined, false);
  for (const s of [-1, 1]) {
    put(roundedBox(0.019, 0.006, d + 0.014, 0.002), m, [s * (w / 2 - 0.0025), 0, 0], undefined, false);
    put(roundedBox(w - 2 * t, 0.006, 0.019, 0.002), m, [0, 0, s * (d / 2 - 0.0025)], undefined, false);
    put(roundedBox(t, h - 0.004, d, 0.003), m, [s * (w / 2 - t / 2), -h / 2 - 0.004, 0], undefined, false);
    put(roundedBox(w, h - 0.004, t, 0.003), m, [0, -h / 2 - 0.004, s * (d / 2 - t / 2)], undefined, false);
  }
  put(rod(0.05, 0.004), m, [0, -h + t / 2, 0], undefined, false);
  put(rod(0.04, 0.002), iron(), [0, -h + 0.009, 0], undefined, false);
  put(rod(0.028, 0.003), m, [0, -h + 0.01, 0], undefined, false);
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    put(rod(0.004, 0.001), dark(), [0.019 * Math.sin(a), -h + 0.013, 0.019 * Math.cos(a)], undefined, false);
  }
  const tap = libraryMaterial("metal", metal);
  const z = -d / 2 - 0.035;
  put(disc(0.026, 0.012), tap, [0, 0, z]);
  put(tube([[0, 0, z], [0, 0.2, z], [0, 0.3, z + 0.015], [0, 0.345, z + 0.08], [0, 0.32, z + 0.155], [0, 0.25, z + 0.17]], 0.011), tap, [0, 0, 0]);
  put(rod(0.006, 0.075), tap, [0.014, 0.075, z], [0, 0, -1.2]);
}

function hobTop(put: Put, w: number, d: number) {
  put(roundedBox(w, 0.008, d, 0.004), glassBlack(), [0, 0.004, 0]);
  const spots: [number, number, number][] = w > 0.7 ? [[-0.24, -0.1, 0.05], [-0.24, 0.12, 0.038], [0.02, 0, 0.062], [0.26, -0.1, 0.038], [0.26, 0.12, 0.05]].map(([x, z, r]) => [x * (w / 0.75), z, r]) : [[-0.15, -0.09, 0.05], [0.15, -0.09, 0.05], [-0.15, 0.13, 0.038], [0.15, 0.13, 0.038]];
  for (const [x, z, r] of spots) {
    put(lathe([[r, 0], [r * 1.18, 0], [r * 1.15, 0.004], [r, 0.006], [r, 0]], 32), steel(), [x, 0.008, z]);
    put(rod(r * 0.9, 0.005), steel(), [x, 0.026, z]);
    put(lathe([[0, 0], [r, 0], [r, 0.012], [r * 0.8, 0.018], [r * 0.8, 0.024], [0, 0.026]], 32), iron(), [x, 0.008, z]);
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + Math.PI / 4;
      const dx = Math.cos(a) * r, dz = Math.sin(a) * r;
      put(roundedBox(r * 1.1, 0.01, 0.01, 0.002), iron(), [x + dx * 1.25, 0.042, z + dz * 1.25], [0, -a, 0]);
      put(roundedBox(0.012, 0.03, 0.01, 0.002), iron(), [x + dx * 1.65, 0.023, z + dz * 1.65], [0, -a, 0]);
    }
    put(lathe([[r * 1.55, 0], [r * 1.75, 0], [r * 1.75, 0.008], [r * 1.55, 0.008], [r * 1.55, 0]], 32), iron(), [x, 0.034, z]);
  }
  for (let i = 0; i < Math.min(5, spots.length); i++) put(lathe([[0, 0], [0.014, 0], [0.013, 0.016], [0, 0.018]], 20), steel(), [(i - (Math.min(5, spots.length) - 1) / 2) * 0.052, 0.008, d / 2 - 0.035]);
}

function chimney(put: Put, o: PlacedObject, w: number, d: number, h: number, s: KitchenSetting) {
  const { k } = s;
  const lamp = (y: number, z: number) => {
    for (const x of [-w * 0.27, w * 0.27]) put(disc(0.022, 0.003), glowMaterial("#ffe8c8", 6), [x, y - 0.004, z], undefined, false);
  };
  if (k.hood === "hidden") {
    const f = k.upper_finish;
    // its doors end where those of the cabinets beside it end
    const line = KITCHEN.wallFrom + 0.72 - (o.elevation ?? KITCHEN.wallFrom);
    const low = h > line + 0.15 && h > 0.9 ? line : h;
    const rows: [number, number, DesignFinish][] = [[0, low, f]];
    if (h > low) rows.push([low, h, k.loft_finish ?? f]);
    for (const [y0, y1, look] of rows) {
      put(roundedBox(w, y1 - y0, d - FRONT, 0.002), kitchenMaterial(look), [0, (y0 + y1) / 2, -FRONT / 2]);
      for (const x of [-w / 4, w / 4]) shutter(put, k, look, x, (y0 + y1) / 2, d / 2 - FRONT, w / 2, y1 - y0, y0 ? null : x < 0 ? "right" : "left");
    }
    put(roundedBox(w - 0.1, 0.012, d - 0.08, 0.003), steel(), [0, -0.006, 0], undefined, false);
    lamp(-0.012, 0.02);
    return;
  }
  if (k.hood === "box") {
    const m = kitchenMaterial(k.upper_finish);
    put(roundedBox(w, h, d, 0.006), m, [0, h / 2, 0]);
    put(roundedBox(w + 0.012, 0.05, d + 0.012, 0.004), libraryMaterial("metal", k.metal), [0, 0.06, 0]);
    put(roundedBox(w - 0.12, 0.012, d - 0.1, 0.003), steel(), [0, -0.004, 0], undefined, false);
    lamp(-0.008, 0.05);
    return;
  }
  const m = k.appliance === "steel" ? steel() : k.appliance === "black" ? glassBlack() : gloss("#f3f2ef");
  put(roundedBox(w, 0.055, d, 0.006), m, [0, 0.0275, 0]);
  put(roundedBox(w - 0.02, 0.012, 0.004, 0.001), glassBlack(), [0, 0.03, d / 2 + 0.001], undefined, false);
  put(roundedBox(0.32, h - 0.055, 0.27, 0.004), m, [0, 0.055 + (h - 0.055) / 2, -d / 2 + 0.137]);
  for (const x of [-w / 4 + 0.01, w / 4 - 0.01]) put(roundedBox(w / 2 - 0.06, 0.006, d - 0.12, 0.002), plain("mesh", { color: "#8d9092", metalness: 1, roughness: 0.5 }), [x, -0.002, -0.01], undefined, false);
  lamp(0.0, d / 2 - 0.05);
}

/** Light on a wall is paler than the lamp it comes from. */
const soft = (tone: string) => `#${new THREE.Color(tone).lerp(new THREE.Color("#ffffff"), 0.5).getHexString()}`;

/** Light strip under a unit and what it does to the wall and worktop. */
function strip(put: Put, s: KitchenSetting, w: number, d: number, z: number) {
  if (!s.k.glow) return;
  put(roundedBox(w - 0.03, 0.006, 0.012, 0.002), glowMaterial(s.tone, 6), [0, -0.003, z], undefined, false);
  put(sheet(w - 0.01, 0.58), haloMaterial(soft(s.tone), 0.55), [0, -0.29, -d / 2 - 0.003], [0, 0, Math.PI], false);
}

const plate = [[0, 0], [0.06, 0], [0.115, 0.012], [0.115, 0.015], [0.06, 0.005], [0, 0.005]] as [number, number][];
const bowl = [[0, 0], [0.03, 0], [0.062, 0.035], [0.07, 0.062], [0.066, 0.062], [0.056, 0.035], [0.026, 0.005], [0, 0.005]] as [number, number][];
const cup = [[0, 0], [0.028, 0], [0.036, 0.07], [0.033, 0.07], [0.025, 0.004], [0, 0.004]] as [number, number][];
/** Crockery along a shelf. */
function crockery(put: Put, x0: number, x1: number, y: number, z: number, room: number, seed: number, k: KitchenDesign) {
  const tints = ["#f4f1ea", shade(k.lower_finish.color, 1.05), "#e6ddcf", "#f4f1ea"];
  let x = x0 + 0.09;
  for (let i = seed; x < x1 - 0.08; i++) {
    const c = china(tints[i % tints.length]);
    const kind = i % 5;
    if (kind === 0 && x + 0.13 < x1) {
      for (let j = 0; j < 5; j++) put(lathe(plate, 40), c, [x + 0.04, y + j * 0.012, z]);
      x += 0.27;
    } else if (kind === 1) {
      for (let j = 0; j < 3 && 0.09 + j * 0.022 < room; j++) put(lathe(bowl, 32), c, [x, y + j * 0.022, z]);
      x += 0.18;
    } else if (kind === 2) {
      for (let j = 0; j < 3 && x < x1 - 0.05; j++, x += 0.09) put(lathe(cup, 28), c, [x - 0.02, y, z + (j % 2 ? 0.03 : -0.02)]);
      x += 0.05;
    } else if (kind === 3 && room > 0.2) {
      put(lathe([[0, 0], [0.045, 0], [0.066, 0.05], [0.058, 0.11], [0.026, 0.15], [0.03, 0.18], [0.022, 0.18], [0.02, 0.15], [0, 0.14]], 32), china(shade(k.metal, 1.3)), [x, y, z]);
      x += 0.17;
    } else {
      const h = Math.min(0.16, room * 0.6);
      put(lathe([[0, 0], [0.04, 0], [0.04, h], [0, h]], 28), china("#efe6d8"), [x, y, z]);
      put(disc(0.042, 0.014), libraryMaterial("oak", "#b98a58"), [x, y + h, z]);
      x += 0.13;
    }
  }
}

function wallCabinet(put: Put, o: PlacedObject, w: number, d: number, h: number, s: KitchenSetting) {
  const { k } = s;
  const f = k.upper_finish;
  const loft = k.loft_finish ?? f;
  const over = (o.elevation ?? 0) > KITCHEN.wallFrom + 0.2;
  const m = kitchenMaterial(over ? loft : f);
  const glass = k.upper === "glass" && !over && w > 0.5;
  const n = Math.max(1, Math.round(w / 0.45));
  const zf = d / 2 - FRONT;
  // above the usual height a second row of doors reaches the ceiling
  const low = !over && h > 1.0 ? 0.72 : h;
  if (!glass) {
    put(roundedBox(w, low, d - FRONT, 0.002), m, [0, low / 2, -FRONT / 2]);
    if (h > low) put(roundedBox(w, h - low, d - FRONT, 0.002), kitchenMaterial(loft), [0, (h + low) / 2, -FRONT / 2]);
  } else {
    const t = 0.018;
    put(roundedBox(w, h, t, 0.002), libraryMaterial("walnut", "#7a5136"), [0, h / 2, -d / 2 + t / 2]);
    for (const x of [-w / 2 + t / 2, w / 2 - t / 2]) put(roundedBox(t, h, d - FRONT, 0.002), m, [x, h / 2, -FRONT / 2]);
    for (const y of [t / 2, low - t / 2, h - t / 2]) put(roundedBox(w, t, d - FRONT, 0.002), m, [0, y, -FRONT / 2]);
    if (h > low) put(roundedBox(w, h - low, d - FRONT, 0.002), kitchenMaterial(loft), [0, (h + low) / 2, -FRONT / 2]);
    const mid = low * 0.5;
    put(roundedBox(w - 2 * t, 0.012, d - 0.06, 0.002), libraryMaterial("walnut", "#7a5136"), [0, mid, -0.02]);
    for (const y of [low - t - 0.004, mid - 0.01]) put(roundedBox(w - 2 * t - 0.02, 0.005, 0.01, 0.002), glowMaterial(s.tone, 5), [0, y, -d / 2 + 0.04], undefined, false);
    for (const [y, H] of [[low - t, low * 0.45], [mid - 0.006, low * 0.45]]) put(sheet(w - 2 * t, H), haloMaterial(soft(s.tone), 0.55), [0, y - H / 2, -d / 2 + t + 0.002], [0, 0, Math.PI], false);
    crockery(put, -w / 2 + 0.02, w / 2 - 0.02, t, -0.01, mid - 0.03, 0, k);
    crockery(put, -w / 2 + 0.02, w / 2 - 0.02, mid + 0.006, -0.01, low - mid - 0.04, 2, k);
  }
  for (let i = 0; i < n; i++) {
    const [x, dw] = [-w / 2 + (w * (i + 0.5)) / n, w / n];
    const side = n > 1 && i % 2 ? "left" : "right";
    if (glass) {
      const frame = libraryMaterial("metal", k.metal);
      for (const e of [-1, 1]) {
        put(roundedBox(0.018, low - 0.004, FRONT, 0.002), frame, [x + e * (dw / 2 - 0.0105), low / 2, zf + FRONT / 2], undefined, false);
        put(roundedBox(dw - 0.04, 0.018, FRONT, 0.002), frame, [x, low / 2 + e * (low / 2 - 0.011), zf + FRONT / 2], undefined, false);
      }
      put(sheet(dw - 0.03, low - 0.03), clearGlass(), [x, low / 2, zf + FRONT / 2], undefined, false);
    } else shutter(put, k, over ? loft : f, x, low / 2, zf, dw, low, h > 0.4 ? side : null);
    if (h > low) shutter(put, k, loft, x, (h + low) / 2, zf, dw, h - low, null);
  }
  if (!over) strip(put, s, w, d, -d / 2 + 0.07);
}

function wallShelf(put: Put, w: number, d: number, h: number, s: KitchenSetting) {
  const { k } = s;
  // next to cabinets the boards are wood; on their own they take the wall units' finish
  const woody = k.upper === "shelves" ? k.upper_finish : [k.lower_finish, k.tall_finish, k.upper_finish].find((f) => ["walnut", "oak", "teak"].includes(f.material));
  const m = kitchenMaterial(woody ?? { material: "oak", color: "#b08457" });
  const metal = libraryMaterial("metal", k.metal);
  [0.04, h * 0.62].forEach((y, i) => {
    put(roundedBox(w, 0.036, d, 0.004), m, [0, y, 0]);
    for (const x of [-w / 2 + 0.1, w / 2 - 0.1]) put(roundedBox(0.014, 0.05, d * 0.8, 0.003), metal, [x, y - 0.03, -0.02], undefined, false);
    crockery(put, -w / 2, w / 2, y + 0.018, 0, 0.3, i ? 3 : 0, k);
    if (!k.glow) return;
    put(roundedBox(w - 0.03, 0.005, 0.01, 0.002), glowMaterial(s.tone, 6), [0, y - 0.02, -d / 2 + 0.03], undefined, false);
    const H = i ? 0.3 : 0.58;
    put(sheet(w, H), haloMaterial(soft(s.tone), 0.55), [0, y - 0.02 - H / 2, -d / 2 - 0.003], [0, 0, Math.PI], false);
  });
}

function oven(put: Put, y: number, w: number, h: number, z: number, look: KitchenDesign["appliance"]) {
  const body = look === "steel" ? steel() : look === "black" ? iron() : gloss("#f1f0ec");
  put(roundedBox(w, h, 0.02, 0.004), body, [0, y + h / 2, z + 0.01]);
  put(roundedBox(w - 0.03, h - 0.13, 0.006, 0.003), glassBlack(), [0, y + (h - 0.13) / 2 + 0.015, z + 0.022], undefined, false);
  put(roundedBox(w - 0.03, 0.085, 0.006, 0.002), glassBlack(), [0, y + h - 0.057, z + 0.022], undefined, false);
  put(roundedBox(0.09, 0.022, 0.002, 0.001), glowMaterial("#bfe3ff", 0.9), [0, y + h - 0.057, z + 0.026], undefined, false);
  put(roundedBox(w - 0.1, 0.016, 0.014, 0.005), look === "black" ? steel() : body, [0, y + h - 0.135, z + 0.055]);
  for (const x of [-w / 2 + 0.08, w / 2 - 0.08]) put(roundedBox(0.012, 0.012, 0.04, 0.003), body, [x, y + h - 0.135, z + 0.036], undefined, false);
}

function tallUnit(put: Put, w: number, d: number, h: number, k: KitchenDesign) {
  const f = k.tall_finish;
  const zf = d / 2 - 0.035;
  put(roundedBox(w, h - 0.1, zf + d / 2, 0.002), kitchenMaterial(f), [0, 0.1 + (h - 0.1) / 2, (zf - d / 2) / 2]);
  put(roundedBox(w, 0.1, 0.016, 0.002), kitchenMaterial({ ...f, color: shade(f.color, 0.55) }), [0, 0.05, zf - 0.05], undefined, false);
  shutter(put, k, f, 0, 0.28, zf, w, 0.35, "top");
  shutter(put, k, f, 0, 0.62, zf, w, 0.31, "top");
  oven(put, 0.79, w - 0.01, 0.59, zf, k.appliance);
  oven(put, 1.39, w - 0.01, 0.38, zf, k.appliance);
  if (h - 1.79 > 0.12) shutter(put, k, f, 0, (1.79 + h) / 2, zf, w, h - 1.79, h - 1.79 > 0.3 ? "bottom" : null);
}

function fridge(put: Put, w: number, d: number, h: number, k: KitchenDesign) {
  const m = k.appliance === "steel" ? plain("fridge", { color: "#a9acae", metalness: 0.85, roughness: 0.38 }) : k.appliance === "black" ? plain("fridgeb", { color: "#232527", metalness: 0.5, roughness: 0.35 }) : gloss("#f3f2ef");
  put(roundedBox(w, h - 0.03, d - 0.07, 0.006), iron(), [0, 0.03 + (h - 0.03) / 2, -0.035]);
  const split = h * 0.36;
  for (const [y0, y1] of [[0.04, split], [split + 0.008, h]]) {
    put(roundedBox(w - 0.004, y1 - y0, 0.06, 0.008), m, [0, (y0 + y1) / 2, d / 2 - 0.03]);
    const L = Math.min(0.5, (y1 - y0) * 0.55);
    put(roundedBox(0.016, L, 0.018, 0.005), steel(), [-w / 2 + 0.05, y0 > 0.1 ? y0 + 0.06 + L / 2 : y1 - 0.06 - L / 2, d / 2 + 0.03]);
  }
}

function island(put: Put, o: PlacedObject, w: number, d: number, h: number, s: KitchenSetting) {
  const { k } = s;
  const T = 0.04;
  const stone = kitchenMaterial(k.counter);
  const seat = s.mates.some((m) => m.item === "bar-stool") ? 0.26 : 0.03;
  put(roundedBox(w, T, d, 0.004), stone, [0, h - T / 2, 0]);
  // the slab runs down to the floor at both ends
  for (const x of [-1, 1]) put(roundedBox(T, h - T, d, 0.004), stone, [x * (w / 2 - T / 2), (h - T) / 2, 0]);
  const [z0, zf] = [-d / 2 + seat, d / 2 - 0.035];
  baseUnits(put, k, [[-w / 2 + T, w / 2 - T]], [], h - T, zf, z0);
  // ribbed back towards the stools
  const n = Math.round((w - 2 * T) / 0.03);
  const p = (w - 2 * T) / n;
  const back = kitchenMaterial(k.lower_finish);
  put(roundedBox(w - 2 * T, h - T, 0.012, 0.002), back, [0, (h - T) / 2, z0]);
  for (let i = 0; i < n; i++) put(roundedBox(p * 0.78, h - T, 0.012, 0.0055), back, [-w / 2 + T + p * (i + 0.5), (h - T) / 2, z0 - 0.009], undefined, false);
  still(put, w * 0.22, h, 0.08, 1, k, 1);
  if (!s.pendants) return;
  const metal = libraryMaterial("metal", k.metal);
  const count = w > 1.7 ? 3 : 2;
  for (let i = 0; i < count; i++) {
    const x = (i + 0.5 - count / 2) * (w / count) * 0.92;
    put(rod(0.0025, s.top - 1.95), iron(), [x, 1.94, 0], undefined, false);
    put(disc(0.05, 0.02), metal, [x, s.top - 0.022, 0], undefined, false);
    put(lathe([[0.012, 0.24], [0.03, 0.235], [0.05, 0.2], [0.12, 0.04], [0.135, 0], [0.131, 0], [0.115, 0.04], [0.046, 0.194], [0, 0.225]], 48), metal, [x, 1.72, 0], undefined, false);
    put(new THREE.SphereGeometry(0.045, 24, 16), glowMaterial("#ffe2b8", 7), [x, 1.77, 0], undefined, false);
    put(sheet(0.9, 0.9), poolMaterial(s.tone, 0.35), [x, h + 0.002, 0], [-Math.PI / 2, 0, 0], false);
  }
}

function stool(put: Put, w: number, h: number, k: KitchenDesign) {
  const metal = libraryMaterial("metal", k.metal);
  const cloth = libraryMaterial("leather", "#8a5a3a");
  const y = 0.66;
  const R = w / 2 - 0.015;
  put(lathe([[0, 0], [R - 0.02, 0], [R, 0.02], [R, 0.045], [R - 0.025, 0.066], [0, 0.07]], 48), cloth, [0, y - 0.05, 0]);
  // a low curved back
  const arc: [number, number, number][] = Array.from({ length: 9 }, (_, i) => {
    const a = Math.PI + (i / 8) * Math.PI;
    return [Math.cos(a) * R, 0, Math.sin(a) * R];
  });
  put(tube(arc, 0.026), cloth, [0, h - 0.05, 0]);
  for (const a of [Math.PI * 1.12, Math.PI * 1.5, Math.PI * 1.88]) put(rod(0.007, h - y - 0.02), metal, [Math.cos(a) * R, y - 0.03, Math.sin(a) * R]);
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) put(rod(0.01, y - 0.03), metal, [x * 0.165, 0, z * 0.165], [z * -0.075, 0, x * 0.075]);
  const f = 0.142;
  put(tube([[-f, 0, -f], [f, 0, -f], [f, 0, f], [-f, 0, f]], 0.007, true), metal, [0, 0.24, 0]);
}

/** Draws a kitchen unit; false when the item is not one. */
export function kitchenUnit(put: Put, o: PlacedObject, s: KitchenSetting): boolean {
  const { width: w, depth: d } = o;
  const h = o.height ?? 0.86;
  switch (o.item) {
    case "counter":
      counter(put, o, s, w, d);
      return true;
    case "island":
      island(put, o, w, d, h, s);
      return true;
    case "sink":
      sinkBowl(put, w, d, s.k.metal);
      return true;
    case "hob":
      hobTop(put, w, d);
      return true;
    case "chimney":
      chimney(put, o, w, d, h, s);
      return true;
    case "wall-cabinet":
      wallCabinet(put, o, w, d, h, s);
      return true;
    case "wall-shelf":
      wallShelf(put, w, d, h, s);
      return true;
    case "tall-unit":
      tallUnit(put, w, d, h, s.k);
      return true;
    case "fridge":
      fridge(put, w, d, h, s.k);
      return true;
    case "bar-stool":
      stool(put, w, h, s.k);
      return true;
    default:
      return false;
  }
}
