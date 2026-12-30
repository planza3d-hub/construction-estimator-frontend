// Real photos: the sections they are filed in, and turning one into a design
// that can be built. The ids are shared with the backend
// (backend/services/trends-service: looks.rs and words.json).
import type { RoomTrend, TrendDesign, TrendKind, Place } from "./types";
import { TRENDS } from "./designs";

export interface Look {
  id: string;
  source: string;
  title: string;
  /** Who took it, when the page says so. */
  by: string;
  article: string;
  link: string;
  published: string;
  /** Large, and the size for a card. */
  src: string;
  small: string;
  w: number;
  h: number;
  /** What it shows, the clearest first. */
  rooms: string[];
  topics: string[];
  kinds: string[];
  colours: [string, number][];
}
export interface Tick {
  id: string;
  name: string;
  count: number;
}
export interface LookPage {
  total: number;
  page_size: number;
  looks: Look[];
  topics: Tick[];
  countries: Tick[];
  kinds: Tick[];
  places: Tick[];
}
export interface LookRooms {
  total: number;
  magazines: number;
  /** New ones are being collected right now. */
  hanging: boolean;
  rooms: { id: RoomId; count: number; covers: Look[] }[];
}
export interface LookAsk {
  room?: string;
  also?: string;
  kind?: string;
  topic?: string;
  country?: string;
  /** One, or the colours of a combination with commas. */
  colour?: string;
  q?: string;
  like?: string;
  ids?: string;
  days?: number;
}

export type RoomId = TrendKind | "bedroom" | "dining" | "stairs" | "door" | "balcony" | "parking" | "utility" | "kids" | "study";
export interface RoomInfo {
  id: RoomId;
  name: string;
  /** In a sentence: "Use this kitchen". */
  one: string;
  text: string;
  /** The kind of our own designs that builds it, and where. */
  build: TrendKind;
  place?: Place;
}

export const ROOMS: RoomInfo[] = [
  { id: "kitchen", name: "Kitchens", one: "kitchen", text: "Italian handleless, islands, L-shapes and shakers, in real homes.", build: "kitchen" },
  { id: "tv", name: "Living & TV", one: "living room", text: "TV walls, fireplaces, bookcases and the sofas in front of them.", build: "tv" },
  { id: "wardrobe", name: "Wardrobes", one: "wardrobe", text: "Walk-in, sliding, hinged and glass, and the dressing tables beside them.", build: "wardrobe" },
  { id: "pooja", name: "Pooja rooms", one: "pooja room", text: "Marble mandirs, carved teak and backlit panels from Indian homes.", build: "pooja" },
  { id: "front", name: "Front elevations", one: "elevation", text: "Houses from the street: stone, timber, brick, screens and plain white.", build: "front" },
  { id: "floor", name: "Floorings", one: "floor", text: "Marble, herringbone, checkerboard and patterned tile. Choose the room, then the floor.", build: "floor" },
  { id: "ceiling", name: "False ceilings", one: "ceiling", text: "Hidden light, wood slats, beams and coffers.", build: "ceiling" },
  { id: "paint", name: "Paints & walls", one: "wall", text: "Rooms where the wall colour does the work.", build: "paint" },
  { id: "bedroom", name: "Bedrooms", one: "bedroom", text: "Headboard walls, platform beds and quiet corners.", build: "wardrobe" },
  { id: "bath", name: "Bathrooms", one: "bathroom", text: "Glass showers, free-standing tubs, vanities and powder rooms.", build: "bath" },
  { id: "dining", name: "Dining", one: "dining room", text: "Round tables, long tables and built-in corners.", build: "tv" },
  { id: "stairs", name: "Staircases", one: "staircase", text: "Floating, curved, glass and steel.", build: "floor", place: "living" },
  { id: "door", name: "Main doors", one: "entrance", text: "Solid wood, carved, glass and coloured doors, and the foyer behind them.", build: "paint", place: "living" },
  { id: "balcony", name: "Balconies & courtyards", one: "balcony", text: "Balconies, terraces, courtyards and pergolas.", build: "floor", place: "balcony" },
  { id: "parking", name: "Parking", one: "parking", text: "Car porches, garages and the paving in front of them.", build: "floor", place: "parking" },
  { id: "utility", name: "Utility & laundry", one: "utility room", text: "Laundries, pantries and store rooms that work hard.", build: "floor", place: "utility" },
  { id: "kids", name: "Kids’ rooms", one: "kids’ room", text: "Bunk beds, nurseries and places to play.", build: "wardrobe" },
  { id: "study", name: "Study", one: "study", text: "Desks by the window, libraries and work corners.", build: "paint", place: "living" },
];
export const roomInfo = (id: string | null | undefined) => ROOMS.find((r) => r.id === id);

