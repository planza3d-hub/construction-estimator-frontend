// Geometry of a room design: wall coverings that follow the real walls and
// their openings, false ceiling, stone slabs on the floor and curtains.
import * as THREE from "three";
import type { FloorPlan, Point, Room, RoomDesign } from "@/lib/types";
import { dist, pointInPolygon, signedArea, wallLength } from "@/lib/geometry";
import { CEILING_WOOD, styleOf } from "@/lib/design/room-design";
import { glowMaterial, libraryMaterial } from "./library";
import { placeMatrix, type MeshPart } from "./merge";
import type { Box, Heights } from "./model";
import { palmMural } from "./pictures";
import { blend, nightAt, pleatedSheet, roundedBox } from "./realism";

/** Colour of the room's lamps; paler than the hidden strips, as the eye sees it. */
/** What the lamps throw into the room, as a camera set for indoor light sees it: whites stay white. */
export const LAMP = { warm: "#ffeddb", neutral: "#fff8f1", cool: "#f6f8ff" } as const;
export const TONE = { warm: "#ffd6a0", neutral: "#ffe9cf", cool: "#f3f4ff" } as const;

/** Part of a wall face that looks into the room. `u` runs along it, `n` into the room. */
export interface Run {
  a: Point;
  u: Point;
  n: Point;
  L: number;
  z0: number;
  z1: number;
}

const STEP = 0.025;

/** The faces of walls and columns that look into `room`, openings left out. */
export function roomFaces(pieces: Box[], room: Room, top: number): Run[] {
  const out: Run[] = [];
  const face = (cx: number, cy: number, angle: number, length: number, depth: number, side: number, z0: number, z1: number) => {
    const u = { x: Math.cos(angle), y: Math.sin(angle) };
    const n = { x: -u.y * side, y: u.x * side };
    const at = (t: number) => ({ x: cx + n.x * (depth / 2) + u.x * t, y: cy + n.y * (depth / 2) + u.y * t });
    const steps = Math.max(1, Math.round(length / STEP));
    const inside = (k: number) => {
      const p = at(-length / 2 + ((k + 0.5) * length) / steps);
      return pointInPolygon({ x: p.x + n.x * 0.06, y: p.y + n.y * 0.06 }, room.polygon);
    };
    let from = -1;
    for (let k = 0; k <= steps; k++) {
      const on = k < steps && inside(k);
      if (on && from < 0) from = k;
      if (on || from < 0) continue;
      // reach into the crossing wall, so no gap shows in the corner
      const t0 = Math.max(-length / 2, -length / 2 + (from * length) / steps - STEP);
      const t1 = Math.min(length / 2, -length / 2 + (k * length) / steps + STEP);
      from = -1;
      if (t1 - t0 > 0.03) out.push({ a: at(t0), u, n, L: t1 - t0, z0, z1 });
    }
  };
  for (const b of pieces) {
    if (b.part !== "wall" && b.part !== "sill" && b.part !== "lintel" && b.part !== "column") continue;
    const z1 = Math.min(b.z1, top);
    if (z1 - b.z0 < 0.01) continue;
    for (const s of [-1, 1]) {
      face(b.cx, b.cy, b.angle, b.length, b.depth, s, b.z0, z1);
      if (b.part === "column") face(b.cx, b.cy, b.angle + Math.PI / 2, b.depth, b.length, s, b.z0, z1);
    }
  }
  return out;
}

export interface Feature {
  n: Point;
  /** Middle of the slab: where the television or sofa stands. */
  mid: Point;
  half: number;
}

/** Which wall is the feature wall: the one behind the television, sofa or bed. */
export function featureOf(plan: FloorPlan, room: Room, design: RoomDesign): Feature | null {
  const place = design.feature.place;
  if (place === "none") return null;
  const start = place === "tv" ? "tv-unit" : place;
  const o = (plan.objects ?? []).find((x) => x.item.startsWith(start) && pointInPolygon(x, room.polygon));
  if (!o) return null;
  const a = (o.rotation * Math.PI) / 180;
  const n = { x: Math.sin(a), y: -Math.cos(a) };
  return { n, mid: { x: o.x - n.x * (o.depth / 2), y: o.y - n.y * (o.depth / 2) }, half: Math.max(1, o.width / 2 + 0.22) };
}

/** The round-cornered niche behind the television (same sizes in crates/takeoff/src/interiors.rs). */
const NICHE = { deep: 0.07, above: 0.26, round: 0.42, side: 0.12 } as const;

/** From where to where the niche runs on this wall face; null when it does not fit. */
function niche(r: Run, f: Feature): [number, number] | null {
  if (r.z1 - r.z0 < 1.8) return null;
  const c = (f.mid.x - r.a.x) * r.u.x + (f.mid.y - r.a.y) * r.u.y;
  const t: [number, number] = [Math.max(NICHE.side, c - f.half - 0.1), Math.min(r.L - NICHE.side, c + f.half + 0.1)];
  return t[1] - t[0] < 1.2 ? null : t;
}

const onFeature = (r: Run, f: Feature) => r.n.x * f.n.x + r.n.y * f.n.y > 0.99 && Math.abs((r.a.x - f.mid.x) * f.n.x + (r.a.y - f.mid.y) * f.n.y) < 0.3;

const box1 = new THREE.BoxGeometry(1, 1, 1);
const sheet1 = new THREE.PlaneGeometry(1, 1);
/** Half-round rib, flat side to the wall. */
const rib = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true, -Math.PI / 2, Math.PI);

const dark = (c: string, k: number) => `#${new THREE.Color(c).multiplyScalar(k).getHexString()}`;

