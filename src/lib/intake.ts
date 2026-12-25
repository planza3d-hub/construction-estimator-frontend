// Intake (requirements wizard) helpers: blank payload, zod schema, unit helpers,
// server-issue mapping and human labels for dotted intake paths.
import { z } from "zod";
import type { Issue, ProjectIntake } from "./types";

// ---------------------------------------------------------------- blank intake

/**
 * A complete ProjectIntake with the contract's example values as defaults.
 * Choices that the backend derives from location / package stay `null` (= auto).
 */
export function blankIntake(): ProjectIntake {
  return {
    location: {
      state_code: null,
      city: null,
      district: null,
      pincode: null,
      site_setting: "urban",
      seismic_zone: null,
      wind_speed: null,
      coastal: null,
      exposure: null,
    },
    property: { category: null, subtype: null, units: null },
    building: {
      floors_above_ground: 4,
      basements: 0,
      stilt_parking: false,
      ground_floor_height: 3.0,
      typical_floor_height: 3.0,
      basement_height: 3.3,
      plinth_height: 0.45,
      parapet_height: 1.0,
      lifts: 0,
      declared_built_up_area: null,
    },
    structure: {
      system: "rcc_frame",
      soil: "medium",
      soil_report_available: false,
      safe_bearing_capacity: null,
      foundation: "isolated",
      foundation_depth: 1.5,
      structural_drawings_available: false,
      slab_thickness: 0.125,
      beam_depth: 0.45,
      beam_width: null,
      column_width: 0.23,
      column_depth: 0.45,
      plinth_beam_width: 0.23,
      plinth_beam_depth: 0.35,
      lintel_depth: 0.15,
      lintel_bearing: 0.15,
      provide_sunshades: true,
      sunshade_projection: 0.6,
      pile_diameter: 0.5,
      pile_depth: 12,
      piles_per_column: 2,
      raft_thickness: 0.6,
      rcc_wall_thickness: 0.15,
    },
    materials: {
      concrete_supply: "ready_mix",
      cement_type: "opc53",
      grades: { pcc: "m10", footing: "m25", column: "m25", beam: "m25", slab: "m25", lintel: "m20" },
      steel_grade: "fe500_d",
      external_masonry: { unit: null, size_mm: null },
      internal_masonry: { unit: null, size_mm: null },
      partition_masonry: { unit: null, size_mm: null },
      mortar_ratio: 6,
      sand_type: "m_sand",
      plaster: {
        internal_mm: 12,
        internal_ratio: 6,
        external_mm: 20,
        external_ratio: 4,
        ceiling_mm: 6,
        ceiling_ratio: 3,
        gypsum_internal: false,
      },
      waterproofing: "cementitious",
      anti_termite_treatment: true,
    },
    finishes: {
      package: "standard",
      flooring: {},
      skirting_height: 0.1,
      toilet_dado_height: 2.1,
      kitchen_dado_height: 0.6,
      interior_paint: null,
      exterior_paint: null,
      door_frame: null,
      door_shutter: null,
      window_material: null,
      window_grills: true,
      false_ceiling_rooms: [],
      kitchen_platform_length: 3.0,
    },
    openings: {
      door_height: 2.1,
      window_height: 1.2,
      window_sill: 0.9,
      ventilator_height: 0.45,
      ventilator_sill: 1.8,
      schedule: [
        { tag: "D1", width: 1.0, height: 2.1, sill: 0 },
        { tag: "D2", width: 0.9, height: 2.1, sill: 0 },
        { tag: "W1", width: 1.5, height: 1.2, sill: 0.9 },
      ],
    },
    services: { electrical: true, plumbing: true, fire_fighting: false, hvac: false, external_development: false, interiors: true },
    cost: {
      rate_source: "company_rates",
      rate_date: null,
      escalation_pct_per_year: 0,
      months_to_construction_midpoint: 0,
      include_gst: true,
      include_transport: true,
      contingency_pct: 3,
      wastage_overrides: {},
      include_labour: true,
      labour_overhead_pct: 0,
    },
  };
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === "object" && !Array.isArray(v);
}

