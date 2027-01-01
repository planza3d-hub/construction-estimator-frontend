"use client";
// Furniture of a room design: modelled in detail, at the size it has on the
// plan, in the design's materials. Local frame in three.js terms: x right,
// y up from the item's base, z towards its front.
import * as THREE from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { PlacedObject } from "@/lib/types";
import { screenOf } from "@/lib/design/arrange-storage";
import { styleOf } from "@/lib/design/room-design";
import { glowMaterial, libraryMaterial } from "./library";
import { placeMatrix, type MeshPart } from "./merge";
import { builtIn, gloss, tube, tvWall } from "./built-ins";
import { kitchenUnit, type KitchenSetting } from "./kitchen3d";
import { areca, cuttings, pothos, type Greens } from "./greenery";
import { abstractArt, arcRug, leafArt, shade, wornRug } from "./pictures";
import { roundedBox } from "./realism";

type V3 = [number, number, number];

const soft = new Map<string, THREE.BufferGeometry>();
/**
 * An upholstered block: rounded edges, a filled-out crown on top (`up`) and
 * front (`out`), and the slight unevenness of real stuffing.
 */
export function cushion(w: number, h: number, d: number, r: number, up = 0, out = 0): THREE.BufferGeometry {
  const key = [w, h, d, r, up, out].map((v) => v.toFixed(3)).join("|");
  const known = soft.get(key);
  if (known) return known;
  const seg = (v: number) => Math.max(6, Math.min(40, Math.round(v / 0.035)));
  const box = new THREE.BoxGeometry(w, h, d, seg(w), seg(h), seg(d));
  box.deleteAttribute("uv");
  box.deleteAttribute("normal");
  const g = mergeVertices(box, 1e-5);
  const p = g.getAttribute("position") as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  const c = new THREE.Vector3();
  const [hx, hy, hz] = [w / 2, h / 2, d / 2];
  const R = Math.min(r, hx * 0.98, hy * 0.98, hz * 0.98);
  // an uneven grid puts enough points into the rounded edges
  const bend = (t: number, H: number) => Math.sign(t) * H * (1 - Math.max(0, 1 - Math.abs(t) / H) ** 1.45);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    v.set(bend(v.x, hx), bend(v.y, hy), bend(v.z, hz));
    c.set(THREE.MathUtils.clamp(v.x, -hx + R, hx - R), THREE.MathUtils.clamp(v.y, -hy + R, hy - R), THREE.MathUtils.clamp(v.z, -hz + R, hz - R));
    v.sub(c);
    if (v.lengthSq() > 1e-12) v.setLength(R);
    v.add(c);
    const [fx, fy, fz] = [1 - (v.x / hx) ** 2, 1 - (v.y / hy) ** 2, 1 - (v.z / hz) ** 2];
    const dent = 0.0025 * Math.sin(v.x * 17 + v.z * 11 + w * 40) * Math.sin(v.z * 19 - v.y * 9 + d * 30);
    v.y += Math.sign(v.y) * (up * Math.sqrt(Math.max(0, fx * fz)) + dent) * (Math.abs(v.y) / hy);
    v.z += Math.sign(v.z) * (out * Math.sqrt(Math.max(0, fx * fy)) + dent) * (Math.abs(v.z) / hz);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  if (soft.size > 300) soft.clear();
  soft.set(key, g);
  return g;
}

/** A scatter cushion: thin pointed corners, full middle. */
export function pillow(s: number, t: number): THREE.BufferGeometry {
  const key = `pillow|${s}|${t}`;
  const known = soft.get(key);
  if (known) return known;
  const N = 32;
  const box = new THREE.BoxGeometry(2, 2, 2, N, N, 1);
  box.deleteAttribute("uv");
  box.deleteAttribute("normal");
  const g = mergeVertices(box, 1e-5);
  const p = g.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const full = Math.max(0, (1 - x ** 4) * (1 - y ** 4)) ** 0.42;
    // sides are drawn in between the corners
    const draw = (a: number) => 1 - 0.07 * (1 - a * a);
    // Creases radiate inwards from the seams, leaving the centre full.
    const crease = Math.sin(28 * y + 5 * x + 1.8 * Math.sin(10 * y)) * x ** 6 + Math.sin(31 * x - 5 * y + 1.4 * Math.cos(8 * x)) * y ** 6;
    const loft = 0.002 + full * t * (0.5 + 0.047 * crease);
    p.setXYZ(i, (x * draw(y) * s) / 2, (y * draw(x) * s) / 2, z * loft + 0.004 * Math.sin(x * 5 + 1) * Math.sin(y * 6) * full);
  }
  g.computeVertexNormals();
  soft.set(key, g);
  return g;
}

