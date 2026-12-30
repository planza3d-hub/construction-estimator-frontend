// Colour combinations, and painting a design in one of them.
import type { DesignFinish } from "@/lib/types";
import type { Recipe, RoomTrend } from "./types";

export interface Combo {
  id: string;
  name: string;
  why: string;
  /** Topics it belongs to. */
  tags: string[];
  /** Where its colour of the year comes from, when it answers one. */
  source?: { name: string; link: string };
  /** 60 % of the room, 30 %, and 10 %; then wood and metal. */
  base: string;
  second: string;
  accent: string;
  wood: { material: "walnut" | "oak" | "teak"; color: string };
  metal: string;
}

const WALNUT = { material: "walnut", color: "#7b5438" } as const;
const OAK = { material: "oak", color: "#cbaa7c" } as const;
const TEAK = { material: "teak", color: "#935a33" } as const;

export const COMBOS: Combo[] = [
  { id: "aqua-splash", name: "Aqua & sand", why: "Pantone's colour of the year 2027 is an aqua; sand and oak keep it warm.", tags: ["aqua", "oak", "cream"], source: { name: "Dezeen", link: "https://www.dezeen.com/?p=2390397" }, base: "#f0e8d8", second: "#85c3c8", accent: "#e0a35c", wood: OAK, metal: "#c2a067" },
  { id: "soulful-sage", name: "Sage & cream", why: "Dulux chose a sage green for 2027; brass and oak make it feel older than new.", tags: ["sage", "oak", "brass"], source: { name: "Dezeen", link: "https://www.dezeen.com/2026/09/08/sage-green-colour-year-2027-dulux" }, base: "#f3efe4", second: "#94a088", accent: "#b8935a", wood: OAK, metal: "#b8935a" },
  { id: "chocolate-cream", name: "Chocolate & cream", why: "Deep brown takes the place of grey, with cream so that it stays light.", tags: ["chocolate", "cream", "walnut"], base: "#efe6d8", second: "#5b3f30", accent: "#c98a4c", wood: WALNUT, metal: "#8c7352" },
  { id: "wine-blush", name: "Burgundy & blush", why: "One dark red with its own pale shade: rich, and never loud.", tags: ["burgundy", "blush", "velvet"], base: "#f0e0d8", second: "#642733", accent: "#cf9a94", wood: WALNUT, metal: "#b8935a" },
  { id: "clay-teal", name: "Terracotta & teal", why: "Opposites on the colour wheel, so each makes the other glow.", tags: ["terracotta", "aqua", "limewash"], base: "#ecd6bd", second: "#b4623f", accent: "#2f6f73", wood: TEAK, metal: "#a9763f" },
  { id: "olive-teak", name: "Olive & teak", why: "Two colours of the same garden; forgiving in a busy Indian kitchen.", tags: ["olive", "teak", "brass"], base: "#f1ead9", second: "#6f7650", accent: "#d2a03c", wood: TEAK, metal: "#b8935a" },
  { id: "butter-smoke", name: "Butter & smoke blue", why: "Soft yellow brings the sun in, a dusty blue cools it down.", tags: ["butter", "blue", "boucle"], base: "#f6ebc6", second: "#7e95a3", accent: "#d79a3c", wood: OAK, metal: "#c2a067" },
  { id: "emerald-cane", name: "Forest & cane", why: "Dark green behind cane and teak: the tropics without a mural.", tags: ["emerald", "cane", "tropical"], base: "#e6e4d3", second: "#2f5a41", accent: "#c98a4c", wood: TEAK, metal: "#b8935a" },
  { id: "noir-brass", name: "Charcoal & brass", why: "Near-black needs warm metal and warm light to feel generous.", tags: ["black", "brass", "marble"], base: "#d5cec3", second: "#3a3b3d", accent: "#b5853f", wood: WALNUT, metal: "#b58a4a" },
  { id: "navy-oak", name: "Navy & oak", why: "The dark that goes with everything; pale wood keeps it from closing in.", tags: ["blue", "oak", "brass"], base: "#eef0ee", second: "#2c4463", accent: "#d0a03c", wood: OAK, metal: "#c2a067" },
  { id: "white-stone", name: "Warm whites", why: "Three whites and one stone: interest from touch, not from colour.", tags: ["cream", "travertine", "minimal"], base: "#f4efe6", second: "#ddd0bb", accent: "#a58b6c", wood: OAK, metal: "#8c7352" },
  { id: "saffron-ink", name: "Saffron & ink", why: "A festive yellow kept grown-up by blue-black and walnut.", tags: ["butter", "black", "walnut"], base: "#f3e9d6", second: "#2f3a46", accent: "#e09a2b", wood: WALNUT, metal: "#b8935a" },
];

