// Pieces built from simple shapes for the rooms the furniture list has little
// for: mandirs, wash stands and showers. Metres; x to the right, z to the front.
import type { CustomPart } from "@/lib/types";
import type { Piece } from "./types";

type Extra = Partial<Pick<CustomPart, "tilt" | "turn" | "lean">>;
/** One shape: size w × h × d, its middle at x and z, its underside at y. */
const p = (shape: string, [w, h, d]: [number, number, number], [x, y, z]: [number, number, number], material: string, color: string, extra: Extra = {}): CustomPart => ({ shape, w, h, d, x, y, z, tilt: 0, turn: 0, lean: 0, material, color, ...extra });
const both = (f: (s: 1 | -1) => CustomPart[]) => [...f(-1), ...f(1)];

/** A brass kalash on its stand, with mango leaves and a coconut. The family sets its own deity beside or behind it. */
const kalash = (y: number, z: number, k = 1, metal = "#c9973f"): CustomPart[] => [
  p("cylinder", [0.3 * k, 0.025 * k, 0.3 * k], [0, y, z], "metal", metal),
  p("cylinder", [0.16 * k, 0.04 * k, 0.16 * k], [0, y + 0.025 * k, z], "metal", metal),
  p("sphere", [0.27 * k, 0.22 * k, 0.27 * k], [0, y + 0.05 * k, z], "metal", metal),
  p("cylinder", [0.13 * k, 0.05 * k, 0.13 * k], [0, y + 0.25 * k, z], "metal", metal),
  p("cylinder", [0.19 * k, 0.015 * k, 0.19 * k], [0, y + 0.295 * k, z], "metal", metal),
  ...[-60, -30, 0, 30, 60].map((lean) => p("sphere", [0.05 * k, 0.19 * k, 0.018 * k], [Math.sin((-lean * Math.PI) / 180) * 0.09 * k, y + 0.27 * k, z + 0.03 * k], "paint", "#4f7a3a", { lean })),
  p("sphere", [0.12 * k, 0.14 * k, 0.12 * k], [0, y + 0.3 * k, z], "texture_paint", "#7a5232"),
  p("sphere", [0.02 * k, 0.02 * k, 0.012 * k], [0, y + 0.37 * k, z + 0.058 * k], "paint", "#b3261e"),
];
/** Marigolds on a string between two points, hanging through by `deep`. */
const garland = (x0: number, x1: number, y: number, z: number, deep: number, n: number, size = 0.05): CustomPart[] =>
  Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1);
    return p("sphere", [size, size * 0.86, size], [x0 + (x1 - x0) * t, y - deep * 4 * t * (1 - t), z], "paint", i % 4 === 3 ? "#f3c13a" : "#e88a1f");
  });
const diya = (x: number, y: number, z: number, metal = "#c9973f"): CustomPart[] => [
  p("cylinder", [0.018, 0.16, 0.018], [x, y, z], "metal", metal),
  p("cylinder", [0.09, 0.012, 0.09], [x, y, z], "metal", metal),
  p("cylinder", [0.075, 0.018, 0.075], [x, y + 0.16, z], "metal", metal),
  p("cone", [0.016, 0.04, 0.016], [x, y + 0.178, z], "light", "#ffc46b"),
];
const bell = (x: number, y: number, z: number, metal = "#c9973f"): CustomPart[] => [
  p("cylinder", [0.005, 0.22, 0.005], [x, y + 0.1, z], "metal", metal),
  p("cone", [0.085, 0.095, 0.085], [x, y + 0.01, z], "metal", metal),
  p("sphere", [0.024, 0.024, 0.024], [x, y, z], "metal", metal),
];

