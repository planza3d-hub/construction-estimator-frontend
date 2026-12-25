"use client";
// Furniture of a room design: modelled in detail, at the size it has on the
// plan, in the design's materials. Local frame in three.js terms: x right,
// y up from the item's base, z towards its front.
import * as THREE from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { PlacedObject } from "@/lib/types";
import { styleOf } from "@/lib/design/room-design";
import { glowMaterial, libraryMaterial } from "./library";
import { placeMatrix, type MeshPart } from "./merge";
import { builtIn, tvWall } from "./built-ins";
import { abstractArt, arcRug, leafArt, shade } from "./pictures";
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
  const N = 22;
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
    p.setXYZ(i, (x * draw(y) * s) / 2, (y * draw(x) * s) / 2, z * (0.006 + (full * t) / 2) + 0.004 * Math.sin(x * 5 + 1) * Math.sin(y * 6) * full);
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
  for (let i = 0; i < seats; i++) {
    const x = x0 + sw * (i + 0.5);
    put(cushion(sw - 0.008, 0.17, sd, round ? 0.07 : 0.045, round ? 0.035 : 0.022, 0.012), m, [x, seatH - 0.075, -d / 2 + back + sd / 2 + 0.005]);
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

const screen = new THREE.MeshPhysicalMaterial({ color: "#07080a", roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05 });
const plane = new THREE.PlaneGeometry(1, 1);

/** The meshes of a designed item, or null when it has no detailed model. */
export function designedParts(o: PlacedObject, accent = "#a5673f"): MeshPart[] | null {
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
  if (builtIn(put, o, style, accent)) return out;
  switch (o.item) {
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
      put(roundedBox(0.3, 0.03, 0.22, 0.003), libraryMaterial("paint", "#d8cfc0"), [-w * 0.14, h + 0.015, 0.02], [0, 0.25, 0]);
      put(roundedBox(0.26, 0.026, 0.19, 0.003), libraryMaterial("linen", shade(accent, 0.9)), [-w * 0.14, h + 0.043, 0.02], [0, 0.05, 0]);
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
      const floating = style === "floating";
      const y0 = floating ? 0.26 : 0.12;
      const bh = floating ? 0.3 : 0.38;
      const n = Math.max(2, Math.round(w / 0.55));
      put(roundedBox(w, bh, d - 0.02, 0.004), m, [0, y0 + bh / 2, -0.01]);
      for (let i = 0; i < n; i++) put(roundedBox(w / n - 0.006, bh - 0.05, 0.02, 0.003), m, [-w / 2 + (w * (i + 0.5)) / n, y0 + bh / 2 - 0.012, d / 2 - 0.008]);
      put(roundedBox(w + 0.02, 0.02, d, 0.004), o.material.startsWith("marble") ? m : libraryMaterial("marble_white", "#e7e3dc"), [0, y0 + bh + 0.01, 0]);
      if (floating) put(roundedBox(w - 0.2, 0.012, 0.02, 0.003), glowMaterial("#ffd9a3", 5), [0, y0 - 0.008, -d / 2 + 0.12], undefined, false);
      else for (const x of [-w / 2 + 0.1, w / 2 - 0.1]) for (const z of [-d / 2 + 0.08, d / 2 - 0.08]) put(rod(0.014, y0), brass, [x, 0, z]);
      // television on the wall
      const tw = Math.min(1.45, w * 0.78);
      const th = tw * 0.565;
      const ty = Math.max(1.12, y0 + bh + 0.2 + th / 2);
      put(roundedBox(tw, th, 0.03, 0.006), black, [0, ty, -d / 2 + 0.065]);
      put(roundedBox(tw - 0.012, th - 0.012, 0.004, 0.001), screen, [0, ty, -d / 2 + 0.082]);
      const top = y0 + bh + 0.02;
      put(lathe([[0, 0], [0.05, 0], [0.085, 0.07], [0.075, 0.17], [0.032, 0.25], [0.036, 0.29], [0.028, 0.29], [0.024, 0.25], [0, 0.24]]), libraryMaterial("travertine", "#d9cfbf"), [-w / 2 + 0.17, top, 0]);
      books(put, w / 2 - 0.33, top, 0, 0.2, 2, ["#d9d0c2", shade(accent, 0.8), "#3c3a38", "#b9ab97"]);
      break;
    }
    case "bookshelf": {
      const t = 0.025;
      for (const x of [-w / 2 + t / 2, w / 2 - t / 2]) put(roundedBox(t, h, d, 0.003), m, [x, h / 2, 0]);
      put(roundedBox(w, h, 0.012, 0.002), m, [0, h / 2, -d / 2 + 0.008]);
      const n = 5;
      for (let i = 0; i <= n; i++) {
        const y = 0.06 + ((h - 0.06 - t) * i) / n;
        put(roundedBox(w - 2 * t, t, d - 0.015, 0.003), m, [0, y + t / 2, 0.004]);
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
      } else if (style === "arc") {
        put(roundedBox(w, 0.012, d, 0.004), f, [0, 0.006, 0], undefined, false);
        out.push({ geometry: plane, material: arcRug(o.color, w / d), cast: false, matrix: at.clone().multiply(placeMatrix([0, 0.0135, 0], [-Math.PI / 2, 0, 0], [w - 0.02, d - 0.02, 1])) });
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
