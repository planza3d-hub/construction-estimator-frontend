// The words a room design is made of, a few ready-made looks, and putting a
// design on the plan. The same words are in Claude's instructions
// (backend/services/design-service); a test there keeps the two lists equal.
import type { DesignFinish, DesignItem, FloorPlan, KitchenDesign, RoomDesign } from "@/lib/types";
import { pointInPolygon } from "@/lib/geometry";
import { KITCHEN_DEFAULT, KITCHEN_ITEMS, missingUnits } from "./arrange-kitchen";
import { tidyCustom, tidyMoves, type CustomJob } from "./arrange-custom";
import type { StorageJob } from "./arrange-storage";
import { arrangeDesign } from "./auto-furnish";

export const WALL_MATERIALS: Record<string, string> = {
  paint: "Paint",
  texture_paint: "Texture paint",
  wallpaper: "Wallpaper",
  stone_sheet: "Stone-look glossy sheet",
  grasscloth: "Grasscloth",
  walnut: "Walnut veneer",
  oak: "Oak veneer",
  teak: "Teak veneer",
  marble_white: "White marble",
  marble_beige: "Beige marble",
  marble_black: "Black marble",
  travertine: "Travertine",
  brick: "Brick",
  stone: "Stone cladding",
  linen: "Fabric panels",
  tile: "Glazed brick tiles",
};

export const FLOOR_MATERIALS: Record<string, string> = {
  marble_white: "White marble",
  marble_beige: "Beige marble",
  marble_black: "Black marble",
  travertine: "Travertine",
  granite: "Granite",
  vitrified: "Glossy tiles, plain",
  planks: "Wood planks",
  herringbone: "Herringbone wood",
  terrazzo: "Terrazzo",
  checker: "Marble chequerboard",
  pattern_tile: "Patterned cement tiles",
  terracotta: "Terracotta tiles",
  kota: "Kota stone",
  microcement: "Microcement",
  hexagon: "Hexagon tiles",
  matte_tile: "Matt anti-skid tiles",
  pavers: "Interlocking pavers",
  cobble: "Granite cobbles",
  grass_pavers: "Grass pavers",
};

/** False ceilings, as in `ceilingPlan`. */
export const CEILING_STYLES: Record<string, string> = {
  plain: "Flat ceiling",
  cove: "False ceiling, cove",
  tray: "False ceiling, tray",
  round: "False ceiling, rounded",
  coffer: "False ceiling, coffered",
  slats: "False ceiling, wooden slats",
  panel: "False ceiling, floating panel",
  lines: "False ceiling, light lines",
  beams: "Wooden beams",
};
/** The wood of slats and beams when none was chosen. */
export const CEILING_WOOD: DesignFinish = { material: "oak", color: "#b98d5f" };

export const FURNITURE_MATERIALS: Record<string, string> = {
  linen: "Linen",
  weave: "Woven fabric",
  boucle: "Bouclé",
  velvet: "Velvet",
  leather: "Leather",
  walnut: "Walnut",
  oak: "Oak",
  teak: "Teak",
  paint: "Painted",
  marble_white: "White marble",
  marble_beige: "Beige marble",
  marble_black: "Black marble",
  travertine: "Travertine",
  metal: "Metal",
  rug: "Wool pile",
};

export const SHUTTER_MATERIALS: Record<string, string> = {
  matte: "Matte laminate",
  gloss: "Glossy acrylic",
  walnut: "Walnut veneer",
  oak: "Oak veneer",
  teak: "Teak veneer",
};

export const COUNTER_MATERIALS: Record<string, string> = {
  quartz: "Quartz, plain",
  granite: "Granite",
  marble_white: "White marble",
  marble_beige: "Beige marble",
  marble_black: "Black marble",
  travertine: "Travertine",
  oak: "Solid oak",
};

export const SPLASH_MATERIALS: Record<string, string> = {
  tile: "Glazed brick tiles",
  quartz: "Quartz, plain",
  granite: "Granite",
  marble_white: "White marble",
  marble_beige: "Beige marble",
  marble_black: "Black marble",
  travertine: "Travertine",
  stone_sheet: "Stone-look glossy sheet",
  brick: "Brick",
  paint: "Paint",
};

/** Storage fixed to the wall. */
export const STORAGE_OPTIONS = {
  place: { tv: "At the TV", sofa: "At the sofa", bed: "At the bed", wall: "On a free wall" },
  side: { left: "On the left", right: "On the right", both: "On both sides", above: "Above" },
  style: { open: "Open boxes", cubes: "Separate cubes", mixed: "Open and closed", closed: "Closed cabinets", boards: "Floating shelves" },
  size: { small: "Small", medium: "Medium", large: "Large" },
} as const;

