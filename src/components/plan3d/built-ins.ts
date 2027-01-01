"use client";
// Built-in and bedroom furniture of a room design: wardrobes, dressing units,
// television wall, beds, wall lights and entrance storage. Same local frame as
// designed.ts: x right, y up from the base, z towards the front.
import * as THREE from "three";
import type { PlacedObject } from "@/lib/types";
import { cushion, disc, lathe, pillow, plant, rod, type Put } from "./designed";
import { pothos } from "./greenery";
import { glowMaterial, libraryMaterial } from "./library";
import { shade } from "./pictures";
import { roundedBox } from "./realism";
import { TONE, haloMaterial, poolMaterial } from "./room-surfaces";

const cache = new Map<string, THREE.MeshPhysicalMaterial>();
/** Lacquered or acrylic shutters. */
export function gloss(color: string): THREE.MeshPhysicalMaterial {
  let m = cache.get(color);
  if (!m) {
    m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.28, clearcoat: 0.7, clearcoatRoughness: 0.08 });
    cache.set(color, m);
  }
  return m;
}
const mirror = new THREE.MeshStandardMaterial({ color: "#e9eced", metalness: 1, roughness: 0.02 });
mirror.userData.reflecting = "mirror";
const gap = new THREE.MeshStandardMaterial({ color: "#1c1815", roughness: 1 });
const flat = new THREE.PlaneGeometry(1, 1);
const ringVase = new THREE.TorusGeometry(0.061, 0.025, 12, 32);
const GOLD = "#c9a24b";
const COPPER = "#a9683f";
const WARM = TONE.warm;

const planes = new Map<string, THREE.BufferGeometry>();
const sheet = (w: number, h: number) => {
  const k = `${w.toFixed(3)}|${h.toFixed(3)}`;
  let g = planes.get(k);
  if (!g) planes.set(k, (g = flat.clone().scale(w, h, 1)));
  return g;
};

const tubes = new Map<string, THREE.BufferGeometry>();
/** A round bar along points. */
export function tube(points: [number, number, number][], r: number, closed = false): THREE.BufferGeometry {
  const key = `${JSON.stringify(points.map((p) => p.map((v) => +v.toFixed(4))))}|${r}|${closed}`;
  let g = tubes.get(key);
  if (!g) {
    const c = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), closed, "catmullrom", 0.5);
    tubes.set(key, (g = new THREE.TubeGeometry(c, points.length * 3, r, 8, closed)));
  }
  return g;
}
/** Points around a rectangle with round corners. */
function loop(w: number, h: number, r: number, z = 0): [number, number, number][] {
  const out: [number, number, number][] = [];
  for (const [cx, cy, a0] of [[w / 2 - r, h / 2 - r, 0], [-w / 2 + r, h / 2 - r, 90], [-w / 2 + r, -h / 2 + r, 180], [w / 2 - r, -h / 2 + r, 270]])
    for (let k = 0; k <= 5; k++) {
      const a = ((a0 + k * 18) * Math.PI) / 180;
      out.push([cx + r * Math.cos(a), cy + r * Math.sin(a), z]);
    }
  return out;
}
const roundPlates = new Map<string, THREE.BufferGeometry>();
function roundPlate(w: number, h: number, r: number): THREE.BufferGeometry {
  const k = `${w.toFixed(3)}|${h.toFixed(3)}|${r}`;
  let g = roundPlates.get(k);
  if (!g) roundPlates.set(k, (g = new THREE.ShapeGeometry(new THREE.Shape(loop(w, h, r).map(([x, y]) => new THREE.Vector2(x, y))))));
  return g;
}

const board = (put: Put, m: THREE.Material, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, r = 0.002) => {
  if (x1 - x0 < 0.004 || y1 - y0 < 0.004 || z1 - z0 < 0.004) return;
  put(roundedBox(x1 - x0, y1 - y0, z1 - z0, r), m, [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2]);
};
/** Light falling on a surface from a strip at one edge. */
const wash = (put: Put, w: number, h: number, at: [number, number, number], turn: [number, number, number], strength = 0.7) => put(sheet(w, h), haloMaterial(WARM, Math.round(strength * 28) / 10), at, turn, false);

const vase = (put: Put, x: number, y: number, z: number, k: number, color: string) =>
  put(lathe([[0, 0], [0.04 * k, 0], [0.075 * k, 0.06 * k], [0.065 * k, 0.14 * k], [0.026 * k, 0.21 * k], [0.03 * k, 0.24 * k], [0.022 * k, 0.24 * k], [0, 0.2 * k]]), libraryMaterial("paint", color, { polish: true }), [x, y, z]);
function books(put: Put, x: number, y: number, z: number, n: number) {
  const c = ["#27406b", "#d9d0c2", "#3c3a38", "#a99a86", "#7f3f31"];
  let at = x;
  for (let i = 0; i < n; i++) {
    const t = 0.024 + ((i * 7) % 5) * 0.005;
    const h = 0.2 + ((i * 3) % 4) * 0.015;
    put(roundedBox(t - 0.002, h, 0.15, 0.002), libraryMaterial("paint", c[i % c.length]), [at + t / 2, y + h / 2, z]);
    at += t;
  }
}
/** Something small for shelf `i`. */
function trinket(put: Put, i: number, x: number, y: number, z: number, w: number) {
  if (i % 3 === 0) books(put, x - Math.min(0.09, w * 0.35), y, z, Math.min(5, Math.max(2, Math.floor(w / 0.05))));
  else if (i % 3 === 1) {
    vase(put, x - w * 0.12, y, z, 0.95, "#e9e4da");
    vase(put, x + w * 0.2, y, z + 0.02, 0.55, "#4a4643");
  } else {
    put(roundedBox(0.13, 0.03, 0.11, 0.003), libraryMaterial("paint", "#d8cfc0"), [x, y + 0.015, z]);
    vase(put, x, y + 0.03, z, 0.6, "#b58a4a");
  }
}

function handle(put: Put, x: number, y: number, len: number, z: number, color: string, wide = 0.014) {
  const m = libraryMaterial("metal", color);
  put(roundedBox(wide, len, 0.016, 0.006), m, [x, y, z + 0.034]);
  for (const s of [-1, 1]) {
    const cy = y + s * (len / 2 - 0.05);
    put(rod(0.014, 0.005), m, [x, cy, z + 0.002], [Math.PI / 2, 0, 0]);
    put(rod(0.008, 0.024), m, [x, cy, z + 0.006], [Math.PI / 2, 0, 0]);
  }
}

