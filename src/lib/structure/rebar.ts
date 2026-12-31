// Where each bar lies in the building, for the 3D view. World metres, z up.
// Follows the same cover, zones and lengths as the bar bending schedule.
import { cut, ld } from "./read";
import type { Beam, Column, Design, Footing, Ledge, Slab, Stair } from "./types";

export type V = [number, number, number];
export interface Bar3 {
  pts: V[];
  dia: number;
  tie?: boolean;
}

/** Bars around the edge of a column, mm from its middle. */
export function cageAt(bx: number, by: number, edge: number, c: { nx: number; ny: number; corner: number; side: number }): { x: number; y: number; dia: number }[] {
  const out: { x: number; y: number; dia: number }[] = [];
  const [w, h] = [bx / 2 - edge, by / 2 - edge];
  for (let i = 0; i < c.nx; i++) for (const y of [-h, h]) out.push({ x: -w + (2 * w * i) / (c.nx - 1), y, dia: i === 0 || i === c.nx - 1 ? c.corner : c.side });
  for (let i = 1; i < c.ny - 1; i++) for (const x of [-w, w]) out.push({ x, y: -h + (2 * h * i) / (c.ny - 1), dia: c.side });
  return out;
}

export const covers = (d: Design) => ({ beam: Math.max(d.basis.cover, 25), slab: Math.max(d.basis.cover, 20), column: Math.max(d.basis.cover, 40), footing: Math.max(d.basis.cover, 50) });

/** Heights of links or ties: close at both ends, wider in the middle. */
export function places(from: number, to: number, end: number, length: number, middle: number): number[] {
  const out: number[] = [];
  const [e, m] = [end / 1000, middle / 1000];
  const zone = length > 0 ? Math.min(length, (to - from) / 2) : 0;
  let z = from + 0.05;
  while (z < to - 0.04 && out.length < 400) {
    out.push(z);
    z += z - from < zone || to - z < zone + m * 0.5 ? e : m;
  }
  return out;
}

export function columnBars(d: Design, c: Column, floor: number): Bar3[] {
  const s = c.storeys.find((x) => x.floor === floor);
  if (!s) return [];
  const cover = covers(d).column;
  const g = s.design;
  const last = floor === c.top;
  const f = d.footings[c.footing];
  // ductile frames lap their bars in the middle of the storey (IS 13920 cl. 7.3.2)
  const lap = ld(d.basis.fck_column, d.basis.fy, g.cage.corner) / 1000;
  const next = c.storeys.find((x) => x.floor === floor + 1);
  const mid = (q: { from: number; to: number }) => (q.from + q.to) / 2;
  const low = floor === 0 && f ? s.from - f.design.depth / 1000 + 0.08 : d.basis.ductile ? mid(s) - lap / 2 : s.from;
  const out: Bar3[] = cageAt(c.bx, c.by, cover + g.ties.dia + g.cage.corner / 2, g.cage).map((b) => {
    const [x, y] = [c.at[0] + b.x / 1000, c.at[1] + b.y / 1000];
    const pts: V[] = [];
    if (floor === 0) pts.push([x + Math.sign(b.x || 1) * 0.3, y, low]);
    pts.push([x, y, low]);
    if (last) {
      pts.push([x, y, s.to - 0.04]);
      const into = Math.max(ld(d.basis.fck_column, d.basis.fy, b.dia) - 400, 300) / 1000;
      const inX = Math.abs(b.x / c.bx) > Math.abs(b.y / c.by);
      pts.push(inX ? [x - Math.sign(b.x) * Math.min(into, c.bx / 1000 - 0.1), y, s.to - 0.04] : [x, y - Math.sign(b.y || 1) * Math.min(into, c.by / 1000 - 0.1), s.to - 0.04]);
    } else pts.push([x, y, d.basis.ductile && next ? mid(next) + lap / 2 : s.to + lap]);
    return { pts, dia: b.dia };
  });
  const [w, h] = [c.bx / 2000 - cover / 1000, c.by / 2000 - cover / 1000];
  for (const z of places(s.from, s.to, g.ties.end, g.ties.length, g.ties.middle))
    out.push({ pts: [[c.at[0] - w, c.at[1] - h, z], [c.at[0] + w, c.at[1] - h, z], [c.at[0] + w, c.at[1] + h, z], [c.at[0] - w, c.at[1] + h, z], [c.at[0] - w, c.at[1] - h, z]], dia: g.ties.dia, tie: true });
  return out;
}

/** Bars side by side, mm across the beam from its middle. */
export function across(width: number, cover: number, n: number, dia: number): number[] {
  const w = width / 2 - cover - 8 - dia / 2;
  return n === 1 ? [0] : Array.from({ length: n }, (_, i) => -w + (2 * w * i) / (n - 1));
}

