"use client";
// The street the building stands in: footpath and road in front, neighbouring
// houses and trees around the plot, fading into haze. Context only – never measured or priced.
import * as React from "react";
import * as THREE from "three";
import { foliageGeometry, lampBehind, sizedBox, surfaceMaterial } from "@/components/plan3d/realism";
import { sharedTextures } from "@/components/plan3d/objects3d";
import { crownBranches, leafColour } from "@/components/plan3d/greenery";
import { waterTank } from "@/components/plan3d/exterior";
import { placeMatrix, type MeshPart } from "@/components/plan3d/merge";
import { Merged } from "@/components/plan3d/merged";
import { YARD } from "@/lib/design/front-fit";

const unitBox = new THREE.BoxGeometry(1, 1, 1);
const trunkGeom = new THREE.CylinderGeometry(0.7, 1, 1, 8);
const tankGeom = waterTank(20);
const leafMap = leafColour();
const fallen = new THREE.OctahedronGeometry(1);
const rootPlane = new THREE.PlaneGeometry(1, 1);

/** Soft sky occlusion beneath the trunks, independent of the cast sun shadow. */
function treeShade() {
  const values = new Uint8Array(64 * 64 * 4);
  for (let j = 0; j < 64; j++) for (let i = 0; i < 64; i++) {
    const d = Math.hypot(i - 31.5, j - 31.5) / 31;
    const shade = 255 * (1 - 0.35 * Math.max(0, 1 - d * d) ** 2 - 0.54 * Math.exp(-13 * d));
    const k = (j * 64 + i) * 4;
    values.fill(Math.round(shade), k, k + 3);
    values[k + 3] = 255;
  }
  const t = new THREE.DataTexture(values, 64, 64);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}