/** Carved white marble: columns, a lobed arch and a stepped spire. */
export const marbleMandir = (stone = "#f1ede6", gold = "#c9973f"): Piece => ({
  at: "pooja-unit",
  name: "Marble mandir",
  parts: [
    p("box", [1.5, 0.12, 0.6], [0, 0, 0], "marble_white", stone),
    p("box", [1.4, 0.5, 0.52], [0, 0.12, -0.02], "marble_white", stone),
    ...both((s) => [p("box", [0.62, 0.38, 0.012], [s * 0.34, 0.18, 0.245], "marble_white", "#e6e0d6"), p("ring", [0.035, 0.035, 0.01], [s * 0.06, 0.35, 0.256], "metal", gold)]),
    p("box", [1.5, 0.05, 0.6], [0, 0.62, 0], "marble_white", stone),
    p("box", [1.3, 1.18, 0.02], [0, 0.67, -0.27], "marble_white", "#f6f2ea"),
    p("ring", [0.86, 0.86, 0.02], [0, 0.94, -0.245], "light", "#ffd9a0"),
    ...both((s) => [
      p("box", [0.17, 0.07, 0.17], [s * 0.58, 0.67, 0.14], "marble_white", stone),
      p("cylinder", [0.105, 0.86, 0.105], [s * 0.58, 0.74, 0.14], "marble_white", stone),
      p("ring", [0.13, 0.03, 0.13], [s * 0.58, 0.84, 0.14], "metal", gold),
      p("box", [0.18, 0.07, 0.18], [s * 0.58, 1.6, 0.14], "marble_white", stone),
      p("sphere", [0.16, 0.16, 0.05], [s * 0.42, 1.5, 0.16], "marble_white", stone),
      p("sphere", [0.16, 0.16, 0.05], [s * 0.29, 1.56, 0.16], "marble_white", stone),
      p("sphere", [0.16, 0.16, 0.05], [s * 0.15, 1.6, 0.16], "marble_white", stone),
      p("cone", [0.2, 0.3, 0.2], [s * 0.55, 1.88, 0.06], "marble_white", stone),
      p("sphere", [0.05, 0.05, 0.05], [s * 0.55, 2.16, 0.06], "metal", gold),
    ]),
    p("box", [1.42, 0.09, 0.5], [0, 1.67, -0.02], "marble_white", stone),
    p("box", [1.54, 0.05, 0.58], [0, 1.76, 0], "marble_white", stone),
    p("box", [1.42, 0.07, 0.46], [0, 1.81, 0], "marble_white", stone),
    p("box", [0.78, 0.12, 0.4], [0, 1.88, 0], "marble_white", stone),
    p("box", [0.62, 0.1, 0.34], [0, 2.0, 0], "marble_white", stone),
    p("cone", [0.52, 0.42, 0.32], [0, 2.1, 0], "marble_white", stone),
    p("sphere", [0.08, 0.08, 0.08], [0, 2.48, 0], "metal", gold),
    ...kalash(0.67, -0.02, 1.15, gold),
    ...diya(-0.36, 0.67, 0.12, gold),
    ...diya(0.36, 0.67, 0.12, gold),
    ...both((s) => bell(s * 0.4, 1.28, 0.12, gold)),
    ...garland(-0.5, 0.5, 1.62, 0.25, 0.22, 21),
  ],
});

/** Teak cabinet with jaali doors standing open and a lit back. */
export const teakMandir = (wood = "#8a4f2a", gold = "#c9973f"): Piece => ({
  at: "pooja-unit",
  name: "Teak mandir with jaali",
  parts: [
    p("box", [1.7, 0.1, 0.5], [0, 0, 0], "teak", "#5f351c"),
    p("box", [1.66, 0.56, 0.5], [0, 0.1, 0], "teak", wood),
    ...[-0.55, 0, 0.55].flatMap((x) => [p("slats", [0.5, 0.42, 0.014], [x, 0.17, 0.256], "teak", wood), p("cylinder", [0.022, 0.014, 0.022], [x, 0.57, 0.272], "metal", gold, { tilt: 90 })]),
    p("box", [1.74, 0.04, 0.54], [0, 0.66, 0], "marble_white", "#ece7de"),
    p("box", [1.66, 1.5, 0.03], [0, 0.7, -0.235], "teak", wood),
    p("box", [0.86, 1.2, 0.012], [0, 0.78, -0.21], "marble_white", "#f3efe7"),
    p("frame", [0.94, 1.28, 0.03], [0, 0.74, -0.2], "light", "#ffd9a0"),
    ...both((s) => [
      p("box", [0.05, 1.5, 0.46], [s * 0.81, 0.7, 0], "teak", wood),
      p("grid", [0.32, 1.36, 0.02], [s * 0.63, 0.76, 0.2], "teak", wood),
      p("frame", [0.35, 1.42, 0.03], [s * 0.63, 0.73, 0.2], "teak", "#5f351c"),
      ...bell(s * 0.3, 1.84, 0.12, gold),
    ]),
    p("box", [1.7, 0.09, 0.5], [0, 2.2, 0], "teak", wood),
    p("box", [1.8, 0.04, 0.56], [0, 2.29, 0], "teak", "#5f351c"),
    p("ring", [0.7, 0.7, 0.02], [0, 1.02, -0.195], "metal", gold),
    ...garland(-0.4, 0.4, 2.16, 0.2, 0.2, 17),
    ...kalash(0.7, -0.04, 1.15, gold),
    ...diya(-0.3, 0.7, 0.1, gold),
    ...diya(0.3, 0.7, 0.1, gold),
  ],
});

