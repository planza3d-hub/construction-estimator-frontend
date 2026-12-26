// Sample furniture for rooms the user has not furnished, so an imported plan
// can be walked through as a home instead of empty boxes. It is only shown in
// the walkthrough: it is never saved to the plan and never reaches the BOQ.
import type { CustomPiece, DesignItem, FloorPlan, KitchenDesign, PlacedObject, Point, Room } from "@/lib/types";
import { dist, pointInPolygon, polygonArea, projectOnSegment, signedArea, wallLength } from "@/lib/geometry";
import { KITCHEN_DEFAULT, arrangeKitchen } from "./arrange-kitchen";
import { movePieces, placeCustom, type CustomJob } from "./arrange-custom";
import { hangOnFreeWall, hangStorage, type StorageJob } from "./arrange-storage";
import { catalogItem } from "./catalog";
import { DESIGN_ITEMS } from "./room-design";

export interface Edge {
  a: Point;
  u: Point;
  /** Points into the room. */
  n: Point;
  L: number;
}

interface Spot {
  x: number;
  y: number;
  rotation: number;
  edge: Edge;
  along: number;
}

export type Rect = Pick<PlacedObject, "x" | "y" | "rotation" | "width" | "depth">;

const corner = (r: Rect, lx: number, ly: number): Point => {
  const a = (r.rotation * Math.PI) / 180;
  return { x: r.x + lx * Math.cos(a) - ly * Math.sin(a), y: r.y + lx * Math.sin(a) + ly * Math.cos(a) };
};

/** Points covering a rectangle, edges included, at most 12 cm apart. */
function samples(r: Rect, grow = 0): Point[] {
  const w = r.width + 2 * grow;
  const d = r.depth + 2 * grow;
  const nx = Math.max(1, Math.ceil(w / 0.12));
  const ny = Math.max(1, Math.ceil(d / 0.12));
  const out: Point[] = [];
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) out.push(corner(r, -w / 2 + (w * i) / nx, -d / 2 + (d * j) / ny));
  return out;
}

function within(r: Rect, p: Point): boolean {
  const a = (-r.rotation * Math.PI) / 180;
  const dx = p.x - r.x;
  const dy = p.y - r.y;
  return Math.abs(dx * Math.cos(a) - dy * Math.sin(a)) < r.width / 2 - 1e-6 && Math.abs(dx * Math.sin(a) + dy * Math.cos(a)) < r.depth / 2 - 1e-6;
}

const overlap = (a: Rect, b: Rect) => dist(a, b) < Math.hypot(a.width, a.depth) / 2 + Math.hypot(b.width, b.depth) / 2 && (samples(a).some((p) => within(b, p)) || samples(b).some((p) => within(a, p)));

/** Furnishes one room; items already placed are kept clear of doors and of each other. */
export class Furnisher {
  readonly placed: PlacedObject[] = [];
  readonly edges: Edge[];
  private keepFree: Rect[] = [];
  /** Wishes may stand in the swing of a door when there is no other place, but never in the doorway. */
  tight = false;
  private doorways: Rect[] = [];
  private doors: Point[] = [];
  private windows: { p: Point; half: number; sill: number; head: number }[] = [];
  readonly poly: Point[];

  constructor(
    private room: Room,
    plan: FloorPlan,
  ) {
    const around = signedArea(room.polygon) < 0 ? [...room.polygon].reverse() : room.polygon;
    // points where another wall meets from behind do not break a wall in two
    const corners = around.filter((p, i) => {
      const a = around[(i + around.length - 1) % around.length];
      const b = around[(i + 1) % around.length];
      return projectOnSegment(p, a, b).distance > 0.015;
    });
    this.poly = corners.length >= 3 ? corners : around;
    this.edges = this.poly
      .map((a, i) => {
        const b = this.poly[(i + 1) % this.poly.length];
        const L = dist(a, b) || 1e-9;
        const u = { x: (b.x - a.x) / L, y: (b.y - a.y) / L };
        return { a, u, n: { x: -u.y, y: u.x }, L };
      })
      .filter((e) => e.L > 0.3);
    for (const o of plan.openings) {
      const w = plan.walls.find((x) => x.id === o.wall_id);
      if (!w) continue;
      const L = wallLength(w) || 1;
      const u = { x: (w.end.x - w.start.x) / L, y: (w.end.y - w.start.y) / L };
      const c = { x: w.start.x + u.x * o.position, y: w.start.y + u.y * o.position };
      if (this.distToEdge(c) > w.thickness / 2 + 0.2) continue;
      if (o.kind === "window" || o.kind === "ventilator") {
        const sill = o.sill ?? (o.kind === "window" ? 0.9 : 1.8);
        this.windows.push({ p: c, half: o.width / 2, sill, head: sill + (o.height ?? (o.kind === "window" ? 1.2 : 0.45)) });
        continue;
      }
      const rotation = (Math.atan2(u.y, u.x) * 180) / Math.PI;
      // the swing of a door leaf, or room to step through an opening
      const deep = o.kind === "door" ? Math.max(0.85, o.width + 0.1) : 0.8;
      this.keepFree.push({ ...c, rotation, width: o.width + 0.15, depth: w.thickness + 2 * deep });
      this.doorways.push({ ...c, rotation, width: o.width - 0.04, depth: w.thickness + 0.3 });
      for (const s of [-1, 1]) {
        const q = { x: c.x - u.y * s * (w.thickness / 2 + 0.4), y: c.y + u.x * s * (w.thickness / 2 + 0.4) };
        if (pointInPolygon(q, this.poly)) this.doors.push(q);
      }
    }
    for (const c of plan.columns) this.keepFree.push({ ...c.center, rotation: 0, width: c.width + 0.04, depth: c.depth + 0.04 });
  }

  private distToEdge(p: Point): number {
    return Math.min(...this.poly.map((a, i) => projectOnSegment(p, a, this.poly[(i + 1) % this.poly.length]).distance));
  }

  doorDistance(p: Point): number {
    return this.doors.length ? Math.min(...this.doors.map((d) => dist(d, p))) : 3;
  }

