// Types mirroring docs/api.md (API contract v1). All JSON is snake_case.
// Lengths are metres, areas m², volumes m³, money is a decimal string in INR.

/** Decimal money string in INR, e.g. "1234567.50". */
export type Money = string;
/** ISO-8601 timestamp / date string. */
export type IsoDate = string;

// ---------------------------------------------------------------- errors

export interface ApiErrorBody {
  error: { code: string; message: string; details?: unknown | null };
}

export type IssueSeverity = "info" | "warning" | "error";

export interface Issue {
  severity: IssueSeverity;
  code: string;
  message: string;
  /** Dotted intake path such as `building.typical_floor_height`. */
  field?: string | null;
}

// ---------------------------------------------------------------- auth

export type UserRole = "admin" | "estimator" | "site_engineer" | "purchase" | "accounts" | "sales" | "viewer";

export interface User {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  active: boolean;
  created_at: IsoDate;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface LoginResponse {
  token: string;
  user: User;
}

export interface CreateUserRequest {
  email: string;
  name: string;
  password: string;
  role: UserRole;
}

/** Admin change to an account; omitted fields stay as they are. */
export interface UpdateUserRequest {
  role?: UserRole;
  active?: boolean;
  password?: string;
}

// ---------------------------------------------------------------- reference data

export interface Health {
  status: "ok" | "degraded";
  version: string;
  /** Which backend services are answering. */
  services?: Record<string, boolean>;
}

/** What this server can import (GET /capabilities). */
export interface Capabilities {
  plan_import_formats: string[]; // e.g. ["dxf"] or ["dxf", "dwg"]
  dwg_converter: string | null;
  underlay_formats: string[];
}

export type SandUnit = "m3" | "brass" | "cft" | "tonne";

export interface City {
  name: string;
  district: string;
  seismic_zone: number;
  wind_speed: number;
  coastal: boolean;
}

export interface State {
  code: string;
  name: string;
  kind: "state" | "union_territory";
  sand_unit: SandUnit;
  common_masonry: string[];
  cities: City[];
}

export interface LocationsResponse {
  version: string;
  reviewed: boolean;
  notes: string | null;
  states: State[];
}

export interface SiteContext {
  state_code: string;
  state_name: string;
  city: string;
  seismic_zone: number;
  wind_speed: number;
  coastal: boolean;
  sand_unit: SandUnit;
  common_masonry: string[];
  data_reviewed: boolean;
}

export interface ResolveLocationResponse {
  site: SiteContext;
  exact_match: boolean;
}

export interface Option {
  value: string;
  label: string;
}

export interface SubtypeOption extends Option {
  category: string;
}

export type OptionKey =
  | "site_setting"
  | "exposure"
  | "property_category"
  | "structural_system"
  | "soil_type"
  | "foundation_type"
  | "concrete_supply"
  | "cement_type"
  | "concrete_grade"
  | "steel_grade"
  | "masonry_unit"
  | "sand_type"
  | "waterproofing"
  | "finish_package"
  | "flooring_material"
  | "interior_paint"
  | "exterior_paint"
  | "door_frame"
  | "door_shutter"
  | "window_material"
  | "rate_source"
  | "room_kind";

export type IntakeOptions = Record<OptionKey, Option[]> & {
  property_subtype: SubtypeOption[];
};

/** The norms book is treated as generic JSON. */
export type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };

export type NormsBook = { [key: string]: JsonValue };

// ---------------------------------------------------------------- intake

export interface IntakeLocation {
  state_code: string | null;
  city: string | null;
  district: string | null;
  pincode: string | null;
  site_setting: string | null;
  seismic_zone: number | null;
  wind_speed: number | null;
  coastal: boolean | null;
  exposure: string | null;
}

export interface IntakeProperty {
  category: string | null;
  subtype: string | null;
  units: number | null;
}

export interface IntakeBuilding {
  floors_above_ground: number;
  basements: number;
  stilt_parking: boolean;
  ground_floor_height: number;
  typical_floor_height: number;
  basement_height: number;
  plinth_height: number;
  parapet_height: number;
  lifts: number;
  declared_built_up_area: number | null;
}

