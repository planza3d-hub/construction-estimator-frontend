// More library items, plus standard sizes and size limits for the whole
// catalogue. Sizes follow common Indian practice (NBC parking bays, mattress
// sizes, tank capacities…).
import { box, circle, cyl, line, rect, sph, type Part } from "./shapes";
import type { CatalogItem, SizePreset } from "./catalog";

const PI = Math.PI;

function wheel(x: number, y: number, r: number, wdt: number): Part[] {
  return [cyl(x, y, r, r, wdt, "rubber", { axis: "x", seg: 28 }), cyl(x + Math.sign(x || 1) * 0.01, y, r, r * 0.55, wdt * 0.2, "chrome", { axis: "x", seg: 24 })];
}

export const EXTRA_ITEMS: CatalogItem[] = [
  // ------------------------------------------------------------ vehicles
  {
    id: "tempo",
    name: "Mini truck / tempo",
    category: "vehicles",
    w: 1.7,
    d: 4.6,
    h: 2.1,
    color: "#1f6fb2",
    tags: "truck tempo goods vehicle delivery",
    symbol: (w, d) => [rect(0, -d * 0.16, w, d * 0.68, "paper", { stroke: "line" }), rect(0, d * 0.34, w, d * 0.32, "body", { r: 0.1 }), line([-w / 2, -d * 0.16, w / 2, -d * 0.16])],
    model: (w, d, h) => {
      const cabH = h * 0.9;
      const out: Part[] = [
        box(0, 0, 0.36, w * 0.9, d, 0.16, "black"),
        box(0, d / 2 - d * 0.16, 0.5, w, d * 0.32, cabH - 0.5, "body"),
        box(0, d / 2 - 0.015, 0.5 + (cabH - 0.5) * 0.52, w * 0.86, 0.03, (cabH - 0.5) * 0.38, "glass"),
        box(0, -d * 0.16, 0.52, w, d * 0.68, 0.06, "metal"),
        box(-(w / 2 - 0.03), -d * 0.16, 0.58, 0.06, d * 0.68, 0.55, "paint"),
        box(w / 2 - 0.03, -d * 0.16, 0.58, 0.06, d * 0.68, 0.55, "paint"),
        box(0, -d / 2 + 0.03, 0.58, w, 0.06, 0.55, "paint"),
        box(-w * 0.34, d / 2 - 0.01, 0.75, w * 0.18, 0.03, 0.1, "light"),
        box(w * 0.34, d / 2 - 0.01, 0.75, w * 0.18, 0.03, 0.1, "light"),
      ];
      for (const sx of [-1, 1]) for (const fy of [0.33, -0.3]) out.push(...wheel(sx * (w / 2 - 0.12), fy * d, 0.33, 0.22));
      return out;
    },
  },
  {
    id: "auto-rickshaw",
    name: "Auto-rickshaw",
    category: "vehicles",
    w: 1.3,
    d: 2.65,
    h: 1.7,
    color: "#2f8f4e",
    tags: "auto three wheeler rickshaw",
    symbol: (w, d) => [rect(0, -d * 0.08, w, d * 0.72, "dark", { r: 0.15 }), rect(0, d * 0.36, w * 0.5, d * 0.22, "body", { r: 0.1 })],
    model: (w, d, h) => [
      box(0, -d * 0.05, 0.28, w * 0.95, d * 0.8, 0.12, "body"),
      box(0, d * 0.36, 0.28, w * 0.5, d * 0.22, 0.72, "body"),
      box(0, d * 0.27, 0.95, w * 0.82, 0.04, h * 0.3, "glass"),
      box(0, -d * 0.22, 0.4, w * 0.9, 0.5, 0.32, "black"),
      box(0, -d * 0.4, 0.4, w * 0.9, 0.1, 0.75, "black"),
      box(0, -d * 0.06, h - 0.08, w, d * 0.74, 0.08, "paint"),
      box(-w * 0.47, d * 0.25, 0.9, 0.05, 0.05, h - 0.95, "black"),
      box(w * 0.47, d * 0.25, 0.9, 0.05, 0.05, h - 0.95, "black"),
      box(-w * 0.47, -d * 0.42, 0.9, 0.05, 0.05, h - 0.95, "black"),
      box(w * 0.47, -d * 0.42, 0.9, 0.05, 0.05, h - 0.95, "black"),
      ...wheel(0, d * 0.4, 0.22, 0.12),
      ...wheel(-w * 0.44, -d * 0.27, 0.22, 0.12),
      ...wheel(w * 0.44, -d * 0.27, 0.22, 0.12),
    ],
  },
  {
    id: "ev-charger",
    name: "EV charger",
    category: "vehicles",
    w: 0.35,
    d: 0.25,
    h: 1.35,
    tags: "electric vehicle charging point ev",
    symbol: (w, d) => [rect(0, 0, w, d, "accent", { r: 0.04 }), line([-w * 0.2, 0, 0, d * 0.25, 0, -d * 0.25, w * 0.2, 0])],
    model: (w, d, h) => [
      box(0, 0, 0, w * 1.1, d * 1.1, 0.05, "concrete"),
      box(0, 0, 0.05, 0.12, 0.12, h * 0.55, "metal"),
      box(0, 0, h * 0.55, w, d, h * 0.45, "white"),
      box(0, -d / 2 - 0.004, h * 0.78, w * 0.6, 0.01, h * 0.12, "black"),
      box(0, -d / 2 - 0.004, h * 0.68, w * 0.5, 0.01, 0.02, "light"),
      cyl(w * 0.35, -d * 0.2, h * 0.45, 0.02, h * 0.4, "rubber"),
    ],
  },
  // ------------------------------------------------------------ site
  {
    id: "garden-lamp",
    name: "Garden lamp post",
    category: "site",
    w: 0.35,
    d: 0.35,
    h: 2.4,
    tags: "lamp light post garden pathway",
    symbol: (w) => [circle(0, 0, w / 2, "paper", { dash: true }), circle(0, 0, w * 0.18, "dark")],
    model: (w, _d, h) => [
      cyl(0, 0, 0, w * 0.35, 0.3, "black", { r2: w * 0.22 }),
      cyl(0, 0, 0.3, 0.035, h - 0.75, "black"),
      box(0, 0, h - 0.45, w * 0.7, w * 0.7, 0.34, "light"),
      box(0, 0, h - 0.11, w * 0.85, w * 0.85, 0.06, "black"),
      cyl(0, 0, h - 0.05, w * 0.3, 0.05, "black", { r2: 0.02 }),
    ],
  },
  {
    id: "bollard-light",
    name: "Bollard light",
    category: "site",
    w: 0.2,
    d: 0.2,
    h: 0.75,
    tags: "bollard light driveway pathway",
    symbol: (w) => [circle(0, 0, w / 2, "dark"), circle(0, 0, w * 0.25, "paper", { stroke: "thin" })],
    model: (w, _d, h) => [cyl(0, 0, 0, w / 2, h - 0.18, "metal", { seg: 28 }), cyl(0, 0, h - 0.18, w / 2 - 0.005, 0.12, "light", { seg: 28 }), cyl(0, 0, h - 0.06, w / 2, 0.06, "metal", { seg: 28 })],
  },
  // ------------------------------------------------------------ landscape
  {
    id: "kids-slide",
    name: "Kids slide",
    category: "landscape",
    w: 1.2,
    d: 3.2,
    h: 1.9,
    color: "#e0533a",
    tags: "play slide children playground",
    symbol: (w, d) => [rect(0, -d * 0.3, w * 0.7, d * 0.3, "wood"), rect(0, d * 0.15, w * 0.5, d * 0.6, "body", { r: 0.1 }), line([-w * 0.3, -d / 2, w * 0.3, -d / 2])],
    model: (w, d, h) => {
      const deck = h * 0.58;
      const slideL = Math.hypot(d * 0.62, deck);
      const out: Part[] = [
        box(0, -d * 0.3, deck, w * 0.7, d * 0.28, 0.06, "wood"),
        box(0, d * 0.16, deck / 2 - 0.03, w * 0.5, slideL, 0.05, "body", { rx: -Math.atan2(deck, d * 0.62) }),
        box(-w * 0.26, d * 0.16, deck / 2 + 0.08, 0.04, slideL, 0.14, "body", { rx: -Math.atan2(deck, d * 0.62) }),
        box(w * 0.26, d * 0.16, deck / 2 + 0.08, 0.04, slideL, 0.14, "body", { rx: -Math.atan2(deck, d * 0.62) }),
        box(0, -d * 0.3, h - 0.06, w * 0.8, d * 0.32, 0.06, "paint"),
      ];
      for (const sx of [-1, 1]) for (const sy of [-0.44, -0.16]) out.push(cyl(sx * w * 0.32, sy * d, 0, 0.04, h, "metal"));
      for (let i = 1; i <= 4; i++) out.push(box(0, -d * 0.47, (deck * i) / 5, w * 0.6, 0.05, 0.04, "metal"));
      return out;
    },
  },
  {
    id: "gazebo",
    name: "Gazebo",
    category: "landscape",
    w: 3.5,
    d: 3.5,
    h: 3.2,
    tags: "gazebo pavilion sit out garden",
    symbol: (w, d) => [rect(0, 0, w, d, "stone", { r: 0.05 }), line([-w / 2, -d / 2, w / 2, d / 2]), line([-w / 2, d / 2, w / 2, -d / 2]), circle(0, 0, w * 0.08, "wood")],
    model: (w, d, h) => {
      const out: Part[] = [box(0, 0, 0, w, d, 0.15, "stone"), box(0, 0, h * 0.7, w * 1.12, d * 1.12, 0.08, "woodDark"), cyl(0, 0, h * 0.7 + 0.08, w * 0.78, h * 0.3 - 0.08, "woodDark", { r2: 0.06, seg: 4 })];
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) out.push(box(sx * (w / 2 - 0.15), sy * (d / 2 - 0.15), 0.15, 0.15, 0.15, h * 0.7 - 0.15, "wood"));
      out.push(box(0, d / 2 - 0.4, 0.15, w * 0.7, 0.45, 0.3, "wood"), box(-(w / 2 - 0.4), 0, 0.15, 0.45, d * 0.6, 0.3, "wood"));
      return out;
    },
  },
  // ------------------------------------------------------------ living
  {
    id: "potted-plant",
    name: "Indoor plant",
    category: "living",
    w: 0.55,
    d: 0.55,
    h: 1.4,
    tags: "plant pot indoor areca money plant",
    symbol: (w) => [circle(0, 0, w / 2, "leaf"), circle(0, 0, w * 0.3, "leaf2", { stroke: "thin" }), circle(0, 0, w * 0.12, "paper")],
    model: (w, _d, h) => [
      cyl(0, 0, 0, w * 0.26, h * 0.3, "ceramic", { r2: w * 0.34, seg: 28 }),
      cyl(0, 0, h * 0.28, w * 0.32, 0.02, "soil"),
      cyl(0, 0, h * 0.3, 0.02, h * 0.4, "trunk"),
      sph(0, 0, h * 0.72, w * 0.42, "leaf", { sz: 1.2 }),
      sph(w * 0.15, w * 0.08, h * 0.58, w * 0.3, "leaf2"),
      sph(-w * 0.14, -w * 0.1, h * 0.62, w * 0.28, "leaf"),
    ],
  },
  {
    id: "ceiling-fan",
    name: "Ceiling fan",
    category: "living",
    w: 1.2,
    d: 1.2,
    h: 0.4,
    elev: 2.5,
    tags: "fan ceiling",
    symbol: (w) => [circle(0, 0, w * 0.08, "dark"), ...[0, 1, 2].map((i) => rect(Math.cos((i * 2 * PI) / 3) * w * 0.28, Math.sin((i * 2 * PI) / 3) * w * 0.28, w * 0.4, 0.1, "none", { stroke: "thin", dash: true }))],
    model: (w, _d, h) => [
      cyl(0, 0, 0.12, 0.02, h - 0.12, "white"),
      cyl(0, 0, 0.04, w * 0.09, 0.11, "white", { seg: 28 }),
      ...[0, 1, 2].map((i) => {
        const a = (i * 2 * PI) / 3;
        return box(Math.cos(a) * w * 0.29, Math.sin(a) * w * 0.29, 0.07, w * 0.44, 0.12, 0.012, "wood", { rz: a });
      }),
    ],
  },
  {
    id: "pooja-unit",
    name: "Pooja mandir unit",
    category: "living",
    w: 0.9,
    d: 0.45,
    h: 1.8,
    tags: "pooja mandir temple prayer",
    symbol: (w, d) => [rect(0, 0, w, d, "wood"), rect(0, d * 0.1, w * 0.7, d * 0.5, "paper", { stroke: "thin" }), circle(0, d * 0.1, 0.05, "accent")],
    model: (w, d, h) => [
      box(0, 0, 0, w, d, h * 0.42, "wood"),
      box(0, -d / 2 - 0.005, h * 0.05, w * 0.92, 0.01, h * 0.32, "woodDark"),
      box(0, d / 2 - 0.02, h * 0.42, w, 0.04, h * 0.48, "woodLight"),
      box(-w / 2 + 0.025, 0, h * 0.42, 0.05, d, h * 0.48, "wood"),
      box(w / 2 - 0.025, 0, h * 0.42, 0.05, d, h * 0.48, "wood"),
      box(0, 0, h * 0.9, w * 1.04, d * 1.04, 0.05, "wood"),
      cyl(0, 0, h * 0.95, w * 0.3, h * 0.05, "paint", { r2: 0.02, seg: 24 }),
      sph(0, 0, h * 0.47, 0.03, "light"),
      box(0, d * 0.1, h * 0.42, w * 0.3, 0.08, 0.25, "paint"),
    ],
  },
  {
    id: "wall-light",
    name: "Wall light",
    category: "living",
    w: 0.14,
    d: 0.08,
    h: 0.5,
    elev: 1.35,
    tags: "sconce lamp light",
    symbol: (w, d) => [rect(0, 0, w, d, "accent")],
    model: (w, d, h) => [box(0, 0, 0, w * 0.3, d, h, "metal"), box(0, -d / 2, 0.04, w * 0.2, 0.02, h - 0.08, "light")],
  },
  {
    id: "pouf",
    name: "Pouf",
    category: "living",
    w: 0.45,
    d: 0.45,
    h: 0.42,
    tags: "ottoman stool footrest",
    symbol: (w) => [circle(0, 0, w / 2, "paper")],
    model: (w, d, h) => [cyl(0, 0, 0, w / 2, h, "cushion", { seg: 28 })],
  },
  {
    id: "storage-bench",
    name: "Storage bench",
    category: "living",
    w: 1.2,
    d: 0.42,
    h: 0.46,
    tags: "bench seat entrance storage",
    symbol: (w, d) => [rect(0, 0, w, d, "wood")],
    model: (w, d, h) => [box(0, 0, 0, w, d, h - 0.07, "wood"), box(0, 0, h - 0.07, w, d, 0.07, "cushion")],
  },
  {
    id: "shoe-rack",
    name: "Shoe rack",
    category: "living",
    w: 0.9,
    d: 0.35,
    h: 1.0,
    tags: "shoe rack cabinet entrance",
    symbol: (w, d) => [rect(0, 0, w, d, "wood"), line([0, -d / 2, 0, d / 2])],
    model: (w, d, h) => [box(0, 0, 0.06, w, d, h - 0.06, "wood"), box(-w / 4, -d / 2 - 0.004, 0.1, w / 2 - 0.02, 0.01, h - 0.14, "woodLight"), box(w / 4, -d / 2 - 0.004, 0.1, w / 2 - 0.02, 0.01, h - 0.14, "woodLight"), box(0, 0, 0, w * 0.95, d * 0.9, 0.06, "black")],
  },
  {
    id: "treadmill",
    name: "Treadmill",
    category: "living",
    w: 0.8,
    d: 1.9,
    h: 1.4,
    tags: "gym treadmill fitness",
    symbol: (w, d) => [rect(0, 0, w, d, "dark", { r: 0.05 }), rect(0, -d * 0.05, w * 0.7, d * 0.8, "paper", { stroke: "thin" })],
    model: (w, d, h) => [
      box(0, 0, 0, w, d, 0.18, "black"),
      box(0, -d * 0.05, 0.18, w * 0.7, d * 0.82, 0.015, "rubber"),
      box(-w * 0.44, d * 0.42, 0.18, 0.06, 0.08, h - 0.33, "metal"),
      box(w * 0.44, d * 0.42, 0.18, 0.06, 0.08, h - 0.33, "metal"),
      box(0, d * 0.42, h - 0.18, w, 0.28, 0.16, "black"),
      box(0, d * 0.38, h - 0.06, w * 0.5, 0.01, 0.04, "light"),
    ],
  },
  // ------------------------------------------------------------ bedroom
  {
    id: "bunk-bed",
    name: "Bunk bed",
    category: "bedroom",
    w: 1.0,
    d: 2.0,
    h: 1.75,
    color: "#7c93b5",
    tags: "bunk bed kids double deck",
    symbol: (w, d) => [rect(0, 0, w, d, "fabric"), rect(0, -d / 2 + 0.15, w * 0.8, 0.22, "paper", { r: 0.05 }), line([-w / 2, -d / 2, w / 2, d / 2], { dash: true })],
    model: (w, d, h) => {
      const out: Part[] = [];
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) out.push(box(sx * (w / 2 - 0.03), sy * (d / 2 - 0.03), 0, 0.06, 0.06, h, "woodDark"));
      for (const z of [0.25, h * 0.6]) {
        out.push(box(0, 0, z, w - 0.06, d - 0.06, 0.05, "wood"));
        out.push(box(0, 0, z + 0.05, w - 0.1, d - 0.1, 0.16, "fabric"));
        out.push(box(0, -d / 2 + 0.25, z + 0.21, w * 0.6, 0.3, 0.08, "cushion"));
      }
      out.push(box(w / 2 - 0.03, 0, h * 0.6 + 0.3, 0.04, d - 0.1, 0.05, "woodDark"));
      for (let i = 1; i <= 4; i++) out.push(box(w / 2 + 0.02, d / 2 - 0.3, (h * 0.6 * i) / 4, 0.04, 0.4, 0.03, "woodDark"));
      return out;
    },
  },
  // ------------------------------------------------------------ kitchen / bath
  {
    id: "custom-piece",
    name: "Made to order",
    category: "living",
    w: 0.6,
    d: 0.4,
    h: 0.6,
    stretch: true,
    tags: "custom",
    symbol: (w, d) => [rect(0, 0, w, d, "none", { stroke: "line" })],
    model: (w, d, h) => [box(0, 0, 0, w, d, h, "wood")],
  },
  {
    id: "wall-storage",
    name: "Wall storage",
    category: "living",
    w: 0.6,
    d: 0.26,
    h: 0.75,
    elev: 1.1,
    stretch: true,
    tags: "wall box cube shelf display cabinet storage",
    symbol: (w, d) => [rect(0, 0, w, d, "none", { stroke: "thin" }), line([-w / 2, d / 2, w / 2, -d / 2])],
    model: (w, d, h) => [box(0, d / 2 - 0.01, 0, w, 0.02, h, "wood"), box(-w / 2 + 0.01, 0, 0, 0.02, d, h, "wood"), box(w / 2 - 0.01, 0, 0, 0.02, d, h, "wood"), ...[0, 0.5, 1].map((k) => box(0, 0, k * (h - 0.02), w, d, 0.02, "wood"))],
  },
  {
    id: "wall-cabinet",
    name: "Kitchen wall cabinet",
    category: "kitchen",
    w: 1.2,
    d: 0.34,
    h: 0.72,
    elev: 1.46,
    stretch: true,
    tags: "overhead upper cabinet",
    symbol: (w, d) => [rect(0, 0, w, d, "none", { stroke: "thin" }), line([-w / 2, -d / 2, w / 2, d / 2])],
    model: (w, d, h) => [box(0, 0, 0, w, d, h, "woodLight")],
  },
  {
    id: "wall-shelf",
    name: "Kitchen open shelves",
    category: "kitchen",
    w: 1.0,
    d: 0.26,
    h: 0.62,
    elev: 1.46,
    stretch: true,
    tags: "open shelf rack",
    symbol: (w, d) => [rect(0, 0, w, d, "none", { stroke: "thin" }), line([-w / 2, 0, w / 2, 0])],
    model: (w, d, h) => [box(0, 0, 0, w, d, 0.035, "wood"), box(0, 0, h * 0.55, w, d, 0.035, "wood")],
  },
  {
    id: "tall-unit",
    name: "Tall unit with oven",
    category: "kitchen",
    w: 0.6,
    d: 0.6,
    h: 2.18,
    tags: "oven microwave tower pantry",
    symbol: (w, d) => [rect(0, 0, w, d, "paper", { stroke: "line" }), line([-w / 2, -d / 2, w / 2, d / 2]), line([-w / 2, d / 2, w / 2, -d / 2])],
    model: (w, d, h) => [box(0, 0, 0, w, d, h, "woodLight"), box(0, -d / 2 - 0.004, 0.8, w - 0.04, 0.012, 0.95, "black")],
  },
  {
    id: "chimney",
    name: "Kitchen chimney",
    category: "kitchen",
    w: 0.9,
    d: 0.48,
    h: 1.0,
    elev: 1.58,
    tags: "hood exhaust extractor",
    symbol: (w, d) => [rect(0, 0, w, d, "none", { stroke: "thin" }), rect(0, d * 0.2, w * 0.35, d * 0.5, "none", { stroke: "thin" })],
    model: (w, d, h) => [box(0, 0, 0, w, d, 0.07, "black"), box(0, d * 0.2, 0.07, 0.3, 0.26, h - 0.07, "chrome")],
  },
  {
    id: "bar-stool",
    name: "Bar stool",
    category: "kitchen",
    w: 0.4,
    d: 0.42,
    h: 0.92,
    tags: "counter stool island seat",
    symbol: (w, d) => [rect(0, 0, w, d, "wood", { stroke: "line", r: 0.12 })],
    model: (w, d) => [box(0, 0, 0.62, w, d, 0.06, "fabric"), cyl(0, 0, 0, 0.02, 0.62, "black"), cyl(0, 0, 0, w * 0.45, 0.02, "black")],
  },
  {
    id: "water-purifier",
    name: "Water purifier (RO)",
    category: "kitchen",
    w: 0.3,
    d: 0.26,
    h: 0.5,
    elev: 1.2,
    tags: "ro purifier water filter aquaguard",
    symbol: (w, d) => [rect(0, 0, w, d, "paper", { r: 0.04, stroke: "line" }), circle(0, -d * 0.2, 0.03, "water")],
    model: (w, d, h) => [box(0, 0, 0, w, d, h, "white"), box(0, -d / 2 - 0.004, h * 0.35, w * 0.7, 0.01, h * 0.45, "glass"), cyl(0, -d / 2 - 0.03, h * 0.12, 0.012, 0.06, "chrome")],
  },
  {
    id: "urinal",
    name: "Urinal",
    category: "bath",
    w: 0.4,
    d: 0.35,
    h: 0.7,
    elev: 0.45,
    tags: "urinal toilet commercial",
    symbol: (w, d) => [rect(0, 0, w, d, "ceramic", { r: 0.1 }), circle(0, -d * 0.05, w * 0.12, "paper", { stroke: "thin" })],
    model: (w, d, h) => [box(0, d * 0.1, 0, w, d * 0.8, h, "ceramic"), box(0, -d * 0.2, h * 0.1, w * 0.7, d * 0.2, h * 0.5, "white"), cyl(0, d * 0.35, h, 0.015, 0.35, "chrome")],
  },
  // ------------------------------------------------------------ services
  {
    id: "rainwater-pit",
    name: "Rainwater harvesting pit",
    category: "services",
    w: 1.2,
    d: 1.2,
    h: 0.15,
    tags: "rain water harvesting recharge pit rwh",
    symbol: (w) => [circle(0, 0, w / 2, "water"), circle(0, 0, w * 0.32, "paper", { stroke: "thin" }), line([-w * 0.32, 0, w * 0.32, 0]), line([0, -w * 0.32, 0, w * 0.32])],
    model: (w, _d, h) => [cyl(0, 0, -0.05, w / 2, h, "concrete", { seg: 32 }), cyl(0, 0, h - 0.04, w * 0.33, 0.02, "metal", { seg: 32 })],
  },
  {
    id: "inverter",
    name: "Inverter & battery",
    category: "services",
    w: 0.6,
    d: 0.4,
    h: 0.9,
    tags: "inverter battery ups power backup",
    symbol: (w, d) => [rect(0, 0, w, d, "dark", { r: 0.03 }), rect(0, 0, w * 0.6, d * 0.5, "paper", { stroke: "thin" })],
    model: (w, d, h) => [box(0, 0, 0, w, d, h * 0.45, "black"), box(0, 0, h * 0.45, w * 0.8, d * 0.8, h * 0.4, "white"), box(0, -d * 0.4 - 0.005, h * 0.6, w * 0.4, 0.01, h * 0.12, "black"), box(0, -d * 0.4 - 0.006, h * 0.56, w * 0.1, 0.01, 0.02, "light")],
  },
];