  fits(r: Rect, clearance = 0): boolean {
    return (
      samples({ ...r, width: r.width - 0.02, depth: r.depth - 0.02 }, clearance).every((p) => pointInPolygon(p, this.poly)) &&
      !this.keepFree.some((k) => overlap(k, r)) &&
      !this.placed.some((o) => (o.elevation ?? catalogItem(o.item)?.elev ?? 0) < 1.5 && (o.height ?? catalogItem(o.item)?.h ?? 1) > 0.05 && overlap({ ...o, width: o.width + 2 * clearance, depth: o.depth + 2 * clearance }, r))
    );
  }

  /** You can still get from every door to every other, and stand in the room. */
  private passable(): boolean {
    if (!this.doors.length) return true;
    const solid = this.placed.filter((o) => (o.elevation ?? catalogItem(o.item)?.elev ?? 0) < 1.2 && (o.height ?? catalogItem(o.item)?.h ?? 0) >= 0.3);
    const xs = this.poly.map((p) => p.x);
    const ys = this.poly.map((p) => p.y);
    const [x0, y0] = [Math.min(...xs), Math.min(...ys)];
    const c = 0.12;
    const nx = Math.ceil((Math.max(...xs) - x0) / c);
    const ny = Math.ceil((Math.max(...ys) - y0) / c);
    const free = new Uint8Array(nx * ny);
    let total = 0;
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const p = { x: x0 + (i + 0.5) * c, y: y0 + (j + 0.5) * c };
        if (!pointInPolygon(p, this.poly) || this.distToEdge(p) < 0.24) continue;
        if (solid.some((o) => within({ ...o, width: o.width + 0.5, depth: o.depth + 0.5 }, p))) continue;
        free[j * nx + i] = 1;
        total++;
      }
    if (!total) return false;
    const cell = (p: Point) => {
      let best = -1;
      let bd = 0.45;
      for (let k = 0; k < free.length; k++) {
        if (!free[k]) continue;
        const d = Math.hypot(x0 + ((k % nx) + 0.5) * c - p.x, y0 + (Math.floor(k / nx) + 0.5) * c - p.y);
        if (d < bd) [best, bd] = [k, d];
      }
      return best;
    };
    const starts = this.doors.map(cell);
    if (starts.some((s) => s < 0)) return false;
    const seen = new Uint8Array(free.length);
    const todo = [starts[0]];
    seen[starts[0]] = 1;
    while (todo.length) {
      const k = todo.pop()!;
      const i = k % nx;
      for (const m of [i > 0 ? k - 1 : -1, i < nx - 1 ? k + 1 : -1, k - nx, k + nx])
        if (m >= 0 && m < free.length && free[m] && !seen[m]) {
          seen[m] = 1;
          todo.push(m);
        }
    }
    return starts.every((s) => seen[s]);
  }

  /** Windows in one wall: from and to along it, and their heights. */
  windowsOn(e: Edge): { t0: number; t1: number; sill: number; head: number }[] {
    return this.windows.flatMap((w) => {
      const v = { x: w.p.x - e.a.x, y: w.p.y - e.a.y };
      const t = v.x * e.u.x + v.y * e.u.y;
      return Math.abs(v.x * e.n.x + v.y * e.n.y) < 0.35 && t > 0 && t < e.L ? [{ t0: t - w.half, t1: t + w.half, sill: w.sill, head: w.head }] : [];
    });
  }

  /** Adds an item unless it would shut someone in. */
  put(item: string, at: Pick<PlacedObject, "x" | "y" | "rotation">, size: Partial<Pick<PlacedObject, "width" | "depth" | "height" | "elevation">> = {}): PlacedObject | null {
    const c = catalogItem(item);
    if (!c) return null;
    const o: PlacedObject = { id: `sample-${this.room.id}-${this.placed.length}`, item, x: at.x, y: at.y, rotation: at.rotation, width: size.width ?? c.w, depth: size.depth ?? c.d, height: size.height ?? c.h, elevation: size.elevation ?? c.elev ?? 0 };
    this.placed.push(o);
    if ((o.elevation ?? 0) < 1.2 && (o.height ?? 0) >= 0.3 && !this.tight && !this.passable()) {
      this.placed.pop();
      return null;
    }
    return o;
  }

  /** Keeps a piece of floor clear (to stand at a worktop). */
  reserve(r: Rect) {
    this.keepFree.push(r);
  }

  /** Takes back the last item and its reserved floor. */
  undo() {
    this.placed.pop();
    this.keepFree.pop();
  }

  /** No window or door in the wall over a width `w` around `p`. */
  solidBehind(p: Point, u: Point, w: number): boolean {
    return ![...this.windows, ...this.doors.map((d) => ({ p: d, half: 0.45 }))].some((q) => {
      const v = { x: q.p.x - p.x, y: q.p.y - p.y };
      return Math.abs(v.x * -u.y + v.y * u.x) < 0.6 && Math.abs(v.x * u.x + v.y * u.y) < q.half + w / 2;
    });
  }

  /** Whether something can hang here between two heights: on the wall, clear of doors, windows and other pieces. */
  hangs(r: Rect, z0: number, z1: number, beside?: PlacedObject): boolean {
    const a = (r.rotation * Math.PI) / 180;
    const u = { x: Math.cos(a), y: Math.sin(a) };
    return (
      samples({ ...r, width: r.width - 0.02, depth: r.depth - 0.03 }).every((p) => pointInPolygon(p, this.poly)) &&
      !(this.tight ? this.doorways : this.keepFree).some((k) => overlap(k, r)) &&
      !this.windows.some((w) => {
        const v = { x: w.p.x - r.x, y: w.p.y - r.y };
        return Math.abs(v.x * -u.y + v.y * u.x) < 0.6 && Math.abs(v.x * u.x + v.y * u.y) < w.half + r.width / 2 && w.sill < z1 && w.head > z0;
      }) &&
      !this.placed.some((o) => {
        const from = o.elevation ?? catalogItem(o.item)?.elev ?? 0;
        return o !== beside && from < z1 - 0.01 && from + (o.height ?? catalogItem(o.item)?.h ?? 1) > z0 + 0.01 && overlap(o, r);
      })
    );
  }

  /** Whether a piece can be here between two heights; only what hangs on the wall minds the windows. */
  clearAt(r: Rect, z0: number, z1: number, wall: boolean, beside?: PlacedObject): boolean {
    if (wall && z0 < 2.05) return this.hangs(r, z0, z1, beside);
    return (
      samples({ ...r, width: r.width - 0.02, depth: Math.max(0.002, r.depth - 0.03) }).every((p) => pointInPolygon(p, this.poly)) &&
      (z0 >= 2.05 || !(this.tight ? this.doorways : this.keepFree).some((k) => overlap(k, r))) &&
      !this.placed.some((o) => {
        const from = o.elevation ?? catalogItem(o.item)?.elev ?? 0;
        const to = from + (o.height ?? catalogItem(o.item)?.h ?? 1);
        return o !== beside && to > 0.05 && from < z1 - 0.01 && to > z0 + 0.01 && overlap(o, r);
      })
    );
  }

  canPass = () => this.passable();

  /** Places against a wall (back to the wall) where item w × d fits, best score first. */
  spots(w: number, d: number, tall = false): Spot[] {
    const out: Spot[] = [];
    for (const edge of this.edges) {
      if (edge.L < w + 0.02) continue;
      const rotation = (Math.atan2(edge.n.x, -edge.n.y) * 180) / Math.PI;
      const span = edge.L - w - 0.02;
      const steps = Math.max(1, Math.round(span / 0.1));
      for (let i = 0; i <= steps; i++) {
        const along = w / 2 + 0.01 + (span * i) / steps;
        const back = d / 2 + 0.02;
        const x = edge.a.x + edge.u.x * along + edge.n.x * back;
        const y = edge.a.y + edge.u.y * along + edge.n.y * back;
        if (tall) {
          const foot = { x: edge.a.x + edge.u.x * along, y: edge.a.y + edge.u.y * along };
          const before = this.windows.some((q) => {
            const v = { x: q.p.x - foot.x, y: q.p.y - foot.y };
            return Math.abs(v.x * edge.n.x + v.y * edge.n.y) < 0.35 && Math.abs(v.x * edge.u.x + v.y * edge.u.y) < q.half + w / 2;
          });
          if (before) continue;
        }
        if (this.fits({ x, y, rotation, width: w, depth: d })) out.push({ x, y, rotation, edge, along });
      }
    }
    return out;
  }

  wall(item: string, score: (s: Spot) => number, size: { width?: number; depth?: number; tall?: boolean } = {}): PlacedObject | null {
    const c = catalogItem(item);
    if (!c) return null;
    const list = this.spots(size.width ?? c.w, size.depth ?? c.d, size.tall ?? c.h > 1.2).map((s) => ({ s, v: score(s) }));
    list.sort((a, b) => b.v - a.v);
    // the best few places, in case the first would block the way
    for (const { s } of list.filter((_, i) => i % 4 === 0).slice(0, 12)) {
      const o = this.put(item, s, { width: size.width, depth: size.depth });
      if (o) return o;
    }
    return null;
  }
}

