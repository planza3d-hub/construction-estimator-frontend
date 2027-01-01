"use client";
// WebGL scene for the whole building (browser only; see building-3d.tsx).
import * as React from "react";
import * as THREE from "three";
import { Photo } from "@/components/plan3d/photo/photo";
import type { TakePhoto } from "./real-photo";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { CameraControls } from "@react-three/drei";
import { Daylight } from "@/components/plan3d/daylight";
import { photoCamera, photoSize, sunDirection } from "@/components/plan3d/photography";
import type { FloorPlan, FrontSide, PlacedObject, Point, StructuralModel } from "@/lib/types";
import { pointInPolygon, wallLength } from "@/lib/geometry";
import { floorPieces, planBounds, wallPieces, type Box, type Heights } from "@/components/plan3d/model";
import { flooringFor, type FinishesLike } from "@/components/plan3d/flooring";
import { finishLook } from "@/components/plan3d/textures";
import { Objects3D } from "@/components/plan3d/objects3d";
import { AmbientOcclusion, SkyEnvironment, blend, lampBehind, nightAt, pleatedSheet, quickShaders, realSurfaces, sizedBox, surfaceMaterial, worldUV } from "@/components/plan3d/realism";
import { placeMatrix, type MeshPart } from "@/components/plan3d/merge";
import { styleOf } from "@/lib/design/room-design";
import { kitchenOf } from "@/components/plan3d/kitchen3d";
import { accentAt, curtainOpenings, setDaylight } from "@/components/plan3d/room-surfaces";
import { Merged } from "@/components/plan3d/merged";
import type { Storey } from "@/lib/design/storeys";
import { LibraryWatch, RoomInterior, RoomProbe } from "./room-interior";
import { wantShadows } from "@/components/plan3d/light-fade";
import { RoomLights, Walker } from "./walkthrough";
import type { WalkNav } from "./walk-nav";
import { grassMaterial, libraryMaterial } from "@/components/plan3d/library";
import { GRASS_REPEAT, grassBlades, grassExclusions, grassTufts } from "@/components/plan3d/grass";
import { FloorReflection, WalkFloor } from "@/components/plan3d/walk-light";
import { UprightViews, Uprights } from "@/components/plan3d/upright";
import { openingHardware } from "@/components/plan3d/hardware";
import { waterTank, windowGrille } from "@/components/plan3d/exterior";
import { StructureFrame, type Stage } from "./structure-3d";
import { Surroundings } from "./surroundings";
import { type FittedFront, YARD, crownOf, fitFront } from "@/lib/design/front-fit";
import { guessSide } from "@/lib/design/front-sheet";
import { Front3D } from "./front-3d";
import { FRONT_TOUR_SECONDS, TURNED, frontPath } from "./front-tour";

export type ViewPreset = "aerial" | "front" | "street" | "top" | "walk";

export interface BuildingSceneProps {
  storeys: Storey[];
  allStoreys: Storey[];
  roof: boolean;
  ceilingOnTop: boolean;
  heights: Heights;
  finishes?: FinishesLike | null;
  hour: number;
  wallColour: string;
  preset: ViewPreset;
  orbit: boolean;
  frontTour?: boolean;
  stopFrontTour?: () => void;
  frameToken: number;
  shotRef: React.RefObject<((scale: number) => string | null) | null>;
  /** Starts a calculated photo of the view (see plan3d/photo). */
  photoRef?: React.RefObject<TakePhoto | null>;
  takingPhoto?: boolean;
  /** Walk mode: storey index to walk on, and whether room lights are on. */
  walkFloor?: number;
  onWalkFloor?: (index: number) => void;
  lightsOn?: boolean;
  /** Structure view: the frame model and the construction stage to show (undefined = finished building). */
  structure?: StructuralModel;
  stage?: Stage;
  /** Walk mode: shared with the walkthrough HUD (rooms, mini-map, hover labels). */
  walkNav?: WalkNav;
}

const SLAB = 0.15;
const PARAPET = 1.0;
/** Stair cabin on the terrace: height inside. */
const CABIN = 2.3;
const unitBox = new THREE.BoxGeometry(1, 1, 1);

// ---------------------------------------------------------------- materials

function useMats(wallColour: string, inside: boolean, frameColour = "#2f3236", trim?: string) {
  const mats = React.useMemo(() => {
    const ext = surfaceMaterial("plaster", { color: wallColour, roughness: 0.93 }, 0.35);
    const plaster = surfaceMaterial("plaster", { color: "#f4f0e9", roughness: 0.93 }, 0.25);
    // the slab's underside is the painted ceiling
    const slab = surfaceMaterial("plaster", { color: "#f8f6f1", roughness: 0.96, emissive: "#fbf6ec", emissiveIntensity: 0.16 }, 0.08); // a touch of bounce light so ceilings read white, not taupe
    const skirting = new THREE.MeshStandardMaterial({ color: "#c9c1b4", roughness: 0.3, metalness: 0.02 });
    const curtain = surfaceMaterial("curtain", { color: "#f3ebdd", roughness: 1, emissive: "#f3ebdd", emissiveIntensity: 0.06 });
    const slabEdge = surfaceMaterial("concrete", { color: "#e2ddd4", roughness: 0.9 }, 0.3);
    const band = surfaceMaterial("plaster", { color: trim ?? new THREE.Color(wallColour).multiplyScalar(0.82), roughness: 0.9 }, 0.3);
    const plinth = surfaceMaterial("stone", { roughness: 0.88 }, 0.6);
    const concrete = surfaceMaterial("concrete", { color: "#d9d4cb", roughness: 0.9 }, 0.35);
    const mirrorGlass = new THREE.MeshPhysicalMaterial({
      color: "#3e5866",
      roughness: 0.03,
      metalness: 0.0,
      transparent: true,
      opacity: 0.62,
      ior: 1.52,
      reflectivity: 0.6,
      envMapIntensity: 1.8,
      clearcoat: 1,
      clearcoatRoughness: 0.02,
      emissive: "#ffb765",
      emissiveIntensity: 0,
      userData: { reflecting: "glass" },
    });
    // from outside, panes mirror the sky; from inside you look through clear glass
    const clearGlass = new THREE.MeshStandardMaterial({ color: "#dfeaec", roughness: 0.04, transparent: true, opacity: 0.1, envMapIntensity: 0.6, depthWrite: false });
    clearGlass.userData.pane = true;
    const glass = inside ? clearGlass : mirrorGlass;
    const frame = new THREE.MeshStandardMaterial({ color: frameColour, roughness: 0.32, metalness: frameColour === "#2f3236" ? 0.75 : 0.25, envMapIntensity: 1.2 });
    const door = surfaceMaterial("wood", { color: "#d6cbc2", roughness: 0.45 });
    const coping = surfaceMaterial("concrete", { color: trim ?? "#d2cbbf", roughness: 0.85 }, 0.3);
    const terrace = surfaceMaterial("pavers", { color: "#fff6e8", roughness: 0.9 }, 0.2);
    const tank = new THREE.MeshStandardMaterial({ color: "#31302c", roughness: 0.41 });
    const pavers = surfaceMaterial("pavers", { roughness: 0.85 }, 0.5);
    // see-through slab for the structure view, so beams and columns read from above
    const slabGhost = surfaceMaterial("concrete", { color: "#cfcac1", roughness: 0.85, transparent: true, opacity: 0.42, depthWrite: false }, 0.3);
    return { ext, plaster, slab, slabEdge, band, plinth, concrete, glass, frame, door, coping, pavers, skirting, curtain, slabGhost, terrace, tank };
  }, [wallColour, inside, frameColour, trim]);
  React.useEffect(() => () => Object.values(mats).forEach((m) => m.dispose()), [mats]);
  return mats;
}