const shadeMap = treeShade();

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
    window: ["#263439", "#495253"].map((color) => new THREE.MeshStandardMaterial({ color, roughness: 0.16, metalness: 0.45, envMapIntensity: 1.6 })),
    frame: [paint("#f0eeea", 0.6)],
    roof: [surfaceMaterial("concrete", { color: "#c4bcae", roughness: 0.95 }, 0.3)],
    tank: [paint("#34312e", 0.42)],
    leaf: ["#a2a384", "#9a9c74", "#afb58e"].map((color) => new THREE.MeshStandardMaterial({ color, map: sharedTextures().leaf, roughness: 0.95, envMapIntensity: 0.5, userData: { leaf: 0.13 } })),
    // Real photo grows its own individual leaves at the output resolution.
    tips: ["#77923c", "#cdd96d"].map((color) => new THREE.MeshStandardMaterial({ color, map: leafMap, alphaTest: 0.47, roughness: 0.62, side: THREE.DoubleSide, userData: { liveOnly: true } })),
    trunk: [surfaceMaterial("grain", { color: "#655342", roughness: 1 })],
    shade: [new THREE.MeshBasicMaterial({ map: shadeMap, blending: THREE.MultiplyBlending, premultipliedAlpha: true, transparent: true, depthWrite: false, userData: { liveOnly: true } })],
    litter: [paint("#ae783b"), paint("#a8994e"), paint("#7e642e")],
    road: [surfaceMaterial("asphalt", { roughness: 0.91 }, 0.12)],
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
  if (!inside) {
    const random = seeded(39402);
    for (let i = 0; i < 155; i++) {
      const x = cx + (random() - 0.5) * 34;
      const y = kerb - 0.11 - random() ** 4 * 0.56;
      const len = 0.023 + random() * 0.046;
      out.push({ geometry: fallen, material: mats.litter[i % 3], cast: false,
        matrix: placeMatrix([x, 0.001, -y], [0.08, random() * Math.PI, 0.11], [len, 0.006, len * 0.38]) });
    }
  }

  // seen through a window or from far, a simple crown is enough
  const crown = (x: number, y: number) => {
    const off = Math.max(x0 - x, x - x1, y0 - y, y - y1);
    return off > 30 ? 0 : inside || off > 9 ? 1 : 2;
  };
  let k = 0;
  const tree = (x: number, y: number, big = 1, streetTree = false) => {
    const h = streetTree ? 12.8 : (4.45 + r() * 3.55) * big;
    const c = streetTree ? 3.35 : h * (0.31 + 0.063 * Math.sin(k * 17));
    const lean = Math.sin(k * 91) * 0.054;
    out.push({ geometry: trunkGeom, material: mats.trunk[0], cast: true, matrix: placeMatrix([x - h * 0.28 * lean, h * 0.28, -y], [0, 0, lean], [0.103 * big, h * 0.57, 0.103 * big]) });
    const detail = crown(x, y);
    const geometry = foliageGeometry(k, detail);
    const matrix = placeMatrix([x - h * 0.48 * lean, h * 0.66, -y], [0, r() * 6, 0], [c, c * (streetTree ? 1.15 : 0.80 + (k % 4) * 0.1), c * (0.9 + (k % 3) * 0.08)]);
    const nearTree = detail && Math.max(x0 - x, x - x1, y0 - y, y - y1) < 21;
    out.push({ geometry, material: mats.leaf[k % 3], cast: true, matrix: nearTree ? matrix.clone().scale(new THREE.Vector3(0.52, 0.48, 0.52)) : matrix });
    if (nearTree) {
      out.push({ geometry: rootPlane, material: mats.shade[0], cast: false,
        matrix: placeMatrix([x, -0.025, -y], [-Math.PI / 2, 0, 0], [c * 2.25, c * 2.25, 1]) });
      const { dark, light, stems } = crownBranches(geometry, k % 3);
      out.push({ geometry: stems, material: mats.trunk[0], cast: true, matrix });
      out.push({ geometry: dark, material: mats.tips[0], cast: true, matrix });
      out.push({ geometry: light, material: mats.tips[1], cast: true, matrix });
    }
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
      // Projecting stone sill and the shadow line of a small transom.
      put(lx + o[0] * 0.32, ly + o[1] * 0.32, z - 0.1, along ? ww + 0.24 : 0.26, 0.07, along ? 0.26 : ww + 0.24, mats.roof[0]);
      put(lx, ly, z + wh * 0.78, along ? ww : 0.18, 0.035, along ? 0.18 : ww, mats.frame[0], false);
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
  const park = Math.max(17, W / 2 + 8);
  // A portrait camera can be well beyond the first row of neighbours.
  // Continue the park through both rows to keep the elevation in sight.
  for (let i = -4; i <= 4; i++) if (Math.abs(8 + i * 17) > park + 6) house(cx + 8 + i * 17 + (r() - 0.5) * 3, other - PATH - 9 - r() * 1.5, Math.PI);
  for (let i = -3; i <= 3; i++) if (Math.abs(i * 19) > park + 6) house(cx + i * 19 + (r() - 0.5) * 4, other - PATH - 34 - r() * 3, 0);

  // trees: along the footpaths, never in front of the plot, and in the gaps
  for (let x = -70; x <= 70; x += 9) {
    if (Math.abs(x) > W / 2 + 4) tree(cx + x + (r() - 0.5) * 2, near - 0.35, 0.85);
    if (Math.abs(x + 4) > park) tree(cx + x + 4 + (r() - 0.5) * 2, other - 1.2, 0.8);
  }
  for (const s of [-1, 1]) for (let y = y0 + 6; y < y1 + 4; y += 5) tree(cx + s * (W / 2 + 3.6 + r() * 1.5), y + r() * 2, 0.91);
  for (let i = -6; i <= 6; i++) tree(cx + i * 7 + (r() - 0.5) * 3, y1 + 3.4 + r() * 1.5, 0.9);
  for (let i = -7; i <= 7; i++) for (const [y, big] of [[y1 + 24, 1], [y1 + 50, 1.3], [other - PATH - 21, 1], [other - PATH - 50, 1.3]] as const) {
    if (y < other && Math.abs(i * 10) < park + 4) continue;
    if (r() > 0.2) tree(cx + i * 10 + (r() - 0.5) * 5, y + (r() - 0.5) * 4, big);
  }
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) lamp(cx + s * (W / 2 + 7 + i * 24), kerb + 0.35, -1);
  // Low, staggered planting between the neighbouring plots. Keep everything
  // outside the project boundary and off the pavement and entrance.
  for (const edge of [-1, 1]) {
    const fence = edge < 0 ? x0 : x1;
    tree(fence + edge * 2.7, y0 + 4.4, edge < 0 ? 1.05 : 1.18);
    if (edge > 0) tree(fence + 6.35, y0 + 2.8, 1.25, true);
    // Smaller understory trees frame the windows from beyond the fence.
    for (let i = 0; i < 2; i++) {
      const y = y0 + (y1 - y0) * (0.44 + i * 0.32);
      if (y > y0 + 6) tree(fence + edge * 1.85, y, i ? 0.57 : 0.5);
    }
    for (let i = 0; i < 18; i++) {
      const radius = 0.36 + r() * 0.2;
      const x = fence + edge * (0.66 + i * 0.32);
      const y = y0 + 0.82 + 0.22 * Math.sin(i) + r() * 0.25;
      const scale = radius * (0.64 + r() * 0.36);
      const geometry = foliageGeometry(i, 0);
      const matrix = placeMatrix([x, scale * 0.57, -y], [0, r() * 6, 0], [radius, scale, radius]);
      out.push({ geometry, material: mats.leaf[i % 3], cast: true, matrix: matrix.clone().scale(new THREE.Vector3(0.78, 0.7, 0.78)) });
      if (!inside) {
        const { dark, light } = crownBranches(geometry, i % 3, true);
        out.push({ geometry: dark, material: mats.tips[0], cast: true, matrix });
        out.push({ geometry: light, material: mats.tips[1], cast: true, matrix });
      }
    }
  }
  // A street tree just beyond the property, on a clear strip of ground.
  // Its shadow falls across the paving as the sun moves.
  tree(x0 - 2.72, y0 + 2.06, 1.17);
  // Low foliage sits in the gaps under the taller crowns. From inside,
  // these are the branches seen at eye level beyond the compound wall.
  for (const side of [-1, 1]) {
    const edge = side < 0 ? x0 : x1;
    for (let y = y0 + 6; y < y1; y += 3.7) {
      tree(edge + side * (1.16 + r() * 0.48), y + r() * 1.2, 0.51 + r() * 0.14);
    }
  }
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
