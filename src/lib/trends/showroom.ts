// The rooms and the house the trends are shown in, and fitting a trend to a
// real room.
import type { CustomPart, CustomPiece, FloorPlan, OpeningKind, PlacedObject, Point, ProjectIntake, Room } from "@/lib/types";
import { emptyPlan, polygonArea } from "@/lib/geometry";
import { catalogItem } from "@/lib/design/catalog";
import { usualPieces } from "@/lib/design/auto-furnish";
import { applyDesign, tidyDesign } from "@/lib/design/room-design";
import { FRONT_LOOKS } from "@/lib/design/front-looks";
import { applyFront } from "@/lib/design/front-apply";
import { measureFront } from "@/lib/design/front-sheet";
import { storeys } from "@/lib/design/storeys";
import { heightsFromIntake } from "@/components/plan3d/model";
import HOUSE from "./house.json";
import type { Piece, Place, Recipe, RoomTrend, TrendDesign } from "./types";

type Side = "s" | "e" | "n" | "w";
interface Hall {
  /** Inner size. */
  w: number;
  d: number;
  kind: string;
  height: number;
  /** Doors and windows: wall, kind, middle along the wall, width, height, sill. */
  open: [Side, OpeningKind, number, number, number, number][];
  /** What stands there anyway: a car, the washing machine. */
  props?: Partial<PlacedObject>[];
}

const box = (x: number, y: number, z: number, w: number, h: number, d: number, material: string, color: string, shape = "box"): CustomPart => ({ tilt: 0, turn: 0, lean: 0, shape, x, y, z, w, h, d, material, color });
const BENCH: CustomPart[] = [
  ...[-0.6, 0.6].flatMap((x) => [-0.25, 0.25].map((z) => box(x, 0, z, 0.05, 0.4, 0.05, "teak", "#8a5630"))),
  box(0, 0.36, 0, 1.3, 0.05, 0.6, "teak", "#8a5630"),
  box(0, 0.41, 0.02, 1.22, 0.13, 0.54, "linen", "#efe6d4", "soft"),
  box(0, 0.44, -0.27, 1.3, 0.36, 0.04, "teak", "#8a5630"),
  box(-0.36, 0.52, -0.14, 0.42, 0.36, 0.15, "linen", "#c98a4c", "soft"),
  box(0.36, 0.52, -0.14, 0.42, 0.36, 0.15, "linen", "#efe6d4", "soft"),
];
const SHELVES: CustomPart[] = [
  ...[0, 0.86, 1.3, 1.74].map((y) => box(0, y + (y ? 0 : 0.84), 0, 1.5, 0.035, y ? 0.32 : 0.4, "oak", "#c19b6d")),
  box(0, 0.06, 0, 1.46, 0.78, 0.38, "matte", "#dfe3da"),
  box(0, 0.06, 0.192, 0.006, 0.78, 0.004, "paint", "#9aa096"),
  box(-0.45, 1.335, 0, 0.36, 0.24, 0.26, "weave", "#c7a678", "soft"),
  box(0.05, 1.335, 0, 0.36, 0.2, 0.26, "weave", "#c7a678", "soft"),
  box(0.48, 1.335, 0, 0.3, 0.14, 0.24, "linen", "#efe9dd", "soft"),
  box(-0.4, 0.895, 0.02, 0.12, 0.26, 0.12, "glass", "#cfe0dc", "cylinder"),
  box(-0.2, 0.895, 0.02, 0.1, 0.2, 0.1, "paint", "#8f9c85", "cylinder"),
  box(0.3, 0.895, 0, 0.5, 0.13, 0.28, "linen", "#f3efe6", "soft"),
];

