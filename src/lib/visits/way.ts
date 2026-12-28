// The way that was walked, made calm: from it the guided tour moves, and on it
// a visitor walks, so nobody ends up inside a wall. No 3D library here.
import type { P3, PartResult, Q4, Room } from "./types";

/** `shot`: pieces of film without a cut between them. */
export interface Step { shot: number; t: number; x: number; y: number; z: number; yaw: number; pitch: number }

/** Which way a camera looks: 0 is towards -z, turning left is positive. */
export function lookOf([x, y, z, w]: Q4): { yaw: number; pitch: number } {
  // the camera's -z in the house
  const fx = -2 * (x * z + w * y), fy = -2 * (y * z - w * x), fz = -(1 - 2 * (x * x + y * y));
  return { yaw: Math.atan2(-fx, -fz), pitch: Math.asin(Math.max(-1, Math.min(1, fy))) };
}
export const turnTo = (from: number, to: number) => { const d = (to - from) % (Math.PI * 2); return d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d; };
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;

export class Way {
  readonly steps: Step[];
  private near: { to: number; far: number }[][] | null = null;

  constructor(part: PartResult) {
    let raw: Step[] = [];
    for (const s of part.path) {
      const l = lookOf(s.q), last = raw[raw.length - 1];
      // nobody walks or turns this fast: the film was cut here
      const dt = last ? Math.max(0.2, s.t - last.t) : 1, far = last ? Math.hypot(s.p[0] - last.x, s.p[1] - last.y, s.p[2] - last.z) : 0, turn = last ? Math.abs(turnTo(last.yaw, l.yaw)) : 0;
      const cut = (far > 0.4 && far / dt > 1.6) || (turn > 0.6 && turn / dt > 2);
      raw.push({ shot: last ? last.shot + (cut ? 1 : 0) : 0, t: s.t, x: s.p[0], y: s.p[1], z: s.p[2], pitch: l.pitch, yaw: last ? last.yaw + turnTo(last.yaw, l.yaw) : l.yaw });
    }
    // a lonely picture between two cuts is no place to stand
    const long = (n: number) => { const s = raw.filter((r) => r.shot === n); return s[s.length - 1].t - s[0].t > 0.8; };
    const keep = raw.filter((r) => long(r.shot));
    if (keep.length > 8) raw = keep;
    // a hand shakes, a tour should not
    this.steps = raw.map((s, i) => {
      const o = { shot: s.shot, t: s.t, x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };
      let all = 0;
      for (let j = i; j >= 0 && raw[j].shot === s.shot && s.t - raw[j].t < 1.5; j--) all += add(o, raw[j], s.t);
      for (let j = i + 1; j < raw.length && raw[j].shot === s.shot && raw[j].t - s.t < 1.5; j++) all += add(o, raw[j], s.t);
      o.x /= all; o.y /= all; o.z /= all; o.yaw /= all; o.pitch /= all;
      return o;
    });
    function add(o: Step, r: Step, t: number) {
      const w = Math.exp(-(((r.t - t) / 0.55) ** 2));
      o.x += r.x * w; o.y += r.y * w; o.z += r.z * w; o.yaw += r.yaw * w; o.pitch += r.pitch * w;
      return w;
    }
  }
  get from() { return this.steps[0].t; }
  get to() { return this.steps[this.steps.length - 1].t; }

  /** Where the tour is at a second of the film. */
  at(t: number): Step {
    const s = this.steps;
    if (t <= s[0].t) return { ...s[0] };
    if (t >= s[s.length - 1].t) return { ...s[s.length - 1] };
    let a = 0, b = s.length - 1;
    while (b - a > 1) { const m = (a + b) >> 1; if (s[m].t <= t) a = m; else b = m; }
    const k = (t - s[a].t) / (s[b].t - s[a].t || 1);
    if (s[a].shot !== s[b].shot) return { ...s[k < 0.5 ? a : b], t };
    let p = s[Math.max(0, a - 1)], n = s[Math.min(s.length - 1, b + 1)];
    if (p.shot !== s[a].shot) p = s[a];
    if (n.shot !== s[b].shot) n = s[b];
    // smooth through every step
    const f = (q: "x" | "y" | "z" | "yaw" | "pitch") => {
      const p0 = p[q], p1 = s[a][q], p2 = s[b][q], p3 = n[q];
      return 0.5 * (2 * p1 + (p2 - p0) * k + (2 * p0 - 5 * p1 + 4 * p2 - p3) * k * k + (3 * p1 - p0 - 3 * p2 + p3) * k * k * k);
    };
    return { shot: s[a].shot, t, x: f("x"), y: f("y"), z: f("z"), yaw: f("yaw"), pitch: f("pitch") };
  }

