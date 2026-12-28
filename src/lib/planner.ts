// The Plan maker: what the client is asked, what comes back, and small helpers.
import type { FloorPlan, ProjectIntake, Room } from "./types";
import { DIRS, type Dir } from "./compass";
import { formatIndian, m2ToSqft, sqftToM2 } from "./format";
import { polygonArea } from "./geometry";
import { normalizeIntake } from "./intake";

export type { Dir } from "./compass";

export interface Setbacks {
  front: number;
  back: number;
  /** Seen from the road. */
  left: number;
  right: number;
}
export type Side = "front" | "right" | "back" | "left";
export const SIDES: Side[] = ["front", "right", "back", "left"];

export type Parking = "none" | "bikes" | "car" | "two_cars";
export type Dining = "auto" | "separate" | "with_living";
export type WishRoom =
  | "living" | "dining" | "kitchen" | "master_bedroom" | "bedrooms" | "bathrooms" | "pooja"
  | "study" | "utility" | "store" | "family" | "parking" | "balcony" | "stairs";
export interface Wish {
  room: WishRoom;
  /** −1 smaller, 0 as usual, 1 bigger, 2 much bigger. */
  size: number;
  side: Side | null;
}

/** Everything asked from the client. Lengths in metres. */
export interface Brief {
  plot_width: number;
  plot_depth: number;
  facing: Dir;
  state_code: string;
  city: string;
  setbacks: Setbacks | null;
  /** Of the road in front, m; null = not given. */
  road_width: number | null;
  /** Own floor area ratio and largest ground cover (%), instead of the usual ones. */
  far: number | null;
  cover: number | null;
  floors: number;
  home_per_floor: boolean;
  bedrooms: number;
  bathrooms: number;
  ground_bedroom: boolean;
  /** Of all floors together, m²; null = whatever fits. */
  built_up: number | null;
  parking: Parking;
  vastu: boolean;
  dining: Dining;
  pooja: boolean;
  study: boolean;
  utility: boolean;
  store: boolean;
  family: boolean;
  sitout: boolean;
  lift: boolean;
  balconies: number;
  roof_stairs: boolean;
  site_works: boolean;
  wishes: Wish[];
}

/** How much a place lets one build on the plot. */
export interface AreaLimit {
  /** Floor area ÷ plot area; null = no such limit there. */
  far: number | null;
  /** % of the plot. */
  cover: number | null;
  place: string;
  source: string;
  link: string;
  /** The road counts there and was not given: a 9 m one was assumed. */
  road_assumed: boolean;
  /** Stairs and lifts are not counted. */
  stairs_free: boolean;
}
export interface Usual {
  /** null = we hold no figure for this place. */
  limit: AreaLimit | null;
  setbacks: Setbacks;
  place: string;
  source: string;
  link: string;
  /** Read in the rules of that place, not a general figure. */
  sure: boolean;
}

export type Saved = { [key: string]: unknown };
export interface VastuPoint {
  room: string;
  floor: string;
  place: string;
  mark: "good" | "fair" | "avoid";
  why: string;
}
export interface Choice {
  id: string;
  label: string;
  labels: string[];
  plans: FloorPlan[];
  house: { x: number; y: number; width: number; depth: number };
  /** m², all floors. */
  built_up: number;
  /** Per cent of the plot under the house. */
  cover: number;
  /** Counted floor area ÷ plot area. */
  far?: number;
  checks: { text: string; ok: boolean }[];
  notes: string[];
  vastu: VastuPoint[];
  vastu_score: number;
  saved: Saved;
}
export interface Advice {
  text: string;
  change?: Partial<Brief> | null;
}
export interface Suggestion {
  choices: Choice[];
  setbacks: Setbacks;
  usual: Usual;
  sides: [Dir, Dir, Dir, Dir];
  buildable: number;
  advice: Advice[];
  tried: number;
  left_out?: string | null;
  /** Rooms that could not get bigger or smaller as asked, in words. */
  not_done?: string[];
}
export interface Understood {
  brief: Brief;
  understood: string[];
  not_possible: string[];
}

// ---------------------------------------------------------------- lengths

export const FT = 0.3048;
export type Unit = "ft" | "m";
/** Metres as a figure to type in: 9.144 → 30. */
export const toUnit = (m: number, u: Unit): number => Math.round((u === "ft" ? m / FT : m) * 100) / 100;
export const fromUnit = (v: number, u: Unit): number => (u === "ft" ? v * FT : v);
export const areaText = (m2: number, u: Unit): string => (u === "ft" ? `${formatIndian(Math.round(m2ToSqft(m2)))} sq ft` : `${formatIndian(m2, 1)} m²`);
/** "30 × 40 ft" */
export const plotText = (w: number, d: number, u: Unit): string => `${short(w, u)} × ${short(d, u)} ${u}`;
/** Whole feet where they are whole, else feet and inches: 9.144 → 30 ft. */
export const short = (m: number, u: Unit): string => {
  const v = toUnit(m, u);
  return Number.isInteger(v) ? `${v}` : v.toFixed(u === "ft" ? 1 : 2);
};