const front = (o: Pick<PlacedObject, "rotation">): Point => {
  const a = (o.rotation * Math.PI) / 180;
  return { x: Math.sin(a), y: -Math.cos(a) };
};

const middle = (s: Spot) => -Math.abs(s.along - s.edge.L / 2);
const inCorner = (s: Spot) => -Math.min(s.along, s.edge.L - s.along);

function living(f: Furnisher, room: Room) {
  let best: { s: Spot; tv: Rect; far: number; v: number } | null = null;
  const sofa = catalogItem(polygonArea(room.polygon) > 11 ? "sofa-3" : "sofa-2")!;
  for (const s of f.spots(sofa.w, sofa.d)) {
    // straight ahead: where a TV unit could stand
    let far = 0;
    const back = { x: s.x - s.edge.n.x * (sofa.d / 2), y: s.y - s.edge.n.y * (sofa.d / 2) };
    while (far < 9 && pointInPolygon({ x: back.x + s.edge.n.x * (far + 0.05), y: back.y + s.edge.n.y * (far + 0.05) }, room.polygon)) far += 0.05;
    if (far < 2.4) continue;
    const reach = far - 0.02 - 0.45 / 2;
    const tv = { x: back.x + s.edge.n.x * reach, y: back.y + s.edge.n.y * reach, rotation: s.rotation + 180, width: 1.8, depth: 0.45 };
    const ok = f.fits(tv);
    const v = (ok ? 4 : 0) - Math.abs(Math.min(far, 6) - 3.6) + middle(s) * 0.4 + Math.min(2, f.doorDistance(s)) * 0.5;
    if (!best || v > best.v) best = { s, tv, far: ok ? far : 0, v };
  }
  if (best) {
    const o = f.put(sofa.id, best.s);
    if (o) {
      const n = best.s.edge.n;
      const ahead = (m: number) => ({ x: o.x + n.x * m, y: o.y + n.y * m, rotation: o.rotation });
      if (best.far) f.put("tv-unit", best.tv);
      const table = { ...ahead(1.15), width: 1.0, depth: 0.55 };
      if ((!best.far || best.far > 3) && f.fits(table)) f.put("coffee-table", table, { width: 1.0, depth: 0.55 });
      const rug = { ...ahead(1.05), width: 2.2, depth: 1.5 };
      if (f.fits({ ...rug, width: 1.6, depth: 0.9 }) || f.placed.some((p) => p.item === "coffee-table")) f.put("rug", rug, { width: 2.2, depth: 1.5 });
    }
  }
  if (/dining/i.test(room.name) || polygonArea(room.polygon) > 24) dining(f, room, f.placed.find((o) => o.item.startsWith("sofa")));
  f.wall("potted-plant", (s) => inCorner(s) * 3 + Math.min(1.5, f.doorDistance(s)), { width: 0.45, depth: 0.45, tall: true });
}

