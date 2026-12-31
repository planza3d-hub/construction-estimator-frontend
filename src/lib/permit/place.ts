// Working with the plot on the screen: corners from typed lengths, free places
// for tanks and gates, what moves together with the house.
import { boxOf, dist, inRing, inShapes, mid } from "./geo";
import { MARKS, markSize, type Facts, type Mark, type MarkKind, type P2, type Plot, type Setup } from "./types";

const cm = (v: number) => Math.round(v * 100) / 100;

export const rect = (w: number, d: number): Plot => ({ shape: "rect", sizes: [w, d], corners: [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: d }, { x: 0, y: d }], sides: [0, 1, 2, 3] });

/** The same as `permit::setup::four`: sides and the diagonal from front left to back right. */
export function four([front, right, back, left, diagonal]: number[]): Plot | null {
  const third = (a: number, b: number, c: number): P2 | null => {
    const x = (a * a - b * b + c * c) / (2 * c);
    const h = a * a - x * x;
    return a > 0 && b > 0 && c > 0 && h > 1e-6 ? [x, Math.sqrt(h)] : null;
  };
  const c = third(diagonal, right, front);
  const e = third(left, back, diagonal);
  if (!c || !e) return null;
  const d: P2 = [c[0] / diagonal, c[1] / diagonal];
  const at = (x: number, y: number) => ({ x: Math.round(x * 1e4) / 1e4, y: Math.round(y * 1e4) / 1e4 });
  return { shape: "four", sizes: [front, right, back, left, diagonal], corners: [at(0, 0), at(front, 0), at(...c), at(d[0] * e[0] - d[1] * e[1], d[1] * e[0] + d[0] * e[1])], sides: [0, 1, 2, 3] };
}

/** Marks as they show: the user's own, or those the app put in. */
export const marksOf = (f: Facts, s: Setup): Mark[] => (s.marks.length ? s.marks : f.marks);

/** Inside the walls of the ground floor: it goes where the house goes. */
export const insideHouse = (f: Facts, m: Mark) => inShapes([m.x, m.y], f.ground);

/** The same place inside the house after it was moved and turned, `n` quarters against the clock. */
export function along(m: Mark, a: Facts, b: Facts, n: number): Mark {
  let [x, y] = [m.x - a.at[0], m.y - a.at[1]];
  let [w, h] = a.size;
  for (let i = 0; i < n % 4; i++) [x, y, w, h] = [h - y, x, h, w];
  return { ...m, x: cm(b.at[0] + x), y: cm(b.at[1] + y), turn: (m.turn + n) % 4 };
}

/** The whole box of a mark lies on the plot, clear of the house and of the others. */
function clear(f: Facts, others: Mark[], m: Mark, room = 0.1) {
  const [w, d] = markSize(m);
  const [x0, y0, x1, y1] = [m.x - w / 2 - room, m.y - d / 2 - room, m.x + w / 2 + room, m.y + d / 2 + room];
  const n = 4;
  for (let i = 0; i <= n; i++)
    for (let j = 0; j <= n; j++) {
      const p: P2 = [x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * j) / n];
      if (!inRing(p, f.plot.corners) || inShapes(p, f.ground)) return false;
    }
  return others.every((o) => {
    const [a, b] = markSize(o);
    return o.x + a / 2 <= x0 || o.x - a / 2 >= x1 || o.y + b / 2 <= y0 || o.y - b / 2 >= y1;
  });
}

/** Away from the house where the rule asks for it. */
const houseGap = (f: Facts, m: Mark) => Math.min(...f.ground.flatMap((q) => q[0].map((a, i) => toLine([m.x, m.y], a, q[0][(i + 1) % q[0].length]))));
export function toLine(p: P2, a: P2, b: P2) {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return dist(p, [a[0] + dx * t, a[1] + dy * t]);
}

let last = 0;
const newId = (kind: string) => `${kind}-${Date.now().toString(36)}${(last++).toString(36)}`;