/** The choices of a kitchen besides its colours. */
export const KITCHEN_OPTIONS = {
  layout: { auto: "Best fit for the room", straight: "One wall", l: "L-shape", parallel: "Two facing walls", u: "U-shape" },
  front: { flat: "Flat shutters", shaker: "Framed shutters", fluted: "Fluted shutters" },
  handle: { none: "No handles", bar: "Bar handles", knob: "Knobs", edge: "Edge pulls" },
  upper: { cabinets: "Wall cabinets", glass: "Lit glass cabinets", shelves: "Open shelves", mixed: "Cabinets and shelves", none: "Nothing on the wall" },
  hood: { chimney: "Chimney", box: "Boxed-in chimney", hidden: "Built into a cabinet" },
  appliance: { steel: "Steel", black: "Black", white: "White" },
} as const;

/** Rooms that share a list of furniture and ready-made looks. */
export type RoomGroup = "living" | "bedroom" | "entry" | "kitchen" | "other";

export function groupOf(kind: string): RoomGroup | null {
  if (kind === "living" || kind === "hall") return "living";
  if (kind === "bedroom") return "bedroom";
  if (kind === "kitchen") return "kitchen";
  if (kind === "passage" || kind === "lobby" || kind === "utility") return "entry";
  return kind === "duct" || kind === "lift" || kind === "staircase" ? null : "other";
}
export const GROUP_NAME: Record<RoomGroup, string> = { living: "living room", bedroom: "bedroom", entry: "entrance passage", kitchen: "kitchen", other: "room" };

export interface DesignItemInfo {
  name: string;
  max: number;
  styles: Record<string, string>;
  materials: string[];
  rooms: RoomGroup[];
  /** What the second colour is for, when the piece has one. */
  second?: string;
}

const SOFT = ["linen", "weave", "boucle", "velvet", "leather"];
const WOOD = ["walnut", "oak", "teak", "paint"];
const HARD = ["walnut", "oak", "teak", "paint", "marble_white", "marble_beige", "marble_black", "travertine"];
/** What wall storage is made of. */
export const STORAGE_MATERIALS: Record<string, string> = Object.fromEntries(HARD.map((m) => [m, FURNITURE_MATERIALS[m]]));
const SOFA = { modern: "Modern", soft: "Soft, rounded", classic: "Classic" };

const L: RoomGroup[] = ["living"];
const B: RoomGroup[] = ["bedroom"];
const E: RoomGroup[] = ["entry"];
const ALL: RoomGroup[] = ["living", "bedroom", "entry", "kitchen"];
const BED = { cane: "Cane panels, hung tables", panelled: "Panelled headboard", upholstered: "Upholstered" };

/** What a room design can contain. */
export const DESIGN_ITEMS: Record<string, DesignItemInfo> = {
  "sofa-3": { name: "3 seater sofa", max: 1, styles: SOFA, materials: SOFT, rooms: L },
  "sofa-2": { name: "2 seater sofa", max: 1, styles: SOFA, materials: SOFT, rooms: L },
  "sofa-l": { name: "L-shaped sofa", max: 1, styles: SOFA, materials: SOFT, rooms: L },
  armchair: { name: "Armchair", max: 2, styles: SOFA, materials: SOFT, rooms: ["living", "bedroom"] },
  "coffee-table": { name: "Coffee table", max: 1, styles: { rectangle: "Rectangle", round: "Round" }, materials: HARD, rooms: L },
  "side-table": { name: "Side table", max: 2, styles: { round: "Round" }, materials: HARD, rooms: L },
  "tv-unit": { name: "TV unit", max: 1, styles: { floating: "Wall-hung", standing: "Standing", wall: "Whole TV wall", capsule: "Long, rounded ends" }, materials: HARD, rooms: L, second: "Drawers" },
  bookshelf: { name: "Bookshelf", max: 1, styles: { open: "Open", lit: "Narrow, lit" }, materials: HARD, rooms: ["living", "bedroom"], second: "Back and boards" },
  rug: { name: "Rug", max: 1, styles: { plain: "Plain", border: "With border", arc: "Arches", worn: "Woven pattern" }, materials: ["rug"], rooms: ["living", "bedroom"] },
  "floor-lamp": { name: "Floor lamp", max: 1, styles: { shade: "With shade" }, materials: ["metal"], rooms: ["living", "bedroom"] },
  "potted-plant": { name: "Plant", max: 2, styles: { leafy: "Leafy", palm: "Tall palm" }, materials: ["paint"], rooms: ALL },
  "wall-art": { name: "Wall art", max: 1, styles: { abstract: "Abstract", leaf: "Leaves" }, materials: ["paint"], rooms: ALL },
  "bed-king": { name: "King bed", max: 1, styles: BED, materials: WOOD, rooms: B, second: "Headboard or throw" },
  "bed-queen": { name: "Queen bed", max: 1, styles: BED, materials: WOOD, rooms: B, second: "Headboard or throw" },
  "bed-single": { name: "Single bed", max: 1, styles: BED, materials: WOOD, rooms: B, second: "Headboard or throw" },
  wardrobe: { name: "Wardrobe", max: 1, styles: { gloss: "Glossy, wood base", flush: "Plain, full height", curve: "Lit curve", sliding: "Sliding, ribbed band" }, materials: WOOD, rooms: B, second: "Shutters" },
  dresser: { name: "Dressing unit", max: 1, styles: { niche: "Beside the wardrobe", desk: "Hung desk" }, materials: WOOD, rooms: B, second: "Drawers" },
  nightstand: { name: "Bedside table", max: 2, styles: { floating: "Hung" }, materials: WOOD, rooms: B, second: "Drawer" },
  "wall-light": { name: "Wall light", max: 2, styles: { wave: "Wave", line: "Line" }, materials: ["metal"], rooms: ALL },
  pouf: { name: "Pouf", max: 2, styles: { drum: "Round" }, materials: SOFT, rooms: ["living", "bedroom"] },
  "shoe-rack": { name: "Shoe cabinet", max: 1, styles: { louvre: "Louvred" }, materials: WOOD, rooms: E, second: "Doors" },
  "storage-bench": { name: "Storage bench", max: 1, styles: { cushioned: "Cushioned" }, materials: SOFT, rooms: E, second: "Box" },
  "ceiling-fan": { name: "Ceiling fan", max: 1, styles: { blades: "Three blades" }, materials: ["walnut", "oak", "teak", "paint"], rooms: ["living", "bedroom"] },
};