function wardrobe(put: Put, o: PlacedObject, w: number, d: number, h: number, style: string) {
  const wood = libraryMaterial(o.material!, o.color!);
  const dark = libraryMaterial(o.material!, shade(o.color!, 0.6));
  const front = gloss(o.second ?? "#f1eee9");
  const z = d / 2;
  const loft = h > 2.35 ? Math.max(2.05, h - 0.62) : h - 0.04;
  // carcass, its sides and top showing as a frame
  board(put, wood, -w / 2, w / 2, 0, h, -d / 2, z - 0.022, 0.003);
  for (const s of [-1, 1]) board(put, wood, s < 0 ? -w / 2 : w / 2 - 0.022, s < 0 ? -w / 2 + 0.022 : w / 2, 0, h, z - 0.022, z + 0.002);
  board(put, wood, -w / 2 + 0.022, w / 2 - 0.022, h - 0.045, h, z - 0.022, z + 0.002);
  board(put, dark, -w / 2 + 0.022, w / 2 - 0.022, 0, 0.075, z - 0.022, z - 0.008);
  board(put, gap, -w / 2 + 0.022, w / 2 - 0.022, 0.075, h - 0.045, z - 0.0215, z - 0.016);
  const [x0, W] = [-w / 2 + 0.024, w - 0.048];
  const sliding = style === "sliding";
  const n = sliding ? (W > 2.6 ? 3 : 2) : Math.max(2, Math.round(W / 0.47));
  const dw = W / n;
  const shutter = (i: number, y0: number, y1: number, m: THREE.Material, out = 0) => board(put, m, x0 + dw * i + 0.0015, x0 + dw * (i + 1) - 0.0015, y0 + 0.0015, y1 - 0.0015, z - 0.016 + out, z + 0.002 + out, 0.0025);
  // lofts above
  if (loft < h - 0.1) {
    const m = Math.max(2, Math.round(W / 0.47));
    const lw = W / m;
    for (let i = 0; i < m; i++) {
      board(put, front, x0 + lw * i + 0.0015, x0 + lw * (i + 1) - 0.0015, loft + 0.012, h - 0.048, z - 0.016, z + 0.002, 0.0025);
      if (style === "gloss") put(rod(0.011, 0.022), libraryMaterial("metal", GOLD), [x0 + lw * (i + (i % 2 ? 0.1 : 0.9)), loft + 0.08, z], [Math.PI / 2, 0, 0]);
    }
    board(put, wood, x0, x0 + W, loft - 0.004, loft + 0.01, z - 0.016, z + 0.004);
  }
  const top = loft - 0.006;
  if (sliding) {
    for (let i = 0; i < n; i++) {
      const out = i % 2 ? 0 : 0.016;
      const [a, b] = [x0 + dw * i + 0.002, x0 + dw * (i + 1) - 0.002];
      const [m0, m1] = [top * 0.42, top * 0.42 + 0.36];
      shutter(i, 0.078, m0, front, out);
      shutter(i, m1, top, front, out);
      // ribbed band across the middle
      board(put, dark, a, b, m0, m1, z - 0.016 + out, z - 0.006 + out);
      const k = Math.round((b - a) / 0.03);
      for (let j = 0; j < k; j++) put(roundedBox(0.02, m1 - m0 - 0.012, 0.014, 0.006), wood, [a + ((b - a) * (j + 0.5)) / k, (m0 + m1) / 2, z + 0.001 + out]);
      for (const x of [a + 0.012, b - 0.012]) board(put, wood, x - 0.012, x + 0.012, 0.078, top, z + 0.002 + out, z + 0.008 + out);
    }
    return;
  }
  const base = style === "gloss" ? 0.52 : 0.078;
  for (let i = 0; i < n; i++) {
    if (base > 0.1) shutter(i, 0.078, base, wood);
    shutter(i, base, top, front);
    // handles meet in pairs
    const x = x0 + dw * (i + (i % 2 === 0 && i < n - 1 ? 0.92 : 0.08));
    if (style === "flush") handle(put, x, 1.08, 0.46, z, COPPER, 0.026);
    else if (style === "gloss") handle(put, x, 0.9, 0.62, z, GOLD);
    else handle(put, x, 1.12, 0.52, z, "#6b5038", 0.018);
  }
  if (style !== "curve") return;
  // ribs behind a lit curve: top of the first door, foot of the last one
  const H = Math.min(0.95, (top - base) * 0.45);
  for (const [i, up] of [[0, true], [n - 1, false]] as const) {
    const a = x0 + dw * i + 0.004;
    const k = Math.round((dw - 0.008) / 0.026);
    const pitch = (dw - 0.008) / k;
    const drop = (t: number) => H * (1 - Math.sqrt(Math.max(0, 1 - (1 - t) ** 2)));
    const px = (t: number) => (up ? a + t * (dw - 0.008) : a + (1 - t) * (dw - 0.008));
    for (let j = 0; j < k; j++) {
      const t = (j + 0.5) / k;
      const len = drop(t);
      if (len < 0.01) continue;
      put(roundedBox(pitch, len, 0.006, 0.002), dark, [px(t), up ? top - len / 2 : base + len / 2, z + 0.004], undefined, false);
      put(roundedBox(pitch * 0.62, len, 0.014, 0.005), wood, [px(t), up ? top - len / 2 : base + len / 2, z + 0.012]);
    }
    const line = Array.from({ length: 41 }, (_, j) => {
      const t = (j / 40) ** 1.8;
      return [px(t), up ? top - drop(t) - 0.004 : base + drop(t) + 0.004, z + 0.021] as [number, number, number];
    });
    put(tube(line, 0.007), glowMaterial(WARM, 6), [0, 0, 0], undefined, false);
  }
}

function litMirror(put: Put, w: number, h: number, x: number, y: number, z: number, r: number) {
  put(roundPlate(w + 0.05, h + 0.05, r + 0.02), haloMaterial(WARM, 1), [x, y, z - 0.004], undefined, false);
  put(roundPlate(w, h, r), mirror, [x, y, z], undefined, false);
  put(tube(loop(w, h, r), 0.007, true), glowMaterial(WARM, 6), [x, y, z], undefined, false);
}
function bottles(put: Put, x: number, y: number, z: number) {
  put(roundedBox(0.24, 0.012, 0.13, 0.004), gloss("#efece6"), [x, y + 0.006, z]);
  for (const [k, c] of [[-0.07, "#2b2522"], [-0.02, "#b08d57"], [0.05, "#5a3a2a"]] as const) {
    put(roundedBox(0.035, 0.07, 0.03, 0.006), gloss(c), [x + k, y + 0.047, z]);
    put(rod(0.009, 0.022), libraryMaterial("metal", GOLD), [x + k, y + 0.082, z]);
  }
}
function stool(put: Put, x: number, z: number, color: string) {
  put(cushion(0.38, 0.11, 0.38, 0.05, 0.012), libraryMaterial("boucle", color), [x, 0.4, z]);
  put(lathe([[0, 0], [0.13, 0], [0.16, 0.34], [0, 0.34]], 32), libraryMaterial("linen", shade(color, 0.85)), [x, 0, z]);
}

