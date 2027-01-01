"use client";
// Library objects (furniture, cars, trees, gates…) as 3D meshes.
// Item parts are in the item's local frame (X right, Y back, Z up) and are
// mapped to three.js as (x, z, −y), matching the plan → world convention.
import * as React from "react";
import * as THREE from "three";
import type { PlacedObject } from "@/lib/types";
import { catalogItem } from "@/lib/design/catalog";
import type { Mat, Part } from "@/lib/design/shapes";
import { foliageGeometry, realSurfaces, roundedBox, sizedBox } from "./realism";
import { styleOf } from "@/lib/design/room-design";
import { LibraryModel } from "./library-model";
import { designedParts } from "./designed";
import type { KitchenSetting } from "./kitchen3d";
import { placeMatrix, type MeshPart } from "./merge";
import { SharedMerged } from "./merged";
import { carParts } from "./cars";
import { waterTank } from "./exterior";
import { GRASS_REPEAT, grassBlades, grassExclusions, grassTufts } from "./grass";
import { grassMaterial } from "./library";

// ---------------------------------------------------------------- materials

function canvasTexture(size: number, draw: (g: CanvasRenderingContext2D, s: number) => void, repeat = 1): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  draw(g, size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function noise(g: CanvasRenderingContext2D, s: number, base: string, spots: string[], n: number, r: [number, number]) {
  g.fillStyle = base;
  g.fillRect(0, 0, s, s);
  for (let i = 0; i < n; i++) {
    g.fillStyle = spots[i % spots.length];
    const x = Math.random() * s;
    const y = Math.random() * s;
    const rr = r[0] + Math.random() * (r[1] - r[0]);
    g.globalAlpha = 0.25 + Math.random() * 0.45;
    g.fillRect(x, y, rr, rr * (0.6 + Math.random()));
  }
  g.globalAlpha = 1;
}

let texCache: Record<string, THREE.Texture> | null = null;
export function sharedTextures(): Record<string, THREE.Texture> {
  if (texCache) return texCache;
  texCache = {
    leaf: canvasTexture(256, (g, s) => noise(g, s, "#47773a", ["#2c4f24", "#5f9446", "#7aa95a", "#24401d", "#88b36a"], 5200, [2, 5])),
    paving: canvasTexture(256, (g, s) => {
      g.fillStyle = "#b9b0a2";
      g.fillRect(0, 0, s, s);
      const n = 8;
      const b = s / n;
      for (let i = 0; i < n; i++)
        for (let j = 0; j < n; j++) {
          const v = 165 + Math.floor(Math.random() * 30);
          g.fillStyle = `rgb(${v},${v - 6},${v - 16})`;
          g.fillRect(i * b + 1.5, j * b + 1.5, b - 3, b - 3);
        }
    }),
    brick: canvasTexture(256, (g, s) => {
      g.fillStyle = "#d9d2c6";
      g.fillRect(0, 0, s, s);
      const rows = 8;
      const h = s / rows;
      for (let r = 0; r < rows; r++)
        for (let k = -1; k < 4; k++) {
          const w = s / 4;
          const x = k * w + (r % 2 ? w / 2 : 0);
          const v = 150 + Math.floor(Math.random() * 40);
          g.fillStyle = `rgb(${v + 40},${v - 30},${v - 60})`;
          g.fillRect(x + 2, r * h + 2, w - 4, h - 4);
        }
    }),
    tarmac: canvasTexture(256, (g, s) => noise(g, s, "#4a4c50", ["#3d3f42", "#5a5c60", "#6a6c70"], 3000, [1, 2])),
    water: canvasTexture(256, (g, s) => {
      const grd = g.createLinearGradient(0, 0, s, s);
      grd.addColorStop(0, "#5fb8d6");
      grd.addColorStop(1, "#2f8fb8");
      g.fillStyle = grd;
      g.fillRect(0, 0, s, s);
      g.strokeStyle = "rgba(255,255,255,0.25)";
      for (let i = 0; i < 40; i++) {
        g.beginPath();
        const y = Math.random() * s;
        g.moveTo(0, y);
        for (let x = 0; x <= s; x += 16) g.lineTo(x, y + Math.sin(x / 20 + i) * 3);
        g.stroke();
      }
    }),
    solar: canvasTexture(128, (g, s) => {
      g.fillStyle = "#1b2a4a";
      g.fillRect(0, 0, s, s);
      g.strokeStyle = "#8fa3c8";
      g.lineWidth = 1;
      for (let i = 0; i <= 6; i++) {
        g.beginPath();
        g.moveTo((i * s) / 6, 0);
        g.lineTo((i * s) / 6, s);
        g.stroke();
        g.beginPath();
        g.moveTo(0, (i * s) / 6);
        g.lineTo(s, (i * s) / 6);
        g.stroke();
      }
    }),
  };
  for (const [name, t] of Object.entries(texCache)) t.name = name; // known by name in the calculated photo
  return texCache;
}

const BASE: Record<Exclude<Mat, "body">, THREE.MeshStandardMaterialParameters & { physical?: THREE.MeshPhysicalMaterialParameters; tex?: string }> = {
  fabric: { color: "#8b95a5", roughness: 0.95 },
  fabric2: { color: "#6f7a8a", roughness: 0.95 },
  cushion: { color: "#e9e4da", roughness: 0.95 },
  wood: { color: "#a27a55", roughness: 0.6 },
  woodDark: { color: "#5b4030", roughness: 0.55 },
  woodLight: { color: "#d2b48c", roughness: 0.6 },
  metal: { color: "#6b7078", roughness: 0.45, metalness: 0.7 },
  chrome: { color: "#d8dde2", roughness: 0.15, metalness: 1 },
  black: { color: "#1c1d20", roughness: 0.5 },
  rubber: { color: "#18191b", roughness: 0.9 },
  glass: { color: "#4a6573", roughness: 0.03, metalness: 0, transparent: true, opacity: 0.55, envMapIntensity: 1.8, physical: { clearcoat: 1, ior: 1.52 } },
  mirror: { color: "#e6eef2", roughness: 0.02, metalness: 1, userData: { reflecting: "mirror" } },
  white: { color: "#f4f4f2", roughness: 0.4 },
  ceramic: { color: "#fbfbfa", roughness: 0.15, physical: { clearcoat: 0.8 } },
  marble: { color: "#ece8e1", roughness: 0.2 },
  granite: { color: "#3b3a3d", roughness: 0.25 },
  leaf: { color: "#c3cfae", roughness: 0.92, tex: "leaf", envMapIntensity: 0.55 },
  leaf2: { color: "#b4bf8e", roughness: 0.92, tex: "leaf", envMapIntensity: 0.55 },
  leafDark: { color: "#3d5f2d", roughness: 0.9, envMapIntensity: 0.5 },
  trunk: { color: "#6b4f36", roughness: 0.95 },
  water: { color: "#ffffff", roughness: 0.05, metalness: 0.1, tex: "water", physical: { clearcoat: 1 } },
  grass: { color: "#ffffff", roughness: 1, tex: "grass" },
  soil: { color: "#6a4f37", roughness: 1 },
  stone: { color: "#cfc7b9", roughness: 0.85 },
  paving: { color: "#ffffff", roughness: 0.9, tex: "paving" },
  concrete: { color: "#bdb8b0", roughness: 0.9 },
  brick: { color: "#ffffff", roughness: 0.9, tex: "brick" },
  plaster: { color: "#efe9df", roughness: 0.92 },
  light: { color: "#fff6d8", emissive: "#ffe9a8", emissiveIntensity: 0.6, roughness: 0.3 },
  red: { color: "#c0262d", emissive: "#5a0000", emissiveIntensity: 0.3, roughness: 0.3 },
  flower1: { color: "#e2455d", roughness: 0.8 },
  flower2: { color: "#f1c232", roughness: 0.8 },
  solar: { color: "#ffffff", roughness: 0.2, metalness: 0.4, tex: "solar" },
  tarmac: { color: "#ffffff", roughness: 0.95, tex: "tarmac" },
  paint: { color: "#e3b23c", roughness: 0.4, metalness: 0.2 },
};

/** Materials that get a true-scale grain or weave. */
const SURFACE: Partial<Record<Mat, string>> = { wood: "grain", woodDark: "grain", woodLight: "grain", fabric: "weave", fabric2: "weave", cushion: "weave", plaster: "plaster", concrete: "concrete" };

const matCache = new Map<string, THREE.Material>();

/** Shared material for a part; `body` is the object's colour. */
export function materialFor(m: Mat, body: string | undefined, item: string): THREE.Material {
  if (m === "grass") return grassMaterial();
  const isVehicle = item.startsWith("car-") || ["motorbike", "scooter", "bicycle", "tempo", "auto-rickshaw"].includes(item);
  const key = m === "body" || m === "fabric" || m === "fabric2" ? `${m}|${body ?? ""}|${isVehicle}` : m;
  let mat = matCache.get(key);
  if (mat) return mat;
  if (m === "body") {
    mat = isVehicle
      ? new THREE.MeshPhysicalMaterial({ color: body ?? "#9aa3ad", roughness: 0.264, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.073, envMapIntensity: 1.18, userData: { vehicle: "paint" }, side: THREE.DoubleSide })
      : new THREE.MeshStandardMaterial({ color: body ?? "#9aa3ad", roughness: 0.5, metalness: 0.1 });
  } else {
    const { physical, tex, ...p } = BASE[m];
    const params: THREE.MeshStandardMaterialParameters = { ...p };
    if ((m === "fabric" || m === "fabric2") && body) params.color = m === "fabric" ? body : new THREE.Color(body).multiplyScalar(0.8);
    if (tex === "paving") {
      params.map = realSurfaces().pavers.map;
      params.bumpMap = realSurfaces().pavers.bump ?? null;
    } else if (tex) params.map = sharedTextures()[tex];
    mat = physical ? new THREE.MeshPhysicalMaterial({ ...params, ...physical }) : new THREE.MeshStandardMaterial(params);
  }
  const surface = SURFACE[m];
  if (surface && mat instanceof THREE.MeshStandardMaterial) {
    const s = realSurfaces()[surface];
    mat.map = s.map;
    if (s.bump) {
      mat.bumpMap = s.bump;
      mat.bumpScale = m === "plaster" || m === "concrete" ? 0.26 : 0.6;
    }
    mat.userData.project = s.metres;
  }
  matCache.set(key, mat);
  return mat;
}

// ---------------------------------------------------------------- geometry

const unitBox = new THREE.BoxGeometry(1, 1, 1);
const ribbedTank = waterTank(48);
const unitSphere = new THREE.SphereGeometry(1, 32, 20);
const cylCache = new Map<string, THREE.CylinderGeometry>();
function cylGeom(ratio: number, seg: number): THREE.CylinderGeometry {
  const key = `${ratio.toFixed(3)}|${seg}`;
  let g = cylCache.get(key);
  if (!g) {
    g = new THREE.CylinderGeometry(ratio, 1, 1, seg);
    cylCache.set(key, g);
  }
  return g;
}

interface MeshSpec {
  geometry: THREE.BufferGeometry;
  position: [number, number, number];
  rotation: [number, number, number];
  scale: [number, number, number];
  m: Mat;
  shadow: boolean;
}

/** World metres covered by one repeat of a textured material. */
const TEX_METRES: Partial<Record<Mat, number>> = { grass: GRASS_REPEAT, paving: 1.6, tarmac: 3, brick: 1.2, water: 3, solar: 1 };

/** Edge rounding per material: soft furniture and car bodies get real radii, hard goods a fine bevel. */
function edgeRadius(m: Mat, w: number, h: number, d: number, vehicle: boolean): number {
  const min = Math.min(w, h, d);
  switch (m) {
    case "body":
      return vehicle ? Math.min(0.16, min * 0.38) : Math.min(0.03, min * 0.2);
    case "fabric":
    case "fabric2":
      return Math.min(0.085, min * 0.4);
    case "cushion":
      return Math.min(0.1, min * 0.48);
    case "glass":
      return vehicle ? Math.min(0.1, min * 0.35) : 0;
    case "wood":
    case "woodDark":
    case "woodLight":
    case "white":
    case "ceramic":
    case "marble":
    case "granite":
    case "paint":
    case "metal":
    case "black":
    case "rubber":
      return Math.min(0.012, min * 0.15);
    default:
      return 0;
  }
}

function partMesh(p: Part, vehicle: boolean, k: number): MeshSpec {
  switch (p.s) {
    case "box": {
      const position: [number, number, number] = [p.x, p.z + p.h / 2, -p.y];
      const rotation: [number, number, number] = [p.rx ?? 0, p.rz ?? 0, 0];
      const shadow = p.h > 0.03;
      const tm = TEX_METRES[p.m];
      if (tm) return { geometry: sizedBox(p.w, p.h, p.d, tm), position, rotation, scale: [1, 1, 1], m: p.m, shadow };
      const rad = edgeRadius(p.m, p.w, p.h, p.d, vehicle);
      if (rad > 0.002) return { geometry: roundedBox(p.w, p.h, p.d, rad), position, rotation, scale: [1, 1, 1], m: p.m, shadow };
      return { geometry: unitBox, position, rotation, scale: [p.w, p.h, p.d], m: p.m, shadow };
    }
    case "cyl": {
      const ratio = (p.r2 ?? p.r) / p.r;
      const g = cylGeom(ratio, Math.max(p.seg ?? 18, 24));
      if (p.axis === "x")
        return { geometry: g, position: [p.x, p.z, -p.y], rotation: [0, 0, Math.PI / 2], scale: [p.r, p.h, p.r], m: p.m, shadow: true };
      if (p.axis === "y")
        return { geometry: g, position: [p.x, p.z, -p.y], rotation: [Math.PI / 2, 0, 0], scale: [p.r, p.h, p.r], m: p.m, shadow: true };
      return { geometry: g, position: [p.x, p.z + p.h / 2, -p.y], rotation: [0, 0, 0], scale: [p.r, p.h, p.r], m: p.m, shadow: p.h > 0.03 };
    }
    case "sph": {
      const leafy = p.m === "leaf" || p.m === "leaf2" || p.m === "leafDark";
      return {
        geometry: leafy ? foliageGeometry(k) : unitSphere,
        position: [p.x, p.z, -p.y],
        rotation: leafy ? [0, k * 1.3, 0] : [0, 0, 0],
        scale: [p.r * (p.sx ?? 1), p.r * (p.sz ?? 1), p.r * (p.sy ?? 1)],
        m: p.m,
        shadow: true,
      };
    }
  }
}

/** Designed plants are drawn from a scanned model. */
const leafy = (o: PlacedObject) => o.item === "potted-plant" && !!styleOf(o.style) && styleOf(o.style) !== "palm";

/** What an object needs to know about the room it stands in. */
export interface Surrounding {
  /** Colour of cushions and books. */
  accent?: string;
  kitchen?: KitchenSetting;
}

/** Reuse the detailed meshes for ordinary catalogue furniture. Keep the
 * compact model for unusually small pieces where the fittings won't fit. */
function furnish(o: PlacedObject, height: number, color?: string): PlacedObject | null {
  if (o.style || o.parts?.length) return null;
  const { width: w, depth: d, item } = o;
  const h = o.height ?? height;
  const styled = (style: string, material: string, tint: string) =>
    ({ ...o, height: h, style: "design:" + style, material: o.material || material, color: tint });
  if (item === "potted-plant" && w >= 0.36 && d >= 0.36 && h >= 0.72) return styled("palm", "paint", color ?? "#d4c9b6");
  if (item === "ceiling-fan") return { ...styled("blades", "walnut", color ?? "#865c3d"), elevation: o.elevation ?? catalogItem(item)?.elev };
  if (item === "sofa-3" || item === "sofa-2" || item === "armchair" || item === "sofa-l") {
    const corner = item === "sofa-l";
    const min = corner ? 2.3 : item === "sofa-3" ? 1.75 : item === "sofa-2" ? 1.4 : 0.74;
    if (w >= min && h >= 0.7 && d >= (corner ? 1.45 : 0.7)) return styled("modern", "weave", color ?? "#8b95a5");
  }
  if (item.startsWith("bed-") && w >= 0.86 && d >= 1.7 && h >= 0.85)
    return { ...styled("upholstered", "walnut", "#875f40"), second: o.second ?? color };
  if (item === "wardrobe" && w >= 0.72 && d >= 0.35 && h >= 1.6)
    return { ...styled("flush", "walnut", color ?? "#986e4d"), second: o.second ?? color ?? "#c4a582" };
  if (item === "coffee-table" && w >= 0.83 && d >= 0.46 && h >= 0.25) return styled("open", "oak", color ?? "#a87c55");
  if (item === "tv-unit" && w >= 1.45 && d >= 0.32 && Math.abs(h - 0.5) < 0.01) return styled("console", "walnut", color ?? "#754d34");
  if (item === "bookshelf" && w >= 0.75 && d >= 0.24 && h >= 1.65) return styled("open", "oak", color ?? "#b48558");
  return null;
}

/** The meshes of one library object, placed in plan space. */
function objectParts(o: PlacedObject, cut: number, around?: Surrounding): MeshPart[] {
  const item = catalogItem(o.item);
  if (!item) return [];
  const base = o.elevation ?? item.elev ?? 0;
  if (base > cut) return [];
  if (leafy(o)) return [];
  const body = o.color ?? item.color;
  const detailed = Number.isFinite(cut) ? null : furnish(o, item.h, body);
  const designed = designedParts(detailed ?? o, detailed && o.item.startsWith("bed-") ? body : around?.accent, around?.kitchen);
  if (designed) return designed;
  const vehicle = o.item.startsWith("car-") || ["motorbike", "scooter", "bicycle", "tempo", "auto-rickshaw"].includes(o.item);
  const hung = base > 1.9; // fans and lamps sit next to the light source: their shadows would cover the room
  const at = placeMatrix([o.x, base, -o.y], [0, (o.rotation * Math.PI) / 180, 0], [o.mirrored ? -1 : 1, 1, 1]);
  if (o.item === "water-tank" && (o.height ?? item.h) > 0.2 && !Number.isFinite(cut)) {
    const h = (o.height ?? item.h) - 0.15;
    return [
      { geometry: roundedBox(o.width + 0.3, 0.15, o.depth + 0.3, 0.012), material: materialFor("concrete", body, o.item), cast: true,
        matrix: at.clone().multiply(placeMatrix([0, 0.075, 0], [0, 0, 0])) },
      { geometry: ribbedTank, material: materialFor("body", body, o.item), cast: true,
        matrix: at.clone().multiply(placeMatrix([0, 0.15 + h / 2, 0], [0, 0, 0], [o.width / 2, h, o.depth / 2])) },
    ];
  }
  if (o.item.startsWith("car-")) {
    const car = carParts(o.item, o.width, o.depth, o.height ?? item.h, at, materialFor("body", body, o.item), cut);
    if (car) return car;
  }
  return item
    .model(o.width, o.depth, o.height ?? item.h)
    .map((p, k) => partMesh(p, vehicle, k))
    .filter((s) => s.position[1] - s.scale[1] / 2 <= cut - base)
    .map((s) => ({ geometry: s.geometry, material: materialFor(s.m, body, o.item), cast: s.shadow && s.m !== "glass" && !hung, matrix: at.clone().multiply(placeMatrix(s.position, s.rotation, s.scale)) }));
}

/** All library objects of one floor. `cut` hides items above that height (cutaway). */
export function Objects3D({ objects, cut = Infinity, aroundOf }: { objects: PlacedObject[]; cut?: number; aroundOf?: (o: PlacedObject) => Surrounding | undefined }) {
  const make = React.useCallback(() => {
    const parts = objects.flatMap((o) => objectParts(o, cut, aroundOf?.(o)));
    const lawns = objects.filter(o => o.item === "lawn");
    if (lawns.length) {
      const blocked = grassExclusions(objects.filter(o => o.item !== "lawn"));
      for (const o of lawns) {
        const top = (o.elevation ?? 0) + (o.height ?? catalogItem(o.item)!.h);
        if (top > cut) continue;
        const w = o.width / 2, d = o.depth / 2;
        const a = THREE.MathUtils.degToRad(o.rotation), c = Math.cos(a), s = Math.sin(a);
        const geometry = grassTufts({ x0: -w, x1: w, y0: -d, y1: d }, 9000 / lawns.length,
          (x, y) => blocked(o.x + c*x - s*y, o.y + s*x + c*y));
        if (geometry) parts.push({ geometry, matrix: placeMatrix([o.x, top, -o.y], [0, a, 0]), material: grassBlades, cast: false });
      }
    }
    return parts;
  }, [objects, cut, aroundOf]);
  // everything the shapes depend on
  const name = React.useMemo(() => {
    const around = objects.map((o) => aroundOf?.(o));
    // a kitchen is the same for all its units: named once
    const kitchens = [...new Set(around.map((a) => a?.kitchen).filter(Boolean))];
    return JSON.stringify([cut === Infinity ? null : cut, kitchens, objects.map((o, i) => [o, around[i]?.accent, kitchens.indexOf(around[i]?.kitchen)])]);
  }, [objects, cut, aroundOf]);
  const plants = objects.filter(leafy);
  return (
    <>
      <SharedMerged name={name} make={make} />
      {plants.map((o) => (
        <LibraryModel key={o.id} name="potted_plant_02" position={[o.x, o.elevation ?? 0, -o.y]} turn={(o.x * 7 + o.y * 3) % 6} height={o.height && o.height < 1.1 ? o.height : 0.95} pot={o.color ?? undefined} />
      ))}
    </>
  );
}