const it = (item: string, style: string, material: string, color: string, count = 1, second?: string): DesignItem => ({ item, style, material, color, count, ...(second ? { second } : {}) });

export interface Look {
  id: string;
  name: string;
  room: RoomGroup;
  design: Omit<RoomDesign, "room_id">;
}

/** Ready-made looks: a start without a reference picture. */
export const LOOKS: Look[] = [
  {
    id: "plain-white",
    name: "Clean and white",
    room: "other",
    design: {
      summary: "Calm white walls, a pale stone floor and a hidden light in the ceiling.",
      references: [],
      wall: { material: "paint", color: "#f1ede5" },
      feature: { place: "none", style: "plain", material: "paint", color: "#f1ede5", centre: null, glow: false },
      floor: { material: "vitrified", color: "#e4dfd5" },
      ceiling: { style: "plain", color: "#fcfbf8", glow: false, spots: true },
      light: { tone: "neutral", fixture: "none" },
      curtain: { style: "none", color: "#efe9dd" },
      accent: "#94a187",
      furniture: [],
    },
  },
  {
    id: "warm-stone",
    name: "Warm travertine",
    room: "other",
    design: {
      summary: "Travertine walls and floor in warm, soft light.",
      references: [],
      wall: { material: "travertine", color: "#d9c8ad" },
      feature: { place: "none", style: "plain", material: "travertine", color: "#d9c8ad", centre: null, glow: false },
      floor: { material: "travertine", color: "#cdbb9f" },
      ceiling: { style: "plain", color: "#fbf8f2", glow: false, spots: true },
      light: { tone: "warm", fixture: "none" },
      curtain: { style: "none", color: "#e6dccb" },
      accent: "#a5673f",
      furniture: [],
    },
  },
  {
    id: "italian-walnut",
    name: "Italian walnut",
    room: "kitchen",
    design: {
      summary: "Handleless walnut base units, cream wall units and one marble from worktop to wall, softly lit.",
      references: [],
      wall: { material: "paint", color: "#efe8dd" },
      feature: { place: "none", style: "plain", material: "paint", color: "#efe8dd", centre: null, glow: false },
      floor: { material: "marble_beige", color: "#e6dccd" },
      ceiling: { style: "cove", color: "#fcfbf8", glow: true, spots: true },
      light: { tone: "warm", fixture: "pendant" },
      curtain: { style: "sheer", color: "#f1ece2" },
      accent: "#a5673f",
      furniture: [],
      kitchen: {
        layout: "auto", island: true, tall: true, front: "flat", handle: "none", metal: "#8c7352", upper: "glass", to_ceiling: true,
        lower_finish: { material: "walnut", color: "#7b5438" },
        upper_finish: { material: "gloss", color: "#ece4d6" },
        tall_finish: { material: "walnut", color: "#7b5438" },
        counter: { material: "marble_white", color: "#ece9e4" },
        splash: { material: "marble_white", color: "#ece9e4" },
        glow: true, hood: "hidden", appliance: "black",
      },
    },
  },
  {
    id: "sage-shaker",
    name: "Sage & oak",
    room: "kitchen",
    design: {
      summary: "Framed sage shutters, brass knobs, white brick tiles and open oak shelves.",
      references: [],
      wall: { material: "paint", color: "#f3efe6" },
      feature: { place: "none", style: "plain", material: "paint", color: "#f3efe6", centre: null, glow: false },
      floor: { material: "planks", color: "#c2a27c" },
      ceiling: { style: "plain", color: "#fcfbf8", glow: false, spots: true },
      light: { tone: "warm", fixture: "pendant" },
      curtain: { style: "blinds", color: "#efe9dc" },
      accent: "#8c9279",
      furniture: [],
      kitchen: {
        layout: "auto", island: true, tall: false, front: "shaker", handle: "knob", metal: "#b8935a", upper: "mixed", to_ceiling: false,
        lower_finish: { material: "matte", color: "#8f9c85" },
        upper_finish: { material: "matte", color: "#8f9c85" },
        tall_finish: { material: "oak", color: "#c49f72" },
        counter: { material: "quartz", color: "#f1efe9" },
        splash: { material: "tile", color: "#f4f2ed" },
        glow: true, hood: "box", appliance: "steel",
      },
    },
  },
  {
    id: "white-minimal",
    name: "White & grey stone",
    room: "kitchen",
    design: {
      summary: "Glossy white with no handles, grey stone worktop and hidden light.",
      references: [],
      wall: { material: "paint", color: "#f3f2ef" },
      feature: { place: "none", style: "plain", material: "paint", color: "#f3f2ef", centre: null, glow: false },
      floor: { material: "vitrified", color: "#d6d4d0" },
      ceiling: { style: "plain", color: "#fcfbf8", glow: false, spots: true },
      light: { tone: "neutral", fixture: "none" },
      curtain: { style: "blinds", color: "#f2f1ee" },
      accent: "#8f9092",
      furniture: [],
      kitchen: {
        layout: "auto", island: false, tall: true, front: "flat", handle: "none", metal: "#a7a9ab", upper: "cabinets", to_ceiling: true,
        lower_finish: { material: "gloss", color: "#f4f3f0" },
        upper_finish: { material: "gloss", color: "#f4f3f0" },
        tall_finish: { material: "gloss", color: "#c9c7c3" },
        counter: { material: "granite", color: "#8d8b88" },
        splash: { material: "quartz", color: "#dedcd8" },
        glow: true, hood: "chimney", appliance: "steel",
      },
    },
  },
  {
    id: "charcoal-brass",
    name: "Charcoal & brass",
    room: "kitchen",
    design: {
      summary: "Fluted charcoal units, black marble with veins and brass details under warm light.",
      references: [],
      wall: { material: "paint", color: "#d9d3c9" },
      feature: { place: "none", style: "plain", material: "paint", color: "#d9d3c9", centre: null, glow: false },
      floor: { material: "marble_white", color: "#dedad3" },
      ceiling: { style: "cove", color: "#fcfbf8", glow: true, spots: true },
      light: { tone: "warm", fixture: "pendant" },
      curtain: { style: "slats", color: "#5a4433" },
      accent: "#b5853f",
      furniture: [],
      kitchen: {
        layout: "auto", island: true, tall: true, front: "fluted", handle: "edge", metal: "#b58a4a", upper: "mixed", to_ceiling: true,
        lower_finish: { material: "matte", color: "#3a3c3e" },
        upper_finish: { material: "walnut", color: "#6b452b" },
        tall_finish: { material: "matte", color: "#3a3c3e" },
        counter: { material: "marble_black", color: "#38383b" },
        splash: { material: "marble_black", color: "#38383b" },
        glow: true, hood: "box", appliance: "black",
      },
    },
  },
  {
    id: "walnut-marble",
    name: "Walnut & marble",
    room: "living",
    design: {
      summary: "A whole television wall: walnut ribs above, lit white marble, glowing shelves on both sides and a long hung unit.",
      references: [],
      wall: { material: "paint", color: "#efe6da" },
      feature: { place: "none", style: "plain", material: "paint", color: "#efe6da", centre: null, glow: false },
      floor: { material: "marble_beige", color: "#eadfce" },
      ceiling: { style: "cove", color: "#fbf8f2", glow: true, spots: true },
      light: { tone: "warm", fixture: "none" },
      curtain: { style: "layered", color: "#d6c6b0" },
      accent: "#8f5a36",
      furniture: [
        it("sofa-3", "modern", "linen", "#e6ddcf"),
        it("armchair", "soft", "boucle", "#d9cdbb"),
        it("coffee-table", "round", "marble_white", "#eeebe6"),
        it("tv-unit", "wall", "walnut", "#8a5a38", 1, "#f1ede6"),
        it("rug", "border", "rug", "#d8cdbb"),
        it("potted-plant", "leafy", "paint", "#ece8e0"),
        it("wall-art", "abstract", "paint", "#a5673f"),
      ],
    },
  },
  {
    id: "white-walnut",
    name: "White & walnut",
    room: "bedroom",
    design: {
      summary: "Glossy white wardrobe on a walnut base with gold handles, lit dressing niche, cane bed and moulded wall.",
      references: [],
      wall: { material: "paint", color: "#efecea" },
      feature: { place: "bed", style: "moulding", material: "paint", color: "#e9e9ea", centre: null, glow: false },
      floor: { material: "marble_white", color: "#ebe7e1" },
      ceiling: { style: "plain", color: "#fdfcfa", glow: false, spots: true },
      light: { tone: "neutral", fixture: "none" },
      curtain: { style: "drapes", color: "#c4a898" },
      accent: "#8d8882",
      furniture: [
        it("bed-king", "cane", "walnut", "#7a4a2f", 1, "#a7a29c"),
        it("wardrobe", "gloss", "walnut", "#7a4a2f", 1, "#f4f2f0"),
        it("dresser", "niche", "walnut", "#7a4a2f", 1, "#f4f2f0"),
        it("bookshelf", "lit", "walnut", "#7a4a2f"),
        it("wall-light", "wave", "metal", "#d0a03c", 2),
        it("wall-art", "leaf", "paint", "#6f9a6c"),
        it("rug", "arc", "rug", "#b3b0ac"),
        it("pouf", "drum", "linen", "#ddd8d0"),
        it("ceiling-fan", "blades", "oak", "#b98c5a"),
      ],
    },
  },
  {
    id: "palm-beige",
    name: "Palm & beige",
    room: "bedroom",
    design: {
      summary: "Palm mural in a lit walnut frame, panelled beige headboard, full-height beige wardrobe with copper handles.",
      references: [],
      wall: { material: "paint", color: "#ebe5dd" },
      feature: { place: "bed", style: "mural", material: "wallpaper", color: "#e6ddcf", centre: null, glow: true },
      floor: { material: "marble_beige", color: "#c9b8a2" },
      ceiling: { style: "round", color: "#fbf9f5", glow: true, spots: true },
      light: { tone: "neutral", fixture: "none" },
      curtain: { style: "slats", color: "#8a5230" },
      accent: "#6b6663",
      furniture: [
        it("bed-queen", "panelled", "walnut", "#54382a", 1, "#c9bca8"),
        it("wardrobe", "flush", "walnut", "#54382a", 1, "#c8b8a2"),
        it("dresser", "desk", "walnut", "#5f4030", 1, "#c8bfb4"),
        it("wall-light", "line", "metal", "#a98445", 2),
        it("wall-art", "abstract", "paint", "#c98a4c"),
        it("ceiling-fan", "blades", "walnut", "#54382a"),
      ],
    },
  },
  {
    id: "lit-curve",
    name: "Lit curves",
    room: "bedroom",
    design: {
      summary: "Cream wardrobe with ribbed walnut corners behind a curved line of light, and a lit mirror beside it.",
      references: [],
      wall: { material: "paint", color: "#e4dedb" },
      feature: { place: "bed", style: "panels", material: "linen", color: "#d8cbbd", centre: null, glow: false },
      floor: { material: "marble_beige", color: "#cfc7bf" },
      ceiling: { style: "plain", color: "#faf7f4", glow: false, spots: true },
      light: { tone: "warm", fixture: "none" },
      curtain: { style: "layered", color: "#8b7d74" },
      accent: "#c58f8c",
      furniture: [
        it("bed-queen", "upholstered", "walnut", "#5a3b2a", 1, "#8e8078"),
        it("wardrobe", "curve", "walnut", "#5a3b2a", 1, "#e3d6ca"),
        it("dresser", "niche", "walnut", "#5a3b2a", 1, "#e3d6ca"),
        it("nightstand", "floating", "walnut", "#5a3b2a", 2, "#e3d6ca"),
        it("rug", "plain", "rug", "#cdb99f"),
        it("potted-plant", "leafy", "paint", "#e8e4dc"),
      ],
    },
  },
  {
    id: "white-brick",
    name: "White brick entry",
    room: "entry",
    design: {
      summary: "Glazed white brick tiles, grey louvred shoe cabinet with an oak top, cushioned bench and warm wall lights.",
      references: [],
      wall: { material: "tile", color: "#efede8" },
      feature: { place: "none", style: "plain", material: "paint", color: "#efede8", centre: null, glow: false },
      floor: { material: "marble_beige", color: "#e2d3bd" },
      ceiling: { style: "plain", color: "#fbf8f2", glow: false, spots: true },
      light: { tone: "warm", fixture: "none" },
      curtain: { style: "slats", color: "#8a5230" },
      accent: "#8f8a83",
      furniture: [
        it("shoe-rack", "louvre", "oak", "#b98550", 1, "#a3a09a"),
        it("storage-bench", "cushioned", "weave", "#8f8a83", 1, "#a3a09a"),
        it("wall-light", "line", "metal", "#3a3836", 2),
        it("wall-art", "abstract", "paint", "#3a3836"),
      ],
    },
  },
  {
    id: "stone-arch",
    name: "Stone niche & walnut",
    room: "living",
    design: {
      summary: "White walls, a round-cornered niche in glossy stone, a long walnut unit with rounded ends, glass globes and a tall palm.",
      references: [],
      wall: { material: "paint", color: "#f1efec" },
      feature: { place: "tv", style: "arch", material: "stone_sheet", color: "#bdb0a6", centre: null, glow: false },
      floor: { material: "vitrified", color: "#cfcecb" },
      ceiling: { style: "plain", color: "#fcfbfa", glow: false, spots: true },
      light: { tone: "neutral", fixture: "globes" },
      curtain: { style: "sheer", color: "#f3f1ed" },
      accent: "#735036",
      furniture: [
        it("sofa-3", "modern", "linen", "#d9d5cf"),
        it("armchair", "soft", "boucle", "#bdb0a6"),
        it("coffee-table", "round", "walnut", "#735036"),
        it("tv-unit", "capsule", "walnut", "#735036", 1, "#f1ede5"),
        it("rug", "worn", "rug", "#b9b7b5"),
        it("potted-plant", "palm", "paint", "#8f9092"),
        it("wall-art", "abstract", "paint", "#8f7c70"),
      ],
    },
  },
  {
    id: "warm-modern",
    name: "Warm modern",
    room: "living",
    design: {
      summary: "Walnut panelling, a white marble slab behind the TV and a cream sofa under warm cove light.",
      references: [],
      wall: { material: "paint", color: "#e9e1d4" },
      feature: { place: "tv", style: "fluted", material: "walnut", color: "#8a6446", centre: { material: "marble_white", color: "#e9e6e1" }, glow: true },
      floor: { material: "marble_beige", color: "#e6dccd" },
      ceiling: { style: "cove", color: "#faf8f3", glow: true, spots: true },
      light: { tone: "warm", fixture: "none" },
      curtain: { style: "layered", color: "#cdbda6" },
      accent: "#a5673f",
      furniture: [
        it("sofa-3", "modern", "linen", "#e4dccf"),
        it("armchair", "soft", "boucle", "#d9cdbb"),
        it("coffee-table", "round", "marble_white", "#ece9e4"),
        it("tv-unit", "floating", "walnut", "#7c573b"),
        it("rug", "border", "rug", "#d8cdbb"),
        it("floor-lamp", "shade", "metal", "#a98a55"),
        it("potted-plant", "leafy", "paint", "#e8e4dc"),
        it("wall-art", "abstract", "paint", "#b9875f"),
      ],
    },
  },
  {
    id: "japandi",
    name: "Japandi",
    room: "living",
    design: {
      summary: "Light oak, off-white walls, soft bouclé and plenty of calm space.",
      references: [],
      wall: { material: "texture_paint", color: "#ebe5da" },
      feature: { place: "tv", style: "panels", material: "oak", color: "#c9a77c", centre: null, glow: false },
      floor: { material: "planks", color: "#c2a27c" },
      ceiling: { style: "plain", color: "#faf8f4", glow: false, spots: true },
      light: { tone: "neutral", fixture: "pendant" },
      curtain: { style: "sheer", color: "#f1ece2" },
      accent: "#8c9279",
      furniture: [
        it("sofa-3", "soft", "boucle", "#ece6da"),
        it("armchair", "soft", "linen", "#a9a48f"),
        it("coffee-table", "round", "oak", "#c49f72"),
        it("tv-unit", "floating", "oak", "#c49f72"),
        it("rug", "plain", "rug", "#e4dccd"),
        it("potted-plant", "leafy", "paint", "#4b4a47"),
        it("wall-art", "abstract", "paint", "#8c9279"),
      ],
    },
  },
  {
    id: "classic",
    name: "Classic",
    room: "living",
    design: {
      summary: "Moulded wall frames, a chandelier, herringbone floor and a deep green velvet sofa.",
      references: [],
      wall: { material: "paint", color: "#e7e3d9" },
      feature: { place: "sofa", style: "moulding", material: "paint", color: "#dcd6c8", centre: null, glow: false },
      floor: { material: "herringbone", color: "#a27c55" },
      ceiling: { style: "tray", color: "#fbf9f5", glow: true, spots: false },
      light: { tone: "warm", fixture: "chandelier" },
      curtain: { style: "drapes", color: "#8a7a62" },
      accent: "#c6a25c",
      furniture: [
        it("sofa-3", "classic", "velvet", "#31513f"),
        it("armchair", "classic", "velvet", "#c9b48c"),
        it("coffee-table", "rectangle", "walnut", "#6b452b"),
        it("side-table", "round", "marble_white", "#ebe8e2"),
        it("tv-unit", "standing", "walnut", "#6b452b"),
        it("rug", "border", "rug", "#cdb98f"),
        it("floor-lamp", "shade", "metal", "#b8935a"),
        it("wall-art", "abstract", "paint", "#31513f"),
      ],
    },
  },
  {
    id: "dark-luxury",
    name: "Dark luxury",
    room: "living",
    design: {
      summary: "Black marble and dark fluted wood with hidden warm light, a grey leather sofa and brass.",
      references: [],
      wall: { material: "paint", color: "#8d867d" },
      feature: { place: "tv", style: "fluted", material: "walnut", color: "#4a3426", centre: { material: "marble_black", color: "#3a3a3c" }, glow: true },
      floor: { material: "marble_white", color: "#dedbd6" },
      ceiling: { style: "cove", color: "#f4f1eb", glow: true, spots: true },
      light: { tone: "warm", fixture: "none" },
      curtain: { style: "layered", color: "#5f5a54" },
      accent: "#b5853f",
      furniture: [
        it("sofa-l", "modern", "leather", "#6d6a67"),
        it("coffee-table", "rectangle", "marble_black", "#38383a"),
        it("tv-unit", "floating", "walnut", "#3f2d21"),
        it("rug", "plain", "rug", "#a39c92"),
        it("floor-lamp", "shade", "metal", "#b8935a"),
        it("potted-plant", "leafy", "paint", "#2c2c2d"),
      ],
    },
  },
];