function dresser(put: Put, o: PlacedObject, w: number, d: number, h: number, style: string) {
  const wood = libraryMaterial(o.material!, o.color!);
  const front = gloss(o.second ?? "#f1eee9");
  const top = gloss("#efece6");
  const y = 0.76;
  if (style === "niche") {
    const t = 0.04;
    for (const s of [-1, 1]) board(put, wood, s < 0 ? -w / 2 : w / 2 - t, s < 0 ? -w / 2 + t : w / 2, 0, h, -d / 2, d / 2);
    board(put, wood, -w / 2 + t, w / 2 - t, 0, h, -d / 2, -d / 2 + 0.03);
    board(put, wood, -w / 2 + t, w / 2 - t, h - 0.34, h, -d / 2 + 0.03, d / 2);
    // drawers under a stone top
    board(put, front, -w / 2 + t, -0.0015, y - 0.2, y - 0.02, -d / 2 + 0.03, d / 2 - 0.02);
    board(put, front, 0.0015, w / 2 - t, y - 0.2, y - 0.02, -d / 2 + 0.03, d / 2 - 0.02);
    for (const s of [-1, 1]) put(roundedBox(0.16, 0.01, 0.014, 0.003), libraryMaterial("metal", GOLD), [s * w * 0.22, y - 0.05, d / 2 - 0.012]);
    board(put, top, -w / 2 + t, w / 2 - t, y - 0.02, y, -d / 2 + 0.03, d / 2 - 0.005);
    const mh = h - 0.34 - y - 0.22;
    litMirror(put, Math.min(0.62, w - 0.26), mh, 0.03, y + 0.11 + mh / 2, -d / 2 + 0.045, 0.09);
    // light line up the left side
    put(roundedBox(0.012, h - 0.42, 0.006, 0.002), glowMaterial(WARM, 6), [-w / 2 + t + 0.004, (h - 0.42) / 2 + 0.04, d / 2 - 0.12], [0, Math.PI / 2, 0], false);
    put(disc(0.035, 0.006), glowMaterial(WARM, 6), [0, h - 0.346, 0.02], undefined, false);
    bottles(put, -w * 0.18, y, 0.02);
    vase(put, w * 0.27, y, -0.02, 0.8, "#e4d5cf");
    stool(put, 0, d / 2 - 0.12, o.second ?? "#cfc4b4");
    return;
  }
  // hung desk with a rounded mirror cabinet
  board(put, wood, -w / 2, w / 2, y - 0.03, y, -d / 2, d / 2, 0.012);
  board(put, front, -w / 2 + 0.01, w / 2 - 0.09, y - 0.16, y - 0.032, -d / 2, d / 2 - 0.015, 0.004);
  board(put, wood, w / 2 - 0.09, w / 2, y - 0.16, y - 0.03, -d / 2, d / 2, 0.012);
  const [mw, mh, my] = [Math.min(0.62, w * 0.7), 1.0, 1.5];
  put(cushion(mw, mh, 0.05, 0.024), wood, [0, my, -d / 2 + 0.026]);
  put(roundPlate(mw * 0.46, mh - 0.06, 0.03), mirror, [mw * 0.24, my, -d / 2 + 0.054], undefined, false);
  for (let i = 0; i < 5; i++) {
    const sy = my - mh / 2 + 0.06 + i * 0.19;
    board(put, wood, -mw / 2 + 0.02, -0.005, sy, sy + 0.015, -d / 2 + 0.05, -d / 2 + 0.15);
    if (i > 0) {
      const x = -mw * 0.235;
      put(roundedBox(mw * 0.41, 0.006, 0.008, 0.002), glowMaterial("#ffce86", 4), [x, sy - 0.003, -d / 2 + 0.126], undefined, false);
      wash(put, mw * 0.43, 0.17, [x, sy - 0.085, -d / 2 + 0.054], [0, 0, Math.PI], 0.49);
    }
    if (i < 4) vase(put, -mw * 0.33 + (i % 2) * 0.1, sy + 0.015, -d / 2 + 0.1, 0.42, ["#e9e4da", "#4a4643", "#b58a4a", "#8c9279"][i]);
    else {
      vase(put, -mw * 0.25, sy + 0.015, -d / 2 + 0.10, 0.51, "#837954");
      plant(put, pothos(0.045, 0.45), [-mw * 0.25, sy + 0.13, -d / 2 + 0.10]);
    }
  }
  wash(put, mw, 0.3, [0, my + mh / 2 + 0.15, -d / 2 + 0.004], [0, 0, 0], 0.4);
  // table lamp
  put(lathe([[0, 0], [0.04, 0], [0.055, 0.016], [0.062, 0.043], [0.064, 0.068], [0.057, 0.105], [0.043, 0.131], [0.015, 0.145], [0.013, 0.18], [0, 0.18]]), gloss("#efe6d8"), [w * 0.34, y, -0.04]);
  put(lathe([[0.098, 0], [0.101, 0.003], [0.067, 0.129], [0.064, 0.131]], 56), glowMaterial("#ffcc89", 3.15), [w * 0.34, y + 0.17, -0.04], undefined, false);
  put(sheet(0.58, 0.36), poolMaterial("#ffb665", 1.24), [w * 0.34, y + 0.003, 0], [-Math.PI / 2, 0, 0], false);
  put(sheet(0.72, 0.76), poolMaterial("#ffc474", 0.88), [w * 0.34, y + 0.24, -d / 2 + 0.005], undefined, false);
  bottles(put, -w * 0.3, y, 0);
  stool(put, 0, d / 2 - 0.05, o.second ?? "#cfc4b4");
}