const lathes = new Map<string, THREE.BufferGeometry>();
export function lathe(points: [number, number][], seg = 48): THREE.BufferGeometry {
  const key = JSON.stringify(points) + seg;
  let g = lathes.get(key);
  if (!g) {
    g = new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), seg);
    lathes.set(key, g);
  }
  return g;
}
/** Round plate with softened edges. */
export const disc = (r: number, t: number) => lathe([[0, 0], [r - 0.006, 0], [r, 0.006], [r, t - 0.006], [r - 0.006, t], [0, t]], 64);
export const rod = (r: number, h: number) => lathe([[0, 0], [r, 0], [r, h], [0, h]], 20);

const seed = (o: PlacedObject) => Math.abs(Math.sin(o.x * 12.9 + o.y * 78.2)) % 1;

export type Put = (geometry: THREE.BufferGeometry, material: THREE.Material, at: V3, turn?: V3, cast?: boolean) => void;

function sofa(put: Put, o: PlacedObject, w: number, d: number, seats: number, style: string, accent: string, h: number, open?: "left") {
  const m = libraryMaterial(o.material!, o.color!);
  const legs = style === "classic" ? libraryMaterial("walnut", "#4a3020") : libraryMaterial("metal", "#2b2a29");
  const round = style === "soft";
  const arm = seats === 1 ? (round ? 0.17 : 0.13) : round ? 0.24 : style === "classic" ? 0.17 : 0.16;
  const back = seats === 1 ? 0.16 : 0.2;
  const armH = style === "classic" ? 0.6 : round ? 0.56 : 0.58;
  const base = round ? 0.05 : 0.11;
  const seatH = 0.42;
  const R = round ? 0.09 : style === "classic" ? 0.045 : 0.035;
  const left = open === "left" ? 0 : arm;
  // legs
  for (const x of [-w / 2 + 0.09, w / 2 - 0.09])
    for (const z of [-d / 2 + 0.09, d / 2 - 0.09])
      if (!round) put(style === "classic" ? lathe([[0, 0], [0.014, 0], [0.026, base], [0, base]], 16) : roundedBox(0.03, base, 0.03, 0.004), legs, style === "classic" ? [x, 0, z] : [x, base / 2, z]);
  // carcass, back and arms
  put(cushion(w - 0.02, 0.2, d - 0.03, Math.min(R, 0.05)), m, [0, base + 0.1, 0]);
  put(cushion(w, h - base - 0.12, back, R, 0.004, 0.006), m, [0, base + (h - base - 0.12) / 2, -d / 2 + back / 2]);
  for (const side of open === "left" ? [1] : [-1, 1]) {
    const x = side * (w / 2 - arm / 2);
    if (style === "classic") {
      put(cushion(arm * 0.8, armH - base - 0.06, d - 0.06, 0.03), m, [x, base + (armH - base - 0.06) / 2, 0.01]);
      // rolled arm with its round front
      put(lathe([[0, 0], [0.085, 0], [0.1, 0.012], [0.1, d - 0.05], [0.09, d - 0.035], [0, d - 0.03]], 32), m, [x + side * 0.012, armH - 0.06, -d / 2 + 0.03], [Math.PI / 2, 0, 0]);
    } else put(cushion(arm, armH - base, d - 0.02, R, 0.006, 0), m, [x, base + (armH - base) / 2, 0.01]);
  }
  // seat and back cushions
  const inner = w - arm - left;
  const x0 = -w / 2 + left;
  const sw = inner / seats;
  const sd = d - back - 0.0;
  const edging = libraryMaterial("weave", shade(o.color!, 0.78));
  for (let i = 0; i < seats; i++) {
    const x = x0 + sw * (i + 0.5);
    put(cushion(sw - 0.008, 0.17, sd, round ? 0.07 : 0.045, round ? 0.035 : 0.022, 0.012), m, [x, seatH - 0.075, -d / 2 + back + sd / 2 + 0.005]);
    // A welt follows the curved front of each upholstered seat.
    if (sw > 0.22) {
      const edge = sw / 2 - 0.026;
      const line: V3[] = Array.from({ length: 13 }, (_, j) => {
        const t = (j - 6) / 6;
        return [t * edge, 0.018, 0.012 * Math.sqrt(1 - t*t) - (round ? 0.016 : 0.006) * t ** 10];
      });
      put(tube(line, 0.0032), edging, [x, seatH - 0.075, d / 2 + 0.005], undefined, false);
    }
    const bh = h - seatH + (round ? 0.0 : 0.02);
    put(cushion(sw - 0.02, bh, 0.17, round ? 0.075 : 0.06, 0.012, round ? 0.05 : 0.035), m, [x, seatH + bh / 2 + 0.02, -d / 2 + back + 0.075], [-0.16, 0, 0]);
  }
  // loose cushions
  const second = libraryMaterial("linen", accent);
  const third = libraryMaterial("weave", shade(o.color!, 0.72));
  const z = -d / 2 + back + 0.27;
  const k = seed(o);
  if (seats > 1) {
    put(pillow(0.48, 0.17), second, [x0 + 0.24, seatH + 0.235, z], [-0.3, 0.28, 0.06 - k * 0.1]);
    put(pillow(0.42, 0.15), third, [x0 + 0.52, seatH + 0.205, z + 0.09], [-0.36, 0.1, -0.07]);
    put(pillow(0.48, 0.17), third, [w / 2 - arm - 0.25, seatH + 0.235, z], [-0.3, -0.3, 0.05]);
    if (seats > 2) put(pillow(0.42, 0.15), second, [w / 2 - arm - 0.53, seatH + 0.205, z + 0.08], [-0.38, -0.08, 0.09]);
  } else put(pillow(0.4, 0.14), second, [0.03, seatH + 0.2, z - 0.02], [-0.3, 0.1, 0.08]);
}

