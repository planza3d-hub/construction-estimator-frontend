// Pieces made to order and pieces moved by hand of a request. A design gives
// them a place in metres; here they are set against the wall, moved a little
// when a door, a window or another piece is in the way, or reported.
import { pointInPolygon } from "@/lib/geometry";
import type { CustomPart, CustomPiece, DesignMove, FloorPlan, PlacedObject, Point, Room, RoomDesign } from "@/lib/types";
import type { Furnisher, Rect } from "./auto-furnish";
import { CATALOG, catalogItem } from "./catalog";

export const PART_SHAPES = ["box", "soft", "cylinder", "cone", "sphere", "ring", "frame", "slats", "grid"] as const;
export const PART_MATERIALS = ["linen", "weave", "boucle", "velvet", "leather", "walnut", "oak", "teak", "paint", "marble_white", "marble_beige", "marble_black", "travertine", "metal", "rug", "brick", "stone", "gloss", "glass", "mirror", "light"] as const;
export const CUSTOM_ITEM = "custom-piece";

/** Ready models that may be set in a room on request. */
export const MODELS = CATALOG.filter((c) => ["living", "bedroom", "dining", "bath", "office"].includes(c.category) || ["swing", "tulsi", "washing-machine", "fridge", "water-purifier", "bar-stool", "treadmill", "bicycle"].includes(c.id))
  .map((c) => c.id)
  .filter((id) => id !== "wall-storage" && id !== CUSTOM_ITEM);

const num = (v: number, lo: number, hi: number, other = lo) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : other);

function tidyPart(p: CustomPart): CustomPart | null {
  if (!(PART_SHAPES as readonly string[]).includes(p.shape)) return null;
  return {
    ...p,
    x: num(p.x, -5, 5, 0), y: num(p.y, 0, 5, 0), z: num(p.z, -5, 5, 0),
    w: num(p.w, 0.004, 6, 0.1), h: num(p.h, 0.004, 5, 0.1), d: num(p.d, 0.004, 6, 0.1),
    tilt: num(p.tilt, -180, 180, 0), turn: num(p.turn, -360, 360, 0), lean: num(p.lean, -180, 180, 0),
    material: (PART_MATERIALS as readonly string[]).includes(p.material) ? p.material : "paint",
  };
}

/** Pieces with sizes and words this app can draw; empty ones are left out. */
export function tidyCustom(list: CustomPiece[]): CustomPiece[] {
  const r4 = (v: number) => Math.round(v * 1e4) / 1e4;
  return list.slice(0, 12).flatMap((c) => {
    const model = MODELS.includes(c.model) ? c.model : "";
    const parts = model ? [] : (c.parts ?? []).slice(0, 80).flatMap((p) => tidyPart(p) ?? []);
    if (!model && !parts.length) return [];
    // the size on the plan is what the parts really cover
    let [x, y, elevation] = [num(c.x, -30, 30, 0), num(c.y, -30, 30, 0), num(c.elevation, 0, 4, 0)];
    let [width, depth, height] = [num(c.width, 0, 8), num(c.depth, 0, 8), num(c.height, 0, 4)];
    if (parts.length) {
      const reach = (p: CustomPart, a: "x" | "z") => (p.turn || p.tilt || p.lean ? Math.hypot(p.w, p.d, p.tilt || p.lean ? p.h : 0) / 2 : a === "x" ? p.w / 2 : p.d / 2);
      const [x0, x1] = [Math.min(...parts.map((p) => p.x - reach(p, "x"))), Math.max(...parts.map((p) => p.x + reach(p, "x")))];
      const [z0, z1] = [Math.min(...parts.map((p) => p.z - reach(p, "z"))), Math.max(...parts.map((p) => p.z + reach(p, "z")))];
      const low = Math.min(...parts.map((p) => p.y));
      // a piece tidied before stays exactly as it is
      const mid = (a: number, b: number) => (Math.abs(a + b) < 0.002 ? 0 : (a + b) / 2);
      const [mx, mz] = [mid(x0, x1), mid(z0, z1)];
      for (const p of parts) [p.x, p.y, p.z] = [r4(p.x - mx), r4(p.y - low), r4(p.z - mz)];
      // parts drawn off centre move the piece, not the wish
      const t = (num(c.turn, -360, 360, 0) * Math.PI) / 180;
      const flip = !c.near || c.near === "room" ? -1 : 1;
      x += Math.cos(t) * mx + Math.sin(t) * mz;
      y += flip * (Math.cos(t) * mz - Math.sin(t) * mx);
      elevation += low;
      [x, y, elevation] = [r4(x), r4(y), r4(elevation)];
      width = r4(Math.max(0.02, x1 - x0));
      depth = r4(Math.max(0.01, z1 - z0));
      height = r4(Math.max(0.01, ...parts.map((p) => p.y + p.h)));
    }
    const mount = (["floor", "wall", "ceiling", "on"] as const).find((m) => m === c.mount) ?? "floor";
    return [{ ...c, name: (c.name || "Custom piece").slice(0, 60), model, parts, mount, width, depth, height, x, y, turn: num(c.turn, -360, 360, 0), elevation }];
  });
}