/** Wall-hung: backlit stone disc, a floating ledge with a drawer, brass rods. */
export const floatingMandir = (stone = "#d9c8ad", wood = "#7b5438", gold = "#b58a4a"): Piece => ({
  at: "pooja-unit",
  name: "Floating mandir",
  parts: [
    p("box", [1.9, 2.5, 0.03], [0, 0, -0.2], "travertine", stone),
    p("cylinder", [1.14, 0.02, 1.14], [0, 1.47, -0.165], "light", "#ffdcA6".toLowerCase(), { tilt: 90 }),
    p("cylinder", [1.06, 0.03, 1.06], [0, 1.465, -0.145], "marble_beige", "#efe4d0", { tilt: 90 }),
    p("box", [1.5, 0.2, 0.42], [0, 0.52, 0], "walnut", wood),
    p("box", [1.54, 0.03, 0.46], [0, 0.72, 0], "marble_white", "#efe9df"),
    p("box", [1.4, 0.008, 0.02], [0, 0.51, 0.1], "light", "#ffd9a0"),
    ...both((s) => [
      ...[0, 1, 2, 3, 4].map((i) => p("cylinder", [0.012, 1.72, 0.012], [s * (0.72 + i * 0.05), 0.76, -0.1], "metal", gold)),
      ...diya(s * 0.4, 0.75, 0.08, gold),
    ]),
    ...kalash(0.75, 0, 1.1, gold),
  ],
});

/** A quiet corner in the Japanese way: raised deck, branch in a bowl, round window of light. */
export const quietCorner = (wood = "#c9a77c", dark = "#3b3a37"): Piece => ({
  at: "pooja-unit",
  name: "Quiet corner",
  parts: [
    p("box", [2, 0.18, 0.9], [0, 0, 0], "oak", wood),
    p("box", [0.62, 0.06, 0.62], [-0.45, 0.18, 0.05], "linen", "#d9d2c3"),
    p("soft", [0.5, 0.09, 0.5], [-0.45, 0.24, 0.05], "linen", "#8c9279"),
    p("cylinder", [1.1, 0.02, 1.1], [0.2, 1.32, -0.42], "light", "#ffe6c4", { tilt: 90 }),
    p("ring", [1.2, 1.2, 0.05], [0.2, 0.73, -0.41], "oak", wood),
    p("slats", [2, 2.4, 0.02], [0, 0.18, -0.44], "oak", wood),
    p("box", [0.62, 0.22, 0.34], [0.5, 0.18, -0.1], "walnut", dark),
    p("cylinder", [0.28, 0.08, 0.28], [0.5, 0.4, -0.1], "travertine", "#cdbfa9"),
    p("cylinder", [0.014, 0.62, 0.014], [0.5, 0.46, -0.1], "walnut", "#5a4433", { lean: -18 }),
    p("cylinder", [0.01, 0.4, 0.01], [0.62, 0.72, -0.1], "walnut", "#5a4433", { lean: 30 }),
    ...[[0.62, 1.02], [0.72, 1.05], [0.76, 0.98], [0.54, 0.9], [0.68, 0.9]].map(([x, y]) => p("sphere", [0.07, 0.05, 0.07], [x, y, -0.1], "paint", "#d8a7a0")),
  ],
});