function books(put: Put, x: number, y: number, z: number, w: number, k0: number, colours: string[]) {
  let at = x;
  for (let i = 0; at < x + w - 0.02; i++) {
    const t = 0.018 + (((i * 7 + k0 * 13) % 5) / 5) * 0.026;
    const bh = 0.19 + (((i * 3 + k0) % 4) / 4) * 0.07;
    put(roundedBox(t - 0.002, bh, 0.15, 0.003), libraryMaterial("paint", colours[(i + k0) % colours.length]), [at + t / 2, y + bh / 2, z]);
    at += t;
  }
}

const screen = new THREE.MeshPhysicalMaterial({ color: "#17191a", metalness: 0.966, roughness: 0.075, clearcoat: 0.76, clearcoatRoughness: 0.055, envMapIntensity: 1.3 });
screen.userData.reflecting = "screen";
const plane = new THREE.PlaneGeometry(1, 1);

const green = (color: string, roughness: number) => new THREE.MeshPhysicalMaterial({ color, roughness, side: THREE.DoubleSide, sheen: 0.3, sheenColor: new THREE.Color("#b8d86a") });
const GREENS = { dark: green("#3f6b27", 0.5), light: green("#6f9c35", 0.45), stems: green("#8ea04a", 0.6) };
const soil = new THREE.MeshStandardMaterial({ color: "#2e231b", roughness: 1 });

function hardback(put: Put, x: number, y: number, w: number, h: number, d: number, angle: number, cover: THREE.Material) {
  const pages = libraryMaterial("paint", "#efe6cf");
  const turn: V3 = [0, angle, 0];
  put(roundedBox(w - 0.009, h - 0.005, d - 0.008, 0.002), pages, [x, y + h / 2, 0.02], turn);
  for (const offset of [0.002, h - 0.002])
    put(roundedBox(w, 0.004, d, 0.002), cover, [x, y + offset, 0.02], turn);
  const side = (d - 0.005) / 2;
  put(roundedBox(w, h, 0.006, 0.002), cover, [x + Math.sin(angle) * side, y + h / 2, 0.02 + Math.cos(angle) * side], turn);
}
export function plant(put: Put, g: Greens, at: V3) {
  for (const k of ["dark", "light", "stems"] as const) put(g[k], GREENS[k], at);
}