/** Only combinations the 3D library can draw; each kind of piece once. */
export function tidyDesign(d: RoomDesign): RoomDesign {
  const seen = new Set<string>();
  const furniture = d.furniture.flatMap((f) => {
    const info = DESIGN_ITEMS[f.item];
    const kind = family(f.item);
    if (!info || seen.has(kind)) return [];
    seen.add(kind);
    return [
      {
        ...f,
        count: Math.min(info.max, Math.max(1, Math.round(f.count || 1))),
        style: f.style in info.styles ? f.style : Object.keys(info.styles)[0],
        material: info.materials.includes(f.material) ? f.material : info.materials[0],
      },
    ];
  });
  // a feature wall needs the furniture it stands behind
  const at = d.feature.place;
  const wall = furniture.some((f) => f.item === "tv-unit" && f.style === "wall");
  const stands = (at === "tv" && seen.has("tv-unit") && !wall) || (at === "bed" && seen.has("bed")) || (at === "sofa" && seen.has("sofa"));
  const k = d.kitchen;
  const known = <T extends string>(v: T, list: Record<string, string>, other: T) => (v in list ? v : other);
  const finish = (x: DesignFinish, list: Record<string, string>) => ({ ...x, material: known(x.material, list, Object.keys(list)[0]) });
  const kitchen: KitchenDesign | null = k
    ? {
        ...k,
        layout: known(k.layout, KITCHEN_OPTIONS.layout, "auto"),
        front: known(k.front, KITCHEN_OPTIONS.front, "flat"),
        handle: known(k.handle, KITCHEN_OPTIONS.handle, "none"),
        upper: known(k.upper, KITCHEN_OPTIONS.upper, "cabinets"),
        hood: known(k.hood, KITCHEN_OPTIONS.hood, "chimney"),
        appliance: known(k.appliance, KITCHEN_OPTIONS.appliance, "steel"),
        lower_finish: finish(k.lower_finish, SHUTTER_MATERIALS),
        upper_finish: finish(k.upper_finish, SHUTTER_MATERIALS),
        loft_finish: k.loft_finish ? finish(k.loft_finish, SHUTTER_MATERIALS) : null,
        tall_finish: finish(k.tall_finish, SHUTTER_MATERIALS),
        counter: finish(k.counter, COUNTER_MATERIALS),
        splash: finish(k.splash, SPLASH_MATERIALS),
      }
    : null;
  const storage = (d.storage ?? []).slice(0, 6).flatMap((s) => {
    if (kitchen || !(s.place in STORAGE_OPTIONS.place) || (s.place !== "wall" && !(s.place === "bed" ? seen.has("bed") : seen.has(s.place === "tv" ? "tv-unit" : "sofa")))) return [];
    return [{ ...s, side: known(s.side, STORAGE_OPTIONS.side, "left"), style: known(s.style, STORAGE_OPTIONS.style, "open"), size: known(s.size, STORAGE_OPTIONS.size, "small"), material: HARD.includes(s.material) ? s.material : "walnut" }];
  });
  return { ...d, ...(d.custom ? { custom: tidyCustom(d.custom) } : {}), ...(d.moves ? { moves: tidyMoves(d.moves) } : {}), ...(storage.length || d.storage ? { storage } : {}), ...(kitchen ? { kitchen } : {}), furniture, feature: stands ? d.feature : { ...d.feature, place: "none" } };
}

