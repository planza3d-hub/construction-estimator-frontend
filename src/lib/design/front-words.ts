// The words a front elevation is described with. The design service knows the
// same lists (`design-service/src/front.rs`; a test there compares the two).

/** Surfaces and what they are called for the customer. */
export const FRONT_MATERIALS = {
  paint: "Paint",
  texture_paint: "Texture paint",
  concrete: "Fair-faced concrete",
  stone: "Natural stone",
  granite: "Granite",
  travertine: "Travertine",
  marble_white: "White marble",
  brick: "Exposed brick",
  teak: "Wood look, teak",
  walnut: "Wood look, walnut",
  oak: "Wood look, oak",
  metal: "Metal",
  glass: "Glass",
  roof_tile: "Clay roof tiles",
  leaf: "Plants",
};

/** What can stand on a front. */
export const FRONT_KINDS = {
  cladding: "Cladding",
  grooves: "Grooves",
  frame: "Box frame",
  fins: "Vertical louvres",
  louvres: "Horizontal louvres",
  screen: "Jaali screen",
  band: "Band",
  cornice: "Cornice",
  canopy: "Canopy",
  balcony: "Ledge balcony",
  pergola: "Pergola",
  roof: "Sloped roof",
  pediment: "Pediment",
  arch: "Arch",
  column: "Columns",
  dome: "Dome",
  planter: "Planter",
  lamp: "Wall lights",
  strip: "Light strip",
  plate: "Name plate",
  block: "Block",
};

export const FRONT_STYLES: Record<keyof typeof FRONT_KINDS, string[]> = {
  cladding: ["plain", "planks", "boards", "fluted", "panels", "blocks"],
  grooves: ["horizontal", "vertical", "grid"],
  frame: ["full", "open_bottom", "open_top", "l_left", "l_right", "c_left", "c_right"],
  fins: ["straight", "turned", "round"],
  louvres: ["straight", "turned"],
  screen: ["grid", "diamond", "star", "circles", "leaf", "brick"],
  band: ["plain"],
  cornice: ["stepped", "brackets"],
  canopy: ["slab", "glass", "wedge"],
  balcony: ["glass", "bars", "lines", "jaali", "solid"],
  pergola: ["beams"],
  roof: ["lean", "gable", "hip"],
  pediment: ["triangle", "curve"],
  arch: ["round", "flat", "pointed", "lobed"],
  column: ["square", "round", "classic", "tapered"],
  dome: ["dome", "chhatri"],
  planter: ["box"],
  lamp: ["up_down", "lantern", "globe", "spot"],
  strip: ["line"],
  plate: ["plain"],
  block: ["box", "cylinder", "slope_left", "slope_right"],
};

export const FRONT_CHOICES = {
  bars: { none: "No grille", grid: "Square grille", vertical: "Upright bars", horizontal: "Level bars" },
  surround: { none: "No trim", flat: "Flat trim", box: "Box around the window", arch: "Arch over the window" },
  shade: { none: "No sunshade", slab: "Sunshade slab", tiled: "Tiled sunshade" },
  door: { flush: "Flush", panel: "Panelled", slats: "With grooves", glass: "With glass" },
  railing: { solid: "Solid wall", glass: "Glass", bars: "Upright bars", lines: "Level bars", jaali: "Jaali" },
  parapet: { solid: "Solid wall", glass: "Glass on a low wall", bars: "Upright bars on a low wall", lines: "Level bars on a low wall", jaali: "Jaali on a low wall", none: "None" },
  gate: { bars: "Upright bars", slats: "Level slats", solid: "Closed panels", jaali: "Jaali" },
} as const;
