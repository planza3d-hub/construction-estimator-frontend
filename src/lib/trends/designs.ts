// The designs of the trends page. Each is a recipe the 3D engine builds, so it
// can be walked through, recoloured, put into a customer's own room.
// They are our own: magazines are read for what is in fashion, never copied.
import type { DesignFinish, DesignItem, KitchenDesign } from "@/lib/types";
import { floatingMandir, marbleMandir, openShower, quietCorner, teakMandir, tub, washStand } from "./pieces";
import type { FrontTrend, Place, Recipe, RoomTrend, TrendDesign } from "./types";

type Fin = [material: string, color: string];
const fin = ([material, color]: Fin): DesignFinish => ({ material, color });
const it = (item: string, style: string, material: string, color: string, count = 1, second?: string): DesignItem => ({ item, style, material, color, count, ...(second ? { second } : {}) });

interface Short extends Partial<Omit<Recipe, "wall" | "floor" | "kitchen">> {
  wall: Fin;
  floor: Fin;
  kitchen?: Kitchen;
}
interface Kitchen extends Partial<Omit<KitchenDesign, "lower_finish" | "upper_finish" | "tall_finish" | "counter" | "splash">> {
  lower: Fin;
  upperIn?: Fin;
  tallIn?: Fin;
  top: Fin;
  back?: Fin;
}

const kitchen = ({ lower, upperIn, tallIn, top, back, ...k }: Kitchen): KitchenDesign => ({
  layout: "l", island: true, tall: true, front: "flat", handle: "none", metal: "#8c7352", upper: "cabinets", to_ceiling: true, glow: true, hood: "hidden", appliance: "black",
  ...k,
  lower_finish: fin(lower), upper_finish: fin(upperIn ?? lower), tall_finish: fin(tallIn ?? lower), counter: fin(top), splash: fin(back ?? top),
});

const recipe = (summary: string, { wall, floor, kitchen: k, ...d }: Short): Recipe => ({
  summary,
  references: [],
  wall: fin(wall),
  feature: { place: "none", style: "plain", material: wall[0], color: wall[1], centre: null, glow: false },
  floor: fin(floor),
  ceiling: { style: "plain", color: "#fcfbf8", glow: false, spots: true },
  light: { tone: "warm", fixture: "none" },
  curtain: { style: "sheer", color: "#f1ece2" },
  accent: "#a5673f",
  furniture: [],
  ...d,
  ...(k ? { kitchen: kitchen(k) } : {}),
});

const COVE = { style: "cove", color: "#fbf8f2", glow: true, spots: true } as const;
const TRAY = { style: "tray", color: "#fbf9f5", glow: true, spots: true } as const;
const BRASS = "#b8935a";

type Row = Omit<RoomTrend, "recipe"> & { recipe: Short };
const room = (r: Row): RoomTrend => ({ ...r, recipe: recipe(r.about, r.recipe) });

const KITCHENS: RoomTrend[] = [
  {
    id: "milano-walnut", country: "IT", name: "Milano walnut", kind: "kitchen",
    about: "Handleless walnut that reads as furniture, one marble from island to wall, and light you never see the source of.",
    tags: ["kitchen", "IT", "walnut", "marble", "island", "glow", "minimal", "brass"],
    recipe: { wall: ["paint", "#efe8dd"], floor: ["marble_beige", "#e6dccd"], ceiling: COVE, light: { tone: "warm", fixture: "pendant" }, kitchen: { lower: ["walnut", "#7b5438"], upperIn: ["gloss", "#ece4d6"], tallIn: ["walnut", "#7b5438"], top: ["marble_white", "#ece9e4"], upper: "glass" } },
  },
  {
    id: "cotswold-sage", country: "GB", name: "Cotswold sage", kind: "kitchen",
    about: "Framed cabinets in grey sage with brass knobs, hand-glazed tiles and open oak shelves.",
    tags: ["kitchen", "GB", "sage", "brass", "tile", "oak", "classic", "panel"],
    recipe: { wall: ["paint", "#f3efe6"], floor: ["planks", "#c2a27c"], light: { tone: "warm", fixture: "pendant" }, curtain: { style: "blinds", color: "#efe9dc" }, accent: "#8c9279", kitchen: { front: "shaker", handle: "knob", metal: BRASS, upper: "mixed", to_ceiling: false, tall: false, hood: "box", appliance: "steel", lower: ["matte", "#8f9c85"], tallIn: ["oak", "#c49f72"], top: ["quartz", "#f1efe9"], back: ["tile", "#f4f2ed"] } },
  },
  {
    id: "kyoto-ash", country: "JP", name: "Kyoto oak", kind: "kitchen",
    about: "Pale oak in flat, quiet planes with nothing on the wall but plaster and a single shelf of light.",
    tags: ["kitchen", "JP", "oak", "japandi", "minimal", "limewash", "cream", "island"],
    recipe: { wall: ["texture_paint", "#ebe5da"], floor: ["planks", "#cfb38c"], light: { tone: "warm", fixture: "globes" }, curtain: { style: "blinds", color: "#efe7d8" }, accent: "#8c9279", kitchen: { upper: "shelves", to_ceiling: false, lower: ["oak", "#cba97b"], top: ["quartz", "#e6e1d7"], back: ["paint", "#e9e2d5"], metal: "#3a3836", hood: "box" } },
  },
  {
    id: "monsoon-teak", country: "IN", name: "Monsoon teak", kind: "kitchen",
    about: "Olive base units under warm teak, a black granite top that forgives turmeric, and brass that ages well.",
    tags: ["kitchen", "IN", "olive", "teak", "stone", "brass", "glow"],
    recipe: { wall: ["paint", "#f1ead9"], floor: ["vitrified", "#d9d2c4"], light: { tone: "warm", fixture: "pendant" }, curtain: { style: "blinds", color: "#efe6d2" }, accent: "#c98a4c", kitchen: { handle: "bar", metal: BRASS, upper: "cabinets", hood: "chimney", lower: ["matte", "#6f7650"], upperIn: ["teak", "#9a6238"], tallIn: ["teak", "#9a6238"], top: ["granite", "#3a3a3a"], back: ["tile", "#efe8d6"] } },
  },
  {
    id: "bistro-burgundy", country: "FR", name: "Bistro burgundy", kind: "kitchen",
    about: "Wine-red framed cabinets, warm marble and aged brass: a Paris bistro at home.",
    tags: ["kitchen", "FR", "burgundy", "marble", "brass", "classic", "island"],
    recipe: { wall: ["paint", "#eee4d8"], floor: ["herringbone", "#a27c55"], ceiling: TRAY, light: { tone: "warm", fixture: "globes" }, curtain: { style: "sheer", color: "#f3ece1" }, accent: "#b8935a", kitchen: { front: "shaker", handle: "knob", metal: BRASS, upper: "glass", hood: "box", lower: ["matte", "#5f2430"], upperIn: ["matte", "#5f2430"], top: ["marble_beige", "#e9dcc9"], back: ["marble_beige", "#e9dcc9"] } },
  },
  {
    id: "malibu-aqua", country: "US", name: "Malibu aqua", kind: "kitchen",
    about: "Flat aqua fronts against white oak and pale stone, bright as a morning by the sea.",
    tags: ["kitchen", "US", "aqua", "oak", "island", "midcentury", "plants"],
    recipe: { wall: ["paint", "#f6f3ec"], floor: ["planks", "#d3b88f"], light: { tone: "neutral", fixture: "globes" }, curtain: { style: "sheer", color: "#f6f3ec" }, accent: "#e0b35c", kitchen: { handle: "edge", metal: "#c2a067", upper: "mixed", to_ceiling: false, hood: "box", appliance: "white", lower: ["matte", "#86bfc2"], upperIn: ["oak", "#cfae80"], tallIn: ["oak", "#cfae80"], top: ["quartz", "#f3f1ec"], back: ["tile", "#f1f1ec"] } },
  },
  {
    id: "dubai-noir", country: "AE", name: "Dubai noir", kind: "kitchen",
    about: "Fluted charcoal, black marble with gold veins and brass edges under a glowing ceiling.",
    tags: ["kitchen", "AE", "black", "marble", "fluted", "brass", "glow", "island"],
    recipe: { wall: ["paint", "#cfc8bd"], floor: ["marble_white", "#dedad3"], ceiling: COVE, light: { tone: "warm", fixture: "pendant" }, curtain: { style: "slats", color: "#5a4433" }, accent: "#b5853f", kitchen: { front: "fluted", handle: "edge", metal: "#b58a4a", upper: "mixed", lower: ["matte", "#3a3c3e"], upperIn: ["walnut", "#6b452b"], tallIn: ["matte", "#3a3c3e"], top: ["marble_black", "#38383b"] } },
  },
  {
    id: "oaxaca-clay", country: "MX", name: "Oaxaca clay", kind: "kitchen",
    about: "Terracotta fronts, travertine tops and creamy glazed tiles that catch the sun.",
    tags: ["kitchen", "MX", "terracotta", "travertine", "tile", "cream", "curves"],
    recipe: { wall: ["texture_paint", "#efdfc8"], floor: ["travertine", "#d3bd9b"], light: { tone: "warm", fixture: "pendant" }, curtain: { style: "slats", color: "#8a5230" }, accent: "#2f6f73", kitchen: { handle: "knob", metal: "#7c4a2d", upper: "shelves", to_ceiling: false, hood: "box", lower: ["matte", "#b4623f"], tallIn: ["teak", "#8f5b33"], top: ["travertine", "#dccbae"], back: ["tile", "#f0e4cd"] } },
  },
  {
    id: "brera-rib", country: "IT", name: "Brera ribs", kind: "kitchen",
    about: "Finely ribbed clay-white fronts, a travertine top and tall units in smoked walnut.",
    tags: ["kitchen", "IT", "fluted", "travertine", "walnut", "cream", "island", "glow"],
    recipe: { wall: ["texture_paint", "#e7dccb"], floor: ["travertine", "#d6c6aa"], ceiling: COVE, light: { tone: "warm", fixture: "pendant" }, kitchen: { front: "fluted", metal: "#8c7352", upper: "shelves", lower: ["matte", "#dfd3c0"], tallIn: ["walnut", "#5f402c"], top: ["travertine", "#dccbae"] } },
  },
  {
    id: "torino-graphite", country: "IT", name: "Torino graphite", kind: "kitchen",
    about: "Graphite fronts without a handle in sight, one warm oak wall and a white stone island.",
    tags: ["kitchen", "IT", "black", "oak", "minimal", "island", "industrial"],
    recipe: { wall: ["paint", "#e4e0d9"], floor: ["microcement", "#bdb6ab"], light: { tone: "neutral", fixture: "globes" }, curtain: { style: "blinds", color: "#d9d3c8" }, kitchen: { metal: "#2f3133", upper: "none", hood: "box", lower: ["matte", "#47494b"], tallIn: ["oak", "#c19b6d"], top: ["quartz", "#efede8"], back: ["quartz", "#efede8"] } },
  },
  {
    id: "como-pearl", country: "IT", name: "Como pearl", kind: "kitchen",
    about: "High-gloss pearl that throws the light around, held by black marble and thin bronze lines.",
    tags: ["kitchen", "IT", "cream", "marble", "brass", "glow", "island"],
    recipe: { wall: ["paint", "#ece5da"], floor: ["marble_beige", "#e3d8c7"], ceiling: { style: "panel", color: "#fcfbf8", glow: true, spots: true }, light: { tone: "warm", fixture: "pendant" }, kitchen: { handle: "edge", metal: "#8a6a45", upper: "glass", lower: ["gloss", "#eee8dd"], upperIn: ["gloss", "#eee8dd"], tallIn: ["gloss", "#d9cdbb"], top: ["marble_black", "#38383b"] } },
  },
].map((r) => room(r as Row));