const HALLS: Record<Place, Hall> = {
  kitchen: { w: 5.4, d: 4.6, kind: "kitchen", height: 3.1, open: [["s", "door", 0.8, 1, 2.2, 0], ["w", "window", 1.6, 1.8, 1.9, 0.4]] },
  living: { w: 6.6, d: 5, kind: "living", height: 3.1, open: [["w", "opening", 0.75, 1.1, 2.3, 0], ["e", "sliding_door", 2.5, 3, 2.4, 0]] },
  bedroom: { w: 5.6, d: 4.4, kind: "bedroom", height: 3.05, open: [["s", "door", 0.7, 0.95, 2.2, 0], ["e", "window", 2.1, 2.2, 2.1, 0.35]] },
  pooja: { w: 3.6, d: 4, kind: "pooja", height: 3, open: [["e", "door", 0.7, 1, 2.2, 0], ["w", "window", 2.4, 1, 1.9, 0.5]] },
  bath: { w: 4.2, d: 3.2, kind: "bathroom", height: 2.9, open: [["w", "door", 0.6, 0.85, 2.1, 0], ["e", "window", 0.95, 1.1, 1.1, 1.3]] },
  utility: { w: 3.2, d: 2.6, kind: "utility", height: 2.9, open: [["w", "door", 0.6, 0.85, 2.1, 0], ["e", "window", 1.3, 1.1, 1.2, 1.15]], props: [{ item: "washing-machine", x: 0.6, y: 2.25, rotation: 0 }, { item: "custom-piece", x: 2.35, y: 2.38, rotation: 0, width: 1.5, depth: 0.4, height: 2, label: "Oak shelves", material: "teak", color: "#8a5630", style: "design:custom", parts: SHELVES }] },
  balcony: { w: 4.6, d: 2.5, kind: "balcony", height: 2.9, open: [["s", "opening", 2.3, 4.2, 2.45, 0], ["n", "sliding_door", 1.6, 2, 2.2, 0]], props: [{ item: "potted-plant", x: 4.15, y: 2.05, rotation: 0, material: "paint", color: "#b9694a", style: "design:palm" }, { item: "custom-piece", x: 3.15, y: 2.05, rotation: 0, width: 1.3, depth: 0.62, height: 0.8, label: "Teak bench", material: "teak", color: "#8a5630", style: "design:custom", parts: BENCH }, { item: "potted-plant", x: 0.4, y: 2.1, rotation: 0, material: "paint", color: "#e8e4dc", style: "design:leafy" }] },
  parking: { w: 6.4, d: 7, kind: "parking", height: 3, open: [["s", "opening", 3.2, 5.8, 2.6, 0]], props: [{ item: "custom-piece", x: 5.2, y: 6.62, rotation: 0, width: 1.3, depth: 0.62, height: 0.8, label: "Teak bench", material: "teak", color: "#8a5630", style: "design:custom", parts: BENCH }, { item: "potted-plant", x: 5.9, y: 5.2, rotation: 0, material: "paint", color: "#b9694a", style: "design:palm" }, { item: "potted-plant", x: 0.55, y: 4.6, rotation: 0, material: "paint", color: "#6d6a64", style: "design:leafy" }] },
};
const PLACE: Record<RoomTrend["kind"], Place> = { kitchen: "kitchen", tv: "living", wardrobe: "bedroom", pooja: "pooja", bath: "bath", floor: "living", ceiling: "living", paint: "living" };
export const placeOf = (t: RoomTrend): Place => t.place ?? PLACE[t.kind];

const T = 0.2;
const ROOM = "show-room";

function hall(h: Hall): FloorPlan {
  const [w, d] = [h.w, h.d];
  const m = T / 2;
  const wall = (id: Side, x0: number, y0: number, x1: number, y1: number) => ({ id, start: { x: x0, y: y0 }, end: { x: x1, y: y1 }, thickness: T, kind: "external" as const, height: null });
  return {
    ...emptyPlan("Showroom", 1),
    id: "show",
    walls: [wall("s", -m, -m, w + m, -m), wall("e", w + m, -m, w + m, d + m), wall("n", w + m, d + m, -m, d + m), wall("w", -m, d + m, -m, -m)],
    openings: h.open.map(([side, kind, at, width, height, sill], i) => ({ id: `o${i}`, wall_id: side, kind, tag: null, position: at + m, width, height, sill })),
    rooms: [{ id: ROOM, name: "Showroom", kind: h.kind, polygon: [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: d }, { x: 0, y: d }] }],
    objects: [],
    designs: [],
  };
}