export const tidyMoves = (list: DesignMove[]): DesignMove[] =>
  list.slice(0, 20).filter((m) => !!catalogItem(m.item)).map((m) => ({ ...m, which: Math.round(num(m.which, 1, 9, 1)), x: num(m.x, -30, 30, 0), y: num(m.y, -30, 30, 0), turn: num(m.turn, -360, 360, 0), width: num(m.width, 0, 6, 0), depth: num(m.depth, 0, 4, 0), height: num(m.height, 0, 3.5, 0) }));

const corner0 = (room: Room): Point => ({ x: Math.min(...room.polygon.map((p) => p.x)), y: Math.min(...room.polygon.map((p) => p.y)) });
const facing = (r: number): Point => ({ x: Math.sin((r * Math.PI) / 180), y: -Math.cos((r * Math.PI) / 180) });
const right = (r: number): Point => ({ x: Math.cos((r * Math.PI) / 180), y: Math.sin((r * Math.PI) / 180) });
const kind = (item: string) => (item.startsWith("sofa") ? "sofa" : item.startsWith("bed-") ? "bed" : item);
const MAIN = new Set(["sofa", "bed", "tv-unit"]);

export interface CustomJob {
  moves: DesignMove[];
  custom: CustomPiece[];
  /** What found no place, in words for the customer. */
  missed: string[];
  /** Placed, but in the swing of a door or in the way. */
  tight: string[];
  /** How far the covering of the special wall stands out, and the piece in front of it. */
  cover?: { kind: string; depth: number };
  /** Done already: moves by index, pieces by index. */
  done?: Set<string>;
}

/** Puts `r` with its back on the wall it faces away from, or on the nearest wall. */
function toWall(f: Furnisher, r: Rect, gap: number, keepTurn: boolean): Rect | null {
  const n = facing(r.rotation);
  let best: { r: Rect; v: number } | null = null;
  for (const e of f.edges) {
    if (e.L < r.width - 0.05) continue;
    const v = { x: r.x - e.a.x, y: r.y - e.a.y };
    const along = Math.min(e.L - r.width / 2, Math.max(r.width / 2, v.x * e.u.x + v.y * e.u.y));
    const off = v.x * e.n.x + v.y * e.n.y;
    const same = n.x * e.n.x + n.y * e.n.y > 0.9;
    if (keepTurn && !same) continue;
    const at = { x: e.a.x + e.u.x * along + e.n.x * (r.depth / 2 + gap), y: e.a.y + e.u.y * along + e.n.y * (r.depth / 2 + gap) };
    const d = Math.hypot(at.x - r.x, at.y - r.y) + (same ? 0 : 1) + (off < -0.4 ? 3 : 0);
    if (!best || d < best.v) best = { r: { ...r, ...at, rotation: (Math.atan2(e.n.x, -e.n.y) * 180) / Math.PI }, v: d };
  }
  return best?.r ?? null;
}