const LIVING: RoomTrend[] = [
  {
    id: "monolith", country: "IT", name: "Marble monolith", kind: "tv",
    about: "A single slab of white marble behind the screen, held between walnut flutes and a line of light.",
    tags: ["tv", "IT", "marble", "walnut", "fluted", "glow", "minimal"],
    recipe: { wall: ["paint", "#e9e1d4"], floor: ["marble_beige", "#e6dccd"], ceiling: COVE, feature: { place: "tv", style: "fluted", material: "walnut", color: "#7b5438", centre: fin(["marble_white", "#e9e6e1"]), glow: true }, curtain: { style: "layered", color: "#cdbda6" }, furniture: [it("sofa-3", "modern", "linen", "#e4dccf"), it("armchair", "soft", "boucle", "#d9cdbb"), it("coffee-table", "round", "marble_white", "#ece9e4"), it("tv-unit", "floating", "walnut", "#6b452b"), it("rug", "border", "rug", "#d8cdbb"), it("floor-lamp", "shade", "metal", "#a98a55"), it("potted-plant", "leafy", "paint", "#e8e4dc"), it("wall-art", "abstract", "paint", "#b9875f")] },
  },
  {
    id: "bombay-media", country: "IN", name: "Bombay media wall", kind: "tv",
    about: "The whole wall works: teak ribs, lit shelves for brass and books, and a hung unit that hides every wire.",
    tags: ["tv", "IN", "teak", "brass", "glow", "panel", "fluted"],
    recipe: { wall: ["paint", "#f0e8da"], floor: ["marble_beige", "#eadfce"], ceiling: COVE, curtain: { style: "layered", color: "#c9b48c" }, accent: "#b4583a", furniture: [it("sofa-3", "modern", "weave", "#d9cbb2"), it("armchair", "soft", "velvet", "#6f7650"), it("coffee-table", "rectangle", "teak", "#8a5630"), it("tv-unit", "wall", "teak", "#935a33", 1, "#f3eee4"), it("rug", "worn", "rug", "#c9a48a"), it("potted-plant", "palm", "paint", "#b98a4f"), it("wall-art", "leaf", "paint", "#6f7650"), it("ceiling-fan", "blades", "teak", "#8a5630")] },
  },
  {
    id: "quiet-oak", country: "JP", name: "Quiet oak", kind: "tv",
    about: "Low oak, off-white plaster and soft wool, with more empty space than furniture.",
    tags: ["tv", "JP", "oak", "japandi", "minimal", "boucle", "limewash", "cream"],
    recipe: { wall: ["texture_paint", "#ebe5da"], floor: ["planks", "#c9a97f"], light: { tone: "neutral", fixture: "globes" }, feature: { place: "tv", style: "panels", material: "oak", color: "#cdab7e", centre: null, glow: false }, accent: "#8c9279", furniture: [it("sofa-3", "soft", "boucle", "#ece6da"), it("armchair", "soft", "linen", "#a9a48f"), it("coffee-table", "round", "oak", "#c49f72"), it("tv-unit", "floating", "oak", "#c49f72"), it("rug", "plain", "rug", "#e4dccd"), it("potted-plant", "leafy", "paint", "#4b4a47"), it("wall-art", "abstract", "paint", "#8c9279")] },
  },
  {
    id: "hygge-butter", country: "DK", name: "Butter & bouclé", kind: "tv",
    about: "Rounded wool sofas, pale oak and butter yellow for long, dark evenings.",
    tags: ["tv", "DK", "butter", "boucle", "oak", "curves", "plants", "cane"],
    recipe: { wall: ["paint", "#f3e7bf"], floor: ["planks", "#d8bd94"], light: { tone: "warm", fixture: "globes" }, curtain: { style: "sheer", color: "#fbf6e6" }, accent: "#d79a3c", feature: { place: "tv", style: "arch", material: "texture_paint", color: "#fbf5e4", centre: null, glow: false }, furniture: [it("sofa-3", "soft", "boucle", "#f3eee2"), it("armchair", "soft", "boucle", "#d9b24a"), it("coffee-table", "round", "oak", "#cfae80"), it("tv-unit", "capsule", "oak", "#cfae80", 1, "#f6f0e2"), it("rug", "arc", "rug", "#e2cf9a"), it("potted-plant", "leafy", "paint", "#e8e4dc"), it("floor-lamp", "shade", "metal", "#c2a067"), it("pouf", "drum", "boucle", "#8fa7ad")] },
  },
  {
    id: "medina-arch", country: "MA", name: "Medina arch", kind: "tv",
    about: "Clay limewash, a deep arched niche and low seats around a worn rug.",
    tags: ["tv", "MA", "terracotta", "limewash", "curves", "brass", "tile"],
    recipe: { wall: ["texture_paint", "#d9a684"], floor: ["travertine", "#d6c1a0"], light: { tone: "warm", fixture: "pendant" }, curtain: { style: "drapes", color: "#f0e2cc" }, accent: "#2f6f73", feature: { place: "tv", style: "arch", material: "texture_paint", color: "#b9694a", centre: null, glow: true }, furniture: [it("sofa-3", "soft", "linen", "#f0e6d4"), it("armchair", "soft", "leather", "#9a5a34"), it("coffee-table", "round", "travertine", "#d9c8ad"), it("tv-unit", "capsule", "walnut", "#6b4229", 1, "#f0e2cc"), it("rug", "worn", "rug", "#b4583a"), it("pouf", "drum", "leather", "#b9714a", 2), it("potted-plant", "palm", "paint", "#b9694a"), it("floor-lamp", "shade", "metal", "#b8935a")] },
  },
  {
    id: "paulista", country: "BR", name: "Paulista concrete", kind: "tv",
    about: "Stone-grey walls, tropical wood and leather, with the garden invited indoors.",
    tags: ["tv", "BR", "concrete", "teak", "emerald", "plants", "tropical", "brutalist"],
    recipe: { wall: ["stone_sheet", "#b5b1a9"], floor: ["planks", "#8f5b33"], light: { tone: "warm", fixture: "none" }, curtain: { style: "slats", color: "#7a4a2a" }, accent: "#2f5a41", feature: { place: "tv", style: "panels", material: "teak", color: "#8a5630", centre: null, glow: true }, furniture: [it("sofa-3", "modern", "leather", "#8f5a36"), it("armchair", "modern", "velvet", "#2f5a41", 2), it("coffee-table", "rectangle", "travertine", "#cdbb9f"), it("tv-unit", "floating", "teak", "#6d4327"), it("rug", "plain", "rug", "#c9c1b0"), it("potted-plant", "palm", "paint", "#8f8c86", 2), it("floor-lamp", "shade", "metal", "#2f3133")] },
  },
  {
    id: "palm-springs", country: "US", name: "Palm Springs", kind: "tv",
    about: "Mid-century walnut, chocolate leather and one mustard chair in strong sun.",
    tags: ["tv", "US", "midcentury", "walnut", "chocolate", "butter", "brick"],
    recipe: { wall: ["paint", "#f1e9da"], floor: ["herringbone", "#a27c55"], light: { tone: "warm", fixture: "globes" }, curtain: { style: "drapes", color: "#c98a4c" }, accent: "#d79a3c", feature: { place: "sofa", style: "panels", material: "walnut", color: "#7a5033", centre: null, glow: false }, furniture: [it("sofa-3", "modern", "leather", "#5b3a29"), it("armchair", "soft", "velvet", "#cf9a37"), it("coffee-table", "round", "walnut", "#6b452b"), it("tv-unit", "standing", "walnut", "#6b452b"), it("rug", "arc", "rug", "#d8b98a"), it("potted-plant", "leafy", "paint", "#f1ede5"), it("floor-lamp", "shade", "metal", "#b8935a"), it("wall-art", "abstract", "paint", "#b4583a")] },
  },
  {
    id: "rive-gauche", country: "FR", name: "Rive gauche", kind: "tv",
    about: "Moulded walls and herringbone, broken by one sofa in blush velvet.",
    tags: ["tv", "FR", "classic", "blush", "velvet", "oak", "panel", "brass"],
    recipe: { wall: ["paint", "#ece6db"], floor: ["herringbone", "#b08a60"], ceiling: { style: "tray", color: "#fbf9f5", glow: true, spots: false }, light: { tone: "warm", fixture: "chandelier" }, curtain: { style: "drapes", color: "#cbb7a4" }, accent: "#5f2430", feature: { place: "sofa", style: "moulding", material: "paint", color: "#e6dfd2", centre: null, glow: false }, furniture: [it("sofa-3", "classic", "velvet", "#cf9a94"), it("armchair", "classic", "velvet", "#5f2430"), it("coffee-table", "round", "marble_white", "#ebe8e2"), it("tv-unit", "standing", "oak", "#b98c5a"), it("rug", "border", "rug", "#d9c7b8"), it("floor-lamp", "shade", "metal", BRASS), it("wall-art", "abstract", "paint", "#5f2430"), it("side-table", "round", "marble_white", "#ebe8e2")] },
  },
  {
    id: "majlis-noir", country: "AE", name: "Majlis noir", kind: "tv",
    about: "Black marble and dark ribs with hidden warm light, for rooms that entertain at night.",
    tags: ["tv", "AE", "black", "marble", "fluted", "brass", "glow", "velvet"],
    recipe: { wall: ["paint", "#8d867d"], floor: ["marble_white", "#dedbd6"], ceiling: COVE, curtain: { style: "layered", color: "#5f5a54" }, accent: "#b5853f", feature: { place: "tv", style: "fluted", material: "walnut", color: "#4a3426", centre: fin(["marble_black", "#3a3a3c"]), glow: true }, furniture: [it("sofa-l", "modern", "velvet", "#6d6a67"), it("coffee-table", "rectangle", "marble_black", "#38383a"), it("tv-unit", "floating", "walnut", "#3f2d21"), it("rug", "plain", "rug", "#a39c92"), it("floor-lamp", "shade", "metal", BRASS), it("potted-plant", "leafy", "paint", "#2c2c2d")] },
  },
].map((r) => room(r as Row));

