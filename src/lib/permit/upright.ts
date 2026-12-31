// Elevations and sections.
import { boxOf, cuts, inShapes, minus } from "./geo";
import { Pen, view, type Layer, type Style, type View } from "./pen";
import { planScale, roomName, stairFrame, type CutLine } from "./plans";
import { num, type Facts, type P2, type Ring, type Setup, type Shape } from "./types";

// ---------------------------------------------------------------- elevations

/** A face as seen from the front: u to the right, z up, v = distance from the eye. */
interface Face {
  u0: number;
  u1: number;
  z0: number;
  z1: number;
  v: number;
  what: "wall" | "slab" | "rail" | "shade" | "plinth" | "roof";
}

const LOOK = [
  { name: "Front", u: (p: P2) => p[0], v: (p: P2) => p[1] },
  { name: "Right side", u: (p: P2) => p[1], v: (p: P2) => -p[0] },
  { name: "Back", u: (p: P2) => -p[0], v: (p: P2) => -p[1] },
  { name: "Left side", u: (p: P2) => -p[1], v: (p: P2) => p[0] },
];

function facesOf(s: Shape[] | Ring[], look: (typeof LOOK)[number], z0: number, z1: number, what: Face["what"], out: Face[]) {
  const rings = (s as Shape[]).flatMap((q) => (Array.isArray(q[0]?.[0]) ? (q as Ring[]) : [q as unknown as Ring]));
  for (const r of rings)
    r.forEach((a, i) => {
      const b = r[(i + 1) % r.length];
      const [ua, ub] = [look.u(a), look.u(b)];
      // the outside of an anticlockwise ring looks this way when it runs to the right
      if (ub - ua > 0.004) out.push({ u0: ua, u1: ub, z0, z1, v: (look.v(a) + look.v(b)) / 2, what });
    });
}

/** Low edges of roofs that lie on the outline of the building: there stands a parapet. */
function parapets(f: Facts, k: number): Ring[] {
  const fl = f.floors[k];
  const next = f.floors[k + 1];
  return fl.roof.flatMap((q) => q).filter(() => true).map((r) => r).filter((r) => r.length > 2 && (!next || !next.low.some((w) => inShapes(w.polygon[0], fl.roof))));
}

