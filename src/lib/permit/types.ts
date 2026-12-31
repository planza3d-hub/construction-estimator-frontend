export type P2 = [number, number];
export type Ring = P2[];
/** Outside first (anticlockwise), then holes. */
export type Shape = Ring[];

export interface Plot {
  shape: "rect" | "four" | "points" | "";
  sizes: number[];
  corners: { x: number; y: number }[];
  /** 0 front, 1 right, 2 back, 3 left: one for each edge. */
  sides: number[];
}
export interface Road {
  side: number;
  width: number;
  planned?: number | null;
  name: string;
}
export interface Person {
  name: string;
  address: string;
  phone: string;
  number: string;
  role: string;
  valid_until: string;
}
export type MarkKind = "borewell" | "sump" | "septic" | "soak" | "rwh" | "car" | "two-wheeler" | "gate" | "wicket" | "tree" | "chamber" | "meter" | "waste" | "transformer" | "pole";
export interface Mark {
  id: string;
  kind: MarkKind;
  x: number;
  y: number;
  turn: number;
  width?: number | null;
  depth?: number | null;
}
export interface Landmark {
  name: string;
  distance: number;
  bearing: number;
}
export interface Setup {
  plot: Plot | null;
  deed_area: number | null;
  roads: Road[];
  neighbours: [string, string, string, string];
  north: number | null;
  turn: number | null;
  at: P2 | null;
  own: { setbacks: (number | null)[]; far: number | null; cover: number | null; height: number | null; cars: number | null; source: string };
  free: { parking: boolean | null; stairs: boolean | null; balconies: boolean | null };
  usage: string | null;
  units: number | null;
  ids: Record<string, string>;
  owner: Person;
  architect: Person;
  engineer: Person;
  marks: Mark[];
  landmarks: Landmark[];
  line: { near: boolean; kv: number; across: number; above: number };
  water: string;
  drain: string;
  rwh_litres: number | null;
  tank_litres: number | null;
  solar: boolean | null;
  mumty: boolean | null;
  mumty_height: number | null;
  format: string | null;
  colour: number | null;
  paper: string;
  scale: number | null;
  red: boolean;
  notes: string[];
  settled: Record<string, string>;
}

export type OpeningKind = "door" | "window" | "ventilator" | "sliding_door" | "opening";
export interface Storey {
  name: string;
  z: number;
  height: number;
  number: number;
}
export interface Room {
  id: string;
  name: string;
  kind: string;
  polygon: Ring;
  area: number;
  clear: [number, number, number, number];
  light: number;
  joined: number[];
  wet: string | null;
}
export interface Opening {
  id: string;
  kind: OpeningKind;
  tag: string;
  a: P2;
  b: P2;
  thickness: number;
  width: number;
  height: number;
  sill: number;
  rooms: [number | null, number | null];
  into: P2;
  hinge_b: boolean;
  outside: boolean;
}
export interface Stair {
  room: string;
  x: number;
  y: number;
  w: number;
  h: number;
  along_x: boolean;
  from_low: boolean;
  width: number;
  landing: number;
  going: number;
  risers: number;
  riser: number;
  tread: number;
  flights: number;
  up: boolean;
  down: boolean;
}
export interface Floor {
  key: string;
  name: string;
  storeys: Storey[];
  body: Shape[];
  covered: Shape[];
  roof: Shape[];
  walls: Shape[];
  low: { polygon: Ring; height: number }[];
  columns: Ring[];
  rooms: Room[];
  openings: Opening[];
  stairs: Stair[];
  fixtures: { item: string; x: number; y: number; rotation: number; width: number; depth: number; mirrored: boolean }[];
  areas: { covered: number; parking: number; stairs: number; lift: number; balconies: number; open: number; carpet: number; counted: number };
}
export interface From {
  text: string;
  link: string;
  kind: "own" | "local" | "model" | "";
  sure: boolean;
}
export interface Limit {
  value: number | null;
  from: From;
  unknown: boolean;
}
export type CheckStatus = "ok" | "fail" | "look" | "ask";
export interface Check {
  key: string;
  group: "plot" | "size" | "rooms" | "light" | "stairs" | "site";
  title: string;
  place: string;
  need: string;
  have: string;
  status: CheckStatus;
  from: From;
  fix: string;
  at: [number, string] | null;
  settled: string | null;
  used: number | null;
}
export interface Space {
  side: number;
  have: number | null;
  at: [P2, P2] | null;
  strip: Ring | null;
}
export interface Facts {
  plot: { given: boolean; drawn: boolean; corners: Ring; edges: { a: P2; b: P2; length: number; side: number }[]; measured: number; area: number; width: number; depth: number };
  at: P2;
  turn: number;
  size: P2;
  north: number | null;
  floors: Floor[];
  joinery: { tag: string; kind: OpeningKind; width: number; height: number; sill: number; count: number }[];
  heights: { plinth: number; slab: number; parapet: number; roof: number; without_stilt: number | null; mumty: number | null; beam: number; foundation: number; shade: number; lintel: number };
  mumty: Ring | null;
  outline: Shape[];
  ground: Shape[];
  allowed: Shape[];
  spaces: Space[];
  balconies: Space[];
  limits: { setbacks: Limit[]; far: Limit; cover: Limit; height: Limit; height_without_stilt: boolean; cars: Limit; rwh: Limit; solar: Limit; free: { parking: boolean; stairs: boolean; balconies: boolean } };
  place: { id: string; name: string; office: string; portal: string; url: string; format: string; format_note: string; colour: number | null; signs: string; time: string; validity_years: number | null; papers: string[] };
  usage: string;
  marks: Mark[];
  marks_drawn: boolean;
  totals: { covered: number; counted: number; carpet: number; parking: number; balconies: number; ground: number; cover: number; far: number; units: number; cars: number };
  checks: Check[];
}