type Mats = ReturnType<typeof useMats>;

function BoxMesh({ b, material, y0 = 0 }: { b: Box; material: THREE.Material; y0?: number }) {
  const textured = (material as THREE.MeshStandardMaterial).map != null;
  const H = b.z1 - b.z0;
  if (textured && b.length > 0 && H > 0 && b.depth > 0) {
    const metres = (material as THREE.MeshStandardMaterial & { userData: { metres?: number } }).userData.metres ?? 2.5;
    return (
      <mesh
        geometry={sizedBox(b.length, H, b.depth, metres)}
        material={material}
        position={[b.cx, y0 + (b.z0 + b.z1) / 2, -b.cy]}
        rotation={[0, b.angle, 0]}
        castShadow
        receiveShadow
      />
    );
  }
  return (
    <mesh
      geometry={unitBox}
      material={material}
      position={[b.cx, y0 + (b.z0 + b.z1) / 2, -b.cy]}
      rotation={[0, b.angle, 0]}
      scale={[b.length, H, b.depth]}
      castShadow={b.part !== "glass"}
      receiveShadow
    />
  );
}

/** The same box as a part for merging (see plan3d/merge.ts). */
function boxPart(b: Box, material: THREE.Material, y0 = 0): MeshPart {
  const H = b.z1 - b.z0;
  const position: [number, number, number] = [b.cx, y0 + (b.z0 + b.z1) / 2, -b.cy];
  const cast = b.part !== "glass";
  if (b.part === "furniture") return { geometry: pleatedSheet(b.length, H), material, cast, matrix: placeMatrix(position, [0, b.angle, 0]) };
  const m = material as THREE.MeshStandardMaterial;
  if (m.map && b.length > 0 && H > 0 && b.depth > 0)
    return { geometry: sizedBox(b.length, H, b.depth, (m.userData.metres as number | undefined) ?? 2.5), material, cast, matrix: placeMatrix(position, [0, b.angle, 0]) };
  return { geometry: unitBox, material, cast, matrix: placeMatrix(position, [0, b.angle, 0], [b.length, H, b.depth]) };
}

/** Outward unit normal of an external wall (the side with no room). */
function outward(plan: FloorPlan, w: FloorPlan["walls"][number]): Point {
  const L = wallLength(w) || 1;
  const n = { x: -(w.end.y - w.start.y) / L, y: (w.end.x - w.start.x) / L };
  const m = { x: (w.start.x + w.end.x) / 2, y: (w.start.y + w.end.y) / 2 };
  const probe = w.thickness / 2 + 0.3;
  const inRoom = (p: Point) => plan.rooms.some((r) => r.polygon.length >= 3 && pointInPolygon(p, r.polygon));
  const a = inRoom({ x: m.x + n.x * probe, y: m.y + n.y * probe });
  const b = inRoom({ x: m.x - n.x * probe, y: m.y - n.y * probe });
  if (a !== b) return a ? { x: -n.x, y: -n.y } : n;
  // no rooms: away from the plan centre
  const bb = planBounds({ ...plan, objects: [] });
  const c = { x: (bb.x0 + bb.x1) / 2, y: (bb.y0 + bb.y1) / 2 };
  return (m.x - c.x) * n.x + (m.y - c.y) * n.y >= 0 ? n : { x: -n.x, y: -n.y };
}

/** RCC sunshades (chajjas) over outside openings and projecting window sills. */
function facadeDetails(plan: FloorPlan, heights: Heights, own: Set<string>, /** Openings the front design looks after. */ dressed: Set<string>, grills: boolean): Box[] {
  const out: Box[] = [];
  const walls = new Map(plan.walls.map((w) => [w.id, w]));
  for (const o of plan.openings) {
    const w = walls.get(o.wall_id);
    if (!w || w.kind !== "external") continue;
    const L = wallLength(w);
    if (L < 1e-6) continue;
    const dir = { x: (w.end.x - w.start.x) / L, y: (w.end.y - w.start.y) / L };
    const n = outward(plan, w);
    const at = { x: w.start.x + dir.x * o.position, y: w.start.y + dir.y * o.position };
    const angle = Math.atan2(dir.y, dir.x);
    const isDoor = o.kind === "door" || o.kind === "sliding_door";
    const sill = isDoor ? 0 : o.kind === "ventilator" ? heights.ventilatorSill : (o.sill ?? heights.sill);
    const top = isDoor ? (o.height ?? heights.door) : sill + (o.height ?? (o.kind === "ventilator" ? heights.ventilator : heights.window));
    const proj = o.kind === "ventilator" ? 0.3 : isDoor ? 0.75 : 0.6;
    const off = w.thickness / 2 + proj / 2;
    if (grills && o.kind === "window") {
      out.push(...windowGrille({ key: o.id, cx: at.x, cy: at.y, angle, z0: sill, z1: top, length: o.width, depth: w.thickness, part: "frame" }, n.x, n.y));
    }
    if (!dressed.has(o.id)) {
      const lip = w.thickness / 2 + proj - 0.014;
      out.push({ key: `drip-${o.id}`, cx: at.x + n.x * lip, cy: at.y + n.y * lip,
        z0: top + 0.139, z1: top + 0.168, length: o.width + 0.32, depth: 0.058, angle, part: "sill" });
    }
    if (!dressed.has(o.id)) out.push({
      key: `ch-${o.id}`,
      cx: at.x + n.x * off,
      cy: at.y + n.y * off,
      z0: top + 0.08,
      z1: top + 0.16,
      length: o.width + 0.3,
      depth: proj,
      angle,
      part: "lintel",
    });
    // floor-length curtains, drawn back to both sides, on the room side of windows and sliding doors
    // (rooms with a design bring their own)
    if ((o.kind === "window" || o.kind === "sliding_door") && !own.has(o.id)) {
      const ci = -(w.thickness / 2 + 0.08);
      const panel = Math.max(0.3, o.width * 0.28);
      const rodZ = Math.min(top + 0.28, heights.wall - 0.06);
      const place = (along: number, off: number) => ({ cx: w.start.x + dir.x * along + n.x * off, cy: w.start.y + dir.y * along + n.y * off });
      // slim metal rod across the opening, a little wider than the curtains
      out.push({ key: `rod-${o.id}`, ...place(o.position, ci - 0.02), z0: rodZ, z1: rodZ + 0.022, length: o.width + 0.5, depth: 0.022, angle, part: "frame" });
      // each drawn-back panel is one gathered sheet (see pleatedSheet)
      for (const side of [-1, 1]) {
        const along = o.position + side * (o.width / 2 + 0.12) - (side * panel) / 2;
        out.push({ key: `cu-${o.id}-${side}`, ...place(along, ci), z0: 0.02, z1: rodZ - 0.005, length: panel, depth: 0.05, angle, part: "furniture" });
      }
    }
    if (!isDoor && !dressed.has(o.id)) {
      const so = w.thickness / 2 + 0.04;
      out.push({ key: `ws-${o.id}`, cx: at.x + n.x * so, cy: at.y + n.y * so, z0: sill - 0.05, z1: sill, length: o.width + 0.1, depth: 0.08, angle, part: "sill" });
    }
  }
  return out;
}

