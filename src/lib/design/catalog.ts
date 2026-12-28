// The design library: every item a user can drop on a plan. Each item draws
// itself from its current size, so resizing keeps proportions sensible.
// Local frame: centred, X = width, Y = depth (front faces −Y), Z up; metres.
import {
  arcPts,
  arrow,
  box,
  canopy,
  circle,
  cyl,
  ellipse,
  hatch,
  line,
  poly,
  rect,
  sph,
  type Part,
  type Prim,
} from "./shapes";
import { EXTRA_ITEMS, SIZE_PRESETS, sizeLimits } from "./catalog-extra";

export type CategoryId =
  | "site"
  | "vehicles"
  | "landscape"
  | "living"
  | "bedroom"
  | "dining"
  | "kitchen"
  | "bath"
  | "office"
  | "services";

export interface Category {
  id: CategoryId;
  name: string;
  blurb: string;
}

export const CATEGORIES: Category[] = [
  { id: "site", name: "Gates & site", blurb: "Gates, compound wall, paving, parking" },
  { id: "vehicles", name: "Vehicles", blurb: "Cars, SUVs, two-wheelers" },
  { id: "landscape", name: "Garden & landscape", blurb: "Trees, lawn, pool, planters" },
  { id: "living", name: "Living room", blurb: "Sofas, TV unit, tables" },
  { id: "bedroom", name: "Bedroom", blurb: "Beds, wardrobes, study" },
  { id: "dining", name: "Dining", blurb: "Dining sets" },
  { id: "kitchen", name: "Kitchen & utility", blurb: "Counters, hob, sink, fridge" },
  { id: "bath", name: "Bathroom", blurb: "WC, basin, shower, tub" },
  { id: "office", name: "Office & commercial", blurb: "Desks, workstations, conference" },
  { id: "services", name: "Stairs & services", blurb: "Stairs, lift, tanks, solar, utilities" },
];

export interface SizePreset {
  label: string;
  w: number;
  d: number;
  h?: number;
}

export interface CatalogItem {
  id: string;
  name: string;
  category: CategoryId;
  /** Default size (m). */
  w: number;
  d: number;
  h: number;
  /** Default base height above floor (wall-mounted items). */
  elev?: number;
  /** Default body colour (cars, fabric). */
  color?: string;
  /** Extra search words. */
  tags?: string;
  /** Only length (width) is meant to change, e.g. compound wall. */
  stretch?: boolean;
  /** Standard real-world sizes offered as one-click presets. */
  sizes?: SizePreset[];
  symbol: (w: number, d: number) => Prim[];
  model: (w: number, d: number, h: number) => Part[];
}

const PI = Math.PI;

// ---------------------------------------------------------------- shared builders

function chairSym(x: number, y: number, s = 0.45, facing: "up" | "down" | "left" | "right" = "up"): Prim[] {
  // seat + backrest; "up" means the sitter faces +Y (back at −Y)
  const out: Prim[] = [rect(x, y, s, s, "fabric", { r: 0.04 })];
  const t = s * 0.18;
  if (facing === "up") out.push(rect(x, y - s / 2 + t / 2, s, t, "wood"));
  if (facing === "down") out.push(rect(x, y + s / 2 - t / 2, s, t, "wood"));
  if (facing === "left") out.push(rect(x + s / 2 - t / 2, y, t, s, "wood"));
  if (facing === "right") out.push(rect(x - s / 2 + t / 2, y, t, s, "wood"));
  return out;
}

function chairModel(x: number, y: number, rot: number, s = 0.45): Part[] {
  // back towards −Y when rot = 0; rot in multiples of 90°
  const c = Math.cos(rot);
  const si = Math.sin(rot);
  const at = (lx: number, ly: number) => [x + lx * c - ly * si, y + lx * si + ly * c] as const;
  const legs = [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ].map(([a, b]) => {
    const [px, py] = at((a * s) / 2.4, (b * s) / 2.4);
    return box(px, py, 0, 0.035, 0.035, 0.45, "woodDark");
  });
  const [bx, by] = at(0, -s / 2 + 0.03);
  const quarter = Math.abs(Math.sin(rot)) > 0.5;
  return [
    ...legs,
    box(x, y, 0.42, s, s, 0.06, "cushion"),
    box(bx, by, 0.45, quarter ? 0.05 : s, quarter ? s : 0.05, 0.45, "woodDark"),
  ];
}

function tableModel(w: number, d: number, h: number, top: Part["m"] = "wood", legInset = 0.06): Part[] {
  const lx = w / 2 - legInset;
  const ly = d / 2 - legInset;
  return [
    box(0, 0, h - 0.04, w, d, 0.04, top),
    ...[
      [-lx, -ly],
      [lx, -ly],
      [-lx, ly],
      [lx, ly],
    ].map(([x, y]) => box(x, y, 0, 0.05, 0.05, h - 0.04, "woodDark")),
  ];
}

function bedSym(w: number, d: number, pillows: number): Prim[] {
  const head = Math.min(0.08, d * 0.04);
  const out: Prim[] = [rect(0, 0, w, d, "wood", { r: 0.03 }), rect(0, -head / 2, w - 0.06, d - head - 0.06, "fabric", { r: 0.05 })];
  const pw = (w - 0.2) / pillows - 0.06;
  for (let i = 0; i < pillows; i++) {
    const cx = -w / 2 + 0.1 + (pw + 0.06) * i + pw / 2 + 0.03;
    out.push(rect(cx, d / 2 - head - 0.25, pw, 0.36, "paper", { r: 0.08 }));
  }
  // folded blanket
  out.push(rect(0, -d / 2 + d * 0.22, w - 0.06, d * 0.36, "fabric2", { stroke: "thin" }));
  out.push(line([-w / 2 + 0.03, -d / 2 + d * 0.4, w / 2 - 0.03, -d / 2 + d * 0.4]));
  return out;
}

function bedModel(w: number, d: number, h: number, pillows: number): Part[] {
  const head = 0.08;
  const out: Part[] = [
    box(0, 0, 0, w, d, 0.32, "wood"),
    box(0, -head / 2, 0.32, w - 0.06, d - head - 0.06, 0.2, "white"),
    box(0, d / 2 - head / 2, 0, w, head, Math.max(h, 0.9), "woodDark"),
    box(0, -d / 2 + d * 0.22, 0.52, w - 0.04, d * 0.4, 0.035, "fabric2"),
  ];
  const pw = (w - 0.2) / pillows - 0.06;
  for (let i = 0; i < pillows; i++) {
    const cx = -w / 2 + 0.1 + (pw + 0.06) * i + pw / 2 + 0.03;
    out.push(box(cx, d / 2 - head - 0.25, 0.52, pw, 0.36, 0.12, "cushion"));
  }
  return out;
}

function sofaSym(w: number, d: number, seats: number): Prim[] {
  const arm = Math.min(0.18, w * 0.1);
  const back = Math.min(0.22, d * 0.25);
  const out: Prim[] = [
    rect(0, 0, w, d, "fabric", { r: 0.06 }),
    rect(0, d / 2 - back / 2, w, back, "fabric2", { r: 0.05 }),
    rect(-w / 2 + arm / 2, -back / 2, arm, d - back, "fabric2", { r: 0.05 }),
    rect(w / 2 - arm / 2, -back / 2, arm, d - back, "fabric2", { r: 0.05 }),
  ];
  const sw = (w - arm * 2) / seats;
  for (let i = 1; i < seats; i++) {
    const x = -w / 2 + arm + sw * i;
    out.push(line([x, -d / 2 + 0.04, x, d / 2 - back]));
  }
  return out;
}

function sofaModel(w: number, d: number, h: number, seats: number): Part[] {
  const arm = Math.min(0.18, w * 0.1);
  const back = Math.min(0.22, d * 0.25);
  const out: Part[] = [
    box(0, 0, 0.06, w, d, 0.3, "fabric"),
    box(0, d / 2 - back / 2, 0.36, w, back, h - 0.36, "fabric"),
    box(-w / 2 + arm / 2, -back / 2, 0.36, arm, d - back, 0.24, "fabric"),
    box(w / 2 - arm / 2, -back / 2, 0.36, arm, d - back, 0.24, "fabric"),
  ];
  const sw = (w - arm * 2) / seats;
  for (let i = 0; i < seats; i++) {
    const x = -w / 2 + arm + sw * i + sw / 2;
    out.push(box(x, -back / 2 - 0.02, 0.36, sw - 0.03, d - back - 0.06, 0.12, "cushion"));
    out.push(box(x, d / 2 - back - 0.07, 0.46, sw * 0.7, 0.12, 0.34, "fabric2"));
  }
  for (const [x, y] of [
    [-w / 2 + 0.06, -d / 2 + 0.06],
    [w / 2 - 0.06, -d / 2 + 0.06],
    [-w / 2 + 0.06, d / 2 - 0.06],
    [w / 2 - 0.06, d / 2 - 0.06],
  ])
    out.push(box(x, y, 0, 0.05, 0.05, 0.06, "woodDark"));
  return out;
}

function carSym(w: number, d: number, kind: "sedan" | "hatch" | "suv"): Prim[] {
  // front at +Y
  const nose = kind === "hatch" ? 0.12 : 0.16;
  const glassF = kind === "suv" ? 0.18 : 0.22;
  const roofFrom = kind === "sedan" ? -0.12 : kind === "hatch" ? -0.36 : -0.38;
  const roofTo = kind === "sedan" ? 0.18 : 0.14;
  const out: Prim[] = [
    // wheels peeking out
    ...[
      [-1, 0.3],
      [1, 0.3],
      [-1, -0.32],
      [1, -0.32],
    ].map(([sx, fy]) => rect((sx * w) / 2, fy * d, 0.08, 0.6, "dark", { stroke: "none" })),
    rect(0, 0, w, d, "body", { r: Math.min(w, d) * nose }),
    // windscreen and rear glass
    poly([-w * 0.4, d * roofTo, w * 0.4, d * roofTo, w * 0.33, d * (roofTo + glassF), -w * 0.33, d * (roofTo + glassF)], "glass", { stroke: "thin" }),
    poly([-w * 0.38, d * roofFrom, w * 0.38, d * roofFrom, w * 0.32, d * (roofFrom - 0.1), -w * 0.32, d * (roofFrom - 0.1)], "glass", { stroke: "thin" }),
    rect(0, d * ((roofFrom + roofTo) / 2), w * 0.8, d * (roofTo - roofFrom), "body", { r: 0.08, stroke: "thin" }),
    // mirrors
    rect(-w / 2 - 0.06, d * 0.17, 0.12, 0.08, "body", { stroke: "thin" }),
    rect(w / 2 + 0.06, d * 0.17, 0.12, 0.08, "body", { stroke: "thin" }),
    // headlights
    rect(-w * 0.32, d / 2 - 0.05, w * 0.2, 0.05, "paper", { stroke: "thin" }),
    rect(w * 0.32, d / 2 - 0.05, w * 0.2, 0.05, "paper", { stroke: "thin" }),
  ];
  return out;
}

