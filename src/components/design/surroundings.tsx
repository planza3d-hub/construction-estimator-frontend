"use client";
// The street the building stands in: footpath and road in front, neighbouring
// houses and trees around the plot, fading into haze. Context only – never measured or priced.
import * as React from "react";
import * as THREE from "three";
import { foliageGeometry, lampBehind, sizedBox, surfaceMaterial } from "@/components/plan3d/realism";
import { sharedTextures } from "@/components/plan3d/objects3d";
import { placeMatrix, type MeshPart } from "@/components/plan3d/merge";
import { Merged } from "@/components/plan3d/merged";
import { YARD } from "@/lib/design/front-fit";

const unitBox = new THREE.BoxGeometry(1, 1, 1);
const trunkGeom = new THREE.CylinderGeometry(0.7, 1, 1, 8);
const tankGeom = new THREE.CylinderGeometry(0.92, 1, 1, 24);

function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const paint = (color: string, roughness = 0.92) => new THREE.MeshStandardMaterial({ color, roughness });

function makeMats() {
  return {
    wall: ["#ece6da", "#d9d2c6", "#e2cfb6", "#c9ced0", "#b98f74"].map((color) => surfaceMaterial("plaster", { color, roughness: 0.93 }, 0.3)),
    trim: [paint("#8d8478"), paint("#5d6064")],
    // the second one is a room with its lamp on in the evening
    window: [0, 1].map(() => new THREE.MeshStandardMaterial({ color: "#33424d", roughness: 0.12, metalness: 0.35, envMapIntensity: 1.4 })),
    frame: [paint("#f0eeea", 0.6)],
    roof: [surfaceMaterial("concrete", { color: "#c4bcae", roughness: 0.95 }, 0.3)],
    tank: [paint("#26282b", 0.55)],
    leaf: ["#d6e0ae", "#c0cf98", "#e2e6b4"].map((color) => new THREE.MeshStandardMaterial({ color, map: sharedTextures().leaf, roughness: 0.95, envMapIntensity: 0.5, userData: { leaf: 0.13 } })),
    trunk: [paint("#6b5440", 1)],
    road: [surfaceMaterial("concrete", { color: "#6d6e71", roughness: 0.96 }, 0.5)],
    line: [paint("#e9e6dc")],
    path: [surfaceMaterial("pavers", { color: "#d8d1c6", roughness: 0.9 }, 0.5)],
    kerb: [surfaceMaterial("concrete", { color: "#cfcac0", roughness: 0.9 }, 0.3)],
    compound: [surfaceMaterial("plaster", { color: "#e2dbcf", roughness: 0.95 }, 0.3)],
    pole: [new THREE.MeshStandardMaterial({ color: "#4a4e52", roughness: 0.5, metalness: 0.6 })],
    lamp: [new THREE.MeshStandardMaterial({ color: "#f3efe4", roughness: 0.4 })],
  };
}

export interface Bounds {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

const PATH = 1.6;
const ROAD = 7;

function layout(b: Bounds, walled: boolean, bare: boolean, inside: boolean, mats: ReturnType<typeof makeMats>): MeshPart[] {
  const r = seeded(4211);
  const out: MeshPart[] = [];
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, material: THREE.Material, rot = 0, cast = true) => {
    const metres = (material.userData.metres as number | undefined) ?? 0;
    out.push(
      metres
        ? { geometry: sizedBox(w, h, d, metres), material, cast, matrix: placeMatrix([x, z + h / 2, -y], [0, rot, 0]) }
        : { geometry: unitBox, material, cast, matrix: placeMatrix([x, z + h / 2, -y], [0, rot, 0], [w, h, d]) },
    );
  };
  const pad = walled ? 0 : YARD;
  const [x0, x1, y0, y1] = [b.x0 - pad, b.x1 + pad, b.y0 - pad, b.y1 + pad];
  const cx = (x0 + x1) / 2;
  const far = 150;

  if (!walled && !bare) {
    const [w, d] = [x1 - x0, y1 - y0];
    box(cx, y1, 0, w, 1.25, 0.15, mats.compound[0]);
    for (const x of [x0, x1]) box(x, (y0 + y1) / 2, 0, 0.15, 1.25, d, mats.compound[0]);
    // an opening in the front wall for the gate
    const side = (w - 4) / 2;
    for (const s of [-1, 1]) box(cx + s * (2 + side / 2), y0, 0, side, 1.25, 0.15, mats.compound[0]);
  }

  // footpath, kerb, road, and the same on the other side
  const near = y0 - 0.12;
  const kerb = near - PATH;
  const other = kerb - ROAD;
  box(cx, near - PATH / 2, -0.02, far * 2, 0.06, PATH, mats.path[0], 0, false);
  box(cx, other - PATH / 2, -0.02, far * 2, 0.06, PATH, mats.path[0], 0, false);
  for (const y of [kerb, other]) box(cx, y, -0.03, far * 2, 0.13, 0.16, mats.kerb[0], 0, false);
  box(cx, kerb - ROAD / 2, -0.05, far * 2, 0.045, ROAD - 0.1, mats.road[0], 0, false);
  for (let x = -far; x < far; x += 5) box(cx + x, kerb - ROAD / 2, -0.004, 2.4, 0.004, 0.12, mats.line[0], 0, false);