/** Where our own pieces stand in the showroom: x, y of their middle and turn. */
const STAND: Record<string, [number, number, number]> = {
  "pooja-unit": [1.8, 3.6, 0],
  basin: [1.75, 2.9, 0],
  shower: [3.55, 2.7, 0],
  bathtub: [3.6, 0.95, 90],
};

const custom = (p: Piece, x: number, y: number, turn: number): CustomPiece => ({ name: p.name, near: "room", x, y, turn, mount: p.mount ?? "floor", elevation: 0, width: 0, depth: 0, height: 0, model: "", material: "paint", color: "#ffffff", parts: p.parts });

/** A room nobody has designed yet: painted walls, a flat ceiling, the floor of the requirements. */
const AS_BUILT: Recipe = {
  summary: "",
  references: [],
  wall: { material: "paint", color: "#f3eee4" },
  feature: { place: "none", style: "plain", material: "paint", color: "#f3eee4", centre: null, glow: false },
  floor: null,
  ceiling: { style: "plain", color: "#fcfbf8", glow: false, spots: false },
  light: { tone: "warm", fixture: "none" },
  curtain: { style: "none", color: "#f1ece2" },
  accent: "#a5673f",
  furniture: [],
};

const smaller = (p: Piece, k: number): Piece => ({ ...p, parts: p.parts.map((q) => ({ ...q, x: q.x * k, y: q.y * k, z: q.z * k, w: q.w * k, h: q.h * k, d: q.d * k })) });

export interface Fitted {
  recipe: Recipe;
  /** Pieces the room has no place for. */
  without: string[];
  /** Share of the shown size the own pieces are made in, 1 when they fit as shown. */
  size: number;
}

/** The recipe with its own pieces at home in this room: made smaller, down to a half, when the room asks for it. */
export function recipeFor(t: RoomTrend, plan: FloorPlan, room: Room, clear = 2.7): Fitted {
  if (t.part || !t.pieces?.length) return { ...fitting(t, plan, room), size: 1 };
  const names = t.pieces.map((p) => p.name);
  let best: Fitted | null = null;
  let gone = Infinity;
  for (const size of [1, 0.88, 0.76, 0.65, 0.55]) {
    const got = fitting({ ...t, pieces: t.pieces.map((p) => smaller(p, size)) }, plan, room);
    const { left } = applyDesign(plan, tidyDesign({ ...got.recipe, room_id: room.id }), clear);
    const missing = names.filter((n) => got.without.includes(n) || left.includes(n)).length;
    if (missing < gone) [best, gone] = [{ ...got, size }, missing];
    if (!missing) break;
  }
  return best!;
}

function fitting(t: RoomTrend, plan: FloorPlan, room: Room): Omit<Fitted, "size"> {
  if (t.part) {
    // the room keeps everything else it has
    const now: Recipe = plan.designs?.find((d) => d.room_id === room.id) ?? AS_BUILT;
    const r = t.recipe;
    const part = t.part === "floor" ? { floor: r.floor } : t.part === "ceiling" ? { ceiling: r.ceiling, light: r.light } : { wall: r.wall, feature: { ...r.feature, place: placeOf(t) === "bedroom" ? (room.kind === "bedroom" ? r.feature.place : ("none" as const)) : room.kind === "living" || room.kind === "hall" ? r.feature.place : ("none" as const) }, curtain: r.curtain, ceiling: { ...now.ceiling, color: r.ceiling.color } };
    return { recipe: { ...now, ...part }, without: [] };
  }
  if (!t.pieces?.length) return { recipe: t.recipe, without: [] };
  const own = plan.objects?.length ? { ...plan, objects: [] } : plan;
  const usual = usualPieces(own, room);
  const made: CustomPiece[] = [];
  const without: string[] = [];
  const free = usual.filter((u) => !t.pieces!.some((p) => p.at === u.model));
  for (const p of t.pieces) {
    const spot = usual.find((u) => u.model === p.at);
    if (spot) made.push(custom(p, spot.x, spot.y, spot.turn));
    else without.push(p.name);
  }
  return { recipe: { ...t.recipe, custom: [...made, ...free] }, without };
}