const BEDROOMS: RoomTrend[] = [
  {
    id: "vetro", country: "IT", name: "Lit curve wardrobe", kind: "wardrobe",
    about: "Cream shutters between ribbed walnut corners, drawn round with a single curve of light.",
    tags: ["wardrobe", "IT", "walnut", "curves", "glow", "cream", "fluted"],
    recipe: { wall: ["paint", "#e4dedb"], floor: ["marble_beige", "#cfc7bf"], curtain: { style: "layered", color: "#8b7d74" }, accent: "#c58f8c", feature: { place: "bed", style: "panels", material: "linen", color: "#d8cbbd", centre: null, glow: true }, furniture: [it("bed-queen", "upholstered", "walnut", "#5a3b2a", 1, "#8e8078"), it("wardrobe", "curve", "walnut", "#5a3b2a", 1, "#e3d6ca"), it("dresser", "niche", "walnut", "#5a3b2a", 1, "#e3d6ca"), it("nightstand", "floating", "walnut", "#5a3b2a", 2, "#e3d6ca"), it("rug", "plain", "rug", "#cdb99f"), it("potted-plant", "leafy", "paint", "#e8e4dc")] },
  },
  {
    id: "jaipur-gold", country: "IN", name: "White, walnut & gold", kind: "wardrobe",
    about: "High-gloss white shutters on a walnut base with gold pulls, beside a cane bed and a lit dressing niche.",
    tags: ["wardrobe", "IN", "cane", "walnut", "brass", "cream", "panel"],
    recipe: { wall: ["paint", "#efecea"], floor: ["marble_white", "#ebe7e1"], light: { tone: "neutral", fixture: "none" }, curtain: { style: "drapes", color: "#c4a898" }, accent: "#c98a4c", feature: { place: "bed", style: "moulding", material: "paint", color: "#e9e9ea", centre: null, glow: false }, furniture: [it("bed-king", "cane", "walnut", "#7a4a2f", 1, "#a7a29c"), it("wardrobe", "gloss", "walnut", "#7a4a2f", 1, "#f4f2f0"), it("dresser", "niche", "walnut", "#7a4a2f", 1, "#f4f2f0"), it("bookshelf", "lit", "walnut", "#7a4a2f"), it("wall-light", "wave", "metal", "#d0a03c", 2), it("wall-art", "leaf", "paint", "#6f9a6c"), it("rug", "arc", "rug", "#b3b0ac"), it("ceiling-fan", "blades", "oak", "#b98c5a")] },
  },
  {
    id: "claret-drench", country: "GB", name: "Claret drench", kind: "wardrobe",
    about: "Walls, panels and wardrobe in one deep red, softened by velvet and low lamps.",
    tags: ["wardrobe", "GB", "burgundy", "maximal", "velvet", "panel", "classic", "brass"],
    recipe: { wall: ["paint", "#5e2b2c"], floor: ["planks", "#8f6a48"], ceiling: { style: "plain", color: "#efe3da", glow: false, spots: true }, curtain: { style: "drapes", color: "#6b3233" }, accent: "#c98a4c", feature: { place: "bed", style: "moulding", material: "paint", color: "#562627", centre: null, glow: false }, furniture: [it("bed-king", "upholstered", "walnut", "#4a2f22", 1, "#a65a58"), it("wardrobe", "flush", "walnut", "#54382a", 1, "#5f2430"), it("nightstand", "floating", "walnut", "#54382a", 2, "#54382a"), it("rug", "border", "rug", "#c9a48a"), it("wall-light", "line", "metal", BRASS, 2), it("wall-art", "abstract", "paint", "#d9b48c")] },
  },
  {
    id: "bondi", country: "AU", name: "Bondi morning", kind: "wardrobe",
    about: "Sea-glass walls, cane and linen in clear coastal light.",
    tags: ["wardrobe", "AU", "aqua", "cane", "oak", "plants", "minimal"],
    recipe: { wall: ["paint", "#bcdcda"], floor: ["planks", "#dcc6a2"], light: { tone: "neutral", fixture: "globes" }, curtain: { style: "sheer", color: "#fbfaf5" }, accent: "#e0a37c", feature: { place: "bed", style: "panels", material: "oak", color: "#d6ba8f", centre: null, glow: false }, furniture: [it("bed-king", "cane", "oak", "#cfae80", 1, "#f3efe6"), it("wardrobe", "flush", "oak", "#cfae80", 1, "#f4f1ea"), it("dresser", "desk", "oak", "#cfae80", 1, "#f4f1ea"), it("rug", "worn", "rug", "#dfe3dc"), it("potted-plant", "palm", "paint", "#efe9dd"), it("wall-art", "leaf", "paint", "#5f9a98"), it("ceiling-fan", "blades", "oak", "#cfae80")] },
  },
  {
    id: "ryokan", country: "JP", name: "Ryokan rest", kind: "wardrobe",
    about: "A low oak bed, sage linen and sliding fronts as calm as paper screens.",
    tags: ["wardrobe", "JP", "japandi", "oak", "sage", "minimal", "limewash"],
    recipe: { wall: ["texture_paint", "#e9e3d6"], floor: ["planks", "#c9a97f"], light: { tone: "warm", fixture: "globes" }, curtain: { style: "blinds", color: "#efe7d8" }, accent: "#8c9279", feature: { place: "bed", style: "fluted", material: "oak", color: "#cdab7e", centre: null, glow: true }, furniture: [it("bed-queen", "panelled", "oak", "#c49f72", 1, "#8f9c85"), it("wardrobe", "sliding", "oak", "#c49f72", 1, "#efe9dc"), it("nightstand", "floating", "oak", "#c49f72", 2, "#c49f72"), it("rug", "plain", "rug", "#d9d3c4"), it("potted-plant", "leafy", "paint", "#4b4a47")] },
  },
  {
    id: "atlantic-emerald", country: "BR", name: "Atlantic emerald", kind: "wardrobe",
    about: "Forest green behind a teak bed, with a palm mural that pulls the rainforest inside.",
    tags: ["wardrobe", "BR", "emerald", "teak", "tropical", "plants", "cane"],
    recipe: { wall: ["paint", "#dfe2d2"], floor: ["planks", "#9a6a42"], ceiling: { style: "round", color: "#fbf9f5", glow: true, spots: true }, curtain: { style: "slats", color: "#7a4a2a" }, accent: "#2f5a41", feature: { place: "bed", style: "mural", material: "wallpaper", color: "#5f7d66", centre: null, glow: true }, furniture: [it("bed-king", "cane", "teak", "#8a5630", 1, "#2f5a41"), it("wardrobe", "flush", "teak", "#8a5630", 1, "#3a5f49"), it("dresser", "desk", "teak", "#8a5630", 1, "#e9e2d2"), it("rug", "plain", "rug", "#cfc4a8"), it("potted-plant", "palm", "paint", "#8f8c86"), it("ceiling-fan", "blades", "teak", "#8a5630")] },
  },
  {
    id: "navigli-slide", country: "IT", name: "Navigli sliders", kind: "wardrobe",
    about: "Two wide sliding doors in warm grey with a ribbed walnut band: no swing, no lost space.",
    tags: ["wardrobe", "IT", "walnut", "fluted", "minimal", "glow"],
    recipe: { wall: ["paint", "#e3ddd3"], floor: ["planks", "#a98058"], ceiling: { style: "panel", color: "#fbf9f5", glow: true, spots: true }, curtain: { style: "layered", color: "#b3a798" }, accent: "#b9875f", feature: { place: "bed", style: "fluted", material: "walnut", color: "#6b452b", centre: fin(["linen", "#cfc3b2"]), glow: true }, furniture: [it("bed-king", "upholstered", "walnut", "#54382a", 1, "#b5a797"), it("wardrobe", "sliding", "walnut", "#6b452b", 1, "#c9c0b3"), it("dresser", "desk", "walnut", "#6b452b", 1, "#c9c0b3"), it("nightstand", "floating", "walnut", "#6b452b", 2, "#c9c0b3"), it("rug", "plain", "rug", "#cfc4b2"), it("wall-art", "abstract", "paint", "#b9875f")] },
  },
  {
    id: "aarhus-white", country: "DK", name: "Aarhus wall", kind: "wardrobe",
    about: "A full wall of quiet white doors that disappears, with butter-yellow linen and pale oak.",
    tags: ["wardrobe", "DK", "cream", "oak", "butter", "minimal", "boucle"],
    recipe: { wall: ["paint", "#f4efe4"], floor: ["planks", "#d8bd94"], light: { tone: "neutral", fixture: "pendant" }, curtain: { style: "sheer", color: "#fbf8ef" }, accent: "#d79a3c", feature: { place: "bed", style: "moulding", material: "paint", color: "#efe6cf", centre: null, glow: false }, furniture: [it("bed-queen", "panelled", "oak", "#cfae80", 1, "#e2c77c"), it("wardrobe", "flush", "oak", "#cfae80", 1, "#f7f4ec"), it("nightstand", "floating", "oak", "#cfae80", 2, "#f7f4ec"), it("armchair", "soft", "boucle", "#f1ece0"), it("rug", "arc", "rug", "#e6dcc4"), it("potted-plant", "leafy", "paint", "#e8e4dc")] },
  },
].map((r) => room(r as Row));