function dining(f: Furnisher, room: Room, away?: PlacedObject) {
  const xs = room.polygon.map((p) => p.x);
  const ys = room.polygon.map((p) => p.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const mid = { x: (x0 + x1) / 2, y: (y0 + y1) / 2 };
  const big = !away && polygonArea(room.polygon) > 13;
  for (const id of big ? ["dining-6", "dining-4"] : ["dining-4"]) {
    const c = catalogItem(id)!;
    const list: { x: number; y: number; rotation: number; v: number }[] = [];
    for (const rotation of [0, 90])
      for (let x = x0 + 0.6; x < x1 - 0.5; x += 0.2)
        for (let y = y0 + 0.6; y < y1 - 0.5; y += 0.2) {
          const r = { x, y, rotation, width: c.w, depth: c.d };
          if (f.fits(r, 0.15)) list.push({ x, y, rotation, v: away ? Math.min(5, dist(away, r)) + Math.min(1, f.doorDistance(r)) * 0.5 : -dist(mid, r) });
        }
    list.sort((a, b) => b.v - a.v);
    for (const s of list.slice(0, 40).filter((_, i) => i % 5 === 0)) if (f.put(id, s)) return;
  }
}

/** Solid wall over a width `w` behind a spot: no window or door. */
const wallFree = (f: Furnisher, s: Spot, w: number) => f.solidBehind({ x: s.edge.a.x + s.edge.u.x * s.along, y: s.edge.a.y + s.edge.u.y * s.along }, s.edge.u, w);

function bedroom(f: Furnisher, room: Room) {
  const area = polygonArea(room.polygon);
  for (const id of area > 13 ? ["bed-king", "bed-queen", "bed-single"] : area > 8 ? ["bed-queen", "bed-single"] : ["bed-single"]) {
    const width = catalogItem(id)!.w;
    // the headboard stands on solid wall, not in front of a window and its curtains
    const bed = f.wall(id, (s) => middle(s) + Math.min(3, f.doorDistance(s)) * 0.8 + (wallFree(f, s, width) ? 4 : 0) + (wallFree(f, s, width + 1) ? 1 : 0));
    if (!bed) continue;
    const n = front(bed);
    const u = { x: -n.y, y: n.x };
    for (const side of [-1, 1]) {
      const k = side * (bed.width / 2 + 0.26);
      const at = { x: bed.x + u.x * k - n.x * (bed.depth / 2 - 0.2), y: bed.y + u.y * k - n.y * (bed.depth / 2 - 0.2), rotation: bed.rotation };
      if (f.fits({ ...at, width: 0.45, depth: 0.4 })) f.put("nightstand", at);
    }
    break;
  }
  for (const width of [2.1, 1.8, 1.5, 1.2, 0.9]) if (f.wall("wardrobe", (s) => inCorner(s) + Math.min(2, f.doorDistance(s)) * 0.2, { width, tall: true })) break;
  if (area > 13) f.wall("study-desk", (s) => inCorner(s));
}

function bath(f: Furnisher, room: Room) {
  f.wall("wc", (s) => Math.min(2, f.doorDistance(s)) + inCorner(s) * 0.3, { tall: false });
  if (polygonArea(room.polygon) > 1.8) f.wall("basin", (s) => -f.doorDistance(s) * 0.5 + middle(s) * 0.1, { width: 0.5, depth: 0.42, tall: false });
  if (polygonArea(room.polygon) > 2.6 && !/powder|wc/i.test(room.name)) f.wall("shower", (s) => inCorner(s) * 2 + f.doorDistance(s), { width: 0.85, depth: 0.85, tall: false });
}

/** The usual furniture of a kind of room. */
function furnishAs(f: Furnisher, room: Room) {
  switch (room.kind) {
    case "living":
    case "hall":
      living(f, room);
      break;
    case "dining":
      dining(f, room);
      break;
    case "bedroom":
      bedroom(f, room);
      break;
    case "kitchen":
      arrangeKitchen(f, KITCHEN_DEFAULT, 2.7, [], (o) => o);
      break;
    case "toilet":
    case "bathroom":
      bath(f, room);
      break;
    case "study":
      if (f.wall("study-desk", (s) => Math.min(2, f.doorDistance(s)))) f.wall("bookshelf", (s) => inCorner(s), { tall: true });
      break;
    case "pooja":
      f.wall("pooja-unit", (s) => middle(s) + f.doorDistance(s), { tall: true });
      break;
    case "utility":
      f.wall("washing-machine", (s) => inCorner(s) + f.doorDistance(s) * 0.2);
      break;
    case "balcony":
    case "verandah":
    case "terrace":
      for (let i = 0; i < 2; i++) f.wall("potted-plant", (s) => inCorner(s) * 3 + (f.placed[0] ? Math.min(3, dist(f.placed[0], s)) : 0), { width: 0.4, depth: 0.4, tall: false });
      break;
  }
}

/** The usual pieces of a bathroom, dining or other room, as wishes that can be changed one by one. */
export function usualPieces(plan: FloorPlan, room: Room): CustomPiece[] {
  if ((plan.objects ?? []).some((o) => pointInPolygon(o, room.polygon))) return [];
  const f = new Furnisher(room, plan);
  furnishAs(f, room);
  const x0 = Math.min(...room.polygon.map((p) => p.x));
  const y0 = Math.min(...room.polygon.map((p) => p.y));
  return f.placed.map((o, i) => ({
    name: `${catalogItem(o.item)?.name ?? o.item}${f.placed.findIndex((x) => x.item === o.item) < i ? ` ${i + 1}` : ""}`,
    near: "room", x: o.x - x0, y: o.y - y0, turn: o.rotation, mount: "floor" as const, elevation: o.elevation ?? 0,
    width: o.width, depth: o.depth, height: o.height ?? 0, model: o.item, material: "paint", color: catalogItem(o.item)?.color ?? "#e9e4da", parts: [],
  }));
}

/** Sample furniture for every room of the plan that has none of its own. */
export function sampleFurniture(plan: FloorPlan): PlacedObject[] {
  const out: PlacedObject[] = [];
  for (const room of plan.rooms) {
    if (room.polygon.length < 3) continue;
    if ((plan.objects ?? []).some((o) => pointInPolygon(o, room.polygon))) continue;
    const f = new Furnisher(room, plan);
    furnishAs(f, room);
    out.push(...f.placed);
  }
  return out;
}

/** A dining table in the free part of a furnished living room, if there is space. */
export function diningBeside(plan: FloorPlan, room: Room): PlacedObject[] {
  const f = new Furnisher(room, plan);
  for (const o of plan.objects ?? []) if (pointInPolygon(o, room.polygon)) f.placed.push(o);
  const kept = f.placed.length;
  dining(f, room, f.placed.find((o) => o.item.startsWith("sofa")));
  return f.placed.slice(kept).map((o) => ({ ...o, id: `${o.id}-dining` }));
}

type Dress = (o: PlacedObject | null, i: DesignItem | undefined) => PlacedObject | null;

/** Bed on the best wall, then wardrobe, dressing unit and shelf side by side. */
function arrangeBedroom(f: Furnisher, room: Room, items: DesignItem[], clear: number, dress: Dress, job: (StorageJob & CustomJob) | undefined, early: () => void) {
  const has = (id: string) => items.find((i) => i.item === id);
  const free = (s: Spot, w: number) => wallFree(f, s, w);
  const wanted = items.find((i) => i.item.startsWith("bed-"));
  let bed = f.placed.find((o) => o.item.startsWith("bed-")) ?? null;
  if (wanted && !bed) {
    const sizes: [string, number][] = [["bed-king", 1.85], ["bed-queen", 1.6], ["bed-single", 1.05]];
    const extra = wanted.style === "cane" ? 0.92 : 0.04;
    for (const [id, w] of sizes.slice(Math.max(0, sizes.findIndex(([x]) => x === wanted.item)))) {
      const width = w + extra;
      bed = dress(f.wall(id, (s) => middle(s) * 1.2 + Math.min(2.5, f.doorDistance(s)) * 0.7 + (free(s, width) ? 3 : 0) + (free(s, width + 0.9) ? 1 : 0), { width, depth: 2.08, tall: false }), wanted);
      if (bed) break;
    }
  }
  if (bed) bed.height = Math.max(1, bed.height ?? 1);
  early();
  hangStorage(f, room, job, "bed", bed, clear);
  const aboveBed = f.placed.some((o) => o.item === "wall-storage" && job?.list.some((s) => s.place === "bed" && s.side === "above"));
  // the built-in wall: the shelf next to the door, the dressing unit at the quiet end
  const wardrobe = f.placed.some((o) => o.item === "wardrobe") ? undefined : has("wardrobe");
  const niche = has("dresser")?.style === "niche" && !f.placed.some((o) => o.item === "dresser") ? has("dresser") : undefined;
  const lit = has("bookshelf")?.style === "lit" && !f.placed.some((o) => o.item === "bookshelf") ? has("bookshelf") : undefined;
  const D = 0.58;
  if (wardrobe) {
    const sets: { min: number; niche: number; lit: number }[] = [
      ...(niche && lit ? [{ min: 1.3, niche: 0.85, lit: 0.4 }] : []),
      ...(niche ? [{ min: 1.3, niche: 0.85, lit: 0 }] : []),
      ...(lit ? [{ min: 1.4, niche: 0, lit: 0.4 }] : []),
      { min: 0.9, niche: 0, lit: 0 },
    ];
    search: for (const set of sets)
      for (let w = 3.6; w >= set.min - 0.01; w -= 0.1) {
        const W = w + set.niche + set.lit;
        const list = f.spots(W, D, true).sort((a, b) => inCorner(b) - inCorner(a));
        for (const s of list.slice(0, 3)) {
          const near = (k: number) => f.doorDistance({ x: s.x + s.edge.u.x * k, y: s.y + s.edge.u.y * k });
          const side = near(-W / 2) < near(W / 2) ? 1 : -1; // towards the quiet end
          const at = (k: number) => ({ x: s.x + s.edge.u.x * k * side, y: s.y + s.edge.u.y * k * side, rotation: s.rotation });
          const got = [f.put("wardrobe", at(-W / 2 + set.lit + w / 2), { width: Math.round(w * 100) / 100, depth: D, height: clear })];
          if (set.niche) got.push(got[0] && f.put("dresser", at(W / 2 - set.niche / 2), { width: set.niche, depth: D, height: clear }));
          if (set.lit) got.push(got[0] && f.put("bookshelf", at(-W / 2 + set.lit / 2), { width: set.lit, depth: D, height: clear }));
          if (got.every(Boolean)) {
            got.forEach((o) => dress(o, items.find((i) => i.item === o!.item)));
            break search;
          }
          got.filter(Boolean).forEach((o) => f.placed.splice(f.placed.indexOf(o!), 1));
        }
      }
  }
  const desk = has("dresser");
  if (desk && !f.placed.some((o) => o.item === "dresser"))
    for (const width of [1.1, 0.9]) {
      const o = f.wall("dresser", (s) => (free(s, width) ? 3 : 0) + (bed ? -dist(s, bed) * 0.4 : 0), { width, depth: 0.42, tall: true });
      if (!o) continue;
      if (desk.style === "niche") Object.assign(o, { height: clear });
      dress(o, desk);
      break;
    }
  if (bed) {
    const n = front(bed);
    const u = { x: -n.y, y: n.x };
    const at = (along: number, ahead: number) => ({ x: bed.x + u.x * along + n.x * ahead, y: bed.y + u.y * along + n.y * ahead, rotation: bed.rotation });
    const head = -bed.depth / 2;
    let tables = items.filter((i) => i.item === "nightstand").length;
    for (const side of [-1, 1]) {
      const p = at(side * (bed.width / 2 + 0.25), head + 0.2);
      if (tables && f.clearAt({ ...p, width: 0.45, depth: 0.38 }, 0, 0.8, false) && dress(f.put("nightstand", p, { width: 0.45, depth: 0.38, height: 0.8 }), has("nightstand"))) tables--;
    }
    let lights = items.filter((i) => i.item === "wall-light").length;
    const reach = bed.width / 2 + (wanted?.style === "cane" ? -0.23 : 0.22);
    for (const side of [-1, 1]) {
      const p = at(side * reach, head + 0.02);
      if (lights && f.hangs({ ...p, width: 0.14, depth: 0.08 }, 1.4, 1.9) && pointInPolygon(at(side * (reach + 0.1), head + 0.1), room.polygon) && f.solidBehind(at(side * reach, head - 0.02), u, 0.2) && dress(f.put("wall-light", p, { width: 0.14, depth: 0.08, height: 0.5, elevation: 1.4 }), has("wall-light"))) lights--;
    }
    const art = has("wall-art");
    // a mural needs no picture on it; hang it on another wall
    if (art?.style === "leaf" && !aboveBed && f.solidBehind(at(0, head - 0.02), u, 0.7)) dress(f.put("wall-art", at(0, head + 0.012), { width: 0.62, depth: 0.035, height: 0.92, elevation: 1.38 }), art);
    else if (art) {
      const o = f.wall("wall-art", (s) => (free(s, 0.7) ? 4 : 0) + middle(s) * 0.3, { width: 0.7, depth: 0.04, tall: true });
      if (o) Object.assign(o, { height: 0.9, elevation: 1.2 });
      dress(o, art);
    }
    const rug = has("rug");
    if (rug)
      for (const [w, d] of [[2.9, 1.9], [2.5, 1.7], [2.2, 1.4], [1.8, 1.2]]) {
        const p = at(0, bed.depth / 2 - d / 2 + 0.55);
        if (![[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2]].every(([x, y]) => pointInPolygon(corner({ ...p, width: w, depth: d }, x, y), room.polygon))) continue;
        dress(f.put("rug", p, { width: w, depth: d, height: 0.015 }), rug);
        break;
      }
    let poufs = items.filter((i) => i.item === "pouf").length;
    for (const [along, ahead] of [[0.45, 0.36], [-0.45, 0.36], [0, 0.4]]) {
      const p = at(along, bed.depth / 2 + ahead);
      if (poufs && f.fits({ ...p, width: 0.46, depth: 0.46 }) && dress(f.put("pouf", p, { width: 0.46, depth: 0.46, height: 0.43 }), has("pouf"))) poufs--;
    }
  }
}

/** Shoe cabinet, bench and wall lights of an entrance passage. */
function arrangeEntry(f: Furnisher, items: DesignItem[], dress: Dress) {
  const has = (id: string) => items.find((i) => i.item === id);
  for (const [id, sizes, depth] of [["shoe-rack", [1.6, 1.3, 1.0, 0.8, 0.6], 0.32], ["storage-bench", [1.6, 1.3, 1.0, 0.8], 0.4]] as const) {
    const i = has(id);
    if (i && !f.placed.some((o) => o.item === id)) for (const width of sizes) if (dress(f.wall(id, inCorner, { width, depth, tall: false }), i)) break;
  }
  const lamp = has("wall-light");
  for (let n = items.filter((i) => i.item === "wall-light").length; lamp && n > 0; n--) {
    const o = f.wall("wall-light", (s) => Math.min(...f.placed.filter((p) => p.item === "wall-light").map((p) => dist(p, s)), 2) + middle(s) * 0.2, { width: 0.14, depth: 0.08, tall: true });
    if (o) Object.assign(o, { elevation: 1.5 });
    dress(o, lamp);
  }
  const art = has("wall-art");
  if (art) {
    const o = f.wall("wall-art", (s) => middle(s) + Math.min(...f.placed.map((p) => dist(p, s)), 1), { width: 0.6, depth: 0.04, tall: true });
    if (o) Object.assign(o, { height: 0.8, elevation: 1.25 });
    dress(o, art);
  }
}

/** Television wall on the widest solid wall, and a sofa that faces it, free in the room if need be. */
function tvWallFirst(f: Furnisher, room: Room, clear: number, sizes: [string, number][], hasSofa: boolean, low = false) {
  for (let w = low ? 2.6 : 3.6; w >= 1.79; w -= 0.2) {
    const list = f.spots(w, 0.42, true).filter((s) => f.solidBehind({ x: s.x - s.edge.n.x * 0.2, y: s.y - s.edge.n.y * 0.2 }, s.edge.u, w));
    list.sort((a, b) => middle(b) - middle(a));
    for (const s of list.slice(0, 40).filter((_, i) => i % 5 === 0)) {
      const tv = f.put("tv-unit", s, { width: Math.round(w * 100) / 100, depth: 0.42, height: low ? 0.51 : clear });
      if (!tv) continue;
      if (hasSofa) return { tv, sofa: null };
      const n = s.edge.n;
      for (const [id, sw] of sizes) {
        const d = catalogItem(id)!.d;
        for (const far of [2.7, 2.9, 2.5, 3.1, 3.3, 2.3, 3.6]) {
          const p = { x: s.x + n.x * (far + d / 2), y: s.y + n.y * (far + d / 2), rotation: s.rotation + 180 };
          const behind = (k: number) => pointInPolygon({ x: p.x + n.x * (d / 2 + k), y: p.y + n.y * (d / 2 + k) }, room.polygon);
          // against the wall, or with room to walk behind
          if (behind(0.12) && !behind(0.8)) continue;
          if (!f.fits({ ...p, width: sw, depth: d })) continue;
          const sofa = f.put(id, p, { width: sw });
          if (sofa) return { tv, sofa };
        }
      }
      f.placed.pop();
    }
  }
  return null;
}

/** Furniture of a room design. Items that do not fit are left out. */
export function arrangeDesign(plan: FloorPlan, room: Room, items: DesignItem[], clear = 2.6, fitted?: KitchenDesign | null, job?: StorageJob & CustomJob): PlacedObject[] {
  const f = new Furnisher(room, plan);
  for (const o of plan.objects ?? []) if (pointInPolygon(o, room.polygon)) f.placed.push(o);
  const kept = f.placed.length;
  const has = (id: string) => items.find((i) => i.item === id);
  const dress: Dress = (o, i) => {
    if (o && i) Object.assign(o, { material: i.material, color: i.color, style: `design:${i.style}`, second: i.second ?? null });
    return o;
  };
  const fan = has("ceiling-fan");
  const hangFan = () => {
    if (!fan) return;
    const xs = room.polygon.map((p) => p.x);
    const ys = room.polygon.map((p) => p.y);
    const p = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2, rotation: 15 };
    if (pointInPolygon(p, room.polygon)) dress(f.put("ceiling-fan", p, { elevation: Math.max(2.3, clear - 0.36) }), fan);
  };
  const made = (o: PlacedObject, c: CustomPiece) => {
    const known = c.model ? DESIGN_ITEMS[c.model] : null;
    Object.assign(o, c.model ? { color: c.color, ...(known ? { material: known.materials.includes(c.material) ? c.material : known.materials[0], style: `design:${Object.keys(known.styles)[0]}` } : {}) } : { parts: c.parts, color: c.color, material: c.material, style: "design:made" });
  };
  /** Wishes for main pieces come first; the rest is arranged around them. */
  const early = () => {
    movePieces(f, room, job, kept, true, () => null);
    placeCustom(f, room, job, clear, false, made);
  };
  const bring = (item: string): PlacedObject | null => {
    const [i, c] = [has(item), catalogItem(item)];
    if (!i || !c) return null;
    const small = item === "wall-light" ? { width: 0.14, depth: 0.08, height: 0.5, elevation: 1.4 } : { width: c.w, depth: c.d, height: c.h, elevation: c.elev ?? 0 };
    const o: PlacedObject = { id: "", item, x: NaN, y: NaN, rotation: 0, ...small };
    f.placed.push(o);
    return dress(o, i);
  };
  const finish = () => {
    movePieces(f, room, job, kept, false, bring);
    placeCustom(f, room, job, clear, true, made);
  };
  if (room.kind === "kitchen") {
    arrangeKitchen(f, fitted ?? KITCHEN_DEFAULT, clear, items, dress);
    finish();
    return f.placed.slice(kept);
  }
  if (room.kind !== "living" && room.kind !== "hall") {
    if (room.kind === "bedroom") arrangeBedroom(f, room, items, clear, dress, job, early);
    else {
      early();
      arrangeEntry(f, items, dress);
    }
    for (const i of items.filter((x) => x.item === "potted-plant")) {
      const o = f.wall("potted-plant", (s) => inCorner(s) * 3 + Math.min(1.5, f.doorDistance(s)), { width: 0.45, depth: 0.45, tall: false });
      if (o && i.style === "palm") o.height = 1.5;
      dress(o, i);
    }
    hangOnFreeWall(f, job, clear);
    hangFan();
    finish();
    return f.placed.slice(kept);
  }
  const wanted = items.find((i) => i.item.startsWith("sofa"));
  let sofa = f.placed.find((o) => o.item.startsWith("sofa")) ?? null;
  let tv = f.placed.find((o) => o.item === "tv-unit") ?? null;
  // the wanted size first, then smaller ones
  const sizes: [string, number][] = [["sofa-l", 2.7], ["sofa-3", 2.2], ["sofa-3", 1.95], ["sofa-2", 1.55]];
  const from = sizes.findIndex(([id]) => id === wanted?.item);
  const whole = has("tv-unit");
  const long = whole?.style === "capsule";
  if (whole && (long || whole.style === "wall") && !tv) {
    const got = tvWallFirst(f, room, clear, wanted ? sizes.slice(Math.max(0, from)) : [], !!sofa || !wanted, long);
    if (got) {
      tv = dress(got.tv, whole);
      if (got.sofa) sofa = dress(got.sofa, wanted);
    }
  }
  if (wanted && !sofa) {
    const unit = has("tv-unit");
    for (const [id, w] of sizes.slice(Math.max(0, from))) {
      const best = sofaSpot(f, room, catalogItem(id)!, w, tv, unit ? [2.2, 1.8, 1.5] : []);
      if (!best) continue;
      sofa = dress(f.put(id, best.s, { width: w }), wanted);
      if (!sofa) continue;
      if (best.tv && !tv && unit) tv = dress(f.put("tv-unit", best.tv, { width: best.tv.width, depth: 0.4 }), unit);
      break;
    }
  }
  if (!tv && has("tv-unit")) {
    // a solid wall that the sofa can see
    const seen = (s: Spot) => {
      const solid = f.solidBehind({ x: s.x - s.edge.n.x * 0.2, y: s.y - s.edge.n.y * 0.2 }, s.edge.u, 1.8) ? 4 : 0;
      if (!sofa) return solid + middle(s);
      const v = { x: sofa.x - s.x, y: sofa.y - s.y };
      const L = Math.hypot(v.x, v.y) || 1;
      const look = front(sofa);
      return solid + (2 * (s.edge.n.x * v.x + s.edge.n.y * v.y) - (look.x * v.x + look.y * v.y)) / L + middle(s) * 0.4;
    };
    tv = dress(f.wall("tv-unit", seen, { width: 1.8, depth: 0.4 }), has("tv-unit"));
  }
  early();
  hangStorage(f, room, job, "tv", tv, clear);
  hangStorage(f, room, job, "sofa", sofa, clear);
  const aboveSofa = job?.list.some((s) => s.place === "sofa" && s.side === "above") && f.placed.some((o) => o.item === "wall-storage");
  if (sofa) {
    const n = front(sofa);
    const u = { x: -n.y, y: n.x };
    const at = (along: number, ahead: number, rotation = sofa.rotation) => ({ x: sofa.x + u.x * along + n.x * ahead, y: sofa.y + u.y * along + n.y * ahead, rotation });
    const lshape = sofa.item === "sofa-l";
    const reach = sofa.depth / 2;
    const table = has("coffee-table");
    if (table) {
      const round = table.style === "round";
      for (const [w, d] of round ? [[0.85, 0.85], [0.7, 0.7]] : [[1.2, 0.6], [1.0, 0.5]]) {
        // an L-shape holds its table in the crook
        const p = lshape ? at(0.35, 0.35) : at(0, reach + 0.38 + d / 2);
        if (f.fits({ ...p, width: w, depth: d }) || lshape) {
          if (dress(f.put("coffee-table", p, { width: w, depth: d, height: round ? 0.38 : 0.36 }), table)) break;
        }
      }
    }
    const rug = has("rug");
    if (rug)
      for (const [w, d] of [[3.0, 2.0], [2.6, 1.8], [2.2, 1.5], [1.8, 1.2]]) {
        const p = at(lshape ? 0.3 : 0, lshape ? 0.4 : reach + 0.25 + d / 2 - 0.35);
        if ([[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2]].every(([x, y]) => pointInPolygon(corner({ ...p, width: w, depth: d }, x, y), room.polygon))) {
          dress(f.put("rug", p, { width: w, depth: d, height: 0.015 }), rug);
          break;
        }
      }
    const chair = has("armchair");
    let chairs = items.filter((i) => i.item === "armchair").length;
    if (chair)
      for (const side of [1, -1])
        for (const [along, ahead] of [[1.55, 1.25], [1.7, 1.0], [1.35, 1.45], [1.95, 0.85]]) {
          if (!chairs) break;
          const p = { ...at(side * along, reach + ahead - 0.45), rotation: sofa.rotation + side * 90 - side * 20 };
          if (!f.fits({ ...p, width: 0.8, depth: 0.8 }, 0.05)) continue;
          if (dress(f.put("armchair", p, { width: 0.8, depth: 0.8, height: 0.78 }), chair)) {
            chairs--;
            break;
          }
        }
    // beside the sofa, level with its back
    const beside = (item: string, w: number, size: Parameters<Furnisher["put"]>[2]) => {
      const i = has(item);
      if (!i) return;
      for (const side of [-1, 1]) {
        const p = at(side * (sofa.width / 2 + w / 2 + 0.08), -reach + w / 2 + 0.06);
        if (f.fits({ ...p, width: w, depth: w }) && dress(f.put(item, p, size), i)) return;
      }
    };
    beside("side-table", 0.45, { width: 0.45, depth: 0.45, height: 0.52 });
    beside("floor-lamp", 0.42, { width: 0.42, depth: 0.42 });
    const art = has("wall-art");
    if (art) {
      const w = Math.min(1.5, sofa.width * 0.62);
      const back = at(0, -reach - 0.01);
      if (pointInPolygon({ x: back.x - n.x * 0.15, y: back.y - n.y * 0.15 }, room.polygon)) {
        // the sofa stands free: the picture goes on the wall behind it, or on another free wall
        for (const width of [w, 0.8]) {
          const o = f.wall("wall-art", (s) => (s.edge.n.x * n.x + s.edge.n.y * n.y > 0.9 ? 3 : 0) + middle(s) - Math.abs((s.x - sofa.x) * u.x + (s.y - sofa.y) * u.y) * 0.3, { width, depth: 0.04, tall: true });
          if (o) Object.assign(o, { height: width * 0.62, elevation: 1.2 });
          if (dress(o, art)) break;
        }
      } else if (!aboveSofa && f.solidBehind(back, u, w)) dress(f.put("wall-art", back, { width: w, depth: 0.04, height: w * 0.62, elevation: 1.2 }), art);
    }
  }
  for (const i of items.filter((x) => x.item === "potted-plant")) {
    // a palm stands beside the television
    const palm = i.style === "palm";
    for (const w of palm ? [0.8, 0.64, 0.5] : [0.5]) {
      const o = f.wall("potted-plant", (s) => inCorner(s) * 3 + Math.min(1.5, f.doorDistance(s)) - (palm && tv ? dist(s, tv) * 1.2 : 0), { width: w, depth: Math.min(w, 0.7), tall: false });
      if (o && palm) o.height = 1.75;
      if (dress(o, i)) break;
    }
  }
  const shelf = has("bookshelf");
  if (shelf) for (const width of shelf.style === "lit" ? [0.6, 0.4] : [1.2, 0.9]) if (dress(f.wall("bookshelf", (s) => inCorner(s), { width, tall: true }), shelf)) break;
  let poufs = items.filter((i) => i.item === "pouf").length;
  if (sofa)
    for (const side of [1, -1]) {
      const [n, a] = [front(sofa), (sofa.rotation * Math.PI) / 180];
      const p = { x: sofa.x + Math.cos(a) * side * 0.9 + n.x * 1.9, y: sofa.y + Math.sin(a) * side * 0.9 + n.y * 1.9, rotation: 0 };
      if (poufs && f.fits({ ...p, width: 0.46, depth: 0.46 }) && dress(f.put("pouf", p, { width: 0.46, depth: 0.46, height: 0.43 }), has("pouf"))) poufs--;
    }
  hangOnFreeWall(f, job, clear);
  hangFan();
  finish();
  return f.placed.slice(kept);
}