/** Soft light on a surface next to a hidden strip: bright at v = 0, gone at v = 1. */
export function haloMaterial(tone: string, strength: number): THREE.MeshBasicMaterial {
  const key = `${tone}|${strength}`;
  let m = halos.get(key);
  if (!m) {
    const c = document.createElement("canvas");
    c.width = 4;
    c.height = 128;
    const g = c.getContext("2d")!;
    for (let y = 0; y < 128; y++) {
      const v = 1 - y / 127;
      const k = Math.round(255 * Math.pow(Math.max(0, 1 - v), 2.4));
      g.fillStyle = `rgb(${k},${k},${k})`;
      g.fillRect(0, y, 4, 1);
    }
    const t = new THREE.CanvasTexture(c);
    m = new THREE.MeshBasicMaterial({ color: new THREE.Color(tone).multiplyScalar(strength), map: t, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    halos.set(key, m);
  }
  return m;
}
const halos = new Map<string, THREE.MeshBasicMaterial>();

/** Round pool of light around a small lamp, fading out on all sides. */
export function poolMaterial(tone: string, strength: number): THREE.MeshBasicMaterial {
  const key = `pool|${tone}|${strength}`;
  let m = halos.get(key);
  if (!m) {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d")!;
    const f = g.createRadialGradient(64, 64, 0, 64, 64, 63);
    for (let i = 0; i <= 10; i++) f.addColorStop(i / 10, `rgb(${Array(3).fill(Math.round(255 * (1 - i / 10) ** 2.2)).join()})`);
    g.fillStyle = f;
    g.fillRect(0, 0, 128, 128);
    m = new THREE.MeshBasicMaterial({ color: new THREE.Color(tone).multiplyScalar(strength), map: new THREE.CanvasTexture(c), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });
    halos.set(key, m);
  }
  return m;
}

/** Quad from two edges (a0→a1 bright, b0→b1 dark), in world coordinates. */
export function haloQuad(a0: THREE.Vector3, a1: THREE.Vector3, b0: THREE.Vector3, b1: THREE.Vector3): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([a0, a1, b1, a0, b1, b0].flatMap((p) => [p.x, p.y, p.z])), 3));
  g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1]), 2));
  // without normals the soft shadows take the quad for a dark hole
  g.computeVertexNormals();
  return g;
}

export interface Surfaces {
  parts: MeshPart[];
  halos: THREE.BufferGeometry[];
}