/** Whole television wall: ribs above, marble between lit shelves, long hung unit. */
export function tvWall(put: Put, o: PlacedObject, w: number, d: number, h: number, screen: THREE.Material) {
  const wood = libraryMaterial(o.material!, o.color!);
  const dark = libraryMaterial(o.material!, shade(o.color!, 0.55));
  const stone = libraryMaterial("marble_white", "#efece7", { polish: true });
  const top = gloss(o.second ?? "#f1ede6");
  const back = -d / 2;
  const tower = w >= 2.3 ? 0.34 : 0;
  const [u0, u1] = [0.17, 0.47];
  const band = h - 0.55;
  // ribs across the top
  board(put, dark, -w / 2, w / 2, band, h, back, back + 0.26);
  const k = Math.round(w / 0.055);
  for (let i = 0; i < k; i++) put(roundedBox(0.032, h - band - 0.004, 0.03, 0.004), wood, [-w / 2 + (w * (i + 0.5)) / k, (h + band) / 2, back + 0.272]);
  // marble and the light behind its edges
  const mw = w - 2 * tower;
  board(put, stone, -mw / 2, mw / 2, u1, band, back, back + 0.06);
  put(roundedBox(mw - 0.04, 0.01, 0.014, 0.003), glowMaterial(WARM, 6), [0, band - 0.007, back + 0.075], undefined, false);
  wash(put, mw, 0.38, [0, band - 0.19, back + 0.063], [0, 0, Math.PI], 1.2);
  for (const s of [-1, 1]) {
    put(roundedBox(0.01, band - u1 - 0.06, 0.012, 0.003), glowMaterial(WARM, 5), [s * (mw / 2 - 0.008), (band + u1) / 2, back + 0.068], undefined, false);
    wash(put, band - u1, 0.3, [s * (mw / 2 - 0.15), (band + u1) / 2, back + 0.064], [0, 0, (s * Math.PI) / 2], 0.45);
  }
  for (const f of [-0.27, 0, 0.27]) put(disc(0.028, 0.005), glowMaterial(WARM, 6), [f * mw, band - 0.006, back + 0.17], undefined, false);
  // shelves on both sides
  if (tower)
    for (const s of [-1, 1]) {
      const [a, b] = s < 0 ? [-w / 2, -w / 2 + tower] : [w / 2 - tower, w / 2];
      board(put, wood, a, b, u1, band, back, back + 0.015);
      for (const x of [a, b - 0.022]) board(put, wood, x, x + 0.022, u1, band, back, back + 0.27);
      const n = 4;
      const step = (band - u1) / n;
      for (let i = 0; i < n; i++) {
        const y = u1 + step * i;
        if (i) board(put, wood, a + 0.022, b - 0.022, y, y + 0.022, back + 0.015, back + 0.265);
        put(disc(0.02, 0.004), glowMaterial(WARM, 6), [(a + b) / 2, y + step - 0.006, back + 0.15], undefined, false);
        wash(put, tower - 0.05, step * 0.9, [(a + b) / 2, y + step * 0.55, back + 0.018], [0, 0, Math.PI], 0.8);
        trinket(put, i + (s < 0 ? 0 : 2), (a + b) / 2, y + (i ? 0.022 : 0), back + 0.14, tower - 0.06);
      }
    }
  // the hung unit
  board(put, wood, -w / 2, w / 2, u0, u1 - 0.022, back, d / 2 - 0.02);
  const n = Math.max(3, Math.round(w / 0.6));
  const mid = Math.floor(n / 2);
  const dw = w / n;
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + dw * i;
    if (i === mid) {
      board(put, gap, x + 0.02, x + dw - 0.02, u0 + 0.02, u1 - 0.04, d / 2 - 0.02, d / 2 - 0.014);
      board(put, wood, x + 0.02, x + dw - 0.02, (u0 + u1) / 2 - 0.02, (u0 + u1) / 2 - 0.006, d / 2 - 0.02, d / 2 - 0.004);
      board(put, libraryMaterial("paint", "#1f1f20", { polish: true }), x + 0.08, x + dw - 0.12, (u0 + u1) / 2 - 0.006, (u0 + u1) / 2 + 0.04, d / 2 - 0.02, d / 2 - 0.006);
      continue;
    }
    const half = (u0 + u1 - 0.022) / 2;
    board(put, wood, x + 0.002, x + dw - 0.002, u0 + 0.002, half - 0.006, d / 2 - 0.02, d / 2, 0.003);
    board(put, wood, x + 0.002, x + dw - 0.002, half + 0.006, u1 - 0.026, d / 2 - 0.02, d / 2, 0.003);
    board(put, gap, x + 0.002, x + dw - 0.002, half - 0.006, half + 0.006, d / 2 - 0.02, d / 2 - 0.012);
  }
  board(put, top, -w / 2 - 0.01, w / 2 + 0.01, u1 - 0.022, u1 + 0.012, back, d / 2 + 0.012, 0.004);
  put(roundedBox(w - 0.1, 0.01, 0.02, 0.003), glowMaterial(WARM, 6), [0, u0 - 0.007, d / 2 - 0.08], undefined, false);
  wash(put, w - 0.05, 0.72, [0, 0.02, -d / 2 + 0.38], [-Math.PI / 2, 0, Math.PI], 0.45);
  // television and soundbar
  const tw = Math.min(1.45, mw * 0.72);
  const th = tw * 0.565;
  const ty = Math.min(band - 0.24 - th / 2, Math.max(1.16, u1 + 0.24 + th / 2));
  const black = libraryMaterial("metal", "#2b2a29");
  put(roundedBox(tw, th, 0.03, 0.006), black, [0, ty, back + 0.095]);
  put(roundedBox(tw - 0.012, th - 0.012, 0.004, 0.001), screen, [0, ty, back + 0.112]);
  put(roundedBox(tw * 0.62, 0.06, 0.07, 0.012), libraryMaterial("paint", "#222223"), [0, u1 + 0.075, back + 0.11]);
  if (mw > 1.44) {
    vase(put, -mw / 2 + 0.14, u1 + 0.012, back + 0.18, 0.82, "#ab9375");
    plant(put, pothos(0.057, 0.3), [-mw / 2 + 0.14, u1 + 0.20, back + 0.18]);
    put(ringVase, gloss("#ece2cd"), [-mw / 2 + 0.33, u1 + 0.098, back + 0.18], [0, 0.3, 0]);
  }
}

/** Width of the hung bedside tables on each side of a cane bed. */
export const WING = 0.46;