export const PLOTS: [number, number][] = [[20, 30], [20, 40], [30, 40], [30, 50], [40, 60], [50, 80]];

/** Sides for a plot of which only the area is known: a usual size, else 3 : 4. */
export function sidesForArea(sqft: number): [number, number] {
  const usual = PLOTS.find(([w, d]) => Math.abs(w * d - sqft) < 0.5);
  if (usual) return usual;
  // 10,000 sq ft is 100 × 100 to everyone
  const side = Math.round(Math.sqrt(sqft));
  if (side >= 50 && side % 10 === 0 && Math.abs(side * side - sqft) < 0.5) return [side, side];
  const w = Math.max(15, Math.round(Math.sqrt(sqft * 0.75)));
  // not rounded: the area must stay the one typed in
  return [w, sqft / w];
}

// ---------------------------------------------------------------- the form

export const DEFAULT_BRIEF: Brief = {
  plot_width: 30 * FT,
  plot_depth: 40 * FT,
  facing: "E",
  state_code: "",
  city: "",
  setbacks: null,
  road_width: null,
  far: null,
  cover: null,
  floors: 2,
  home_per_floor: false,
  bedrooms: 3,
  bathrooms: 3,
  ground_bedroom: false,
  built_up: null,
  parking: "car",
  vastu: true,
  dining: "auto",
  pooja: true,
  study: false,
  utility: true,
  store: false,
  family: false,
  sitout: false,
  lift: false,
  balconies: 1,
  roof_stairs: true,
  site_works: true,
  wishes: [],
};

// ---------------------------------------------------------------- how big, and what fits in it

/** Filled in from the plot and the wanted area, until the client says otherwise. */
export const AUTO = ["built_up", "bedrooms", "bathrooms", "balconies", "study", "family", "store", "sitout", "pooja", "utility", "parking"] as const;
export type Auto = (typeof AUTO)[number];

/** Ground inside the setbacks, m². */
export const groundFor = (b: Pick<Brief, "plot_width" | "plot_depth">, s: Setbacks): number => Math.max(0, b.plot_width - s.left - s.right) * Math.max(0, b.plot_depth - s.front - s.back);

/** What counts here: the client's own figures before the usual ones. Areas in m², covered parking not counted. */
export function limitsFor(b: Brief, usual: Usual | undefined): Limits {
  const plot = b.plot_width * b.plot_depth;
  const far = b.far ?? usual?.limit?.far ?? null;
  const cover = b.cover ?? usual?.limit?.cover ?? null;
  return { far, cover, total: far === null ? null : far * plot, ground: cover === null ? null : (cover / 100) * plot };
}
export interface Limits {
  far: number | null;
  cover: number | null;
  total: number | null;
  ground: number | null;
}

/** Share of the plot a comfortable house covers: small plots are used up, large ones keep a garden. */
const COVER: [number, number][] = [[800, 0.78], [1500, 0.68], [2400, 0.55], [4000, 0.48], [6500, 0.4]];
function coverFor(sqft: number): number {
  const i = COVER.findIndex(([a]) => sqft <= a);
  if (i === 0) return COVER[0][1];
  if (i < 0) return COVER[COVER.length - 1][1];
  const [[a, x], [b, y]] = [COVER[i - 1], COVER[i]];
  return x + ((y - x) * (sqft - a)) / (b - a);
}

/** What the rooms of one family fill without becoming halls, by floors (sq ft). */
const FILLS = [4000, 6800, 6900, 7300];
/** The same with the rooms that large homes have besides: theatre, gym, library, dressing rooms. */
const FILLS_LARGE = [5600, 10000, 10400, 11000];