/** Paint, panelling and slabs on the walls of one room. */
export function wallSurfaces(runs: Run[], design: RoomDesign, feature: Feature | null): Surfaces {
  const parts: MeshPart[] = [];
  const glows: THREE.BufferGeometry[] = [];
  const base = libraryMaterial(design.wall.material, design.wall.color);
  const f = design.feature;
  const cover = libraryMaterial(f.material, f.color);
  /** A piece on a run: from `t0` to `t1`, standing `off` to `off + thick` from the wall. */
  const put = (r: Run, t0: number, t1: number, z0: number, z1: number, off: number, thick: number, m: THREE.Material, geometry: THREE.BufferGeometry | null = null) => {
    const L = t1 - t0;
    if (L < 0.002 || z1 - z0 < 0.002) return;
    const t = (t0 + t1) / 2;
    const k = off + thick / 2;
    const p = { x: r.a.x + r.u.x * t + r.n.x * k, y: r.a.y + r.u.y * t + r.n.y * k };
    // local x along the wall, z out of it
    const turn = Math.atan2(r.n.x, -r.n.y);
    parts.push({
      geometry: geometry ?? box1,
      material: m,
      cast: thick > 0.01,
      matrix: placeMatrix([p.x, (z0 + z1) / 2, -p.y], [0, turn, 0], geometry ? [1, 1, 1] : [L, z1 - z0, thick]),
    });
  };
  const ribs = (r: Run, t0: number, t1: number, z0: number, z1: number) => {
    put(r, t0, t1, z0, z1, 0, 0.012, libraryMaterial(f.material, dark(f.color, 0.55)));
    const n = Math.max(1, Math.round((t1 - t0) / 0.042));
    const pitch = (t1 - t0) / n;
    const turn = Math.atan2(r.n.x, -r.n.y);
    for (let i = 0; i < n; i++) {
      const t = t0 + pitch * (i + 0.5);
      parts.push({ geometry: rib, material: cover, cast: false, matrix: placeMatrix([r.a.x + r.u.x * t + r.n.x * 0.012, (z0 + z1) / 2, -(r.a.y + r.u.y * t + r.n.y * 0.012)], [0, turn, 0], [pitch * 0.42, z1 - z0, 0.02]) });
    }
  };
  const boards = (r: Run, t0: number, t1: number, z0: number, z1: number) => {
    put(r, t0, t1, z0, z1, 0, 0.012, libraryMaterial(f.material, dark(f.color, 0.4)));
    const n = Math.max(1, Math.round((t1 - t0) / 0.6));
    const w = (t1 - t0) / n;
    for (let i = 0; i < n; i++) put(r, t0 + w * i + 0.003, t0 + w * (i + 1) - 0.003, z0, z1, 0.012, 0.018, cover, roundedBox(w - 0.006, z1 - z0, 0.018, 0.002));
  };
  const moulding = (r: Run, t0: number, t1: number, z0: number, z1: number) => {
    put(r, t0, t1, z0, z1, 0, 0.004, cover);
    if (z1 - z0 < 1.6 || t1 - t0 < 0.45) return;
    const rail = z0 + 0.86;
    put(r, t0, t1, rail, rail + 0.045, 0.004, 0.024, cover, roundedBox(t1 - t0, 0.045, 0.024, 0.01));
    const n = Math.max(1, Math.round((t1 - t0) / 0.95));
    const w = (t1 - t0) / n;
    for (let i = 0; i < n; i++)
      for (const [b, t] of [[z0 + 0.2, rail - 0.08], [rail + 0.13, z1 - 0.32]]) {
        const [p, q] = [t0 + w * i + 0.07, t0 + w * (i + 1) - 0.07];
        const e = 0.026;
        for (const [c0, c1, d0, d1] of [[p, q, b, b + e], [p, q, t - e, t], [p, p + e, b + e, t - e], [q - e, q, b + e, t - e]]) put(r, c0, c1, d0, d1, 0.004, 0.016, cover, roundedBox(c1 - c0, d1 - d0, 0.016, 0.006));
      }
  };
  /** A painted wall in a wood frame, light falling on it from behind the frame. */
  const mural = (r: Run, t0: number, t1: number, z0: number, z1: number) => {
    put(r, t0, t1, z0, z1, 0, 0.004, libraryMaterial("paint", f.color));
    if (t1 - t0 < 1.2 || z1 - z0 < 1.8) return;
    const frame = libraryMaterial("walnut", "#5b3b27");
    const e = 0.07;
    put(r, t0, t0 + e, z0, z1, 0.004, 0.05, frame);
    put(r, t1 - e, t1, z0, z1, 0.004, 0.05, frame);
    put(r, t0 + e, t1 - e, z1 - e, z1, 0.004, 0.05, frame);
    const v = (t: number, z: number, k: number) => new THREE.Vector3(r.a.x + r.u.x * t + r.n.x * k, z, -(r.a.y + r.u.y * t + r.n.y * k));
    const [a, b, h] = [t0 + e, t1 - e, z1 - e];
    const turn = Math.atan2(r.n.x, -r.n.y);
    const mid = v((a + b) / 2, (z0 + h) / 2, 0.007);
    parts.push({ geometry: sheet1, material: palmMural(f.color, (b - a) / (h - z0)), cast: false, matrix: placeMatrix([mid.x, mid.y, mid.z], [0, turn, 0], [b - a, h - z0, 1]) });
    if (!f.glow) return;
    const glow = glowMaterial(TONE[design.light.tone], 4);
    put(r, a, b, h - 0.012, h - 0.002, 0.012, 0.014, glow);
    put(r, a + 0.002, a + 0.012, z0 + 0.02, h, 0.012, 0.014, glow);
    put(r, b - 0.012, b - 0.002, z0 + 0.02, h, 0.012, 0.014, glow);
    const k = 0.012;
    glows.push(haloQuad(v(a, h, k), v(b, h, k), v(a, h - 0.5, k), v(b, h - 0.5, k)), haloQuad(v(a, z0, k), v(a, h, k), v(a + 0.4, z0, k), v(a + 0.4, h, k)), haloQuad(v(b, z0, k), v(b, h, k), v(b - 0.4, z0, k), v(b - 0.4, h, k)));
  };
  /** The wall built out by 7 cm around a niche with round upper corners; the covering lies in the niche. */
  const arch = (r: Run, t0: number, t1: number) => {
    const around = libraryMaterial(design.wall.material, design.wall.color);
    const h = r.z1 - r.z0;
    const t = niche(r, feature!);
    if (!t || t[0] < t0 || t[1] > t1) {
      put(r, t0, t1, r.z0, r.z1, 0, NICHE.deep, around);
      return;
    }
    const L = t1 - t0;
    // seen from the room, the run may go from right to left
    const back = r.n.x * r.u.y - r.n.y * r.u.x < 0;
    const [a, b] = back ? [t1 - t[1], t1 - t[0]] : [t[0] - t0, t[1] - t0];
    const [top, R] = [h - NICHE.above, Math.min(NICHE.round, (t[1] - t[0]) / 3)];
    const face = new THREE.Shape();
    face.moveTo(0, 0);
    face.lineTo(a, 0);
    face.lineTo(a, top - R);
    face.absarc(a + R, top - R, R, Math.PI, Math.PI / 2, true);
    face.lineTo(b - R, top);
    face.absarc(b - R, top - R, R, Math.PI / 2, 0, true);
    face.lineTo(b, 0);
    face.lineTo(L, 0);
    face.lineTo(L, h);
    face.lineTo(0, h);
    face.closePath();
    const g = new THREE.ExtrudeGeometry(face, { depth: NICHE.deep, bevelEnabled: false, curveSegments: 28 });
    g.translate(-L / 2, -h / 2, -NICHE.deep / 2);
    put(r, t0, t1, r.z0, r.z1, 0, NICHE.deep, around, g);
    put(r, t[0], t[1], r.z0, r.z0 + top, 0, 0.006, cover);
  };
  const dress = (r: Run, t0: number, t1: number) => {
    if (t1 - t0 < 0.02) return;
    if (f.style === "fluted") ribs(r, t0, t1, r.z0, r.z1);
    else if (f.style === "panels") boards(r, t0, t1, r.z0, r.z1);
    else if (f.style === "moulding") moulding(r, t0, t1, r.z0, r.z1);
    else if (f.style === "mural") mural(r, t0, t1, r.z0, r.z1);
    else if (f.style === "arch") arch(r, t0, t1);
    else put(r, t0, t1, r.z0, r.z1, 0, 0.006, cover);
  };
  if (f.style === "arch" && feature) {
    // wood skirting around the room, as the television unit
    const unit = design.furniture.find((x) => x.item === "tv-unit" && ["walnut", "oak", "teak"].includes(x.material));
    const wood = libraryMaterial(unit?.material ?? "walnut", unit?.color ?? "#7a4e31");
    for (const r of runs) {
      if (r.z0 > 0.02 || r.z1 < 0.3) continue;
      const on = onFeature(r, feature);
      const t = on ? niche(r, feature) : null;
      const off = on ? NICHE.deep : 0.012;
      for (const [a, b] of t ? [[0, t[0]], [t[1], r.L]] : [[0, r.L]]) put(r, a, b, r.z0, r.z0 + 0.1, off, 0.014, wood);
      if (t) put(r, t[0], t[1], r.z0, r.z0 + 0.1, 0.006, 0.014, wood);
    }
  }
  for (const r of runs) {
    if (!feature || !onFeature(r, feature)) {
      put(r, 0, r.L, r.z0, r.z1, 0, 0.004, base);
      continue;
    }
    const c = (feature.mid.x - r.a.x) * r.u.x + (feature.mid.y - r.a.y) * r.u.y;
    const full = r.z1 - r.z0 > 1.8;
    // a slab needs some panelling left on both sides to read as one
    const half = Math.min(feature.half, r.L * 0.34);
    const [s0, s1] = [Math.max(0, c - half), Math.min(r.L, c + half)];
    if (!f.centre || f.style === "arch" || !full || s1 - s0 < 0.9) {
      dress(r, 0, r.L);
      continue;
    }
    dress(r, 0, s0);
    dress(r, s1, r.L);
    put(r, s0, s1, r.z0, r.z1, 0.008, 0.052, libraryMaterial(f.centre.material, f.centre.color, { polish: true }));
    if (!f.glow) continue;
    const tone = TONE[design.light.tone];
    for (const [edge, side] of [[s0, -1], [s1, 1]]) {
      const room = side < 0 ? s0 : r.L - s1;
      if (room < 0.1) continue;
      put(r, Math.min(edge, edge + side * 0.012), Math.max(edge, edge + side * 0.012), r.z0 + 0.02, r.z1 - 0.02, 0.026, 0.016, glowMaterial(tone, 4));
      const v = (t: number, z: number) => new THREE.Vector3(r.a.x + r.u.x * t + r.n.x * 0.035, z, -(r.a.y + r.u.y * t + r.n.y * 0.035));
      const far = edge + side * Math.min(room, 0.42);
      glows.push(haloQuad(v(edge, r.z0), v(edge, r.z1), v(far, r.z0), v(far, r.z1)));
    }
  }
  return { parts, halos: glows };
}

// ---------------------------------------------------------------- ceiling

/** Polygon without points in the middle of straight edges, anticlockwise. */
function corners(poly: Point[]): Point[] {
  const p = signedArea(poly) < 0 ? [...poly].reverse() : poly;
  return p.filter((b, i) => {
    const a = p[(i + p.length - 1) % p.length];
    const c = p[(i + 1) % p.length];
    const l = dist(a, b) * dist(b, c);
    return l > 1e-9 && Math.abs((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x)) / l > 0.02;
  });
}

