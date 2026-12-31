// What the structure service answers with (docs/api.md, Structural design).
// Millimetres for sections and bars, metres for places and lengths, kN and kNm.

export type P = [number, number];

export interface Check {
  name: string;
  clause: string;
  demand: number;
  limit: number;
  unit: string;
  ratio: number;
  /** A rule of detailing: passes or fails, says nothing about strength. */
  detail?: boolean;
}
export interface Bars {
  n: number;
  dia: number;
}
export interface Mesh {
  dia: number;
  spacing: number;
}

export interface Item {
  key: string;
  label: string;
  value: number;
  text: string;
  source: "engineer" | "project" | "code";
  clause: string;
  confirm?: string;
}
export interface Basis {
  sbc: number;
  soil: number;
  foundation_depth: number;
  plinth: number;
  raft: boolean;
  zone: number;
  importance: number;
  ductile: boolean;
  response: number;
  wind_speed: number;
  fck_footing: number;
  fck_column: number;
  fck_beam: number;
  fy: number;
  cover: number;
  live: Record<string, number>;
  roof_live: number;
  floor_finish: number;
  roof_finish: number;
  masonry: [number, number, number];
  items: Item[];
}

export interface Floor {
  index: number;
  name: string;
  level: number;
  height: number;
}
export interface Beam {
  id: string;
  mark: string;
  floor: number;
  line: number;
  span: number;
  a: P;
  b: P;
  width: number;
  depth: number;
  length: number;
  clear: number;
  ends: [string, string];
  curve: [number, number, number, number][];
  used: number;
  ok: boolean;
  design: {
    top: Bars;
    left: Bars | null;
    right: Bars | null;
    bottom: Bars;
    middle: Bars | null;
    links: { dia: number; legs: number; end: number; length: number; middle: number };
    side: Bars | null;
    strength: [[number, number], [number, number]];
    checks: Check[];
  };
}
export interface ColumnStorey {
  floor: number;
  from: number;
  to: number;
  used: number;
  design: {
    cage: { nx: number; ny: number; corner: number; side: number };
    percent: number;
    ties: { dia: number; legs_x: number; legs_y: number; end: number; length: number; middle: number };
    act: [number, number, number];
    curve_x: P[];
    curve_y: P[];
    checks: Check[];
  };
}
export interface Column {
  id: string;
  /** Where it stands on the grid, "B2". The mark is its type. */
  name: string;
  mark: string;
  at: P;
  bx: number;
  by: number;
  top: number;
  footing: number;
  storeys: ColumnStorey[];
  used: number;
  ok: boolean;
}
export interface Slab {
  id: string;
  mark: string;
  floor: number;
  polygon: P[];
  usage: "floor" | "roof" | "stair" | "open";
  area: number;
  rooms: string[];
  irregular: boolean;
  used: number;
  ok: boolean;
  design: {
    thickness: number;
    lx: number;
    ly: number;
    short_x: boolean;
    two_way: boolean;
    case_label: string;
    dead: number;
    live: number;
    factored: number;
    moments: [number, number, number, number];
    short_bottom: Mesh;
    short_top: Mesh | null;
    long_bottom: Mesh;
    long_top: Mesh | null;
    distribution: Mesh;
    corner: boolean;
    checks: Check[];
  } | null;
}
export interface Ledge {
  id: string;
  mark: string;
  floor: number;
  polygon: P[];
  out: P;
  used: number;
  ok: boolean;
  design: { thickness: number; reach: number; length: number; moment: number; top: Mesh; distribution: Mesh; back: number; checks: Check[] };
}
export interface Footing {
  id: string;
  mark: string;
  kind: "isolated" | "combined" | "raft";
  columns: string[];
  used: number;
  ok: boolean;
  design: { x: number; y: number; lx: number; ly: number; depth: number; bottom_x: Mesh; bottom_y: Mesh; top_x: Mesh | null; top_y: Mesh | null; load: number; pressure: number; checks: Check[] };
}
export interface Stair {
  storey: number;
  x: number;
  y: number;
  w: number;
  h: number;
  rise: number;
  risers: number;
  riser: number;
  tread: number;
  flights: number;
  width: number;
  going: number;
  landing: number;
  span: number;
  waist: number;
  load: number;
  moment: number;
  main: Mesh;
  distribution: Mesh;
  checks: Check[];
}
export interface Lateral {
  weight: number;
  height: number;
  period: P;
  ah: P;
  base: P;
  least: number;
  dynamic: boolean;
  method: string;
  modes: { period: number; mass_x: number; mass_y: number }[];
  base_dynamic: P;
  scale: P;
  wind_pressure: number;
  wind_base: P;
  floors: { level: number; height: number; weight: number; x: number; y: number; shear_x: number; shear_y: number; wind_x: number; wind_y: number; drift_x: number; drift_y: number; mass: P; rigid: P; q_x: number; q_y: number }[];
  irregular: string[];
}
export interface BarLine {
  part: "footing" | "column" | "beam" | "slab" | "stair";
  member: string;
  mark: string;
  what: string;
  shape: string;
  dia: number;
  sides: number[];
  length: number;
  each: number;
  members: number;
  total: number;
  weight: number;
}
export interface Remark {
  weight: "stop" | "look" | "note";
  text: string;
  about?: string;
}
export interface Design {
  version: number;
  basis: Basis;
  floors: Floor[];
  columns: Column[];
  beams: Beam[];
  slabs: Slab[];
  ledges: Ledge[];
  footings: Footing[];
  stairs: Stair[];
  joints: { column: string; floor: number; checks: Check[]; used: number }[];
  lateral: Lateral;
  balance: { applied: number; reactions: number; sideways: number; sideways_reactions: number; rounds: number; combinations: number; members: number; checks: number };
  bars: BarLine[];
  steel: { dia: number; length: number; weight: number }[];
  volumes: { part: string; concrete: number; steel: number; formwork: number }[];
  remarks: Remark[];
  ok: boolean;
}

export interface GivenColumn {
  x: number;
  y: number;
  bx?: number | null;
  by?: number | null;
}
/** A beam or slab with a size of the engineer's own, named by a place on it. */
export interface GivenSize {
  floor: number;
  x: number;
  y: number;
  /** The way a beam runs; empty for a slab. */
  along_x?: boolean | null;
  width?: number | null;
  depth: number;
}
export type NumberKey = "sbc" | "soil" | "foundation_depth" | "zone" | "importance" | "wind_speed" | "terrain" | "fck_footing" | "fck_column" | "fck_beam" | "fy" | "cover" | "roof_live" | "floor_finish" | "roof_finish" | "sunken" | "tank_litres" | "max_span" | "beam_width" | "column_width" | "slab";
export type Settings = { [K in NumberKey]?: number | null } & {
  raft?: boolean | null;
  ductile?: boolean | null;
  live: Record<string, number>;
  columns: GivenColumn[];
  sizes: GivenSize[];
  confirmed: string[];
};

export interface Revision {
  revision: number;
  note: string;
  ok: boolean;
  steel_kg: number;
  concrete_m3: number;
  by_name: string;
  at: string;
  engineer: string | null;
  registration: string | null;
  remarks: string;
  approved_at: string | null;
}
export interface Page {
  settings: Settings;
  design: Design | null;
  /** What is different since the latest design was made. */
  changed: string[];
  revisions: Revision[];
  may_change: boolean;
}

export type Kind = "column" | "beam" | "slab" | "ledge" | "footing" | "stair";
/** A member the person picked; a column with the floor it carries. */
export interface Pick {
  kind: Kind;
  id: string;
  floor?: number;
}