  // seen through a window or from far, a simple crown is enough
  const crown = (x: number, y: number) => {
    const off = Math.max(x0 - x, x - x1, y0 - y, y - y1);
    return off > 22 ? 0 : inside || off > 9 ? 1 : 2;
  };
  let k = 0;
  const tree = (x: number, y: number, big = 1) => {
    const h = (5 + r() * 3) * big;
    const c = h * 0.34;
    out.push({ geometry: trunkGeom, material: mats.trunk[0], cast: true, matrix: placeMatrix([x, h * 0.28, -y], [0, 0, 0], [0.14 * big, h * 0.56, 0.14 * big]) });
    out.push({ geometry: foliageGeometry(k, crown(x, y)), material: mats.leaf[k % 3], cast: true, matrix: placeMatrix([x, h * 0.7, -y], [0, r() * 6, 0], [c, c * 0.86, c]) });
    k++;
  };
  const lamp = (x: number, y: number, to: number) => {
    out.push({ geometry: trunkGeom, material: mats.pole[0], cast: true, matrix: placeMatrix([x, 3.2, -y], [0, 0, 0], [0.07, 6.4, 0.07]) });
    box(x, y + to * 0.6, 6.3, 0.07, 0.07, 1.3, mats.pole[0]);
    box(x, y + to * 1.15, 6.22, 0.2, 0.08, 0.5, mats.lamp[0]);
  };

  /** A house of the street: a main block, a set-back or projecting part, balcony, windows, terrace. `face` turns its front. */
  const house = (x: number, y: number, face: number, most = 3) => {
    const w = 8 + r() * 3.5;
    const d = 9 + r() * 3;
    const floors = 1 + Math.floor(r() * most);
    const F = 3.1;
    const H = floors * F + 0.45;
    const tone = Math.floor(r() * mats.wall.length);
    const main = mats.wall[tone];
    const second = mats.wall[(tone + 2) % mats.wall.length];
    const c = Math.cos(face);
    const s = Math.sin(face);
    /** Own coordinates: lx along the front, ly backwards from it. */
    const put = (lx: number, ly: number, z: number, bw: number, h: number, bd: number, m: THREE.Material, cast = true) => box(x + lx * c - ly * s, y + lx * s + ly * c, z, bw, h, bd, m, face, cast);
    put(0, 0, 0, w, H, d, main);
    put(0, 0, H, w + 0.12, 0.85, d + 0.12, main);
    put(0, 0, H + 0.85, w + 0.24, 0.07, d + 0.24, mats.roof[0]);
    for (let f = 1; f <= floors; f++) put(0, 0, f * F + 0.25, w + 0.1, 0.16, d + 0.1, mats.trim[0]);
    // the part of the front in another colour, up over the parapet
    const side = r() > 0.5 ? 1 : -1;
    const pw = w * 0.34;
    put(side * (w / 2 - pw / 2), -d / 2 - 0.1, 0, pw, H + 1.15, 0.5, second);
    // stair cabin and water tank
    put(-side * w * 0.22, d * 0.2, H + 0.85, 2.6, 1.9, 3, main);
    put(-side * w * 0.22, d * 0.2, H + 2.75, 2.9, 0.12, 3.3, mats.roof[0]);
    {
      const [lx, ly] = [-side * w * 0.22, d * 0.2];
      out.push({ geometry: tankGeom, material: mats.tank[0], cast: true, matrix: placeMatrix([x + lx * c - ly * s, H + 3.45, -(y + lx * s + ly * c)], [0, 0, 0], [0.62, 1.2, 0.62]) });
    }
    const win = (lx: number, ly: number, z: number, ww: number, wh: number, along: boolean) => {
      const m = mats.window[(Math.round(lx * 3 + z * 5 + x) & 3) === 0 ? 1 : 0];
      const [fw, fd] = along ? [ww + 0.16, 0.12] : [0.12, ww + 0.16];
      const [gw, gd] = along ? [ww, 0.16] : [0.16, ww];
      put(lx, ly, z - 0.08, fw, wh + 0.16, fd, mats.frame[0]);
      put(lx, ly, z, gw, wh, gd, m, false);
      put(lx, ly, z, along ? 0.05 : 0.18, wh, along ? 0.18 : 0.05, mats.frame[0], false);
      const o = along ? [0, Math.sign(ly) * 0.25] : [Math.sign(lx) * 0.25, 0];
      put(lx + o[0], ly + o[1], z + wh + 0.18, along ? ww + 0.4 : 0.5, 0.08, along ? 0.5 : ww + 0.4, mats.roof[0]);
    };
    for (let f = 0; f < floors; f++) {
      const z = 0.45 + f * F + 0.9;
      const free = -side * (pw / 2);
      if (f > 0) {
        // balcony with a railing and a wide glass door
        const bw = w - pw - 0.7;
        put(free, -d / 2 - 0.6, f * F + 0.27, bw, 0.14, 1.3, mats.roof[0]);
        put(free, -d / 2 - 1.2, f * F + 1.38, bw, 0.05, 0.05, mats.pole[0]);
        for (let i = 0; i <= Math.round(bw / 0.3); i++) put(free - bw / 2 + (i * bw) / Math.round(bw / 0.3), -d / 2 - 1.2, f * F + 0.4, 0.025, 1, 0.025, mats.pole[0], false);
        put(free, -d / 2, f * F + 0.42, 2.3, 2.2, 0.14, mats.window[f % 2], false);
      } else {
        win(free + side * 0.9, -d / 2, z, 1.4, 1.35, true);
        put(free - side * 1.2, -d / 2, 0.45, 1.05, 2.15, 0.14, mats.trim[1], false);
      }
      win(side * (w / 2 - pw / 2), -d / 2 - 0.35, z, 1.1, 1.4, true);
      for (const e of [-1, 1]) for (const ly of [-d * 0.28, d * 0.24]) win(e * (w / 2), ly, z, 1.3, 1.25, false);
      for (const lx of [-w * 0.25, w * 0.25]) win(lx, d / 2, z, 1.3, 1.25, true);
    }
    // its own low wall towards the street
    const front = -d / 2 - 3;
    const half = w / 2 + 1.5;
    put(-half + (half * 1.3) / 2, front, 0, half * 1.3, 1.2, 0.15, second);
    put(half - (half * 0.3) / 2, front, 0, half * 0.3, 1.2, 0.15, second);
    for (const e of [-1, 1]) put(e * half, 0, 0, 0.15, 1.2, d + 6, second);
  };