/** The polygon moved inwards by `d`, or null where it would fold over itself. */
export function inset(poly: Point[], d: number): Point[] | null {
  const p = corners(poly);
  if (p.length < 3) return null;
  const e = p.map((a, i) => {
    const b = p[(i + 1) % p.length];
    const L = dist(a, b);
    const u = { x: (b.x - a.x) / L, y: (b.y - a.y) / L };
    return { a: { x: a.x - u.y * d, y: a.y + u.x * d }, u };
  });
  const out = e.map((f, i) => {
    const g = e[(i + e.length - 1) % e.length];
    const k = g.u.x * f.u.y - g.u.y * f.u.x;
    const t = ((f.a.x - g.a.x) * f.u.y - (f.a.y - g.a.y) * f.u.x) / k;
    return { x: g.a.x + g.u.x * t, y: g.a.y + g.u.y * t };
  });
  const ok = out.every((q, i) => {
    const r = out[(i + 1) % out.length];
    return Number.isFinite(q.x) && pointInPolygon(q, p) && (r.x - q.x) * e[i].u.x + (r.y - q.y) * e[i].u.y > 0.5;
  });
  return ok ? out : null;
}

/** The polygon with round corners; every corner gives the same number of points. */
function rounded(poly: Point[], r: number): Point[] {
  return poly.flatMap((b, i) => {
    const a = poly[(i + poly.length - 1) % poly.length];
    const c = poly[(i + 1) % poly.length];
    const [la, lc] = [dist(a, b), dist(b, c)];
    const k = Math.min(r, la * 0.45, lc * 0.45);
    const p = { x: b.x + ((a.x - b.x) / la) * k, y: b.y + ((a.y - b.y) / la) * k };
    const q = { x: b.x + ((c.x - b.x) / lc) * k, y: b.y + ((c.y - b.y) / lc) * k };
    return Array.from({ length: 10 }, (_, j) => {
      const t = j / 9;
      const [e, m, n] = [(1 - t) ** 2, 2 * t * (1 - t), t * t];
      // between a parabola and the corner: close to a quarter circle
      return { x: e * p.x + m * b.x + n * q.x, y: e * p.y + m * b.y + n * q.y };
    });
  });
}

export interface CeilingPlan {
  /** Inner edge before its corners were rounded. */
  square: Point[] | null;
  /** Thin light lines in the border, from a to b. */
  lines: [Point, Point][];
  /** Inner edge of the dropped border. */
  inner: Point[] | null;
  /** Back of the light slot, hidden above the border. */
  outer: Point[] | null;
  /** Height of the underside of the border, or of the plain ceiling. */
  low: number;
  spots: Point[];
}

const DROP = 0.17;
/** How far a floating board hangs below the slab. */
const BOARD = 0.14;

const bounds = (p: Point[]) => ({ x0: Math.min(...p.map((q) => q.x)), x1: Math.max(...p.map((q) => q.x)), y0: Math.min(...p.map((q) => q.y)), y1: Math.max(...p.map((q) => q.y)) });

function spotsAlong(line: Point[] | null): Point[] {
  return (line ?? []).flatMap((a, i) => {
    const b = line![(i + 1) % line!.length];
    const n = Math.max(1, Math.round(dist(a, b) / 1.15));
    return Array.from({ length: n }, (_, k) => {
      const t = (k + 0.5) / n;
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    });
  });
}

/** Pieces inside the polygon of the line at height `s` across it; `along` = the line runs in x. */
function chords(poly: Point[], along: boolean, s: number): [Point, Point][] {
  const cut = poly
    .flatMap((a, i) => {
      const b = poly[(i + 1) % poly.length];
      const [sa, sb, ta, tb] = along ? [a.y, b.y, a.x, b.x] : [a.x, b.x, a.y, b.y];
      return sa > s !== sb > s ? [ta + ((s - sa) / (sb - sa)) * (tb - ta)] : [];
    })
    .sort((a, b) => a - b);
  const at = (t: number) => (along ? { x: t, y: s } : { x: s, y: t });
  return cut.flatMap((t, i): [Point, Point][] => (i % 2 === 0 && cut[i + 1] - t > 0.05 ? [[at(t), at(cut[i + 1])]] : []));
}

/** Bars across the polygon, evenly spaced, about `pitch` apart. */
function bars(poly: Point[], along: boolean, pitch: number, ends = false): [Point, Point][] {
  const b = bounds(poly);
  const [s0, s1] = along ? [b.y0, b.y1] : [b.x0, b.x1];
  const n = Math.max(1, Math.round((s1 - s0) / pitch));
  return Array.from({ length: ends ? n : n - 1 }, (_, k) => s0 + ((s1 - s0) * (ends ? k + 0.5 : k + 1)) / n).flatMap((s) => chords(poly, along, s));
}

export function ceilingPlan(room: Room, design: RoomDesign, top: number): CeilingPlan {
  let inner: Point[] | null = null;
  let width = 0.55;
  const style = design.ceiling.style;
  const box = bounds(room.polygon);
  if (style === "lines") {
    // three long lines along the room, each shifted against the next
    const along = box.x1 - box.x0 >= box.y1 - box.y0;
    const [L, W] = along ? [box.x1 - box.x0, box.y1 - box.y0] : [box.y1 - box.y0, box.x1 - box.x0];
    const at = (t: number, s: number) => (along ? { x: box.x0 + t * L, y: box.y0 + s * W } : { x: box.x0 + s * W, y: box.y0 + t * L });
    const lines = ([[0.1, 0.7, 0.25], [0.3, 0.9, 0.5], [0.1, 0.7, 0.75]] as const).map(([a, b, s]): [Point, Point] => [at(a, s), at(b, s)]);
    return { square: null, inner: null, outer: null, low: top - 0.1, spots: design.ceiling.spots ? spotsAlong(inset(room.polygon, 0.55)) : [], lines };
  }
  if (style !== "plain" && style !== "beams") for (const d of [0.55, 0.45, 0.35]) if (!inner) [inner, width] = [inset(room.polygon, d), d];
  // a floating board carries its lamps itself
  const line = design.ceiling.spots ? inset(room.polygon, inner ? (style === "panel" ? width + 0.35 : width / 2) : 0.55) : null;
  const spots = spotsAlong(line);
  const round = design.ceiling.style === "round" && !!inner;
  const outer = inner && inset(room.polygon, width - 0.12);
  const lines: [Point, Point][] = [];
  if (round && line) {
    // lamps in the corners, lines of light between them
    spots.splice(0, spots.length, ...line);
    line.forEach((a, i) => {
      const b = line[(i + 1) % line.length];
      if (dist(a, b) < 1.2) return;
      const at = (t: number) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      const e = 0.3 / dist(a, b);
      lines.push([at(e), at(1 - e)]);
    });
  }
  return { square: inner, inner: round ? rounded(inner!, 0.6) : inner, outer: round && outer ? rounded(outer, 0.7) : outer, low: inner && style !== "panel" ? top - DROP : top, spots, lines };
}

