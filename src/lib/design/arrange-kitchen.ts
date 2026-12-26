// Places a fitted kitchen in a real room: worktops along the walls, sink under
// the window, hob in reach of it, wall units clear of windows and chimney.
// Every unit is an ordinary object on the plan, so the drawing, the 3D view and
// the BOQ all see the same kitchen.
import type { DesignItem, KitchenDesign, PlacedObject, Point } from "@/lib/types";
import { pointInPolygon } from "@/lib/geometry";
import type { Edge, Furnisher } from "./auto-furnish";

/** Sizes in metres; the 3D view and the BOQ use the same. */
export const KITCHEN = { depth: 0.6, top: 0.86, wallFrom: 1.46, wallDepth: 0.34, wallHeight: 0.72, tall: 0.62, fridge: 0.74 } as const;
const { depth: D, top: TOP, wallFrom: FROM } = KITCHEN;
/** Room to stand and work in front of a unit. */
const STAND = 0.75;

export const KITCHEN_ITEMS = new Set(["counter", "counter-l", "island", "sink", "hob", "chimney", "wall-cabinet", "wall-shelf", "tall-unit", "fridge", "bar-stool"]);

interface Stretch {
  /** Index of the wall in `f.edges`. */
  i: number;
  t0: number;
  t1: number;
}
interface Run extends Stretch {
  edge: Edge;
  /** Starts or ends in a corner that another run already fills. */
  fromCorner: boolean;
}

export const KITCHEN_DEFAULT: KitchenDesign = {
  layout: "auto",
  island: false,
  tall: false,
  front: "flat",
  handle: "none",
  metal: "#2f3133",
  upper: "cabinets",
  to_ceiling: false,
  lower_finish: { material: "matte", color: "#b9b4aa" },
  upper_finish: { material: "matte", color: "#efece6" },
  tall_finish: { material: "matte", color: "#b9b4aa" },
  counter: { material: "quartz", color: "#eceae6" },
  splash: { material: "tile", color: "#f1efea" },
  glow: true,
  hood: "chimney",
  appliance: "steel",
};

const front = (o: Pick<PlacedObject, "rotation">): Point => {
  const a = (o.rotation * Math.PI) / 180;
  return { x: Math.sin(a), y: -Math.cos(a) };
};
const r2 = (v: number) => Math.round(v * 100) / 100;

/** Middle of something `d` deep that stands at `t` along a wall. */
const against = (e: Edge, t: number, d: number) => ({
  x: e.a.x + e.u.x * t + e.n.x * (d / 2 + 0.02),
  y: e.a.y + e.u.y * t + e.n.y * (d / 2 + 0.02),
  rotation: (Math.atan2(e.n.x, -e.n.y) * 180) / Math.PI,
});

/** Where units can stand along each wall, with room to work in front of them. */
function stretches(f: Furnisher): Stretch[] {
  const out: Stretch[] = [];
  const step = 0.05;
  f.edges.forEach((edge, i) => {
    const n = Math.floor((edge.L - 0.02) / step);
    let from = -1;
    for (let k = 0; k <= n; k++) {
      const t = 0.01 + (k + 0.5) * step;
      const p = against(edge, t, D);
      const ahead = { x: p.x + edge.n.x * (D / 2 + STAND), y: p.y + edge.n.y * (D / 2 + STAND) };
      const low = f.windowsOn(edge).some((w) => w.sill < TOP - 0.03 && t > w.t0 - 0.02 && t < w.t1 + 0.02);
      const ok = k < n && !low && f.fits({ ...p, width: step, depth: D }) && (pointInPolygon(ahead, f.poly) || t < D + 0.1 || t > edge.L - D - 0.1);
      if (ok && from < 0) from = k;
      if (ok || from < 0) continue;
      const [t0, t1] = [0.01 + from * step, k >= n ? edge.L - 0.01 : 0.01 + k * step];
      from = -1;
      if (t1 - t0 >= 0.9) out.push({ i, t0, t1 });
    }
  });
  return out;
}