export interface View {
  p: Point;
  yaw: number;
  pitch: number;
}
const see = (x: number, y: number, to: [number, number], pitch: number): View => ({ p: { x, y }, yaw: Math.atan2(-(to[0] - x), to[1] - y), pitch });
const VIEWS: Partial<Record<Place, View>> = {
  pooja: see(1.4, 0.85, [1.75, 3.6], -0.12),
  bath: see(0.75, 0.3, [2.45, 2.4], -0.14),
};
/** Looking down at a floor. */
const DOWN: Record<Place, View> = {
  living: see(0.5, 0.5, [4.4, 4.2], -0.3),
  bedroom: see(5.2, 1, [2.2, 2.9], -0.34),
  kitchen: see(0.45, 4.05, [3.9, 1.3], -0.3),
  pooja: see(0.5, 0.4, [2.4, 3.4], -0.3),
  bath: see(0.5, 0.35, [2.6, 2.5], -0.38),
  utility: see(2.9, 0.3, [1.1, 2.3], -0.42),
  balcony: see(0.4, 0.4, [3.6, 1.9], -0.34),
  parking: see(0.7, 0.3, [3.2, 5], -0.3),
};
/** From beside the bed at the shutters. */
const WARDROBE = see(0.5, 3.7, [4.35, 0.75], -0.12);
/** Looking up a little, from the corner with the longest view. */
const UP: Partial<Record<Place, View>> = {
  living: see(0.5, 0.5, [4.4, 4], 0.2),
  bedroom: see(5.2, 0.95, [2, 3.3], 0.18),
  kitchen: see(0.45, 4.05, [3.9, 1.3], 0.14),
};

/** Across the room at the television wall, from beside the sofa and a little towards the window. */
function atTelevision(plan: FloorPlan, h: Hall): View | null {
  const tv = plan.objects?.find((o) => o.item === "tv-unit");
  if (!tv || !plan.designs?.some((d) => d.feature.place === "tv" || d.furniture.some((f) => f.item === "tv-unit" && f.style === "wall"))) return null;
  const a = (tv.rotation * Math.PI) / 180;
  const ahead = { x: Math.sin(a), y: -Math.cos(a) };
  const y = Math.min(h.d - 0.45, Math.max(0.45, tv.y + ahead.y * 5));
  // the corner with nothing tall in front of the lens
  const room = (x: number) => Math.min(3, ...plan.objects!.filter((o) => (o.height ?? 0) > 1.2 && (o.elevation ?? 0) < 1).map((o) => Math.hypot(o.x - x, o.y - y)));
  const [left, right] = [0.45, h.w - 0.45];
  const x = room(left) >= room(right) ? left : right;
  return see(x, y, [tv.x + (x === left ? 0.35 : -0.35), tv.y - ahead.y * 0.2], -0.09);
}

export interface Show {
  plans: FloorPlan[];
  intake: ProjectIntake;
  /** Seen from inside a room, or a house seen from the street. */
  inside: boolean;
  /** Where to stand first; the walk finds the best place itself when there is none. */
  view: View | null;
}

