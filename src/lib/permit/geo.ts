import type { P2, Ring, Shape } from "./types";

export const ringArea = (r: Ring) => r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
export const shapesArea = (s: Shape[]) => s.reduce((t, q) => t + Math.abs(ringArea(q[0])) - q.slice(1).reduce((h, r) => h + Math.abs(ringArea(r)), 0), 0);
export const mid = (a: P2, b: P2): P2 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
export const dist = (a: P2, b: P2) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const add = (a: P2, d: P2, k = 1): P2 => [a[0] + d[0] * k, a[1] + d[1] * k];

export function boxOf(rings: Ring[]) {
  const xs = rings.flat().map((p) => p[0]);
  const ys = rings.flat().map((p) => p[1]);
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
}

export function inRing(p: P2, r: Ring) {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > p[1] !== r[j][1] > p[1] && p[0] < ((r[j][0] - r[i][0]) * (p[1] - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c;
  return c;
}
export const inShapes = (p: P2, s: Shape[]) => s.some((q) => inRing(p, q[0]) && !q.slice(1).some((h) => inRing(p, h)));

/** Where a line x = at (or y = at) runs inside the shapes: from, to. */
export function cuts(s: Shape[], alongY: boolean, at: number): P2[] {
  const k = alongY ? 0 : 1;
  const hits: number[] = [];
  // a hair beside the line: never exactly on an edge
  const c = at + 1.3e-5;
  for (const q of s)
    for (const r of q)
      r.forEach((a, i) => {
        const b = r[(i + 1) % r.length];
        if (a[k] > c !== b[k] > c) hits.push(a[1 - k] + ((b[1 - k] - a[1 - k]) * (c - a[k])) / (b[k] - a[k]));
      });
  hits.sort((a, b) => a - b);
  const out: P2[] = [];
  for (let i = 0; i + 1 < hits.length; i += 2) {
    const last = out[out.length - 1];
    if (last && hits[i] - last[1] < 0.002) last[1] = hits[i + 1];
    else if (hits[i + 1] - hits[i] > 0.002) out.push([hits[i], hits[i + 1]]);
  }
  return out;
}

export const minus = (a: P2[], b: P2[]): P2[] => b.reduce<P2[]>((l, h) => l.flatMap((q): P2[] => (h[1] <= q[0] || h[0] >= q[1] ? [q] : ([[q[0], h[0]], [h[1], q[1]]] as P2[]).filter((x) => x[1] - x[0] > 0.002))), a);

/** An outline with right angles, taken apart into rectangles; null when it has slanting sides. */
export function rectangles(s: Shape[]): { x: number; y: number; w: number; h: number }[] | null {
  const square = s.every((q) => q.every((r) => r.every((a, i) => { const b = r[(i + 1) % r.length]; return Math.abs(a[0] - b[0]) < 0.004 || Math.abs(a[1] - b[1]) < 0.004; })));
  if (!square) return null;
  const ys = [...new Set(s.flat(2).map((p) => Math.round(p[1] * 1000) / 1000))].sort((a, b) => a - b).filter((v, i, l) => i === 0 || v - l[i - 1] > 0.004);
  const open: { x: number; y: number; w: number; h: number }[] = [];
  const done: typeof open = [];
  for (let i = 0; i + 1 < ys.length; i++) {
    const row = cuts(s, false, (ys[i] + ys[i + 1]) / 2);
    const next: typeof open = [];
    for (const [a, b] of row) {
      const k = open.findIndex((r) => Math.abs(r.x - a) < 0.004 && Math.abs(r.x + r.w - b) < 0.004);
      if (k >= 0) {
        const r = open.splice(k, 1)[0];
        next.push({ ...r, h: ys[i + 1] - r.y });
      } else next.push({ x: a, y: ys[i], w: b - a, h: ys[i + 1] - ys[i] });
    }
    done.push(...open.splice(0));
    open.push(...next);
  }
  return [...done, ...open].sort((a, b) => b.w * b.h - a.w * a.h);
}