/** The ways this room can hold a kitchen, best first. */
function options(f: Furnisher, wanted: KitchenDesign["layout"], units: number): { name: string; runs: Run[] }[] {
  const all = stretches(f);
  const n = f.edges.length;
  const run = (s: Stretch, fromCorner = false): Run => ({ ...s, edge: f.edges[s.i], fromCorner });
  const next = (s: Stretch) =>
    all.find((q) => {
      const [a, b] = [f.edges[s.i], f.edges[q.i]];
      return q.i === (s.i + 1) % n && s.t1 > a.L - 0.08 && q.t0 < 0.08 && Math.abs(a.u.x * b.u.x + a.u.y * b.u.y) < 0.1 && a.u.x * b.u.y - a.u.y * b.u.x > 0;
    });
  const out: { name: string; runs: Run[] }[] = all.map((s) => ({ name: "straight", runs: [run(s)] }));
  const turned = (s: Stretch): Run => run({ ...s, t0: D + 0.02 }, true);
  for (const a of all) {
    const b = next(a);
    if (b && b.t1 - D > 0.9) {
      out.push({ name: "l", runs: [run(a), turned(b)] });
      const c = next(b);
      // two legs need a passage between them
      if (c && c !== a && f.edges[b.i].L > 2 * D + 1 && c.t1 - D > 0.7) out.push({ name: "u", runs: [run(a), { ...turned(b), t1: b.t1 }, turned(c)] });
    }
    for (const c of all) {
      const [p, q] = [f.edges[a.i], f.edges[c.i]];
      const gap = (q.a.x - p.a.x) * p.n.x + (q.a.y - p.a.y) * p.n.y;
      if (c.i > a.i && p.n.x * q.n.x + p.n.y * q.n.y < -0.98 && gap > 2 * D + 0.95) out.push({ name: "parallel", runs: [run(a), run(c)] });
    }
  }
  const length = (r: Run[]) => r.reduce((s, x) => s + x.t1 - x.t0, 0);
  const rank = (o: { name: string; runs: Run[] }) => {
    const L = length(o.runs);
    // about five metres of units serve a family; more only fills the room
    const use = Math.min(L, 4.6 + units) - Math.max(0, L - 6.5 - units) * 0.3;
    const sun = o.runs.some((r) => f.windowsOn(r.edge).some((w) => w.t0 > r.t0 && w.t1 < r.t1)) ? 0.5 : 0;
    return use + sun - o.runs.length * 0.45 - (o.name === "parallel" ? 0.35 : 0) + (wanted !== "auto" && o.name === wanted ? 100 : 0);
  };
  return out.sort((a, b) => rank(b) - rank(a)).slice(0, 14);
}

const minus = (from: [number, number][], [a, b]: [number, number]): [number, number][] => from.flatMap(([p, q]) => (b <= p || a >= q ? [[p, q] as [number, number]] : ([[p, a], [b, q]] as [number, number][]).filter(([x, y]) => y - x > 0.02)));

type Dress = (o: PlacedObject | null, i: DesignItem | undefined) => PlacedObject | null;

/** The worktops as stretches of wall, also those the user drew. */
function runsOf(f: Furnisher, counters: PlacedObject[]): Run[] {
  const out: Run[] = [];
  for (const o of counters) {
    const n = front(o);
    const legs = o.item === "counter-l" ? [{ n, w: o.width, x: o.x - n.x * (o.depth / 2 - D / 2), y: o.y - n.y * (o.depth / 2 - D / 2) }] : [{ n, w: o.width, x: o.x, y: o.y }];
    for (const leg of legs) {
      f.edges.forEach((edge, i) => {
        const v = { x: leg.x - edge.a.x, y: leg.y - edge.a.y };
        const off = v.x * edge.n.x + v.y * edge.n.y;
        const t = v.x * edge.u.x + v.y * edge.u.y;
        if (edge.n.x * leg.n.x + edge.n.y * leg.n.y > 0.98 && off > 0 && off < 0.5 && t > 0 && t < edge.L) out.push({ i, edge, t0: Math.max(0.01, t - leg.w / 2), t1: Math.min(edge.L - 0.01, t + leg.w / 2), fromCorner: false });
      });
    }
  }
  return out;
}