export function elevation(f: Facts, s: Setup, side: number): View {
  const den = planScale(f, s);
  const p = new Pen(1000 / den);
  const look = LOOK[side];
  const h = f.heights;
  const faces: Face[] = [];
  const up = f.floors.map((x, k) => ({ x, k })).filter(({ x }) => x.storeys.some((t) => t.number >= 0));
  up.forEach(({ x, k }, i) => {
    for (const t of x.storeys.filter((t) => t.number >= 0)) {
      facesOf(x.body, look, t.z, t.z + t.height, "wall", faces);
      if (t.number > 0) facesOf(x.covered, look, t.z - h.slab, t.z, "slab", faces);
      for (const w of x.low) facesOf([w.polygon], look, t.z, t.z + w.height, "rail", faces);
    }
    if (i === 0) facesOf(x.covered, look, 0, x.storeys[0].z, "plinth", faces);
    const top = x.storeys[x.storeys.length - 1];
    const z = top.z + top.height;
    // the roof slab and its parapet
    facesOf(x.roof, look, z - h.slab, z, "roof", faces);
    if (x.roof.length) for (const r of parapets(f, k)) facesOf([r], look, z, z + h.parapet, "rail", faces);
  });
  if (f.mumty && h.mumty) facesOf([f.mumty], look, h.roof, h.roof + h.mumty, "wall", faces);
  const holes = up.flatMap(({ x }) =>
    x.storeys.filter((t) => t.number >= 0).flatMap((t) =>
      x.openings
        .filter((o) => Math.abs(look.v(o.a) - look.v(o.b)) < 0.02 * o.width + 0.01)
        .map((o) => {
          const v = Math.min(look.v(o.a), look.v(o.b)) - o.thickness / 2;
          const [u0, u1] = [Math.min(look.u(o.a), look.u(o.b)), Math.max(look.u(o.a), look.u(o.b))];
          return { o, v, u0, u1, z0: t.z + o.sill, z1: t.z + o.sill + o.height };
        }),
    ),
  );
  if (h.shade > 0) for (const q of holes) if (q.o.outside && (q.o.kind === "window" || q.o.kind === "ventilator") && (q.o.rooms[0] === null || q.o.rooms[1] === null)) faces.push({ u0: q.u0 - 0.15, u1: q.u1 + 0.15, z0: q.z1 + 0.02, z1: q.z1 + 0.1, v: q.v - h.shade, what: "shade" });

  // which face one sees in every cell of a grid through all edges
  const uniq = (v: number[]) => [...new Set(v.map((x) => Math.round(x * 1000) / 1000))].sort((a, b) => a - b);
  const us = uniq(faces.flatMap((q) => [q.u0, q.u1]));
  const zs = uniq(faces.flatMap((q) => [q.z0, q.z1]));
  const seen = (u: number, z: number) => {
    let best: Face | null = null;
    for (const q of faces) if (u > q.u0 && u < q.u1 && z > q.z0 && z < q.z1 && (!best || q.v < best.v - 1e-6)) best = q;
    return best;
  };
  const cell = us.slice(0, -1).map((u, i) => zs.slice(0, -1).map((z, j) => seen((u + us[i + 1]) / 2, (z + zs[j + 1]) / 2)));
  const TONE: Record<Face["what"], string> = { wall: "#ffffff", slab: "#dfe2e4", rail: "#f4f5f4", shade: "#dfe2e4", plinth: "#e7e4de", roof: "#dfe2e4" };
  // fills, joined along u
  for (let j = 0; j < zs.length - 1; j++)
    for (let i = 0; i < us.length - 1; ) {
      const c = cell[i][j];
      let e = i + 1;
      while (e < us.length - 1 && cell[e][j]?.what === c?.what) e++;
      if (c && c.what !== "wall") p.rect("P-FILL", us[i], zs[j], us[e] - us[i], zs[j + 1] - zs[j], { w: 0, fill: TONE[c.what] });
      i = e;
    }
  // openings: only what no nearer face covers
  const clear = (u: number, z: number, v: number) => {
    const c = seen(u, z);
    return !c || c.v > v - 0.12;
  };
  const line = (a: P2, b: P2, v: number, layer: Layer, o: Style) => {
    const flat = Math.abs(a[1] - b[1]) < 1e-9;
    const [lo, hi] = flat ? [Math.min(a[0], b[0]), Math.max(a[0], b[0])] : [Math.min(a[1], b[1]), Math.max(a[1], b[1])];
    const stops = [lo, ...(flat ? us : zs).filter((x) => x > lo + 1e-4 && x < hi - 1e-4), hi];
    let from: number | null = null;
    for (let i = 0; i + 1 < stops.length; i++) {
      const m = (stops[i] + stops[i + 1]) / 2;
      const ok = flat ? clear(m, a[1], v) : clear(a[0], m, v);
      if (ok && from === null) from = stops[i];
      if ((!ok || i + 2 === stops.length) && from !== null) {
        const to = ok ? stops[i + 1] : stops[i];
        p.line(layer, flat ? [from, a[1]] : [a[0], from], flat ? [to, a[1]] : [a[0], to], o);
        from = null;
      }
    }
  };
  for (const q of holes) {
    const { u0, u1, z0, z1, v } = q;
    const e = 0.004;
    if (![[u0 + e, z0 + e], [u1 - e, z0 + e], [u0 + e, z1 - e], [u1 - e, z1 - e], [(u0 + u1) / 2, (z0 + z1) / 2]].some(([u, z]) => clear(u, z, v))) continue;
    const glass = q.o.kind === "window" || q.o.kind === "ventilator" || q.o.kind === "sliding_door";
    const L: Layer = q.o.kind === "door" ? "A-DOOR" : "A-WINDOW";
    // fill the free cells
    const cu = [u0, ...us.filter((x) => x > u0 && x < u1), u1];
    const cz = [z0, ...zs.filter((x) => x > z0 && x < z1), z1];
    for (let i = 0; i + 1 < cu.length; i++) for (let j = 0; j + 1 < cz.length; j++) if (clear((cu[i] + cu[i + 1]) / 2, (cz[j] + cz[j + 1]) / 2, v)) p.rect("P-FILL", cu[i], cz[j], cu[i + 1] - cu[i], cz[j + 1] - cz[j], { w: 0, fill: glass ? "#dbe8f1" : q.o.kind === "door" ? "#ece5da" : "#d5d8da" });
    const box: [P2, P2][] = [[[u0, z0], [u1, z0]], [[u1, z0], [u1, z1]], [[u0, z1], [u1, z1]], [[u0, z0], [u0, z1]]];
    box.forEach(([a, b]) => line(a, b, v, L, { w: 0.3 }));
    if (q.o.kind === "opening") continue;
    const t = 0.05;
    ([[[u0 + t, z0 + t], [u1 - t, z0 + t]], [[u1 - t, z0 + t], [u1 - t, z1 - t]], [[u0 + t, z1 - t], [u1 - t, z1 - t]], [[u0 + t, z0 + t], [u0 + t, z1 - t]]] as [P2, P2][]).forEach(([a, b]) => line(a, b, v, L, { w: 0.13 }));
    if (glass && q.o.kind !== "ventilator") {
      const n = Math.max(2, Math.round((u1 - u0) / 0.6));
      for (let i = 1; i < n; i++) line([u0 + ((u1 - u0) * i) / n, z0 + t], [u0 + ((u1 - u0) * i) / n, z1 - t], v, L, { w: 0.13 });
    }
  }
  // edges between cells of different faces
  const differ = (a: Face | null, b: Face | null) => a !== b && (!a || !b || Math.abs(a.v - b.v) > 0.015 || a.what !== b.what);
  const strong = (a: Face | null, b: Face | null) => (!a || !b ? 0.5 : Math.abs(a.v - b.v) > 0.3 ? 0.35 : 0.2);
  const segs: { flat: boolean; at: number; from: number; to: number; w: number }[] = [];
  const push = (flat: boolean, at: number, from: number, to: number, w: number) => {
    const last = segs.find((q) => q.flat === flat && q.at === at && q.w === w && Math.abs(q.to - from) < 1e-6);
    if (last) last.to = to;
    else segs.push({ flat, at, from, to, w });
  };
  for (let i = 0; i < us.length; i++)
    for (let j = 0; j < zs.length - 1; j++) {
      const [a, b] = [i ? cell[i - 1][j] : null, i < us.length - 1 ? cell[i][j] : null];
      if (differ(a, b)) push(false, us[i], zs[j], zs[j + 1], strong(a, b));
    }
  for (let j = 0; j < zs.length; j++)
    for (let i = 0; i < us.length - 1; i++) {
      const [a, b] = [j ? cell[i][j - 1] : null, j < zs.length - 1 ? cell[i][j] : null];
      if (differ(a, b)) push(true, zs[j], us[i], us[i + 1], strong(a, b));
    }
  for (const q of segs) p.line("A-WALL", q.flat ? [q.from, q.at] : [q.at, q.from], q.flat ? [q.to, q.at] : [q.at, q.to], { w: q.w });
  ground(p, us[0], us[us.length - 1]);
  levels(p, f, us[us.length - 1], us[0]);
  return view(`elev-${side}`, `${look.name} elevation`, "elevation", den, p);
}