const downward = (shape: THREE.Shape) => {
  const g = new THREE.ShapeGeometry(shape);
  // plan (x, y) seen from below
  g.rotateX(-Math.PI / 2);
  const idx = g.index!;
  for (let i = 0; i < idx.count; i += 3) {
    const [a, b] = [idx.getX(i), idx.getX(i + 1)];
    idx.setX(i, b);
    idx.setX(i + 1, a);
  }
  const n = g.getAttribute("normal") as THREE.BufferAttribute;
  for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, -1, 0);
  return g;
};
const shapeOf = (p: Point[]) => new THREE.Shape(p.map((q) => new THREE.Vector2(q.x, q.y)));

const spotRim = new THREE.CylinderGeometry(0.045, 0.045, 0.006, 28);
const spotEye = new THREE.CylinderGeometry(0.032, 0.032, 0.008, 24);
const coveReflectors = new Map<string, THREE.MeshStandardMaterial>();

// The path tracer already bounces light off the lining. Only the live
// renderer needs an approximation of the light caught behind the cove lip.
function coveLining(tone: string) {
  let mat = coveReflectors.get(tone);
  if (!mat) {
    mat = new THREE.MeshStandardMaterial({ color: "#f4efe7", roughness: 0.94, emissive: tone,
      emissiveIntensity: 1.45, userData: { reflectedGlow: true } });
    coveReflectors.set(tone, mat);
  }
  return mat;
}

const ceilings = new Map<string, THREE.MeshPhysicalMaterial>();
/** Matt paint with a touch of its own light: light from the floor reaches it many times over. */
function ceilingPaint(color: string) {
  let m = ceilings.get(color);
  if (!m) {
    m = libraryMaterial("paint", color).clone();
    m.emissive.set(color);
    m.emissiveIntensity = 0.45;
    ceilings.set(color, m);
  }
  return m;
}

export function ceilingSurfaces(room: Room, design: RoomDesign, plan: CeilingPlan, top: number): Surfaces {
  const parts: MeshPart[] = [];
  const glows: THREE.BufferGeometry[] = [];
  const paint = ceilingPaint(design.ceiling.color);
  const id = (y: number) => new THREE.Matrix4().makeTranslation(0, y, 0);
  const tone = TONE[design.light.tone];
  const wood = design.ceiling.finish ?? CEILING_WOOD;
  const beam = ([a, b]: [Point, Point], width: number, height: number, z: number, m: THREE.Material) =>
    parts.push({ geometry: box1, material: m, cast: false, matrix: placeMatrix([(a.x + b.x) / 2, z, -(a.y + b.y) / 2], [0, Math.atan2(b.y - a.y, b.x - a.x), 0], [dist(a, b), height, width]) });
  const style = design.ceiling.style;
  const lamps = style === "panel" && plan.inner ? top - BOARD : plan.low;
  if (style === "beams") {
    const b = bounds(room.polygon);
    for (const c of bars(room.polygon, b.x1 - b.x0 < b.y1 - b.y0, 0.9, true)) beam(c, 0.12, 0.16, top - 0.08, libraryMaterial(wood.material, wood.color));
  }
  if (style === "lines") parts.push({ geometry: downward(shapeOf(room.polygon)), material: paint, cast: false, matrix: id(plan.low) });
  // paint below the slab
  parts.push({ geometry: downward(shapeOf(room.polygon)), material: style === "panel" && design.ceiling.glow ? ceilingPaint("#dccdb6") : paint, cast: false, matrix: id(top - 0.004) });
  if (plan.inner && style === "panel") {
    const poly = plan.inner;
    parts.push({ geometry: downward(shapeOf(poly)), material: paint, cast: false, matrix: id(top - BOARD) });
    const far = inset(room.polygon, 0.02) ?? room.polygon;
    // the light comes out sideways and runs down the walls
    const wall = design.ceiling.glow ? inset(room.polygon, 0.012) : null;
    wall?.forEach((p, i) => {
      const q = wall[(i + 1) % wall.length];
      const v = (c: Point, z: number) => new THREE.Vector3(c.x, z, -c.y);
      glows.push(haloQuad(v(p, top - 0.02), v(q, top - 0.02), v(p, top - 0.5), v(q, top - 0.5)));
    });
    poly.forEach((a, i) => {
      const b = poly[(i + 1) % poly.length];
      beam([a, b], 0.012, 0.022, top - BOARD + 0.011, paint);
      if (!design.ceiling.glow) return;
      // the strip shows as a fine line around the board
      beam([a, b], 0.008, 0.03, top - BOARD + 0.037, glowMaterial(tone, 5));
      const u = { x: (b.x - a.x) / dist(a, b), y: (b.y - a.y) / dist(a, b) };
      const back = (p: Point) => ({ x: p.x - u.y * 0.05, y: p.y + u.x * 0.05 });
      beam([back(a), back(b)], 0.03, 0.012, top - BOARD + 0.06, glowMaterial(tone, 3.2));
      const v = (p: Point) => new THREE.Vector3(p.x, top - 0.006, -p.y);
      if (far.length === poly.length) glows.push(haloQuad(v(a), v(b), v(far[i]), v(far[(i + 1) % far.length])));
    });
  } else if (plan.inner) {
    if (style === "coffer") {
      const grid = [...bars(plan.inner, true, 1.15), ...bars(plan.inner, false, 1.15)];
      // the second direction a hair lower: crossing faces would flicker
      grid.forEach((c, i) => {
        const lift = Math.abs(c[0].y - c[1].y) < 1e-6 ? 0 : 0.0015;
        beam(c, 0.15, DROP - 0.03, top - (DROP - 0.03) / 2 - lift, paint);
        beam(c, 0.21, 0.035, top - 0.0185 - lift - (i % 2) * 0.0004, paint);
      });
    }
    if (style === "slats") {
      const b = bounds(plan.inner);
      parts.push({ geometry: downward(shapeOf(plan.inner)), material: libraryMaterial("paint", "#2b2622"), cast: false, matrix: id(top - 0.03) });
      for (const c of bars(plan.inner, b.x1 - b.x0 >= b.y1 - b.y0, 0.1, true)) beam(c, 0.055, 0.05, top - 0.065, libraryMaterial(wood.material, wood.color));
    }
    const ring = shapeOf(corners(room.polygon));
    ring.holes.push(new THREE.Path(plan.inner.map((q) => new THREE.Vector2(q.x, q.y))));
    parts.push({ geometry: downward(ring), material: paint, cast: false, matrix: id(plan.low) });
    const open = design.ceiling.glow;
    const lip = open ? 0.07 : DROP;
    const glow = glowMaterial(tone, 3.2);
    plan.inner.forEach((a, i) => {
      const b = plan.inner![(i + 1) % plan.inner!.length];
      const L = dist(a, b);
      const turn = Math.atan2(b.y - a.y, b.x - a.x);
      const u = { x: (b.x - a.x) / L, y: (b.y - a.y) / L };
      const n = { x: -u.y, y: u.x };
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const bar = (len: number, h: number, t: number, off: number, z: number, m: THREE.Material) =>
        parts.push({ geometry: box1, material: m, cast: false, matrix: placeMatrix([mid.x + n.x * off, z, -(mid.y + n.y * off)], [0, turn, 0], [len, h, t]) });
      bar(L + 0.012, lip, 0.012, -0.006, plan.low + lip / 2, paint);
      if (design.ceiling.style === "tray") {
        // a small stepped cornice
        bar(L + 0.05, 0.03, 0.03, 0.01, plan.low + 0.016, paint);
        bar(L + 0.02, 0.05, 0.02, 0.004, plan.low + 0.045, paint);
      }
      if (!open) return;
      // The diffuser sits above the return. Set it high enough to actually
      // clear the lip when looking up from the other side of the room.
      bar(L + 0.054, 0.018, 0.036, -0.026, plan.low + lip + 0.013, glow);
      // A pale reflector behind the strip closes the view into the void.
      bar(L + 0.108, DROP - lip, 0.012, -0.052, top - (DROP - lip) / 2, coveLining(tone));
      const k = 0.75;
      // the light's sides meet at the corners
      const far = inset(plan.square!, k) ?? inset(plan.square!, k / 2);
      const q = far && design.ceiling.style === "round" ? rounded(far, 0.2) : far;
      const o = plan.outer;
      if (q && o && q.length === plan.inner!.length && o.length === q.length) glows.push(haloQuad(new THREE.Vector3(o[i].x, top - 0.006, -o[i].y), new THREE.Vector3(o[(i + 1) % o.length].x, top - 0.006, -o[(i + 1) % o.length].y), new THREE.Vector3(q[i].x, top - 0.006, -q[i].y), new THREE.Vector3(q[(i + 1) % q.length].x, top - 0.006, -q[(i + 1) % q.length].y)));
    });
  }
  for (const [a, b] of plan.lines) parts.push({ geometry: box1, material: glowMaterial(LAMP[design.light.tone], 4), cast: false, matrix: placeMatrix([(a.x + b.x) / 2, plan.low - 0.002, -(a.y + b.y) / 2], [0, Math.atan2(b.y - a.y, b.x - a.x), 0], [dist(a, b), 0.006, 0.018]) });
  for (const s of plan.spots) {
    parts.push({ geometry: spotRim, material: libraryMaterial("paint", "#f4f2ee", { polish: true }), cast: false, matrix: placeMatrix([s.x, lamps - 0.004, -s.y], [0, 0, 0]) });
    parts.push({ geometry: spotEye, material: glowMaterial(tone, 6), cast: false, matrix: placeMatrix([s.x, lamps - 0.005, -s.y], [0, 0, 0]) });
  }
  return { parts, halos: glows };
}