export interface IntakeStructure {
  system: string | null;
  soil: string | null;
  soil_report_available: boolean;
  safe_bearing_capacity: number | null;
  foundation: string | null;
  foundation_depth: number;
  structural_drawings_available: boolean;
  slab_thickness: number;
  beam_depth: number;
  beam_width: number | null;
  column_width: number;
  column_depth: number;
  plinth_beam_width: number;
  plinth_beam_depth: number;
  lintel_depth: number;
  lintel_bearing: number;
  provide_sunshades: boolean;
  sunshade_projection: number;
  pile_diameter: number;
  pile_depth: number;
  piles_per_column: number;
  raft_thickness: number;
  rcc_wall_thickness: number;
  /** Largest column spacing along a beam for the automatic layout, metres. */
  max_column_span?: number;
  /** Structural engineer who reviewed the frame. */
  reviewed_by?: string | null;
}

export type GradeElement = "pcc" | "footing" | "column" | "beam" | "slab" | "lintel";
export const GRADE_ELEMENTS: GradeElement[] = ["pcc", "footing", "column", "beam", "slab", "lintel"];

export interface MasonrySpec {
  unit: string | null;
  /** Optional unit size in mm, e.g. [230, 110, 75]. Contract leaves the shape open. */
  size_mm: number[] | null;
}

export interface PlasterSpec {
  internal_mm: number;
  internal_ratio: number;
  external_mm: number;
  external_ratio: number;
  ceiling_mm: number;
  ceiling_ratio: number;
  gypsum_internal: boolean;
}

export interface IntakeMaterials {
  concrete_supply: string | null;
  cement_type: string | null;
  grades: Record<GradeElement, string | null>;
  steel_grade: string | null;
  external_masonry: MasonrySpec;
  internal_masonry: MasonrySpec;
  partition_masonry: MasonrySpec;
  mortar_ratio: number;
  sand_type: string | null;
  plaster: PlasterSpec;
  waterproofing: string | null;
  anti_termite_treatment: boolean;
}

export interface IntakeFinishes {
  package: string | null;
  /** room_kind → flooring_material override */
  flooring: Record<string, string>;
  skirting_height: number;
  toilet_dado_height: number;
  kitchen_dado_height: number;
  interior_paint: string | null;
  exterior_paint: string | null;
  door_frame: string | null;
  door_shutter: string | null;
  window_material: string | null;
  window_grills: boolean;
  false_ceiling_rooms: string[];
  kitchen_platform_length: number;
}

export interface ScheduleEntry {
  tag: string;
  width: number;
  height: number;
  sill: number;
}

export interface IntakeOpenings {
  door_height: number;
  window_height: number;
  window_sill: number;
  ventilator_height: number;
  ventilator_sill: number;
  schedule: ScheduleEntry[];
}

export interface IntakeServices {
  electrical: boolean;
  plumbing: boolean;
  fire_fighting: boolean;
  hvac: boolean;
  external_development: boolean;
  /** Price furniture and site items placed from the design library. */
  interiors: boolean;
}

export interface IntakeCost {
  rate_source: string | null;
  rate_date: IsoDate | null;
  escalation_pct_per_year: number;
  months_to_construction_midpoint: number;
  include_gst: boolean;
  include_transport: boolean;
  contingency_pct: number;
  wastage_overrides: Record<string, number>;
  /** Price labour (man-day norms × trade day rates). Default true. */
  include_labour: boolean;
  /** Labour contractor overhead & profit on labour, %. Default 0. */
  labour_overhead_pct: number;
}

export interface ProjectIntake {
  location: IntakeLocation;
  property: IntakeProperty;
  building: IntakeBuilding;
  structure: IntakeStructure;
  materials: IntakeMaterials;
  finishes: IntakeFinishes;
  openings: IntakeOpenings;
  services: IntakeServices;
  cost: IntakeCost;
}

// ---------------------------------------------------------------- geometry

export interface Point {
  x: number;
  y: number;
}

export type WallKind = "external" | "internal" | "partition";
export const WALL_KINDS: WallKind[] = ["external", "internal", "partition"];

export interface Wall {
  id: string;
  start: Point;
  end: Point;
  thickness: number;
  kind: WallKind;
  height: number | null;
}

export type OpeningKind = "door" | "window" | "ventilator" | "sliding_door" | "opening";
export const OPENING_KINDS: OpeningKind[] = ["door", "window", "ventilator", "sliding_door", "opening"];