// One repeat per stitched cell. UVs follow the sheet around the bed,
// including the sides. A real texture also works in the photo renderer.
function quiltFabric(color: string) {
  const key = "quilt|" + color;
  const old = cache.get(key);
  if (old) return old;
  const size = 128;
  const pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const edge = Math.min(x, y, size - 1 - x, size - 1 - y);
    const seam = 0.14 * Math.exp(-edge / 6) + (edge < 2 ? 0.28 : 0);
    const fibre = Math.sin((x + y) * Math.PI / 2) * 0.045 + Math.cos(y * Math.PI) * 0.02;
    const thread = edge === 0 && (x + y) % 9 < 5 ? 0.21 : 0;
    const tone = Math.round(235 * (1 - seam + fibre + thread));
    pixels.set([tone, tone, tone, 255], (y * size + x) * 4);
  }
  const map = new THREE.DataTexture(pixels, size, size);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.anisotropy = 8;
  map.generateMipmaps = map.needsUpdate = true;
  const material = new THREE.MeshPhysicalMaterial({
    map, color, roughness: 0.94, sheen: 0.32, sheenRoughness: 0.86, sheenColor: color,
    bumpMap: map, bumpScale: 0.085,
  });
  cache.set(key, material);
  return material;
}

/** The woven throw follows the crown of the duvet and hangs over both edges. */
function bedThrow(width: number) {
  const key = `throw|${width.toFixed(3)}`;
  const known = planes.get(key);
  if (known) return known;
  const half = Math.max(0.1, width / 2);
  const radius = 0.085;
  const flat = half - 0.055;
  // Four intervals across each stitched pocket. Displace along the fold
  // normal so the quilting follows the cloth all the way down both sides.
  const cols = Math.min(38, Math.round((flat + 0.31) * 27));
  const g = new THREE.PlaneGeometry(2 * (flat + 0.31), 0.62, 4 * cols, 40).rotateX(-Math.PI / 2);
  const p = g.getAttribute("position");
  const uv = g.getAttribute("uv");
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    const edge = Math.max(0, Math.abs(x) - flat);
    const angle = Math.min(Math.PI / 2, edge / radius);
    const wave = Math.sin(z * 35 - x * 3) + 0.45 * Math.sin(z * 52 + x * 9);
    const u = uv.getX(i), v = uv.getY(i);
    uv.setXY(i, u * cols, v * 10);
    const pocket = Math.abs(Math.sin(u * cols * Math.PI) * Math.sin(v * 10 * Math.PI));
    const quilting = 0.006 * Math.sqrt(pocket) + 0.001 * Math.sin(146 * x + z * 23) * pocket;
    const fold = wave * (0.006 + edge * 0.016) + 0.004 * Math.cos(x * 14 + z * 6) + quilting;
    const crown = 0.023 * Math.max(0, 1 - (x / half) ** 2);
    const down = Math.max(0, edge - Math.PI * radius / 2);
    const side = Math.min(flat, Math.abs(x)) + (radius + fold) * Math.sin(angle);
    const top = 0.582 + crown - radius + (radius + fold) * Math.cos(angle) - down;
    p.setXYZ(i, Math.sign(x) * side, top, z + 0.016 * Math.sin(x * 5 + 0.5) + 0.014 * x);
  }
  g.computeVertexNormals();
  planes.set(key, g);
  return g;
}

function bed(put: Put, o: PlacedObject, w: number, d: number, h: number, style: string, accent: string) {
  const wood = libraryMaterial(o.material!, o.color!);
  const white = libraryMaterial("linen", "#f3f0ea");
  const second = o.second ?? "#a39d95";
  const bw = style === "cane" ? w - 2 * WING : w - 0.04;
  const back = -d / 2;
  const H = Math.max(0.95, h);
  // platform, mattress, duvet turned back below the pillows
  board(put, wood, -bw / 2, bw / 2, 0.05, 0.3, back + 0.08, d / 2, 0.02);
  board(put, gap, -bw / 2 + 0.06, bw / 2 - 0.06, 0, 0.05, back + 0.1, d / 2 - 0.08);
  put(cushion(bw - 0.05, 0.24, d - 0.14, 0.06, 0.006), white, [0, 0.4, 0.03]);
  const len = d * 0.68;
  put(cushion(bw + 0.02, 0.2, len, 0.07, 0.022, 0.008), white, [0, 0.455, d / 2 - len / 2 - 0.015]);
  put(cushion(bw + 0.022, 0.07, 0.24, 0.034, 0.012), white, [0, 0.555, d / 2 - len + 0.1]);
  // throw across the foot
  const cover = style === "panelled" || style === "upholstered" ? accent : second;
  put(bedThrow(bw), quiltFabric(shade(cover, 1.2)), [0, 0, d / 2 - 0.62]);
  const pw = bw > 1.3 ? Math.min(0.74, bw / 2 - 0.06) : bw - 0.2;
  const sides = bw > 1.3 ? [-1, 1] : [0];
  for (const s of sides) {
    put(cushion(pw, 0.17, 0.46, 0.08, 0.04), libraryMaterial("linen", style === "cane" ? shade(second, 0.95) : "#ece7de"), [s * (bw / 4), 0.68, back + 0.27], [0.95, s * 0.03, 0]);
    put(cushion(pw * 0.94, 0.15, 0.42, 0.07, 0.04), white, [s * (bw / 4), 0.64, back + 0.44], [0.75, -s * 0.05, 0]);
  }
  if (bw > 1.3) {
    put(pillow(0.43, 0.17), libraryMaterial("boucle", shade(accent, 1)), [-0.22, 0.74, back + 0.62], [-0.32, 0.21, 0.075]);
    put(pillow(0.4, 0.16), libraryMaterial("weave", second), [0.21, 0.728, back + 0.65], [-0.39, -0.12, -0.08]);
  }
  if (style === "cane") {
    const cane = libraryMaterial("weave", "#cdb994");
    board(put, wood, -bw / 2, bw / 2, 0.28, H - 0.12, back, back + 0.05, 0.01);
    board(put, wood, -bw / 2, bw / 2, H - 0.05, H, back, back + 0.05, 0.01);
    const n = Math.round(bw / 0.12);
    for (let i = 0; i <= n; i++) put(roundedBox(0.03, 0.08, 0.035, 0.003), wood, [-bw / 2 + 0.02 + ((bw - 0.04) * i) / n, H - 0.085, back + 0.025]);
    for (const s of [-1, 1]) {
      const x = s * (bw / 2 + WING / 2);
      put(cushion(WING - 0.01, H - 0.24, 0.045, 0.02), wood, [x, (H + 0.24) / 2, back + 0.024]);
      put(roundPlate(WING - 0.1, H - 0.34, 0.07), cane, [x, (H + 0.24) / 2, back + 0.049]);
      // hung bedside table
      board(put, wood, x - WING / 2 + 0.03, x + WING / 2 - 0.03, 0.42, 0.6, back + 0.05, back + 0.4, 0.012);
      put(roundPlate(WING - 0.14, 0.1, 0.02), cane, [x, 0.51, back + 0.402]);
      if (s < 0) vase(put, x, 0.6, back + 0.2, 0.8, "#2f2c2a");
      else books(put, x - 0.07, 0.6, back + 0.18, 4);
    }
  } else {
    const cloth = libraryMaterial("linen", second);
    const n = style === "panelled" ? Math.max(3, Math.round(w / 0.34)) : 1;
    const top = style === "panelled" ? H + 0.12 : H;
    board(put, wood, -w / 2, w / 2, 0.05, top - 0.02, back, back + 0.03, 0.004);
    for (let i = 0; i < n; i++) put(cushion(w / n - 0.006, top - 0.3, 0.085, 0.026, 0, 0.012), cloth, [-w / 2 + (w * (i + 0.5)) / n, 0.3 + (top - 0.3) / 2, back + 0.066]);
  }
}