function ground(p: Pen, a: number, b: number) {
  const e = p.u(9);
  p.line("A-GROUND", [a - e, 0], [b + e, 0], { w: 0.7 });
  for (let x = a - e; x < b + e - p.u(2); x += p.u(4)) p.line("A-GROUND", [x + p.u(1.6), 0], [x, -p.u(1.6)], { w: 0.13 });
}

/** Heights at the right, distances at the left. */
function levels(p: Pen, f: Facts, right: number, left: number, below = false, stair = true) {
  const h = f.heights;
  const list: [number, string][] = [[0, "Ground"]];
  const storeys = f.floors.flatMap((x) => x.storeys);
  storeys.forEach((t) => (t.number >= 0 || below) && list.push([t.z, t.name]));
  list.push([h.roof, "Roof"], [h.roof + h.parapet, "Parapet"]);
  if (h.mumty && stair) list.push([h.roof + h.mumty, "Stair room"]);
  list.sort((a, b) => a[0] - b[0]);
  const x = right + p.u(4);
  let last = -Infinity;
  for (const [z, name] of list) {
    // names keep 3 mm apart
    const y = Math.max(z, last + p.u(2.9));
    last = y;
    p.path("A-DIM", [[[right + p.u(1.5), z], [x + p.u(3), z], [x + p.u(5), y], [x + p.u(28), y]]], { closed: false, w: 0.13 });
    p.path("A-DIM", [[[x + p.u(1), z], [x + p.u(0.1), z + p.u(1.3)], [x + p.u(1.9), z + p.u(1.3)]]], { w: 0.13, fill: "#15191d" });
    p.text(x + p.u(5.6), y + p.u(0.6), `${z > 0.0005 ? "+" : z < -0.0005 ? "−" : "±"}${num(Math.abs(z))}  ${name}`, { size: 1.9 });
  }
  const zs = [...new Set([0, ...storeys.filter((t) => t.number >= 0 || below).map((t) => t.z), h.roof, h.roof + h.parapet])].sort((a, b) => a - b);
  p.chain(zs.map((z): P2 => [left, z]), 6, { size: 1.9, ext: 4 });
  p.dim([left, 0], [left, h.roof], 11.5, { size: 2.3, ext: 3 });
}