// ---------------------------------------------------------------- floor

function clip(poly: Point[], keep: (p: Point) => number): Point[] {
  const out: Point[] = [];
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length];
    const [da, db] = [keep(a), keep(b)];
    if (da >= 0) out.push(a);
    if (da >= 0 !== db >= 0) {
      const t = da / (da - db);
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    }
  });
  return out;
}

/** Slab size per stone (m); wood is laid as one pattern. */
const SLAB_SIZE: Record<string, [number, number]> = {
  marble_white: [1.6, 0.8],
  marble_beige: [1.6, 0.8],
  marble_black: [1.6, 0.8],
  travertine: [1.2, 0.6],
  granite: [1.2, 0.6],
  vitrified: [0.8, 0.8],
};

/** The floor, stone cut into slabs with fine joints so that no pattern repeats. */
export function floorGeometry(room: Room, material: string, metres: number): THREE.BufferGeometry {
  const xs = room.polygon.map((p) => p.x);
  const ys = room.polygon.map((p) => p.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const across = y1 - y0 > x1 - x0;
  const size = SLAB_SIZE[material];
  const pos: number[] = [];
  const uv: number[] = [];
  const add = (poly: Point[], ou: number, ov: number, flip: boolean) => {
    if (poly.length < 3 || Math.abs(signedArea(poly)) < 1e-4) return;
    const tri = THREE.ShapeUtils.triangulateShape(poly.map((p) => new THREE.Vector2(p.x, p.y)), []);
    const ccw = signedArea(poly) > 0;
    for (const t of tri)
      for (const i of ccw ? t : [t[0], t[2], t[1]]) {
        const p = poly[i];
        pos.push(p.x, 0, -p.y);
        const [u, v] = across ? [p.y, p.x] : [p.x, p.y];
        uv.push(((flip ? -u : u) + ou) / metres, ((flip ? -v : v) + ov) / metres);
      }
  };
  if (!size) add(room.polygon, 0, 0, false);
  else {
    const [w, h] = across ? [size[1], size[0]] : size;
    const j = 0.0008;
    for (let r = 0; y0 + r * h < y1; r++)
      for (let c = 0; x0 + c * w < x1; c++) {
        const [a, b] = [x0 + c * w + j, y0 + r * h + j];
        let p = clip(room.polygon, (q) => q.x - a);
        p = clip(p, (q) => a + w - 2 * j - q.x);
        p = clip(p, (q) => q.y - b);
        p = clip(p, (q) => b + h - 2 * j - q.y);
        const k = (r * 7919 + c * 104729) % 997;
        add(p, k * 0.137, k * 0.291, k % 2 === 1);
      }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(uv), 2));
  return g;
}

// ---------------------------------------------------------------- curtains

/** Windows and glass doors in outside walls of this room. */
export function curtainOpenings(plan: FloorPlan, room: Room) {
  return plan.openings.flatMap((o) => {
    if (o.kind !== "window" && o.kind !== "sliding_door") return [];
    const w = plan.walls.find((x) => x.id === o.wall_id);
    if (!w || w.kind !== "external") return [];
    const L = wallLength(w) || 1;
    const u = { x: (w.end.x - w.start.x) / L, y: (w.end.y - w.start.y) / L };
    const c = { x: w.start.x + u.x * o.position, y: w.start.y + u.y * o.position };
    for (const s of [-1, 1]) {
      const n = { x: -u.y * s, y: u.x * s };
      const p = { x: c.x + n.x * (w.thickness / 2), y: c.y + n.y * (w.thickness / 2) };
      if (pointInPolygon({ x: p.x + n.x * 0.1, y: p.y + n.y * 0.1 }, room.polygon)) return [{ o, u, n, p, door: o.kind === "sliding_door" }];
    }
    return [];
  });
}

