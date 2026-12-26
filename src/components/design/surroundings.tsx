"use client";
// What you see through the windows: a road, neighbouring houses and trees
// around the plot, fading into haze. Context only – never measured or priced.
import * as React from "react";
import * as THREE from "three";
import { foliageGeometry, lampBehind, surfaceMaterial } from "@/components/plan3d/realism";
import { sharedTextures } from "@/components/plan3d/objects3d";
import { placeMatrix, type MeshPart } from "@/components/plan3d/merge";
import { Merged } from "@/components/plan3d/merged";

const unitBox = new THREE.BoxGeometry(1, 1, 1);
const trunkGeom = new THREE.CylinderGeometry(0.7, 1, 1, 8);

function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function makeMats() {
  return {
    wall: ["#e9e1d2", "#dcd3c6", "#e6d3bd", "#cfd6d6"].map((color) => new THREE.MeshStandardMaterial({ color, roughness: 0.95 })),
    // the second one is a room with its lamp on in the evening
    window: [0, 1].map(() => new THREE.MeshStandardMaterial({ color: "#4d5f6b", roughness: 0.25, metalness: 0.1 })),
    roof: [new THREE.MeshStandardMaterial({ color: "#b9b2a6", roughness: 0.95 })],
    leaf: ["#b9c6a2", "#a4b489", "#c6cda4"].map((color) => new THREE.MeshStandardMaterial({ color, map: sharedTextures().leaf, roughness: 0.95, envMapIntensity: 0.5 })),
    trunk: [new THREE.MeshStandardMaterial({ color: "#6b5440", roughness: 1 })],
    road: [surfaceMaterial("concrete", { color: "#8b8b8d", roughness: 0.95 }, 0.3)],
    compound: [surfaceMaterial("plaster", { color: "#d8d0c2", roughness: 0.95 }, 0.3)],
  };
}

interface Bounds {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

function layout({ x0, y0, x1, y1 }: Bounds, mats: ReturnType<typeof makeMats>): MeshPart[] {
  const r = seeded(4211);
  const out: MeshPart[] = [];
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, material: THREE.Material, rot = 0) =>
    out.push({ geometry: unitBox, material, cast: false, matrix: placeMatrix([x, z + h / 2, -y], [0, rot, 0], [w, h, d]) });
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const hw = (x1 - x0) / 2 + 9;
  const hh = (y1 - y0) / 2 + 9;

  // low compound wall around the plot, road in front
  for (const s of [-1, 1]) {
    box(cx, cy + s * hh, 0, hw * 2, 1.25, 0.15, mats.compound[0]);
    box(cx + s * hw, cy, 0, 0.15, 1.25, hh * 2, mats.compound[0]);
  }
  box(cx, cy - hh - 5, -0.02, 420, 0.03, 6.5, mats.road[0]);

  let k = 0;
  const tree = (x: number, y: number) => {
    const h = 5 + r() * 3.5;
    const c = h * 0.36;
    out.push({ geometry: trunkGeom, material: mats.trunk[0], cast: false, matrix: placeMatrix([x, h * 0.28, -y], [0, 0, 0], [0.16, h * 0.56, 0.16]) });
    out.push({ geometry: foliageGeometry(k), material: mats.leaf[k % 3], cast: false, matrix: placeMatrix([x, h * 0.7, -y], [0, r() * 6, 0], [c, c * 0.9, c]) });
    k++;
  };
  const ring = (dx: number, dy: number, gap: number) => {
    for (let x = -dx; x <= dx; x += gap) for (const s of [-1, 1]) if (r() > 0.25) tree(cx + x + (r() - 0.5) * 3, cy + s * (dy + r() * 2.5));
    for (let y = -dy; y <= dy; y += gap) for (const s of [-1, 1]) if (r() > 0.25) tree(cx + s * (dx + r() * 2.5), cy + y + (r() - 0.5) * 3);
  };
  ring(hw + 2.5, hh + 2, 7);

  const house = (x: number, y: number, face: number) => {
    const w = 9 + r() * 5;
    const d = 8 + r() * 4;
    const floors = 1 + Math.floor(r() * 3);
    const H = floors * 3.1 + 0.5;
    const m = mats.wall[Math.floor(r() * 4)];
    const c = Math.cos(face);
    const s = Math.sin(face);
    box(x, y, 0, w, H, d, m, face);
    box(x, y, H, w + 0.3, 0.9, d + 0.3, m, face);
    box(x, y, H + 0.9, w + 0.4, 0.08, d + 0.4, mats.roof[0], face);
    for (let f = 0; f < floors; f++)
      for (const side of [-1, 1])
        for (let i = -1; i <= 1; i++) {
          const lx = (i * w) / 3.2;
          const ly = side * (d / 2);
          box(x + lx * c - ly * s, y + lx * s + ly * c, 1.1 + f * 3.1, 1.5, 1.3, 0.12, mats.window[(f * 5 + i * 3 + side + 40 + Math.round(x)) % 3 === 0 ? 1 : 0], face);
          box(x + lx * c - ly * 1.04 * s, y + lx * s + ly * 1.04 * c, 2.5 + f * 3.1, 1.9, 0.1, 0.7, mats.roof[0], face);
        }
  };
  for (let x = -3; x <= 3; x++) {
    house(cx + x * 18 + (r() - 0.5) * 3, cy + hh + 17 + r() * 5, 0);
    house(cx + x * 18 + (r() - 0.5) * 3, cy - hh - 20 - r() * 5, 0);
  }
  for (let y = -1; y <= 1; y++) {
    house(cx + hw + 16 + r() * 5, cy + y * 17, Math.PI / 2);
    house(cx - hw - 16 - r() * 5, cy + y * 17, Math.PI / 2);
  }
  ring(hw + 38, hh + 38, 14);
  return out;
}

export function Surroundings({ bounds, night = 0 }: { bounds: Bounds; night?: number }) {
  const mats = React.useMemo(() => makeMats(), []);
  React.useEffect(() => () => Object.values(mats).forEach((l) => l.forEach((m) => m.dispose())), [mats]);
  React.useEffect(() => {
    lampBehind(mats.window[1], 1.1 * night);
  }, [mats, night]);
  const parts = React.useMemo(() => layout(bounds, mats), [bounds, mats]);
  return <Merged parts={parts} />;
}