const NAMES: Record<string, string> = {
  "kitchen/island": "With island", "kitchen/l-shape": "L-shaped", "kitchen/straight": "Straight", "kitchen/galley": "Parallel", "kitchen/handleless": "Italian handleless", "kitchen/shaker": "Shaker", "kitchen/wood": "Wood fronts", "kitchen/colour": "Coloured", "kitchen/dark": "Dark", "kitchen/open-shelves": "Open shelves",
  "tv/tv-wall": "TV wall", "tv/fireplace": "Fireplace", "tv/bookcase": "Bookcase", "tv/sofa": "Sofa corner", "tv/double-height": "Double height",
  "wardrobe/walk-in": "Walk-in", "wardrobe/sliding": "Sliding", "wardrobe/hinged": "Hinged", "wardrobe/glass": "Glass and light", "wardrobe/open": "Open", "wardrobe/dresser": "Dressing table",
  "pooja/marble": "Marble", "pooja/wood": "Carved wood", "pooja/backlit": "Backlit panel", "pooja/doors": "With doors", "pooja/wall": "Wall mounted",
  "bath/shower": "Glass shower", "bath/tub": "Bathtub", "bath/vanity": "Vanity", "bath/marble-bath": "Marble", "bath/colour-tile": "Coloured tile", "bath/powder": "Powder room",
  "bedroom/headboard": "Headboard wall", "bedroom/four-poster": "Four-poster", "bedroom/wood-bed": "Wood panelling", "bedroom/platform": "Platform bed", "bedroom/patterned": "Wallpaper",
  "dining/round": "Round table", "dining/long": "Long table", "dining/nook": "Built-in corner", "dining/stone-top": "Stone top",
  "stairs/floating": "Floating", "stairs/spiral": "Curved", "stairs/glass-rail": "Glass railing", "stairs/metal-rail": "Metal railing", "stairs/wood-stairs": "Wood", "stairs/storage": "With storage",
  "door/wood-door": "Solid wood", "door/carved": "Carved", "door/glass-door": "Glass and metal", "door/colour-door": "Coloured", "door/foyer": "Foyer",
  "balcony/balcony": "Balcony", "balcony/patio": "Patio", "balcony/courtyard": "Courtyard", "balcony/roof": "Roof garden", "balcony/pool": "With pool", "balcony/pergola": "Pergola",
  "parking/garage": "Garage door", "parking/carport": "Car porch", "parking/paving": "Paving", "parking/garage-inside": "Inside",
  "utility/laundry": "Laundry", "utility/pantry": "Pantry", "utility/mudroom": "Mudroom",
  "kids/bunk": "Bunk beds", "kids/nursery": "Nursery", "kids/play": "Playroom", "kids/single": "Single bed",
  "study/desk": "Desk", "study/library": "Library", "study/built-in": "Built-in",
  "front/flat-roof": "Modern flat roof", "front/stone-front": "Stone", "front/wood-front": "Timber", "front/brick-front": "Brick", "front/concrete-front": "Concrete", "front/white-front": "White villa", "front/screen": "Jaali and louvres", "front/sloped": "Sloping roof", "front/night": "Evening lights", "front/tropical-front": "Green balconies",
  "floor/marble-floor": "Marble", "floor/wood-floor": "Wood planks", "floor/herringbone": "Herringbone", "floor/checker": "Checkerboard", "floor/pattern-tile": "Patterned tile", "floor/terrazzo-floor": "Terrazzo", "floor/terracotta-floor": "Terracotta", "floor/concrete-floor": "Concrete", "floor/stone-floor": "Stone slabs",
  "ceiling/cove": "Hidden light", "ceiling/wood-ceiling": "Wood slats", "ceiling/beams": "Beams", "ceiling/coffered": "Coffered", "ceiling/vault": "Vaulted", "ceiling/colour-ceiling": "Coloured",
  "paint/green": "Green", "paint/blue-walls": "Blue", "paint/earth": "Earth tones", "paint/pink": "Pink", "paint/yellow": "Yellow", "paint/red": "Wine red", "paint/dark-walls": "Charcoal", "paint/mural": "Mural and wallpaper", "paint/texture": "Limewash",
};
export const kindName = (id: string) => NAMES[id] ?? id.split("/").pop()!.replace(/-/g, " ");
const PLACE_NAMES: Record<string, string> = { tv: "Living", bath: "Bathroom", door: "Hall and entrance", balcony: "Balcony", front: "Outside" };
export const placeName = (id: string) => PLACE_NAMES[id] ?? roomInfo(id)?.name ?? id;

export const SWATCHES: [string, string][] = [["Cream", "#ece2d2"], ["Sage", "#94a088"], ["Olive", "#6f7650"], ["Forest", "#2f5a41"], ["Aqua", "#85c3c8"], ["Navy", "#2c4463"], ["Wine", "#642733"], ["Terracotta", "#b4623f"], ["Blush", "#dba89f"], ["Butter", "#e6cb74"], ["Walnut", "#6b452b"], ["Charcoal", "#2b2c2e"]];

/** Same photo, heart in the list of saved things. */
export const savedId = (id: string) => `photo:${id}`;
export const photoIds = (saved: string[]) => saved.filter((s) => s.startsWith("photo:")).map((s) => s.slice(6));