/** The nearest place to `r` where it is clear, at most `far` metres away. */
function clearSpot(f: Furnisher, r: Rect, z0: number, z1: number, far: number, wall: boolean, beside?: PlacedObject): Rect | null {
  if (f.clearAt(r, z0, z1, wall, beside)) return r;
  const u = right(r.rotation);
  for (let d = 0.05; d <= far + 0.001; d += d < 0.3 ? 0.05 : 0.1) {
    const ways: Point[] = wall ? [u, { x: -u.x, y: -u.y }] : Array.from({ length: 12 }, (_, i) => right(r.rotation + i * 30));
    for (const w of ways) {
      const q = { ...r, x: r.x + w.x * d, y: r.y + w.y * d };
      if (f.clearAt(q, z0, z1, wall, beside)) return q;
    }
  }
  return null;
}

const named = (item: string) => (catalogItem(item)?.name ?? item).toLowerCase();

/** Moves and resizes pieces. `main`: only sofa, bed and television unit, before the rest is arranged around them. */
export function movePieces(f: Furnisher, room: Room, job: CustomJob | undefined, kept: number, main: boolean, bring: (item: string) => PlacedObject | null) {
  if (!job?.moves.length) return;
  const done = (job.done ??= new Set());
  const zero = corner0(room);
  const todo: { o: PlacedObject; to: PlacedObject; m: DesignMove }[] = [];
  job.moves.forEach((m, i) => {
    if (done.has(`m${i}`) || main !== MAIN.has(kind(m.item))) return;
    const list = f.placed.filter((o) => kind(o.item) === kind(m.item));
    // a piece that found no place by itself gets the one asked for
    const o = list[m.which - 1] ?? bring(m.item);
    done.add(`m${i}`);
    if (!o) return void job.missed.push(`Moving the ${named(m.item)}: it is not in this room`);
    if (f.placed.indexOf(o) < kept) return void job.missed.push(`Moving the ${named(m.item)}: it was placed by hand, so please move it in the 2D plan`);
    const to = { ...o, x: zero.x + m.x, y: zero.y + m.y, rotation: m.turn, ...(m.width ? { width: m.width } : {}), ...(m.depth ? { depth: m.depth } : {}), ...(m.height ? { height: m.height } : {}) };
    todo.push({ o, to, m });
  });
  // all at once, so two pieces can change places
  for (const { o } of todo) f.placed.splice(f.placed.indexOf(o), 1);
  for (const { o, to } of todo) {
    const c = catalogItem(o.item)!;
    const z0 = to.elevation ?? c.elev ?? 0;
    const z1 = z0 + (to.height ?? c.h);
    const hung = z0 > 0.6 && z0 < 2.2 && to.depth < 0.5;
    const flat = z1 <= 0.05 || z0 >= 2.2;
    const near = flat ? null : toWall(f, to, hung ? 0.02 : 0.02, !hung);
    // close to a wall it stands at the wall
    const start = near && (hung || Math.hypot(near.x - to.x, near.y - to.y) < 0.35) ? near : to;
    let at: Rect | null = flat ? (pointInPolygon(to, room.polygon) ? to : null) : clearSpot(f, start, z0, z1, 1, hung);
    const was = { ...o };
    if (at) Object.assign(o, { ...to, x: at.x, y: at.y, rotation: at.rotation });
    f.placed.push(o);
    if (at && (flat || hung || f.canPass())) continue;
    if (!flat) {
      f.placed.splice(f.placed.indexOf(o), 1);
      f.tight = true;
      at = clearSpot(f, start, z0, z1, 0.5, hung);
      f.tight = false;
      f.placed.push(o);
      if (at) {
        Object.assign(o, { ...to, x: at.x, y: at.y, rotation: at.rotation });
        job.tight.push(named(o.item));
        continue;
      }
    }
    Object.assign(o, was);
    if (Number.isNaN(was.x)) f.placed.splice(f.placed.indexOf(o), 1);
    job.missed.push(`The ${named(o.item)} in that place or size`);
  }
}