/** One of ours, or the palette of a photo: `photo.f0e8d8.85c3c8.e0a35c.oak` (see looks.ts). */
export function comboOf(id: string | null | undefined): Combo | undefined {
  const [kind, base, second, accent, wood] = (id ?? "").split(".");
  if (kind !== "photo") return COMBOS.find((c) => c.id === id);
  if (![base, second, accent].every((h) => /^[0-9a-f]{6}$/i.test(h ?? ""))) return undefined;
  return { id: id!, name: "Colours of the photo", why: "Taken from the photo you chose.", tags: [], base: `#${base}`, second: `#${second}`, accent: `#${accent}`, wood: wood === "oak" ? OAK : wood === "teak" ? TEAK : WALNUT, metal: "#b8935a" };
}

const WOODS = new Set(["walnut", "oak", "teak"]);
const COLOURED = new Set(["paint", "texture_paint", "wallpaper", "linen", "weave", "boucle", "velvet", "leather", "matte", "gloss", "tile", "grasscloth"]);

const mix = (a: string, b: string, t: number) =>
  `#${[1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, "0")).join("")}`;

/** The same design in other colours. Stone stays stone, wood becomes the wood of the combination. */
export function paint(t: RoomTrend, c: Combo): RoomTrend {
  const r = t.recipe;
  const fin = <T extends DesignFinish>(f: T, to: string): T => (WOODS.has(f.material) ? { ...f, ...c.wood } : COLOURED.has(f.material) ? { ...f, color: to } : f);
  const pale = mix(c.base, "#ffffff", 0.45);
  const soft: Record<string, string> = { "sofa-3": pale, "sofa-2": pale, "sofa-l": pale, armchair: c.second, pouf: c.accent, "storage-bench": c.second };
  const furniture = r.furniture.map((f) => {
    const made = f.material === "metal" ? { ...f, color: c.metal } : f.item === "rug" ? { ...f, color: mix(c.base, c.second, 0.22) } : f.item === "wall-art" ? { ...f, color: c.accent } : f.item === "potted-plant" ? f : fin(f, soft[f.item] ?? c.second);
    const big = f.item === "wardrobe" || f.item.startsWith("bed-");
    return f.second && f.item !== "bookshelf" ? { ...made, second: big ? c.second : f.item === "dresser" || f.item === "nightstand" ? pale : f.second } : made;
  });
  const k = r.kitchen;
  const recipe: Recipe = {
    ...r,
    wall: fin(r.wall, c.base),
    feature: { ...fin(r.feature, r.feature.style === "arch" || r.feature.style === "mural" ? c.second : mix(c.base, c.second, 0.12)), centre: r.feature.centre },
    floor: r.floor && (r.floor.material === "planks" || r.floor.material === "herringbone") ? { ...r.floor, color: mix(c.wood.color, "#ffffff", 0.12) } : r.floor,
    curtain: { ...r.curtain, color: r.curtain.style === "sheer" ? r.curtain.color : r.curtain.style === "slats" ? c.wood.color : mix(c.base, c.second, 0.35) },
    accent: c.accent,
    furniture,
    ...(k
      ? {
          kitchen: {
            ...k,
            metal: c.metal,
            lower_finish: { material: k.lower_finish.material === "gloss" ? "gloss" : "matte", color: c.second },
            upper_finish: WOODS.has(k.upper_finish.material) ? { ...c.wood } : { material: k.upper_finish.material, color: k.upper === "glass" ? pale : c.second },
            tall_finish: { ...c.wood },
            splash: fin(k.splash, pale),
          },
        }
      : {}),
  };
  // our own pieces: wood, metal and paint follow, stone stays
  const pieces = t.pieces?.map((p) => ({ ...p, parts: p.parts.map((x) => (WOODS.has(x.material) ? { ...x, ...c.wood } : x.material === "metal" ? { ...x, color: c.metal } : x.material === "linen" ? { ...x, color: mix(c.base, c.second, 0.3) } : x)) }));
  return { ...t, recipe, ...(pieces ? { pieces } : {}) };
}