export function beamBars(d: Design, b: Beam): Bar3[] {
  const cover = covers(d).beam;
  const top = d.floors[b.floor].level;
  const L = b.length;
  const [ux, uy] = [(b.b[0] - b.a[0]) / L, (b.b[1] - b.a[1]) / L];
  const at = (s: number, off: number, z: number): V => [b.a[0] + ux * s - (uy * off) / 1000, b.a[1] + uy * s + (ux * off) / 1000, z];
  const zt = top - (cover + 8 + 8) / 1000;
  const zb = top - (b.depth - cover - 8 - 8) / 1000;
  const g = b.design;
  const out: Bar3[] = [];
  const half = (L - b.clear) / 2;
  const row = (n: number, dia: number, z: number, from: number, to: number, bend?: [boolean, boolean]) => {
    for (const o of across(b.width, cover, n, dia)) {
      const pts: V[] = [at(from, o, z), at(to, o, z)];
      const drop = Math.min(0.75 * (b.depth / 1000), 0.3) * (z === zt ? -1 : 1);
      if (bend?.[0]) pts.unshift(at(from, o, z + drop));
      if (bend?.[1]) pts.push(at(to, o, z + drop));
      out.push({ pts, dia });
    }
  };
  const ends: [boolean, boolean] = [b.span === 0, !d.beams.some((q) => q.floor === b.floor && q.line === b.line && q.span === b.span + 1)];
  row(g.top.n, g.top.dia, zt, ends[0] ? 0.05 : 0, ends[1] ? L - 0.05 : L, ends);
  row(g.bottom.n, g.bottom.dia, zb, 0.05, L - 0.05, ends);
  const second = 0.032;
  if (g.left) row(g.left.n, g.left.dia, zt - second, 0.05, half + cut(b.clear));
  if (g.right) row(g.right.n, g.right.dia, zt - second, L - half - cut(b.clear), L - 0.05);
  if (g.middle) row(g.middle.n, g.middle.dia, zb + second, half + 0.1 * b.clear, L - half - 0.1 * b.clear);
  const w = b.width / 2 - cover;
  for (const s of places(half, L - half, g.links.end, g.links.length, g.links.middle)) {
    const [t, u] = [top - cover / 1000, top - (b.depth - cover) / 1000];
    out.push({ pts: [at(s, -w, t), at(s, w, t), at(s, w, u), at(s, -w, u), at(s, -w, t)], dia: g.links.dia, tie: true });
  }
  return out;
}

function mat(x0: number, x1: number, y0: number, y1: number, z: number, alongX: boolean, m: { dia: number; spacing: number }, up = 0): Bar3[] {
  const out: Bar3[] = [];
  const [from, to] = alongX ? [y0, y1] : [x0, x1];
  const n = Math.min(Math.ceil(((to - from) * 1000) / m.spacing), 200);
  for (let i = 0; i <= n; i++) {
    const s = from + ((to - from) * i) / Math.max(n, 1);
    const a: V = alongX ? [x0, s, z] : [s, y0, z];
    const b: V = alongX ? [x1, s, z] : [s, y1, z];
    out.push({ pts: up ? [[a[0], a[1], z + up], a, b, [b[0], b[1], z + up]] : [a, b], dia: m.dia });
  }
  return out;
}

export function footingBottom(d: Design, f: Footing): number {
  const c = d.columns.find((x) => x.id === f.columns[0]);
  return (c?.storeys[0]?.from ?? 0) - f.design.depth / 1000;
}

export function footingBars(d: Design, f: Footing): Bar3[] {
  const c = covers(d).footing / 1000;
  const g = f.design;
  const z = footingBottom(d, f);
  const [x0, x1, y0, y1] = [g.x + c, g.x + g.lx - c, g.y + c, g.y + g.ly - c];
  const up = Math.min(g.depth / 1000 - 2 * c, 0.2);
  const top = z + g.depth / 1000 - c;
  return [...mat(x0, x1, y0, y1, z + c, true, g.bottom_x, up), ...mat(x0, x1, y0, y1, z + c + 0.014, false, g.bottom_y, up), ...(g.top_x ? mat(x0, x1, y0, y1, top, true, g.top_x, -up) : []), ...(g.top_y ? mat(x0, x1, y0, y1, top - 0.014, false, g.top_y, -up) : [])];
}

export function slabBars(d: Design, s: Slab): Bar3[] {
  const g = s.design;
  if (!g) return [];
  const xs = s.polygon.map((p) => p[0]);
  const ys = s.polygon.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const c = covers(d).slab / 1000;
  const top = d.floors[s.floor].level;
  const low = top - g.thickness / 1000 + c;
  const out = [...mat(x0, x1, y0, y1, low, g.short_x, g.short_bottom), ...mat(x0, x1, y0, y1, low + 0.01, !g.short_x, g.long_bottom)];
  const r = 0.3 * Math.min(x1 - x0, y1 - y0);
  const over = (m: { dia: number; spacing: number } | null, alongX: boolean) => {
    if (!m) return;
    if (alongX) out.push(...mat(x0, x0 + r, y0, y1, top - c, true, m), ...mat(x1 - r, x1, y0, y1, top - c, true, m));
    else out.push(...mat(x0, x1, y0, y0 + r, top - c, false, m), ...mat(x0, x1, y1 - r, y1, top - c, false, m));
  };
  over(g.short_top, g.short_x);
  over(g.long_top, !g.short_x);
  // bars end where the slab ends
  return s.irregular ? out.filter((b) => b.pts.every((p) => near(p, s.polygon))) : out;
}