export interface Opening {
  id: string;
  wall_id: string;
  kind: OpeningKind;
  tag: string | null;
  /** Distance from wall start to opening centre (m). */
  position: number;
  width: number;
  height: number | null;
  sill: number | null;
}

export interface Room {
  id: string;
  name: string;
  kind: string;
  polygon: Point[];
}

export interface Column {
  id: string;
  center: Point;
  width: number;
  depth: number;
}

/** A design-library item placed on a plan (see lib/design/catalog.ts). */
export interface PlacedObject {
  id: string;
  /** Catalogue id, e.g. "car-sedan". */
  item: string;
  x: number;
  y: number;
  /** Degrees, anticlockwise. */
  rotation: number;
  /** Along the item's local X before rotation (m). */
  width: number;
  depth: number;
  height?: number | null;
  /** Base height above floor (m). */
  elevation?: number | null;
  label?: string | null;
  color?: string | null;
  /** Finish from the material library ("walnut", "boucle"…); set by a room design. */
  material?: string | null;
  /** Shape variant of a designed item ("soft", "round"…). */
  style?: string | null;
  /** Second colour of a designed item: shutters, bedding, headboard. */
  second?: string | null;
  mirrored?: boolean;
  /** Shapes of a piece made to order. */
  parts?: CustomPart[];
}

/** One simple shape of a piece made to order, in metres. */
export interface CustomPart {
  shape: string;
  /** Middle of the part: to the right, and to the front, of the piece's middle; `y` is its underside above the piece's base. */
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  /** Degrees about its own middle: forwards, around, sideways. */
  tilt: number;
  turn: number;
  lean: number;
  material: string;
  color: string;
}

/** Anything the furniture list does not have: a ready model or a piece built from shapes. */
export interface CustomPiece {
  name: string;
  /** Item it belongs to, or "room". */
  near: string;
  x: number;
  y: number;
  turn: number;
  mount: "floor" | "wall" | "ceiling" | "on";
  elevation: number;
  width: number;
  depth: number;
  height: number;
  /** Catalogue id, or empty for a piece made of parts. */
  model: string;
  material: string;
  color: string;
  parts: CustomPart[];
}

/** A piece at another place or size than the software chose; 0 keeps a size. */
export interface DesignMove {
  item: string;
  which: number;
  x: number;
  y: number;
  turn: number;
  width: number;
  depth: number;
  height: number;
}

/** A library material in a chosen colour. */
export interface DesignFinish {
  material: string;
  color: string;
}

/**
 * How one room is finished and furnished, usually read from a reference photo.
 * Same shape in the backend (crates/geometry/src/design.rs) and in Claude's reply.
 */
export interface RoomDesign {
  room_id: string;
  summary: string;
  /** Uploaded reference pictures (file ids). */
  references: string[];
  wall: DesignFinish;
  feature: {
    place: "none" | "tv" | "sofa" | "bed";
    style: "plain" | "panels" | "fluted" | "moulding" | "mural" | "arch";
    material: string;
    color: string;
    /** Slab behind the television or sofa, between the panelling. */
    centre: DesignFinish | null;
    glow: boolean;
  };
  floor: DesignFinish | null;
  ceiling: {
    style: "plain" | "cove" | "tray" | "round" | "coffer" | "slats" | "beams" | "panel" | "lines";
    color: string;
    glow: boolean;
    spots: boolean;
    /** Wood of the slats or beams. */
    finish?: DesignFinish | null;
  };
  light: { tone: "warm" | "neutral" | "cool"; fixture: "none" | "pendant" | "chandelier" | "globes"; level?: "dim" | "normal" | "bright" };
  curtain: { style: "none" | "sheer" | "drapes" | "layered" | "blinds" | "slats"; color: string };
  /** Colour of the loose cushions. */
  accent: string;
  furniture: DesignItem[];
  /** Boxes, cabinets and shelves fixed to the wall. */
  storage?: StorageDesign[];
  custom?: CustomPiece[];
  moves?: DesignMove[];
  /** Cabinets, worktop and appliances; only for kitchens. */
  kitchen?: KitchenDesign | null;
}