const POOJA: RoomTrend[] = [
  {
    id: "makrana", country: "IN", name: "Makrana marble mandir", kind: "pooja",
    about: "White marble columns and spire around a ring of light, with brass bells and lamps.",
    tags: ["pooja", "IN", "marble", "brass", "glow", "classic", "curves"],
    recipe: { wall: ["paint", "#f3e9d8"], floor: ["marble_white", "#efebe4"], ceiling: COVE, curtain: { style: "none", color: "#f1ece2" }, accent: "#c9973f" },
    pieces: [marbleMandir()],
  },
  {
    id: "chettinad", country: "IN", name: "Chettinad teak mandir", kind: "pooja",
    about: "Carved-screen doors in oiled teak open on a lit marble back and hanging bells.",
    tags: ["pooja", "IN", "teak", "brass", "panel", "classic", "glow"],
    recipe: { wall: ["texture_paint", "#e9d3ae"], floor: ["marble_beige", "#d9c3a2"], ceiling: { style: "plain", color: "#fbf6ea", glow: false, spots: true }, curtain: { style: "none", color: "#f1ece2" }, accent: "#b4583a" },
    pieces: [teakMandir()],
  },
  {
    id: "halo", country: "IN", name: "Halo mandir", kind: "pooja",
    about: "A backlit stone disc over a floating walnut ledge: the mandir for a modern flat.",
    tags: ["pooja", "IN", "travertine", "walnut", "glow", "minimal", "curves", "brass"],
    recipe: { wall: ["paint", "#e9e0d0"], floor: ["marble_beige", "#e6dccd"], ceiling: { style: "plain", color: "#fbf8f2", glow: false, spots: false }, curtain: { style: "none", color: "#f1ece2" }, accent: "#c9973f" },
    pieces: [floatingMandir()],
  },
  {
    id: "tokonoma", country: "JP", name: "Tokonoma quiet corner", kind: "pooja",
    about: "A raised oak deck, one branch and a round window of light, for prayer or ten slow breaths.",
    tags: ["pooja", "JP", "oak", "japandi", "minimal", "glow", "fluted", "curves"],
    recipe: { wall: ["texture_paint", "#dcd3c2"], floor: ["planks", "#b8946a"], ceiling: { style: "plain", color: "#f6f1e6", glow: false, spots: false }, curtain: { style: "none", color: "#f1ece2" }, accent: "#8c9279" },
    pieces: [quietCorner()],
  },
].map((r) => room(r as unknown as Row));

const BATHS: RoomTrend[] = [
  {
    id: "terme", country: "IT", name: "Terme travertine", kind: "bath",
    about: "One travertine over floor and walls, a carved wash stand and a halo mirror.",
    tags: ["bath", "IT", "travertine", "walnut", "glow", "minimal", "curves"],
    recipe: { wall: ["travertine", "#d9c8ad"], floor: ["travertine", "#cdbb9f"], curtain: { style: "none", color: "#f1ece2" } },
    pieces: [washStand(["travertine", "#e0d1b8"], ["walnut", "#7b5438"], "#8c7352"), openShower("#8c7352", ["travertine", "#cdbb9f"]), tub("#f6f2ea", "#8c7352")],
  },
  {
    id: "hammam", country: "MA", name: "Hammam zellige", kind: "bath",
    about: "Hand-glazed teal tiles that ripple in the light, with brass and an arched mirror.",
    tags: ["bath", "MA", "tile", "aqua", "brass", "curves", "glow"],
    recipe: { wall: ["tile", "#4f8f8f"], floor: ["travertine", "#dcc9a9"], curtain: { style: "none", color: "#f1ece2" } },
    pieces: [washStand(["marble_beige", "#eadfcb"], ["teak", "#8a5630"], BRASS, "#f4f1ea", true), openShower(BRASS, ["travertine", "#dcc9a9"]), tub("#f4efe4", BRASS)],
  },
  {
    id: "mayfair", country: "GB", name: "Mayfair marble", kind: "bath",
    about: "White marble with soft grey veins, sage joinery and polished brass.",
    tags: ["bath", "GB", "marble", "sage", "brass", "classic"],
    recipe: { wall: ["marble_white", "#ece9e4"], floor: ["marble_white", "#dcd8d1"], light: { tone: "neutral", fixture: "none" }, curtain: { style: "none", color: "#f1ece2" } },
    pieces: [washStand(["marble_white", "#efece7"], ["paint", "#8f9c85"], BRASS, "#f7f5f0", true), openShower(BRASS, ["marble_white", "#dcd8d1"]), tub("#f7f5f0", BRASS)],
  },
  {
    id: "onsen", country: "JP", name: "Onsen black", kind: "bath",
    about: "Dark stone, pale oak and water: a bath house pared down to three things.",
    tags: ["bath", "JP", "black", "stone", "oak", "japandi", "minimal", "glow"],
    recipe: { wall: ["stone_sheet", "#5c5b59"], floor: ["granite", "#5a5a59"], curtain: { style: "none", color: "#f1ece2" } },
    pieces: [washStand(["marble_black", "#3f3f41"], ["oak", "#c49f72"], "#2f3133", "#3a3a3b"), openShower("#2f3133", ["granite", "#4a4a4a"]), tub("#e9e4da", "#2f3133")],
  },
].map((r) => room(r as unknown as Row));