/**
 * Deep-merge a (possibly partial / older) intake from the server over the blank
 * one so every field the wizard binds to exists. Arrays and records are taken
 * as-is from the source.
 */
export function normalizeIntake(src: unknown): ProjectIntake {
  const base = blankIntake() as unknown as Record<string, unknown>;
  const merge = (a: Record<string, unknown>, b: Record<string, unknown>): Record<string, unknown> => {
    const out: Record<string, unknown> = { ...a };
    for (const [k, v] of Object.entries(b)) {
      if (v === undefined) continue;
      const av = a[k];
      // `flooring` / `wastage_overrides` are free-form maps: replace, don't merge.
      if (isPlainObject(av) && isPlainObject(v) && k !== "flooring" && k !== "wastage_overrides") {
        out[k] = merge(av, v);
      } else {
        out[k] = v;
      }
    }
    return out;
  };
  return (isPlainObject(src) ? merge(base, src) : base) as unknown as ProjectIntake;
}

// ---------------------------------------------------------------- units

/** Member sizes are entered in mm in the UI but sent in metres. */
export function mToMm(m: number | null | undefined): number | null {
  if (m === null || m === undefined || !Number.isFinite(m)) return null;
  return Math.round(m * 1000 * 100) / 100;
}

export function mmToM(mm: number | null | undefined): number | null {
  if (mm === null || mm === undefined || !Number.isFinite(mm)) return null;
  return Math.round(mm * 1000) / 1_000_000;
}

// ---------------------------------------------------------------- schema

const num = (label: string, min: number, max: number) =>
  z
    .number({ error: `${label} must be a number` })
    .min(min, { error: `${label} must be at least ${min}` })
    .max(max, { error: `${label} must be at most ${max}` });

const int = (label: string, min: number, max: number) =>
  num(label, min, max).int({ error: `${label} must be a whole number` });

const choice = z.string().nullable();

const masonry = z.object({
  unit: choice,
  size_mm: z.array(z.number().positive()).nullable(),
});

/**
 * Client-side validation. Draft-friendly: choices may be null (the server
 * reports missing required data as `Issue`s); numbers are range-checked.
 */