const sheers = new Map<string, THREE.MeshPhysicalMaterial>();
/** Thin cloth that daylight shines through. */
function sheer(color: string): THREE.MeshPhysicalMaterial {
  let m = sheers.get(color);
  if (!m) {
    const c = new THREE.Color(color).lerp(new THREE.Color("#ffffff"), 0.6);
    // The pleated sheet already has a back. Drawing each side twice hides the folds.
    m = new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.95, sheen: 0.38, sheenColor: c, sheenRoughness: 0.8, transparent: true, opacity: 0.48, depthWrite: false, emissive: c, emissiveIntensity: 0.12 * (1 - dusk) });
    sheers.set(color, m);
  }
  return m;
}

/**
 * What thin cloth makes of the view: a soft glow. Without it trees and roofs
 * show as hard cut-outs. Faces into the room only.
 */
let glow: THREE.MeshBasicMaterial | null = null;
let dusk = 0;
function daylight(): THREE.MeshBasicMaterial {
  if (!glow) {
    const c = document.createElement("canvas");
    [c.width, c.height] = [4, 128];
    const g = c.getContext("2d")!;
    const f = g.createLinearGradient(0, 0, 0, 128);
    f.addColorStop(0, "#ffffff");
    f.addColorStop(0.5, "#f1f5f4");
    f.addColorStop(1, "#cfd6cb");
    g.fillStyle = f;
    g.fillRect(0, 0, 4, 128);
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    glow = new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0.48, depthWrite: false });
  }
  return glow;
}
const pane = new THREE.PlaneGeometry(1, 1);

/** The view behind sheer curtains follows the time of day. */
export function setDaylight(hour: number) {
  const n = (dusk = nightAt(hour));
  const warm = hour < 8 || hour > 16.5;
  daylight().color.copy(blend(warm ? "#ffe0bd" : "#ffffff", "#27345a", n)).multiplyScalar(1.15 - 0.15 * n);
  daylight().opacity = 0.48 - 0.28 * n;
  for (const m of sheers.values()) m.emissiveIntensity = 0.12 * (1 - n);
}

/** Where the hanging lamp goes: the middle of the room, or beside a fan there. */
export function lampSpot(plan: FloorPlan, room: Room, middle: Point): Point {
  const fans = (plan.objects ?? []).filter((o) => o.item === "ceiling-fan" && pointInPolygon(o, room.polygon));
  const clear = (p: Point) => fans.every((f) => Math.hypot(f.x - p.x, f.y - p.y) > Math.max(f.width, f.depth) / 2 + 0.45);
  if (clear(middle)) return middle;
  for (let r = 0.5; r < 3; r += 0.25)
    for (let k = 0; k < 16; k++) {
      const a = (k * Math.PI) / 8;
      const p = { x: middle.x + r * Math.cos(a), y: middle.y + r * Math.sin(a) };
      const inside = [0, 1, 2, 3].every((q) => pointInPolygon({ x: p.x + 0.9 * Math.cos((q * Math.PI) / 2), y: p.y + 0.9 * Math.sin((q * Math.PI) / 2) }, room.polygon));
      if (inside && clear(p)) return p;
    }
  return middle;
}

/** Glass globes at different heights from one plate: beside the tall plant or over the room's middle. */
export function globeSpot(plan: FloorPlan, room: Room, middle: Point): { at: Point; low: number } {
  const near = (plan.objects ?? []).filter((o) => pointInPolygon(o, room.polygon));
  const palm = near.find((o) => o.item === "potted-plant" && styleOf(o.style) === "palm");
  const tv = near.find((o) => o.item === "tv-unit");
  if (!palm || !tv) return { at: lampSpot(plan, room, middle), low: 2.05 };
  // over the end of the television unit, where nobody walks
  const a = (tv.rotation * Math.PI) / 180;
  const u = { x: Math.cos(a), y: Math.sin(a) };
  const s = Math.sign((palm.x - tv.x) * u.x + (palm.y - tv.y) * u.y) || 1;
  const t = tv.width / 2 - 0.02;
  return { at: { x: tv.x + u.x * s * t, y: tv.y + u.y * s * t }, low: 1.5 };
}

const crystal = new THREE.MeshPhysicalMaterial({ color: "#cfd3d6", roughness: 0.02, metalness: 0.25, transparent: true, opacity: 0.34, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.6, depthWrite: false });
const ball = new THREE.SphereGeometry(1, 40, 28);
const bar = new THREE.CylinderGeometry(1, 1, 1, 24);

export function globeParts(at: Point, low: number, top: number, tone: string): MeshPart[] {
  const parts: MeshPart[] = [];
  const iron = libraryMaterial("metal", "#2f3133");
  const add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, s: [number, number, number]) => parts.push({ geometry: g, material: m, cast: false, matrix: placeMatrix([at.x + x, y, -at.y + z], [0, 0, 0], s) });
  add(bar, iron, 0, top - 0.018, 0, [0.15, 0.036, 0.15]);
  const drop = Math.min(0.38, Math.max(0.16, (top - low - 0.4) / 2.4));
  for (const [k, [a, r]] of ([[0.4, 0.088], [2.5, 0.082], [4.6, 0.076]] as const).entries()) {
    const [x, z, y] = [Math.cos(a) * 0.095, Math.sin(a) * 0.095, low + r + k * drop];
    add(bar, iron, x, (y + r + top) / 2, z, [0.0022, top - y - r, 0.0022]);
    add(bar, iron, x, y + r + 0.012, z, [0.016, 0.034, 0.016]);
    add(ball, glowMaterial(tone, 5), x, y + r * 0.2, z, [0.017, 0.024, 0.017]);
    add(ball, crystal, x, y, z, [r, r, r]);
  }
  return parts;
}