const FRONTS: FrontTrend[] = [
  { id: "marina-box", country: "AE", name: "Marina box", kind: "front", look: "modern_box", about: "A white frame floats around warm wood and glass, held by one dark stone tower.", tags: ["front", "AE", "stone", "teak", "minimal", "glow"] },
  { id: "bush-house", country: "AU", name: "Bush stone house", kind: "front", look: "wood_stone", about: "Local stone below, light walls above, tall timber louvres that turn with the sun.", tags: ["front", "AU", "stone", "oak", "teak", "fluted"] },
  { id: "aegean-white", country: "IT", name: "Riviera white", kind: "front", look: "white_minimal", about: "Calm white planes, thin black lines and one softly lit frame.", tags: ["front", "IT", "cream", "black", "minimal", "glow"] },
  { id: "malabar", country: "IN", name: "Malabar tiled roof", kind: "front", look: "tiled_roof", about: "Sloping clay tiles and laterite, made for rain and deep shade.", tags: ["front", "IN", "terracotta", "brick", "tropical", "classic"] },
  { id: "haveli", country: "IN", name: "Haveli sandstone", kind: "front", look: "heritage", about: "Sandstone, lobed arches and carved jaali that cools the breeze.", tags: ["front", "IN", "stone", "curves", "classic"] },
  { id: "neuilly", country: "FR", name: "Neuilly villa", kind: "front", look: "classic", about: "Columns, a pediment and arched windows in cream and white.", tags: ["front", "FR", "classic", "cream", "curves"] },
  { id: "shoreditch", country: "GB", name: "Shoreditch brick", kind: "front", look: "brick_concrete", about: "Exposed brick against fair-faced concrete, black steel and planting.", tags: ["front", "GB", "brick", "concrete", "industrial", "plants"] },
  { id: "sukiya", country: "JP", name: "Sukiya louvres", kind: "front", look: "sukiya", about: "Fine timber louvres over dark, quiet walls; the light falls through in stripes.", tags: ["front", "JP", "oak", "black", "japandi", "fluted", "minimal"] },
  { id: "kasbah", country: "MA", name: "Kasbah clay", kind: "front", look: "kasbah", about: "Earth-coloured plaster, tall arches and pierced screens that glow after dark.", tags: ["front", "MA", "terracotta", "limewash", "curves", "glow"] },
  { id: "coyoacan", country: "MX", name: "Coyoacán colour", kind: "front", look: "coyoacan", about: "Blush and burnt clay in flat planes, cut by deep shade and a timber pergola.", tags: ["front", "MX", "blush", "terracotta", "maximal", "teak"] },
];

// ---------------------------------------------------------------- floors, ceilings, paints
// Each kind of room looks the same behind every floor, so that only the floor differs.

const SOFA = [it("sofa-3", "modern", "linen", "#e8e0d2"), it("coffee-table", "round", "oak", "#b98d5f"), it("tv-unit", "floating", "oak", "#b98d5f"), it("potted-plant", "palm", "paint", "#d9d3c8")];
const BED = [it("bed-king", "panelled", "oak", "#b98d5f", 1, "#d9cdba"), it("nightstand", "floating", "oak", "#b98d5f", 2, "#efe9dd"), it("wardrobe", "flush", "oak", "#b98d5f", 1, "#f0ebe0"), it("potted-plant", "leafy", "paint", "#d9d3c8")];
const PLAIN_KITCHEN: Kitchen = { lower: ["matte", "#efe9dd"], upperIn: ["matte", "#efe9dd"], tallIn: ["oak", "#c19b6d"], top: ["quartz", "#f1eee7"], metal: "#8c7352", hood: "box" };
const BEHIND: Record<Place, Partial<Short>> = {
  living: { wall: ["paint", "#efe8dc"], ceiling: COVE, furniture: SOFA },
  bedroom: { wall: ["paint", "#ece4d8"], ceiling: { style: "panel", color: "#fcfbf8", glow: true, spots: true }, curtain: { style: "layered", color: "#cfc2ae" }, furniture: BED },
  kitchen: { wall: ["paint", "#f0e9dd"], light: { tone: "warm", fixture: "pendant" }, curtain: { style: "blinds", color: "#efe7d8" }, kitchen: PLAIN_KITCHEN },
  pooja: { wall: ["paint", "#f3e9d8"], curtain: { style: "none", color: "#f1ece2" } },
  bath: { wall: ["tile", "#ece7dc"], curtain: { style: "none", color: "#f1ece2" } },
  utility: { wall: ["paint", "#eef0ea"], light: { tone: "neutral", fixture: "none" }, curtain: { style: "blinds", color: "#f1ece2" } },
  balcony: { wall: ["paint", "#f1e6d3"], curtain: { style: "none", color: "#f1ece2" } },
  parking: { wall: ["paint", "#efe7da"], light: { tone: "neutral", fixture: "none" }, curtain: { style: "none", color: "#f1ece2" } },
};
const PLAIN_BATH = () => [washStand(["marble_white", "#efece7"], ["oak", "#c19b6d"], "#8c7352", "#f7f5f0"), openShower("#8c7352", ["marble_white", "#e6e2da"]), tub("#f7f5f0", "#8c7352")];

type Facts = [string, string][];
const floor = (id: string, country: RoomTrend["country"], place: Place, name: string, floorIs: Fin, about: string, tags: string[], facts: Facts): RoomTrend => ({
  id, country, name, kind: "floor", place, part: "floor", about, facts, tags: ["floor", country, ...tags],
  recipe: recipe(about, { wall: ["paint", "#efe8dc"], ...BEHIND[place], floor: floorIs }),
  ...(place === "bath" ? { pieces: PLAIN_BATH() } : {}),
});