/** How far each covering stands out from the wall (drawn by room-surfaces.ts). */
const COVER: Record<string, number> = { plain: 0.009, moulding: 0.03, fluted: 0.036, panels: 0.034, mural: 0.012, arch: 0.008 };

/** Rooms a design can be made for. */
export const canDesign = (kind: string) => groupOf(kind) !== null;

export const designOf = (plan: FloorPlan, roomId: string) => plan.designs?.find((d) => d.room_id === roomId);

const mark = (roomId: string) => `design-${roomId}-`;

/** The plan without this room's design; the furniture it brought goes too. */
export function removeDesign(plan: FloorPlan, roomId: string): FloorPlan {
  return {
    ...plan,
    designs: (plan.designs ?? []).filter((d) => d.room_id !== roomId),
    // furniture the user placed stays, back in its own look
    objects: (plan.objects ?? []).filter((o) => !o.id.startsWith(mark(roomId))).map((o) => (o.style?.startsWith("design:") && inRoom(plan, roomId, o) ? { ...o, material: null, style: null, color: null, second: null } : o)),
  };
}

const inRoom = (plan: FloorPlan, roomId: string, p: { x: number; y: number }) => {
  const r = plan.rooms.find((x) => x.id === roomId);
  return !!r && r.polygon.length >= 3 && pointInPolygon(p, r.polygon);
};