/** Storage on the wall, placed by `lib/design/arrange-storage.ts`. */
export interface StorageDesign {
  /** What it hangs beside or above; wall = any free wall. */
  place: "tv" | "sofa" | "bed" | "wall";
  /** As seen when facing the wall. */
  side: "left" | "right" | "both" | "above";
  style: "open" | "cubes" | "mixed" | "closed" | "boards";
  size: "small" | "medium" | "large";
  material: string;
  color: string;
  /** Doors, or the back of open boxes, when they differ. */
  second?: string | null;
  glow: boolean;
}

/** A fitted kitchen. Its units are placed on the plan by `lib/design/arrange-kitchen.ts`. */
export interface KitchenDesign {
  layout: "auto" | "straight" | "l" | "parallel" | "u";
  island: boolean;
  /** Full-height unit with oven and microwave. */
  tall: boolean;
  /** Shape of the shutters. */
  front: "flat" | "shaker" | "fluted";
  handle: "none" | "bar" | "knob" | "edge";
  /** Colour of handles, tap and lamp metal. */
  metal: string;
  /** What hangs on the wall above the worktop. */
  upper: "cabinets" | "glass" | "shelves" | "mixed" | "none";
  /** Wall cabinets reach the ceiling. */
  to_ceiling: boolean;
  lower_finish: DesignFinish;
  upper_finish: DesignFinish;
  /** The top row up to the ceiling, when it differs from the wall cabinets. */
  loft_finish?: DesignFinish | null;
  tall_finish: DesignFinish;
  counter: DesignFinish;
  /** The wall between worktop and wall cabinets. */
  splash: DesignFinish;
  /** Light strips under the wall cabinets and shelves. */
  glow: boolean;
  hood: "chimney" | "box" | "hidden";
  appliance: "steel" | "black" | "white";
}

export interface DesignItem {
  item: string;
  count: number;
  style: string;
  material: string;
  color: string;
  second?: string | null;
}

/** Answer of the design service about a front. */
export type FrontReply = Omit<DesignReply, "design"> & { design: FrontDesign };

/** Answer of the design service. */
export interface DesignReply {
  design: RoomDesign;
  /** Seen in the pictures but not available in the 3D library. */
  not_covered: string[];
  differences: string[];
  /** What a request changed, in words. */
  changes: string[];
  /** Requests that would suit next. */
  ideas: string[];
  cost_usd: number;
}

export type AnnotationKind = "dimension" | "text";

export interface Annotation {
  id: string;
  kind: AnnotationKind;
  a: Point;
  b?: Point | null;
  text?: string | null;
  /** Text height (m). */
  size?: number | null;
  /** Dimension offset from the measured line (m, signed). */
  offset?: number | null;
}

export type PlanSourceKind ="dxf" | "dwg" | "pdf" | "image" | "manual";

export interface PlanSource {
  kind: PlanSourceKind;
  file_id: string | null;
  file_name: string | null;
  detected_unit: string | null;
}

export interface Underlay {
  file_id: string;
  metres_per_pixel: number;
  origin: Point;
  opacity: number;
}

export type FrontSide = "bottom" | "right" | "top" | "left";

/** One thing on the front of the house. Metres: x from the left end as seen from the street, z above the ground. */
export interface FrontElement {
  name: string;
  /** See FRONT_KINDS in lib/design/front-words.ts. */
  kind: string;
  style: string;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  /** How far it stands out from the wall. */
  out: number;
  /** Thickness of a frame, width of a fin or louvre. */
  size: number;
  /** Distance from one fin, bar or pattern to the next. */
  pitch: number;
  /** How many lamps or columns. */
  count: number;
  material: string;
  color: string;
  second?: string | null;
  glow?: boolean;
  text?: string;
}

/** A window or door on the front in another size than the plan had. */
export interface FrontOpening {
  id: string;
  width: number;
  height: number;
  sill: number;
  /** Middle along its wall, when it had to move. */
  position?: number;
}