  /** The nearest place on the way. `t` picks between two that are equally near. */
  nearest(x: number, z: number, y?: number, t?: number): { i: number; x: number; y: number; z: number; t: number; far: number } {
    const s = this.steps;
    let best = { i: 0, x: s[0].x, y: s[0].y, z: s[0].z, t: s[0].t, far: Infinity }, score = Infinity;
    for (let i = 0; i < s.length; i++) {
      const a = s[i], c1 = s[Math.min(i + 1, s.length - 1)], b = c1.shot === a.shot ? c1 : a, dx = b.x - a.x, dz = b.z - a.z, l = dx * dx + dz * dz;
      const k = l > 1e-9 ? Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l)) : 0;
      const px = a.x + dx * k, pz = a.z + dz * k, py = mix(a.y, b.y, k), far = Math.hypot(x - px, z - pz);
      // another floor right above is not near
      const c = far + (y === undefined ? 0 : Math.abs(y - py) * 2) + (t === undefined ? 0 : Math.min(0.05, Math.abs(a.t - t) * 0.001));
      if (c < score) { score = c; best = { i: k > 0.5 && b !== a ? i + 1 : i, x: px, y: py, z: pz, t: mix(a.t, b.t, k), far }; }
    }
    return best;
  }
  /** Which way along the film leads there, and seconds of film for each metre. */
  along(t: number, x: number, z: number, on: boolean): { way: 1 | -1; pace: number } {
    const a = this.at(t - 0.4), b = this.at(t + 0.4), same = a.shot === b.shot, dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz);
    // turning on the spot in the film: go on slowly in the order it was walked
    if (!same || l < 0.05) return { way: on ? 1 : -1, pace: 1.6 };
    const to = (dx * x + dz * z) / l;
    return { way: Math.abs(to) < 0.25 ? (on ? 1 : -1) : to > 0 ? 1 : -1, pace: Math.min(3, 0.8 / l) };
  }
  /** Keeps a place close to the way. `away`: how far (m) one may stand from it; beyond that the picture gets poor. */
  hold(x: number, z: number, y: number, t?: number, away = 0.55) {
    const n = this.nearest(x, z, y, t);
    if (n.far > away) { const k = away / n.far; return { ...n, px: n.x + (x - n.x) * k, pz: n.z + (z - n.z) * k }; }
    return { ...n, px: x, pz: z };
  }

  /** Steps from one place to another along the way, taking short cuts where the way crosses itself.
   *  Null: the film never went from there to here. */
  route(from: number, to: number): number[] | null {
    const s = this.steps;
    this.near ??= s.map((a, i) => {
      const e: { to: number; far: number }[] = [];
      for (let j = 0; j < s.length; j++) {
        if (j === i) continue;
        const far = Math.hypot(a.x - s[j].x, a.z - s[j].z) + Math.abs(a.y - s[j].y);
        if ((Math.abs(i - j) === 1 && a.shot === s[j].shot) || far < 0.45) e.push({ to: j, far: far + 0.02 });
      }
      return e;
    });
    const cost = new Float64Array(s.length).fill(Infinity), back = new Int32Array(s.length).fill(-1), done = new Uint8Array(s.length);
    cost[from] = 0;
    for (;;) {
      let u = -1;
      for (let i = 0; i < s.length; i++) if (!done[i] && cost[i] < Infinity && (u < 0 || cost[i] < cost[u])) u = i;
      if (u < 0 || u === to) break;
      done[u] = 1;
      for (const e of this.near[u]) if (cost[u] + e.far < cost[e.to]) { cost[e.to] = cost[u] + e.far; back[e.to] = u; }
    }
    if (cost[to] === Infinity) return null;
    const r = [to];
    while (r[r.length - 1] !== from) r.push(back[r[r.length - 1]]);
    return r.reverse();
  }

  /** How far the look is from anything the film showed around here, in radians. */
  unseen(x: number, z: number, yaw: number): number {
    let best = Math.PI;
    for (const s of this.steps) if (Math.hypot(s.x - x, s.z - z) < 1.6) best = Math.min(best, Math.abs(turnTo(s.yaw, yaw)));
    return best;
  }
  bounds() {
    const s = this.steps, xs = s.map((a) => a.x), zs = s.map((a) => a.z);
    return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
  }
}

/** The room of a second of the film. */
export function roomAt(rooms: Room[], scan: string, part: number, t: number): Room | null {
  let best: Room | null = null, far = 8;
  for (const r of rooms) {
    if (r.scan !== scan || r.part !== part) continue;
    const d = t < r.from ? r.from - t : t > r.to ? t - r.to : 0;
    // the way from one room to the next belongs to the one just left
    if (d < far || (d === far && best && r.from > best.from)) { far = d; best = r; }
  }
  return best;
}
export const dist = (a: P3, b: P3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export const steady = (k: number) => (k < 0 ? 0 : k > 1 ? 1 : k * k * (3 - 2 * k));