function near(p: V, poly: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [a, b] = [poly[i], poly[j]];
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / l / l));
    if (Math.hypot(p[0] - a[0] - t * (b[0] - a[0]), p[1] - a[1] - t * (b[1] - a[1])) < 0.03) return true;
  }
  return inside;
}

export function ledgeBars(d: Design, l: Ledge): Bar3[] {
  const xs = l.polygon.map((p) => p[0]);
  const ys = l.polygon.map((p) => p[1]);
  const b = l.design.back;
  const alongX = Math.abs(l.out[0]) > 0.5;
  const [x0, x1] = [Math.min(...xs) - (alongX && l.out[0] > 0 ? b : 0), Math.max(...xs) + (alongX && l.out[0] < 0 ? b : 0)];
  const [y0, y1] = [Math.min(...ys) - (!alongX && l.out[1] > 0 ? b : 0), Math.max(...ys) + (!alongX && l.out[1] < 0 ? b : 0)];
  return mat(x0, x1, y0, y1, d.floors[l.floor].level - covers(d).slab / 1000, alongX, l.design.top);
}

/** The two flights and the landing as sloping plates: corners in order. */
export function flights(d: Design, s: Stair): { steps: V[][]; landing: V[] } {
  const z0 = d.floors[s.storey - 1].level;
  const long = s.h >= s.w; // flights run along Y
  const [L, W] = long ? [s.h, s.w] : [s.w, s.h];
  const at = (a: number, b: number, z: number): V => (long ? [s.x + b, s.y + a, z] : [s.x + a, s.y + b, z]);
  const start = Math.max(L - s.landing - s.going, 0);
  const mid = z0 + s.rise / 2;
  const flight = (b0: number, up: boolean): V[] => (up ? [at(start, b0, z0), at(start, b0 + s.width, z0), at(start + s.going, b0 + s.width, mid), at(start + s.going, b0, mid)] : [at(start, b0, z0 + s.rise), at(start, b0 + s.width, z0 + s.rise), at(start + s.going, b0 + s.width, mid), at(start + s.going, b0, mid)]);
  return { steps: [flight(0, true), flight(W - s.width, false)], landing: [at(start + s.going, 0, mid), at(start + s.going, W, mid), at(L, W, mid), at(L, 0, mid)] };
}

export function stairBars(d: Design, s: Stair): Bar3[] {
  const f = flights(d, s);
  const out: Bar3[] = [];
  const c = s.waist / 1000 - 0.03;
  for (const [a, b, e, g] of f.steps) {
    // flight and landing have bars of their own that cross where the soffit turns
    const n = Math.ceil((s.width * 1000) / s.main.spacing);
    const hold = ld(d.basis.fck_beam, d.basis.fy, s.main.dia) / 1000;
    for (let i = 0; i <= n; i++) {
      const t = 0.03 + (0.94 * i) / n;
      const mix = (p: V, q: V, down: number): V => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] - down];
      const lo = mix(a, b, c);
      const hi = mix(g, e, c);
      const l = Math.hypot(hi[0] - lo[0], hi[1] - lo[1]) || 1;
      const [ux, uy, uz] = [(hi[0] - lo[0]) / l, (hi[1] - lo[1]) / l, (hi[2] - lo[2]) / l];
      const go = (p: V, along: number, z: number): V => [p[0] + ux * along, p[1] + uy * along, z];
      const rise = (c - 0.03) / uz; // from the soffit to the top of the landing
      out.push({ pts: [lo, hi, go(hi, rise, hi[2] + c - 0.03), go(hi, rise + hold * 0.6, hi[2] + c - 0.03)], dia: s.main.dia });
      out.push({ pts: [go(hi, -hold * 0.6, hi[2] + 0.03 - hold * 0.6 * uz), go(hi, 0, hi[2] + 0.03), go(hi, s.landing, hi[2] + 0.03)], dia: s.main.dia });
    }
    const m = Math.ceil((s.going * 1000) / s.distribution.spacing);
    for (let i = 0; i <= m; i++) {
      const t = i / m;
      const mix = (p: V, q: V): V => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t - c + 0.012];
      out.push({ pts: [mix(a, g), mix(b, e)], dia: s.distribution.dia });
    }
  }
  return out;
}