export const intakeSchema: z.ZodType<ProjectIntake> = z.object({
  location: z.object({
    state_code: choice,
    city: z.string().trim().max(120).nullable(),
    district: z.string().nullable(),
    pincode: z
      .string()
      .regex(/^[1-9][0-9]{5}$/, { error: "PIN code must be 6 digits" })
      .nullable()
      .or(z.literal("").transform(() => null)),
    site_setting: choice,
    seismic_zone: int("Seismic zone", 2, 5).nullable(),
    wind_speed: num("Wind speed", 20, 80).nullable(),
    coastal: z.boolean().nullable(),
    exposure: choice,
  }),
  property: z.object({
    category: choice,
    subtype: choice,
    units: int("Units", 0, 100000).nullable(),
  }),
  building: z.object({
    floors_above_ground: int("Floors", 1, 120),
    basements: int("Basements", 0, 8),
    stilt_parking: z.boolean(),
    ground_floor_height: num("Ground floor height", 2.4, 8),
    typical_floor_height: num("Typical floor height", 2.4, 6),
    basement_height: num("Basement height", 2.4, 6),
    plinth_height: num("Plinth height", 0, 2),
    parapet_height: num("Parapet height", 0, 2),
    lifts: int("Lifts", 0, 50),
    declared_built_up_area: num("Built-up area", 1, 5_000_000).nullable(),
  }),
  structure: z.object({
    system: choice,
    soil: choice,
    soil_report_available: z.boolean(),
    safe_bearing_capacity: num("Safe bearing capacity", 20, 2000).nullable(),
    foundation: choice,
    foundation_depth: num("Foundation depth", 0.3, 30),
    structural_drawings_available: z.boolean(),
    slab_thickness: num("Slab thickness", 0.075, 0.6),
    beam_depth: num("Beam depth", 0.15, 2),
    beam_width: num("Beam width", 0.1, 1.5).nullable(),
    column_width: num("Column width", 0.15, 2),
    column_depth: num("Column depth", 0.15, 3),
    plinth_beam_width: num("Plinth beam width", 0.1, 1),
    plinth_beam_depth: num("Plinth beam depth", 0.15, 1.5),
    lintel_depth: num("Lintel depth", 0.075, 0.6),
    lintel_bearing: num("Lintel bearing", 0.075, 0.6),
    provide_sunshades: z.boolean(),
    sunshade_projection: num("Sunshade projection", 0, 1.5),
    pile_diameter: num("Pile diameter", 0.2, 2.5),
    pile_depth: num("Pile depth", 2, 80),
    piles_per_column: int("Piles per column", 1, 20),
    raft_thickness: num("Raft thickness", 0.2, 3),
    rcc_wall_thickness: num("RCC wall thickness", 0.075, 0.4),
  }),
  materials: z.object({
    concrete_supply: choice,
    cement_type: choice,
    grades: z.object({
      pcc: choice,
      footing: choice,
      column: choice,
      beam: choice,
      slab: choice,
      lintel: choice,
    }),
    steel_grade: choice,
    external_masonry: masonry,
    internal_masonry: masonry,
    partition_masonry: masonry,
    mortar_ratio: num("Mortar ratio", 2, 10),
    sand_type: choice,
    plaster: z.object({
      internal_mm: num("Internal plaster", 0, 50),
      internal_ratio: num("Internal plaster ratio", 2, 10),
      external_mm: num("External plaster", 0, 50),
      external_ratio: num("External plaster ratio", 2, 10),
      ceiling_mm: num("Ceiling plaster", 0, 30),
      ceiling_ratio: num("Ceiling plaster ratio", 2, 10),
      gypsum_internal: z.boolean(),
    }),
    waterproofing: choice,
    anti_termite_treatment: z.boolean(),
  }),
  finishes: z.object({
    package: choice,
    flooring: z.record(z.string(), z.string()),
    skirting_height: num("Skirting height", 0, 0.3),
    toilet_dado_height: num("Toilet dado height", 0, 3.5),
    kitchen_dado_height: num("Kitchen dado height", 0, 3),
    interior_paint: choice,
    exterior_paint: choice,
    door_frame: choice,
    door_shutter: choice,
    window_material: choice,
    window_grills: z.boolean(),
    false_ceiling_rooms: z.array(z.string()),
    kitchen_platform_length: num("Kitchen platform length", 0, 30),
  }),
  openings: z.object({
    door_height: num("Door height", 1.8, 3.5),
    window_height: num("Window height", 0.3, 3),
    window_sill: num("Window sill", 0, 2),
    ventilator_height: num("Ventilator height", 0.2, 1.2),
    ventilator_sill: num("Ventilator sill", 1, 3),
    schedule: z.array(
      z.object({
        tag: z.string().trim().min(1, { error: "Tag is required" }).max(12),
        width: num("Width", 0.3, 6),
        height: num("Height", 0.3, 4),
        sill: num("Sill", 0, 3),
      }),
    ),
  }),
  services: z.object({
    electrical: z.boolean(),
    plumbing: z.boolean(),
    fire_fighting: z.boolean(),
    hvac: z.boolean(),
    external_development: z.boolean(),
    interiors: z.boolean(),
  }),
  cost: z.object({
    rate_source: choice,
    rate_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, { error: "Use a valid date" })
      .nullable()
      .or(z.literal("").transform(() => null)),
    escalation_pct_per_year: num("Escalation", 0, 50),
    months_to_construction_midpoint: int("Months", 0, 120),
    include_gst: z.boolean(),
    include_transport: z.boolean(),
    contingency_pct: num("Contingency", 0, 30),
    wastage_overrides: z.record(z.string(), z.number()),
    include_labour: z.boolean(),
    labour_overhead_pct: num("Labour overhead", 0, 30),
  }),
}) as z.ZodType<ProjectIntake>;

// ---------------------------------------------------------------- issues