/** Room polygons extruded into slabs (plan → world: shape xy, extruded up). */
function Slabs({ polys, y, thickness, material, edge }: { polys: Point[][]; y: number; thickness: number; material: THREE.Material; edge?: THREE.Material }) {
  const geoms = React.useMemo(
    () =>
      polys
        .filter((p) => p.length >= 3)
        .map((p) => new THREE.ExtrudeGeometry(new THREE.Shape(p.map((q) => new THREE.Vector2(q.x, q.y))), { depth: thickness, bevelEnabled: false })),
    [polys, thickness],
  );
  React.useEffect(() => () => geoms.forEach((g) => g.dispose()), [geoms]);
  return (
    <group position={[0, y, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      {geoms.map((g, i) => (
        <mesh key={i} geometry={g} material={edge ? [material, edge] : material} castShadow receiveShadow />
      ))}
    </group>
  );
}

function FloorFinish({ plan, y, finishes, skip }: { skip: Set<string>; plan: FloorPlan; y: number; finishes?: FinishesLike | null }) {
  const reflection = React.useContext(WalkFloor);
  const meshes = React.useMemo(
    () =>
      floorPieces(plan, (k) => flooringFor(k, finishes)).filter((p) => !skip.has(p.room.id)).map((p) => {
        const geom = new THREE.ShapeGeometry(new THREE.Shape(p.room.polygon.map((q) => new THREE.Vector2(q.x, q.y))));
        let mat: THREE.MeshStandardMaterial;
        if (p.finish) {
          const look = finishLook(p.finish);
          look.map.repeat.set(1 / look.metres, 1 / look.metres);
          mat = new THREE.MeshStandardMaterial({ map: look.map, color: "#efe9df", roughness: look.roughness, metalness: 0.02 });
        } else {
          mat = new THREE.MeshStandardMaterial({ color: "#b5b0a8", roughness: 0.9 });
        }
        if (reflection?.elevation === y) reflection.bind(mat);
        return { key: p.key, geom, mat };
      }),
    [plan, finishes, skip, y, reflection],
  );
  React.useEffect(() => () => meshes.forEach((m) => (m.geom.dispose(), m.mat.dispose())), [meshes]);
  return (
    <group position={[0, y + 0.012, 0]}>
      {meshes.map((m) => (
        <mesh key={m.key} geometry={m.geom} material={m.mat} rotation={[-Math.PI / 2, 0, 0]} receiveShadow />
      ))}
    </group>
  );
}

function wallMat(m: Mats, p: Box): THREE.Material {
  switch (p.part) {
    case "glass":
      return m.glass;
    case "frame":
      return /-dj[12]$/.test(p.key) ? m.door : m.frame; // door frames are timber, window frames metal
    case "door":
      return m.door;
    case "column":
      return m.plaster;
    default:
      return p.wallKind === "external" ? m.ext : m.plaster;
  }
}

/**
 * The outside walls along the outer edge of the slab, at full height. Where a
 * wall has rooms on both sides (flat | balcony) it ends under the slab.
 */
function edgeWalls(plan: FloorPlan): FloorPlan["walls"] {
  const inRoom = (p: Point) => plan.rooms.some((r) => r.polygon.length >= 3 && pointInPolygon(p, r.polygon));
  const outerRuns = (w: FloorPlan["walls"][number]) => {
    const L = wallLength(w);
    if (L < 0.05) return [];
    const u = { x: (w.end.x - w.start.x) / L, y: (w.end.y - w.start.y) / L };
    const d = w.thickness / 2 + 0.1;
    const inner = (t: number) => {
      const m = { x: w.start.x + u.x * t, y: w.start.y + u.y * t };
      return inRoom({ x: m.x - u.y * d, y: m.y + u.x * d }) && inRoom({ x: m.x + u.y * d, y: m.y - u.x * d });
    };
    const n = Math.max(1, Math.round(L / 0.1));
    const runs: [number, number][] = [];
    for (let k = 0; k < n; k++) {
      if (inner(((k + 0.5) * L) / n)) continue;
      const [t0, t1] = [(k * L) / n, ((k + 1) * L) / n];
      const last = runs[runs.length - 1];
      if (last && Math.abs(last[1] - t0) < 1e-6) last[1] = t1;
      else runs.push([t0, t1]);
    }
    const at = (t: number) => ({ x: w.start.x + u.x * t, y: w.start.y + u.y * t });
    // short leftovers are only the thickness of a crossing wall
    return runs.filter(([p, q]) => q - p > 0.35 || q - p > L - 1e-6).map(([p, q], k) => ({ ...w, id: `${w.id}-r${k}`, height: null, start: at(p), end: at(q) }));
  };
  return plan.walls.filter((w) => w.kind === "external").flatMap(outerRuns);
}

const tankGeom = waterTank(48);

/** A polygon made larger all around by `d`. */
function grown(poly: Point[], d: number): Point[] {
  const area = poly.reduce((t, p, i) => t + p.x * poly[(i + 1) % poly.length].y - poly[(i + 1) % poly.length].x * p.y, 0);
  const pts = area < 0 ? [...poly].reverse() : poly;
  const out = (a: Point, b: Point) => {
    const L = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return { x: (b.y - a.y) / L, y: -(b.x - a.x) / L };
  };
  return pts.map((p, i) => {
    const n = out(pts[(i + pts.length - 1) % pts.length], p);
    const m = out(p, pts[(i + 1) % pts.length]);
    const k = d / Math.max(0.3, 1 + n.x * m.x + n.y * m.y);
    return { x: p.x + (n.x + m.x) * k, y: p.y + (n.y + m.y) * k };
  });
}

/** Where stairs reach the terrace they come out in a small cabin. */
function stairCabins(plan: FloorPlan) {
  const b = planBounds({ ...plan, objects: [] });
  return plan.rooms
    .filter((r) => r.kind === "staircase" && r.polygon.length >= 3 && (plan.objects ?? []).some((o) => o.item.startsWith("stair-") && pointInPolygon(o, r.polygon)))
    .map((r) => {
      const xs = r.polygon.map((p) => p.x);
      const ys = r.polygon.map((p) => p.y);
      const c = { x0: Math.min(...xs) - 0.115, x1: Math.max(...xs) + 0.115, y0: Math.min(...ys) - 0.115, y1: Math.max(...ys) + 0.115 };
      const free = { x0: c.x0 - b.x0, x1: b.x1 - c.x1, y0: c.y0 - b.y0, y1: b.y1 - c.y1 };
      const door = (Object.keys(free) as (keyof typeof free)[]).reduce((p, q) => (free[q] > free[p] ? q : p));
      return { ...c, door };
    });
}

// ---------------------------------------------------------------- one storey

/** full = finished storey · walls = bare walls + slab (no finishes, furniture) · frame = slab only. */
type StoreyMode = "full" | "walls" | "frame";

function StoreyMesh({ s, mats, heights, finishes, isTop, ceiling, roof, inside3d = false, mode = "full", front, side }: { /** The designed street side, which brings its own surfaces. */ front?: FittedFront | null; side: FrontSide; inside3d?: boolean; s: Storey; mats: Mats; heights: Heights; finishes?: FinishesLike | null; isTop: boolean; ceiling: boolean; roof: boolean; mode?: StoreyMode }) {
  const { plan } = s;
  const wallH = s.ftf;
  const all = React.useMemo(() => wallPieces(plan, { ...heights, wall: wallH }, Infinity), [plan, heights, wallH]);
  // what the front design puts in place of the usual parts of this storey
  const taken = React.useMemo(() => {
    const seen = new Set<string>();
    const walls = new Set<string>();
    if (!front) return { seen, walls, street: () => false };
    for (const f of front.sheet.faces) if (f.storey === s.index && f.id) seen.add(f.id);
    if (front.replaces.rails)
      for (const w of plan.walls) if (w.kind === "external" && w.height != null && w.height < 1.6 && w.height >= 0.5 && Math.min(front.sheet.turn.to(w.start).v, front.sheet.turn.to(w.end).v) <= front.sheet.front + 4.5) walls.add(w.id);
    /** Runs along the street, in sight of it. */
    const street = (w: FloorPlan["walls"][number]) => {
      const [a, b] = [front.sheet.turn.to(w.start), front.sheet.turn.to(w.end)];
      if (Math.abs(a.v - b.v) > 0.1 * Math.abs(a.u - b.u)) return false;
      const [x0, x1, v] = [Math.min(a.u, b.u), Math.max(a.u, b.u), (a.v + b.v) / 2 - w.thickness / 2];
      return front.sheet.faces.some((f) => f.storey === s.index && f.x0 < x1 - 0.1 && f.x1 > x0 + 0.1 && Math.abs(f.v - v) < 0.06);
    };
    return { seen, walls, street };
  }, [front, plan, s.index]);
  const pieces = React.useMemo(() => (taken.walls.size ? all.filter((p) => ![...taken.walls].some((id) => p.key.startsWith(`${id}-`))) : all), [all, taken]);
  const polys = React.useMemo(() => plan.rooms.map((r) => r.polygon), [plan.rooms]);
  const parapet = React.useMemo(() => {
    if (!roof) return [];
    if (front?.design.parapet.style === "none") return [];
    const ext = { ...plan, openings: [], columns: [], walls: edgeWalls(plan).filter((w) => !(front?.replaces.parapet && taken.street(w))) };
    return wallPieces(ext, { ...heights, wall: PARAPET }, Infinity);
  }, [plan, heights, roof, front, taken]);

  // Site items on the ground floor stand on the ground, not on the plinth.
  const { inside, outside } = React.useMemo(() => {
    const objs = plan.objects ?? [];
    if (s.index !== 0) return { inside: objs, outside: [] };
    const b = planBounds({ ...plan, objects: [] });
    const within = (p: Point) =>
      plan.rooms.length ? plan.rooms.some((r) => r.polygon.length >= 3 && pointInPolygon(p, r.polygon)) : plan.walls.length > 0 && p.x > b.x0 && p.x < b.x1 && p.y > b.y0 && p.y < b.y1;
    const own = (o: PlacedObject) => !!front && (o.item === "compound-wall" || o.item === "gate-double" || o.item === "gate-wicket" || o.item === "gate-sliding");
    return { inside: objs.filter((o) => within(o)), outside: objs.filter((o) => !within(o) && !own(o)) };
  }, [plan, s.index, front]);

  // designed rooms, only drawn while walking inside or looking into the open building
  const designed = React.useMemo(
    () => (plan.designs ?? []).flatMap((design) => plan.rooms.filter((r) => r.id === design.room_id && r.polygon.length >= 3).map((room) => ({ design, room }))),
    [plan.designs, plan.rooms],
  );
  const ownCurtains = React.useMemo(() => new Set(designed.flatMap(({ room }) => curtainOpenings(plan, room).map((c) => c.o.id))), [designed, plan]);
  const ownFloors = React.useMemo(() => new Set(designed.filter((d) => d.design.floor).map((d) => d.room.id)), [designed]);
  const aroundOf = React.useCallback((o: PlacedObject) => (styleOf(o.style) ? { accent: accentAt(plan, o), kitchen: kitchenOf(plan, o, wallH - SLAB) } : undefined), [plan, wallH]);
  const grills = finishes?.window_grills ?? true;
  const details = React.useMemo(() => facadeDetails(plan, heights, ownCurtains, taken.seen, grills), [plan, heights, ownCurtains, taken, grills]);
  // 100 mm tile skirting on both faces of every solid wall run
  const skirting = React.useMemo(() => {
    // walls of a designed front have it on the room side only
    const n = new Map(front ? plan.walls.filter((w) => w.kind === "external" && taken.street(w)).map((w) => [w.id, outward(plan, w)]) : []);
    return pieces
      .filter((p) => p.part === "wall" && p.z0 < 0.01)
      .map((p) => {
        const o = [...n].find(([id]) => p.key.startsWith(`${id}-`))?.[1];
        const low = { ...p, key: `sk-${p.key}`, z0: 0.012, z1: 0.11 };
        return o ? { ...low, cx: p.cx - o.x * 0.012, cy: p.cy - o.y * 0.012 } : { ...low, depth: p.depth + 0.024 };
      });
  }, [pieces, front, plan, taken]);
  // a slightly projecting band where each floor slab meets the outside wall
  const band = React.useMemo(() => {
    // outside face only: inside, it would show as a ledge under the ceiling
    return edgeWalls(plan).filter((w) => !taken.street(w)).flatMap((w) => {
        const n = outward(plan, w);
        return wallPieces({ ...plan, openings: [], columns: [], walls: [w] }, { ...heights, wall: SLAB + 0.08 }, Infinity).map((p) => ({ ...p, cx: p.cx + n.x * 0.05, cy: p.cy + n.y * 0.05 }));
      });
  }, [plan, heights, taken]);

  // stone on the street side of the ground floor; from inside the wall stays painted
  const clad = React.useMemo(() => {
    if (inside3d || s.index !== 0 || front) return new Set<string>();
    const outer = pieces.filter((p) => (p.part === "wall" || p.part === "sill" || p.part === "lintel") &&
      p.wallKind === "external" && Math.abs(Math.sin(p.angle - TURNED[side])) < 0.1);
    const distance = (p: Box) => ofSide(side, p.cx, p.cy).y;
    const y = Math.min(...outer.map(distance));
    return new Set(outer.filter((p) => distance(p) < y + 1.6).map((p) => p.key));
  }, [pieces, s.index, inside3d, front, side]);
  // under a sloped roof nobody comes out on a terrace
  const covered = !!front?.design.elements.some((e) => e.kind === "roof" && e.style !== "lean" && e.x1 - e.x0 > front.sheet.width * 0.8);
  const cabin = React.useMemo(() => (roof && !covered ? stairCabins(plan) : []), [roof, covered, plan]);
  const terrace = React.useMemo(() => (roof ? plan.rooms.filter((r) => r.polygon.length >= 3).map((r) => grown(r.polygon, 0.125)) : []), [roof, plan.rooms]);

  const merged = React.useMemo(() => {
    const out = pieces.map((p) => (clad.has(p.key) ? // the stone stands a little proud of the plastered ends of the side walls
      boxPart({ ...p, depth: p.depth + 0.016 }, libraryMaterial("travertine", "#d3bfa5", { coursed: true })) : boxPart(p, wallMat(mats, p))));
    out.push(...openingHardware(pieces));
    for (const p of details) out.push(boxPart(p, p.part === "furniture" ? mats.curtain : p.part === "frame" ? mats.frame : mats.concrete));
    for (const p of skirting) out.push(boxPart(p, mats.skirting));
    if (!isTop || ceiling || roof) for (const p of band) {
      out.push(boxPart(p, mats.band, wallH - SLAB - 0.04));
      out.push(boxPart({ ...p, depth: p.depth + 0.036, length: p.length + 0.03, z0: 0, z1: 0.034 }, mats.coping, wallH + 0.023));
    }
    for (const p of parapet) {
      out.push(boxPart(p, mats.ext, wallH));
      out.push(boxPart({ ...p, z0: PARAPET, z1: PARAPET + 0.05, depth: p.depth + 0.06 }, mats.coping, wallH));
    }
    for (const c of cabin) {
      const [w, d] = [c.x1 - c.x0, c.y1 - c.y0];
      const [cx, cy] = [(c.x0 + c.x1) / 2, (c.y0 + c.y1) / 2];
      const at = (x: number, y: number, z0: number, z1: number, length: number, depth: number): Box => ({ key: "cabin", cx: x, cy: y, z0, z1, length, depth, angle: 0, part: "wall" });
      out.push(boxPart(at(cx, cy, 0, CABIN, w, d), mats.ext, wallH));
      out.push(boxPart(at(cx, cy, CABIN, CABIN + 0.13, w + 0.5, d + 0.5), mats.coping, wallH));
      // its door opens to the larger part of the terrace
      const door = c.door === "x0" || c.door === "x1" ? at(c[c.door], cy, 0, 2.05, 0.06, 0.95) : at(cx, c[c.door], 0, 2.05, 0.95, 0.06);
      out.push(boxPart(door, mats.door, wallH));
      const r = Math.min(0.6, w / 2 - 0.2, d / 2 - 0.2);
      out.push({ geometry: tankGeom, material: mats.tank, cast: true, matrix: placeMatrix([cx, wallH + CABIN + 0.13 + r, -cy], [0, 0, 0], [r, r * 2, r]) });
    }
    return out;
  }, [pieces, details, skirting, band, parapet, cabin, clad, mats, isTop, ceiling, roof, wallH]);

  if (mode === "frame") {
    return <Slabs polys={polys} y={s.z + wallH - SLAB} thickness={SLAB} material={mats.slabGhost} />;
  }
  if (mode === "walls") {
    return (
      <group>
        <group position={[0, s.z, 0]}>
          {pieces
            .filter((p) => p.part !== "column")
            .map((p) => (
              <BoxMesh key={p.key} b={p} material={p.part === "wall" ? mats.concrete : wallMat(mats, p)} />
            ))}
        </group>
        <Slabs polys={polys} y={s.z + wallH - SLAB} thickness={SLAB} material={mats.slabGhost} />
      </group>
    );
  }

  return (
    <group>
      <group position={[0, s.z, 0]}>
        <Merged parts={merged} />
        {inside.length > 0 && (
          <group position={[0, 0.013, 0]}>
            <Objects3D objects={inside} aroundOf={aroundOf} />
          </group>
        )}
      </group>
      {designed.map(({ design, room }) => (
        <group key={room.id} position={[0, s.z, 0]}>
          <RoomInterior plan={plan} room={room} design={design} pieces={pieces} z={s.z} top={wallH - SLAB} heights={heights} />
        </group>
      ))}
      <FloorFinish plan={plan} y={s.z} finishes={finishes} skip={ownFloors} />
      {(!isTop || ceiling) && <Slabs polys={polys} y={s.z + wallH - SLAB} thickness={SLAB} material={mats.slab} edge={mats.slabEdge} />}
      {terrace.length > 0 && <Slabs polys={terrace} y={s.z + wallH} thickness={0.02} material={mats.terrace} />}
      {outside.length > 0 && <Objects3D objects={outside} />}
    </group>
  );
}

function Plinth({ s, mats }: { s: Storey; mats: Mats }) {
  const plinth = s.z;
  const polys = React.useMemo(() => s.plan.rooms.map((r) => r.polygon), [s.plan.rooms]);
  const walls = React.useMemo(
    () => wallPieces({ ...s.plan, openings: [] }, { wall: plinth, door: 0, window: 0, sill: 0, ventilator: 0, ventilatorSill: 0 }, Infinity),
    [s.plan, plinth],
  );
  if (plinth <= 0.01) return null;
  return (
    <group>
      <Slabs polys={polys} y={0} thickness={plinth} material={mats.plinth} />
      {walls.map((p) => (
        <BoxMesh key={`pl-${p.key}`} b={p} material={mats.plinth} />
      ))}
    </group>
  );
}

// ---------------------------------------------------------------- environment

/** Dusk: the last light at the horizon under a deepening blue. */
function DuskSky({ night }: { night: number }) {
  const map = React.useMemo(() => {
    const c = document.createElement("canvas");
    [c.width, c.height] = [4, 512];
    const g = c.getContext("2d")!;
    const f = g.createLinearGradient(0, 0, 0, 512);
    const stop = (at: number, day: string, dark: string) => f.addColorStop(at, `#${blend(day, dark, night).getHexString()}`);
    stop(0, "#4d6fa8", "#0d1730");
    stop(0.34, "#8da0c4", "#1b2950");
    stop(0.45, "#e6b795", "#46456b");
    stop(0.5, "#f7c48b", "#8c5f5c");
    stop(1, "#a58d78", "#1a1d28");
    g.fillStyle = f;
    g.fillRect(0, 0, 4, 512);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, [night]);
  React.useEffect(() => () => map.dispose(), [map]);
  return (
    <mesh renderOrder={-10} scale={1400}>
      <sphereGeometry args={[1, 32, 32]} />
      <meshBasicMaterial key={map.uuid} map={map} side={THREE.BackSide} fog={false} depthWrite={false} />
    </mesh>
  );
}

/** Things that glow or dim with the hour. */
function HourLooks({ hour, glass }: { hour: number; glass: THREE.MeshStandardMaterial }) {
  const get = useThree((x) => x.get);
  React.useEffect(() => {
    setDaylight(hour);
    const { scene } = get();
    // lamps behind the panes, seen from outside
    if (glass.opacity > 0.5) lampBehind(glass, 1.15 * nightAt(hour));
    scene.userData.night = nightAt(hour);
    scene.userData.relight = true;
    scene.userData.redraw = 4;
  }, [get, hour, glass]);
  return null;
}

type Bounds = ReturnType<typeof planBounds>;

function YardGrass({ bounds, walls, pad, plan }: { bounds: Bounds; walls: Bounds; pad: number; plan: FloorPlan }) {
  const geometry = React.useMemo(() => {
    const blocked = grassExclusions(plan.objects ?? []);
    const plot = { x0: bounds.x0 - pad, x1: bounds.x1 + pad, y0: bounds.y0 - pad, y1: bounds.y1 + pad };
    // The paved apron projects 75 cm beyond the walls.
    return grassTufts(plot, 18000, (x, y) =>
      (x >= walls.x0 - 0.78 && x <= walls.x1 + 0.78 && y >= walls.y0 - 0.78 && y <= walls.y1 + 0.78) || blocked(x, y));
  }, [bounds, walls, pad, plan]);
  React.useEffect(() => () => geometry?.dispose(), [geometry]);
  return geometry && <mesh geometry={geometry} position={[0, -0.03, 0]} material={grassBlades} receiveShadow />;
}

function Ground({ cx, cz, see }: { cx: number; cz: number; see?: boolean }) {
  const { geom, mat, ghost } = React.useMemo(() => {
    const g = worldUV(new THREE.PlaneGeometry(480, 480, 1, 1), GRASS_REPEAT);
    const m = grassMaterial();
    // structure view: translucent ground so the footings below it show
    // a faint, neutral earth tone (not grass) so concrete below ground keeps its true grey
    const gh = new THREE.MeshStandardMaterial({ color: "#cdbfa8", roughness: 1, transparent: true, opacity: 0.16, depthWrite: false });
    return { geom: g, mat: m, ghost: gh };
  }, []);
  React.useEffect(() => () => (geom.dispose(), ghost.dispose()), [geom, ghost]);
  return <mesh rotation={[-Math.PI / 2, 0, 0]} position={[cx, -0.03, cz]} receiveShadow geometry={geom} material={see ? ghost : mat} />;
}

/** Paved apron (plinth protection) around the building footprint. */
function Apron({ bounds, mats }: { bounds: { x0: number; y0: number; x1: number; y1: number }; mats: Mats }) {
  const geom = React.useMemo(() => {
    const pad = 0.75;
    const w = bounds.x1 - bounds.x0 + pad * 2;
    const h = bounds.y1 - bounds.y0 + pad * 2;
    const g = new THREE.PlaneGeometry(w, h);
    g.translate((bounds.x0 + bounds.x1) / 2, (bounds.y0 + bounds.y1) / 2, 0);
    return worldUV(g, realSurfaces().pavers.metres);
  }, [bounds]);
  React.useEffect(() => () => geom.dispose(), [geom]);
  if (!Number.isFinite(bounds.x0)) return null;
  return <mesh geometry={geom} material={mats.pavers} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]} receiveShadow />;
}

/** Shadows are drawn once and kept until the scene changes (nothing here moves by itself). */
function StillShadows() {
  const get = useThree((x) => x.get);
  React.useEffect(() => {
    const { gl, scene } = get();
    gl.shadowMap.autoUpdate = false;
    wantShadows(scene);
    scene.userData.redraw = 30; // a few frames, so textures and reflections settle
    scene.userData.prepare = true;
  });
  return null;
}

/** Colours as chosen (a film look turns creams grey); indoors brighter. */
function Exposure({ inside, frame }: { inside: boolean; /** Bare structure on an empty site: pale already. */ frame: boolean }) {
  const get = useThree((x) => x.get);
  React.useEffect(() => {
    const { gl, scene } = get();
    gl.toneMapping = THREE.NeutralToneMapping;
    gl.toneMappingExposure = inside ? 0.67 : frame ? 0.8 : 1.02;
    scene.userData.redraw = 4;
  }, [get, inside, frame]);
  return null;
}

function Lights({ dir, lamp, hour, cx, cz, span, top, inside }: { dir: THREE.Vector3; /** Where the street lamp in front of the house stands. */ lamp: [number, number, number]; hour: number; cx: number; cz: number; span: number; top: number; inside: boolean }) {
  const light = React.useRef<THREE.DirectionalLight>(null);
  const dist = span * 2 + top;
  React.useEffect(() => {
    light.current?.target.position.set(cx, 0, cz);
    light.current?.target.updateMatrixWorld();
  }, [cx, cz]);
  const s = span * 0.9 + top * 0.5;
  const warmth = THREE.MathUtils.smoothstep(Math.abs(hour - 12), 3.4, 6);
  const n = nightAt(hour);
  return (
    <>
      <hemisphereLight args={[blend("#e6f0ff", "#8d9bc6", n), blend("#cfc6b8", "#6a6266", n), (inside ? 0.12 : 0.36) * (1 - 0.35 * n)]} />
      <directionalLight
        ref={light}
        position={[cx + dir.x * dist, dir.y * dist, cz + dir.z * dist]}
        intensity={(4.16 - 2.25 * warmth) * (1 - n) + 0.4 * n}
        color={blend("#fff4e8", "#ffbe82", warmth).lerp(new THREE.Color("#b4c2ee"), n)}
        castShadow
        shadow-mapSize={[4096, 4096]}
        shadow-bias={-0.00012}
        shadow-normalBias={0.011}
        shadow-radius={2.65 + warmth}
        shadow-camera-left={-s}
        shadow-camera-right={s}
        shadow-camera-top={s}
        shadow-camera-bottom={-s}
        shadow-camera-near={0.5}
        shadow-camera-far={dist * 3}
      />
      {/* the street lamp on the front of the house, in the evening */}
      {!inside && <pointLight position={lamp} intensity={150 * n} color="#ffcf98" decay={2} distance={30} />}
    </>
  );
}

// ---------------------------------------------------------------- camera

const UP = new THREE.Vector3(0, 1, 0);
const EXTERIOR_FOV = 35;
/** A plan point as seen with this side below. */
const ofSide = (side: FrontSide, x: number, y: number) => (side === "bottom" ? { x, y } : side === "top" ? { x: -x, y: -y } : side === "right" ? { x: y, y: -x } : { x: -y, y: x });

function Rig({ side, box, house, preset, frameToken, orbit, frontTour, stopFrontTour }: Pick<BuildingSceneProps, "preset" | "frameToken" | "orbit" | "frontTour" | "stopFrontTour"> & { side: FrontSide; box: THREE.Box3; house: THREE.Box3 }) {
  const ref = React.useRef<CameraControls>(null);
  const { size, gl } = useThree();
  const path = React.useMemo(() => frontPath(house, box, side, size.width / Math.max(size.height, 1), EXTERIOR_FOV), [house, box, side, size.width, size.height]);
  const elapsed = React.useRef(0);
  const running = frontTour && preset === "front";
  React.useEffect(() => {
    elapsed.current = 0;
    if (!running || !stopFrontTour) return;
    const canvas = gl.domElement;
    canvas.addEventListener("pointerdown", stopFrontTour);
    canvas.addEventListener("wheel", stopFrontTour, { passive: true });
    return () => {
      canvas.removeEventListener("pointerdown", stopFrontTour);
      canvas.removeEventListener("wheel", stopFrontTour);
    };
  }, [gl, running, stopFrontTour]);
  const first = React.useRef(true);
  React.useEffect(() => {
    const c = ref.current;
    if (!c || size.width === 0) return;
    const animate = !first.current;
    first.current = false;
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    if (preset === "top") {
      void c.rotateTo(0, 0, animate);
      void c.fitToBox(box, animate, { paddingTop: 2, paddingBottom: 2, paddingLeft: 2, paddingRight: 2 });
    } else if (preset === "front") {
      const { from, target } = path(0);
      void c.setLookAt(from.x, from.y, from.z, target.x, target.y, target.z, animate);
    } else if (preset === "street") {
      // worked out with the street below, then turned to its side
      const b = box;
      const p = [ofSide(side, b.min.x, -b.max.z), ofSide(side, b.max.x, -b.min.z)];
      const wide = Math.abs(p[1].x - p[0].x);
      const mid = (p[0].x + p[1].x) / 2;
      const front = -Math.min(p[0].y, p[1].y);
      const high = b.max.y;
      const see = (from: [number, number, number], to: [number, number, number]) => {
        const [f, t] = [from, to].map((q) => new THREE.Vector3(...q).applyAxisAngle(UP, TURNED[side]));
        void c.setLookAt(f.x, f.y, f.z, t.x, t.y, t.z, animate);
      };
      // from across the road, a little above eye level
      const back = Math.max(9, high * 1.45, (wide * 1.25 * size.height) / size.width / 0.63);
      see([mid + wide * 0.75, Math.max(2.4, high * 0.45), front + back], [mid, high * 0.46, front - 2]);
    } else {
      void c.rotateTo(Math.PI / 5 + TURNED[side], Math.PI / 3.3, animate);
      // a low window: keep the roof clear of the toolbar
      sphere.radius *= size.height < 620 ? 0.98 : 0.86;
      void c.fitToSphere(sphere, animate);
    }
    // frameToken forces a re-frame on request
  }, [side, box, path, preset, frameToken, size.width, size.height]);
  useFrame(({ scene }, dt) => {
    const c = ref.current;
    if (!c || scene.userData.takingPhoto) return;
    if (running) {
      if (scene.userData.preparing || scene.userData.prepare || elapsed.current >= FRONT_TOUR_SECONDS) return;
      elapsed.current = Math.min(FRONT_TOUR_SECONDS, elapsed.current + Math.min(dt, 0.1));
      const { from, target } = path(elapsed.current / FRONT_TOUR_SECONDS);
      void c.setLookAt(from.x, from.y, from.z, target.x, target.y, target.z, false);
      if (elapsed.current === FRONT_TOUR_SECONDS) stopFrontTour?.();
    } else if (orbit) c.rotate(dt * 0.12, 0, false);
  });
  return <CameraControls ref={ref} makeDefault minDistance={3} maxDistance={350} maxPolarAngle={Math.PI / 2.05} smoothTime={0.4} />;
}

function Shooter({ shotRef, photoRef, inside, takingPhoto, renderRef }: Pick<BuildingSceneProps, "shotRef" | "photoRef" | "takingPhoto"> & { inside: boolean; renderRef: React.RefObject<(() => void) | null> }) {
  const { gl, scene, camera, size, get } = useThree();
  const draw = React.useCallback(() => (renderRef.current ? renderRef.current() : gl.render(scene, camera)), [renderRef, gl, scene, camera]);
  React.useEffect(() => {
    shotRef.current = (scale: number) => {
      // A temporary preview can reuse the preserved frame. Save image still supersamples.
      if (scale === 1) return gl.domElement.toDataURL("image/jpeg", 0.9);
      const prev = gl.getPixelRatio();
      const target = scale >= 4 ? 3840 : 1920;
      gl.setPixelRatio(Math.max(prev, target / Math.max(1, size.width)));
      draw();
      const url = gl.domElement.toDataURL("image/png");
      gl.setPixelRatio(prev);
      draw();
      return url;
    };
    return () => {
      shotRef.current = null;
    };
  }, [gl, scene, camera, size.width, shotRef, draw]);
  React.useEffect(() => {
    if (!photoRef || !takingPhoto || !(camera instanceof THREE.PerspectiveCamera)) return;
    const view = camera.clone();
    const { scene } = get();
    scene.userData.takingPhoto = true;
    photoRef.current = ({ edge, rays, best, lens }) => {
      if (!size.width || !size.height) return null;
      const dimensions = photoSize(edge, size.width / size.height);
      return new Photo(gl, scene, photoCamera(view, lens), { ...dimensions, inside, rays, best });
    };
    return () => {
      photoRef.current = null;
      scene.userData.takingPhoto = false;
    };
  }, [gl, get, camera, size.width, size.height, photoRef, inside, takingPhoto]);
  return null;
}

/** Says so when the picture waits for the graphics card. */
function Preparing({ report }: { report: React.RefObject<((busy: boolean) => void) | null> }) {
  // from the start: until the first picture the view would only be dark
  const [busy, setBusy] = React.useState(true);
  React.useEffect(() => {
    let timer = 0;
    // eslint-disable-next-line react-hooks/immutability -- the effect fills and clears the shared handle
    report.current = (on) => {
      window.clearTimeout(timer);
      if (on) timer = window.setTimeout(() => setBusy(true), 250); // short waits need no message
      else setBusy(false);
    };
    return () => {
      window.clearTimeout(timer);
      report.current = null;
    };
  }, [report]);
  if (!busy) return null;
  return (
    <div role="status" className="pointer-events-none absolute left-1/2 top-1/2 z-20 flex -translate-x-1/2 -translate-y-1/2 items-center gap-2 rounded-full border bg-card/95 px-4 py-2 text-sm shadow-lg">
      <span className="size-4 animate-spin rounded-full border-2 border-primary border-t-transparent" /> Preparing the 3D view…
    </div>
  );
}

// ---------------------------------------------------------------- root

export default function BuildingScene(props: BuildingSceneProps) {
  const { storeys, allStoreys, heights, finishes } = props;
  const inside = props.preset === "walk";
  // the street side as designed, fitted to this very house
  const design = allStoreys[0]?.plan.front;
  const front = React.useMemo(() => (design ? fitFront(design, allStoreys, heights) : null), [design, allStoreys, heights]);
  const side = React.useMemo<FrontSide>(() => design?.side ?? (allStoreys[0] ? guessSide(allStoreys[0].plan) : "bottom"), [design, allStoreys]);
  const mats = useMats(design ? design.wall.color : props.wallColour, inside, design?.windows.frame, design?.trim);

  const bounds = React.useMemo(() => {
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const s of allStoreys) {
      const b = planBounds(s.plan);
      x0 = Math.min(x0, b.x0);
      y0 = Math.min(y0, b.y0);
      x1 = Math.max(x1, b.x1);
      y1 = Math.max(y1, b.y1);
    }
    return { x0, y0, x1, y1 };
  }, [allStoreys]);
  // paving runs around the house only; the rest of the plot is garden
  const walls = React.useMemo(() => (allStoreys[0] ? planBounds({ ...allStoreys[0].plan, objects: [] }) : bounds), [allStoreys, bounds]);
  const last = allStoreys[allStoreys.length - 1];
  const top = last ? last.z + last.ftf + PARAPET : 3;
  const box = React.useMemo(() => new THREE.Box3(new THREE.Vector3(bounds.x0, 0, -bounds.y1), new THREE.Vector3(bounds.x1, top, -bounds.y0)), [bounds, top]);
  const crown = React.useMemo(() => Math.max(top, front ? crownOf(front) : 0), [front, top]);
  const house = React.useMemo(() => {
    // An upper storey may project beyond the ground-floor walls.
    const volume = new THREE.Box3(new THREE.Vector3(walls.x0, 0, -walls.y1), new THREE.Vector3(walls.x1, crown, -walls.y0));
    for (const s of allStoreys.slice(1)) {
      const b = planBounds({ ...s.plan, objects: [] });
      volume.expandByPoint(new THREE.Vector3(b.x0, 0, -b.y1));
      volume.expandByPoint(new THREE.Vector3(b.x1, 0, -b.y0));
    }
    return volume;
  }, [walls, crown, allStoreys]);
  const cx = (bounds.x0 + bounds.x1) / 2;
  const cz = -(bounds.y0 + bounds.y1) / 2;
  const span = Math.max(bounds.x1 - bounds.x0, bounds.y1 - bounds.y0, 6);
  const north = allStoreys[0]?.plan.north;
  const sun = React.useMemo(() => sunDirection(props.hour, north ?? 0), [props.hour, north]);
  // the plot seen from its street: the scene around it is drawn for a street below and turned
  const street = React.useMemo(() => {
    const p = [ofSide(side, bounds.x0, bounds.y0), ofSide(side, bounds.x1, bounds.y1)];
    return { x0: Math.min(p[0].x, p[1].x), x1: Math.max(p[0].x, p[1].x), y0: Math.min(p[0].y, p[1].y), y1: Math.max(p[0].y, p[1].y) };
  }, [bounds, side]);
  const lamp = React.useMemo<[number, number, number]>(() => {
    const p = [ofSide(side, walls.x0, walls.y0), ofSide(side, walls.x1, walls.y1)];
    const v = new THREE.Vector3((p[0].x + p[1].x) / 2, 5.2, -Math.min(p[0].y, p[1].y) + 5).applyAxisAngle(UP, TURNED[side]);
    return [v.x, v.y, v.z];
  }, [walls, side]);
  const walled = !!allStoreys[0]?.plan.objects?.some((o) => o.item === "compound-wall" || o.item === "fence" || o.item.startsWith("gate-"));
  const plot = React.useMemo(() => walled ? box : box.clone().expandByVector(new THREE.Vector3(YARD, 0, YARD)), [box, walled]);
  const visibleTop = storeys.length - 1;
  const renderRef = React.useRef<(() => void) | null>(null);
  const preparing = React.useRef<((busy: boolean) => void) | null>(null);
  const walkStorey = props.preset === "walk" ? allStoreys[Math.min(props.walkFloor ?? 0, allStoreys.length - 1)] : undefined;
  const reflection = React.useMemo(() => walkStorey ? new FloorReflection(walkStorey.z, walkStorey.plan, walkStorey.ftf - SLAB, heights) : null, [walkStorey, heights]);
  React.useEffect(() => () => reflection?.dispose(), [reflection]);
  const detail = inside || props.preset === "front" || props.preset === "street";
  const views = React.useMemo(() => detail ? new UprightViews(walkStorey?.plan) : null, [detail, walkStorey]);
  React.useEffect(() => () => views?.dispose(), [views]);
  const strength = inside ? 0.5 : 0.79;
  const night = nightAt(props.hour);
  const stage = props.preset === "walk" ? undefined : props.stage;

  return (
    <>
    <Preparing report={preparing} />
    <Canvas
      shadows="percentage"
      onCreated={quickShaders}
      dpr={[1, 1.75]}
      gl={{ antialias: false, preserveDrawingBuffer: true, toneMapping: THREE.NeutralToneMapping, toneMappingExposure: 1.06 }}
      camera={{ fov: EXTERIOR_FOV, near: 0.1, far: 2000, position: [cx + 30, 25, cz + 30] }}
    >
      {night > 0.05 ? (
        <>
          <DuskSky night={night} />
          <SkyEnvironment sun={sun} warm strength={strength} night={night} resolution={inside ? 256 : 512} />
        </>
      ) : <Daylight sun={sun} strength={strength} hour={props.hour} resolution={inside ? 256 : 512} />}
      <fog attach="fog" args={[blend("#dfe9f1", "#2a2f49", night), 120, 420]} />
      <HourLooks hour={props.hour} glass={mats.glass} />
      <Uprights.Provider value={views}>
      <Lights dir={sun} lamp={lamp} hour={props.hour} cx={cx} cz={cz} span={span} top={top} inside={inside} />
      {(stage === undefined || stage >= 4) && (
        <group rotation={[0, TURNED[side], 0]}>
          <Surroundings bounds={street} walled={walled} bare={!!front?.usualWall} inside={inside} night={night} />
        </group>
      )}
      {front && (stage === undefined || stage >= 4) && <Front3D front={front} night={night} inside={inside} below={storeys.length < allStoreys.length ? (storeys[visibleTop]?.z ?? 0) + (storeys[visibleTop]?.ftf ?? 0) : undefined} />}
      <StillShadows />
      <Exposure inside={inside} frame={stage !== undefined && stage < 4} />
      <LibraryWatch />
      <Ground cx={cx} cz={cz} see={stage !== undefined && stage <= 2} />
      {allStoreys[0] && (stage === undefined || stage >= 4) && (
        <YardGrass bounds={bounds} walls={walls} pad={walled ? 0 : YARD} plan={allStoreys[0].plan} />
      )}
      {(stage === undefined || stage >= 3) && <Apron bounds={walls} mats={mats} />}
      {storeys[0] && (stage === undefined || stage >= 3) && <Plinth s={storeys[0]} mats={mats} />}
      {props.structure && stage !== undefined && stage < 4 && <StructureFrame model={props.structure} storeys={storeys} stage={stage} labels />}
      <WalkFloor.Provider value={reflection}>
      {(stage === undefined || stage >= 2) && storeys.map((s, i) => (
        // inside, floors further away than the next one cannot be seen
        <group key={s.key} visible={!walkStorey || Math.abs(s.index - walkStorey.index) <= 1}>
        <StoreyMesh
          side={side}
          mode={stage === undefined || stage >= 4 ? "full" : stage === 3 ? "walls" : "frame"}
          s={s}
          inside3d={inside}
          front={front}
          mats={mats}
          heights={heights}
          finishes={finishes}
          isTop={i === visibleTop}
          ceiling={props.ceilingOnTop}
          roof={props.roof && i === visibleTop}
        />
        </group>
      ))}
      {props.preset === "walk" && walkStorey ? (
        <>
          <Walker storey={walkStorey} levels={allStoreys} onFloor={props.onWalkFloor} token={props.frameToken} nav={props.walkNav} />
          <RoomProbe plan={walkStorey.plan} z={walkStorey.z} top={walkStorey.ftf - SLAB} />
          {props.lightsOn !== false && <RoomLights storey={walkStorey} slab={SLAB} />}
        </>
      ) : (
        <Rig side={side} box={props.preset === "front" ? plot : box} house={house} preset={props.preset} frameToken={props.frameToken} orbit={props.orbit} frontTour={props.frontTour} stopFrontTour={props.stopFrontTour} />
      )}
      <AmbientOcclusion enabled idle plot={detail && !inside ? plot : undefined} renderRef={renderRef} onPreparing={preparing} />
      </WalkFloor.Provider>
      </Uprights.Provider>
      <Shooter shotRef={props.shotRef} photoRef={props.photoRef} takingPhoto={props.takingPhoto} inside={inside} renderRef={renderRef} />
    </Canvas>
    </>
  );
}