/** Design of the street side, kept on the lowest plan. */
export interface FrontDesign {
  summary: string;
  references: string[];
  side: FrontSide;
  /** The front it was made for: edges along x and floor levels, so it can follow when the house changes. */
  made_for: { x: number[]; z: number[] };
  wall: DesignFinish;
  /** Ground floor in another finish. */
  ground?: DesignFinish | null;
  plinth: DesignFinish;
  /** Bands at the floors and copings. */
  trim: string;
  windows: { frame: string; bars: string; surround: string; surround_color: string; shade: string };
  door: { style: string; material: string; color: string };
  railing: { style: string; color: string };
  parapet: { style: string; color: string };
  gate: { style: string; material: string; color: string };
  compound: DesignFinish;
  elements: FrontElement[];
  openings?: FrontOpening[];
  /** Sizes the plan had before, to go back to. */
  before?: FrontOpening[];
  /** What it takes to build, measured on the fitted front; the BOQ prices it. */
  measured?: { code: string; quantity: number }[];
}

export interface FloorPlan {
  id: string;
  name: string;
  levels: number;
  walls: Wall[];
  openings: Opening[];
  rooms: Room[];
  columns: Column[];
  staircases: number;
  source: PlanSource | null;
  underlay: Underlay | null;
  /** Library objects (furniture, gates, cars, trees…). Absent on older plans. */
  objects?: PlacedObject[];
  annotations?: Annotation[];
  /** Interior design per room. Absent on older plans. */
  designs?: RoomDesign[];
  /** Front elevation; only on the lowest plan. */
  front?: FrontDesign | null;
  /** Where north is: degrees clockwise from "up" on the drawing. */
  north?: number | null;
  /** Set by the server; lets it refuse a save that would overwrite someone else's work. */
  version?: string;
}

export type ImportUnit = "mm" | "cm" | "m" | "in" | "ft";
export const IMPORT_UNITS: ImportUnit[] = ["mm", "cm", "m", "in", "ft"];

export type LayerRole = "wall" | "door" | "window" | "column" | "room" | "text" | "ignored";

export interface ImportLayer {
  name: string;
  entities: number;
  role: LayerRole;
}

export type DrawingStatus = "imported" | "duplicate" | "not_floor_plan" | "not_selected";

/** One separate drawing found in an imported file (a floor, a copy, an elevation…). */
export interface DrawingInfo {
  index: number;
  label: string | null;
  width_m: number;
  depth_m: number;
  status: DrawingStatus;
  duplicate_of: number | null;
  floor_level: number | null;
  rooms: number;
}

export interface ImportReport {
  /** "mm", "in", … for DXF/DWG; "pdf 1:100 (from 6 dimensions)" for PDF. */
  detected_unit: string | null;
  scale_to_m: number;
  walls: number;
  openings: number;
  rooms: number;
  columns: number;
  layers: ImportLayer[];
  issues: Issue[];
  drawings?: DrawingInfo[];
  /** The drawing this plan came from (1-based). */
  drawing?: number | null;
  /** A scanned PDF placed as a tracing underlay. */
  scanned?: boolean;
}

export interface ImportedFloor {
  plan: FloorPlan;
  report: ImportReport;
}

export interface ImportPlanResponse extends ImportedFloor {
  /** Every floor created from the file, in building order. */
  plans?: ImportedFloor[];
}

export const PDF_SCALES = [20, 25, 50, 75, 100, 125, 150, 200, 250, 300, 500] as const;

export interface WallMetric {
  id: string;
  kind: WallKind;
  thickness: number;
  gross_length: number;
  net_length: number;
  deductions: { reason: string; length: number }[];
}

export interface RoomMetric {
  id: string;
  name: string;
  kind: string;
  area: number;
  perimeter: number;
  opening_ids: string[];
}

export interface FloorMetrics {
  walls: WallMetric[];
  rooms: RoomMetric[];
  carpet_area: number;
  wall_footprint_area: number;
  built_up_area: number;
  external_centerline: number;
  external_face_length: number;
  envelope_closed: boolean;
  external_thickness: number;
  /** Shape not fixed by the contract ("openings: …"). */
  openings?: unknown;
}

export interface AnalyzeResponse {
  metrics: FloorMetrics;
  issues: Issue[];
}

export interface DetectRoomsResponse {
  rooms: Room[];
}

// ---------------------------------------------------------------- projects

export type ProjectStatus = "draft" | "in_review" | "approved" | "archived";
export const PROJECT_STATUSES: ProjectStatus[] = ["draft", "in_review", "approved", "archived"];

export interface EstimateSummary {
  id: string;
  project_id: string;
  revision: number;
  label: string | null;
  created_at: IsoDate;
  grand_total: Money;
  cost_per_sqft: Money;
  built_up_area_sqft: number;
}