function carModel(w: number, d: number, h: number, kind: "sedan" | "hatch" | "suv"): Part[] {
  const wr = kind === "suv" ? 0.36 : 0.31;
  const bodyTop = h * (kind === "suv" ? 0.58 : 0.55);
  const roofFrom = kind === "sedan" ? -0.2 : kind === "hatch" ? -0.4 : -0.42;
  const roofTo = kind === "sedan" ? 0.18 : 0.16;
  const cabinD = d * (roofTo - roofFrom);
  const cabinY = d * ((roofTo + roofFrom) / 2);
  const out: Part[] = [
    box(0, 0, wr * 0.55, w, d, bodyTop - wr * 0.55, "body"),
    // bonnet slope as a slightly lower front block
    box(0, d * 0.36, bodyTop - 0.02, w * 0.96, d * 0.26, 0.04, "body"),
    // glass cabin and roof
    box(0, cabinY, bodyTop, w * 0.86, cabinD + d * 0.16, (h - bodyTop) * 0.86, "glass"),
    box(0, cabinY, bodyTop + (h - bodyTop) * 0.86, w * 0.84, cabinD, (h - bodyTop) * 0.14, "body"),
    // pillars
    ...[-1, 1].map((sx) => box((sx * w * 0.42), cabinY + cabinD / 2 + d * 0.06, bodyTop, 0.05, 0.05, (h - bodyTop) * 0.9, "body")),
    // lights and grille
    box(-w * 0.32, d / 2 - 0.01, bodyTop - 0.18, w * 0.22, 0.03, 0.08, "light"),
    box(w * 0.32, d / 2 - 0.01, bodyTop - 0.18, w * 0.22, 0.03, 0.08, "light"),
    box(0, d / 2 - 0.01, bodyTop - 0.3, w * 0.4, 0.03, 0.12, "black"),
    box(-w * 0.35, -d / 2 + 0.01, bodyTop - 0.16, w * 0.2, 0.03, 0.07, "red"),
    box(w * 0.35, -d / 2 + 0.01, bodyTop - 0.16, w * 0.2, 0.03, 0.07, "red"),
    box(0, 0, wr * 0.35, w * 1.005, d * 0.98, 0.1, "black"),
  ];
  for (const sx of [-1, 1])
    for (const fy of [0.31, -0.32]) {
      out.push(cyl((sx * (w / 2 - 0.1)), fy * d, wr, wr, 0.22, "rubber", { axis: "x", seg: 24 }));
      out.push(cyl((sx * (w / 2 - 0.0)), fy * d, wr, wr * 0.55, 0.02, "chrome", { axis: "x", seg: 20 }));
    }
  return out;
}

function twoWheelerSym(w: number, d: number, scooter: boolean): Prim[] {
  return [
    rect(0, d * 0.4, 0.12, d * 0.2, "dark", { r: 0.05 }),
    rect(0, -d * 0.4, 0.12, d * 0.2, "dark", { r: 0.05 }),
    rect(0, 0, w * (scooter ? 0.55 : 0.4), d * 0.62, "body", { r: 0.12 }),
    rect(0, -d * 0.08, w * 0.35, d * 0.3, "dark", { r: 0.08 }),
    line([-w / 2, d * 0.3, w / 2, d * 0.3], { stroke: "line" }),
  ];
}

function twoWheelerModel(w: number, d: number, h: number, scooter: boolean): Part[] {
  const r = scooter ? 0.22 : 0.3;
  return [
    cyl(0, d / 2 - r, r, r, 0.1, "rubber", { axis: "x", seg: 22 }),
    cyl(0, -d / 2 + r, r, r, 0.12, "rubber", { axis: "x", seg: 22 }),
    box(0, 0, r * 0.9, w * (scooter ? 0.5 : 0.3), d * 0.62, h * 0.35, "body"),
    box(0, -d * 0.08, r * 0.9 + h * 0.35, w * 0.32, d * 0.32, 0.08, "black"),
    box(0, d * 0.3, r, 0.05, 0.05, h - r, "chrome"),
    box(0, d * 0.3, h - 0.03, w, 0.04, 0.04, "chrome"),
  ];
}

function treeModel(w: number, d: number, h: number, crowns: number, leaf: Part["m"] = "leaf"): Part[] {
  const r = Math.min(w, d) / 2;
  const trunkH = h * 0.42;
  const out: Part[] = [cyl(0, 0, 0, r * 0.09, trunkH + r * 0.4, "trunk", { r2: r * 0.06, seg: 10 })];
  out.push(sph(0, 0, trunkH + r * 0.75, r * 0.82, leaf, { sz: (h - trunkH) / (r * 1.7) }));
  for (let i = 0; i < crowns; i++) {
    const a = (i / crowns) * PI * 2 + 0.4;
    out.push(
      sph(Math.cos(a) * r * 0.42, Math.sin(a) * r * 0.42, trunkH + r * (0.55 + 0.25 * (i % 2)), r * 0.55, i % 2 ? "leaf2" : leaf, {
        sz: 0.85,
      }),
    );
  }
  return out;
}

function stairSym(w: number, d: number, treads: number): Prim[] {
  const out: Prim[] = [rect(0, 0, w, d, "paper")];
  const step = d / treads;
  for (let i = 1; i < treads; i++) out.push(line([-w / 2, -d / 2 + step * i, w / 2, -d / 2 + step * i], { stroke: "line" }));
  out.push(...arrow(0, -d / 2 + step * 0.5, 0, d / 2 - step * 0.4, Math.min(0.25, w * 0.2)));
  out.push(circle(0, -d / 2 + step * 0.5, 0.05, "dark", { stroke: "none" }));
  // cut line
  out.push(line([-w / 2, d * 0.12, w / 2, d * 0.22], { stroke: "line" }));
  return out;
}

function stairModel(w: number, d: number, h: number, treads: number): Part[] {
  const step = d / treads;
  const rise = h / treads;
  const out: Part[] = [];
  for (let i = 0; i < treads; i++) {
    out.push(box(0, -d / 2 + step * (i + 0.5), 0, w, step, rise * (i + 1), i % 2 ? "marble" : "granite"));
  }
  // handrail
  const rail = Math.hypot(d, h);
  out.push(box(w / 2 - 0.03, 0, h / 2 + 0.9, 0.04, rail, 0.04, "chrome", { rx: Math.atan2(h, d) }));
  for (let i = 0; i < treads; i += 3) out.push(box(w / 2 - 0.03, -d / 2 + step * (i + 0.5), rise * (i + 1), 0.025, 0.025, 0.9, "chrome"));
  return out;
}

const GATE_POST = 0.3;

function gateBars(x0: number, x1: number, h: number, depth = 0.05): Part[] {
  const out: Part[] = [
    box((x0 + x1) / 2, 0, 0.08, x1 - x0, depth, 0.06, "metal"),
    box((x0 + x1) / 2, 0, h - 0.06, x1 - x0, depth, 0.06, "metal"),
    box((x0 + x1) / 2, 0, h * 0.5, x1 - x0, depth, 0.05, "metal"),
    box(x0 + 0.03, 0, 0.08, 0.05, depth, h - 0.08, "metal"),
    box(x1 - 0.03, 0, 0.08, 0.05, depth, h - 0.08, "metal"),
  ];
  const n = Math.max(2, Math.round((x1 - x0) / 0.12));
  for (let i = 1; i < n; i++) out.push(box(x0 + ((x1 - x0) * i) / n, 0, 0.08, 0.02, 0.02, h - 0.14, "metal"));
  return out;
}

function pillarModel(x: number, h: number, s = GATE_POST): Part[] {
  return [
    box(x, 0, 0, s, s, h, "plaster"),
    box(x, 0, h, s + 0.08, s + 0.08, 0.08, "stone"),
    sph(x, 0, h + 0.2, 0.12, "light"),
  ];
}

// ---------------------------------------------------------------- the catalogue