const family = (item: string) => (item.startsWith("sofa") ? "sofa" : item.startsWith("bed-") ? "bed" : item);

/**
 * The plan with this design in its room. Furniture the user already placed
 * stays where it is and takes the new look; the rest is arranged with doors,
 * windows and walking space kept clear. `clear` is the height below the slab.
 */
export function applyDesign(plan: FloorPlan, design: RoomDesign, clear = 2.7): { plan: FloorPlan; left: string[]; tight: string[] } {
  const room = plan.rooms.find((r) => r.id === design.room_id);
  if (!room) return { plan, left: [], tight: [] };
  const base = removeDesign(plan, room.id);
  const todo = design.furniture.flatMap((f) => Array.from({ length: Math.min(f.count, DESIGN_ITEMS[f.item]?.max ?? 1) }, () => f));
  const kitchen = room.kind === "kitchen" ? (design.kitchen ?? KITCHEN_DEFAULT) : null;
  const job: StorageJob & CustomJob = { moves: design.moves ?? [], custom: design.custom ?? [], ...(design.feature.place !== "none" ? { cover: { kind: design.feature.place === "tv" ? "tv-unit" : design.feature.place, depth: design.feature.centre && design.feature.style !== "arch" ? 0.063 : (COVER[design.feature.style] ?? 0.035) } } : {}), list: design.storage ?? [], niche: design.feature.style === "arch" && design.feature.place === "tv", missed: [], tight: [] };
  const objects = base.objects!.map((o) => {
    if (!pointInPolygon(o, room.polygon)) return o;
    if (kitchen && KITCHEN_ITEMS.has(o.item)) return { ...o, color: kitchen.lower_finish.color, material: kitchen.lower_finish.material, style: "design:kitchen" };
    const k = todo.findIndex((f) => family(f.item) === family(o.item));
    if (k < 0) return o;
    const [f] = todo.splice(k, 1);
    return { ...o, color: f.color, material: f.material, style: `design:${f.style}`, second: f.second ?? null };
  });
  const added = arrangeDesign({ ...base, objects }, room, todo, design.ceiling.style === "plain" ? clear : clear - 0.17, kitchen, job).map((o, i) => ({ ...o, id: `${mark(room.id)}${i}` }));
  const got = [...added];
  const left = todo
    .filter((f) => {
      const k = got.findIndex((o) => family(o.item) === family(f.item));
      if (k < 0) return true;
      got.splice(k, 1);
      return false;
    })
    .map((f) => DESIGN_ITEMS[f.item]?.name ?? f.item);
  if (kitchen) left.push(...missingUnits(kitchen, [...objects.filter((o) => pointInPolygon(o, room.polygon)), ...added]));
  // asked for by name, it is named once
  left.push(...new Set(job.missed));
  return { plan: { ...base, objects: [...objects, ...added], designs: [...base.designs!, design] }, left, tight: job.tight };
}

export const styleOf = (style: string | null | undefined) => (style?.startsWith("design:") ? style.slice(7) : null);