  const W = x1 - x0;
  // on both sides a planted gap, then the neighbours; their fronts line up with the plot
  for (const s of [-1, 1])
    for (let i = 0; i < 4; i++) house(cx + s * (W / 2 + 13 + i * 16 + r() * 2), y0 + 8.5 + r() * 1.5, 0, i === 0 ? 2 : 3);
  // behind, back to back with the plot, and a further row
  for (let i = -4; i <= 4; i++) house(cx + i * 16 + (r() - 0.5) * 3, y1 + 11 + r() * 2, Math.PI);
  for (let i = -4; i <= 4; i++) house(cx + i * 17 + (r() - 0.5) * 4, y1 + 36 + r() * 3, 0);
  // across the road
  // (a small park opposite the plot, so the front can be seen from there)
  for (let i = -4; i <= 4; i++) if (i !== 0 && i !== -1) house(cx + 8 + i * 17 + (r() - 0.5) * 3, other - PATH - 9 - r() * 1.5, Math.PI);
  for (let i = -3; i <= 3; i++) house(cx + i * 19 + (r() - 0.5) * 4, other - PATH - 34 - r() * 3, 0);

  // trees: along the footpaths, never in front of the plot, and in the gaps
  for (let x = -70; x <= 70; x += 9) {
    if (Math.abs(x) > W / 2 + 4) tree(cx + x + (r() - 0.5) * 2, near - 0.35, 0.85);
    if (Math.abs(x + 4) > 17) tree(cx + x + 4 + (r() - 0.5) * 2, other - 1.2, 0.8);
  }
  for (const s of [-1, 1]) for (let y = y0 + 6; y < y1 + 4; y += 5) tree(cx + s * (W / 2 + 4 + r() * 1.5), y + r() * 2, 0.75);
  for (let i = -6; i <= 6; i++) tree(cx + i * 7 + (r() - 0.5) * 3, y1 + 3.4 + r() * 1.5, 0.9);
  for (let i = -7; i <= 7; i++) for (const [y, big] of [[y1 + 24, 1], [y1 + 50, 1.3], [other - PATH - 21, 1], [other - PATH - 50, 1.3]] as const) if (r() > 0.2) tree(cx + i * 10 + (r() - 0.5) * 5, y + (r() - 0.5) * 4, big);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) lamp(cx + s * (W / 2 + 7 + i * 24), kerb + 0.35, -1);
  return out;
}

export function Surroundings({ bounds, walled = false, bare = false, inside = false, night = 0 }: { bounds: Bounds; /** Seen from the rooms. */ inside?: boolean; /** The plan has a compound wall of its own. */ walled?: boolean; /** The designed front brings the usual wall with it. */ bare?: boolean; night?: number }) {
  const mats = React.useMemo(() => makeMats(), []);
  React.useEffect(() => () => Object.values(mats).forEach((l) => l.forEach((m) => m.dispose())), [mats]);
  React.useEffect(() => {
    lampBehind(mats.window[1], 1.1 * night);
    lampBehind(mats.lamp[0], 6 * night);
  }, [mats, night]);
  const parts = React.useMemo(() => layout(bounds, walled, bare, inside, mats), [bounds, walled, bare, inside, mats]);
  return <Merged parts={parts} />;
}