// ---------------------------------------------------------------- standard sizes

const P = (label: string, w: number, d: number, h?: number): SizePreset => ({ label, w, d, h });

export const SIZE_PRESETS: Record<string, SizePreset[]> = {
  "bed-single": [P("Single 3′×6′3″", 0.91, 1.9), P("Single XL 3′6″×6′6″", 1.07, 1.98)],
  "bed-queen": [P("Double 4′6″×6′3″", 1.37, 1.9), P("Queen 5′×6′6″", 1.52, 1.98), P("Queen + frame", 1.6, 2.1)],
  "bed-king": [P("King 6′×6′6″", 1.83, 1.98), P("King + frame", 1.95, 2.1), P("Super king 6′6″×7′", 1.98, 2.13)],
  "bunk-bed": [P("Single bunk", 0.98, 1.98), P("Wide bunk", 1.2, 2.0)],
  "sofa-3": [P("3-seater compact", 1.95, 0.85), P("3-seater standard", 2.15, 0.9), P("3-seater large", 2.4, 0.95)],
  "sofa-2": [P("2-seater compact", 1.4, 0.85), P("2-seater standard", 1.65, 0.9)],
  armchair: [P("Armchair", 0.85, 0.85), P("Accent chair", 0.7, 0.75)],
  "coffee-table": [P("Small 0.9×0.5", 0.9, 0.5), P("Medium 1.2×0.6", 1.2, 0.6), P("Large 1.4×0.7", 1.4, 0.7)],
  "tv-unit": [P("1.5 m", 1.5, 0.4), P("1.8 m", 1.8, 0.4), P("2.4 m", 2.4, 0.45)],
  wardrobe: [P("2-door 0.9 m", 0.9, 0.6, 2.1), P("3-door 1.35 m", 1.35, 0.6, 2.1), P("4-door 1.8 m", 1.8, 0.6, 2.1), P("Loft height 2.4 m", 1.8, 0.6, 2.4)],
  "study-desk": [P("1.0×0.55", 1.0, 0.55), P("1.2×0.6", 1.2, 0.6), P("1.5×0.7", 1.5, 0.7)],
  counter: [P("1.8 m run", 1.8, 0.6), P("2.4 m run", 2.4, 0.6), P("3.0 m run", 3.0, 0.6), P("3.6 m run", 3.6, 0.6)],
  fridge: [P("Single door", 0.6, 0.65, 1.4), P("Double door", 0.7, 0.7, 1.75), P("Side-by-side", 0.92, 0.75, 1.78)],
  wc: [P("Wall-hung", 0.38, 0.55), P("Floor-mounted EWC", 0.4, 0.7)],
  bathtub: [P("1.5 m", 1.5, 0.7), P("1.7 m", 1.7, 0.75)],
  shower: [P("0.9×0.9", 0.9, 0.9), P("1.2×0.9", 1.2, 0.9)],
  "car-sedan": [P("Compact sedan", 1.73, 3.99, 1.5), P("Mid sedan", 1.75, 4.55, 1.49), P("Premium sedan", 1.86, 4.9, 1.47)],
  "car-hatch": [P("Small hatch", 1.6, 3.65, 1.5), P("Premium hatch", 1.73, 3.99, 1.52)],
  "car-suv": [P("Compact SUV", 1.79, 3.99, 1.64), P("Mid SUV", 1.79, 4.3, 1.64), P("Full-size SUV / MUV", 1.89, 4.75, 1.8)],
  motorbike: [P("Commuter", 0.74, 2.0), P("Cruiser", 0.85, 2.2)],
  "parking-bay": [P("Car – NBC 2.5×5.0", 2.5, 5.0), P("Compact car 2.5×4.5", 2.5, 4.5), P("Two-wheeler 1.0×2.0", 1.0, 2.0), P("Accessible 3.6×5.0", 3.6, 5.0)],
  "gate-double": [P("3.0 m", 3.0, 0.2), P("3.6 m", 3.6, 0.2), P("4.2 m", 4.2, 0.2), P("4.8 m", 4.8, 0.2)],
  "gate-sliding": [P("4.0 m", 4.0, 0.25), P("5.0 m", 5.0, 0.25), P("6.0 m", 6.0, 0.25)],
  "gate-wicket": [P("0.9 m", 0.9, 0.2), P("1.0 m", 1.0, 0.2), P("1.2 m", 1.2, 0.2)],
  "stair-straight": [P("0.9 m wide", 0.9, 3.6), P("1.0 m wide", 1.0, 3.9), P("1.2 m wide", 1.2, 4.2), P("1.5 m wide", 1.5, 4.5)],
  lift: [P("4-person shaft", 1.6, 1.6), P("6-person shaft", 1.8, 1.9), P("8-person shaft", 2.0, 2.1), P("Stretcher shaft", 2.2, 2.6)],
  "water-tank": [P("500 L", 0.9, 0.9, 0.95), P("1000 L", 1.1, 1.1, 1.25), P("2000 L", 1.4, 1.4, 1.5), P("5000 L", 1.9, 1.9, 2.0)],
  solar: [P("1 panel", 1.0, 2.0), P("1 kW (3 panels)", 3.0, 2.0), P("3 kW (2 rows)", 5.0, 4.2)],
  "dining-4": [P("4-seater", 1.6, 1.5)],
  "dining-6": [P("6-seater", 2.2, 1.6)],
  tree: [P("Small canopy 3 m", 3, 3, 5), P("Medium canopy 4.5 m", 4.5, 4.5, 6.5), P("Large canopy 6 m", 6, 6, 9)],
  pool: [P("Plunge 3×5", 3, 5), P("Family 4×8", 4, 8), P("Lap 3×12", 3, 12)],
  "ceiling-fan": [P("900 mm sweep", 0.9, 0.9), P("1200 mm sweep", 1.2, 1.2), P("1400 mm sweep", 1.4, 1.4)],
  "rainwater-pit": [P("1.0 m dia", 1.0, 1.0), P("1.2 m dia", 1.2, 1.2), P("1.5 m dia", 1.5, 1.5)],
};

/** Smallest / largest sensible size for an item (metres): [w, d, h]. */
const LARGE_AREAS = new Set(["lawn", "driveway", "footpath", "hedge", "fence", "compound-wall", "pool", "parking-bay", "flower-bed"]);

export function sizeLimits(item: Pick<CatalogItem, "id" | "w" | "d" | "h" | "stretch" | "category">): { min: [number, number, number]; max: [number, number, number] } {
  const big = !!item.stretch || LARGE_AREAS.has(item.id);
  const lo = (v: number) => Math.max(0.03, Math.round(v * 0.3 * 100) / 100);
  const hi = (v: number, k: number) => Math.round(v * k * 100) / 100;
  const k = item.category === "landscape" || item.category === "site" ? 6 : 3;
  return {
    min: [lo(item.w), lo(item.d), lo(item.h)],
    max: [big ? 300 : Math.max(hi(item.w, k), 1), big && !item.stretch ? 300 : Math.max(hi(item.d, k), 1), Math.max(hi(item.h, 3), 1)],
  };
}