// ---------------------------------------------------------------- sections

/** One cut through the stairs, one across it through kitchen and toilets. */
export function cutLines(f: Facts): CutLine[] {
  const out: CutLine[] = [];
  const g = boxOf(f.ground.map((q) => q[0]));
  const st = f.floors.flatMap((x) => x.stairs).find((s) => s.up) ?? f.floors.flatMap((x) => x.stairs)[0];
  let alongY = g.y1 - g.y0 >= g.x1 - g.x0;
  if (st) {
    // along the first flight
    alongY = !st.along_x;
    const { at } = stairFrame(st);
    const c = at(0, st.width / 2);
    // towards the second flight, so that it is seen
    out.push({ name: "A", alongY, at: alongY ? c[0] : c[1], up: true });
  } else out.push({ name: "A", alongY, at: alongY ? (g.x0 + g.x1) / 2 + 0.31 : (g.y0 + g.y1) / 2 + 0.31, up: true });
  // the other way: through as many wet rooms as possible
  const across = !out[0].alongY;
  const wet = f.floors.flatMap((x, k) => x.rooms.filter((r) => ["kitchen", "toilet", "bathroom"].includes(r.kind)).map((r) => ({ r, k })));
  const k = across ? 0 : 1;
  let best = { at: (across ? g.x0 + g.x1 : g.y0 + g.y1) / 2 + 0.31, score: -1 };
  for (const { r } of wet)
    for (const part of [0.5, 0.35, 0.65]) {
      const at = r.clear[k] + r.clear[k + 2] * part;
      const hit = wet.filter((q) => at > q.r.clear[k] + 0.1 && at < q.r.clear[k] + q.r.clear[k + 2] - 0.1);
      const kinds = new Set(hit.map((q) => (q.r.kind === "kitchen" ? "k" : "t")));
      // not along a wall
      const walls = f.floors.some((x) => cuts(x.walls, across, at).some((c) => c[1] - c[0] > 1.2));
      const score = kinds.size * 10 + hit.length - (walls ? 15 : 0) - (part === 0.5 ? 0 : 0.1);
      if (score > best.score) best = { at, score };
    }
  out.push({ name: "B", alongY: across, at: best.at, up: true });
  return out;
}