export interface Project {
  id: string;
  name: string;
  client_name: string | null;
  status: ProjectStatus;
  intake: ProjectIntake | null;
  created_by: string;
  created_at: IsoDate;
  updated_at: IsoDate;
  latest_estimate: EstimateSummary | null;
}

export interface ProjectSummary {
  id: string;
  name: string;
  client_name: string | null;
  status: ProjectStatus;
  city: string | null;
  state_code: string | null;
  subtype: string | null;
  floors: number | null;
  updated_at: IsoDate;
  latest_total: Money | null;
  latest_estimate_at: IsoDate | null;
  latest_built_up_area_sqft?: number | null;
  latest_cost_per_sqft?: Money | null;
}

export interface CreateProjectRequest {
  name: string;
  client_name?: string;
  intake?: ProjectIntake;
}

export interface UpdateProjectRequest {
  name?: string;
  client_name?: string;
  status?: ProjectStatus;
}

export interface SaveIntakeResponse {
  project: Project;
  issues: Issue[];
}

// ---------------------------------------------------------------- estimates

export type Confidence = "measured" | "derived" | "estimated" | "indicative";

export const WORK_HEADS = [
  "earthwork",
  "foundation",
  "rcc_frame",
  "masonry",
  "plaster",
  "flooring",
  "waterproofing",
  "doors_windows",
  "painting",
  "electrical",
  "plumbing",
  "interiors",
  "external_works",
  "miscellaneous",
] as const;
export type WorkHead = (typeof WORK_HEADS)[number];

export interface EstimateTotals {
  built_up_area_m2: number;
  built_up_area_sqft: number;
  storeys: number;
  material_cost: Money;
  /** Labour (man-days × day rates). Absent on estimates made before labour was priced. */
  labour_cost?: Money;
  /** Labour contractor overhead & profit. */
  labour_overhead?: Money;
  /** GST on materials (labour is priced at all-in day rates, GST 0). */
  gst: Money;
  transport: Money;
  contingency: Money;
  grand_total: Money;
  cost_per_sqft: Money;
  cost_per_m2: Money;
  currency: "INR" | string;
  include_labour?: boolean;
  labour_overhead_pct?: number;
  labour_man_days?: number;
}

/** One labour trade across the estimate (site planning + cost). */
export interface LabourLine {
  code: string;
  name: string;
  days: number;
  rate: Money | null;
  rate_unit: string | null;
  rate_source: string | null;
  rate_is_sample: boolean;
  amount: Money;
  /** Man-days by work head. */
  breakdown: { key: string; quantity: number }[];
}

/** Labour of one trade on a BOQ line. */
export interface BoqLabour {
  code: string;
  name: string;
  days: number;
  rate: Money | null;
  amount: Money;
}

export interface MaterialLine {
  code: string;
  name: string;
  category: string;
  unit: string;
  quantity: number;
  purchase_quantity: number;
  purchase_unit: string;
  rate: Money | null;
  rate_unit: string | null;
  rate_source: string | null;
  /** The price came with the software; absent on old estimates. */
  rate_is_sample?: boolean;
  amount: Money | null;
  gst_pct: number;
  gst: Money | null;
  total: Money | null;
  confidence: Confidence;
  breakdown: { key: string; quantity: number }[];
}

export interface DerivationInput {
  name: string;
  value: number | string;
  unit: string | null;
}

export interface Derivation {
  formula: string;
  inputs: DerivationInput[];
  references: string[];
}

export interface BoqItem {
  id: string;
  description: string;
  floor: string | null;
  quantity: number;
  unit: string;
  confidence: Confidence;
  derivation: Derivation | null;
  materials: { code: string; quantity: number; unit: string; amount?: Money }[];
  labour?: BoqLabour[];
  material_cost?: Money;
  labour_cost?: Money;
  /** Material + labour (material only on older estimates). */
  amount?: Money;
  /** Amount ÷ quantity. */
  unit_rate?: Money;
  material_unit_rate?: Money;
  /** Set when the item's rate already includes labour (works rate). */
  labour_note?: string | null;
}

export interface BoqSection {
  work_head: string;
  title: string;
  material_cost?: Money;
  labour_cost?: Money;
  amount?: Money;
  items: BoqItem[];
}