function wallLight(put: Put, o: PlacedObject, d: number, h: number, style: string) {
  const metal = libraryMaterial("metal", o.color!);
  const z = -d / 2;
  put(disc(0.045, 0.016), metal, [0, h / 2, z], [Math.PI / 2, 0, 0]);
  if (style === "wave") {
    put(tube(loop(0.1, h, 0.05), 0.006, true), metal, [0, h / 2, z + 0.05]);
    const S = Array.from({ length: 13 }, (_, i) => [0.075 * Math.sin((i / 12) * Math.PI * 2) * 1.1, h * (0.1 + (0.8 * i) / 12), z + 0.05] as [number, number, number]);
    put(tube(S, 0.011), glowMaterial("#ffe2b4", 4), [0, 0, 0], undefined, false);
  } else {
    put(rod(0.006, h), metal, [0, 0, z + 0.035]);
    put(roundedBox(0.012, h, 0.012, 0.004), glowMaterial("#ffe2b4", 5), [0, h / 2, z + 0.052], undefined, false);
  }
  put(sheet(0.95, h * 2.1), poolMaterial(WARM, 2.6), [0, h / 2, z + 0.006], undefined, false);
}

/** Louvred shoe cabinet with a wood top and an open rack below. */
function shoeCabinet(put: Put, o: PlacedObject, w: number, d: number, h: number) {
  const wood = libraryMaterial(o.material!, o.color!);
  const paint = libraryMaterial("paint", o.second ?? "#a5a29b", { polish: true });
  board(put, wood, -w / 2 - 0.01, w / 2 + 0.01, h - 0.035, h, -d / 2, d / 2 + 0.012, 0.004);
  board(put, paint, -w / 2, w / 2, 0.24, h - 0.035, -d / 2, d / 2 - 0.02);
  for (const s of [-1, 1]) board(put, paint, s < 0 ? -w / 2 : w / 2 - 0.02, s < 0 ? -w / 2 + 0.02 : w / 2, 0, 0.24, -d / 2, d / 2);
  board(put, wood, -w / 2 + 0.02, w / 2 - 0.02, 0.03, 0.05, -d / 2, d / 2 - 0.01);
  board(put, wood, -w / 2 + 0.02, w / 2 - 0.02, 0.03, 0.24, -d / 2, -d / 2 + 0.01);
  const n = Math.max(1, Math.round(w / 0.42));
  const dw = w / n;
  const [y0, y1] = [0.245, h - 0.04];
  for (let i = 0; i < n; i++) {
    const [a, b] = [-w / 2 + dw * i + 0.002, -w / 2 + dw * (i + 1) - 0.002];
    for (const [c0, c1, e0, e1] of [[a, b, y0, y0 + 0.05], [a, b, y1 - 0.05, y1], [a, a + 0.045, y0 + 0.05, y1 - 0.05], [b - 0.045, b, y0 + 0.05, y1 - 0.05]]) board(put, paint, c0, c1, e0, e1, d / 2 - 0.02, d / 2);
    const m = Math.floor((y1 - y0 - 0.1) / 0.032);
    for (let j = 0; j < m; j++) put(roundedBox(b - a - 0.09, 0.03, 0.006, 0.002), paint, [(a + b) / 2, y0 + 0.066 + j * 0.032, d / 2 - 0.012], [-0.6, 0, 0]);
    put(rod(0.01, 0.02), libraryMaterial("metal", "#3a3836"), [i % 2 ? a + 0.022 : b - 0.022, (y0 + y1) / 2, d / 2], [Math.PI / 2, 0, 0]);
    // a pair of shoes
    for (const s of [-1, 1]) put(cushion(0.075, 0.07, 0.23, 0.03), libraryMaterial("leather", i % 2 ? "#2c2623" : "#8a6446"), [(a + b) / 2 + s * 0.05, 0.085, 0.02]);
  }
  vase(put, -w * 0.28, h, 0, 0.9, "#e9e4da");
  put(roundedBox(0.2, 0.025, 0.14, 0.004), libraryMaterial("paint", "#d8cfc0"), [w * 0.22, h + 0.0125, 0]);
}