const FLOORS: RoomTrend[] = [
  floor("calacatta-hall", "IT", "living", "Calacatta hall", ["marble_white", "#ece9e4"], "Large white slabs with drifting grey veins, polished until the room doubles in the floor.", ["marble", "cream", "minimal"], [["Slab", "1600 × 800 × 18 mm"], ["Finish", "Mirror polish"], ["Feels", "Cool underfoot, bright"], ["Care", "Seal yearly; wipe lemon and turmeric at once"]]),
  floor("paris-chequer", "FR", "living", "Paris chequerboard", ["checker", "#37393b"], "White and charcoal marble laid on the diagonal, as in the stair halls of old Paris.", ["marble", "black", "classic", "maximal"], [["Tile", "600 × 600 mm, two stones"], ["Finish", "Honed or polished"], ["Feels", "Formal, makes a hall look wider"], ["Care", "Seal yearly; keep joints under 2 mm"]]),
  floor("venice-terrazzo", "IT", "living", "Venetian terrazzo", ["terrazzo", "#e9e1d3"], "Marble chips scattered in warm cement: a thousand colours that read as one.", ["terrazzo", "stone", "cream", "maximal"], [["Tile", "600 × 600 mm, or poured"], ["Finish", "Ground and polished"], ["Feels", "Lively, hides dust well"], ["Care", "Neutral soap; seal every two years"]]),
  floor("athangudi-hall", "IN", "living", "Athangudi hall", ["pattern_tile", "#9c4a34"], "Hand-poured Chettinad tiles in brick red and gold that grow glossier with every year of walking.", ["tile", "terracotta", "classic", "maximal"], [["Tile", "225 × 225 × 20 mm, hand made"], ["Finish", "Glass-smooth, unglazed"], ["Feels", "Cool, festive"], ["Care", "A little coconut oil on the mop keeps the shine"]]),
  floor("nordic-herringbone", "DK", "living", "Nordic herringbone", ["herringbone", "#c9a679"], "Pale oak in a tight zigzag; the light changes on it all day.", ["oak", "japandi", "classic"], [["Board", "600 × 90 × 14 mm, engineered"], ["Finish", "Matt lacquer"], ["Feels", "Warm, quiet to walk on"], ["Care", "Felt under the furniture; damp mop only"]]),
  floor("roman-travertine", "IT", "living", "Roman travertine", ["travertine", "#d9c8ad"], "Honeyed stone with its own fine clouds, matt and soft to the eye.", ["travertine", "stone", "minimal"], [["Slab", "1200 × 600 × 20 mm"], ["Finish", "Honed, pores filled"], ["Feels", "Warm in colour, cool in summer"], ["Care", "Seal yearly"]]),

  floor("wide-oak", "DK", "bedroom", "Wide oak planks", ["planks", "#d2b488"], "Long pale boards with a brushed grain you can feel with bare feet.", ["oak", "minimal", "japandi"], [["Board", "1900 × 190 × 14 mm, engineered"], ["Finish", "Brushed, matt oil"], ["Feels", "Warm and soft"], ["Care", "Oil the paths once a year"]]),
  floor("smoked-walnut", "US", "bedroom", "Smoked walnut", ["herringbone", "#80573a"], "Dark walnut that makes pale walls and linen glow.", ["walnut", "chocolate", "midcentury"], [["Board", "600 × 120 × 14 mm, engineered"], ["Finish", "Satin lacquer"], ["Feels", "Deep, hotel-like"], ["Care", "Shows dust; sweep often, damp mop only"]]),
  floor("microcement-sand", "BR", "bedroom", "Sand microcement", ["microcement", "#c6b9a4"], "One seamless surface from wall to wall, 3 mm thick, even over old tiles.", ["concrete", "limewash", "minimal"], [["Thickness", "3 mm over the old floor"], ["Finish", "Silk matt sealer"], ["Feels", "Calm, no joints"], ["Care", "New sealer every four to five years"]]),
  floor("kota-polish", "IN", "bedroom", "Polished Kota", ["kota", "#979b8f"], "Grey-green Rajasthan stone, polished: a sage floor that never fades.", ["stone", "sage", "tropical"], [["Slab", "600 × 600 × 25 mm"], ["Finish", "Mirror polish on site"], ["Feels", "Cool, quiet colour"], ["Care", "Polish again after five to seven years"]]),

  floor("sea-terrazzo", "AU", "kitchen", "Sea-glass terrazzo", ["terrazzo", "#cddbd6"], "Pale aqua with white and copper chips, for kitchens that want a breeze.", ["terrazzo", "aqua", "maximal"], [["Tile", "600 × 600 mm"], ["Finish", "Honed"], ["When wet", "Good grip"], ["Care", "Epoxy joints keep oil out"]]),
  floor("puebla-pattern", "MX", "kitchen", "Puebla pattern", ["pattern_tile", "#2f6f73"], "Teal flowers in a star: plain cabinets are all it needs above it.", ["tile", "aqua", "maximal"], [["Tile", "225 × 225 mm cement or printed porcelain"], ["Finish", "Matt"], ["When wet", "Good grip"], ["Care", "Seal cement tiles before grouting"]]),
  floor("milano-slab", "IT", "kitchen", "Milano grey slab", ["matte_tile", "#c3bdb2"], "Soft grey porcelain with hairline joints: hides crumbs, forgives everything.", ["stone", "minimal", "concrete"], [["Tile", "600 × 600 or 800 × 1600 mm"], ["Finish", "Silk matt"], ["When wet", "Good grip"], ["Care", "Nothing special"]]),
  floor("clay-kitchen", "MA", "kitchen", "Burnt clay", ["terracotta", "#a5654a"], "Baked earth, a little different in every tile, warm under white cupboards.", ["terracotta", "tile", "classic"], [["Tile", "300 × 300 × 15 mm"], ["Finish", "Oiled matt"], ["When wet", "Good grip"], ["Care", "Seal twice before use; it ages well"]]),

  floor("onyx-hex", "JP", "bath", "Night hexagon", ["hexagon", "#3f4346"], "Small dark hexagons whose many joints hold the foot, against pale walls.", ["tile", "black", "minimal"], [["Tile", "Hexagon, 200 mm across"], ["Finish", "Matt"], ["When wet", "Very good grip"], ["Care", "Grey joints show less than white"]]),
  floor("sage-hex", "GB", "bath", "Sage hexagon", ["hexagon", "#9aa88f"], "The green of the year on the one surface nobody expects it.", ["tile", "sage", "classic"], [["Tile", "Hexagon, 200 mm across"], ["Finish", "Matt"], ["When wet", "Very good grip"], ["Care", "Epoxy joints in the shower"]]),
  floor("spa-travertine", "IT", "bath", "Spa travertine", ["travertine", "#d3c1a3"], "The calm of a thermal bath, brushed so that it is safe under wet feet.", ["travertine", "stone", "minimal"], [["Slab", "600 × 400 × 15 mm"], ["Finish", "Brushed"], ["When wet", "Good grip"], ["Care", "Seal twice a year in the shower"]]),

  floor("kota-utility", "IN", "utility", "Rough Kota", ["kota", "#8b9085"], "Hard, honest and never slippery: still the best floor for a wash area.", ["stone", "sage"], [["Slab", "600 × 600 × 25 mm"], ["Finish", "River-washed, rough"], ["When wet", "Very good grip"], ["Care", "Brush and water"]]),
  floor("matt-pebble", "AE", "utility", "Pebble matt tile", ["matte_tile", "#aeb0ac"], "Quiet grey with a fine tooth; falls a finger's width towards the drain.", ["tile", "concrete", "minimal"], [["Tile", "600 × 600 mm"], ["Finish", "Matt, R11 grip"], ["When wet", "Very good grip"], ["Care", "Slope 1 in 80 to the drain"]]),
  floor("green-chequer", "GB", "utility", "Scullery chequer", ["checker", "#5f7a68"], "White and garden green, so that even the washing has a good room.", ["emerald", "tile", "classic", "maximal"], [["Tile", "600 × 600 mm, two colours"], ["Finish", "Matt porcelain"], ["When wet", "Good grip"], ["Care", "Nothing special"]]),

  floor("teak-deck", "BR", "balcony", "Teak deck", ["planks", "#a06a3e"], "Oiled boards that carry the living room out to the plants.", ["teak", "tropical", "plants"], [["Board", "1200 × 90 × 20 mm on battens"], ["Finish", "Oiled, or left to turn silver"], ["When wet", "Good grip, dries fast"], ["Care", "Oil after every monsoon"]]),
  floor("malabar-clay", "IN", "balcony", "Malabar clay", ["terracotta", "#a0573d"], "Red clay tiles that stay cool in the evening and shine after rain.", ["terracotta", "tropical", "classic"], [["Tile", "300 × 300 × 20 mm"], ["Finish", "Unglazed"], ["When wet", "Good grip"], ["Care", "Water repellent before the first monsoon"]]),
  floor("chefchaouen", "MA", "balcony", "Chefchaouen blue", ["pattern_tile", "#355f86"], "Blue stars underfoot: a small balcony turns into a courtyard.", ["tile", "blue", "maximal"], [["Tile", "225 × 225 mm printed porcelain"], ["Finish", "Matt"], ["When wet", "Good grip"], ["Care", "Porcelain outdoors; cement tiles fade"]]),

  floor("rue-cobble", "FR", "parking", "Rue cobbles", ["cobble", "#807c75"], "Granite setts that carry a car for a hundred years and look better each one.", ["stone", "classic"], [["Stone", "100 × 100 × 60 mm granite"], ["Finish", "Split or tumbled"], ["Carries", "Cars and small trucks"], ["Care", "Brush sand into the joints yearly"]]),
  floor("pune-paver", "IN", "parking", "Herringbone pavers", ["pavers", "#a59c91"], "Interlocking blocks in two greys and a brick: lift one, lay it back.", ["concrete", "brick"], [["Block", "200 × 100 × 60 mm, M40"], ["Finish", "Shot-blasted"], ["Carries", "Cars; 80 mm for trucks"], ["Care", "Single blocks can be changed"]]),
  floor("green-park", "AU", "parking", "Green parking", ["grass_pavers", "#b0aca2"], "Grass between concrete cells: rain sinks in and the yard stays cooler.", ["plants", "concrete", "tropical"], [["Grid", "300 × 300 × 80 mm"], ["Finish", "Grass or pebbles in the cells"], ["Carries", "Cars"], ["Care", "Water and cut like a lawn"]]),
  floor("raw-concrete", "US", "parking", "Brushed concrete", ["microcement", "#a7a49d"], "One plain grey surface with a fine broom line that lets the car be the picture.", ["concrete", "industrial", "minimal"], [["Thickness", "100 mm on a compacted bed"], ["Finish", "Broomed, sealed"], ["Carries", "Cars"], ["Care", "Cut a joint every 3 m; seal against oil"]]),
];