export interface FloorCost {
  plan_id: string | null; // null = building-wide items (foundation, terrace, services)
  name: string;
  levels: number;
  built_up_area_m2: number;
  material_cost?: Money;
  labour_cost?: Money;
  /** Material + labour. */
  amount: Money;
}

export interface WorkHeadCost {
  work_head: string;
  title: string;
  material_cost?: Money;
  labour_cost?: Money;
  /** Material + labour. */
  amount: Money;
  share_pct: number;
}

export interface Estimate {
  id: string;
  project_id: string;
  revision: number;
  label: string | null;
  created_at: IsoDate;
  site: SiteContext;
  basis: { [key: string]: JsonValue };
  summary: EstimateTotals;
  materials: MaterialLine[];
  /** Labour by trade; empty / absent when labour is excluded or on older estimates. */
  labour?: LabourLine[];
  boq: BoqSection[];
  by_floor: FloorCost[];
  by_work_head: WorkHeadCost[];
  issues: Issue[];
  missing_rates: { code: string; name: string }[];
  norms_version: string;
  rates_version: string;
  /** Prices of this day were used. */
  rate_date?: IsoDate;
}

export interface CompareMaterial {
  code: string;
  name: string;
  unit: string;
  qty_a: number | null;
  qty_b: number | null;
  amount_a: Money | null;
  amount_b: Money | null;
}

export interface CompareResponse {
  a: EstimateSummary;
  b: EstimateSummary;
  materials: CompareMaterial[];
}

// ---------------------------------------------------------------- rates

export type RateSource = "company_rates" | "state_sor" | "cpwd_dsr";

export interface RateRow {
  id: string;
  code: string;
  name: string;
  category: string;
  state_code: string | null;
  city: string | null;
  unit: string;
  rate: Money;
  gst_pct: number;
  effective_from: IsoDate;
  source: RateSource;
  sample: boolean;
  updated_at: IsoDate;
}

/**
 * Not spelled out in the contract; mirrors the CSV import columns
 * (`code,state_code,city,unit,rate,effective_from,source`).
 */
export interface RateUpsert {
  code: string;
  state_code: string | null;
  city: string | null;
  unit: string;
  rate: Money;
  effective_from: IsoDate;
  source: RateSource;
}

export interface MaterialCatalogItem {
  code: string;
  name: string;
  category: string;
  unit: string;
  hsn: string | null;
  gst_pct: number;
}

export interface RateImportResponse {
  imported: number;
  errors: { row: number; message: string }[];
}

// ---------------------------------------------------------------- structural frame (POST /structure/preview)

export type ColumnRole = "junction" | "wall_end" | "intermediate" | "from_below";

export interface FrameColumn extends Column {
  /** Laid out automatically (not drawn on the plan). */
  auto: boolean;
  role?: ColumnRole;
}

export interface BeamSpan {
  wall_id: string;
  a: Point;
  b: Point;
  length: number;
}

export interface FloorFrame {
  plan_id: string;
  name: string;
  columns: FrameColumn[];
  beams: BeamSpan[];
  auto: boolean;
}

export interface Footing {
  column_id: string;
  center: Point;
  /** Plan X size, m. */
  length: number;
  /** Plan Y size, m. */
  breadth: number;
  depth: number;
  load_kn: number;
  tributary_m2: number;
  mark: string;
}

export interface FootingType {
  mark: string;
  length: number;
  breadth: number;
  depth: number;
  count: number;
  max_load_kn: number;
}

export interface StructuralModel {
  system: string;
  foundation: string;
  has_frame: boolean;
  sbc_kn_m2: number;
  load_kn_m2_per_storey: number;
  total_floor_area: number;
  floors: FloorFrame[];
  footings: Footing[];
  footing_types: FootingType[];
  plinth_beams: BeamSpan[];
  foundation_depth: number;
  pcc_thickness: number;
  pcc_offset: number;
  plinth_height: number;
  slab_thickness: number;
  beam_width: number;
  beam_depth: number;
  plinth_beam_width: number;
  plinth_beam_depth: number;
  raft_thickness: number;
  max_column_span: number;
  seismic_zone: number;
  exposure: string;
  nominal_cover_mm: number;
  grades: Record<GradeElement, string | null>;
  issues: Issue[];
}