export function section(f: Facts, s: Setup, line: CutLine): View {
  const den = planScale(f, s);
  const p = new Pen(1000 / den);
  const h = f.heights;
  const k = line.alongY ? 0 : 1;
  const wall = { w: 0.4, fill: s.red ? "#e58078" : "#b9bec3" };
  const conc = { w: 0.35, fill: "#8c949a" };
  // looking towards higher x, y runs to the left
  const U = (v: number) => (line.alongY ? -v : v);
  const rect = (a: number, b: number, z0: number, z1: number, o: Style, layer: Layer = "A-WALL") => z1 - z0 > 0.001 && b - a > 0.001 && p.rect(layer, Math.min(U(a), U(b)), z0, b - a, z1 - z0, o);
  const at = line.at;
  let [lo, hi] = [Infinity, -Infinity];
  const n = f.floors.length;
  const well = (fi: number): P2[] => {
    // the slab is open over flights, not over the landing at the start
    const st = f.floors[fi].stairs.filter((x) => x.down);
    return st.flatMap((x) => {
      const long = x.along_x === (k === 1);
      const q = stairFrame(x);
      const [c0, c1] = k === 0 ? [x.x, x.x + x.w] : [x.y, x.y + x.h];
      if (at < c0 || at > c1) return [];
      if (!long) return [];
      const [a, b] = [q.at(q.start, 0)[1 - k], q.at(q.long, 0)[1 - k]];
      return [[Math.min(a, b), Math.max(a, b)] as P2];
    });
  };
  f.floors.forEach((fl, fi) => {
    const extent = cuts(fl.covered, line.alongY, at);
    if (!extent.length) return;
    lo = Math.min(lo, ...extent.map((q) => q[0]));
    hi = Math.max(hi, ...extent.map((q) => q[1]));
    const solid = cuts(fl.walls, line.alongY, at);
    // doors and windows the line runs through
    const holes = fl.openings.flatMap((o) => {
      const [c0, c1] = [Math.min(o.a[k], o.b[k]), Math.max(o.a[k], o.b[k])];
      if (c1 - c0 < 0.05 || at < c0 || at > c1) return [];
      const m = o.a[1 - k] + ((o.b[1 - k] - o.a[1 - k]) * (at - o.a[k])) / (o.b[k] - o.a[k]);
      return [{ o, a: m - o.thickness / 2, b: m + o.thickness / 2 }];
    });
    const rails = fl.low.flatMap((w) => cuts([[w.polygon]], line.alongY, at).map((q) => ({ q, h: w.height })));
    fl.storeys.forEach((t, ti) => {
      const top = t.z + t.height;
      const slab = top - h.slab;
      const topmost = ti === fl.storeys.length - 1;
      // what lies on top of this storey
      const over = topmost ? (fi + 1 < n ? f.floors[fi + 1] : null) : fl;
      const cover = topmost && over ? cuts(over.covered, line.alongY, at) : extent;
      const slabs = [...cover, ...(topmost ? cuts(fl.roof, line.alongY, at) : [])].sort((a, b) => a[0] - b[0]).reduce<P2[]>((l, q) => { const e = l[l.length - 1]; if (e && q[0] <= e[1] + 0.02) e[1] = Math.max(e[1], q[1]); else l.push([...q] as P2); return l; }, []);
      const wells = topmost ? (over && fi + 1 < n ? well(fi + 1) : f.mumty ? well2(f, fl, at, k) : []) : well(fi);
      for (const q of minus(slabs, wells)) rect(q[0], q[1], slab, top, conc, "A-SLAB");
      for (const q of solid) {
        rect(q[0], q[1], t.z, slab, wall);
        // the beam over the wall
        if (h.beam > h.slab) rect(q[0], q[1], top - h.beam, slab, conc, "A-SLAB");
      }
      for (const { o, a, b } of holes) {
        const [s0, s1] = [t.z + o.sill, Math.min(t.z + o.sill + o.height, slab)];
        rect(a, b, t.z, s0, wall);
        rect(a, b, s1, slab, wall);
        rect(a, b, s1, Math.min(s1 + h.lintel, slab), conc, "A-SLAB");
        const m = (a + b) / 2;
        if (o.kind !== "opening" && o.kind !== "door") p.line("A-WINDOW", [U(m), s0], [U(m), s1], { w: 0.35 });
        for (const e of [a, b]) p.line("A-WINDOW", [U(e), s0], [U(e), s1], { w: 0.12 });
        if (h.shade > 0 && o.outside && o.kind !== "door" && o.kind !== "sliding_door") {
          const free = !inShapes(k === 0 ? [at, b + 0.1] : [b + 0.1, at], fl.covered) ? b : !inShapes(k === 0 ? [at, a - 0.1] : [a - 0.1, at], fl.covered) ? a - h.shade : null;
          if (free !== null) rect(free, free + h.shade, s1, s1 + 0.075, conc, "A-SLAB");
        }
      }
      for (const r of rails) rect(r.q[0], r.q[1], t.z, t.z + r.h, wall);
      // rooms
      const free = minus(extent, [...solid, ...holes.map((x): P2 => [x.a, x.b])]);
      for (const q of free.filter((q) => q[1] - q[0] > 0.5)) {
        const m = (q[0] + q[1]) / 2;
        const room = fl.rooms.find((r) => { const c = r.clear; const P: P2 = k === 0 ? [at, m] : [m, at]; return P[0] > c[0] - 0.05 && P[0] < c[0] + c[2] + 0.05 && P[1] > c[1] - 0.05 && P[1] < c[1] + c[3] + 0.05; });
        if (!room || room.kind === "staircase") continue;
        const wide = (q[1] - q[0]) * p.mm;
        const size = Math.max(1.4, Math.min(2.2, (wide - 1.5) / (roomName(fl, room).length * 0.68)));
        p.text(U(m), t.z + t.height * 0.42, roomName(fl, room), { size, at: "middle", bold: true, halo: true });
        // clear height, once a room
        const x = U(q[0]) + (line.alongY ? -1 : 1) * p.u(Math.min(3, wide * 0.18));
        p.dim([x, t.z], [x, slab], 0, { size: 1.7 });
      }
      // the stair of this storey
      for (const st of fl.stairs.filter((x) => x.up)) stairCut(p, st, t.z, t.height, line, U, conc);
      const step = topmost && fl.roof.length;
      if (step)
        for (const q of cuts(fl.roof, line.alongY, at))
          for (const [e, d] of [[q[0], 1], [q[1], -1]]) {
            // at the edge of the building, not against a wall of the next floor
            const P: P2 = k === 0 ? [at, e - d * 0.1] : [e - d * 0.1, at];
            if (over && (inShapes(P, over.covered) || over.low.some((w) => inShapes(P, [[w.polygon]]) || inShapes(k === 0 ? [at, e + d * 0.05] : [e + d * 0.05, at], [[w.polygon]])))) continue;
            rect(Math.min(e, e + d * 0.15), Math.max(e, e + d * 0.15), top, top + h.parapet, wall);
          }
    });
    // foundations in principle
    if (fi === 0) {
      const z = fl.storeys[0].z;
      const floor = minus(extent, []);
      for (const q of floor) rect(q[0], q[1], z - 0.1, z, conc, "A-SLAB");
      const base = Math.min(0, z) - h.foundation;
      for (const q of [...solid, ...holes.map((x): P2 => [x.a, x.b])].filter((q) => q[1] - q[0] < 1.5)) {
        const m = (q[0] + q[1]) / 2;
        rect(q[0], q[1], base + 0.45, z - 0.1, wall);
        rect(m - 0.35, m + 0.35, base + 0.3, base + 0.45, conc, "A-SLAB");
        rect(m - 0.6, m + 0.6, base + 0.1, base + 0.3, conc, "A-SLAB");
        rect(m - 0.7, m + 0.7, base, base + 0.1, { w: 0.2, fill: "#dfe2e4" }, "A-SLAB");
      }
    }
  });
  if (f.mumty && h.mumty) {
    const c = cuts([[f.mumty]], line.alongY, at);
    for (const q of c) {
      for (const [a, b] of [[q[0], q[0] + 0.15], [q[1] - 0.15, q[1]]]) rect(a, b, h.roof, h.roof + h.mumty - h.slab, wall);
      rect(q[0] - 0.15, q[1] + 0.15, h.roof + h.mumty - h.slab, h.roof + h.mumty, conc, "A-SLAB");
      p.text(U((q[0] + q[1]) / 2), h.roof + h.mumty * 0.6, "STAIR ROOM", { size: 1.7, at: "middle", bold: true, halo: true });
    }
  }
  const [left, right] = [Math.min(U(lo), U(hi)), Math.max(U(lo), U(hi))];
  ground(p, left, right);
  const m = f.mumty && boxOf([f.mumty]);
  levels(p, f, right, left, true, !!m && (line.alongY ? line.at > m.x0 && line.at < m.x1 : line.at > m.y0 && line.at < m.y1));
  p.text((left + right) / 2, -h.foundation - p.u(4), "Foundations in principle: see the structural drawings", { size: 1.7, at: "middle", ink: "#6d757c" });
  return view(`section-${line.name}`, `Section ${line.name}-${line.name}`, "section", den, p, through(f, line));
}