/** Sets the pieces made to order. Early: those that belong to the room or to a main piece. */
export function placeCustom(f: Furnisher, room: Room, job: CustomJob | undefined, clear: number, late: boolean, dress: (o: PlacedObject, c: CustomPiece) => void) {
  if (!job?.custom.length) return;
  const done = (job.done ??= new Set());
  const zero = corner0(room);
  job.custom.forEach((c, i) => {
    if (done.has(`c${i}`)) return;
    const loose = !c.near || c.near === "room";
    const by = loose ? undefined : (f.placed.find((o) => o.item === c.near) ?? f.placed.find((o) => kind(o.item) === kind(c.near)) ?? f.placed.find((o) => o.label === c.near));
    if (!late && (c.mount === "on" || (!loose && !by))) return;
    done.add(`c${i}`);
    const info = catalogItem(c.model || CUSTOM_ITEM)!;
    const [width, depth, height] = [c.width || info.w, c.depth || info.d, Math.min(clear, c.height || info.h)];
    if (!loose && !by) return void job.missed.push(`${c.name}: there is no ${named(c.near)} to put it at`);
    const rotation = (by?.rotation ?? 0) + c.turn;
    let r: Rect = { x: zero.x + c.x, y: zero.y + c.y, rotation, width, depth };
    if (by) {
      const [u, n] = [right(by.rotation), facing(by.rotation)];
      r = { ...r, x: by.x + u.x * c.x + n.x * c.y, y: by.y + u.y * c.x + n.y * c.y };
    }
    const wall = c.mount === "wall";
    /** Clear of panelling and slabs on the special wall. */
    const gapAt = (q: Rect) => {
      const s = job.cover && f.placed.find((o) => kind(o.item) === job.cover!.kind);
      if (!s) return 0.005;
      const [n, k] = [facing(s.rotation), facing(q.rotation)];
      const behind = Math.abs((q.x - s.x) * n.x + (q.y - s.y) * n.y + s.depth / 2) < 0.35;
      return n.x * k.x + n.y * k.y > 0.99 && behind ? job.cover!.depth : 0.005;
    };
    const top = (o: PlacedObject) => (o.elevation ?? catalogItem(o.item)?.elev ?? 0) + (o.height ?? catalogItem(o.item)?.h ?? 0);
    const z0 = c.mount === "ceiling" ? clear - height : c.mount === "on" ? (c.elevation || (by ? top(by) : 0)) : wall ? Math.min(c.elevation, clear - height) : c.elevation;
    const z1 = z0 + height;
    let at: Rect | null;
    let start: Rect | null = null;
    if (c.mount === "ceiling" || c.mount === "on" || (z1 <= 0.05 && !wall)) at = pointInPolygon(r, room.polygon) ? r : null;
    else {
      const near = toWall(f, r, 0.005, wall && !!by) ?? (wall ? toWall(f, r, 0.005, false) : null);
      start = wall ? near && toWall(f, near, gapAt(near), true) : near && Math.hypot(near.x - r.x, near.y - r.y) < 0.3 && Math.abs(Math.sin(((near.rotation - r.rotation) * Math.PI) / 180)) < 0.1 && Math.cos(((near.rotation - r.rotation) * Math.PI) / 180) > 0 ? near : r;
      at = start && clearSpot(f, start, z0, z1, wall ? 0.8 : 1.2, wall, by);
    }
    const size = { width, depth, height, elevation: z0 };
    let o = at && f.put(c.model || CUSTOM_ITEM, at, size);
    if (!o && start) {
      // it was asked for: better in the swing of a door than not at all
      f.tight = true;
      const spot = clearSpot(f, start, z0, z1, wall ? 0.8 : 0.5, wall, by);
      o = spot && f.put(c.model || CUSTOM_ITEM, spot, size);
      f.tight = false;
      if (o) job.tight.push(c.name);
    }
    if (!o) return void job.missed.push(c.name);
    o.label = c.name;
    dress(o, c);
  });
}

