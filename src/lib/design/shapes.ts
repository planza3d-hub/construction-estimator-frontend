// Shape vocabulary shared by every library item.
//
// 2D: `Prim`s in the item's local frame — metres, centred on the item, Y up,
// the item's "front" facing −Y. The same prims draw the canvas symbol, the
// SVG/PNG/PDF export and the DXF export.
//
// 3D: `Part`s in the same local frame with Z up (z = base of the part).

export type Tone =
  | "paper"
  | "wood"
  | "fabric"
  | "fabric2"
  | "metal"
  | "glass"
  | "water"
  | "grass"
  | "leaf"
  | "leaf2"
  | "soil"
  | "stone"
  | "paving"
  | "ceramic"
  | "body"
  | "dark"
  | "accent"
  | "none";

interface PrimBase {
  fill?: Tone;
  /** "line" = normal outline, "thin" = detail line, "none" = fill only. */
  stroke?: "line" | "thin" | "none";
  dash?: boolean;
}

export type Prim =
  | (PrimBase & { t: "rect"; x: number; y: number; w: number; h: number; r?: number })
  | (PrimBase & { t: "circle"; x: number; y: number; r: number })
  | (PrimBase & { t: "poly"; pts: number[]; closed?: boolean });

export type Mat =
  | "body"
  | "fabric"
  | "fabric2"
  | "cushion"
  | "wood"
  | "woodDark"
  | "woodLight"
  | "metal"
  | "chrome"
  | "black"
  | "rubber"
  | "glass"
  | "mirror"
  | "white"
  | "ceramic"
  | "marble"
  | "granite"
  | "leaf"
  | "leaf2"
  | "leafDark"
  | "trunk"
  | "water"
  | "grass"
  | "soil"
  | "stone"
  | "paving"
  | "concrete"
  | "brick"
  | "plaster"
  | "light"
  | "red"
  | "flower1"
  | "flower2"
  | "solar"
  | "tarmac"
  | "paint";

export type Part =
  | { s: "box"; x: number; y: number; z: number; w: number; d: number; h: number; m: Mat; rz?: number; rx?: number }
  | { s: "cyl"; x: number; y: number; z: number; r: number; h: number; m: Mat; r2?: number; axis?: "x" | "y" | "z"; seg?: number }
  | { s: "sph"; x: number; y: number; z: number; r: number; m: Mat; sx?: number; sy?: number; sz?: number };

// ---------------------------------------------------------------- 2D helpers

type Opt = PrimBase;

/** Rectangle by centre. */
export const rect = (x: number, y: number, w: number, h: number, fill: Tone = "paper", o: Opt & { r?: number } = {}): Prim => ({
  t: "rect",
  x,
  y,
  w,
  h,
  fill,
  ...o,
});
export const circle = (x: number, y: number, r: number, fill: Tone = "paper", o: Opt = {}): Prim => ({ t: "circle", x, y, r, fill, ...o });
export const poly = (pts: number[], fill: Tone = "paper", o: Opt = {}): Prim => ({ t: "poly", pts, closed: true, fill, ...o });
export const line = (pts: number[], o: Opt = {}): Prim => ({ t: "poly", pts, closed: false, fill: "none", stroke: "thin", ...o });

/** Points along an arc (radians, anticlockwise from +X). */
export function arcPts(cx: number, cy: number, r: number, a0: number, a1: number, steps = 16): number[] {
  const out: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const a = a0 + ((a1 - a0) * i) / steps;
    out.push(cx + r * Math.cos(a), cy + r * Math.sin(a));
  }
  return out;
}

export const ellipse = (cx: number, cy: number, rx: number, ry: number, fill: Tone = "paper", o: Opt = {}): Prim =>
  poly(
    Array.from({ length: 28 }, (_, i) => {
      const a = (i / 28) * Math.PI * 2;
      return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)];
    }).flat(),
    fill,
    o,
  );

/** Wavy canopy outline for trees and shrubs. */
export function canopy(cx: number, cy: number, r: number, lobes = 9, fill: Tone = "leaf", o: Opt = {}): Prim {
  const pts: number[] = [];
  const n = lobes * 6;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = 1 - 0.09 * Math.abs(Math.sin((a * lobes) / 2));
    pts.push(cx + r * k * Math.cos(a), cy + r * k * Math.sin(a));
  }
  return poly(pts, fill, o);
}

/** Regular hatch of parallel lines inside a rectangle (by centre). */
export function hatch(x: number, y: number, w: number, h: number, step: number, dir: "x" | "y" | "diag" = "diag"): Prim[] {
  const out: Prim[] = [];
  const x0 = x - w / 2;
  const y0 = y - h / 2;
  if (dir === "x") {
    for (let v = y0 + step; v < y0 + h - 1e-6; v += step) out.push(line([x0, v, x0 + w, v]));
  } else if (dir === "y") {
    for (let u = x0 + step; u < x0 + w - 1e-6; u += step) out.push(line([u, y0, u, y0 + h]));
  } else {
    // 45° lines clipped to the box
    for (let c = step; c < w + h; c += step) {
      const ax = x0 + Math.max(0, c - h);
      const ay = y0 + Math.min(c, h);
      const bx = x0 + Math.min(c, w);
      const by = y0 + Math.max(0, c - w);
      out.push(line([ax, ay, bx, by]));
    }
  }
  return out;
}

/** Arrow head + shaft from (x0,y0) to (x1,y1). */
export function arrow(x0: number, y0: number, x1: number, y1: number, head = 0.15): Prim[] {
  const a = Math.atan2(y1 - y0, x1 - x0);
  const l = [x1 - head * Math.cos(a - 0.45), y1 - head * Math.sin(a - 0.45)];
  const r = [x1 - head * Math.cos(a + 0.45), y1 - head * Math.sin(a + 0.45)];
  return [line([x0, y0, x1, y1]), line([l[0], l[1], x1, y1, r[0], r[1]])];
}

// ---------------------------------------------------------------- 3D helpers

export const box = (x: number, y: number, z: number, w: number, d: number, h: number, m: Mat, o: { rz?: number; rx?: number } = {}): Part => ({
  s: "box",
  x,
  y,
  z,
  w,
  d,
  h,
  m,
  ...o,
});
export const cyl = (
  x: number,
  y: number,
  z: number,
  r: number,
  h: number,
  m: Mat,
  o: { r2?: number; axis?: "x" | "y" | "z"; seg?: number } = {},
): Part => ({ s: "cyl", x, y, z, r, h, m, ...o });
export const sph = (x: number, y: number, z: number, r: number, m: Mat, o: { sx?: number; sy?: number; sz?: number } = {}): Part => ({
  s: "sph",
  x,
  y,
  z,
  r,
  m,
  ...o,
});