/** Group server issues by their dotted `field` path (issues without a field go under ""). */
export function issuesByField(issues: Issue[]): Record<string, Issue[]> {
  const out: Record<string, Issue[]> = {};
  for (const i of issues) {
    const k = i.field ?? "";
    (out[k] ??= []).push(i);
  }
  return out;
}

/** Issues for a field, including issues reported on a nested path (e.g. `openings.schedule.0.width` for `openings.schedule`). */
export function issuesFor(map: Record<string, Issue[]>, path: string): Issue[] {
  const exact = map[path] ?? [];
  return exact;
}

// ---------------------------------------------------------------- labels

export const SECTION_LABELS: Record<keyof ProjectIntake, string> = {
  location: "Location",
  property: "Property type",
  building: "Building",
  structure: "Structure",
  materials: "Materials",
  finishes: "Finishes",
  openings: "Doors & windows",
  services: "Services",
  cost: "Cost settings",
};

export const FIELD_LABELS: Record<string, string> = {
  "location.state_code": "State / UT",
  "location.city": "City / town",
  "location.district": "District",
  "location.pincode": "PIN code",
  "location.site_setting": "Site setting",
  "location.seismic_zone": "Seismic zone",
  "location.wind_speed": "Basic wind speed",
  "location.coastal": "Coastal site",
  "location.exposure": "Exposure condition",
  "property.category": "Property category",
  "property.subtype": "Property type",
  "property.units": "Number of units",
  "building.floors_above_ground": "Floors above ground",
  "building.basements": "Basements",
  "building.stilt_parking": "Stilt parking",
  "building.ground_floor_height": "Ground floor height",
  "building.typical_floor_height": "Typical floor height",
  "building.basement_height": "Basement height",
  "building.plinth_height": "Plinth height",
  "building.parapet_height": "Parapet height",
  "building.lifts": "Lifts",
  "building.declared_built_up_area": "Declared built-up area",
  "structure.system": "Structural system",
  "structure.soil": "Soil type",
  "structure.soil_report_available": "Soil report available",
  "structure.safe_bearing_capacity": "Safe bearing capacity",
  "structure.foundation": "Foundation type",
  "structure.foundation_depth": "Foundation depth",
  "structure.structural_drawings_available": "Structural drawings available",
  "structure.slab_thickness": "Slab thickness",
  "structure.beam_depth": "Beam depth",
  "structure.beam_width": "Beam width",
  "structure.column_width": "Column width",
  "structure.column_depth": "Column depth",
  "structure.plinth_beam_width": "Plinth beam width",
  "structure.plinth_beam_depth": "Plinth beam depth",
  "structure.lintel_depth": "Lintel depth",
  "structure.lintel_bearing": "Lintel bearing",
  "structure.provide_sunshades": "Sunshades (chajjas)",
  "structure.sunshade_projection": "Sunshade projection",
  "structure.pile_diameter": "Pile diameter",
  "structure.pile_depth": "Pile depth",
  "structure.piles_per_column": "Piles per column",
  "structure.raft_thickness": "Raft thickness",
  "structure.rcc_wall_thickness": "RCC wall thickness",
  "materials.concrete_supply": "Concrete supply",
  "materials.cement_type": "Cement type",
  "materials.grades": "Concrete grades",
  "materials.grades.pcc": "PCC grade",
  "materials.grades.footing": "Footing grade",
  "materials.grades.column": "Column grade",
  "materials.grades.beam": "Beam grade",
  "materials.grades.slab": "Slab grade",
  "materials.grades.lintel": "Lintel grade",
  "materials.steel_grade": "Steel grade",
  "materials.external_masonry.unit": "External wall masonry",
  "materials.internal_masonry.unit": "Internal wall masonry",
  "materials.partition_masonry.unit": "Partition masonry",
  "materials.mortar_ratio": "Masonry mortar ratio",
  "materials.sand_type": "Sand type",
  "materials.plaster.internal_mm": "Internal plaster thickness",
  "materials.plaster.external_mm": "External plaster thickness",
  "materials.plaster.ceiling_mm": "Ceiling plaster thickness",
  "materials.waterproofing": "Waterproofing",
  "materials.anti_termite_treatment": "Anti-termite treatment",
  "finishes.package": "Finish package",
  "finishes.flooring": "Flooring overrides",
  "finishes.skirting_height": "Skirting height",
  "finishes.toilet_dado_height": "Toilet dado height",
  "finishes.kitchen_dado_height": "Kitchen dado height",
  "finishes.interior_paint": "Interior paint",
  "finishes.exterior_paint": "Exterior paint",
  "finishes.door_frame": "Door frame",
  "finishes.door_shutter": "Door shutter",
  "finishes.window_material": "Window material",
  "finishes.window_grills": "Window grills",
  "finishes.false_ceiling_rooms": "False ceiling rooms",
  "finishes.kitchen_platform_length": "Kitchen platform length",
  "openings.door_height": "Door height",
  "openings.window_height": "Window height",
  "openings.window_sill": "Window sill",
  "openings.ventilator_height": "Ventilator height",
  "openings.ventilator_sill": "Ventilator sill",
  "openings.schedule": "Door & window schedule",
  "services.electrical": "Electrical",
  "services.plumbing": "Plumbing",
  "services.fire_fighting": "Fire fighting",
  "services.hvac": "HVAC",
  "services.external_development": "External development",
  "services.interiors": "Furniture & site items",
  "cost.rate_source": "Rate source",
  "cost.rate_date": "Rate date",
  "cost.escalation_pct_per_year": "Escalation per year",
  "cost.months_to_construction_midpoint": "Months to construction midpoint",
  "cost.include_gst": "Include GST",
  "cost.include_transport": "Include transport",
  "cost.contingency_pct": "Contingency",
  "cost.wastage_overrides": "Wastage overrides",
  "cost.include_labour": "Include labour",
  "cost.labour_overhead_pct": "Labour contractor margin",
};