const intakeWith = (height: number) => ({ building: { plinth_height: 0.45, ground_floor_height: height, typical_floor_height: height } }) as unknown as ProjectIntake;

/** The design built for showing. */
export function showOf(t: TrendDesign): Show {
  if (t.kind === "front") {
    const plans = HOUSE as unknown as FloorPlan[];
    const intake = intakeWith(3.15);
    const sheet = measureFront(storeys(plans, intake), heightsFromIntake(intake));
    const look = FRONT_LOOKS.find((l) => l.id === t.look);
    return { plans: sheet && look ? applyFront(plans, look.make(sheet)) : plans, intake, inside: false, view: null };
  }
  const place = placeOf(t);
  const h = HALLS[place];
  const pieces = (t.pieces ?? []).flatMap((p) => (STAND[p.at] ? [custom(p, ...STAND[p.at])] : []));
  const design = tidyDesign({ ...t.recipe, ...(pieces.length ? { custom: pieces } : {}), room_id: ROOM });
  const bare = applyDesign(hall(h), design, h.height - 0.125).plan;
  // what stands there anyway comes last: putting a design in clears earlier looks
  const props = (h.props ?? []).map((o, i) => ({ id: `p${i}`, width: catalogItem(o.item!)!.w, depth: catalogItem(o.item!)!.d, ...o }) as PlacedObject);
  const plan = props.length ? { ...bare, objects: [...bare.objects!, ...props] } : bare;
  return { plans: [plan], intake: intakeWith(h.height), inside: true, view: (t.kind === "wardrobe" ? WARDROBE : t.kind === "floor" ? DOWN[place] : t.kind === "ceiling" ? UP[place] : VIEWS[place]) ?? (place === "living" ? atTelevision(plan, h) : null) };
}

/** Rooms of a home this kind of design can go into, the largest first. */
export function roomsFor(kind: TrendDesign["kind"], plans: FloorPlan[], place?: Place): { plan: FloorPlan; room: Room; area: number }[] {
  const fits: Record<string, (r: Room) => boolean> = {
    kitchen: (r) => r.kind === "kitchen",
    tv: (r) => r.kind === "living" || r.kind === "hall",
    wardrobe: (r) => r.kind === "bedroom",
    pooja: (r) => r.kind === "pooja",
    bath: (r) => r.kind === "toilet" || r.kind === "bathroom",
  };
  const open = ["balcony", "terrace", "verandah"];
  const never = ["duct", "lift", "staircase", "stairs", "open"];
  const dry = (r: Room) => ![...open, ...never, "toilet", "bathroom", "utility", "parking"].includes(r.kind);
  const floors: Record<Place, (r: Room) => boolean> = {
    living: dry,
    bedroom: dry,
    kitchen: (r) => dry(r) || r.kind === "utility",
    pooja: dry,
    bath: (r) => ["toilet", "bathroom", "utility"].includes(r.kind),
    utility: (r) => ["toilet", "bathroom", "utility", ...open].includes(r.kind),
    balcony: (r) => open.includes(r.kind),
    parking: (r) => r.kind === "parking" || r.kind === "garage",
  };
  const ok = kind === "floor" ? floors[place ?? "living"] : kind === "ceiling" || kind === "paint" ? dry : fits[kind];
  // the room it was drawn for comes first
  const same = (r: Room) => (place && { living: ["living", "hall"], bedroom: ["bedroom"], kitchen: ["kitchen"], pooja: ["pooja"], bath: ["toilet", "bathroom"], utility: ["utility"], balcony: ["balcony"], parking: ["parking"] }[place].includes(r.kind) ? 1 : 0);
  if (!ok) return [];
  return plans
    .flatMap((plan) => plan.rooms.filter((r) => r.polygon.length >= 3 && ok(r)).map((room) => ({ plan, room, area: polygonArea(room.polygon) })))
    .sort((a, b) => Number(same(b.room)) - Number(same(a.room)) || b.area - a.area);
}