const outlines = new Map<string, THREE.BufferGeometry>();
/** A plate with these corner radii (left, right), `t` thick, its back at z = 0; `hole` leaves a rim of that width. */
function plate(w: number, h: number, left: number, right: number, t: number, hole = 0): THREE.BufferGeometry {
  const key = [w, h, left, right, t, hole].map((v) => v.toFixed(4)).join("|");
  let g = outlines.get(key);
  if (!g) {
    const draw = <T extends THREE.Path>(s: T, x: number, y: number, l: number, r: number): T => {
      s.moveTo(-x + l, -y);
      s.lineTo(x - r, -y);
      if (r) s.absarc(x - r, -y + r, r, -Math.PI / 2, 0, false);
      s.lineTo(x, y - r);
      if (r) s.absarc(x - r, y - r, r, 0, Math.PI / 2, false);
      s.lineTo(-x + l, y);
      if (l) s.absarc(-x + l, y - l, l, Math.PI / 2, Math.PI, false);
      s.lineTo(-x, -y + l);
      if (l) s.absarc(-x + l, -y + l, l, Math.PI, 1.5 * Math.PI, false);
      return s;
    };
    const s = draw(new THREE.Shape(), w / 2, h / 2, left, right);
    if (hole) s.holes.push(draw(new THREE.Path(), w / 2 - hole, h / 2 - hole, Math.max(0, left - hole), Math.max(0, right - hole)));
    const e = 0.0025;
    g = new THREE.ExtrudeGeometry(s, { depth: t - 2 * e, bevelEnabled: true, bevelThickness: e, bevelSize: e, bevelOffset: -e, bevelSegments: 2, curveSegments: 28 });
    g.translate(0, 0, e);
    outlines.set(key, g);
  }
  return g;
}

/** Long low television unit with half-round ends, on tapered legs. Returns the height of its top. */
function capsule(put: Put, o: PlacedObject, w: number, d: number, m: THREE.Material): number {
  const [y0, h, rim] = [0.15, 0.36, 0.032];
  const [mid, z] = [y0 + h / 2, d / 2];
  const front = gloss(o.second ?? "#f1ede5");
  const iron = libraryMaterial("metal", "#2f3133");
  put(plate(w, h, h / 2 - 0.001, h / 2 - 0.001, d - 0.01, rim), m, [0, mid, -z + 0.01]);
  const [iw, ih] = [w - 2 * rim, h - 2 * rim];
  put(plate(iw, ih, ih / 2 - 0.001, ih / 2 - 0.001, d - 0.05), m, [0, mid, -z + 0.012]);
  // two drawers, a ribbed door in a dark frame between them
  const cw = Math.min(0.62, w * 0.29);
  const dw = (iw - cw) / 2 - 0.008;
  for (const s of [-1, 1]) {
    const x = s * (cw / 2 + dw / 2 + 0.006);
    put(plate(dw, ih - 0.006, s < 0 ? ih / 2 - 0.004 : 0, s > 0 ? ih / 2 - 0.004 : 0, 0.018), front, [x, mid, z - 0.034]);
    put(lathe([[0, 0], [0.008, 0], [0.008, 0.012], [0.02, 0.014], [0.022, 0.02], [0.02, 0.027], [0, 0.028]], 28), m, [x, mid, z - 0.016], [Math.PI / 2, 0, 0]);
  }
  put(plate(cw, ih - 0.006, 0, 0, 0.026, 0.016), iron, [0, mid, z - 0.034]);
  const n = Math.round((cw - 0.032) / 0.011);
  const p = (cw - 0.032) / n;
  put(roundedBox(cw - 0.03, ih - 0.036, 0.006, 0.002), libraryMaterial("paint", "#c9c8c4"), [0, mid, z - 0.03]);
  for (let i = 0; i < n; i++) put(roundedBox(p * 0.72, ih - 0.038, 0.008, 0.003), libraryMaterial("paint", "#efeeea"), [-cw / 2 + 0.016 + p * (i + 0.5), mid, z - 0.026], undefined, false);
  // legs lean outwards
  for (const x of [-1, 1]) for (const k of [-1, 1]) put(lathe([[0, 0], [0.011, 0], [0.021, y0 + 0.02], [0, y0 + 0.02]], 20), m, [x * (w / 2 - h * 0.62 + 0.03), 0, k * (z - 0.085)], [k * -0.08, 0, x * 0.17]);
  return y0 + h;
}