export function arrangeKitchen(f: Furnisher, k: KitchenDesign, clear: number, items: DesignItem[], dress: Dress) {
  const unit = (item: string, e: Edge, t: number, size: { width: number; depth: number; height: number; elevation?: number }) => {
    const o = f.put(item, against(e, t, size.depth), { ...size, width: r2(size.width) });
    if (o) Object.assign(o, { style: "design:kitchen", color: k.lower_finish.color, material: k.lower_finish.material });
    return o;
  };
  const has = (item: string) => f.placed.find((o) => o.item === item);
  const mine = f.placed.filter((o) => o.item === "counter" || o.item === "counter-l");
  const tallTop = Math.min(clear, k.to_ceiling ? clear : FROM + KITCHEN.wallHeight);
  let runs = runsOf(f, mine);

  /** Units of one option; false when they would block the way. */
  const build = (option: { runs: Run[] }): boolean => {
    const before = f.placed.length;
    const undo = () => {
      f.placed.splice(before);
      return false;
    };
    const rs = option.runs.map((r) => ({ ...r }));
    // free ends: not in a corner shared with the next run
    const ends = rs.flatMap((r, i) => [...(r.fromCorner ? [] : [{ r, end: 0 as const }]), ...(rs[i + 1]?.fromCorner ? [] : [{ r, end: 1 as const }])]);
    const total = () => rs.reduce((s, r) => s + r.t1 - r.t0, 0);
    const solid = (r: Run, a: number, b: number) => !f.windowsOn(r.edge).some((w) => w.t1 > a + 0.02 && w.t0 < b - 0.02);
    const stand = (list: [string, number][]) => {
      const width = list.reduce((s, [, w]) => s + w, 0);
      const good = ends
        .filter(({ r, end }) => r.t1 - r.t0 - width > 0.75 && total() - width > 1.75 && solid(r, end ? r.t1 - width : r.t0, end ? r.t1 : r.t0 + width))
        .sort((a, b) => b.r.t1 - b.r.t0 - (a.r.t1 - a.r.t0));
      for (const { r, end } of good) {
        let t = end ? r.t1 : r.t0;
        const mark = f.placed.length;
        const ok = list.every(([item, w]) => {
          const c = end ? t - w / 2 : t + w / 2;
          t += end ? -w : w;
          return unit(item, r.edge, c, { width: w - 0.01, depth: item === "fridge" ? 0.66 : D, height: item === "fridge" ? 1.8 : tallTop });
        });
        if (!ok) {
          f.placed.splice(mark);
          continue;
        }
        if (end) r.t1 = t;
        else r.t0 = t;
        return true;
      }
      return false;
    };
    const fridge: [string, number][] = has("fridge") ? [] : [["fridge", KITCHEN.fridge]];
    if (!(k.tall && stand([...fridge, ["tall-unit", KITCHEN.tall]]))) {
      if (fridge.length) stand(fridge);
      if (k.tall) stand([["tall-unit", KITCHEN.tall]]);
    }
    for (const r of rs) if (r.t1 - r.t0 < 0.6 || !unit("counter", r.edge, (r.t0 + r.t1) / 2, { width: r.t1 - r.t0, depth: D, height: TOP })) return undo();
    runs = rs;
    return true;
  };
  if (!runs.length && !options(f, k.layout, (k.tall ? KITCHEN.tall : 0) + KITCHEN.fridge).some(build)) return;

  // sink: in front of a window, else in the shorter run
  let sink = has("sink") ?? null;
  const room = (r: Run) => r.t1 - r.t0;
  if (!sink) {
    const spots = runs.flatMap((r, i) => {
      const w = room(r) < 1.5 ? 0.5 : 0.72;
      const [a, b] = [r.t0 + w / 2 + 0.12, r.t1 - w / 2 - 0.12];
      if (b < a) return [];
      const sun = f.windowsOn(r.edge).map((x) => Math.min(b, Math.max(a, (x.t0 + x.t1) / 2)));
      const plain = runs.length > 1 ? (a + b) / 2 : a + (b - a) * 0.12;
      return [...sun.map((t) => ({ r, i, t, w, v: 5 })), { r, i, t: plain, w, v: -room(r) }];
    });
    spots.sort((a, b) => b.v - a.v);
    for (const s of spots) if ((sink = f.put("sink", against(s.r.edge, s.t, D), { width: s.w, depth: 0.44, height: 0.2, elevation: TOP }))) break;
  }
  const along = (r: Run, p: Point) => (p.x - r.edge.a.x) * r.edge.u.x + (p.y - r.edge.a.y) * r.edge.u.y;
  const onRun = (r: Run, p: Point) => Math.abs((p.x - r.edge.a.x) * r.edge.n.x + (p.y - r.edge.a.y) * r.edge.n.y - D / 2) < 0.25 && along(r, p) > r.t0 - 0.05 && along(r, p) < r.t1 + 0.05;
  // hob: on solid wall, one or two steps from the sink
  let hob = has("hob") ?? null;
  if (!hob) {
    const spots = runs.flatMap((r) => {
      const out: { r: Run; t: number; w: number; v: number }[] = [];
      for (const w of room(r) < 1.5 ? [0.6] : [0.75, 0.6]) for (let t = r.t0 + w / 2 + 0.1; t <= r.t1 - w / 2 - 0.08 + 1e-6; t += 0.05) {
        const p = against(r.edge, t, D);
        const far = sink ? Math.hypot(p.x - sink.x, p.y - sink.y) : 1.6;
        if (sink && onRun(r, sink) && far < (w + sink.width) / 2 + 0.25) continue;
        // a flame needs a wall behind it, never a window and its blind
        const clearOf = (half: number) => !f.windowsOn(r.edge).some((x) => x.t1 > t - half && x.t0 < t + half);
        const tight = Math.min(t - r.t0, r.t1 - t) - w / 2 < 0.2 ? 0.6 : 0;
        out.push({ r, t, w, v: (clearOf(0.46) ? 4.4 : clearOf(w / 2 + 0.02) ? 3.6 : 0) - tight - (w < 0.7 ? 0.3 : 0) - Math.abs(far - 1.7) * 0.7 - Math.abs(t - (r.t0 + r.t1) / 2) * 0.5 });
      }
      return out;
    });
    spots.sort((a, b) => b.v - a.v);
    for (const s of spots.slice(0, 5)) if ((hob = f.put("hob", against(s.r.edge, s.t, D), { width: s.w, depth: 0.5, height: 0.05, elevation: TOP }))) break;
  }

  // the wall above
  runs.forEach((r) => {
    const windows = f.windowsOn(r.edge).filter((w) => w.head > FROM);
    // round the corner the wall units start behind those of the first run
    let free: [number, number][] = [[r.fromCorner ? KITCHEN.wallDepth + 0.02 : r.t0, r.t1]];
    for (const w of windows) free = minus(free, [w.t0 - 0.06, w.t1 + 0.06]);
    const at = hob && onRun(r, hob) ? along(r, hob) : null;
    let hooded = false;
    const wide = at === null || has("chimney") ? 0 : ([0.9, 0.75, 0.6].find((w) => !windows.some((x) => x.t1 > at - w / 2 && x.t0 < at + w / 2)) ?? 0);
    if (at !== null && wide) {
      const w = Math.min(wide, r.t1 - r.t0);
      const c = Math.min(r.t1 - w / 2, Math.max(r.t0 + w / 2, at));
      const low = k.hood === "hidden" ? FROM + 0.1 : 1.58;
      hooded = !!unit("chimney", r.edge, c, { width: w, depth: k.hood === "hidden" ? KITCHEN.wallDepth : k.hood === "box" ? 0.4 : 0.48, height: (k.hood === "hidden" ? tallTop : clear) - low, elevation: low });
      if (hooded) free = minus(free, [c - w / 2, c + w / 2]);
    }
    if (k.upper === "none") return;
    free = free.filter(([a, b]) => b - a >= 0.28);
    // cabinets with shelves: the longest piece opens up next to the hob
    const long = Math.max(...free.map(([a, b]) => b - a));
    for (const [a, b] of free) {
      const put = (item: string, x: number, y: number) => y - x >= 0.28 && unit(item, r.edge, (x + y) / 2, { width: y - x - 0.004, depth: item === "wall-shelf" ? 0.26 : KITCHEN.wallDepth, height: item === "wall-shelf" ? 0.62 : tallTop - FROM, elevation: FROM });
      if (k.upper === "shelves") put("wall-shelf", a, b);
      else if (k.upper === "mixed" && b - a === long) {
        const s = b - a < 1.3 ? b - a : Math.min(1.2, (b - a) * 0.45);
        const nearEnd = at === null || Math.abs(at - b) < Math.abs(at - a);
        const [p, q] = nearEnd ? [b - s, b] : [a, a + s];
        put("wall-shelf", p, q);
        if (nearEnd) put("wall-cabinet", a, p);
        else put("wall-cabinet", q, b);
      } else put("wall-cabinet", a, b);
    }
  });
  // the gap above the fridge
  const fridge = has("fridge");
  if (fridge && k.upper !== "none" && k.upper !== "shelves" && tallTop - 1.86 > 0.25) {
    const n = front(fridge);
    const p = { x: fridge.x - n.x * 0.03, y: fridge.y - n.y * 0.03, rotation: fridge.rotation };
    const o = f.put("wall-cabinet", p, { width: fridge.width, depth: 0.6, height: r2(tallTop - 1.84), elevation: 1.84 });
    if (o) Object.assign(o, { style: "design:kitchen", color: k.upper_finish.color, material: k.upper_finish.material });
  }

  if (k.island && !has("island")) island(f, runs, k);
  for (const o of f.placed) if (KITCHEN_ITEMS.has(o.item)) Object.assign(o, { style: "design:kitchen", color: (["wall-cabinet", "chimney"].includes(o.item) ? k.upper_finish : o.item === "tall-unit" ? k.tall_finish : k.lower_finish).color, material: k.lower_finish.material });
  // small things on the free walls and floor
  const plant = items.find((i) => i.item === "potted-plant");
  if (plant) dress(f.wall("potted-plant", (s) => -Math.min(s.along, s.edge.L - s.along) * 3 + Math.min(1.5, f.doorDistance(s)), { width: 0.4, depth: 0.4, tall: false }), plant);
}

