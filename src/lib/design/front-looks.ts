// Ready looks for the street side. Each is a rule, not a picture: it finds the
// entrance, the car way, balconies and windows of the house in front of it and
// composes the front around them.
import type { DesignFinish, FrontDesign, FrontElement } from "@/lib/types";
import { madeFor } from "./front-fit";
import { type FrontSheet, type Rect, balconies, openingsSeen, waysThrough } from "./front-sheet";

export interface FrontLook {
  id: string;
  name: string;
  about: string;
  colours: string[];
  make: (s: FrontSheet) => FrontDesign;
}

const el = (name: string, kind: string, style: string, r: Rect, material: string, color: string, more: Partial<FrontElement> = {}): FrontElement => ({ name, kind, style, ...r, out: 0.1, size: 0, pitch: 0, count: 1, material, color, ...more });
const fin = (material: string, color: string): DesignFinish => ({ material, color });

/** What a composition needs to know about this house. */
function read(s: FrontSheet) {
  const W = s.width;
  const [g0, g1] = [s.levels[1], s.levels[2]];
  const roof = s.levels[s.levels.length - 1];
  const upper = s.storeys.length > 1;
  const ways = waysThrough(s);
  const windows = openingsSeen(s, ["window"]);
  const car = ways.filter((w) => w.kind === "gap" && w.x1 - w.x0 > 2).sort((a, b) => b.x1 - b.x0 - (a.x1 - a.x0))[0];
  const door = ways.filter((w) => w.kind === "door").sort((a, b) => b.x1 - b.x0 - (a.x1 - a.x0))[0] ?? ways.find((w) => w !== car);
  const decks = balconies(s).filter((b) => b.storey > 0);
  const stops = [...windows, ...ways];
  /** The nearest line down the front that crosses no window or door. */
  const clean = (x: number, z0 = 0, z1 = s.top) => {
    const hit = (v: number) => stops.some((o) => o.z0 < z1 && o.z1 > z0 && v > o.x0 - 0.08 && v < o.x1 + 0.08);
    for (let d = 0; d < W / 2; d += 0.05) for (const v of [x + d, x - d]) if (v > 0.3 && v < W - 0.3 && !hit(v)) return v;
    return x;
  };
  // the tower stands at the end away from the car way and the balconies
  const heavy = (x0: number, x1: number) => [car, ...decks].filter((r): r is NonNullable<typeof r> => !!r).reduce((t, r) => t + Math.max(0, Math.min(x1, r.x1) - Math.max(x0, r.x0)), 0);
  const left = heavy(0, W * 0.36) < heavy(W * 0.64, W) || (heavy(0, W * 0.36) === heavy(W * 0.64, W) && (door ? door.x0 < W / 2 : true));
  const share = W < 6 ? 0.42 : W < 11 ? 0.36 : 0.28;
  const cutAt = clean(left ? W * share : W * (1 - share));
  const tower = left ? { x0: 0, x1: cutAt } : { x0: cutAt, x1: W };
  const rest = left ? { x0: cutAt, x1: W } : { x0: 0, x1: cutAt };
  const lampZ = { z0: g0 + 1.85, z1: g0 + 2.15 };
  return { W, g0, g1, roof, top: s.top, upper, ways, windows, car, door, decks, clean, tower, rest, left, lampZ, main: upper ? g1 : g0 };
}

const base = (s: FrontSheet, d: Partial<FrontDesign> & Pick<FrontDesign, "summary" | "wall" | "elements">): FrontDesign => ({
  references: [],
  side: s.side,
  made_for: madeFor(s),
  ground: null,
  plinth: fin("granite", "#5b5a58"),
  trim: "#f1eee7",
  windows: { frame: "#26282b", bars: "none", surround: "none", surround_color: "#f4f1ea", shade: "none" },
  door: { style: "slats", material: "teak", color: "#8a5630" },
  railing: { style: "glass", color: "#2a2b2d" },
  parapet: { style: "solid", color: "#2a2b2d" },
  gate: { style: "slats", material: "metal", color: "#2f3134" },
  compound: fin("texture_paint", "#e9e4da"),
  ...d,
});