const glassy = new Map<string, THREE.MeshPhysicalMaterial>();
/** Material of a shape in a piece made to order. */
function partMaterial(name: string, color: string): THREE.Material {
  if (name === "light") return glowMaterial(color, 3.5);
  if (name === "mirror") return mirror;
  if (name === "gloss") return gloss(color);
  if (name !== "glass") return libraryMaterial(name, color);
  let m = glassy.get(color);
  if (!m) glassy.set(color, (m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.04, transparent: true, opacity: 0.28, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false })));
  return m;
}
const solids = new Map<string, THREE.BufferGeometry>();
function solid(shape: string, w: number, h: number, d: number): THREE.BufferGeometry {
  if (shape === "soft") return cushion(w, h, d, Math.max(0.004, Math.min(w, h, d) * 0.32), Math.min(0.03, h * 0.12));
  const k = [shape, w.toFixed(3), h.toFixed(3), d.toFixed(3)].join("|");
  let g = solids.get(k);
  if (!g) {
    if (shape === "cylinder") g = new THREE.CylinderGeometry(0.5, 0.5, 1, 40).scale(w, h, d);
    else if (shape === "cone") g = new THREE.ConeGeometry(0.5, 1, 40).scale(w, h, d);
    else if (shape === "sphere") g = new THREE.SphereGeometry(0.5, 32, 22).scale(w, h, d);
    else {
      // a ring standing upright, as thick as it is deep
      const t = Math.max(0.002, Math.min(d, w * 0.45, h * 0.45) / 2);
      g = new THREE.TorusGeometry(0.5, t / Math.max(w, h), 14, 56).scale(w - 2 * t, h - 2 * t, Math.max(w, h));
    }
    solids.set(k, g);
  }
  return g;
}
/** A piece made to order: simple shapes, each turned about its own middle. */
function madePiece(put: Put, o: PlacedObject) {
  // a lamp does not stand in its own light
  const lamp = (o.elevation ?? 0) > 1.1 && (o.parts ?? []).some((p) => p.material === "light");
  for (const p of o.parts ?? []) {
    const m = partMaterial(p.material, p.color);
    const cast = p.material !== "light" && p.material !== "glass" && !lamp && (o.elevation ?? 0) < 1.9;
    const turn: [number, number, number] = [(p.tilt * Math.PI) / 180, (p.turn * Math.PI) / 180, (p.lean * Math.PI) / 180];
    const spin = new THREE.Euler(turn[0], turn[1], turn[2], "YXZ");
    const mid = new THREE.Vector3(p.x, p.y + p.h / 2, p.z);
    /** A box inside the part, from its middle. */
    const bit = (x: number, y: number, z: number, w: number, h: number, d: number) => {
      if (w < 0.001 || h < 0.001 || d < 0.001) return;
      const at = new THREE.Vector3(x, y, z).applyEuler(spin).add(mid);
      put(roundedBox(Math.max(w, 0.004), Math.max(h, 0.004), Math.max(d, 0.004), 0.003), m, [at.x, at.y, at.z], turn, cast);
    };
    const { w, h, d } = p;
    if (p.shape === "box") bit(0, 0, 0, w, h, d);
    else if (p.shape === "frame") {
      const t = Math.min(0.05, Math.max(0.012, Math.min(w, h) * 0.06));
      for (const s of [-1, 1]) {
        bit((s * (w - t)) / 2, 0, 0, t, h, d);
        bit(0, (s * (h - t)) / 2, 0, w - 2 * t, t, d);
      }
    } else if (p.shape === "slats") {
      // upright ribs side by side, or boards above each other when it is low and wide in depth
      const n = Math.min(80, Math.max(2, Math.round(w / 0.05)));
      for (let i = 0; i < n; i++) bit(-w / 2 + (w * (i + 0.5)) / n, 0, 0, (w / n) * 0.55, h, d);
    } else if (p.shape === "grid") {
      const [nx, ny] = [Math.min(16, Math.max(2, Math.round(w / 0.12))), Math.min(20, Math.max(2, Math.round(h / 0.12)))];
      for (let i = 0; i <= nx; i++) bit(-w / 2 + 0.006 + ((w - 0.012) * i) / nx, 0, 0, 0.012, h, d);
      for (let i = 0; i <= ny; i++) bit(0, -h / 2 + 0.006 + ((h - 0.012) * i) / ny, 0, w, 0.012, d * 0.96);
    } else put(solid(p.shape, w, h, d), m, [mid.x, mid.y, mid.z], turn, cast);
  }
}

/** Boxes, cabinets or shelves on the wall. `h` starts at the lower edge. */
function wallStorage(put: Put, o: PlacedObject, w: number, d: number, h: number, look: string) {
  const [style, lit] = look.split("-");
  const wood = libraryMaterial(o.material!, o.color!);
  const inside = o.second ? libraryMaterial("paint", o.second) : wood;
  const door = o.second ? gloss(o.second) : wood;
  const t = 0.02;
  const [nx, ny] = [Math.max(1, Math.round(w / 0.4)), Math.max(1, Math.round(h / 0.36))];
  const [cw, ch] = [w / nx, h / ny];
  /** Light from the upper inner edge onto the back. */
  const shine = (x0: number, x1: number, y0: number, y1: number) => {
    if (!lit) return;
    put(roundedBox(x1 - x0 - 0.02, 0.006, 0.01, 0.002), glowMaterial(WARM, 6), [(x0 + x1) / 2, y1 - 0.004, -d / 2 + 0.04], undefined, false);
    wash(put, x1 - x0, (y1 - y0) * 0.95, [(x0 + x1) / 2, y1 - (y1 - y0) * 0.475, -d / 2 + 0.0145], [0, 0, Math.PI], 0.6);
  };
  /** Something that fits the height of the cell. */
  const show = (i: number, x: number, y: number, cell: number, wide: number) => trinket(put, cell > 0.27 ? i : 2, x, y, 0.0, Math.min(wide, 0.36));
  if (style === "boards") {
    for (let j = 0; j < ny; j++) {
      // every second board starts further in
      const cut = ny > 1 && w > 0.5 ? w * 0.22 : 0;
      const [x0, x1] = [-w / 2 + (j % 2 ? cut : 0), w / 2 - (j % 2 ? 0 : cut)];
      const y = ch * j;
      board(put, wood, x0, x1, y, y + 0.032, -d / 2, d / 2 - 0.02, 0.004);
      if (lit) {
        put(roundedBox(x1 - x0 - 0.04, 0.006, 0.01, 0.002), glowMaterial(WARM, 6), [(x0 + x1) / 2, y - 0.002, -d / 2 + 0.03], undefined, false);
        wash(put, x1 - x0, 0.22, [(x0 + x1) / 2, y - 0.11, -d / 2 + 0.004], [0, 0, Math.PI], 0.5);
      }
      const n = Math.max(1, Math.floor((x1 - x0) / 0.42));
      for (let i = 0; i < n; i++) show(i + j, x0 + ((x1 - x0) * (i + 0.5)) / n, y + 0.032, ch - 0.032, (x1 - x0) / n - 0.06);
    }
    return;
  }
  const own = style === "cubes" ? 0.018 : 0;
  if (!own) {
    board(put, inside, -w / 2 + 0.004, w / 2 - 0.004, 0.004, h - 0.004, -d / 2, -d / 2 + 0.012);
    for (let i = 0; i <= nx; i++) {
      const x = i === 0 ? -w / 2 : i === nx ? w / 2 - t : -w / 2 + cw * i - t / 2;
      board(put, wood, x, x + t, 0, h, -d / 2, d / 2);
    }
    for (let j = 0; j <= ny; j++) {
      const y = j === 0 ? 0 : j === ny ? h - t : ch * j - t / 2;
      board(put, wood, -w / 2 + t, w / 2 - t, y, y + t, -d / 2, d / 2 - 0.002);
    }
  }
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < ny; j++) {
      const [a, b, y0, y1] = [-w / 2 + cw * i, -w / 2 + cw * (i + 1), ch * j, ch * (j + 1)];
      if (own) {
        const [p, q, r, s] = [a + own, b - own, y0 + own, y1 - own];
        const z = d / 2 - ((i + j) % 2 ? 0.05 : 0);
        board(put, inside, p, q, r, s, -d / 2, -d / 2 + 0.012);
        for (const [x0, x1, e0, e1] of [[p, q, r, r + t], [p, q, s - t, s], [p, p + t, r + t, s - t], [q - t, q, r + t, s - t]]) board(put, wood, x0, x1, e0, e1, -d / 2, z);
      } else if (style === "closed" || (style === "mixed" && (i + 2 * j) % 3 === 0 && nx * ny > 1)) {
        // push to open
        board(put, door, a + 0.0025, b - 0.0025, y0 + 0.0025, y1 - 0.0025, d / 2, d / 2 + 0.018, 0.003);
        continue;
      }
      const k = own + t;
      shine(a + k, b - k, y0 + k, y1 - k);
      if ((i + j) % 4 !== 3) show(i + 2 * j, (a + b) / 2, y0 + k, ch - 2 * k, cw - 2 * k);
    }
  if (lit && style === "closed") {
    put(roundedBox(w - 0.03, 0.006, 0.01, 0.002), glowMaterial(WARM, 6), [0, -0.003, -d / 2 + 0.04], undefined, false);
    wash(put, w, 0.3, [0, -0.15, -d / 2 + 0.004], [0, 0, Math.PI], 0.6);
  }
}