/** Best wall for the sofa, looking at a television on the opposite wall. */
function sofaSpot(f: Furnisher, room: Room, sofa: { d: number }, w: number, tv: PlacedObject | null, units: number[]) {
  let best: { s: Spot; tv: Rect | null; v: number } | null = null;
  for (const s of f.spots(w, sofa.d)) {
    const n = s.edge.n;
    const back = { x: s.x - n.x * (sofa.d / 2), y: s.y - n.y * (sofa.d / 2) };
    let v = middle(s) * 0.5 + Math.min(2, f.doorDistance(s)) * 0.5;
    let unit: Rect | null = null;
    if (tv) {
      const face = front(tv);
      v += (face.x * n.x + face.y * n.y < -0.9 ? 5 : 0) - Math.abs((tv.x - s.x) * -n.y + (tv.y - s.y) * n.x) * 2;
    } else {
      let far = 0;
      while (far < 9 && pointInPolygon({ x: back.x + n.x * (far + 0.05), y: back.y + n.y * (far + 0.05) }, room.polygon)) far += 0.05;
      if (far < 2.4) continue;
      const reach = far - 0.02 - 0.2;
      for (const uw of units) {
        const r = { x: back.x + n.x * reach, y: back.y + n.y * reach, rotation: s.rotation + 180, width: uw, depth: 0.4 };
        if (!f.fits(r)) continue;
        // a television across a window is hard to watch
        const u = { x: -n.y, y: n.x };
        const solid = f.solidBehind({ x: r.x + n.x * 0.2, y: r.y + n.y * 0.2 }, u, uw);
        unit = r;
        v += (solid ? 4 : 1) + uw * 0.4;
        break;
      }
      // watching television comes before everything else
      if (units.length && !unit) v -= 6;
      v -= Math.abs(Math.min(far, 6) - 3.8);
    }
    if (!best || v > best.v) best = { s, tv: unit, v };
  }
  return best;
}