/** "building.typical_floor_height" → "Building › Typical floor height". */
export function fieldLabel(path: string | null | undefined): string {
  if (!path) return "General";
  const section = path.split(".")[0] as keyof ProjectIntake;
  const sectionLabel = SECTION_LABELS[section];
  let label = FIELD_LABELS[path];
  if (!label) {
    // Fall back to the nearest known ancestor, then a humanised leaf.
    const parts = path.split(".");
    for (let i = parts.length - 1; i > 1 && !label; i--) label = FIELD_LABELS[parts.slice(0, i).join(".")];
    if (!label) {
      const leaf = parts[parts.length - 1].replace(/_/g, " ");
      label = leaf.charAt(0).toUpperCase() + leaf.slice(1);
    }
  }
  return sectionLabel ? `${sectionLabel} › ${label}` : label;
}

// ---------------------------------------------------------------- steps

export interface WizardStepDef {
  id: string;
  title: string;
  description: string;
  /** Intake top-level sections covered by this step (used to route issues/errors). */
  sections: (keyof ProjectIntake)[];
}

export const WIZARD_STEPS: WizardStepDef[] = [
  { id: "location", title: "Location", description: "Site and climate context", sections: ["location"] },
  { id: "property", title: "Property type", description: "What is being built", sections: ["property"] },
  { id: "building", title: "Building", description: "Floors and heights", sections: ["building"] },
  { id: "structure", title: "Structure", description: "System, soil, members", sections: ["structure"] },
  { id: "materials", title: "Materials", description: "Concrete, steel, masonry", sections: ["materials"] },
  { id: "finishes", title: "Finishes", description: "Flooring, paint, openings", sections: ["finishes", "openings"] },
  { id: "services", title: "Services", description: "MEP scope", sections: ["services"] },
  { id: "cost", title: "Cost settings", description: "Rates, taxes, escalation", sections: ["cost"] },
  { id: "review", title: "Review", description: "Check and save", sections: [] },
];

/** Index of the wizard step that owns a dotted field path (−1 if none). */
export function stepForField(path: string | null | undefined): number {
  if (!path) return -1;
  const section = path.split(".")[0] as keyof ProjectIntake;
  return WIZARD_STEPS.findIndex((s) => s.sections.includes(section));
}