export interface HomeSize {
  label: string;
  /** All floors, m². */
  area: number;
}
/** Sizes that suit this very plot. */
export function homeSizes(b: Brief, s: Setbacks, l?: Limits): { most: number; sizes: HomeSize[] } {
  const ground = Math.min(groundFor(b, s), l?.ground ?? Infinity);
  const plot = b.plot_width * b.plot_depth;
  const lawful = l?.total ? (l.total / b.floors) * 0.99 : Infinity;
  // whole steps of 50 sq ft
  const step = (m2: number) => Math.max(50, Math.floor(m2ToSqft(m2 * b.floors) / 50) * 50) / m2ToSqft(1);
  const fills = sqftToM2(b.home_per_floor ? 3400 : FILLS[Math.min(b.floors, 4) - 1] / b.floors);
  const usual = Math.min(ground * 0.95, plot * coverFor(m2ToSqft(plot)), fills * 0.88, lawful);
  const large = Math.min(ground * 0.97, usual * 1.35, b.home_per_floor ? fills : sqftToM2(FILLS_LARGE[Math.min(b.floors, 4) - 1] / b.floors), lawful);
  const sizes = [{ label: "Compact", area: step(usual * 0.7) }, { label: "Comfortable", area: step(usual) }];
  if (large > usual * 1.08) sizes.push({ label: "Large", area: step(large) });
  return { most: Math.min(ground * b.floors, l?.total ?? Infinity), sizes };
}

/** The rooms that usually go into a home of this size. */
export function roomsFor(b: Brief): Partial<Brief> {
  if (b.built_up === null) return {};
  const a = m2ToSqft(b.built_up) / (b.home_per_floor ? b.floors : 1);
  const usual = [700, 1150, 2200, 3400, 5600, 7500].filter((x) => a >= x).length + 1;
  // a tiny narrow plot: the stairs take most of what a second bathroom would need
  const tiny = b.plot_width < 5.2 && b.plot_width * b.plot_depth < 65;
  const bedrooms = Math.min(usual, tiny ? 2 : 8, b.floors === 1 || b.home_per_floor ? 4 : b.floors === 2 ? 6 : 8);
  return {
    bedrooms,
    bathrooms: tiny ? 1 : bedrooms + (a >= 2400 ? 1 : 0),
    balconies: b.floors === 1 || tiny ? 0 : a >= 3500 ? 3 : a >= 2000 ? 2 : 1,
    study: a >= 2400,
    family: b.floors > 1 && a >= 2600,
    store: a >= 3000,
    sitout: a >= 2200,
    // a narrow house needs its width for the stairs and the way past them
    pooja: a >= (b.plot_width < 5.6 ? 1300 : 900),
    utility: a >= (b.plot_width < 5.6 ? 1300 : 900),
    // a car takes 150 sq ft of the ground floor
    parking: m2ToSqft(b.built_up / b.floors) < 600 ? "bikes" : m2ToSqft(b.built_up) >= 4500 && b.plot_width >= 13 ? "two_cars" : "car",
  };
}

/** The brief as shown and sent: everything not set by the client follows the plot. */
export function fillBrief(b: Brief, own: readonly Auto[], s: Setbacks | undefined, l?: Limits): Brief {
  let out = b;
  if (!own.includes("built_up")) out = { ...out, built_up: s ? homeSizes(out, s, l).sizes[1].area : null };
  const rooms = Object.entries(roomsFor(out)).filter(([k]) => !own.includes(k as Auto));
  out = { ...out, ...Object.fromEntries(rooms) };
  // own bedrooms: the bathrooms go along until they are chosen too
  if (own.includes("bedrooms") && !own.includes("bathrooms")) out = { ...out, bathrooms: out.bedrooms + (out.bathrooms > (roomsFor(out).bedrooms ?? 0) ? 1 : 0) };
  return out.floors === 1 ? { ...out, family: false } : out;
}

/** What the client (or Claude for the client) set by hand in `b`, on top of `own`. */
export function ownIn(b: Brief, own: readonly Auto[], s: Setbacks | undefined, l?: Limits): Auto[] {
  const auto = fillBrief(b, own, s, l);
  return AUTO.filter((k) => own.includes(k) || auto[k] !== b[k]);
}

const KEY = "ce.planner";
export function loadBrief(): { brief: Brief; unit: Unit; own: Auto[] } {
  try {
    const kept = JSON.parse(window.localStorage.getItem(KEY) ?? "") as { brief?: Partial<Brief>; unit?: Unit; own?: Auto[] };
    return { brief: { ...DEFAULT_BRIEF, ...kept.brief, wishes: [] }, unit: kept.unit === "m" ? "m" : "ft", own: AUTO.filter((k) => kept.own?.includes(k)) };
  } catch {
    return { brief: DEFAULT_BRIEF, unit: "ft", own: [] };
  }
}
export function keepBrief(brief: Brief, unit: Unit, own: Auto[]): void {
  window.localStorage.setItem(KEY, JSON.stringify({ brief, unit, own }));
}

/** What a side of the plot looks towards, for a road on the `facing` side. */
export const sideDir = (facing: Dir, side: Side): Dir => DIRS[(DIRS.indexOf(facing) + { front: 0, right: 3, back: 2, left: 1 }[side]) % 4];