/** Two lamps beside the way in, or in the middle of the ground floor. */
const lamps = (r: ReturnType<typeof read>, style = "up_down", color = "#2a2b2d") => {
  const d = r.door ?? r.car;
  return el("Wall lights", "lamp", style, { x0: d ? Math.max(0.2, d.x0 - 0.35) : r.W * 0.25, x1: d ? Math.min(r.W - 0.2, d.x1 + 0.35) : r.W * 0.75, ...r.lampZ }, "metal", color, { count: 2 });
};
const porch = (r: ReturnType<typeof read>, more: Partial<FrontElement>, material = "paint", color = "#f1eee7", style = "slab") =>
  r.door ? [el("Entrance canopy", "canopy", style, { x0: r.door.x0 - 0.5, x1: r.door.x1 + 0.5, z0: r.door.z1 + 0.16, z1: r.door.z1 + 0.32 }, material, color, { out: 0.9, ...more })] : [];

export const FRONT_LOOKS: FrontLook[] = [
  {
    id: "modern_box",
    name: "Modern box",
    about: "White frame, dark stone tower, warm wood behind glass",
    colours: ["#f3f1ec", "#5d5a56", "#a0683c", "#bfd3d6", "#26282b"],
    make: (s) => {
      const r = read(s);
      return base(s, {
        summary: "A white box frame around the upper floor, a dark stone tower beside it, and warm wood with glass railings inside the frame.",
        wall: fin("paint", "#f3f1ec"),
        railing: { style: "glass", color: "#2a2b2d" },
        elements: [
          el("Wood panelling", "cladding", "boards", { ...r.rest, z0: r.main, z1: r.roof - 0.15 }, "teak", "#a0683c", { out: 0.04 }),
          el("Stone tower", "cladding", "blocks", { ...r.tower, z0: 0, z1: r.top }, "stone", "#5d5a56", { out: 0.14 }),
          el("Box frame", "frame", "full", { x0: r.rest.x0 + (r.left ? 0.02 : 0), x1: r.rest.x1 - (r.left ? 0 : 0.02), z0: r.main - 0.22, z1: r.roof + 0.3 }, "paint", "#f7f5f1", { out: 0.5, size: 0.24, glow: true }),
          ...(r.upper ? [] : porch(r, { glow: true })),
          el("Tower light", "strip", "line", { x0: (r.left ? r.tower.x1 : r.tower.x0) - 0.02, x1: (r.left ? r.tower.x1 : r.tower.x0) + 0.02, z0: r.g0 + 0.3, z1: r.main - 0.4 }, "light", "#ffdca8", { out: 0.03 }),
          lamps(r),
        ],
      });
    },
  },
  {
    id: "wood_stone",
    name: "Wood and stone",
    about: "Natural stone below, light walls above, upright wooden louvres",
    colours: ["#ede5d6", "#b8a385", "#8f5b33", "#3a3632", "#f1eee7"],
    make: (s) => {
      const r = read(s);
      const w = r.tower;
      return base(s, {
        summary: "Natural stone on the ground floor, light walls above, and tall wooden louvres over the entrance side.",
        wall: fin("texture_paint", "#ede5d6"),
        ground: fin("stone", "#b8a385"),
        trim: "#4a4038",
        windows: { frame: "#3a3632", bars: "none", surround: "box", surround_color: "#4a4038", shade: "none" },
        railing: { style: "lines", color: "#3a3632" },
        compound: fin("stone", "#b8a385"),
        gate: { style: "slats", material: "teak", color: "#8f5b33" },
        elements: [
          ...(r.upper ? [el("Floor band", "band", "plain", { x0: 0, x1: r.W, z0: r.g1 - 0.18, z1: r.g1 + 0.06 }, "paint", "#4a4038", { out: 0.12 })] : []),
          el("Wooden louvres", "fins", "straight", { x0: w.x0 + 0.25, x1: w.x1 - 0.2, z0: r.main + (r.upper ? 0.1 : 0.3), z1: r.top + 0.35 }, "teak", "#8f5b33", { out: 0.3, size: 0.06, pitch: 0.2 }),
          el("Roof line", "band", "plain", { ...r.rest, z0: r.top - 0.12, z1: r.top + 0.04 }, "paint", "#4a4038", { out: 0.18 }),
          ...porch(r, { glow: true, second: "#9a6238", out: 1 }, "paint", "#4a4038"),
          lamps(r),
        ],
      });
    },
  },
  {
    id: "white_minimal",
    name: "Pure white",
    about: "Calm white planes, fine black lines, one lit frame",
    colours: ["#f7f6f3", "#e4e2dd", "#1f2022", "#c9c5bd", "#ffdca8"],
    make: (s) => {
      const r = read(s);
      return base(s, {
        summary: "Calm white planes with fine grooves, slim black louvres and one softly lit frame.",
        wall: fin("paint", "#f7f6f3"),
        trim: "#ffffff",
        plinth: fin("granite", "#38393b"),
        door: { style: "flush", material: "paint", color: "#26282b" },
        compound: fin("paint", "#f4f2ee"),
        gate: { style: "bars", material: "metal", color: "#1f2022" },
        elements: [
          el("Grey tower", "cladding", "plain", { ...r.tower, z0: r.g0, z1: r.top }, "concrete", "#cfccc6", { out: 0.12 }),
          el("Fine grooves", "grooves", "horizontal", { ...r.rest, z0: r.g0, z1: r.upper ? r.main : r.roof }, "paint", "#d6d3cc", { pitch: 0.6, size: 0.014 }),
          el("Black louvres", "fins", "straight", { x0: r.tower.x0 + 0.35, x1: r.tower.x1 - 0.35, z0: r.main + 0.25, z1: r.roof + 0.5 }, "metal", "#1f2022", { out: 0.12, size: 0.03, pitch: 0.12 }),
          el("White frame", "frame", r.left ? "c_right" : "c_left", { ...r.rest, z0: r.main - 0.16, z1: r.top + 0.02 }, "paint", "#ffffff", { out: 0.35, size: 0.18, glow: true }),
          ...porch(r, {}, "metal", "#1f2022"),
          lamps(r),
        ],
      });
    },
  },
  {
    id: "tiled_roof",
    name: "Kerala tiled roof",
    about: "Sloping clay tiles, cream walls, wooden pillars and laterite",
    colours: ["#f3e8d2", "#a8553a", "#7a4a2a", "#9c5f45", "#f7f2e6"],
    make: (s) => {
      const r = read(s);
      return base(s, {
        summary: "Sloping clay-tile roofs over cream walls, with wooden doors, lanterns and a laterite base.",
        wall: fin("paint", "#f3e8d2"),
        plinth: fin("brick", "#8f5a45"),
        trim: "#7a4a2a",
        windows: { frame: "#6d4327", bars: "vertical", surround: "flat", surround_color: "#7a4a2a", shade: "tiled" },
        door: { style: "panel", material: "teak", color: "#7a4a2a" },
        railing: { style: "bars", color: "#6d4327" },
        parapet: { style: "none", color: "#6d4327" },
        gate: { style: "bars", material: "metal", color: "#4a3324" },
        compound: fin("brick", "#9c5f45"),
        elements: [
          el("Main roof", "roof", "hip", { x0: -0.7, x1: r.W + 0.7, z0: r.roof + 0.05, z1: r.roof + Math.min(3, 1.2 + r.W * 0.11) }, "roof_tile", "#a8553a", { out: 0.75 }),
          ...(r.upper ? [el("Roof over the ground floor", "roof", "lean", { x0: -0.35, x1: r.W + 0.35, z0: r.g1 - 0.42, z1: r.g1 + 0.12 }, "roof_tile", "#a8553a", { out: 0.95 })] : []),
          ...(r.car ? [el("Pillars", "column", "square", { x0: Math.max(0.05, r.car.x0 - 0.42), x1: Math.min(r.W - 0.05, r.car.x1 + 0.42), z0: 0, z1: r.g1 - 0.45 }, "brick", "#9c5f45", { count: 2, size: 0.34, out: 0.3 })] : []),
          lamps(r, "lantern", "#3b2a1e"),
        ],
      });
    },
  },
  {
    id: "heritage",
    name: "Rajasthani heritage",
    about: "Sandstone, carved jaali, arches and small chhatris",
    colours: ["#dcb988", "#c79a63", "#f0dcb8", "#8a5a34", "#b98a4f"],
    make: (s) => {
      const r = read(s);
      const top = r.windows.filter((w) => w.z0 > r.main);
      return base(s, {
        summary: "Sandstone walls with lobed arches, carved jaali screens, a bracketed cornice and small chhatris on the roof.",
        wall: fin("texture_paint", "#e3c79d"),
        ground: fin("travertine", "#d8b482"),
        plinth: fin("stone", "#b88d5c"),
        trim: "#f0dcb8",
        windows: { frame: "#6b4526", bars: "none", surround: "arch", surround_color: "#f0dcb8", shade: "none" },
        door: { style: "panel", material: "teak", color: "#6b4526" },
        railing: { style: "jaali", color: "#d2a56c" },
        parapet: { style: "jaali", color: "#d2a56c" },
        gate: { style: "jaali", material: "metal", color: "#5d4128" },
        compound: fin("travertine", "#d8b482"),
        elements: [
          ...[r.car, r.door].filter((w): w is NonNullable<typeof w> => !!w).map((w, i) => el(i ? "Entrance arch" : "Large arch", "arch", "lobed", { x0: Math.max(0, w.x0 - 0.3), x1: Math.min(r.W, w.x1 + 0.3), z0: 0, z1: Math.min(r.g1 - 0.25, w.z1 + 0.35) }, "travertine", "#e6c795", { out: 0.14, size: 0.28 })),
          ...(r.upper ? [el("Floor cornice", "cornice", "brackets", { x0: 0, x1: r.W, z0: r.g1 - 0.16, z1: r.g1 + 0.08 }, "paint", "#f0dcb8", { out: 0.38, pitch: 0.7 })] : []),
          el("Roof cornice", "cornice", "brackets", { x0: 0, x1: r.W, z0: r.roof - 0.1, z1: r.roof + 0.14 }, "paint", "#f0dcb8", { out: 0.45, pitch: 0.6 }),
          ...(top.length || !r.upper ? [] : [el("Jaali screen", "screen", "star", { x0: r.tower.x0 + 0.35, x1: r.tower.x1 - 0.35, z0: r.g1 + 0.5, z1: r.roof - 0.5 }, "travertine", "#d2a56c", { out: 0.08, pitch: 0.24 })]),
          el("Jaali panel", "screen", "star", { x0: r.tower.x0 + 0.3, x1: r.tower.x1 - 0.3, z0: r.roof - (r.upper ? 0.0 : -0.1) + 0.2, z1: r.top + 0.25 }, "travertine", "#d2a56c", { out: 0.06, pitch: 0.2 }),
          ...[0, 1].map((k) => el(k ? "Right chhatri" : "Left chhatri", "dome", "chhatri", { x0: k ? r.W - 1.5 : 0.1, x1: k ? r.W - 0.1 : 1.5, z0: r.top, z1: r.top + 1.75 }, "travertine", "#dcb988", { second: "#e8cb9c" })),
          lamps(r, "lantern", "#3b2a1e"),
        ],
      });
    },
  },
  {
    id: "classic",
    name: "Classic villa",
    about: "Tall columns, pediment, mouldings and arched windows",
    colours: ["#f2ebdc", "#ffffff", "#d9c9a8", "#6b4a2f", "#2a2b2d"],
    make: (s) => {
      const r = read(s);
      const c = r.door ?? r.car ?? { x0: r.W * 0.35, x1: r.W * 0.65 };
      const [a, b] = [Math.max(0.05, c.x0 - 0.75), Math.min(r.W - 0.05, c.x1 + 0.75)];
      return base(s, {
        summary: "A classic front in cream and white: columns at the entrance, a pediment above, cornices and arched windows.",
        wall: fin("paint", "#f2ebdc"),
        plinth: fin("granite", "#8b8377"),
        trim: "#ffffff",
        windows: { frame: "#f7f5f0", bars: "grid", surround: "arch", surround_color: "#ffffff", shade: "none" },
        door: { style: "panel", material: "walnut", color: "#6b4a2f" },
        railing: { style: "bars", color: "#26272a" },
        gate: { style: "bars", material: "metal", color: "#26272a" },
        compound: fin("paint", "#efe7d6"),
        elements: [
          el("Ground floor grooves", "grooves", "horizontal", { x0: 0, x1: r.W, z0: r.g0, z1: r.g1 - 0.3 }, "paint", "#d9c9a8", { pitch: 0.4, size: 0.02 }),
          ...(r.upper ? [el("Floor cornice", "cornice", "stepped", { x0: 0, x1: r.W, z0: r.g1 - 0.16, z1: r.g1 + 0.12 }, "paint", "#ffffff", { out: 0.24 })] : []),
          el("Roof cornice", "cornice", "brackets", { x0: 0, x1: r.W, z0: r.roof - 0.06, z1: r.roof + 0.24 }, "paint", "#ffffff", { out: 0.42, pitch: 0.55 }),
          el("Entrance columns", "column", "classic", { x0: a, x1: b, z0: 0, z1: r.g1 - 0.16 }, "paint", "#ffffff", { count: 2, size: 0.38, out: 0.6 }),
          el("Entrance canopy", "canopy", "slab", { x0: a - 0.1, x1: b + 0.1, z0: r.g1 - 0.18, z1: r.g1 + 0.12 }, "paint", "#ffffff", { out: 1, glow: true }),
          el("Pediment", "pediment", "triangle", { x0: Math.max(0, (a + b) / 2 - Math.max(1.3, (b - a) * 0.62)), x1: Math.min(r.W, (a + b) / 2 + Math.max(1.3, (b - a) * 0.62)), z0: r.top - 0.15, z1: r.top + 0.85 }, "paint", "#f2ebdc", { out: 0.24, second: "#ffffff" }),
          lamps(r, "lantern", "#26272a"),
        ],
      });
    },
  },
  {
    id: "brick_concrete",
    name: "Brick and concrete",
    about: "Exposed brick, fair-faced concrete, black steel and plants",
    colours: ["#a65a40", "#bdb9b2", "#25272a", "#5f7f45", "#d8d3ca"],
    make: (s) => {
      const r = read(s);
      return base(s, {
        summary: "Exposed brick against fair-faced concrete, with black steel, a wooden door and planting.",
        wall: fin("concrete", "#c4c0b9"),
        trim: "#a9a59d",
        plinth: fin("concrete", "#8f8c86"),
        railing: { style: "bars", color: "#25272a" },
        compound: fin("brick", "#a65a40"),
        gate: { style: "bars", material: "metal", color: "#25272a" },
        elements: [
          el("Brick wall", "cladding", "plain", { ...r.rest, z0: r.main, z1: r.top }, "brick", "#a65a40", { out: 0.09 }),
          el("Brick screen", "screen", "brick", { x0: r.tower.x0 + 0.3, x1: r.tower.x1 - 0.3, z0: r.main + 0.4, z1: r.roof - 0.25 }, "brick", "#a65a40", { out: 0.12, pitch: 0.24, size: 0.1 }),
          el("Steel frame", "frame", "full", { x0: r.tower.x0 + 0.18, x1: r.tower.x1 - 0.18, z0: r.main + 0.28, z1: r.roof - 0.13 }, "metal", "#25272a", { out: 0.28, size: 0.08 }),
          el("Planter", "planter", "box", { x0: 0.1, x1: r.W - 0.1, z0: 0, z1: 0.45 }, "concrete", "#8f8c86", { out: 0.4 }),
          ...porch(r, { out: 1 }, "metal", "#25272a"),
          lamps(r),
        ],
      });
    },
  },
  {
    id: "simple",
    name: "Simple and low cost",
    about: "Two paint colours, one textured panel, neat sunshades",
    colours: ["#f1e9da", "#c98a5c", "#8e8a83", "#ffffff", "#3a3c3e"],
    make: (s) => {
      const r = read(s);
      return base(s, {
        summary: "Two paint colours, one textured panel and neat sunshades: a fresh front at low cost.",
        wall: fin("paint", "#f1e9da"),
        trim: "#ffffff",
        plinth: fin("paint", "#8e8a83"),
        windows: { frame: "#3a3c3e", bars: "none", surround: "flat", surround_color: "#ffffff", shade: "slab" },
        door: { style: "panel", material: "teak", color: "#8a5630" },
        railing: { style: "solid", color: "#3a3c3e" },
        gate: { style: "bars", material: "metal", color: "#3a3c3e" },
        compound: fin("paint", "#f1e9da"),
        elements: [
          el("Colour panel", "cladding", "plain", { ...r.tower, z0: r.g0, z1: r.top }, "texture_paint", "#c98a5c", { out: 0.03 }),
          ...(r.upper ? [el("Floor band", "band", "plain", { x0: 0, x1: r.W, z0: r.g1 - 0.12, z1: r.g1 + 0.05 }, "paint", "#ffffff", { out: 0.06 })] : []),
          lamps(r),
        ],
      });
    },
  },
  {
    id: "sukiya",
    name: "Japanese louvres",
    about: "Fine timber louvres over dark, quiet walls",
    colours: ["#c49a68", "#3a3936", "#e6dfd2", "#8c8a84", "#ffdca8"],
    make: (s) => {
      const r = read(s);
      return base(s, {
        summary: "Dark plaster below, a veil of fine oak louvres above, and a thin flat roof edge that seems to float.",
        wall: fin("texture_paint", "#e6dfd2"),
        ground: fin("texture_paint", "#4a4844"),
        trim: "#2f2e2c",
        plinth: fin("granite", "#3a3936"),
        windows: { frame: "#2b2a28", bars: "none", surround: "none", surround_color: "#2f2e2c", shade: "none" },
        door: { style: "slats", material: "oak", color: "#c49a68" },
        railing: { style: "lines", color: "#2b2a28" },
        gate: { style: "slats", material: "oak", color: "#b58a58" },
        compound: fin("texture_paint", "#4a4844"),
        elements: [
          el("Oak louvres", "fins", "straight", { x0: r.tower.x0 + 0.12, x1: r.tower.x1 - 0.12, z0: r.main + 0.05, z1: r.roof + 0.1 }, "oak", "#c49a68", { out: 0.16, size: 0.035, pitch: 0.1 }),
          el("Timber boards", "cladding", "boards", { ...r.rest, z0: r.main + 0.05, z1: r.roof - 0.1 }, "oak", "#b98d5b", { out: 0.05 }),
          ...(r.upper ? [el("Floor line", "band", "plain", { x0: 0, x1: r.W, z0: r.g1 - 0.14, z1: r.g1 + 0.04 }, "metal", "#2b2a28", { out: 0.22 })] : []),
          el("Roof edge", "band", "plain", { x0: 0, x1: r.W, z0: r.top - 0.1, z1: r.top + 0.06 }, "metal", "#2b2a28", { out: 0.42 }),
          ...porch(r, { glow: true, second: "#c49a68", out: 1.1 }, "metal", "#2b2a28"),
          lamps(r),
        ],
      });
    },
  },
  {
    id: "kasbah",
    name: "Desert clay",
    about: "Earth plaster, tall arches and pierced screens that glow",
    colours: ["#c98d68", "#b4704e", "#ecd6b8", "#6b4026", "#2f6f73"],
    make: (s) => {
      const r = read(s);
      return base(s, {
        summary: "Earth-coloured plaster with deep arches, pierced screens and carved timber, softly lit after dark.",
        wall: fin("texture_paint", "#cf9670"),
        trim: "#ecd6b8",
        plinth: fin("stone", "#9c6a4c"),
        windows: { frame: "#5d3822", bars: "none", surround: "arch", surround_color: "#ecd6b8", shade: "none" },
        door: { style: "panel", material: "teak", color: "#6b4026" },
        railing: { style: "jaali", color: "#b4704e" },
        parapet: { style: "solid", color: "#b4704e" },
        gate: { style: "jaali", material: "metal", color: "#4a3022" },
        compound: fin("texture_paint", "#c1845f"),
        elements: [
          el("Clay tower", "cladding", "plain", { ...r.tower, z0: 0, z1: r.top + 0.35 }, "texture_paint", "#b4704e", { out: 0.16 }),
          ...[r.car, r.door].filter((w): w is NonNullable<typeof w> => !!w).map((w, i) => el(i ? "Entrance arch" : "Large arch", "arch", "round", { x0: Math.max(0, w.x0 - 0.3), x1: Math.min(r.W, w.x1 + 0.3), z0: 0, z1: Math.min(r.g1 - 0.2, w.z1 + 0.4) }, "texture_paint", "#ecd6b8", { out: 0.18, size: 0.3 })),
          el("Pierced screen", "screen", "circles", { x0: r.tower.x0 + 0.45, x1: r.tower.x1 - 0.45, z0: r.main + 0.55, z1: r.roof - 0.35 }, "teak", "#6b4026", { out: 0.24, pitch: 0.24, glow: true }),
          el("Roof line", "band", "plain", { ...r.rest, z0: r.top - 0.12, z1: r.top + 0.02 }, "texture_paint", "#ecd6b8", { out: 0.12 }),
          lamps(r, "lantern", "#3b2a1e"),
        ],
      });
    },
  },
  {
    id: "coyoacan",
    name: "Bold colour",
    about: "Blush and burnt clay planes, deep shade, a timber pergola",
    colours: ["#dca08c", "#a8492f", "#f1dfc6", "#7c4a2d", "#5f7f45"],
    make: (s) => {
      const r = read(s);
      return base(s, {
        summary: "Two flat planes of colour, blush and burnt clay, with deep reveals, timber and planting.",
        wall: fin("texture_paint", "#dfa692"),
        trim: "#f1dfc6",
        plinth: fin("stone", "#8a5a48"),
        windows: { frame: "#4a2f22", bars: "none", surround: "box", surround_color: "#f1dfc6", shade: "none" },
        door: { style: "panel", material: "teak", color: "#7c4a2d" },
        railing: { style: "bars", color: "#4a2f22" },
        parapet: { style: "solid", color: "#4a2f22" },
        gate: { style: "slats", material: "teak", color: "#7c4a2d" },
        compound: fin("texture_paint", "#a8492f"),
        elements: [
          el("Clay plane", "cladding", "plain", { ...r.tower, z0: 0, z1: r.top + 0.5 }, "texture_paint", "#a8492f", { out: 0.3 }),
          ...(r.decks.length || !r.upper ? [] : [el("Pergola", "pergola", "beams", { x0: r.rest.x0 + 0.2, x1: r.rest.x1 - 0.2, z0: r.g1 - 0.25, z1: r.g1 - 0.05 }, "teak", "#7c4a2d", { out: 1.2, pitch: 0.4, size: 0.08 })]),
          el("Planter", "planter", "box", { x0: r.tower.x0 + 0.15, x1: r.tower.x1 - 0.15, z0: 0, z1: 0.5 }, "stone", "#8a5a48", { out: 0.45 }),
          ...porch(r, { out: 1 }, "teak", "#7c4a2d"),
          lamps(r, "lantern", "#3b2a1e"),
        ],
      });
    },
  },
];