/** What the section passes through, in a word. */
function through(f: Facts, l: CutLine) {
  if (l.name === "A" && f.floors.some((x) => x.stairs.length)) return "Through the stairs";
  const k = l.alongY ? 0 : 1;
  const hit = f.floors.flatMap((x) => x.rooms.filter((r) => l.at > r.clear[k] && l.at < r.clear[k] + r.clear[k + 2]).map((r) => r.kind));
  const parts = [hit.includes("kitchen") && "kitchen", hit.some((x) => x === "toilet" || x === "bathroom") && "toilets"].filter(Boolean);
  return parts.length ? `Through ${parts.join(" and ")}` : undefined;
}

/** Opening in the roof slab under the stair room. */
function well2(f: Facts, fl: Facts["floors"][number], at: number, k: number): P2[] {
  return fl.stairs.filter((x) => x.up).flatMap((x) => {
    const [c0, c1] = k === 0 ? [x.x, x.x + x.w] : [x.y, x.y + x.h];
    if (at < c0 || at > c1 || x.along_x !== (k === 1)) return [];
    const q = stairFrame(x);
    const [a, b] = [q.at(q.start, 0)[1 - k], q.at(q.long, 0)[1 - k]];
    return [[Math.min(a, b), Math.max(a, b)] as P2];
  });
}