/** The meshes of these items; false when the item is not one of them. */
export function builtIn(put: Put, o: PlacedObject, style: string, accent: string): boolean {
  const { width: w, depth: d } = o;
  const h = o.height ?? 2.1;
  const wood = libraryMaterial(o.material!, o.color!);
  switch (o.item) {
    case "wardrobe":
      wardrobe(put, o, w, d, h, style);
      return true;
    case "dresser":
      dresser(put, o, w, d, h, style);
      return true;
    case "bed-king":
    case "bed-queen":
    case "bed-single":
      bed(put, o, w, d, h, style, accent);
      return true;
    case "wall-light":
      wallLight(put, o, d, h, style);
      return true;
    case "custom-piece":
      madePiece(put, o);
      return true;
    case "wall-storage":
      wallStorage(put, o, w, d, o.height ?? 0.75, style);
      return true;
    case "shoe-rack":
      shoeCabinet(put, o, w, d, h);
      return true;
    case "nightstand":
      board(put, wood, -w / 2, w / 2, 0.24, 0.46, -d / 2, d / 2 - 0.018, 0.006);
      board(put, gloss(o.second ?? "#f1eee9"), -w / 2 + 0.015, w / 2 - 0.015, 0.255, 0.445, d / 2 - 0.018, d / 2, 0.003);
      put(roundedBox(0.14, 0.01, 0.014, 0.003), libraryMaterial("metal", GOLD), [0, 0.42, d / 2 + 0.006]);
      put(lathe([[0, 0], [0.05, 0], [0.055, 0.02], [0.018, 0.04], [0.018, 0.2], [0, 0.2]]), libraryMaterial("metal", GOLD), [0, 0.46, 0]);
      put(lathe([[0.12, 0], [0.09, 0.17]], 32), glowMaterial("#ffdcae", 1.6), [0, 0.63, 0], undefined, false);
      return true;
    case "pouf": {
      const f = libraryMaterial(o.material!, o.color!);
      put(lathe([[0, 0], [w / 2 - 0.03, 0], [w / 2 - 0.03, 0.1], [0, 0.1]], 40), libraryMaterial("weave", "#c9b48c"), [0, 0.01, 0]);
      put(lathe([[0, 0], [w / 2 - 0.012, 0], [w / 2 - 0.012, 0.02], [0, 0.02]], 40), libraryMaterial("walnut", "#6b452b"), [0, 0.11, 0]);
      put(lathe([[0, 0.12], [w / 2 - 0.01, 0.13], [w / 2, 0.16], [w / 2, h - 0.05], [w / 2 - 0.015, h - 0.015], [w / 2 - 0.06, h], [0, h + 0.012]], 40), f, [0, 0, 0]);
      return true;
    }
    case "storage-bench": {
      const paint = libraryMaterial("paint", o.second ?? "#a5a29b", { polish: true });
      board(put, paint, -w / 2, w / 2, 0.04, h - 0.08, -d / 2, d / 2 - 0.018);
      board(put, gap, -w / 2 + 0.03, w / 2 - 0.03, 0, 0.04, -d / 2, d / 2 - 0.05);
      const n = Math.max(1, Math.round(w / 0.6));
      for (let i = 0; i < n; i++) board(put, paint, -w / 2 + (w * i) / n + 0.002, -w / 2 + (w * (i + 1)) / n - 0.002, 0.042, h - 0.082, d / 2 - 0.018, d / 2);
      put(cushion(w, 0.08, d + 0.01, 0.025, 0.012), wood, [0, h - 0.04, 0]);
      return true;
    }
    case "bookshelf": {
      if (style !== "lit") return false;
      const t = 0.022;
      const inside = o.second ? libraryMaterial("paint", o.second) : wood;
      for (const s of [-1, 1]) board(put, wood, s < 0 ? -w / 2 : w / 2 - t, s < 0 ? -w / 2 + t : w / 2, 0, h, -d / 2, d / 2);
      board(put, inside, -w / 2 + t, w / 2 - t, 0, h, -d / 2, -d / 2 + 0.012);
      const n = Math.max(3, Math.round(h / 0.42));
      const step = (h - 0.1 - t) / n;
      board(put, wood, -w / 2 + t, w / 2 - t, 0, 0.1, -d / 2, d / 2 - 0.01);
      for (let i = 0; i <= n; i++) {
        const y = 0.1 + step * i;
        board(put, i === n ? wood : inside, -w / 2 + t, w / 2 - t, y, y + t, -d / 2 + 0.012, d / 2 - 0.006);
        if (i === n) continue;
        put(roundedBox(0.01, step - t - 0.01, 0.006, 0.002), glowMaterial(WARM, 6), [-w / 2 + t + 0.004, y + t + (step - t) / 2, -d / 2 + 0.09], [0, Math.PI / 2, 0], false);
        wash(put, step - t, w - 2 * t, [0, y + t + (step - t) / 2, -d / 2 + 0.015], [0, 0, -Math.PI / 2], 0.6);
        trinket(put, i, 0, y + t, 0.01, w - 2 * t);
      }
      return true;
    }
    default:
      return false;
  }
}