export type StepKind = "submitted" | "query" | "replied" | "approved" | "rejected" | "started" | "plinth" | "completed" | "occupancy";
export interface Step {
  id: string;
  kind: StepKind;
  revision: number | null;
  on_date: string;
  number: string;
  office: string;
  text: string;
  valid_until: string | null;
  by_name: string;
  at: string;
}
export interface SetLine {
  revision: number;
  note: string;
  against: number;
  by_name: string;
  at: string;
}
export interface PermitState {
  now: "draft" | "office" | "query" | "approved" | "expired" | "rejected" | "done";
  number: string;
  since: string | null;
  valid_until: string | null;
  revision: number | null;
}
export interface PaperLine {
  paper: string;
  state: "todo" | "ready" | "not_needed";
  note: string;
  by_name: string;
  at: string;
}
export interface FileLine {
  id: string;
  event_id: string | null;
  paper: string | null;
  name: string;
  size: number;
  by_name: string;
  at: string;
}
export interface PermitPage {
  setup: Setup;
  facts: Facts | null;
  problem: string | null;
  sets: SetLine[];
  changed: string[];
  events: Step[];
  papers: PaperLine[];
  files: FileLine[];
  state: PermitState;
  may_build: boolean;
  differs: string[];
  may_change: boolean;
}
export interface PermitStatus {
  state: PermitState;
  may_build: boolean;
  differs: string[];
}

export const SIDES = ["Front", "Right", "Back", "Left"] as const;
/** Name, usual width and depth in metres. The same list as `permit::setup::MARKS`. */
export const MARKS: Record<MarkKind, { name: string; w: number; d: number; short: string }> = {
  borewell: { name: "Borewell", w: 0.3, d: 0.3, short: "BW" },
  sump: { name: "Water sump", w: 2, d: 1.5, short: "SUMP" },
  septic: { name: "Septic tank", w: 2.2, d: 1.1, short: "ST" },
  soak: { name: "Soak pit", w: 1.2, d: 1.2, short: "SP" },
  rwh: { name: "Rainwater pit", w: 1, d: 1, short: "RWP" },
  car: { name: "Car space", w: 2.5, d: 5, short: "CAR" },
  "two-wheeler": { name: "Two-wheeler", w: 1, d: 2, short: "2W" },
  gate: { name: "Gate", w: 3, d: 0.15, short: "GATE" },
  wicket: { name: "Small gate", w: 1, d: 0.15, short: "GATE" },
  tree: { name: "Tree", w: 1.5, d: 1.5, short: "" },
  chamber: { name: "Inspection chamber", w: 0.6, d: 0.6, short: "IC" },
  meter: { name: "Electric meter", w: 0.6, d: 0.3, short: "EB" },
  waste: { name: "Waste bins", w: 0.9, d: 0.6, short: "BIN" },
  transformer: { name: "Transformer", w: 1.5, d: 1.5, short: "TR" },
  pole: { name: "Electric pole", w: 0.3, d: 0.3, short: "EP" },
};

/** Size on the plot, turned. */
export function markSize(m: Mark): P2 {
  const k = MARKS[m.kind];
  const [w, d] = [m.width ?? k.w, m.depth ?? k.d];
  return m.turn % 2 ? [d, w] : [w, d];
}

/** Never "-0.00". */
export const num = (v: number, d = 2) => (Math.round(v * 10 ** d) / 10 ** d || 0).toLocaleString("en-IN", { minimumFractionDigits: d, maximumFractionDigits: d });