const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
const light = (h: string) => {
  const [r, g, b] = rgb(h);
  return (0.3 * r + 0.59 * g + 0.11 * b) / 255;
};
const chroma = (h: string) => {
  const c = rgb(h);
  return (Math.max(...c) - Math.min(...c)) / 255;
};
const apart = (a: string, b: string) => Math.hypot(...rgb(a).map((v, i) => v - rgb(b)[i])) / 441;

/** The photo's own palette as a combination: `photo.base.second.accent.wood`. */
export function coloursOf(l: Look): string {
  const all = l.colours.map(([hex, share]) => ({ hex, share, l: light(hex), c: chroma(hex) }));
  const most = (f: (x: (typeof all)[number]) => number, from = all) => [...from].sort((a, b) => f(b) - f(a))[0]?.hex;
  // walls take the lightest of the large colours; a room painted in one colour keeps it
  const wall = l.rooms.includes("paint") ? most((x) => x.share * (0.35 + x.c)) : most((x) => (x.share >= 8 ? 1 : 0.4) * x.l);
  const base = wall ?? "#efe6d8";
  const rest = all.filter((x) => apart(x.hex, base) > 0.12);
  const second = most((x) => x.share / 60 + x.c, rest.filter((x) => x.l > 0.12)) ?? "#8c7352";
  const accent = most((x) => x.c * 1.4 + apart(x.hex, second) * 0.5, rest.filter((x) => apart(x.hex, second) > 0.1)) ?? "#b8935a";
  const wood = l.topics.includes("teak") ? "teak" : l.topics.includes("oak") || l.topics.includes("japandi") ? "oak" : "walnut";
  return ["photo", ...[base, second, accent].map((h) => h.slice(1)), wood].join(".");
}

const TAG: Record<string, string[]> = {
  "kitchen/island": ["island"], "kitchen/handleless": ["minimal", "IT"], "kitchen/shaker": ["classic"], "kitchen/wood": ["walnut", "oak", "teak"], "kitchen/dark": ["black"], "pooja/marble": ["marble"], "pooja/wood": ["teak"], "pooja/backlit": ["glow"],
  "front/stone-front": ["stone"], "front/brick-front": ["brick"], "front/concrete-front": ["concrete"], "front/white-front": ["cream", "minimal"], "front/wood-front": ["teak", "oak"], "front/flat-roof": ["minimal"], "front/tropical-front": ["tropical", "plants"],
  "floor/marble-floor": ["marble"], "floor/wood-floor": ["oak", "teak", "walnut"], "floor/herringbone": ["oak", "herringbone"], "floor/terrazzo-floor": ["terrazzo"], "floor/terracotta-floor": ["terracotta"], "floor/concrete-floor": ["concrete"], "floor/stone-floor": ["stone"], "floor/pattern-tile": ["tile", "maximal"], "floor/checker": ["classic", "black"],
  "ceiling/cove": ["glow"], "ceiling/wood-ceiling": ["fluted", "oak", "teak"], "ceiling/beams": ["teak", "tropical"], "ceiling/coffered": ["classic", "panel"], "bath/marble-bath": ["marble"], "bath/colour-tile": ["tile"],
};
const FLOOR: Record<string, string> = { "floor/marble-floor": "marble", "floor/wood-floor": "planks", "floor/herringbone": "herringbone", "floor/checker": "checker", "floor/pattern-tile": "pattern_tile", "floor/terrazzo-floor": "terrazzo", "floor/terracotta-floor": "terracotta", "floor/concrete-floor": "microcement", "floor/stone-floor": "kota" };
const PLACES: Record<string, Place> = { kitchen: "kitchen", bath: "bath", bedroom: "bedroom", kids: "bedroom", wardrobe: "bedroom", pooja: "pooja", utility: "utility", balcony: "balcony", parking: "parking", front: "parking" };

/** Our own design that comes closest to a photo; it is what gets built in the customer's room. */
export function nearest(l: Look, section?: RoomInfo): TrendDesign {
  const info = section && l.rooms.includes(section.id) ? section : (roomInfo(l.rooms[0]) ?? ROOMS[0]);
  const place = info.place ?? (["floor", "paint"].includes(info.build) ? l.rooms.map((r) => PLACES[r]).find(Boolean) : undefined);
  const tags = new Set([...l.topics, ...l.kinds.flatMap((k) => TAG[k] ?? [])]);
  const floor = l.kinds.map((k) => FLOOR[k]).find(Boolean);
  const score = (d: TrendDesign) => {
    const hits = d.tags.filter((t) => tags.has(t)).length / Math.sqrt(d.tags.length || 1) + (tags.has(d.country) ? 0.4 : 0);
    if (d.kind === "front") return hits;
    const lies = info.build === "floor" && floor && d.recipe.floor?.material.startsWith(floor) ? 3 : 0;
    const island = d.recipe.kitchen ? (l.kinds.includes("kitchen/island") === !!d.recipe.kitchen.island ? 0.8 : 0) : 0;
    return hits + lies + island + (place && (d as RoomTrend).place === place ? 4 : 0);
  };
  return TRENDS.filter((d) => d.kind === info.build).reduce((a, b) => (score(b) > score(a) ? b : a));
}