/** What is wrong with the figures, before the server is asked. */
export function briefProblem(b: Brief): string | null {
  if (!(b.plot_width >= 3.6 && b.plot_width <= 60) || !(b.plot_depth >= 6 && b.plot_depth <= 90)) return "Give a plot between 12 and 195 ft wide and between 20 and 295 ft deep.";
  if (b.built_up !== null && !(b.built_up >= 20)) return "Give the area to build, or choose one of the sizes.";
  return null;
}

export const floorsText = (n: number): string => (n === 1 ? "Ground floor only" : `Ground + ${n - 1}`);

/** "3 BHK · 2 floors · car" */
export function briefText(b: Brief, u: Unit): string {
  return [plotText(b.plot_width, b.plot_depth, u), b.built_up !== null ? `${areaText(b.built_up, u)} home` : "", `${b.bedrooms} BHK${b.home_per_floor ? " on every floor" : ""}`, b.floors === 1 ? "1 floor" : `${b.floors} floors`, b.vastu ? "vastu" : ""].filter(Boolean).join(" · ");
}

// ---------------------------------------------------------------- wishes about one room

export const WISH_NAME: Record<WishRoom, string> = {
  living: "Living room", dining: "Dining", kitchen: "Kitchen", master_bedroom: "Master bedroom", bedrooms: "Bedrooms", bathrooms: "Bathrooms", pooja: "Pooja",
  study: "Study", utility: "Utility", store: "Store", family: "Family lounge", parking: "Parking", balcony: "Balcony", stairs: "Stairs",
};

export function wishRoomOf(r: Room): WishRoom | null {
  const name = r.name.toLowerCase();
  if (name.includes("toilet") || name.includes("bath")) return "bathrooms";
  if (name.includes("master")) return "master_bedroom";
  if (name.includes("bedroom")) return "bedrooms";
  if (name.includes("family")) return "family";
  if (name.includes("stairs")) return "stairs";
  if (name.includes("parking")) return "parking";
  if (name.includes("balcony")) return "balcony";
  return (["living", "dining", "kitchen", "pooja", "study", "utility", "store"] as const).find((k) => name.includes(k)) ?? null;
}

export function withWish(b: Brief, room: WishRoom, change: { by?: number; side?: Side }): Brief {
  const was = b.wishes.find((w) => w.room === room) ?? { room, size: 0, side: null };
  const now: Wish = { room, size: Math.max(-1, Math.min(2, was.size + (change.by ?? 0))), side: change.side ?? was.side };
  const rest = b.wishes.filter((w) => w.room !== room);
  return { ...b, wishes: now.size || now.side ? [...rest, now] : rest };
}

/** "Kitchen: 82 → 98 sq ft, now south-east" */
export function roomChange(at: { was: Choice; name: string; wish: WishRoom; sized: boolean }, now: Choice, u: Unit): string | undefined {
  const find = (c: Choice) => {
    const all = c.plans.flatMap((p) => p.rooms).filter((r) => wishRoomOf(r) === at.wish);
    return all.find((r) => r.name === at.name) ?? all[0];
  };
  const [a, b] = [find(at.was), find(now)];
  if (!a || !b) return undefined;
  const size = [a, b].map((r) => areaText(polygonArea(r.polygon), u));
  const [m, n] = [a, b].map((r) => polygonArea(r.polygon));
  if (at.sized && Math.abs(n - m) < m * 0.02) return `${b.name} stays at ${size[1]}. This plan leaves no more room for that change.`;
  const place = [at.was, now].map((c, i) => c.vastu.find((v) => v.room === [a, b][i].name)?.place);
  return [`${b.name}: ${size[0] === size[1] ? size[0] : `${size[0]} → ${size[1]}`}`, place[1] && place[0] !== place[1] ? `now in the ${place[1]}` : ""].filter(Boolean).join(", ");
}

export function wishText(w: Wish, facing: Dir, dirWord: (d: Dir) => string): string {
  const size = w.size < 0 ? "smaller" : w.size === 1 ? "bigger" : w.size > 1 ? "much bigger" : "";
  const side = w.side ? `at the ${w.side} (${dirWord(sideDir(facing, w.side)).toLowerCase()})` : "";
  return [WISH_NAME[w.room], [size, side].filter(Boolean).join(", ")].join(": ");
}

// ---------------------------------------------------------------- a project from an option

export function intakeFor(defaults: ProjectIntake, b: Brief, c: Choice): ProjectIntake {
  const i = normalizeIntake(defaults);
  return {
    ...i,
    location: { ...i.location, state_code: b.state_code || i.location.state_code, city: b.city || i.location.city },
    property: { ...i.property, units: b.home_per_floor ? b.floors : 1 },
    building: { ...i.building, floors_above_ground: c.plans.reduce((n, p) => n + Math.max(1, p.levels), 0), lifts: b.lift ? 1 : 0 },
  };
}