export function curtainParts(plan: FloorPlan, room: Room, design: RoomDesign, low: number, heights: Heights): MeshPart[] {
  const { color } = design.curtain;
  const parts: MeshPart[] = [];
  if (design.curtain.style === "none") return parts;
  const cloth = libraryMaterial("linen", color);
  const track = libraryMaterial("metal", "#8b8680");
  const faces = room.polygon;
  // curtains keep clear of the television
  const tv = (plan.objects ?? []).filter((x) => x.item === "tv-unit");
  const worktops = (plan.objects ?? []).filter((x) => x.item === "counter" || x.item === "counter-l");
  for (const { o, u, n, p, door } of curtainOpenings(plan, room)) {
    // cloth never hangs over a worktop: there the window gets a short blind
    const above = !door && worktops.some((x) => {
      const v = { x: x.x - p.x, y: x.y - p.y };
      return Math.abs(v.x * n.x + v.y * n.y) < 0.6 && Math.abs(v.x * u.x + v.y * u.y) < (x.width + o.width) / 2;
    });
    const style = above && design.curtain.style !== "slats" ? "blinds" : design.curtain.style;
    const turn = Math.atan2(n.x, -n.y);
    const at = (along: number, off: number, y: number) => placeMatrix([p.x + u.x * along + n.x * off, y, -(p.y + u.y * along + n.y * off)], [0, turn, 0]);
    // how far the curtain may reach past the window before the next wall
    const reach = (s: number) => {
      let k = 0;
      for (const x of tv) {
        const v = { x: x.x - p.x, y: x.y - p.y };
        if (Math.abs(v.x * n.x + v.y * n.y) > 0.6) continue;
        const gap = Math.abs(v.x * u.x + v.y * u.y) - x.width / 2 - o.width / 2;
        if ((v.x * u.x + v.y * u.y) * s > 0 && gap < 0.32) return Math.max(0, gap);
      }
      while (k < 0.32 && pointInPolygon({ x: p.x + u.x * s * (o.width / 2 + k + 0.03) + n.x * 0.1, y: p.y + u.y * s * (o.width / 2 + k + 0.03) + n.y * 0.1 }, faces)) k += 0.04;
      return k;
    };
    const [l, r] = [reach(-1), reach(1)];
    const [t0, t1] = [-o.width / 2 - l, o.width / 2 + r];
    if (style === "slats") {
      // wooden slats inside the window frame
      const y0 = door ? 0.03 : (o.sill ?? heights.sill);
      const y1 = Math.min(y0 + (o.height ?? (door ? heights.door : heights.window)), low);
      const wood = libraryMaterial("walnut", color);
      const count = Math.floor((y1 - y0 - 0.07) / 0.042);
      for (let i = 0; i < count; i++) parts.push({ geometry: roundedBox(o.width + 0.04, 0.003, 0.042, 0.0012), material: wood, cast: true, matrix: placeMatrix([p.x + n.x * 0.05, y0 + 0.03 + i * 0.042, -(p.y + n.y * 0.05)], [0.16, turn, 0]) });
      parts.push({ geometry: roundedBox(o.width + 0.08, 0.06, 0.07, 0.006), material: wood, cast: true, matrix: at(0, 0.045, y1 - 0.01) });
      parts.push({ geometry: roundedBox(o.width + 0.04, 0.022, 0.05, 0.005), material: wood, cast: true, matrix: at(0, 0.05, y0 + 0.012) });
      for (const s of [-0.36, 0.36]) parts.push({ geometry: roundedBox(0.004, y1 - y0, 0.052, 0.001), material: track, cast: false, matrix: at(s * o.width, 0.05, (y0 + y1) / 2) });
      continue;
    }
    if (style === "blinds") {
      const top = Math.min((door ? 0 : (o.sill ?? heights.sill)) + (o.height ?? (door ? heights.door : heights.window)) + 0.1, low);
      const drop = above ? 0.3 : 0.55;
      parts.push({ geometry: roundedBox(o.width + 0.1, drop, 0.006, 0.002), material: cloth, cast: true, matrix: at(0, 0.04, top - drop / 2) });
      parts.push({ geometry: roundedBox(o.width + 0.12, 0.07, 0.07, 0.02), material: libraryMaterial("paint", "#efece6"), cast: true, matrix: at(0, 0.045, top) });
      parts.push({ geometry: roundedBox(o.width + 0.1, 0.02, 0.014, 0.006), material: track, cast: true, matrix: at(0, 0.04, top - drop) });
      continue;
    }
    const H = low - 0.03;
    const W = t1 - t0;
    parts.push({ geometry: roundedBox(W, 0.022, 0.05, 0.004), material: track, cast: false, matrix: at((t0 + t1) / 2, 0.11, low - 0.012) });
    if (style === "sheer") {
      const sill = door ? 0.03 : (o.sill ?? heights.sill);
      const tall = o.height ?? (door ? heights.door : heights.window);
      const t = plan.walls.find((x) => x.id === o.wall_id)?.thickness ?? 0.2;
      parts.push({ geometry: pane, material: daylight(), cast: false, matrix: at(0, -t + 0.02, sill + tall / 2).scale(new THREE.Vector3(o.width, tall, 1)) });
    }
    if (style === "sheer") parts.push({ geometry: pleatedSheet(W, H), material: sheer(color), cast: false, matrix: at((t0 + t1) / 2, 0.07, 0.015 + H / 2) });
    if (style === "layered") {
      // A pair of sheers gathered behind the drapes, with an open centre
      // for daylight. Both renderers now see the actual view and its light.
      const width = W * 0.31;
      for (const x of [t0 + width / 2, t1 - width / 2])
        parts.push({ geometry: pleatedSheet(width, H), material: sheer(color), cast: false, matrix: at(x, 0.07, 0.015 + H / 2) });
    }
    if (style === "sheer") continue;
    const panel = Math.min(0.62, Math.max(0.32, W * 0.2));
    // where the television unit stands in front of the window no drape hangs
    const hidden = tv.flatMap((x) => {
      const v = { x: x.x - p.x, y: x.y - p.y };
      const along = v.x * u.x + v.y * u.y;
      return Math.abs(v.x * n.x + v.y * n.y) > 0.6 ? [] : [[along - x.width / 2, along + x.width / 2]];
    });
    for (const [c, s] of [[t0 + panel / 2, 1], [t1 - panel / 2, -1]])
      if (!hidden.some(([a, b]) => c + panel / 2 > a && c - panel / 2 < b)) parts.push({ geometry: pleatedSheet(panel, H + s * 0.0001), material: cloth, cast: true, matrix: at(c, 0.14, 0.015 + H / 2) });
  }
  return parts;
}

/** Colour of the loose cushions and books of the room an item stands in. */
export function accentAt(plan: FloorPlan, p: Point & { style?: string | null }): string | undefined {
  if (!styleOf(p.style)) return undefined;
  const room = plan.rooms.find((r) => r.polygon.length >= 3 && pointInPolygon(p, r.polygon));
  return room && plan.designs?.find((d) => d.room_id === room.id)?.accent;
}