/** A free place for something new. Null: there is none. */
export function placeFor(f: Facts, s: Setup, kind: MarkKind, others: Mark[]): Mark {
  const make = (x: number, y: number, turn: number): Mark => ({ id: newId(kind), kind, x: cm(x), y: cm(y), turn, width: null, depth: null });
  const b = boxOf([f.plot.corners]);
  if (kind === "gate" || kind === "wicket") {
    // in the wall at the road, in front of a car if there is one
    const roads = s.roads.filter((r) => r.width > 0).map((r) => r.side);
    const e = f.plot.edges.filter((x) => (roads.length ? roads : [0]).includes(x.side)).sort((p, q) => p.side - q.side)[0] ?? f.plot.edges[0];
    const flat = Math.abs(e.b[0] - e.a[0]) >= Math.abs(e.b[1] - e.a[1]);
    const car = others.find((m) => m.kind === "car");
    const gate = others.find((m) => m.kind === "gate");
    const w = MARKS[kind].w;
    let t = 0.5;
    if (kind === "gate" && car) t = flat ? (car.x - e.a[0]) / (e.b[0] - e.a[0]) : (car.y - e.a[1]) / (e.b[1] - e.a[1]);
    if (kind === "wicket" && gate) {
      const g = dist([gate.x, gate.y], e.a) / e.length;
      t = g + ((g < 0.5 ? 1 : -1) * (MARKS.gate.w / 2 + w / 2 + 0.5)) / e.length;
    }
    const edge = (w / 2 + 0.2) / e.length;
    t = Math.max(edge, Math.min(1 - edge, Number.isFinite(t) ? t : 0.5));
    return make(e.a[0] + (e.b[0] - e.a[0]) * t, e.a[1] + (e.b[1] - e.a[1]) * t, flat ? 0 : 1);
  }
  const front = ["sump", "meter", "car", "two-wheeler", "rwh", "waste", "transformer", "pole", "chamber"].includes(kind);
  let best: { m: Mark; score: number } | null = null;
  const step = Math.max(0.25, Math.max(b.x1 - b.x0, b.y1 - b.y0) / 90);
  for (const turn of [0, 1])
    for (let x = b.x0; x <= b.x1; x += step)
      for (let y = b.y0; y <= b.y1; y += step) {
        const m = make(x, y, turn);
        if (!clear(f, others, m)) continue;
        let score = front ? y - b.y0 : b.y1 - y;
        if (kind === "soak") {
          score -= Math.min(houseGap(f, m), 6) * 20;
          const well = others.find((o) => o.kind === "borewell");
          if (well) score -= Math.min(dist([well.x, well.y], [x, y]), 18) * 20;
        }
        if (kind === "borewell") {
          const pit = others.find((o) => o.kind === "soak");
          if (pit) score -= Math.min(dist([pit.x, pit.y], [x, y]), 18) * 20;
        }
        // along the edge, not in the middle of the way
        score += Math.min(...f.plot.edges.map((e) => toLine([x, y], e.a, e.b))) * 0.6;
        if (!best || score < best.score) best = { m, score };
      }
  const c = mid([b.x0, b.y0], [b.x1, b.y0]);
  return best?.m ?? make(c[0], c[1] + 1, 0);
}

/** What nearly every site plan shows and is still missing. */
export function usual(f: Facts, s: Setup): Mark[] {
  const kinds: MarkKind[] = ["gate", "wicket", "sump", "rwh", "meter", "chamber"];
  if (s.drain === "septic") kinds.push("septic", "soak");
  if (s.water === "borewell" || s.water === "both") kinds.push("borewell");
  const out = [...marksOf(f, s)];
  for (const k of kinds) if (!out.some((m) => m.kind === k)) out.push(placeFor(f, s, k, out));
  return out;
}

/** Clear distance of the box of a mark to each side of the plot. */
export function gaps(f: Facts, m: Mark): { side: number; gap: number }[] {
  const [w, d] = markSize(m);
  const pts: P2[] = [[m.x - w / 2, m.y - d / 2], [m.x + w / 2, m.y - d / 2], [m.x + w / 2, m.y + d / 2], [m.x - w / 2, m.y + d / 2]];
  return [0, 1, 2, 3].flatMap((side) => {
    const mine = f.plot.edges.filter((e) => e.side === side);
    return mine.length ? [{ side, gap: Math.min(...mine.flatMap((e) => pts.map((p) => toLine(p, e.a, e.b)))) }] : [];
  });
}

export { cm };