function stairCut(p: Pen, st: Facts["floors"][number]["stairs"][number], z: number, rise: number, line: CutLine, U: (v: number) => number, conc: Style) {
  const k = line.alongY ? 0 : 1;
  const [c0, c1] = k === 0 ? [st.x, st.x + st.w] : [st.y, st.y + st.h];
  if (line.at < c0 || line.at > c1) return;
  const q = stairFrame(st);
  const pos = (t: number) => U(q.at(t, 0)[1 - k]);
  const per = Math.ceil(st.risers / st.flights);
  const r = rise / st.risers;
  const t = st.tread / 1000;
  const waist = 0.15;
  if (st.along_x !== (k === 1)) {
    // across the flights: two landings seen, nothing to cut nicely
    const [a, b] = [U(c0 === st.x ? st.y : st.x), U(k === 0 ? st.y + st.h : st.x + st.w)];
    p.line("A-STAIR", [a, z + rise / 2], [b, z + rise / 2], { w: 0.2 });
    return;
  }
  // first flight, cut
  const up: Ring = [[pos(q.start), z]];
  for (let i = 0; i < per; i++) {
    up.push([pos(q.start + i * t), z + (i + 1) * r]);
    if (i < per - 1) up.push([pos(q.start + (i + 1) * t), z + (i + 1) * r]);
  }
  const m = z + per * r;
  up.push([pos(q.long), m], [pos(q.long), m - waist], [pos(q.top + 0.05), m - waist], [pos(q.start + 0.3), z]);
  p.path("A-STAIR", [up], { ...conc, w: 0.3 });
  // second flight beyond it
  const back: Ring = [[pos(q.top), m]];
  for (let i = 0; i < st.risers - per; i++) {
    back.push([pos(q.top - i * t), m + (i + 1) * r]);
    if (i < st.risers - per - 1) back.push([pos(q.top - (i + 1) * t), m + (i + 1) * r]);
  }
  p.path("A-STAIR", [back], { closed: false, w: 0.18 });
  // handrail 0.9 m above the steps
  p.line("A-STAIR", [pos(q.start), z + 0.9 + r], [pos(q.top), m + 0.9], { w: 0.18 });
  p.line("A-STAIR", [pos(q.top), m + 0.9 + r], [pos(q.start), z + rise + 0.9], { w: 0.13, dash: "1.4 0.6" });
  p.text(pos(q.long), z + rise * 0.06, `${st.risers} risers of ${st.riser.toFixed(0)}, treads ${st.tread} mm`, { size: 1.6, at: pos(q.long) > pos(q.start) ? "end" : "start", halo: true });
}