/** Stone wash stand with a round lit mirror. */
export const washStand = (stone: [string, string], wood: [string, string], metal: string, bowl = "#f4f1ea", arched = false): Piece => ({
  at: "basin",
  name: "Wash stand",
  parts: [
    p("box", [1.3, 0.34, 0.5], [0, 0.42, 0], ...wood),
    p("box", [0.006, 0.3, 0.004], [0, 0.44, 0.252], "metal", metal),
    p("box", [1.34, 0.05, 0.54], [0, 0.76, 0], ...stone),
    p("box", [1.34, 0.26, 0.02], [0, 0.81, -0.26], ...stone),
    p("cylinder", [0.42, 0.13, 0.34], [0, 0.81, 0.02], "gloss", bowl),
    p("cylinder", [0.36, 0.006, 0.28], [0, 0.936, 0.02], "paint", "#d9d5cc"),
    p("cylinder", [0.022, 0.22, 0.022], [0, 1.02, -0.2], "metal", metal, { tilt: 90 }),
    p("cylinder", [0.03, 0.012, 0.03], [0, 1.12, -0.24], "metal", metal, { tilt: 90 }),
    ...(arched
      ? [p("box", [0.72, 0.7, 0.02], [0, 1.2, -0.25], "mirror", "#ffffff"), p("cylinder", [0.72, 0.02, 0.72], [0, 1.89, -0.25], "mirror", "#ffffff", { tilt: 90 }), p("box", [0.72, 0.006, 0.02], [0, 1.18, -0.24], "light", "#ffe0b0")]
      : [p("cylinder", [0.9, 0.016, 0.9], [0, 1.66, -0.262], "light", "#ffe0b0", { tilt: 90 }), p("cylinder", [0.86, 0.02, 0.86], [0, 1.66, -0.248], "mirror", "#ffffff", { tilt: 90 })]),
    p("soft", [0.24, 0.07, 0.16], [-0.46, 0.81, 0.05], "linen", "#efe9dd"),
    p("soft", [0.22, 0.06, 0.15], [-0.46, 0.875, 0.05], "linen", "#e2dacb"),
    p("cylinder", [0.09, 0.17, 0.09], [0.46, 0.81, 0], "travertine", "#cdbfa9"),
  ],
});

/** Open shower behind one sheet of glass. */
export const openShower = (metal: string, stone: [string, string]): Piece => ({
  at: "shower",
  name: "Open shower",
  parts: [
    p("box", [1.2, 0.03, 0.95], [0, 0, 0], ...stone),
    p("box", [0.012, 2.05, 0.95], [-0.6, 0.03, 0], "glass", "#dfeeee"),
    p("box", [0.02, 0.02, 0.95], [-0.6, 2.08, 0], "metal", metal),
    p("cylinder", [0.02, 1.2, 0.02], [0.05, 1.0, -0.43], "metal", metal),
    p("cylinder", [0.02, 0.4, 0.02], [0.05, 2.0, -0.25], "metal", metal, { tilt: 90 }),
    p("cylinder", [0.3, 0.014, 0.3], [0.05, 2.17, -0.05], "metal", metal),
    p("cylinder", [0.05, 0.16, 0.05], [0.05, 1.0, -0.42], "metal", metal, { lean: 90 }),
    p("box", [0.3, 0.06, 0.12], [0.38, 1.1, -0.4], ...stone),
    p("cylinder", [0.05, 0.15, 0.05], [0.32, 1.16, -0.4], "paint", "#5c4a3a"),
    p("cylinder", [0.05, 0.12, 0.05], [0.42, 1.16, -0.4], "paint", "#d9cdbb"),
  ],
});

/** Free-standing tub. */
export const tub = (color = "#f4f1ea", metal = "#b8935a"): Piece => ({
  at: "bathtub",
  name: "Free-standing tub",
  parts: [
    // rings that widen upwards: a hull, open and filled
    ...Array.from({ length: 24 }, (_, i) => {
      const t = i / 23;
      const k = 0.8 + 0.2 * Math.pow(t, 0.7) + 0.03 * Math.pow(t, 6);
      return p("cylinder", [1.68 * k, 0.026, 0.8 * k], [0, i * 0.0235, 0], "gloss", color);
    }),
    p("cylinder", [1.6, 0.006, 0.73], [0, 0.563, 0], "paint", "#dfe4e1"),
    p("cylinder", [1.5, 0.004, 0.64], [0, 0.569, 0], "glass", "#9fc4c6"),
    p("cylinder", [0.03, 0.95, 0.03], [0.55, 0, -0.42], "metal", metal),
    p("cylinder", [0.026, 0.24, 0.026], [0.55, 0.82, -0.32], "metal", metal, { tilt: 90 }),
  ],
});