export const CATALOG: CatalogItem[] = [
  // ---------------------------------------------------------- gates & site
  {
    id: "gate-double",
    name: "Main gate (double swing)",
    category: "site",
    w: 3.6,
    d: 0.3,
    h: 1.8,
    tags: "entrance gate swing mild steel",
    symbol: (w, d) => {
      const p = GATE_POST;
      const leaf = (w - 2 * p) / 2;
      return [
        rect(-w / 2 + p / 2, 0, p, d, "stone", { stroke: "line" }),
        rect(w / 2 - p / 2, 0, p, d, "stone", { stroke: "line" }),
        line([-w / 2 + p, 0, -w / 2 + p + leaf * 0.7, -leaf * 0.7], { stroke: "line" }),
        line([w / 2 - p, 0, w / 2 - p - leaf * 0.7, -leaf * 0.7], { stroke: "line" }),
        line(arcPts(-w / 2 + p, 0, leaf, 0, -PI / 4, 12), { dash: true }),
        line(arcPts(w / 2 - p, 0, leaf, PI, PI + PI / 4, 12), { dash: true }),
        line([-w / 2 + p, 0, w / 2 - p, 0], { dash: true }),
      ];
    },
    model: (w, _d, h) => {
      const p = GATE_POST;
      const mid = 0;
      return [...pillarModel(-w / 2 + p / 2, h + 0.3), ...pillarModel(w / 2 - p / 2, h + 0.3), ...gateBars(-w / 2 + p, mid - 0.01, h), ...gateBars(mid + 0.01, w / 2 - p, h)];
    },
  },
  {
    id: "gate-sliding",
    name: "Sliding gate",
    category: "site",
    w: 4.5,
    d: 0.3,
    h: 1.8,
    tags: "entrance gate rolling track",
    symbol: (w, d) => [
      rect(-w / 2 + GATE_POST / 2, 0, GATE_POST, d, "stone", { stroke: "line" }),
      rect(w / 2 - GATE_POST / 2, 0, GATE_POST, d, "stone", { stroke: "line" }),
      rect(0, -0.04, w - GATE_POST * 2, 0.06, "metal", { stroke: "line" }),
      line([-w / 2 + GATE_POST, 0.06, w / 2 - GATE_POST, 0.06], { dash: true }),
      ...arrow(-w * 0.15, -0.2, w * 0.15, -0.2, 0.12),
    ],
    model: (w, _d, h) => [
      ...pillarModel(-w / 2 + GATE_POST / 2, h + 0.3),
      ...pillarModel(w / 2 - GATE_POST / 2, h + 0.3),
      ...gateBars(-w / 2 + GATE_POST, w / 2 - GATE_POST, h, 0.06),
      box(0, 0, 0, w, 0.08, 0.03, "metal"),
    ],
  },
  {
    id: "gate-wicket",
    name: "Pedestrian gate",
    category: "site",
    w: 1.5,
    d: 0.3,
    h: 1.8,
    tags: "wicket small gate",
    symbol: (w, d) => {
      const p = 0.23;
      const leaf = w - 2 * p;
      return [
        rect(-w / 2 + p / 2, 0, p, d, "stone", { stroke: "line" }),
        rect(w / 2 - p / 2, 0, p, d, "stone", { stroke: "line" }),
        line([-w / 2 + p, 0, -w / 2 + p + leaf * 0.7, -leaf * 0.7], { stroke: "line" }),
        line(arcPts(-w / 2 + p, 0, leaf, 0, -PI / 4, 12), { dash: true }),
      ];
    },
    model: (w, _d, h) => [...pillarModel(-w / 2 + 0.115, h + 0.2, 0.23), ...pillarModel(w / 2 - 0.115, h + 0.2, 0.23), ...gateBars(-w / 2 + 0.23, w / 2 - 0.23, h)],
  },
  {
    id: "compound-wall",
    name: "Compound wall",
    category: "site",
    w: 4,
    d: 0.23,
    h: 1.5,
    stretch: true,
    tags: "boundary fence wall",
    symbol: (w, d) => [rect(0, 0, w, d, "stone", { stroke: "line" }), ...hatch(0, 0, w, d, 0.15)],
    model: (w, d, h) => {
      const out: Part[] = [box(0, 0, 0, w, d, h, "plaster"), box(0, 0, h, w + 0.04, d + 0.08, 0.06, "stone")];
      const n = Math.max(1, Math.round(w / 3));
      for (let i = 0; i <= n; i++) out.push(box(-w / 2 + (w * i) / n, 0, 0, 0.3, d + 0.08, h + 0.12, "plaster"));
      return out;
    },
  },
  {
    id: "fence",
    name: "MS grill fence",
    category: "site",
    w: 4,
    d: 0.2,
    h: 1.5,
    stretch: true,
    tags: "railing grill boundary",
    symbol: (w, d) => [rect(0, 0, w, d * 0.4, "metal", { stroke: "line" }), ...Array.from({ length: Math.max(2, Math.round(w / 2)) + 1 }, (_, i) => rect(-w / 2 + (w * i) / Math.max(2, Math.round(w / 2)), 0, 0.23, d, "stone"))],
    model: (w, _d, h) => {
      const n = Math.max(2, Math.round(w / 2));
      const out: Part[] = [box(0, 0, 0, w, 0.23, 0.6, "plaster")];
      for (let i = 0; i <= n; i++) out.push(box(-w / 2 + (w * i) / n, 0, 0, 0.23, 0.23, h + 0.1, "plaster"));
      for (let i = 0; i < n; i++) out.push(...gateBars(-w / 2 + (w * i) / n + 0.12, -w / 2 + (w * (i + 1)) / n - 0.12, h - 0.6).map((p) => ({ ...p, z: p.z + 0.6 })));
      return out;
    },
  },
  {
    id: "pillar",
    name: "Gate pillar with lamp",
    category: "site",
    w: 0.45,
    d: 0.45,
    h: 2.1,
    symbol: (w, d) => [rect(0, 0, w, d, "stone", { stroke: "line" }), circle(0, 0, Math.min(w, d) * 0.25, "paper")],
    model: (w, _d, h) => [box(0, 0, 0, w, w, h, "plaster"), box(0, 0, h, w + 0.08, w + 0.08, 0.08, "stone"), sph(0, 0, h + 0.22, w * 0.3, "light")],
  },
  {
    id: "driveway",
    name: "Driveway paving",
    category: "site",
    w: 3.5,
    d: 6,
    h: 0.03,
    tags: "pavers interlock road",
    symbol: (w, d) => [rect(0, 0, w, d, "paving", { stroke: "line" }), ...hatch(0, 0, w, d, 0.4, "x"), ...hatch(0, 0, w, d, 0.6, "y")],
    model: (w, d, h) => [box(0, 0, 0, w, d, h, "paving")],
  },
  {
    id: "parking-bay",
    name: "Parking bay",
    category: "site",
    w: 2.5,
    d: 5,
    h: 0.01,
    tags: "car park marking",
    symbol: (w, d) => [rect(0, 0, w, d, "none", { stroke: "line" }), line([-w / 2 + 0.3, -d / 2 + 0.6, w / 2 - 0.3, -d / 2 + 0.6])],
    model: (w, d) => [box(0, 0, 0, w, d, 0.005, "tarmac"), box(-w / 2 + 0.05, 0, 0.005, 0.1, d, 0.005, "white"), box(w / 2 - 0.05, 0, 0.005, 0.1, d, 0.005, "white")],
  },
  {
    id: "ramp",
    name: "Ramp",
    category: "site",
    w: 3,
    d: 1.5,
    h: 0.45,
    tags: "slope plinth",
    symbol: (w, d) => [rect(0, 0, w, d, "stone", { stroke: "line" }), ...arrow(0, -d / 2 + 0.15, 0, d / 2 - 0.15, 0.2), ...hatch(0, 0, w, d, 0.25, "x")],
    model: (w, d, h) => [box(0, 0, -h / 2, w, Math.hypot(d, h), h / 2, "concrete", { rx: Math.atan2(h, d) })],
  },
  {
    id: "footpath",
    name: "Garden path",
    category: "site",
    w: 1.2,
    d: 4,
    h: 0.03,
    tags: "walkway stepping stone",
    symbol: (w, d) => {
      const n = Math.max(2, Math.round(d / 0.6));
      return Array.from({ length: n }, (_, i) => rect(0, -d / 2 + (d / n) * (i + 0.5), w * 0.8, (d / n) * 0.75, "stone", { r: 0.06 }));
    },
    model: (w, d, h) => {
      const n = Math.max(2, Math.round(d / 0.6));
      return Array.from({ length: n }, (_, i) => box(0, -d / 2 + (d / n) * (i + 0.5), 0, w * 0.8, (d / n) * 0.75, h, "stone"));
    },
  },
  {
    id: "security-cabin",
    name: "Security cabin",
    category: "site",
    w: 1.8,
    d: 1.8,
    h: 2.5,
    tags: "guard booth watchman",
    symbol: (w, d) => [rect(0, 0, w, d, "paper", { stroke: "line" }), rect(0, 0, w - 0.2, d - 0.2, "none"), line([-w / 2 + 0.3, -d / 2, w / 2 - 0.3, -d / 2], { stroke: "line" })],
    model: (w, d, h) => [box(0, 0, 0, w, d, h - 0.15, "plaster"), box(0, 0, h - 0.15, w + 0.3, d + 0.3, 0.15, "concrete"), box(0, -d / 2 - 0.005, 1.0, w * 0.7, 0.02, 0.9, "glass")],
  },
  {
    id: "street-light",
    name: "Lamp post",
    category: "site",
    w: 0.35,
    d: 0.35,
    h: 3.5,
    tags: "light pole bollard",
    symbol: (w) => [circle(0, 0, w / 2, "paper", { stroke: "line" }), circle(0, 0, w * 0.2, "accent", { stroke: "none" })],
    model: (w, _d, h) => [cyl(0, 0, 0, w * 0.3, 0.3, "concrete"), cyl(0, 0, 0.3, 0.05, h - 0.5, "metal"), sph(0, 0, h - 0.1, 0.18, "light")],
  },

  // ---------------------------------------------------------- vehicles
  {
    id: "car-sedan",
    name: "Car – sedan",
    category: "vehicles",
    w: 1.8,
    d: 4.5,
    h: 1.48,
    color: "#7d1a26",
    tags: "car vehicle parking",
    symbol: (w, d) => carSym(w, d, "sedan"),
    model: (w, d, h) => carModel(w, d, h, "sedan"),
  },
  {
    id: "car-hatch",
    name: "Car – hatchback",
    category: "vehicles",
    w: 1.7,
    d: 3.85,
    h: 1.52,
    color: "#f2f2ef",
    tags: "small car vehicle",
    symbol: (w, d) => carSym(w, d, "hatch"),
    model: (w, d, h) => carModel(w, d, h, "hatch"),
  },
  {
    id: "car-suv",
    name: "Car – SUV",
    category: "vehicles",
    w: 1.9,
    d: 4.7,
    h: 1.8,
    color: "#2b2f36",
    tags: "suv jeep vehicle",
    symbol: (w, d) => carSym(w, d, "suv"),
    model: (w, d, h) => carModel(w, d, h, "suv"),
  },
  {
    id: "motorbike",
    name: "Motorbike",
    category: "vehicles",
    w: 0.75,
    d: 2.05,
    h: 1.1,
    color: "#1f2937",
    tags: "bike two wheeler",
    symbol: (w, d) => twoWheelerSym(w, d, false),
    model: (w, d, h) => twoWheelerModel(w, d, h, false),
  },
  {
    id: "scooter",
    name: "Scooter",
    category: "vehicles",
    w: 0.7,
    d: 1.8,
    h: 1.15,
    color: "#2563eb",
    tags: "activa two wheeler",
    symbol: (w, d) => twoWheelerSym(w, d, true),
    model: (w, d, h) => twoWheelerModel(w, d, h, true),
  },
  {
    id: "bicycle",
    name: "Bicycle",
    category: "vehicles",
    w: 0.6,
    d: 1.75,
    h: 1.0,
    color: "#0f766e",
    tags: "cycle",
    symbol: (w, d) => [
      ellipse(0, d * 0.3, 0.05, d * 0.18, "none", { stroke: "line" }),
      ellipse(0, -d * 0.3, 0.05, d * 0.18, "none", { stroke: "line" }),
      line([0, -d * 0.3, 0, d * 0.3], { stroke: "line" }),
      line([-w / 2, d * 0.28, w / 2, d * 0.28], { stroke: "line" }),
    ],
    model: (w, d, h) => [
      cyl(0, d * 0.3, 0.34, 0.34, 0.04, "rubber", { axis: "x" }),
      cyl(0, -d * 0.3, 0.34, 0.34, 0.04, "rubber", { axis: "x" }),
      box(0, 0, 0.5, 0.04, d * 0.6, 0.04, "body"),
      box(0, d * 0.28, 0.34, 0.03, 0.03, h - 0.34, "chrome"),
      box(0, d * 0.28, h - 0.02, w, 0.03, 0.03, "chrome"),
      box(0, -d * 0.12, 0.88, 0.12, 0.25, 0.05, "black"),
    ],
  },

  // ---------------------------------------------------------- landscape
  {
    id: "tree",
    name: "Shade tree",
    category: "landscape",
    w: 4.5,
    d: 4.5,
    h: 6.5,
    tags: "neem mango tree plant",
    symbol: (w) => [canopy(0, 0, w / 2, 9, "leaf"), canopy(0, 0, w * 0.32, 7, "leaf2", { stroke: "thin" }), circle(0, 0, w * 0.05, "wood")],
    model: (w, d, h) => treeModel(w, d, h, 5),
  },
  {
    id: "tree-small",
    name: "Ornamental tree",
    category: "landscape",
    w: 2.5,
    d: 2.5,
    h: 4,
    tags: "small tree plant",
    symbol: (w) => [canopy(0, 0, w / 2, 7, "leaf2"), circle(0, 0, w * 0.06, "wood")],
    model: (w, d, h) => treeModel(w, d, h, 3, "leaf2"),
  },
  {
    id: "palm",
    name: "Coconut palm",
    category: "landscape",
    w: 4,
    d: 4,
    h: 8,
    tags: "palm coconut tree",
    symbol: (w) => {
      const out: Prim[] = [circle(0, 0, w / 2, "none", { stroke: "thin", dash: true })];
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * PI * 2;
        const r = w / 2;
        out.push(
          poly(
            [0, 0, Math.cos(a - 0.12) * r * 0.55, Math.sin(a - 0.12) * r * 0.55, Math.cos(a) * r, Math.sin(a) * r, Math.cos(a + 0.12) * r * 0.55, Math.sin(a + 0.12) * r * 0.55],
            "leaf",
            { stroke: "thin" },
          ),
        );
      }
      out.push(circle(0, 0, w * 0.06, "wood"));
      return out;
    },
    model: (w, _d, h) => {
      const r = w / 2;
      const out: Part[] = [cyl(0, 0, 0, 0.16, h, "trunk", { r2: 0.12, seg: 10 })];
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * PI * 2;
        out.push(box(Math.cos(a) * r * 0.45, Math.sin(a) * r * 0.45, h - 0.35 - (i % 2) * 0.2, r * 0.95, 0.35, 0.03, "leaf", { rz: a, rx: 0 }));
      }
      out.push(sph(0, 0, h - 0.1, 0.35, "leafDark"));
      return out;
    },
  },
  {
    id: "shrub",
    name: "Shrub",
    category: "landscape",
    w: 1,
    d: 1,
    h: 1,
    tags: "bush plant",
    symbol: (w) => [canopy(0, 0, w / 2, 6, "leaf2")],
    model: (w, d, h) => [sph(0, 0, h * 0.45, Math.min(w, d) / 2, "leaf2", { sz: h / Math.min(w, d) })],
  },
  {
    id: "hedge",
    name: "Hedge",
    category: "landscape",
    w: 3,
    d: 0.6,
    h: 1.2,
    stretch: true,
    tags: "bush row boundary",
    symbol: (w, d) => [rect(0, 0, w, d, "leaf2", { r: d / 2 })],
    model: (w, d, h) => [box(0, 0, 0, w, d, h, "leaf2")],
  },
  {
    id: "lawn",
    name: "Lawn",
    category: "landscape",
    w: 6,
    d: 4,
    h: 0.02,
    tags: "grass garden turf",
    symbol: (w, d) => {
      const out: Prim[] = [rect(0, 0, w, d, "grass", { stroke: "line" })];
      const step = 0.5;
      for (let x = -w / 2 + step / 2; x < w / 2; x += step)
        for (let y = -d / 2 + step / 2; y < d / 2; y += step) {
          const k = Math.round(x * 7 + y * 13) % 2 ? 0.08 : 0;
          out.push(line([x + k - 0.05, y, x + k, y + 0.08, x + k + 0.05, y]));
        }
      return out;
    },
    model: (w, d, h) => [box(0, 0, 0, w, d, h, "grass")],
  },
  {
    id: "flower-bed",
    name: "Flower bed",
    category: "landscape",
    w: 3,
    d: 0.9,
    h: 0.35,
    tags: "garden flowers planter",
    symbol: (w, d) => {
      const out: Prim[] = [rect(0, 0, w, d, "soil", { stroke: "line" })];
      const n = Math.max(3, Math.round(w / 0.35));
      for (let i = 0; i < n; i++) out.push(circle(-w / 2 + (w / n) * (i + 0.5), (i % 2 ? 0.12 : -0.12) * d, Math.min(0.13, d * 0.2), i % 3 ? "leaf2" : "accent", { stroke: "thin" }));
      return out;
    },
    model: (w, d, h) => {
      const out: Part[] = [box(0, 0, 0, w, d, h, "brick"), box(0, 0, h, w - 0.1, d - 0.1, 0.01, "soil")];
      const n = Math.max(3, Math.round(w / 0.35));
      for (let i = 0; i < n; i++) out.push(sph(-w / 2 + (w / n) * (i + 0.5), (i % 2 ? 0.12 : -0.12) * d, h + 0.15, 0.17, i % 3 ? "leaf2" : i % 2 ? "flower1" : "flower2"));
      return out;
    },
  },
  {
    id: "planter",
    name: "Planter pot",
    category: "landscape",
    w: 0.6,
    d: 0.6,
    h: 1.1,
    tags: "pot plant indoor",
    symbol: (w) => [circle(0, 0, w / 2, "stone", { stroke: "line" }), canopy(0, 0, w * 0.4, 6, "leaf2", { stroke: "thin" })],
    model: (w, _d, h) => [cyl(0, 0, 0, w * 0.35, h * 0.38, "stone", { r2: w * 0.48 }), sph(0, 0, h * 0.68, w * 0.5, "leaf2", { sz: 1.2 })],
  },
  {
    id: "tulsi",
    name: "Tulsi vrindavan",
    category: "landscape",
    w: 0.6,
    d: 0.6,
    h: 1.2,
    tags: "tulsi holy basil pooja",
    symbol: (w) => [rect(0, 0, w, w, "stone", { stroke: "line" }), rect(0, 0, w * 0.6, w * 0.6, "paper"), canopy(0, 0, w * 0.25, 5, "leaf2", { stroke: "thin" })],
    model: (w, _d, h) => [box(0, 0, 0, w, w, 0.15, "stone"), box(0, 0, 0.15, w * 0.75, w * 0.75, h * 0.55, "plaster"), box(0, 0, 0.15 + h * 0.55, w, w, 0.06, "stone"), sph(0, 0, h * 0.85, w * 0.3, "leaf2")],
  },
  {
    id: "pool",
    name: "Swimming pool",
    category: "landscape",
    w: 8,
    d: 4,
    h: 0.1,
    tags: "pool water",
    symbol: (w, d) => {
      const out: Prim[] = [rect(0, 0, w, d, "stone", { stroke: "line" }), rect(0, 0, w - 0.6, d - 0.6, "water", { stroke: "line" })];
      for (let i = 1; i <= 3; i++) {
        const y = -d / 2 + 0.3 + ((d - 0.6) * i) / 4;
        out.push(line(Array.from({ length: 13 }, (_, k) => [-w / 2 + 0.6 + ((w - 1.2) * k) / 12, y + (k % 2 ? 0.06 : -0.06)]).flat()));
      }
      for (let s = 0; s < 3; s++) out.push(line([w / 2 - 0.3 - 0.3 * (s + 1), -d / 2 + 0.3, w / 2 - 0.3 - 0.3 * (s + 1), -d / 2 + 1.3]));
      return out;
    },
    model: (w, d) => [
      box(0, d / 2 - 0.15, 0, w, 0.3, 0.12, "stone"),
      box(0, -d / 2 + 0.15, 0, w, 0.3, 0.12, "stone"),
      box(-w / 2 + 0.15, 0, 0, 0.3, d, 0.12, "stone"),
      box(w / 2 - 0.15, 0, 0, 0.3, d, 0.12, "stone"),
      box(0, 0, 0.0, w - 0.6, d - 0.6, 0.06, "water"),
    ],
  },
  {
    id: "fountain",
    name: "Fountain",
    category: "landscape",
    w: 2,
    d: 2,
    h: 1.2,
    tags: "water feature",
    symbol: (w) => [circle(0, 0, w / 2, "stone", { stroke: "line" }), circle(0, 0, w / 2 - 0.15, "water"), circle(0, 0, w * 0.12, "stone", { stroke: "line" })],
    model: (w, _d, h) => [
      cyl(0, 0, 0, w / 2, 0.45, "stone", { seg: 32 }),
      cyl(0, 0, 0.4, w / 2 - 0.12, 0.04, "water", { seg: 32 }),
      cyl(0, 0, 0, w * 0.08, h * 0.8, "stone"),
      cyl(0, 0, h * 0.75, w * 0.25, 0.08, "stone", { r2: w * 0.18 }),
    ],
  },
  {
    id: "bench",
    name: "Garden bench",
    category: "landscape",
    w: 1.5,
    d: 0.55,
    h: 0.8,
    tags: "seat",
    symbol: (w, d) => [rect(0, 0, w, d, "wood", { stroke: "line" }), ...hatch(0, -0.05, w, d - 0.1, 0.1, "x"), rect(0, d / 2 - 0.04, w, 0.08, "wood")],
    model: (w, d, h) => [box(0, -0.03, 0.42, w, d - 0.08, 0.05, "wood"), box(0, d / 2 - 0.04, 0.47, w, 0.04, h - 0.47, "wood"), ...[-1, 1].map((s) => box((s * (w / 2 - 0.08)), 0, 0, 0.06, d, 0.42, "metal"))],
  },
  {
    id: "pergola",
    name: "Pergola",
    category: "landscape",
    w: 3.5,
    d: 3,
    h: 2.7,
    tags: "gazebo shade",
    symbol: (w, d) => [
      ...[
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ].map(([a, b]) => rect((a * (w / 2 - 0.1)), b * (d / 2 - 0.1), 0.2, 0.2, "wood", { stroke: "line" })),
      ...hatch(0, 0, w, d, 0.3, "y"),
      rect(0, 0, w, d, "none", { dash: true }),
    ],
    model: (w, d, h) => {
      const out: Part[] = [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ].map(([a, b]) => box(a * (w / 2 - 0.1), b * (d / 2 - 0.1), 0, 0.15, 0.15, h, "wood"));
      out.push(box(0, -d / 2 + 0.1, h - 0.15, w, 0.08, 0.15, "wood"), box(0, d / 2 - 0.1, h - 0.15, w, 0.08, 0.15, "wood"));
      const n = Math.round(w / 0.3);
      for (let i = 0; i <= n; i++) out.push(box(-w / 2 + (w * i) / n, 0, h, 0.05, d + 0.3, 0.12, "woodLight"));
      return out;
    },
  },
  {
    id: "swing",
    name: "Swing (jhoola)",
    category: "landscape",
    w: 2.2,
    d: 1.2,
    h: 2.2,
    tags: "jhula swing",
    symbol: (w, d) => [line([-w / 2, 0, w / 2, 0], { stroke: "line" }), rect(0, 0, w * 0.6, d * 0.4, "wood", { stroke: "line" }), rect(-w / 2, 0, 0.08, d, "metal"), rect(w / 2, 0, 0.08, d, "metal")],
    model: (w, d, h) => [
      box(-w / 2, 0, 0, 0.06, d, 0.06, "metal"),
      box(w / 2, 0, 0, 0.06, d, 0.06, "metal"),
      box(-w / 2, 0, 0, 0.06, 0.06, h, "metal"),
      box(w / 2, 0, 0, 0.06, 0.06, h, "metal"),
      box(0, 0, h, w + 0.06, 0.06, 0.06, "metal"),
      box(0, 0, 0.45, w * 0.6, d * 0.4, 0.05, "wood"),
      box(-w * 0.28, 0, 0.5, 0.015, 0.015, h - 0.5, "chrome"),
      box(w * 0.28, 0, 0.5, 0.015, 0.015, h - 0.5, "chrome"),
    ],
  },

  // ---------------------------------------------------------- living
  { id: "sofa-3", name: "Sofa – 3 seater", category: "living", w: 2.1, d: 0.9, h: 0.85, color: "#7c8696", tags: "couch", symbol: (w, d) => sofaSym(w, d, 3), model: (w, d, h) => sofaModel(w, d, h, 3) },
  { id: "sofa-2", name: "Sofa – 2 seater", category: "living", w: 1.55, d: 0.9, h: 0.85, color: "#7c8696", tags: "couch loveseat", symbol: (w, d) => sofaSym(w, d, 2), model: (w, d, h) => sofaModel(w, d, h, 2) },
  {
    id: "sofa-l",
    name: "L-shaped sofa",
    category: "living",
    w: 2.7,
    d: 1.8,
    h: 0.85,
    color: "#8a8178",
    tags: "corner sectional couch",
    symbol: (w, d) => [
      ...sofaSym(w, 0.9, 3).map((p) => shift(p, 0, d / 2 - 0.45)),
      rect(-w / 2 + 0.45, -0.45, 0.9, d - 0.9, "fabric", { r: 0.06 }),
      rect(-w / 2 + 0.11, -0.45, 0.22, d - 0.9, "fabric2", { r: 0.05 }),
    ],
    model: (w, d, h) => [
      ...sofaModel(w, 0.9, h, 3).map((p) => ({ ...p, y: p.y + d / 2 - 0.45 })),
      box(-w / 2 + 0.45, -0.45, 0.06, 0.9, d - 0.9, 0.3, "fabric"),
      box(-w / 2 + 0.11, -0.45, 0.36, 0.22, d - 0.9, h - 0.36, "fabric"),
      box(-w / 2 + 0.5, -0.45, 0.36, 0.6, d - 0.95, 0.12, "cushion"),
    ],
  },
  {
    id: "armchair",
    name: "Armchair",
    category: "living",
    w: 0.85,
    d: 0.85,
    h: 0.85,
    color: "#a3785a",
    symbol: (w, d) => sofaSym(w, d, 1),
    model: (w, d, h) => sofaModel(w, d, h, 1),
  },
  {
    id: "coffee-table",
    name: "Coffee table",
    category: "living",
    w: 1.2,
    d: 0.6,
    h: 0.42,
    tags: "center table",
    symbol: (w, d) => [rect(0, 0, w, d, "wood", { r: 0.04 }), rect(0, 0, w - 0.12, d - 0.12, "none")],
    model: (w, d, h) => tableModel(w, d, h, "wood", 0.08),
  },
  {
    id: "tv-unit",
    name: "TV unit with TV",
    category: "living",
    w: 1.8,
    d: 0.45,
    h: 0.5,
    tags: "television console entertainment",
    symbol: (w, d) => [rect(0, 0, w, d, "wood"), rect(0, d / 2 - 0.08, w * 0.7, 0.06, "dark", { stroke: "none" }), line([-w / 6, -d / 2, -w / 6, d / 2]), line([w / 6, -d / 2, w / 6, d / 2])],
    model: (w, d, h) => [box(0, 0, 0.08, w, d, h - 0.08, "woodDark"), box(0, d / 2 - 0.1, h, w * 0.1, 0.12, 0.08, "black"), box(0, d / 2 - 0.08, h + 0.08, w * 0.68, 0.04, w * 0.68 * 0.56, "black")],
  },
  {
    id: "bookshelf",
    name: "Bookshelf",
    category: "living",
    w: 1.2,
    d: 0.35,
    h: 2.0,
    tags: "shelf books storage",
    symbol: (w, d) => [rect(0, 0, w, d, "wood"), line([-w / 2, -d / 2, w / 2, d / 2]), line([-w / 2, d / 2, w / 2, -d / 2])],
    model: (w, d, h) => {
      const out: Part[] = [box(0, d / 2 - 0.01, 0, w, 0.02, h, "woodDark"), box(-w / 2 + 0.01, 0, 0, 0.02, d, h, "woodDark"), box(w / 2 - 0.01, 0, 0, 0.02, d, h, "woodDark")];
      for (let i = 0; i <= 5; i++) out.push(box(0, 0, (h * i) / 5 - (i === 5 ? 0.02 : 0), w, d, 0.02, "woodDark"));
      for (let i = 0; i < 5; i++) out.push(box(-w * 0.1, 0.02, (h * i) / 5 + 0.02, w * 0.7, d * 0.7, h / 5 - 0.08, i % 2 ? "fabric2" : "red"));
      return out;
    },
  },
  {
    id: "rug",
    name: "Rug / carpet",
    category: "living",
    w: 2.4,
    d: 1.6,
    h: 0.01,
    color: "#b9a68a",
    symbol: (w, d) => [rect(0, 0, w, d, "fabric2", { stroke: "thin" }), rect(0, 0, w - 0.2, d - 0.2, "none", { dash: true })],
    model: (w, d) => [box(0, 0, 0, w, d, 0.012, "fabric2")],
  },
  {
    id: "side-table",
    name: "Side table",
    category: "living",
    w: 0.5,
    d: 0.5,
    h: 0.55,
    symbol: (w) => [circle(0, 0, w / 2, "wood")],
    model: (w, _d, h) => [cyl(0, 0, h - 0.03, w / 2, 0.03, "wood", { seg: 28 }), cyl(0, 0, 0, 0.03, h - 0.03, "metal"), cyl(0, 0, 0, w * 0.3, 0.02, "metal")],
  },
  {
    id: "floor-lamp",
    name: "Floor lamp",
    category: "living",
    w: 0.42,
    d: 0.42,
    h: 1.6,
    tags: "standing light",
    symbol: (w) => [circle(0, 0, w / 2, "accent"), circle(0, 0, w * 0.12, "metal")],
    model: (w, _d, h) => [cyl(0, 0, 0, w * 0.34, 0.025, "metal"), cyl(0, 0, 0.02, 0.012, h - 0.25, "metal"), cyl(0, 0, h - 0.3, w / 2, 0.3, "light", { r2: w * 0.38 })],
  },
  {
    id: "wall-art",
    name: "Framed wall art",
    category: "living",
    w: 1.2,
    d: 0.04,
    h: 0.8,
    elev: 1.2,
    tags: "painting picture frame",
    symbol: (w, d) => [rect(0, 0, w, d, "accent")],
    model: (w, d, h) => [box(0, 0, 0, w, d, h, "black"), box(0, -d / 2 - 0.002, 0.03, w - 0.06, 0.004, h - 0.06, "cushion")],
  },

  // ---------------------------------------------------------- bedroom
  { id: "bed-king", name: "King bed", category: "bedroom", w: 1.95, d: 2.1, h: 1.05, color: "#9aa7b8", tags: "double bed master", symbol: (w, d) => bedSym(w, d, 2), model: (w, d, h) => bedModel(w, d, h, 2) },
  { id: "bed-queen", name: "Queen bed", category: "bedroom", w: 1.6, d: 2.1, h: 1.0, color: "#9aa7b8", tags: "double bed", symbol: (w, d) => bedSym(w, d, 2), model: (w, d, h) => bedModel(w, d, h, 2) },
  { id: "bed-single", name: "Single bed", category: "bedroom", w: 1.0, d: 2.0, h: 0.9, color: "#9aa7b8", tags: "kids bed", symbol: (w, d) => bedSym(w, d, 1), model: (w, d, h) => bedModel(w, d, h, 1) },
  {
    id: "wardrobe",
    name: "Wardrobe",
    category: "bedroom",
    w: 1.8,
    d: 0.6,
    h: 2.1,
    tags: "almirah cupboard closet storage",
    symbol: (w, d) => {
      const out: Prim[] = [rect(0, 0, w, d, "wood"), line([-w / 2 + 0.05, 0.05, w / 2 - 0.05, 0.05], { dash: true })];
      const doors = Math.max(2, Math.round(w / 0.6));
      for (let i = 1; i < doors; i++) out.push(line([-w / 2 + (w * i) / doors, -d / 2, -w / 2 + (w * i) / doors, -d / 2 + 0.06]));
      return out;
    },
    model: (w, d, h) => {
      const doors = Math.max(2, Math.round(w / 0.6));
      const out: Part[] = [box(0, 0, 0, w, d, h, "woodLight")];
      for (let i = 1; i < doors; i++) out.push(box(-w / 2 + (w * i) / doors, -d / 2 - 0.003, 0.05, 0.008, 0.01, h - 0.1, "woodDark"));
      for (let i = 0; i < doors; i++) out.push(box(-w / 2 + (w * (i + 0.5)) / doors + (i % 2 ? -1 : 1) * (w / doors) * 0.38, -d / 2 - 0.015, h * 0.45, 0.02, 0.02, 0.25, "chrome"));
      return out;
    },
  },
  {
    id: "dresser",
    name: "Dresser with mirror",
    category: "bedroom",
    w: 1.0,
    d: 0.45,
    h: 0.78,
    tags: "dressing table vanity",
    symbol: (w, d) => [rect(0, 0, w, d, "wood"), rect(0, d / 2 - 0.03, w * 0.7, 0.04, "glass", { stroke: "thin" }), ...chairSym(0, -d / 2 - 0.22, 0.38, "up")],
    model: (w, d, h) => [box(0, 0, 0, w, d, h, "wood"), box(0, d / 2 - 0.02, h, w * 0.7, 0.03, 0.9, "mirror"), cyl(0, -d / 2 - 0.22, 0, 0.18, 0.45, "cushion", { seg: 20 })],
  },
  {
    id: "nightstand",
    name: "Bedside table",
    category: "bedroom",
    w: 0.45,
    d: 0.4,
    h: 0.55,
    tags: "side table night stand",
    symbol: (w, d) => [rect(0, 0, w, d, "wood"), circle(0, 0.03, Math.min(w, d) * 0.22, "paper", { stroke: "thin" })],
    model: (w, d, h) => [box(0, 0, 0, w, d, h, "wood"), cyl(0, 0.03, h, 0.06, 0.25, "metal"), cyl(0, 0.03, h + 0.25, 0.12, 0.18, "light", { r2: 0.07 })],
  },
  {
    id: "study-desk",
    name: "Study desk with chair",
    category: "bedroom",
    w: 1.2,
    d: 1.1,
    h: 0.75,
    tags: "study table writing",
    symbol: (w, d) => [rect(0, d / 2 - 0.3, w, 0.6, "wood"), ...chairSym(0, d / 2 - 0.85, 0.45, "up")],
    model: (w, d, h) => [...tableModel(w, 0.6, h, "woodLight").map((p) => ({ ...p, y: p.y + d / 2 - 0.3 })), ...chairModel(0, d / 2 - 0.85, 0)],
  },

  // ---------------------------------------------------------- dining
  {
    id: "dining-4",
    name: "Dining – 4 seater",
    category: "dining",
    w: 1.3,
    d: 1.9,
    h: 0.76,
    tags: "dining table chairs",
    symbol: (w, d) => [
      ...chairSym(-w * 0.22, -d / 2 + 0.25, 0.44, "up"),
      ...chairSym(w * 0.22, -d / 2 + 0.25, 0.44, "up"),
      ...chairSym(-w * 0.22, d / 2 - 0.25, 0.44, "down"),
      ...chairSym(w * 0.22, d / 2 - 0.25, 0.44, "down"),
      rect(0, 0, w * 0.95, d - 1.0, "wood", { r: 0.03 }),
    ],
    model: (w, d, h) => [
      ...tableModel(w * 0.95, d - 1.0, h),
      ...chairModel(-w * 0.22, -d / 2 + 0.25, 0),
      ...chairModel(w * 0.22, -d / 2 + 0.25, 0),
      ...chairModel(-w * 0.22, d / 2 - 0.25, PI),
      ...chairModel(w * 0.22, d / 2 - 0.25, PI),
    ],
  },
  {
    id: "dining-6",
    name: "Dining – 6 seater",
    category: "dining",
    w: 2.6,
    d: 1.9,
    h: 0.76,
    tags: "dining table chairs",
    symbol: (w, d) => [
      ...[-0.5, 0.5].flatMap((k) => [...chairSym(k * 0.62, -d / 2 + 0.25, 0.44, "up"), ...chairSym(k * 0.62, d / 2 - 0.25, 0.44, "down")]),
      ...chairSym(-w / 2 + 0.25, 0, 0.44, "right"),
      ...chairSym(w / 2 - 0.25, 0, 0.44, "left"),
      rect(0, 0, w - 1.0, d - 1.0, "wood", { r: 0.03 }),
    ],
    model: (w, d, h) => [
      ...tableModel(w - 1.0, d - 1.0, h),
      ...[-0.31, 0.31].flatMap((x) => [...chairModel(x, -d / 2 + 0.25, 0), ...chairModel(x, d / 2 - 0.25, PI)]),
      ...chairModel(-w / 2 + 0.25, 0, -PI / 2),
      ...chairModel(w / 2 - 0.25, 0, PI / 2),
    ],
  },
  {
    id: "dining-round",
    name: "Round dining – 4",
    category: "dining",
    w: 1.9,
    d: 1.9,
    h: 0.76,
    tags: "round table",
    symbol: (w) => [
      ...chairSym(0, -w / 2 + 0.25, 0.44, "up"),
      ...chairSym(0, w / 2 - 0.25, 0.44, "down"),
      ...chairSym(-w / 2 + 0.25, 0, 0.44, "right"),
      ...chairSym(w / 2 - 0.25, 0, 0.44, "left"),
      circle(0, 0, w / 2 - 0.45, "wood"),
    ],
    model: (w, _d, h) => [
      cyl(0, 0, h - 0.04, w / 2 - 0.45, 0.04, "wood", { seg: 36 }),
      cyl(0, 0, 0, 0.06, h - 0.04, "woodDark"),
      cyl(0, 0, 0, 0.25, 0.04, "woodDark"),
      ...chairModel(0, -w / 2 + 0.25, 0),
      ...chairModel(0, w / 2 - 0.25, PI),
      ...chairModel(-w / 2 + 0.25, 0, -PI / 2),
      ...chairModel(w / 2 - 0.25, 0, PI / 2),
    ],
  },

  // ---------------------------------------------------------- kitchen
  {
    id: "counter",
    name: "Kitchen counter",
    category: "kitchen",
    w: 2.4,
    d: 0.6,
    h: 0.85,
    stretch: true,
    tags: "platform granite slab cabinet",
    symbol: (w, d) => [rect(0, 0, w, d, "stone", { stroke: "line" }), line([-w / 2, -d / 2 + 0.05, w / 2, -d / 2 + 0.05])],
    model: (w, d, h) => {
      const out: Part[] = [box(0, 0.02, 0.1, w, d - 0.04, h - 0.14, "woodLight"), box(0, 0, h - 0.04, w + 0.02, d + 0.02, 0.04, "granite"), box(0, 0.04, 0, w, d - 0.1, 0.1, "black")];
      const n = Math.max(1, Math.round(w / 0.6));
      for (let i = 1; i < n; i++) out.push(box(-w / 2 + (w * i) / n, -d / 2 + 0.015, 0.12, 0.006, 0.01, h - 0.18, "woodDark"));
      return out;
    },
  },
  {
    id: "counter-l",
    name: "L-shaped kitchen",
    category: "kitchen",
    w: 2.7,
    d: 2.4,
    h: 0.85,
    tags: "modular kitchen platform corner",
    symbol: (w, d) => [
      poly([-w / 2, d / 2, w / 2, d / 2, w / 2, d / 2 - 0.6, -w / 2 + 0.6, d / 2 - 0.6, -w / 2 + 0.6, -d / 2, -w / 2, -d / 2], "stone", { stroke: "line" }),
      rect(w * 0.15, d / 2 - 0.3, 0.75, 0.42, "paper", { stroke: "thin" }),
      ...[-0.17, 0.17].flatMap((dx) => [-0.1, 0.1].map((dy) => circle(w * 0.15 + dx, d / 2 - 0.3 + dy, 0.07, "none"))),
      rect(-w / 2 + 0.3, -d * 0.1, 0.45, 0.75, "metal", { stroke: "thin", r: 0.04 }),
    ],
    model: (w, d, h) => [
      box(0, d / 2 - 0.3, 0.1, w, 0.56, h - 0.14, "woodLight"),
      box(-w / 2 + 0.3, -0.3, 0.1, 0.56, d - 0.6, h - 0.14, "woodLight"),
      box(0, d / 2 - 0.3, h - 0.04, w, 0.62, 0.04, "granite"),
      box(-w / 2 + 0.3, -0.3, h - 0.04, 0.62, d - 0.6, 0.04, "granite"),
      box(w * 0.15, d / 2 - 0.3, h, 0.7, 0.42, 0.015, "black"),
      box(-w / 2 + 0.3, -d * 0.1, h - 0.05, 0.42, 0.7, 0.02, "chrome"),
      box(0, d / 2 - 0.17, 1.45, w, 0.34, 0.7, "woodLight"),
    ],
  },
  {
    id: "island",
    name: "Kitchen island",
    category: "kitchen",
    w: 1.8,
    d: 0.9,
    h: 0.9,
    tags: "breakfast counter",
    symbol: (w, d) => [rect(0, 0, w, d, "stone", { stroke: "line" }), rect(0, 0, w - 0.1, d - 0.1, "none")],
    model: (w, d, h) => [box(0, 0.05, 0, w - 0.1, d - 0.2, h - 0.04, "woodDark"), box(0, 0, h - 0.04, w, d, 0.04, "marble")],
  },
  {
    id: "sink",
    name: "Sink",
    category: "kitchen",
    w: 0.8,
    d: 0.5,
    h: 0.2,
    elev: 0.85,
    tags: "kitchen sink double bowl",
    symbol: (w, d) => [rect(0, 0, w, d, "metal", { r: 0.03 }), rect(-w * 0.22, -0.02, w * 0.38, d * 0.7, "paper", { r: 0.04 }), rect(w * 0.22, -0.02, w * 0.38, d * 0.7, "paper", { r: 0.04 }), circle(0, d / 2 - 0.06, 0.025, "dark")],
    model: (w, d) => [box(0, 0, -0.18, w, d, 0.2, "chrome"), box(0, d / 2 - 0.06, 0.02, 0.03, 0.03, 0.28, "chrome"), box(0, d / 2 - 0.15, 0.28, 0.03, 0.2, 0.03, "chrome")],
  },
  {
    id: "hob",
    name: "Gas hob (4 burner)",
    category: "kitchen",
    w: 0.75,
    d: 0.5,
    h: 0.05,
    elev: 0.85,
    tags: "stove cooktop burner",
    symbol: (w, d) => [rect(0, 0, w, d, "dark", { r: 0.02 }), ...[-0.25, 0.25].flatMap((dx) => [-0.22, 0.22].map((dy) => circle(dx * w, dy * d, Math.min(w, d) * 0.12, "none", { stroke: "thin" })))],
    model: (w, d, h) => [box(0, 0, 0, w, d, h * 0.3, "black"), ...[-0.25, 0.25].flatMap((dx) => [-0.22, 0.22].map((dy) => cyl(dx * w, dy * d, h * 0.3, 0.06, 0.02, "metal")))],
  },
  {
    id: "fridge",
    name: "Refrigerator",
    category: "kitchen",
    w: 0.75,
    d: 0.72,
    h: 1.8,
    tags: "fridge double door",
    symbol: (w, d) => [rect(0, 0, w, d, "metal", { stroke: "line" }), line([0, -d / 2, 0, -d / 2 + 0.1]), line([-w / 2, -d / 2 + 0.04, w / 2, -d / 2 + 0.04])],
    model: (w, d, h) => [box(0, 0, 0.02, w, d, h - 0.02, "chrome"), box(0, -d / 2 - 0.003, 0.05, 0.006, 0.01, h - 0.1, "black"), box(-0.05, -d / 2 - 0.02, h * 0.55, 0.02, 0.02, 0.4, "black"), box(0.05, -d / 2 - 0.02, h * 0.55, 0.02, 0.02, 0.4, "black")],
  },
  {
    id: "washing-machine",
    name: "Washing machine",
    category: "kitchen",
    w: 0.6,
    d: 0.6,
    h: 0.85,
    tags: "laundry utility washer",
    symbol: (w, d) => [rect(0, 0, w, d, "paper", { stroke: "line" }), circle(0, 0, Math.min(w, d) * 0.32, "glass", { stroke: "thin" })],
    model: (w, d, h) => [box(0, 0, 0, w, d, h, "white"), cyl(0, -d / 2, h * 0.45, Math.min(w, h) * 0.3, 0.03, "glass", { axis: "y", seg: 28 }), box(0, -d / 2 - 0.003, h - 0.12, w * 0.9, 0.006, 0.1, "black")],
  },

  // ---------------------------------------------------------- bathroom
  {
    id: "wc",
    name: "WC – western",
    category: "bath",
    w: 0.4,
    d: 0.7,
    h: 0.8,
    tags: "toilet commode ewc",
    symbol: (w, d) => [rect(0, d / 2 - 0.1, w, 0.2, "ceramic", { r: 0.03, stroke: "line" }), ellipse(0, -0.05, w * 0.45, d * 0.36, "ceramic", { stroke: "line" }), ellipse(0, -0.07, w * 0.3, d * 0.24, "water", { stroke: "thin" })],
    model: (w, d, h) => [box(0, d / 2 - 0.1, 0.4, w, 0.2, h - 0.4, "ceramic"), cyl(0, -0.03, 0, w * 0.3, 0.4, "ceramic", { r2: w * 0.45, seg: 28 }), cyl(0, -0.03, 0.4, w * 0.47, 0.03, "white", { seg: 28 })],
  },
  {
    id: "wc-indian",
    name: "WC – Indian",
    category: "bath",
    w: 0.45,
    d: 0.6,
    h: 0.05,
    tags: "toilet pan iwc squat",
    symbol: (w, d) => [rect(0, 0, w, d, "ceramic", { r: 0.08, stroke: "line" }), ellipse(0, 0.04, w * 0.25, d * 0.32, "water", { stroke: "thin" }), rect(-w * 0.36, -d * 0.25, 0.08, 0.18, "paper", { stroke: "thin" }), rect(w * 0.36, -d * 0.25, 0.08, 0.18, "paper", { stroke: "thin" })],
    model: (w, d) => [box(0, 0, 0, w, d, 0.03, "ceramic"), box(-w * 0.36, -d * 0.25, 0.03, 0.08, 0.18, 0.02, "ceramic"), box(w * 0.36, -d * 0.25, 0.03, 0.08, 0.18, 0.02, "ceramic")],
  },
  {
    id: "basin",
    name: "Wash basin",
    category: "bath",
    w: 0.55,
    d: 0.45,
    h: 0.18,
    elev: 0.8,
    tags: "washbasin sink lavatory",
    symbol: (w, d) => [rect(0, 0, w, d, "ceramic", { r: 0.06, stroke: "line" }), ellipse(0, -0.02, w * 0.33, d * 0.3, "water", { stroke: "thin" }), circle(0, d / 2 - 0.06, 0.025, "dark")],
    model: (w, d, h) => [box(0, 0, 0, w, d, h, "ceramic"), box(0, d / 2 - 0.06, h, 0.03, 0.03, 0.18, "chrome"), box(0, d / 2 - 0.12, h + 0.15, 0.03, 0.12, 0.03, "chrome"), box(0, d / 2 - 0.015, h + 0.25, w * 0.9, 0.01, 0.7, "mirror")],
  },
  {
    id: "vanity",
    name: "Vanity with basin",
    category: "bath",
    w: 1.0,
    d: 0.5,
    h: 0.85,
    tags: "bathroom counter",
    symbol: (w, d) => [rect(0, 0, w, d, "stone", { stroke: "line" }), ellipse(0, -0.02, 0.2, 0.15, "ceramic", { stroke: "thin" })],
    model: (w, d, h) => [box(0, 0, 0.15, w, d, h - 0.19, "woodDark"), box(0, 0, h - 0.04, w, d, 0.04, "marble"), cyl(0, -0.02, h, 0.2, 0.08, "ceramic", { seg: 28 }), box(0, d / 2 - 0.015, h + 0.2, w * 0.9, 0.01, 0.8, "mirror")],
  },
  {
    id: "shower",
    name: "Shower area",
    category: "bath",
    w: 0.9,
    d: 0.9,
    h: 2.1,
    tags: "shower tray enclosure",
    symbol: (w, d) => [rect(0, 0, w, d, "ceramic", { stroke: "line" }), line([-w / 2, -d / 2, w / 2, d / 2]), line([-w / 2, d / 2, w / 2, -d / 2]), circle(0, 0, 0.05, "dark")],
    model: (w, d, h) => [
      box(0, 0, 0, w, d, 0.04, "ceramic"),
      box(0, -d / 2, 0, w, 0.01, h * 0.95, "glass"),
      box(-w / 2, 0, 0, 0.01, d, h * 0.95, "glass"),
      box(w * 0.3, d / 2 - 0.05, h - 0.1, 0.02, 0.3, 0.02, "chrome"),
      cyl(w * 0.3, d / 2 - 0.2, h - 0.12, 0.1, 0.02, "chrome"),
    ],
  },
  {
    id: "bathtub",
    name: "Bathtub",
    category: "bath",
    w: 1.7,
    d: 0.75,
    h: 0.55,
    tags: "tub jacuzzi",
    symbol: (w, d) => [rect(0, 0, w, d, "ceramic", { r: 0.06, stroke: "line" }), rect(0.05, 0, w - 0.25, d - 0.16, "water", { r: 0.18, stroke: "thin" }), circle(-w / 2 + 0.25, 0, 0.03, "dark")],
    model: (w, d, h) => [box(0, 0, 0, w, d, h, "ceramic"), box(0.05, 0, h - 0.02, w - 0.25, d - 0.16, 0.025, "water")],
  },
  {
    id: "geyser",
    name: "Water heater (geyser)",
    category: "bath",
    w: 0.45,
    d: 0.4,
    h: 0.55,
    elev: 1.8,
    tags: "geyser heater",
    symbol: (w, d) => [rect(0, 0, w, d, "paper", { dash: true }), circle(0, 0, Math.min(w, d) * 0.35, "none", { stroke: "thin" })],
    model: (w, d, h) => [cyl(0, 0, 0, Math.min(w, d) / 2, h, "white", { seg: 24 })],
  },

  // ---------------------------------------------------------- office
  {
    id: "office-desk",
    name: "Office desk with chair",
    category: "office",
    w: 1.5,
    d: 1.3,
    h: 0.75,
    tags: "executive table workstation",
    symbol: (w, d) => [rect(0, d / 2 - 0.375, w, 0.75, "wood"), rect(0, d / 2 - 0.12, 0.5, 0.05, "dark", { stroke: "none" }), circle(0, d / 2 - 1.0, 0.26, "fabric")],
    model: (w, d, h) => [
      ...tableModel(w, 0.75, h, "woodDark").map((p) => ({ ...p, y: p.y + d / 2 - 0.375 })),
      box(0, d / 2 - 0.15, h, 0.6, 0.03, 0.36, "black"),
      cyl(0, d / 2 - 1.0, 0, 0.3, 0.05, "metal"),
      cyl(0, d / 2 - 1.0, 0.05, 0.03, 0.4, "metal"),
      cyl(0, d / 2 - 1.0, 0.42, 0.26, 0.08, "black"),
      box(0, d / 2 - 1.24, 0.5, 0.46, 0.06, 0.55, "black"),
    ],
  },
  {
    id: "workstation-4",
    name: "Workstation cluster (4)",
    category: "office",
    w: 2.8,
    d: 2.6,
    h: 0.75,
    tags: "open office linear desks",
    symbol: (w, d) => [
      rect(0, 0, w, 1.2, "wood"),
      line([-w / 2, 0, w / 2, 0], { stroke: "line" }),
      line([0, -0.6, 0, 0.6], { stroke: "line" }),
      ...[-w / 4, w / 4].flatMap((x) => [circle(x, -d / 2 + 0.3, 0.24, "fabric"), circle(x, d / 2 - 0.3, 0.24, "fabric")]),
    ],
    model: (w, d, h) => [
      ...tableModel(w, 1.2, h, "woodLight"),
      box(0, 0, h, w, 0.03, 0.4, "fabric2"),
      ...[-w / 4, w / 4].flatMap((x) => [cyl(x, -d / 2 + 0.3, 0, 0.24, 0.48, "black"), cyl(x, d / 2 - 0.3, 0, 0.24, 0.48, "black")]),
    ],
  },
  {
    id: "conference",
    name: "Conference table (8)",
    category: "office",
    w: 3.6,
    d: 2.4,
    h: 0.75,
    tags: "meeting boardroom",
    symbol: (w, d) => [
      ...[-1.1, -0.37, 0.37, 1.1].flatMap((x) => [...chairSym(x, -d / 2 + 0.25, 0.46, "up"), ...chairSym(x, d / 2 - 0.25, 0.46, "down")]),
      rect(0, 0, w - 0.4, d - 1.0, "wood", { r: 0.3 }),
    ],
    model: (w, d, h) => [
      box(0, 0, h - 0.05, w - 0.4, d - 1.0, 0.05, "woodDark"),
      box(-w / 4, 0, 0, 0.3, 0.6, h - 0.05, "woodDark"),
      box(w / 4, 0, 0, 0.3, 0.6, h - 0.05, "woodDark"),
      ...[-1.1, -0.37, 0.37, 1.1].flatMap((x) => [...chairModel(x, -d / 2 + 0.25, 0), ...chairModel(x, d / 2 - 0.25, PI)]),
    ],
  },
  {
    id: "reception",
    name: "Reception counter",
    category: "office",
    w: 2.4,
    d: 0.8,
    h: 1.05,
    tags: "front desk",
    symbol: (w, d) => [rect(0, 0, w, d, "wood", { r: 0.1 }), rect(0, 0.08, w - 0.2, d - 0.35, "paper")],
    model: (w, d, h) => [box(0, 0, 0, w, d, h, "woodDark"), box(0, -0.05, h, w + 0.05, d * 0.5, 0.04, "marble"), box(0, 0.12, 0.72, w - 0.1, d - 0.3, 0.03, "woodLight")],
  },
  {
    id: "cabinet",
    name: "Filing cabinet",
    category: "office",
    w: 0.5,
    d: 0.6,
    h: 1.3,
    tags: "storage steel almirah",
    symbol: (w, d) => [rect(0, 0, w, d, "metal"), line([-w / 2, -d / 2 + 0.05, w / 2, -d / 2 + 0.05])],
    model: (w, d, h) => [box(0, 0, 0, w, d, h, "metal"), ...[0, 1, 2, 3].map((i) => box(0, -d / 2 - 0.01, (h * (i + 0.6)) / 4, 0.12, 0.02, 0.02, "chrome"))],
  },

  // ---------------------------------------------------------- stairs & services
  { id: "stair-straight", name: "Staircase – straight", category: "services", w: 1.0, d: 4.2, h: 3.0, tags: "stairs steps flight", symbol: (w, d) => stairSym(w, d, 17), model: (w, d, h) => stairModel(w, d, h, 17) },
  {
    id: "stair-dogleg",
    name: "Staircase – dog-legged",
    category: "services",
    w: 2.3,
    d: 3.6,
    h: 3.0,
    tags: "stairs u-shaped landing mid landing",
    symbol: (w, d) => {
      const fw = (w - 0.1) / 2;
      const land = Math.min(1.1, d * 0.3);
      const run = d - land;
      const n = 9;
      const out: Prim[] = [rect(0, 0, w, d, "paper"), rect(0, d / 2 - land / 2, w, land, "paper"), line([0, -d / 2, 0, d / 2 - land], { stroke: "line" })];
      for (let i = 1; i < n; i++) {
        const y = -d / 2 + (run / n) * i;
        out.push(line([-w / 2, y, -0.05, y], { stroke: "line" }), line([0.05, y, w / 2, y], { stroke: "line" }));
      }
      out.push(...arrow(-fw / 2 - 0.05, -d / 2 + 0.2, -fw / 2 - 0.05, d / 2 - land + 0.3, 0.18));
      out.push(line([-fw / 2 - 0.05, d / 2 - land + 0.3, -fw / 2 - 0.05, d / 2 - land / 2, fw / 2 + 0.05, d / 2 - land / 2, fw / 2 + 0.05, d / 2 - land]));
      out.push(...arrow(fw / 2 + 0.05, d / 2 - land, fw / 2 + 0.05, -d / 2 + 0.4, 0.18));
      return out;
    },
    model: (w, d, h) => {
      const fw = (w - 0.1) / 2;
      const land = Math.min(1.1, d * 0.3);
      const run = d - land;
      const n = 9;
      const rise = h / (n * 2);
      const out: Part[] = [];
      for (let i = 0; i < n; i++) out.push(box(-w / 2 + fw / 2, -d / 2 + (run / n) * (i + 0.5), 0, fw, run / n, rise * (i + 1), i % 2 ? "marble" : "granite"));
      out.push(box(0, d / 2 - land / 2, rise * n - 0.15, w, land, 0.15, "granite"));
      for (let i = 0; i < n; i++) out.push(box(w / 2 - fw / 2, d / 2 - land - (run / n) * (i + 0.5), rise * (n + i), fw, run / n, rise, i % 2 ? "marble" : "granite"));
      out.push(box(0, -d / 2 + run / 2, 0, 0.1, run, h * 0.75, "plaster"));
      return out;
    },
  },
  {
    id: "stair-spiral",
    name: "Spiral staircase",
    category: "services",
    w: 1.8,
    d: 1.8,
    h: 3.0,
    tags: "stairs helical",
    symbol: (w) => {
      const r = w / 2;
      const out: Prim[] = [circle(0, 0, r, "paper", { stroke: "line" }), circle(0, 0, 0.1, "metal", { stroke: "line" })];
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * PI * 2;
        out.push(line([Math.cos(a) * 0.1, Math.sin(a) * 0.1, Math.cos(a) * r, Math.sin(a) * r], { stroke: "line" }));
      }
      out.push(line(arcPts(0, 0, r * 0.6, -PI / 2, PI * 1.2, 20)));
      return out;
    },
    model: (w, _d, h) => {
      const r = w / 2;
      const n = 14;
      const out: Part[] = [cyl(0, 0, 0, 0.08, h + 0.9, "metal")];
      for (let i = 0; i < n; i++) {
        const a = (i / n) * PI * 1.75;
        out.push(box((Math.cos(a) * r) / 2, (Math.sin(a) * r) / 2, (h / n) * (i + 1) - 0.05, r, 0.32, 0.05, "woodDark", { rz: a }));
        out.push(box(Math.cos(a) * (r - 0.04), Math.sin(a) * (r - 0.04), (h / n) * (i + 1), 0.025, 0.025, 0.9, "metal"));
      }
      return out;
    },
  },
  {
    id: "lift",
    name: "Lift / elevator",
    category: "services",
    w: 1.8,
    d: 1.8,
    h: 3.0,
    tags: "elevator shaft",
    symbol: (w, d) => [rect(0, 0, w, d, "paper", { stroke: "line" }), rect(0, 0.05, w - 0.3, d - 0.35, "none", { stroke: "line" }), line([-w / 2 + 0.15, -d / 2 + 0.3, w / 2 - 0.15, d / 2 - 0.1]), line([-w / 2 + 0.15, d / 2 - 0.1, w / 2 - 0.15, -d / 2 + 0.3]), rect(0, -d / 2 + 0.08, w * 0.5, 0.06, "metal", { stroke: "thin" })],
    model: (w, d, h) => [
      box(0, d / 2 - 0.075, 0, w, 0.15, h, "concrete"),
      box(-w / 2 + 0.075, 0, 0, 0.15, d, h, "concrete"),
      box(w / 2 - 0.075, 0, 0, 0.15, d, h, "concrete"),
      box(-w * 0.32, -d / 2 + 0.075, 0, w * 0.36, 0.15, h, "concrete"),
      box(w * 0.32, -d / 2 + 0.075, 0, w * 0.36, 0.15, h, "concrete"),
      box(0, -d / 2 + 0.06, 0, w * 0.5, 0.05, 2.1, "chrome"),
      box(0, -d / 2 + 0.075, 2.1, w * 0.28, 0.15, h - 2.1, "concrete"),
    ],
  },
  {
    id: "water-tank",
    name: "Overhead water tank",
    category: "services",
    w: 1.25,
    d: 1.25,
    h: 1.4,
    color: "#1f2937",
    tags: "sintex tank storage terrace",
    symbol: (w) => [circle(0, 0, w / 2, "dark", { stroke: "line" }), circle(0, 0, w * 0.18, "none", { stroke: "thin" }), ...hatch(0, 0, w * 0.6, w * 0.6, 0.12).map((p) => p)],
    model: (w, _d, h) => [box(0, 0, 0, w + 0.3, w + 0.3, 0.15, "concrete"), cyl(0, 0, 0.15, w / 2, h - 0.2, "body", { seg: 32 }), cyl(0, 0, h - 0.05, w * 0.25, 0.1, "body"), sph(0, 0, h - 0.05, w / 2, "body", { sz: 0.15 })],
  },
  {
    id: "sump",
    name: "Underground sump",
    category: "services",
    w: 2.5,
    d: 2.0,
    h: 0.1,
    tags: "sump water storage underground",
    symbol: (w, d) => [rect(0, 0, w, d, "water", { dash: true }), rect(-w / 2 + 0.5, d / 2 - 0.5, 0.6, 0.6, "stone", { stroke: "line" }), line([-w / 2, -d / 2, w / 2, d / 2], { dash: true })],
    model: (w, d) => [box(0, 0, 0, w, d, 0.05, "concrete"), box(-w / 2 + 0.5, d / 2 - 0.5, 0.05, 0.6, 0.6, 0.04, "metal")],
  },
  {
    id: "septic",
    name: "Septic tank",
    category: "services",
    w: 3.0,
    d: 1.5,
    h: 0.1,
    tags: "septic soak pit sewage",
    symbol: (w, d) => [rect(0, 0, w, d, "soil", { dash: true }), line([w / 6, -d / 2, w / 6, d / 2], { dash: true }), circle(-w / 4, 0, 0.25, "stone", { stroke: "line" }), circle(w / 3, 0, 0.25, "stone", { stroke: "line" })],
    model: (w, d) => [box(0, 0, 0, w, d, 0.05, "concrete"), cyl(-w / 4, 0, 0.05, 0.25, 0.04, "metal"), cyl(w / 3, 0, 0.05, 0.25, 0.04, "metal")],
  },
  {
    id: "manhole",
    name: "Inspection chamber",
    category: "services",
    w: 0.6,
    d: 0.6,
    h: 0.05,
    tags: "manhole drain chamber",
    symbol: (w, d) => [rect(0, 0, w, d, "stone", { stroke: "line" }), line([-w / 2, -d / 2, w / 2, d / 2]), line([-w / 2, d / 2, w / 2, -d / 2])],
    model: (w, d, h) => [box(0, 0, 0, w, d, h, "metal")],
  },
  {
    id: "borewell",
    name: "Borewell",
    category: "services",
    w: 0.5,
    d: 0.5,
    h: 0.6,
    tags: "bore well pump",
    symbol: (w) => [circle(0, 0, w / 2, "paper", { stroke: "line" }), circle(0, 0, w * 0.18, "dark", { stroke: "none" })],
    model: (w, _d, h) => [box(0, 0, 0, w, w, 0.1, "concrete"), cyl(0, 0, 0.1, w * 0.2, h - 0.1, "metal")],
  },
  {
    id: "solar",
    name: "Solar panel array",
    category: "services",
    w: 4.0,
    d: 2.0,
    h: 1.2,
    tags: "solar pv rooftop",
    symbol: (w, d) => {
      const out: Prim[] = [rect(0, 0, w, d, "glass", { stroke: "line" })];
      const cols = Math.max(1, Math.round(w / 1.0));
      for (let i = 1; i < cols; i++) out.push(line([-w / 2 + (w * i) / cols, -d / 2, -w / 2 + (w * i) / cols, d / 2], { stroke: "line" }));
      out.push(line([-w / 2, 0, w / 2, 0]));
      return out;
    },
    model: (w, d, h) => {
      const tilt = Math.atan2(h - 0.3, d);
      return [
        box(0, 0, 0.3 + (h - 0.3) / 2 - 0.02, w, Math.hypot(d, h - 0.3), 0.04, "solar", { rx: tilt }),
        ...[-1, 1].flatMap((sx) => [box(sx * (w / 2 - 0.1), -d / 2 + 0.1, 0, 0.05, 0.05, 0.3, "metal"), box(sx * (w / 2 - 0.1), d / 2 - 0.1, 0, 0.05, 0.05, h, "metal")]),
      ];
    },
  },
  {
    id: "ac-outdoor",
    name: "AC outdoor unit",
    category: "services",
    w: 0.85,
    d: 0.32,
    h: 0.6,
    tags: "air conditioner split condenser",
    symbol: (w, d) => [rect(0, 0, w, d, "paper", { stroke: "line" }), circle(-w * 0.12, 0, d * 0.4, "none", { stroke: "thin" })],
    model: (w, d, h) => [box(0, 0, 0.05, w, d, h, "white"), cyl(-w * 0.12, -d / 2, 0.05 + h / 2, h * 0.36, 0.02, "black", { axis: "y" })],
  },
  {
    id: "dg-set",
    name: "DG set (generator)",
    category: "services",
    w: 2.2,
    d: 1.0,
    h: 1.4,
    tags: "diesel generator power backup",
    symbol: (w, d) => [rect(0, 0, w, d, "metal", { stroke: "line" }), ...hatch(0, 0, w * 0.4, d * 0.7, 0.1, "y").map((p) => shift(p, w * 0.25, 0))],
    model: (w, d, h) => [box(0, 0, 0, w, d, 0.12, "metal"), box(0, 0, 0.12, w * 0.98, d * 0.95, h - 0.12, "paint")],
  },
  {
    id: "transformer",
    name: "Electrical meter panel",
    category: "services",
    w: 1.0,
    d: 0.3,
    h: 1.2,
    elev: 0.6,
    tags: "meter board db panel",
    symbol: (w, d) => [rect(0, 0, w, d, "paper", { stroke: "line" }), line([-w / 2, -d / 2, w / 2, d / 2]), line([-w / 2, d / 2, w / 2, -d / 2])],
    model: (w, d, h) => [box(0, 0, 0, w, d, h, "metal"), box(0, -d / 2 - 0.005, h * 0.1, w * 0.9, 0.01, h * 0.8, "paint")],
  },
];