/** An island in the middle, in front of the longest run, with stools on its far side. */
function island(f: Furnisher, runs: Run[], k: KitchenDesign) {
  const xs = f.poly.map((p) => p.x);
  const ys = f.poly.map((p) => p.y);
  const long = [...runs].sort((a, b) => b.t1 - b.t0 - (a.t1 - a.t0))[0];
  const e = long.edge;
  const turn = (Math.atan2(e.n.x, -e.n.y) * 180) / Math.PI + 180;
  const mid = (long.t0 + long.t1) / 2;
  for (const walk of [1, 0.9])
    for (const [w, d] of [[2.4, 0.95], [2.1, 0.9], [1.8, 0.9], [1.5, 0.8], [1.2, 0.75]]) {
      const list: { x: number; y: number; v: number }[] = [];
      for (let x = Math.min(...xs) + 0.5; x < Math.max(...xs); x += 0.1)
        for (let y = Math.min(...ys) + 0.5; y < Math.max(...ys); y += 0.1) {
          const off = (x - e.a.x) * e.n.x + (y - e.a.y) * e.n.y - D - d / 2;
          if (off < walk || off > walk + 0.35) continue;
          const t = (x - e.a.x) * e.u.x + (y - e.a.y) * e.u.y;
          list.push({ x, y, v: -Math.abs(t - mid) - Math.abs(off - walk) });
        }
      list.sort((a, b) => b.v - a.v);
      for (const p of list.slice(0, 60).filter((_, i) => i % 3 === 0)) {
        const r = { ...p, rotation: turn, width: w, depth: d };
        // its working side faces the run; walking space all round
        if (!f.fits(r, walk - 0.12)) continue;
        const o = f.put("island", r, { width: w, depth: d, height: TOP + 0.04 });
        if (!o) continue;
        Object.assign(o, { style: "design:kitchen", color: k.lower_finish.color, material: k.lower_finish.material });
        const n = { x: -front(o).x, y: -front(o).y };
        const seats = Math.max(1, Math.floor(w / 0.65));
        for (let i = 0; i < seats; i++) {
          const s = (i + 0.5 - seats / 2) * Math.min(0.62, w / seats);
          f.put("bar-stool", { x: o.x + e.u.x * s + n.x * (d / 2 + 0.12), y: o.y + e.u.y * s + n.y * (d / 2 + 0.12), rotation: turn }, { width: 0.4, depth: 0.42, height: 0.92 });
        }
        return;
      }
    }
}

/** What was asked for but found no place. */
export function missingUnits(k: KitchenDesign, placed: PlacedObject[]): string[] {
  const has = (item: string) => placed.some((o) => o.item === item);
  return [...(has("counter") || has("counter-l") ? [] : ["Worktop"]), ...(k.island && !has("island") ? ["Island"] : []), ...(k.tall && !has("tall-unit") ? ["Tall oven unit"] : []), ...(has("fridge") ? [] : ["Fridge"])];
}