const m2 = (v: number) => (Math.round(v * 100) / 100).toString();

/** The room as words: corners, doors, windows and what stands where. */
export function sketchOf(plan: FloorPlan, room: Room): string {
  const z = corner0(room);
  const at = (p: Point) => `(${m2(p.x - z.x)}, ${m2(p.y - z.y)})`;
  const out = [`Corners in metres: ${room.polygon.map(at).join(" ")}.`];
  for (const o of plan.openings) {
    const w = plan.walls.find((x) => x.id === o.wall_id);
    if (!w) continue;
    const L = Math.hypot(w.end.x - w.start.x, w.end.y - w.start.y) || 1;
    const c = { x: w.start.x + ((w.end.x - w.start.x) * o.position) / L, y: w.start.y + ((w.end.y - w.start.y) * o.position) / L };
    const n = { x: -(w.end.y - w.start.y) / L, y: (w.end.x - w.start.x) / L };
    if (![-1, 1].some((s) => pointInPolygon({ x: c.x + n.x * s * (w.thickness / 2 + 0.1), y: c.y + n.y * s * (w.thickness / 2 + 0.1) }, room.polygon))) continue;
    const sill = o.sill ?? (o.kind === "window" ? 0.9 : o.kind === "ventilator" ? 1.8 : 0);
    out.push(`${o.kind} ${m2(o.width)} m wide, centre ${at(c)}${sill ? `, sill ${m2(sill)} m, head ${m2(sill + (o.height ?? 1.2))} m` : ""}.`);
  }
  const count = new Map<string, number>();
  for (const o of (plan.objects ?? []).filter((x) => pointInPolygon(x, room.polygon))) {
    const k = kind(o.item);
    count.set(k, (count.get(k) ?? 0) + 1);
    const base = o.elevation ?? catalogItem(o.item)?.elev ?? 0;
    out.push(`${o.item}${o.label ? ` "${o.label}"` : ""} no. ${count.get(k)}: centre ${at(o)}, turn ${Math.round(((o.rotation % 360) + 360) % 360)}, ${m2(o.width)} wide × ${m2(o.depth)} deep, from ${m2(base)} to ${m2(base + (o.height ?? catalogItem(o.item)?.h ?? 1))} m high.`);
  }
  return out.join("\n").slice(0, 7000);
}

/** The placed piece that a change is about, to look at it: new, moved or resized since `before`. */
export function changedPiece(before: FloorPlan, after: FloorPlan, room: Room, was: RoomDesign | undefined, now: RoomDesign): PlacedObject | null {
  const inside = (p: FloorPlan) => (p.objects ?? []).filter((o) => pointInPolygon(o, room.polygon));
  const same = (a: PlacedObject, b: PlacedObject) => a.item === b.item && Math.hypot(a.x - b.x, a.y - b.y) < 0.05 && Math.abs(a.width - b.width) < 0.02 && JSON.stringify([a.parts ?? [], a.color, a.material, a.style, a.second]) === JSON.stringify([b.parts ?? [], b.color, b.material, b.style, b.second]);
  const old = inside(before);
  const fresh = inside(after).filter((o) => !old.some((b) => same(o, b)));
  if (!was || !fresh.length) return null;
  const asked = new Set(now.custom?.map((c) => c.name));
  const score = (o: PlacedObject) => (o.label && asked.has(o.label) ? 4 : 0) + (o.item === "wall-storage" ? 3 : 0) + Math.min(2, o.width * (o.height ?? 1));
  return fresh.sort((a, b) => score(b) - score(a))[0];
}