function shift(p: Prim, dx: number, dy: number): Prim {
  switch (p.t) {
    case "rect":
    case "circle":
      return { ...p, x: p.x + dx, y: p.y + dy };
    case "poly":
      return { ...p, pts: p.pts.map((v, i) => (i % 2 ? v + dy : v + dx)) };
  }
}

// Extra items, then standard sizes for everything.
CATALOG.push(...EXTRA_ITEMS);
for (const it of CATALOG) if (!it.sizes && SIZE_PRESETS[it.id]) it.sizes = SIZE_PRESETS[it.id];

export const CATALOG_BY_ID: Map<string, CatalogItem> = new Map(CATALOG.map((i) => [i.id, i]));

/** Clamp a size to the item's sensible range. */
export function clampSize(item: CatalogItem, w: number, d: number, h?: number): { w: number; d: number; h?: number } {
  const { min, max } = sizeLimits(item);
  const c = (v: number, i: number) => Math.round(Math.min(max[i], Math.max(min[i], v)) * 1000) / 1000;
  return { w: c(w, 0), d: c(d, 1), h: h == null ? h : c(h, 2) };
}

export { sizeLimits };

export function catalogItem(id: string): CatalogItem | undefined {
  return CATALOG_BY_ID.get(id);
}

export function searchCatalog(q: string): CatalogItem[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return CATALOG;
  return CATALOG.filter((i) => {
    const hay = `${i.name} ${i.tags ?? ""} ${CATEGORIES.find((c) => c.id === i.category)?.name ?? ""}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}
