// Same rule as the backend's `FinishInput::flooring_for` (crates/intake), so the
// 3D floors show exactly the finish that the BOQ measures and prices.
import type { FloorFinish } from "./textures";

const WET = new Set(["toilet", "bathroom", "utility"]);
const KNOWN: FloorFinish[] = [
  "ceramic_tile",
  "anti_skid_tile",
  "vitrified600",
  "vitrified800",
  "large_slab_tile",
  "granite",
  "marble",
  "kota_stone",
  "wooden",
  "cement_concrete",
  "terrazzo",
  "pattern_tile",
  "terracotta_tile",
  "paver_block",
  "cobble_stone",
];

export interface FinishesLike {
  window_grills?: boolean;
  package?: string | null;
  flooring?: Record<string, string> | null;
}

export function flooringFor(kind: string, finishes?: FinishesLike | null): FloorFinish | null {
  const override = finishes?.flooring?.[kind];
  if (override && (KNOWN as string[]).includes(override)) return override as FloorFinish;
  if (kind === "lift" || kind === "duct") return null;
  if (WET.has(kind) || kind === "balcony" || kind === "terrace") return "anti_skid_tile";
  if (kind === "parking") return "cement_concrete";
  if (kind === "staircase") return "granite";
  switch (finishes?.package ?? "standard") {
    case "economy":
      return "ceramic_tile";
    case "premium":
      return "vitrified800";
    case "luxury":
      return kind === "bedroom" ? "wooden" : "marble";
    default:
      return "vitrified600";
  }
}

export const FINISH_LABEL: Record<FloorFinish, string> = {
  ceramic_tile: "Ceramic tile",
  anti_skid_tile: "Anti-skid tile",
  vitrified600: "Vitrified 600×600",
  vitrified800: "Vitrified 800×800",
  large_slab_tile: "Large slab tile",
  granite: "Granite",
  marble: "Marble",
  kota_stone: "Kota stone",
  wooden: "Engineered wood",
  cement_concrete: "Cement concrete",
  terrazzo: "Terrazzo",
  pattern_tile: "Patterned cement tile",
  terracotta_tile: "Terracotta tile",
  paver_block: "Interlocking pavers",
  cobble_stone: "Granite cobbles",
};