/** The meshes of a designed item, or null when it has no detailed model. */
export function designedParts(o: PlacedObject, accent = "#a5673f", kitchen?: KitchenSetting): MeshPart[] | null {
  const style = styleOf(o.style);
  if (!style || !o.material || !o.color) return null;
  const at = placeMatrix([o.x, o.elevation ?? 0, -o.y], [0, (o.rotation * Math.PI) / 180, 0], [o.mirrored ? -1 : 1, 1, 1]);
  const out: MeshPart[] = [];
  const put: Put = (geometry, material, p, turn = [0, 0, 0], cast = true) => out.push({ geometry, material, cast, matrix: at.clone().multiply(placeMatrix(p, turn)) });
  const { width: w, depth: d } = o;
  const h = o.height ?? 0.85;
  const m = libraryMaterial(o.material, o.color, { polish: true });
  const brass = libraryMaterial("metal", "#b08d57");
  const black = libraryMaterial("metal", "#2b2a29");
  if (kitchen && kitchenUnit(put, o, kitchen)) return out;
  if (builtIn(put, o, style, accent)) return out;
  switch (o.item) {
    case "ceiling-fan": {
      const radius = Math.min(w, d) * 0.5;
      const height = o.height ?? 0.4;
      if (radius < 0.25 || height < 0.18) return null;
      const cream = libraryMaterial("paint", "#f3eee5", { polish: true });
      const hub = radius * 0.22;
      put(lathe([[0, 0.02], [hub * 0.69, 0.024], [hub * 0.95, 0.038], [hub, 0.059],
        [hub, 0.088], [hub * 0.9, 0.102], [hub * 0.55, 0.113], [0, 0.113]]), cream, [0, 0, 0], undefined, false);
      put(rod(0.015, height - 0.11), cream, [0, 0.11, 0], undefined, false);
      put(rod(hub * 1.006, 0.003), brass, [0, 0.063, 0], undefined, false);
      put(lathe([[0, 0], [0.024, 0.002], [0.029, 0.018], [0.064, 0.04], [0.068, 0.06], [0, 0.06]]), cream, [0, height - 0.06, 0], undefined, false);
      const length = radius - hub * 0.87;
      for (let i = 0; i < 3; i++) {
        const a = i * Math.PI * 2 / 3, r = radius - length / 2;
        put(roundedBox(length, 0.015, radius * 0.21, 0.006), m, [r * Math.cos(a), 0.078, -r * Math.sin(a)], [0.13, a, 0], false);
      }
      break;
    }
    case "sofa-3":
      sofa(put, o, w, d, 3, style, accent, h);
      break;
    case "sofa-2":
      sofa(put, o, w, d, 2, style, accent, h);
      break;
    case "armchair":
      sofa(put, o, w, d, 1, style, accent, h);
      break;
    case "sofa-l": {
      // the long side along the back, a day-bed on the left
      const deep = 0.95;
      const chaise = 0.92;
      const back: Put = (g, mat, [x, y, z], turn, cast) => put(g, mat, [x + chaise / 2, y, z - d / 2 + deep / 2], turn, cast);
      sofa(back, o, w - chaise, deep, 2, style, accent, h, "left");
      const f = libraryMaterial(o.material, o.color);
      const x = -w / 2 + chaise / 2;
      put(cushion(chaise - 0.01, 0.2, d - 0.03, 0.035), f, [x, 0.21, 0]);
      put(cushion(chaise, h - 0.23, 0.2, 0.035, 0.004, 0.006), f, [x, 0.11 + (h - 0.23) / 2, -d / 2 + 0.1]);
      put(cushion(0.16, 0.47, deep, 0.035, 0.006), f, [-w / 2 + 0.08, 0.345, -d / 2 + deep / 2]);
      put(cushion(chaise - 0.17, 0.17, d - 0.2, 0.045, 0.022, 0.012), f, [x + 0.08, 0.345, 0.1]);
      put(cushion(chaise - 0.19, h - 0.4, 0.17, 0.06, 0.012, 0.035), f, [x + 0.08, 0.42 + (h - 0.4) / 2 + 0.02, -d / 2 + 0.275], [-0.16, 0, 0]);
      for (const [lx, lz] of [[-w / 2 + 0.08, d / 2 - 0.1], [-w / 2 + chaise - 0.08, d / 2 - 0.1]]) put(roundedBox(0.03, 0.11, 0.03, 0.004), black, [lx, 0.055, lz]);
      break;
    }
    case "coffee-table":
      if (style === "round") {
        const r = Math.min(w, d) / 2;
        put(disc(r, 0.028), m, [0, h - 0.028, 0]);
        // ribbed drum
        const drum = libraryMaterial("walnut", shade(o.material === "walnut" ? o.color : "#7c573b", 0.9));
        const n = 40;
        put(rod(r * 0.6, h - 0.05), drum, [0, 0.015, 0]);
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          put(rod(r * 0.05, h - 0.045), drum, [Math.cos(a) * r * 0.62, 0.012, Math.sin(a) * r * 0.62]);
        }
        put(disc(r * 0.68, 0.014), brass, [0, 0, 0]);
      } else {
        put(roundedBox(w, 0.035, d, 0.008), m, [0, h - 0.0175, 0]);
        put(roundedBox(w - 0.16, 0.022, d - 0.12, 0.006), m, [0, 0.12, 0]);
        for (const x of [-w / 2 + 0.07, w / 2 - 0.07]) for (const z of [-d / 2 + 0.06, d / 2 - 0.06]) put(roundedBox(0.028, h - 0.035, 0.028, 0.004), black, [x, (h - 0.035) / 2, z]);
      }
      // two big books and a bowl
      hardback(put, -w * 0.14, h, 0.3, 0.03, 0.22, 0.25, libraryMaterial("paint", "#6b7468"));
      hardback(put, -w * 0.14, h + 0.03, 0.26, 0.026, 0.19, 0.05, libraryMaterial("linen", shade(accent, 0.9)));
      if (w > 0.8 && d > 0.52) {
        // A glazed stoneware cup with a circular foot and a loop handle.
        const stoneware = gloss("#ebe5d5");
        const x = -w * 0.25, z = -0.181;
        put(lathe([[0, 0], [0.032, 0], [0.041, 0.012], [0.046, 0.084], [0.042, 0.084], [0.037, 0.014], [0, 0.014]], 28), stoneware, [x, h, z]);
        put(tube([[0.043, 0.07, 0], [0.073, 0.067, 0], [0.069, 0.035, 0], [0.041, 0.022, 0]], 0.005), stoneware, [x, h, z]);
        put(rod(0.041, 0.002), gloss("#482a17"), [x, h + 0.066, z]);
      }
      put(lathe([[0, 0], [0.045, 0], [0.1, 0.035], [0.12, 0.062], [0.112, 0.062], [0.092, 0.04], [0.04, 0.012], [0, 0.012]]), brass, [w * 0.2, h, -0.03]);
      break;
    case "side-table":
      put(disc(w / 2, 0.022), m, [0, h - 0.022, 0]);
      put(rod(0.016, h - 0.03), brass, [0, 0.012, 0]);
      put(disc(w * 0.32, 0.014), brass, [0, 0, 0]);
      put(lathe([[0, 0], [0.035, 0], [0.055, 0.05], [0.05, 0.11], [0.022, 0.16], [0.026, 0.19], [0.02, 0.19], [0.016, 0.16], [0, 0.15]]), libraryMaterial("paint", shade(accent, 1.05), { polish: true }), [0.04, h, 0]);
      break;
    case "tv-unit": {
      if (style === "wall") {
        tvWall(put, o, w, d, Math.max(2.2, h), screen);
        break;
      }
      const set = () => {
        const { w: tw, bottom } = screenOf(style, w);
        const ty = bottom + (tw * 0.565) / 2;
        put(roundedBox(tw, tw * 0.565, 0.03, 0.006), black, [0, ty, -d / 2 + 0.065]);
        put(roundedBox(tw - 0.012, tw * 0.565 - 0.012, 0.004, 0.001), screen, [0, ty, -d / 2 + 0.082]);
        put(roundedBox(0.051, 0.009, 0.011, 0.002), black, [0, bottom - 0.003, -d / 2 + 0.079], undefined, false);
      };
      if (style === "capsule") {
        const top = capsule(put, o, w, d, m);
        set();
        // two small pots at one end
        for (const [x, z, r, k] of [[-w / 2 + 0.34, 0.05, 0.062, 0.2], [-w / 2 + 0.49, -0.03, 0.07, 0.6]]) {
          put(lathe([[0, 0], [r * 0.74, 0], [r * 0.98, r * 1.7], [r, r * 1.75], [r, r * 1.9], [r * 0.9, r * 1.9], [r * 0.88, r * 1.7], [0, r * 1.7]], 32), black, [x, top, z]);
          put(disc(r * 0.88, 0.008), soil, [x, top + r * 1.68, z]);
          plant(put, pothos(r, k), [x, top + r * 1.7, z]);
        }
        break;
      }
      const front = o.second ? gloss(o.second) : m;
      const floating = style === "floating";
      const y0 = floating ? 0.26 : 0.12;
      const bh = floating ? 0.3 : 0.38;
      const n = Math.max(2, Math.round(w / 0.55));
      put(roundedBox(w, bh, d - 0.02, 0.004), m, [0, y0 + bh / 2, -0.01]);
      for (let i = 0; i < n; i++) put(roundedBox(w / n - 0.006, bh - 0.05, 0.02, 0.003), front, [-w / 2 + (w * (i + 0.5)) / n, y0 + bh / 2 - 0.012, d / 2 - 0.008]);
      put(roundedBox(w + 0.02, 0.02, d, 0.004), o.material.startsWith("marble") ? m : libraryMaterial("marble_white", "#e7e3dc"), [0, y0 + bh + 0.01, 0]);
      if (floating) put(roundedBox(w - 0.2, 0.012, 0.02, 0.003), glowMaterial("#ffd9a3", 5), [0, y0 - 0.008, -d / 2 + 0.12], undefined, false);
      else for (const x of [-w / 2 + 0.1, w / 2 - 0.1]) for (const z of [-d / 2 + 0.08, d / 2 - 0.08]) put(rod(0.014, y0), brass, [x, 0, z]);
      // television on the wall
      set();
      const top = y0 + bh + 0.02;
      if (w > 1.4 && d > 0.26) {
        const length = Math.min(w * 0.49, 0.95);
        put(roundedBox(length, 0.058, 0.101, 0.015), black, [0, top + 0.029, 0.025]);
        put(roundedBox(length - 0.015, 0.046, 0.007, 0.003), libraryMaterial("weave", "#434446"), [0, top + 0.029, 0.074]);
        put(roundedBox(0.036, 0.004, 0.003, 0.001), brass, [0, top + 0.029, 0.079], undefined, false);
      }
      put(lathe([[0, 0], [0.05, 0], [0.085, 0.07], [0.075, 0.17], [0.032, 0.25], [0.036, 0.29], [0.028, 0.29], [0.024, 0.25], [0, 0.24]]), libraryMaterial("travertine", "#d9cfbf"), [-w / 2 + 0.17, top, 0]);
      if (w >= 1.65) plant(put, cuttings(), [-w / 2 + 0.17, top + 0.29, 0]);
      books(put, w / 2 - 0.33, top, 0, 0.2, 2, ["#d9d0c2", shade(accent, 0.8), "#3c3a38", "#b9ab97"]);
      break;
    }
    case "potted-plant": {
      const r = Math.min(0.2, w * 0.27);
      const ph = 0.35;
      // tapered pot with a thick rim
      put(lathe([[0, 0], [r * 0.7, 0], [r * 0.72, 0.01], [r * 0.94, ph - 0.05], [r, ph - 0.045], [r, ph - 0.006], [r - 0.006, ph], [r - 0.018, ph], [r - 0.024, ph - 0.05], [0, ph - 0.05]], 56), gloss(o.color), [0, 0, 0]);
      put(disc(r - 0.02, 0.01), soil, [0, ph - 0.05, 0]);
      plant(put, areca(h - ph + 0.05, w / 2 + 0.25, d / 2 + 0.02, Math.round(seed(o) * 9) / 10), [0, ph - 0.045, 0]);
      break;
    }
    case "bookshelf": {
      const t = 0.025;
      const inside = o.second ? libraryMaterial("paint", o.second) : m;
      for (const x of [-w / 2 + t / 2, w / 2 - t / 2]) put(roundedBox(t, h, d, 0.003), m, [x, h / 2, 0]);
      put(roundedBox(w, h, 0.012, 0.002), inside, [0, h / 2, -d / 2 + 0.008]);
      const n = 5;
      for (let i = 0; i <= n; i++) {
        const y = 0.06 + ((h - 0.06 - t) * i) / n;
        put(roundedBox(w - 2 * t, t, d - 0.015, 0.003), i === n ? m : inside, [0, y + t / 2, 0.004]);
        if (i === n) continue;
        const c = ["#d9d0c2", shade(accent, 0.8), "#3c3a38", "#b9ab97", "#7f8577"];
        books(put, i % 2 ? -w / 2 + 0.06 : w / 2 - 0.06 - w * 0.42, y + t, 0, w * 0.42, i, c);
        put(lathe([[0, 0], [0.04, 0], [0.07, 0.05], [0.06, 0.12], [0.025, 0.17], [0.02, 0.17], [0, 0.15]]), i % 2 ? brass : libraryMaterial("travertine", "#d9cfbf"), [i % 2 ? w * 0.24 : -w * 0.24, y + t, 0]);
      }
      break;
    }
    case "rug": {
      const f = libraryMaterial("rug", o.color);
      if (style === "border") {
        put(roundedBox(w, 0.012, d, 0.004), libraryMaterial("rug", shade(o.color, 0.62)), [0, 0.006, 0], undefined, false);
        put(roundedBox(w - 0.2, 0.014, d - 0.2, 0.004), f, [0, 0.008, 0], undefined, false);
      } else if (style === "arc" || style === "worn") {
        put(roundedBox(w, 0.012, d, 0.004), f, [0, 0.006, 0], undefined, false);
        out.push({ geometry: plane, material: (style === "arc" ? arcRug : wornRug)(o.color, w / d), cast: false, matrix: at.clone().multiply(placeMatrix([0, 0.0135, 0], [-Math.PI / 2, 0, 0], [w - 0.02, d - 0.02, 1])) });
      } else put(roundedBox(w, 0.015, d, 0.005), f, [0, 0.0075, 0], undefined, false);
      break;
    }
    case "floor-lamp": {
      const f = libraryMaterial("metal", o.color);
      const s = 0.3;
      put(disc(w * 0.36, 0.022), f, [0, 0, 0]);
      put(rod(0.011, h - 0.1), f, [0, 0.02, 0]);
      put(lathe([[w * 0.4, 0], [w * 0.5 - 0.002, 0.002], [w * 0.38, s], [w * 0.36, s]], 48), glowMaterial("#ffdcae", 1.5), [0, h - s, 0], undefined, false);
      break;
    }
    case "wall-art": {
      const b = 0.028;
      const frame = libraryMaterial("walnut", "#4a3223");
      for (const s of [-1, 1]) {
        put(roundedBox(w, b, d, 0.004), frame, [0, h / 2 + s * (h / 2 - b / 2), 0]);
        put(roundedBox(b, h - 2 * b, d, 0.004), frame, [s * (w / 2 - b / 2), h / 2, 0]);
      }
      out.push({ geometry: plane, material: style === "leaf" ? leafArt(o.color, w / h) : abstractArt(o.color, accent, w / h), cast: false, matrix: at.clone().multiply(placeMatrix([0, h / 2, d / 2 - 0.012], [0, 0, 0], [w - 2 * b, h - 2 * b, 1])) });
      break;
    }
    default:
      return null;
  }
  return out;
}