const above = (id: string, country: RoomTrend["country"], place: Place, name: string, ceiling: Recipe["ceiling"], about: string, tags: string[], facts: Facts, more: Partial<Short> = {}): RoomTrend => ({
  id, country, name, kind: "ceiling", place, part: "ceiling", about, facts, tags: ["ceiling", country, ...tags],
  recipe: recipe(about, { wall: ["paint", "#efe8dc"], floor: ["planks", "#c9a97f"], ...BEHIND[place], ...more, ceiling }),
});
const WHITE = "#fcfbf8";
const CEILINGS: RoomTrend[] = [
  above("halo-panel", "IT", "bedroom", "Floating halo", { style: "panel", color: WHITE, glow: true, spots: true }, "One board hangs free of the walls and light pours out around its edge.", ["glow", "minimal"], [["Drop", "140 mm"], ["Made of", "12.5 mm gypsum board on a metal frame"], ["Light", "Warm LED strip, 3000 K, all round"], ["Needs", "2.75 m or more to the slab"]]),
  above("light-lines", "AE", "living", "Light lines", { style: "lines", color: WHITE, glow: true, spots: false }, "Three long lines of light, each a step behind the other, cut flush into a flat ceiling.", ["glow", "minimal", "industrial"], [["Drop", "100 mm"], ["Made of", "Gypsum board, 20 mm aluminium profile"], ["Light", "LED profile, dimmable"], ["Needs", "A straight, well-filled board"]], { light: { tone: "neutral", fixture: "none" } }),
  above("quiet-cove", "DK", "living", "Quiet cove", { style: "cove", color: WHITE, glow: true, spots: true }, "A lower border with hidden light: the most loved false ceiling, done plainly.", ["glow", "minimal", "cream"], [["Drop", "170 mm at the border"], ["Made of", "Gypsum board"], ["Light", "Warm LED strip and spots"], ["Needs", "A border 350 to 550 mm wide"]]),
  above("soft-curve", "BR", "bedroom", "Soft curve", { style: "round", color: "#fbf8f1", glow: true, spots: true }, "Rounded inner corners and thin light lines, like the inside of a shell.", ["curves", "glow"], [["Drop", "170 mm"], ["Made of", "Flexible gypsum board in the corners"], ["Light", "Hidden strip and slim lines"], ["Needs", "A room of 10 m² or more"]]),
  above("teak-rafters", "IN", "living", "Teak rafters", { style: "slats", color: WHITE, glow: true, spots: true, finish: { material: "teak", color: "#935a33" } }, "Teak slats over a dark back, inside a white border that glows.", ["teak", "fluted", "glow", "tropical"], [["Drop", "170 mm"], ["Made of", "50 × 50 mm teak veneer on MDF, 50 mm gaps"], ["Light", "Warm strip in the border"], ["Good for", "Soaks up echo in big halls"]]),
  above("sauna-slats", "JP", "bedroom", "Hinoki slats", { style: "slats", color: "#f7f2e8", glow: true, spots: false, finish: { material: "oak", color: "#d2b084" } }, "Pale timber lines above the bed that calm the room like a ryokan.", ["oak", "japandi", "fluted", "glow"], [["Drop", "170 mm"], ["Made of", "Ash or oak veneer slats"], ["Light", "Warm strip only"], ["Good for", "Low, wide bedrooms"]], { feature: { place: "bed", style: "panels", material: "oak", color: "#cdab7e", centre: null, glow: false } }),
  above("farm-beams", "FR", "kitchen", "Farmhouse beams", { style: "beams", color: "#fbf7ee", glow: false, spots: false, finish: { material: "oak", color: "#8d6338" } }, "Oak beams across a lime-white ceiling: old Provence over a new kitchen.", ["oak", "classic"], [["Height", "160 mm below the slab"], ["Made of", "Hollow oak-veneer beams, or solid"], ["Light", "Hanging lamps between the beams"], ["Good for", "Hides cables and slab beams"]], { light: { tone: "warm", fixture: "globes" }, wall: ["texture_paint", "#f0e6d4"] }),
  above("mayfair-coffer", "GB", "living", "Mayfair coffers", { style: "coffer", color: "#faf7f0", glow: true, spots: false }, "A grid of deep white frames around a chandelier: the ceiling as architecture.", ["classic", "panel", "glow"], [["Drop", "170 mm"], ["Made of", "Gypsum and MDF mouldings"], ["Light", "Chandelier and hidden strip"], ["Needs", "2.9 m or more to the slab"]], { light: { tone: "warm", fixture: "chandelier" }, wall: ["paint", "#e6e2d6"] }),
  above("claret-tray", "FR", "living", "Claret tray", { style: "tray", color: "#6a2f38", glow: true, spots: false }, "The fifth wall painted wine red, so that evenings feel like a private dining room.", ["burgundy", "maximal", "classic", "glow"], [["Drop", "170 mm"], ["Made of", "Gypsum board, matt emulsion"], ["Light", "Warm strip against the colour"], ["Good for", "Dining and formal living rooms"]], { light: { tone: "warm", fixture: "chandelier" }, accent: "#6a2f38" }),
  above("sage-sky", "AU", "bedroom", "Sage sky", { style: "panel", color: "#a9b59f", glow: true, spots: false }, "A soft green board floating over pale walls; lying down has never looked better.", ["sage", "glow", "minimal"], [["Drop", "140 mm"], ["Made of", "Gypsum board, matt emulsion"], ["Light", "Neutral strip all round"], ["Good for", "Bedrooms and nurseries"]]),
];

const wall = (id: string, country: RoomTrend["country"], place: Place, name: string, about: string, tags: string[], facts: Facts, look: Short): RoomTrend => ({
  id, country, name, kind: "paint", place, part: "wall", about, facts, tags: ["paint", country, ...tags], recipe: recipe(about, look),
  ...(place === "pooja" ? { pieces: [marbleMandir()] } : {}),
});
const seats = (sofa: string, chair: string, wood: [string, string], rug: string, art: string) => [it("sofa-3", "modern", "linen", sofa), it("armchair", "soft", "boucle", chair), it("coffee-table", "round", ...wood), it("tv-unit", "floating", ...wood), it("rug", "plain", "rug", rug), it("potted-plant", "palm", "paint", "#d9d3c8"), it("wall-art", "abstract", "paint", art), it("floor-lamp", "shade", "metal", BRASS)];
const sleep = (wood: [string, string], head: string, doors: string, rug: string, style = "upholstered") => [it("bed-king", style, ...wood, 1, head), it("nightstand", "floating", ...wood, 2, doors), it("wardrobe", "flush", ...wood, 1, doors), it("rug", "border", "rug", rug), it("potted-plant", "leafy", "paint", "#e8e4dc")];
const PAINTS: RoomTrend[] = [
  wall("aqua-wash", "AU", "living", "Aqua splash", "The aqua of the year on every wall, with sand and oak to keep it dry land.", ["aqua", "oak", "minimal"], [["How", "All four walls, white ceiling"], ["Paint", "Matt emulsion, two coats"], ["Best light", "Rooms facing west or south"], ["Goes with", "Oak, sand linen, brass"]], { wall: ["paint", "#8fc8ca"], floor: ["planks", "#d3b88f"], accent: "#e0a35c", light: { tone: "neutral", fixture: "globes" }, furniture: seats("#efe6d6", "#e0a35c", ["oak", "#c49f72"], "#e8dfcd", "#e0a35c") }),
  wall("sage-drench", "GB", "bedroom", "Sage, wall to ceiling", "Walls, doors and ceiling in one grey-green, so that the edges of the room melt away.", ["sage", "maximal", "classic"], [["How", "Colour drenching: ceiling and doors too"], ["Paint", "Matt on walls, eggshell on doors"], ["Best light", "Any, even a dark room"], ["Goes with", "Oak, cream, old brass"]], { wall: ["paint", "#a1ad98"], ceiling: { style: "plain", color: "#a9b4a0", glow: false, spots: true }, floor: ["planks", "#b98d5f"], curtain: { style: "drapes", color: "#96a28c" }, feature: { place: "bed", style: "moulding", material: "paint", color: "#9aa691", centre: null, glow: false }, furniture: sleep(["oak", "#b98d5f"], "#e9e1d0", "#a6b19d", "#ddd6c4") }),
  wall("clay-limewash", "MX", "living", "Terracotta limewash", "Clouded lime in baked-earth tones that moves with the sun.", ["terracotta", "limewash"], [["How", "Crossed brush strokes, three thin coats"], ["Paint", "Limewash over mineral primer"], ["Best light", "Strong side light"], ["Goes with", "Teak, linen, teal"]], { wall: ["texture_paint", "#c98463"], floor: ["travertine", "#d6c1a0"], accent: "#2f6f73", curtain: { style: "sheer", color: "#f3e5d0" }, furniture: seats("#f1e6d4", "#2f6f73", ["teak", "#8a5630"], "#e3cdb0", "#2f6f73") }),
  wall("butter-morning", "DK", "bedroom", "Butter morning", "A yellow so soft that it reads as sunlight.", ["butter", "oak", "minimal"], [["How", "All walls, warm white ceiling"], ["Paint", "Matt emulsion, two coats"], ["Best light", "Rooms facing north or east"], ["Goes with", "Pale oak, smoke blue, white"]], { wall: ["paint", "#f3e3a9"], floor: ["planks", "#d8bd94"], accent: "#7e95a3", curtain: { style: "sheer", color: "#fdfaf0" }, furniture: sleep(["oak", "#cfae80"], "#8fa3b0", "#fbf6e4", "#efe4c4", "panelled") }),
  wall("cocoa-lounge", "FR", "living", "Cocoa lounge", "Deep brown from skirting to cornice: grey is over, and evenings are better for it.", ["chocolate", "velvet", "maximal", "classic"], [["How", "Walls and mouldings in one colour"], ["Paint", "Dead matt, three coats"], ["Best light", "Lamps; made for the evening"], ["Goes with", "Cream, walnut, amber glass"]], { wall: ["paint", "#5d4235"], ceiling: { style: "cove", color: "#f3eadd", glow: true, spots: true }, floor: ["herringbone", "#8f6a48"], accent: "#c98a4c", curtain: { style: "drapes", color: "#6e5142" }, feature: { place: "sofa", style: "moulding", material: "paint", color: "#573d31", centre: null, glow: false }, furniture: seats("#efe4d2", "#c98a4c", ["walnut", "#6b452b"], "#d8c4a8", "#d9b48c") }),
  wall("blush-arch", "MA", "bedroom", "Blush arch", "Pink plaster walls with one deeper arch painted behind the bed: no carpenter needed.", ["blush", "curves", "limewash"], [["How", "Arch drawn with string and pencil, then taped"], ["Paint", "Lime plaster or matt emulsion"], ["Best light", "Morning sun"], ["Goes with", "Teak, cream, burgundy"]], { wall: ["texture_paint", "#eccdc0"], floor: ["planks", "#c9a97f"], accent: "#642733", curtain: { style: "sheer", color: "#fbf1ea" }, feature: { place: "bed", style: "arch", material: "texture_paint", color: "#cf8f80", centre: null, glow: false }, furniture: sleep(["oak", "#c49f72"], "#f4e9dd", "#f4e5dc", "#ecd9cb") }),
  wall("navy-frames", "US", "living", "Navy frames", "Panel mouldings and wall in one deep blue, with brass that sparks against it.", ["blue", "brass", "panel", "classic"], [["How", "PU mouldings glued on, all in one colour"], ["Paint", "Eggshell, two coats over grey primer"], ["Best light", "Large windows or many lamps"], ["Goes with", "Oak, white, mustard"]], { wall: ["paint", "#33496a"], floor: ["planks", "#c2a27c"], accent: "#d0a03c", light: { tone: "warm", fixture: "globes" }, curtain: { style: "drapes", color: "#e9e5db" }, feature: { place: "sofa", style: "moulding", material: "paint", color: "#2f4463", centre: null, glow: false }, furniture: seats("#ece8de", "#d0a03c", ["oak", "#b98d5f"], "#d9dcdd", "#d0a03c") }),
  wall("olive-garden", "IN", "living", "Olive veranda", "The green of neem leaves: hides handprints and loves teak.", ["olive", "teak", "tropical", "cane"], [["How", "All walls, cream ceiling and doors"], ["Paint", "Washable matt emulsion"], ["Best light", "Bright rooms with plants"], ["Goes with", "Teak, cane, brass, marigold"]], { wall: ["paint", "#8b9166"], floor: ["terracotta", "#a5654a"], accent: "#d2a03c", curtain: { style: "sheer", color: "#f5efdd" }, furniture: seats("#f0e8d6", "#d2a03c", ["teak", "#8a5630"], "#e3d9bd", "#d2a03c") }),
  wall("three-creams", "IT", "living", "Three creams", "Wall, wood and wool within one shade of each other: quiet that looks expensive.", ["cream", "limewash", "minimal", "boucle"], [["How", "Three whites, warm to warmer"], ["Paint", "Fine lime plaster, waxed"], ["Best light", "Any"], ["Goes with", "Travertine, oak, bronze"]], { wall: ["texture_paint", "#ebe0ce"], floor: ["marble_beige", "#e4d8c5"], accent: "#a58b6c", ceiling: COVE, furniture: seats("#f3ede1", "#e2d4bd", ["travertine", "#d9c8ad"], "#eae0cf", "#a58b6c") }),
  wall("forest-night", "BR", "bedroom", "Forest night", "A green almost black behind the bed; the rest of the room stays pale and sleeps well.", ["emerald", "teak", "tropical"], [["How", "One wall dark, three walls pale"], ["Paint", "Dead matt on the dark wall"], ["Best light", "Bedside lamps"], ["Goes with", "Teak, linen, brass"]], { wall: ["paint", "#e4e4d6"], floor: ["planks", "#9a6a42"], accent: "#2f5a41", curtain: { style: "drapes", color: "#4a6a55" }, feature: { place: "bed", style: "plain", material: "paint", color: "#2c4b39", centre: null, glow: false }, furniture: sleep(["teak", "#8a5630"], "#d9c8a4", "#ece7d8", "#d8d3bd", "cane") }),
  wall("haldi-glow", "IN", "pooja", "Haldi glow", "Turmeric yellow lime around white marble: every lamp looks twice as bright.", ["butter", "limewash", "marble"], [["How", "All walls, ceiling a pale cream"], ["Paint", "Limewash; soot wipes off with a dry brush"], ["Best light", "Lamps and east light"], ["Goes with", "White marble, brass, marigold"]], { wall: ["texture_paint", "#e3b04b"], ceiling: { style: "plain", color: "#fbf3dd", glow: false, spots: true }, floor: ["marble_white", "#efebe4"], curtain: { style: "none", color: "#f1ece2" }, accent: "#b4583a" }),
  wall("wine-corner", "FR", "bedroom", "Wine and rose", "One dark red with its own pale shade beside it: rich, never loud.", ["burgundy", "blush", "velvet"], [["How", "Bed wall dark, other walls pale rose"], ["Paint", "Matt, three coats for the red"], ["Best light", "Evening lamps"], ["Goes with", "Walnut, brass, velvet"]], { wall: ["paint", "#edd9cf"], floor: ["herringbone", "#a27c55"], accent: "#642733", curtain: { style: "drapes", color: "#c79a90" }, feature: { place: "bed", style: "panels", material: "paint", color: "#662a35", centre: null, glow: false }, furniture: sleep(["walnut", "#6b452b"], "#cf9a94", "#f0e2d8", "#e0c6ba") }),
];

export const TRENDS: TrendDesign[] = [...KITCHENS, ...LIVING, ...BEDROOMS, ...POOJA, ...BATHS, ...FRONTS, ...FLOORS, ...CEILINGS, ...PAINTS];
export const trendOf = (id: string | null | undefined) => TRENDS.find((t) => t.id === id);

export interface KindInfo {
  id: TrendDesign["kind"];
  name: string;
  one: string;
  /** What the section offers, in one line. */
  text: string;
  /** Its own sub-sections. */
  groups: { id: string; name: string; has: (t: TrendDesign) => boolean }[];
}
const at = (id: Place, name: string) => ({ id, name, has: (t: TrendDesign) => t.kind !== "front" && t.place === id });
const from = (id: string, name: string, ...codes: string[]) => ({ id, name, has: (t: TrendDesign) => codes.includes(t.country) });
const doors = (id: string, name: string) => ({ id, name, has: (t: TrendDesign) => t.kind === "wardrobe" && t.recipe.furniture.some((f) => f.item === "wardrobe" && f.style === id) });
const made = (id: string, name: string, ...styles: string[]) => ({ id, name, has: (t: TrendDesign) => t.kind === "ceiling" && styles.includes(t.recipe.ceiling.style) });
const tagged = (id: string, name: string, ...tags: string[]) => ({ id, name, has: (t: TrendDesign) => tags.some((x) => t.tags.includes(x)) });

export const KINDS: KindInfo[] = [
  { id: "kitchen", name: "Kitchens", one: "Kitchen", text: "Italian kitchens first, then what Tokyo, London and Mumbai cook in.", groups: [from("italian", "Italian", "IT"), from("indian", "Indian", "IN"), from("european", "European", "GB", "FR", "DK"), from("world", "World", "JP", "US", "AE", "MX", "BR", "AU", "MA")] },
  { id: "floor", name: "Floorings", one: "Floor", text: "Marble, terrazzo, wood and stone, each for the room it is made for.", groups: [at("living", "Living and hall"), at("bedroom", "Bedroom"), at("kitchen", "Kitchen"), at("bath", "Bathroom"), at("utility", "Utility"), at("balcony", "Balcony"), at("parking", "Parking")] },
  { id: "paint", name: "Paints", one: "Paint", text: "Wall colours and the ways to put them on.", groups: [at("living", "Living and hall"), at("bedroom", "Bedroom"), at("pooja", "Pooja")] },
  { id: "ceiling", name: "False ceilings", one: "False ceiling", text: "Light you do not see, wood overhead, and a fifth wall in colour.", groups: [made("light", "Hidden light", "cove", "panel", "lines", "round"), made("wood", "Wood", "slats", "beams"), made("classic", "Classic", "coffer", "tray")] },
  { id: "wardrobe", name: "Wardrobes", one: "Wardrobe", text: "Sliding, full height, lit or glossy, with the bedroom around them.", groups: [doors("sliding", "Sliding"), doors("flush", "Full height"), doors("curve", "Lit curve"), doors("gloss", "Glossy")] },
  { id: "tv", name: "TV walls", one: "TV wall", text: "The wall everyone looks at, from one marble slab to a whole library.", groups: [tagged("stone", "Marble and stone", "marble", "concrete", "travertine"), tagged("wood", "Wood", "teak", "walnut", "oak"), tagged("soft", "Arches and colour", "curves", "blush", "butter")] },
  { id: "front", name: "Front elevations", one: "Front elevation", text: "The street side of the same house in ten materials and nine countries.", groups: [tagged("modern", "Modern", "minimal", "industrial"), tagged("stone", "Stone and brick", "stone", "brick"), tagged("classic", "Classic", "classic"), tagged("colour", "Colour and clay", "terracotta", "blush", "limewash")] },
  { id: "pooja", name: "Pooja rooms", one: "Pooja room", text: "Marble, teak or a single ring of light.", groups: [] },
  { id: "bath", name: "Bathrooms", one: "Bathroom", text: "Travertine, zellige and black stone.", groups: [] },
];
export const kindOf = (id: string | null | undefined) => KINDS.find((k) => k.id === id);
