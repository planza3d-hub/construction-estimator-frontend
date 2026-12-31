// Site plan, key plan, floor plans and terrace plan.
import { add, boxOf, cuts, dist, inRing, inShapes, mid, shapesArea } from "./geo";
import { Pen, textWidth, view, type View } from "./pen";
import { MARKS, markSize, num, SIDES, type Facts, type Floor, type P2, type Ring, type Room, type Setup, type Stair } from "./types";

const RED = "#c62f22";

/** North arrow, `r` paper millimetres. */
export function northArrow(p: Pen, x: number, y: number, north: number, r = 7) {
  const a = (north * Math.PI) / 180;
  const at = (deg: number, k: number): P2 => [x + Math.sin(a + (deg * Math.PI) / 180) * p.u(r * k), y + Math.cos(a + (deg * Math.PI) / 180) * p.u(r * k)];
  p.circle("A-TEXT", x, y, p.u(r * 0.72), { w: 0.2 });
  p.path("A-TEXT", [[at(0, 1.1), at(155, 0.62), at(180, 0.3)]], { w: 0.2, fill: "#15191d" });
  p.path("A-TEXT", [[at(0, 1.1), at(-155, 0.62), at(180, 0.3)]], { w: 0.2, fill: "#ffffff" });
  const n = at(0, 1.5);
  p.text(n[0], n[1] - p.u(1.1), "N", { size: 3.4, bold: true, at: "middle" });
}

// ---------------------------------------------------------------- key plan

export function keyPlan(f: Facts, s: Setup): View {
  const den = 10000;
  const p = new Pen(1000 / den);
  const R = 42; // paper mm
  const c = p.u(1);
  const north = 0;
  p.circle("P-SITE", 0, 0, R * c, { w: 0.25 });
  // roads as they run past the plot, north up
  const turn = -((f.north ?? 0) * Math.PI) / 180;
  const spin = (x: number, y: number): P2 => [x * Math.cos(-turn) - y * Math.sin(-turn), x * Math.sin(-turn) + y * Math.cos(-turn)];
  const DIR: P2[] = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  for (const r of s.roads.filter((r) => r.width > 0)) {
    const [dx, dy] = DIR[r.side];
    const half = [f.plot.depth, f.plot.width, f.plot.depth, f.plot.width][r.side] / 2 + r.width / 2;
    const o: P2 = [dx * Math.max(half, 2 * c), dy * Math.max(half, 2 * c)];
    const L = Math.sqrt(Math.max((R * c) ** 2 - Math.hypot(...o) ** 2, 0));
    const [a, b] = [spin(o[0] - dy * L, o[1] + dx * L), spin(o[0] + dy * L, o[1] - dx * L)];
    p.line("P-ROAD", a, b, { w: Math.max(0.7, r.width * p.mm), ink: "#9fd0af" });
    const at = add(a, [b[0] - a[0], b[1] - a[1]], 0.2);
    let deg = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
    if (deg > 90) deg -= 180;
    if (deg <= -90) deg += 180;
    p.text(at[0], at[1] + p.u(1.3), r.name || `Road ${num(r.width, 1)} m`, { size: 2, rot: deg, at: "middle", ink: "#1d6b38", halo: true });
  }
  // the plot: at least 2.4 mm large to be seen
  const k = Math.max(1, (2.4 * c) / Math.max(f.plot.width, f.plot.depth));
  const m = boxOf([f.plot.corners]);
  const [mx, my] = [(m.x0 + m.x1) / 2, (m.y0 + m.y1) / 2];
  p.path("P-PLOT", [f.plot.corners.map((q) => spin((q[0] - mx) * k, (q[1] - my) * k))], { w: 0.4, fill: RED });
  const road = s.roads.find((r) => r.width > 0);
  const below = road ? spin(...DIR[road.side])[1] < 0 : false;
  p.text(0, (below ? 2.4 : -3.8) * c, "SITE", { size: 2.4, bold: true, at: "middle", ink: RED, halo: true });
  for (const l of s.landmarks.filter((l) => l.name.trim())) {
    const a = (l.bearing * Math.PI) / 180;
    const far = l.distance > R * c * 0.9;
    const d = far ? R * c * 0.93 : l.distance;
    const q: P2 = [Math.sin(a) * d, Math.cos(a) * d];
    p.circle("P-SITE", q[0], q[1], p.u(0.9), { w: 0.2, fill: far ? "#ffffff" : "#15191d" });
    const right = q[0] <= 0;
    p.text(q[0] + p.u(right ? 1.6 : -1.6), q[1] - p.u(0.7), `${l.name}${far ? `, ${l.distance >= 1000 ? `${num(l.distance / 1000, 1)} km` : `${Math.round(l.distance)} m`}` : ""}`, { size: 2.1, at: right ? "start" : "end", halo: true });
  }
  northArrow(p, R * c * 0.86, R * c * 0.86, north, 5);
  return view("key", "Key plan", "site", den, p, s.landmarks.some((l) => l.name.trim()) ? "North is up" : "Landmarks are missing");
}

// ---------------------------------------------------------------- site plan

export function siteScale(f: Facts) {
  return f.plot.area <= 500 ? 100 : f.plot.area <= 2000 ? 200 : 500;
}

/** Things on the plot; the page draws the same ones under the pointer. */
export function drawMark(p: Pen, m: Facts["marks"][number], words = true) {
  const [w, d] = markSize(m);
  const [x, y] = [m.x - w / 2, m.y - d / 2];
  const st = { w: 0.2, ink: "#23292e" };
  const small = Math.min(w, d) * p.mm;
  switch (m.kind) {
    case "borewell":
    case "pole":
      p.circle("P-SITE", m.x, m.y, Math.max(w / 2, p.u(0.9)), { ...st, fill: m.kind === "pole" ? "#15191d" : undefined });
      if (m.kind === "borewell") p.circle("P-SITE", m.x, m.y, p.u(0.35), { w: 0.2, fill: "#15191d" });
      break;
    case "soak":
    case "rwh":
      p.circle("P-SITE", m.x, m.y, w / 2, st);
      p.circle("P-SITE", m.x, m.y, w / 2.6, { ...st, dash: "0.8 0.6" });
      break;
    case "tree": {
      p.circle("P-SITE", m.x, m.y, w / 2, { w: 0.18, ink: "#3f7d4d", fill: "#eaf4ec" });
      for (let i = 0; i < 8; i++) p.line("P-SITE", [m.x, m.y], [m.x + (Math.cos((i * Math.PI) / 4) * w) / 2.3, m.y + (Math.sin((i * Math.PI) / 4) * w) / 2.3], { w: 0.12, ink: "#3f7d4d" });
      break;
    }
    case "car": {
      p.rect("P-SITE", x, y, w, d, { w: 0.2, dash: "1.6 0.8", ink: "#4d555c" });
      const [cw, cd] = [w * 0.68, d * 0.84];
      p.rect("P-SITE", m.x - cw / 2, m.y - cd / 2, cw, cd, { w: 0.18, ink: "#6d757c" });
      if (m.turn % 2) for (const k of [-0.24, 0.2]) p.line("P-SITE", [m.x + cw * k, m.y - cd * 0.4], [m.x + cw * k, m.y + cd * 0.4], { w: 0.14, ink: "#6d757c" });
      else for (const k of [-0.24, 0.2]) p.line("P-SITE", [m.x - cw * 0.4, m.y + cd * k], [m.x + cw * 0.4, m.y + cd * k], { w: 0.14, ink: "#6d757c" });
      break;
    }
    case "gate":
    case "wicket":
      p.rect("P-SITE", x, y, w, d, { w: 0, fill: "#ffffff" });
      if (w >= d) {
        const r = w / (m.kind === "gate" ? 2 : 1);
        p.line("P-SITE", [x, m.y], [x, m.y + r], { w: 0.3 });
        if (m.kind === "gate") p.line("P-SITE", [x + w, m.y], [x + w, m.y + r], { w: 0.3 });
        arc(p, [x, m.y], r, 0, 90);
        if (m.kind === "gate") arc(p, [x + w, m.y], r, 90, 180);
      } else p.line("P-SITE", [m.x, y], [m.x, y + d], { w: 0.5, dash: "1 0.6" });
      break;
    default:
      p.rect("P-SITE", x, y, w, d, { ...st, fill: "#ffffff" });
      if (m.kind === "septic") p.line("P-SITE", w > d ? [x + (w * 2) / 3, y] : [x, y + (d * 2) / 3], w > d ? [x + (w * 2) / 3, y + d] : [x + w, y + (d * 2) / 3], st);
      if (m.kind === "chamber") p.line("P-SITE", [x, y], [x + w, y + d], st);
  }
  const s = MARKS[m.kind].short;
  if (!words || !s || m.kind === "gate" || m.kind === "wicket") return;
  const inside = small > 3.4 && textWidth(s, 1.9) < w * p.mm - 0.6;
  p.text(inside ? m.x : m.x + w / 2 + p.u(0.8), m.y - p.u(0.7), s, { size: 1.9, at: inside ? "middle" : "start", halo: true });
}

function arc(p: Pen, c: P2, r: number, from: number, to: number, o: { layer?: "P-SITE" | "A-DOOR"; w?: number } = {}) {
  const pts: Ring = [];
  for (let i = 0; i <= 12; i++) {
    const a = ((from + ((to - from) * i) / 12) * Math.PI) / 180;
    pts.push([c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r]);
  }
  p.path(o.layer ?? "P-SITE", [pts], { closed: false, w: o.w ?? 0.13 });
}

export function sitePlan(f: Facts, s: Setup, den = siteScale(f), tight = false): View {
  const p = new Pen(1000 / den);
  const b = boxOf([f.plot.corners]);
  // roads first: everything else lies on top
  for (const e of f.plot.edges) {
    const r = s.roads.find((r) => r.side === e.side && r.width > 0);
    const L = e.length;
    const d: P2 = [(e.b[0] - e.a[0]) / L, (e.b[1] - e.a[1]) / L];
    const out: P2 = [d[1], -d[0]];
    const ext = p.u(12);
    const [a0, b0] = [add(e.a, d, -ext), add(e.b, d, ext)];
    const m = mid(e.a, e.b);
    let rot = (Math.atan2(d[1], d[0]) * 180) / Math.PI;
    if (rot > 90.01 || rot <= -89.99) rot += rot > 0 ? -180 : 180;
    if (r) {
      // a wide road is cut short on paper and says its width
      const show = Math.min(r.width, p.u(34));
      const far = [add(b0, out, show), add(a0, out, show)];
      p.path("P-ROAD", [[a0, b0, ...far]], { w: 0, fill: "#eaf5ed" });
      p.line("P-ROAD", a0, b0, { w: 0.25 });
      p.line("P-ROAD", far[1], far[0], { w: 0.4 });
      const c = add(m, out, show / 2 + p.u(show * p.mm > 14 ? 1 : 0));
      p.block(c[0], c[1], [{ s: (r.name || "ROAD").toUpperCase(), size: 3, bold: true, ink: "#1d6b38" }, { s: `${num(r.width)} m wide, existing`, size: 2.3, ink: "#1d6b38" }], { rot });
      const w0 = add(e.a, d, L * 0.06);
      p.dim(w0, add(w0, out, show), 0, { s: num(r.width), ink: "#1d6b38", layer: "P-ROAD" });
    } else {
      const c = add(m, out, p.u(13));
      p.text(c[0], c[1], s.neighbours[e.side]?.trim() || "Neighbour’s land", { size: 2.3, rot, at: "middle", ink: "#4d555c" });
    }
  }
  p.path("P-PLOT", [f.plot.corners], { w: 0, fill: "#ffffff" });
  // the building line
  p.shapes("P-LINE", f.allowed, { w: 0.45, dash: "0.5 1.1" });
  // the wider road of the master plan takes a strip of the plot
  for (const e of f.plot.edges) {
    const r = s.roads.find((r) => r.side === e.side && r.width > 0);
    if (!r?.planned || r.planned <= r.width) continue;
    const d: P2 = [(e.b[0] - e.a[0]) / e.length, (e.b[1] - e.a[1]) / e.length];
    const more = -(r.planned - r.width) / 2;
    const out: P2 = [d[1], -d[0]];
    p.line("P-ROAD-NEW", add(add(e.a, d, -p.u(9)), out, more), add(add(e.b, d, p.u(9)), out, more), { w: 0.4, dash: "0.6 0.9" });
    const q = add(add(e.b, d, p.u(10)), out, more);
    p.block(q[0] + p.u(9), q[1], [{ s: "Edge of the", size: 1.9, ink: "#1d6b38" }, { s: `planned ${num(r.planned)} m road`, size: 1.9, ink: "#1d6b38" }], { rot: Math.abs(d[0]) > 0.7 ? 0 : 90 });
  }
  for (const m of f.marks.filter((m) => m.kind === "tree")) drawMark(p, m);
  // the building: proposed work is red
  p.shapes("P-PROPOSED", f.ground, { w: 0.5, fill: "#f6c9c4" });
  const upper = f.floors.filter((x) => x.storeys[0].number > 0);
  for (const x of upper) p.shapes("P-PROPOSED", x.covered, { w: 0.18, dash: "1.4 0.9" });
  if (f.mumty) p.path("P-PROPOSED", [f.mumty], { w: 0.18, dash: "0.6 0.6" });
  const g = boxOf(f.ground.map((q) => q[0]));
  const up = f.floors.reduce((n, x) => n + x.storeys.filter((t) => t.number >= 0).length, 0);
  // services in principle: waste water to the road or the tank, water in
  services(p, f, s);
  p.path("P-PLOT", [f.plot.corners], { w: 0.9 });
  for (const m of f.marks.filter((m) => m.kind !== "tree")) drawMark(p, m);
  const label = f.usage === "commercial" ? "PROPOSED BUILDING" : f.usage === "flats" ? "PROPOSED FLATS" : "PROPOSED HOUSE";
  p.block((g.x0 + g.x1) / 2, (g.y0 + g.y1) / 2, [{ s: label, size: 3, bold: true, ink: "#8c1d13" }, { s: `${up} floor${up === 1 ? "" : "s"}, ${num(f.heights.roof)} m high`, size: 2.3, ink: "#8c1d13" }, { s: `Covers ${num(f.totals.ground)} m²`, size: 2.3, ink: "#8c1d13" }], { halo: true });
  // open spaces
  for (const q of f.spaces)
    if (q.at && q.have !== null && q.have > 0.02) {
      const [a, c] = free(f, q.at);
      p.dim(a, c, 0, { s: num(q.have), size: 2.3, ink: "#8c1d13", halo: true });
    }
  // sides of the plot
  for (const e of f.plot.edges) p.dim(e.a, e.b, s.roads.some((r) => r.side === e.side && r.width > 0) ? -5 : -6, { size: 2.6, ext: 3.6 });
  const id = s.ids.plot_no?.trim();
  const side = tight ? 18 : 24;
  northArrow(p, b.x1 + p.u(side), b.y1 + p.u(2), f.north ?? 0, tight ? 6 : 9);
  if (f.north === null) p.text(b.x1 + p.u(side), b.y1 - p.u(12), "Set north", { size: 2, at: "middle", ink: RED });
  return view("site", "Site plan", "site", den, p, `Plot ${id ? `no. ${id}, ` : ""}${num(f.plot.area)} m²`);
}

/** The same least distance, measured where nothing stands in the way. */
function free(f: Facts, at: [P2, P2]): [P2, P2] {
  const L = dist(at[0], at[1]);
  const t: P2 = [-(at[1][1] - at[0][1]) / L, (at[1][0] - at[0][0]) / L];
  const on = (p: P2, r: Ring) => r.some((a, i) => {
    const b = r[(i + 1) % r.length];
    const l = dist(a, b);
    return l > 0 && dist(a, p) + dist(p, b) - l < 0.002;
  });
  const busy = (a: P2, c: P2) => f.marks.some((m) => {
    const [w, d] = markSize(m);
    const [x, y] = [w / 2 + 0.45, d / 2 + 0.1];
    return Math.max(a[0], c[0]) > m.x - x && Math.min(a[0], c[0]) < m.x + x && Math.max(a[1], c[1]) > m.y - y && Math.min(a[1], c[1]) < m.y + y;
  });
  for (let k = 0; k < 60; k++)
    for (const s of k ? [k, -k] : [0]) {
      const [a, c] = [add(at[0], t, s * 0.25), add(at[1], t, s * 0.25)];
      if (!busy(a, c) && f.outline.some((q) => on(a, q[0])) && on(c, f.plot.corners)) return [a, c];
    }
  return at;
}

function services(p: Pen, f: Facts, s: Setup) {
  const g = boxOf(f.ground.map((q) => q[0]));
  const plot = boxOf([f.plot.corners]);
  const inside = (q: P2) => inRing(q, f.plot.corners);
  const have = (k: number) => f.spaces.find((x) => x.side === k)?.have ?? 0;
  // the wider side space carries the drain, the other one the water
  const right = have(1) >= have(3);
  const lane = (r: boolean) => (r ? g.x1 + Math.max(have(1), 0.3) / 2 : g.x0 - Math.max(have(3), 0.3) / 2);
  const front = f.plot.edges.find((e) => e.side === 0);
  if (!front) return;
  const y0 = Math.min(front.a[1], front.b[1]);
  const wet = f.floors[0].rooms.filter((r) => ["toilet", "bathroom", "kitchen", "utility"].includes(r.kind));
  const back = wet.length ? Math.max(...wet.map((r) => (r.clear[1] * 2 + r.clear[3]) / 2)) : (g.y0 + g.y1) / 2;
  const x = lane(right);
  const st = { w: 0.45, dash: "0.7 0.9" };
  const tank = f.marks.find((m) => m.kind === "septic");
  if (s.drain === "sewer" && s.roads.some((r) => r.side === 0)) {
    const pts = ([[right ? g.x1 : g.x0, back], [x, back], [x, y0 - p.u(8)]] as P2[]).filter(Boolean);
    p.path("P-DRAIN", [pts], { ...st, closed: false });
    p.text(x + p.u(1), y0 - p.u(7.5), "To the public sewer", { size: 1.8, ink: "#a3271c" });
    if (!f.marks.some((m) => m.kind === "chamber")) for (const q of [[x, back], [x, Math.max(g.y0 - 0.3, y0 + 0.5)]] as P2[]) if (inside(q)) drawMark(p, { id: "", kind: "chamber", x: q[0], y: q[1], turn: 0, width: Math.min(0.45, 2 * Math.abs(x - (right ? g.x1 : g.x0))) });
  } else if (s.drain === "septic" && tank) {
    const pts: P2[] = [[right ? g.x1 : g.x0, back], [x, back], [x, tank.y], [tank.x, tank.y]];
    p.path("P-DRAIN", [pts], { ...st, closed: false });
    const soak = f.marks.find((m) => m.kind === "soak");
    if (soak) p.path("P-DRAIN", [[[tank.x, tank.y], [soak.x, tank.y], [soak.x, soak.y]]], { ...st, closed: false });
  }
  const w = lane(!right);
  const src = f.marks.find((m) => m.kind === "sump") ?? null;
  const well = f.marks.find((m) => m.kind === "borewell");
  const ws = { w: 0.25, dash: "0.4 0.9" };
  const to: P2 = src ? [src.x, src.y] : [!right ? g.x1 : g.x0, g.y0 + Math.min(1.2, (g.y1 - g.y0) / 3)];
  if (s.water !== "borewell" && s.water && s.roads.some((r) => r.side === 0)) {
    p.path("P-WATER", [[[w, y0 - p.u(5)], [w, to[1]], to]], { ...ws, closed: false });
    p.text(w + p.u(1), y0 - p.u(4.6), "Water supply", { size: 1.8 });
  }
  if (well && s.water !== "mains") p.path("P-WATER", [[[well.x, well.y], [well.x, to[1]], to]], { ...ws, closed: false });
  void plot;
}

// ---------------------------------------------------------------- floors

export function planScale(f: Facts, s: Setup) {
  if (s.scale) return s.scale;
  return f.plot.area <= 250 ? 50 : f.plot.area < 2000 ? 100 : 200;
}

const roomName = (f: Floor, r: Room) => {
  const same = f.rooms.filter((q) => q.name === r.name);
  const n = (r.name || r.kind).toUpperCase();
  return same.length > 1 ? `${n} ${same.indexOf(r) + 1}` : n;
};

/** Marks where the sections are cut: written on every plan. */
export interface CutLine {
  name: string;
  /** Runs along y, at this x. */
  alongY: boolean;
  at: number;
  /** Looks towards higher values. */
  up: boolean;
}

function fixture(p: Pen, o: Floor["fixtures"][number]) {
  const a = (o.rotation * Math.PI) / 180;
  const at = (x: number, y: number): P2 => {
    const mx = o.mirrored ? -x : x;
    return [o.x + mx * Math.cos(a) - y * Math.sin(a), o.y + mx * Math.sin(a) + y * Math.cos(a)];
  };
  const [w, d] = [o.width / 2, o.depth / 2];
  const st = { w: 0.14 };
  const quad = (x0: number, y0: number, x1: number, y1: number, fill?: string) => p.path("A-FIXTURE", [[at(x0, y0), at(x1, y0), at(x1, y1), at(x0, y1)]], { ...st, fill });
  const oval = (cx: number, cy: number, rx: number, ry: number) => p.path("A-FIXTURE", [Array.from({ length: 20 }, (_, i) => at(cx + Math.cos((i * Math.PI) / 10) * rx, cy + Math.sin((i * Math.PI) / 10) * ry))], st);
  if (o.item === "wc") quad(-w, d * 0.45, w, d), oval(0, -d * 0.25, w * 0.85, d * 0.72);
  else if (o.item === "wc-indian") quad(-w, -d, w, d), oval(0, 0, w * 0.55, d * 0.8);
  else if (o.item === "basin" || o.item === "vanity" || o.item === "sink") quad(-w, -d, w, d), oval(0, 0, Math.min(w * 0.75, 0.26), d * 0.62);
  else if (o.item === "shower") quad(-w, -d, w, d), p.line("A-FIXTURE", at(-w, -d), at(w, d), st), p.line("A-FIXTURE", at(-w, d), at(w, -d), st);
  else if (o.item === "hob" || o.item === "stove") {
    quad(-w, -d, w, d);
    for (const [x, y] of [[-0.5, 0.4], [0.5, 0.4], [-0.5, -0.4], [0.5, -0.4]]) oval(x * w, y * d, d * 0.26, d * 0.26);
  } else if (o.item === "bathtub") quad(-w, -d, w, d), oval(0, 0, w * 0.88, d * 0.8);
  else if (o.item === "lift") quad(-w, -d, w, d), p.line("A-FIXTURE", at(-w, -d), at(w, d), st), p.line("A-FIXTURE", at(-w, d), at(w, -d), st);
  else if (o.item === "pillar") p.path("A-COLUMN", [[at(-w, -d), at(w, -d), at(w, d), at(-w, d)]], { w: 0.25, fill: "#15191d" });
  else quad(-w, -d, w, d);
}

/** Along and across a stair: t from the first step's end, c from the low side. */
export function stairFrame(s: Stair) {
  const long = s.along_x ? s.w : s.h;
  const short = s.along_x ? s.h : s.w;
  const at = (t: number, c: number): P2 => {
    const v = s.from_low ? t : long - t;
    return s.along_x ? [s.x + v, s.y + c] : [s.x + c, s.y + v];
  };
  const top = long - s.landing; // where the flight ends and the landing begins
  return { long, short, at, start: top - s.going, top };
}

function stair(p: Pen, s: Stair, first: boolean) {
  const { short, long, at, start, top } = stairFrame(s);
  const st = { w: 0.16 };
  const per = Math.ceil(s.risers / s.flights);
  const w = s.width;
  const flight = (c0: number, c1: number, from = 0, to = per) => {
    for (let i = from; i < to; i++) p.line("A-STAIR", at(start + (i * s.tread) / 1000, c0), at(start + (i * s.tread) / 1000, c1), st);
  };
  const both = s.down || !first;
  // the first flight on the low side, the second beside it
  if (s.up) flight(0, w, 0, both ? per : Math.ceil(per * 0.62));
  if (s.down) flight(short - w, short);
  else if (s.up && !first) flight(short - w, short);
  if (s.up && !s.down) {
    // above the cutting height: a break line, and what follows is dashed
    const k = start + (Math.ceil(per * 0.62) * s.tread) / 1000;
    p.path("A-STAIR", [[at(k - 0.1, -0.02), at(k + 0.12, w * 0.45), at(k + 0.02, w * 0.55), at(k + 0.24, w + 0.02)]], { closed: false, w: 0.2 });
    for (let i = 0; i < per; i++) p.line("A-STAIR", at(start + (i * s.tread) / 1000, short - w), at(start + (i * s.tread) / 1000, short), { w: 0.12, dash: "0.8 0.6" });
  }
  p.path("A-STAIR", [[at(start, w), at(top, w), at(top, short - w), at(start, short - w)]], { w: 0.2 });
  p.line("A-STAIR", at(top, 0), at(top, short), st);
  const arrow = (c: number, a: number, b: number, word: string) => {
    p.line("A-STAIR", at(a, c), at(b, c), { w: 0.2 });
    const back = a < b ? -1 : 1;
    p.path("A-STAIR", [[at(b, c), at(b + back * p.u(1.8), c - p.u(0.6)), at(b + back * p.u(1.8), c + p.u(0.6))]], { w: 0.1, fill: "#3d454c" });
    const q = at(a - (a < b ? 1 : -1) * p.u(1.9), c);
    p.text(q[0], q[1] - p.u(0.6), word, { size: 1.8, at: "middle", bold: true, halo: true });
  };
  if (s.up) arrow(w / 2, start + p.u(1), Math.min(top, start + s.going * (both ? 0.95 : 0.52)), "UP");
  if (s.down) arrow(short - w / 2, start + p.u(1), start + s.going * 0.95, "DN");
  const c = at((top + long) / 2, short / 2);
  p.text(c[0], c[1] - p.u(0.5), `${s.risers}R × ${s.riser.toFixed(0)}`, { size: 1.6, at: "middle", rot: s.along_x ? 90 : 0, halo: true });
}

function openings(p: Pen, f: Floor) {
  for (const o of f.openings) {
    const L = dist(o.a, o.b);
    const d: P2 = [(o.b[0] - o.a[0]) / L, (o.b[1] - o.a[1]) / L];
    const n = o.into;
    const h = o.thickness / 2;
    const face = (q: P2, k: number) => add(q, n, k);
    const c = mid(o.a, o.b);
    const line = (k: number, st = {}) => p.line("A-WINDOW", face(o.a, k), face(o.b, k), { w: 0.16, ...st });
    if (o.kind === "door") {
      const hinge = o.hinge_b ? o.b : o.a;
      const free = o.hinge_b ? o.a : o.b;
      const from = face(hinge, h);
      const tip = add(from, n, L);
      p.line("A-DOOR", from, tip, { w: 0.35 });
      const a0 = (Math.atan2(n[1], n[0]) * 180) / Math.PI;
      const a1 = (Math.atan2(free[1] - hinge[1], free[0] - hinge[0]) * 180) / Math.PI;
      const turn = ((a1 - a0 + 540) % 360) - 180;
      arc(p, from, L, a0, a0 + turn, { layer: "A-DOOR", w: 0.13 });
      for (const k of [-h, h]) p.line("A-DOOR", face(o.a, k), face(o.b, k), { w: 0.1, dash: "0.7 0.6" });
    } else if (o.kind === "window") for (const k of [-h, -h * 0.25, h * 0.25, h]) line(k);
    else if (o.kind === "ventilator") {
      for (const k of [-h, h]) line(k, { dash: "0.9 0.5" });
      line(0);
    } else if (o.kind === "sliding_door") {
      for (const k of [-h, h]) line(k, { w: 0.1 });
      p.line("A-WINDOW", face(add(o.a, d, 0), h * 0.3), face(add(o.a, d, L * 0.55), h * 0.3), { w: 0.4 });
      p.line("A-WINDOW", face(add(o.a, d, L * 0.45), -h * 0.3), face(add(o.a, d, L), -h * 0.3), { w: 0.4 });
    } else for (const k of [-h, h]) line(k, { w: 0.13, dash: "1.2 0.7" });
    // jambs
    for (const e of [o.a, o.b]) p.line("A-WALL", face(e, -h), face(e, h), { w: 0.25 });
    const away = o.kind === "door" || o.kind === "opening" ? -h - p.u(1.9) : o.outside ? -h - p.u(1.9) : h + p.u(1.9);
    const out = o.outside && o.rooms[0] === null ? h + p.u(1.9) : away;
    const t = face(c, out);
    const flat = Math.abs(d[0]) > 0.7;
    p.text(t[0] + (flat ? 0 : p.u(0.6)), t[1] - (flat ? p.u(0.6) : 0), o.tag, { size: 1.75, at: "middle", rot: flat ? 0 : 90, ink: "#1b4a86", bold: true, layer: "A-WINDOW", halo: true });
  }
}

/** Dimension lines around a floor: openings, wall by wall, over all. */
function around(p: Pen, f: Floor) {
  const b = boxOf(f.covered.map((q) => q[0]));
  const uniq = (v: number[], gap = 0.02) => v.sort((a, c) => a - c).filter((x, i, l) => i === 0 || x - l[i - 1] > gap);
  for (const side of [0, 1, 2, 3]) {
    const flat = side % 2 === 0;
    const [lo, hi] = flat ? [b.x0, b.x1] : [b.y0, b.y1];
    const edge = [b.y0, b.x1, b.y1, b.x0][side];
    const k = flat ? 0 : 1;
    // openings in the outer wall on this side
    const near = f.openings.filter((o) => o.outside && Math.abs(o.a[1 - k] - o.b[1 - k]) < 0.01 && Math.abs(o.a[1 - k] - edge) < 0.45);
    const at = (v: number): P2 => (flat ? [v, edge] : [edge, v]);
    // to the left of the direction lies outside
    const run = (v: number[], off: number, size = 1.9) => {
      const pts = (side === 0 || side === 1 ? [...v].reverse() : v).map(at);
      p.chain(pts, off, { size, ext: 1.6 });
    };
    
    let off = 7;
    if (near.length) {
      run(uniq([lo, hi, ...near.flatMap((o) => [o.a[k], o.b[k]])]), off);
      off += 5;
    }
    if (side === 0 || side === 3) {
      // faces of the walls met just behind the outer one
      const inside = cuts(f.walls, !flat, edge + (side === 0 || side === 3 ? 1 : -1) * 0.75).flat();
      const faces = uniq([lo, hi, ...inside], 0.05);
      if (faces.length > 2) run(faces, off), (off += 5);
    }
    run([lo, hi], off, 2.3);
  }
}

export function floorPlan(f: Facts, s: Setup, k: number, lines: CutLine[]): View {
  const den = planScale(f, s);
  const p = new Pen(1000 / den);
  const fl = f.floors[k];
  // the roof of the floor below, where this one is smaller
  const below = k > 0 ? f.floors[k - 1].roof : [];
  p.shapes("A-BEYOND", below, { w: 0.13, dash: "2 1" });
  for (const r of below) {
    const b = boxOf([r[0]]);
    const inside = fl.rooms.some((q) => q.kind === "terrace" && inRing([q.clear[0] + q.clear[2] / 2, q.clear[1] + q.clear[3] / 2], r[0]));
    if (!inside && (b.x1 - b.x0) * p.mm > 16 && (b.y1 - b.y0) * p.mm > 6) p.text((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, "Roof of the floor below", { size: 1.8, at: "middle", rot: b.y1 - b.y0 > b.x1 - b.x0 ? 90 : 0, ink: "#7c848b" });
  }
  if (k === 0) for (const m of f.marks.filter((m) => m.kind === "car" && inShapes([m.x, m.y], f.ground))) drawMark(p, m, false);
  fl.fixtures.forEach((o) => fixture(p, o));
  p.shapes("A-SLAB", fl.covered, { w: 0.2 });
  fl.low.forEach((w) => p.path("A-WALL", [w.polygon], { w: 0.2, fill: "#ffffff" }));
  p.shapes("A-WALL", fl.walls, { w: 0.35, fill: s.red ? "#e58078" : "#b9bec3" });
  fl.columns.forEach((c) => p.path("A-COLUMN", [c], { w: 0.25, fill: "#15191d" }));
  for (const x of fl.stairs) stair(p, x, fl.storeys[0].number <= 0);
  openings(p, fl);
  // sunshades over outside windows
  if (f.heights.shade > 0)
    for (const o of fl.openings.filter((o) => o.outside && (o.kind === "window" || o.kind === "ventilator") && (o.rooms[0] === null || o.rooms[1] === null))) {
      const out = o.rooms[0] === null ? 1 : -1;
      const L = dist(o.a, o.b);
      const d: P2 = [(o.b[0] - o.a[0]) / L, (o.b[1] - o.a[1]) / L];
      const [a, b] = [add(o.a, d, -0.15), add(o.b, d, 0.15)];
      const [n0, n1] = [(o.thickness / 2) * out, (o.thickness / 2 + f.heights.shade) * out];
      p.path("A-BEYOND", [[add(a, o.into, n0), add(a, o.into, n1), add(b, o.into, n1), add(b, o.into, n0)]], { closed: false, w: 0.12, dash: "1 0.7" });
    }
  for (const r of fl.rooms) {
    if (r.kind === "duct" || r.kind === "lift") {
      const [x, y, w, d] = r.clear;
      p.line("A-ROOM", [x, y], [x + w, y + d], { w: 0.12 });
      p.line("A-ROOM", [x, y + d], [x + w, y], { w: 0.12 });
    }
    const [x, y, w, d] = r.clear;
    const [cx, cy] = [x + w / 2, y + d / 2];
    if (r.kind === "staircase") continue;
    const name = roomName(fl, r);
    const upright = d > w * 1.6 && textWidth(name, 2.2, true) > w * p.mm - 2;
    const room = (upright ? d : w) * p.mm - 2;
    const high = (upright ? w : d) * p.mm - 1.5;
    const size = Math.max(1.35, Math.min(2.5, room / Math.max(textWidth(name, 1, true), 1), high / 4.4));
    const lines = [{ s: name, size, bold: true }, { s: `${num(w)} × ${num(d)}`, size: size * 0.92 }];
    if (high > size * 5.5) lines.push({ s: `${num(r.area)} m²`, size: size * 0.86 });
    p.block(cx, cy, lines, { rot: upright ? 90 : 0, layer: "A-ROOM", halo: true });
  }
  const b = boxOf(fl.covered.map((q) => q[0]));
  for (const l of lines) {
    const [lo, hi] = l.alongY ? [b.y0, b.y1] : [b.x0, b.x1];
    const at = (v: number): P2 => (l.alongY ? [l.at, v] : [v, l.at]);
    for (const [e, o] of [[lo, -1], [hi, 1]]) {
      const q = e + o * p.u(21);
      p.line("A-SECTION", at(e + o * p.u(2)), at(q), { w: 0.4, dash: "3.5 1 0.6 1" });
      const tip = at(q);
      const v = l.up ? 1 : -1;
      const side: P2 = l.alongY ? [v, 0] : [0, v];
      p.path("A-SECTION", [[add(tip, side, p.u(3)), add(tip, l.alongY ? [0, 1] : [1, 0], p.u(1.3)), add(tip, l.alongY ? [0, -1] : [-1, 0], p.u(1.3))]], { w: 0.2, fill: "#a3271c" });
      const w = add(at(q + o * p.u(2.4)), [0, -1], p.u(1));
      p.text(w[0], w[1], l.name, { size: 3, bold: true, at: "middle", ink: "#a3271c", layer: "A-SECTION" });
    }
  }
  around(p, fl);
  northArrow(p, b.x1 + p.u(24), b.y1 + p.u(14), f.north ?? 0, 6);
  return view(`plan-${fl.key}`, `${fl.name} plan`, "plan", den, p, `Covered area ${num(fl.areas.covered)} m²${fl.storeys.length > 1 ? " each" : ""}`);
}

export function terracePlan(f: Facts, s: Setup): View {
  const den = planScale(f, s);
  const p = new Pen(1000 / den);
  const top = f.floors[f.floors.length - 1];
  const t = 0.15;
  p.shapes("A-WALL", top.covered, { w: 0.4 });
  // the parapet runs inside the outline
  for (const q of top.covered) for (const r of q) p.path("A-WALL", [inset(calm(r, 0.25), t)], { w: 0.25 });
  const b = boxOf(top.covered.map((q) => q[0]));
  const [w, h] = [b.x1 - b.x0, b.y1 - b.y0];
  const m = f.mumty ? boxOf([f.mumty]) : null;
  if (f.mumty && m) {
    p.path("A-WALL", [f.mumty, inset(f.mumty, 0.15).slice().reverse()], { w: 0.3, fill: s.red ? "#e58078" : "#b9bec3" });
    const st = top.stairs[0];
    if (st) stair(p, { ...st, up: false, down: true }, false);
    p.text((m.x0 + m.x1) / 2, m.y0 - p.u(3), "STAIR ROOM", { size: 2, bold: true, at: "middle", halo: true });
  }
  // rain water to the corners, 1 in 100
  const free = (q: P2) => !(m && q[0] > m.x0 - 0.4 && q[0] < m.x1 + 0.4 && q[1] > m.y0 - 0.4 && q[1] < m.y1 + 0.4) && inShapes(q, top.covered);
  const corners: P2[] = [[b.x0 + 0.4, b.y0 + 0.4], [b.x1 - 0.4, b.y0 + 0.4], [b.x1 - 0.4, b.y1 - 0.4], [b.x0 + 0.4, b.y1 - 0.4]];
  const c: P2 = [b.x0 + w / 2, b.y0 + h / 2];
  for (const q of corners.filter(free)) {
    p.circle("P-DRAIN", q[0], q[1], p.u(0.9), { w: 0.3 });
    p.text(q[0] + (q[0] < c[0] ? 1 : -1) * p.u(1.8), q[1] - p.u(0.7), "RWP", { size: 1.7, at: q[0] < c[0] ? "start" : "end", ink: "#a3271c", halo: true });
    const a = add(q, [c[0] - q[0], c[1] - q[1]], 0.6);
    const e = add(q, [c[0] - q[0], c[1] - q[1]], 0.22);
    if (!free(a)) continue;
    const L = dist(a, e);
    const d: P2 = [(e[0] - a[0]) / L, (e[1] - a[1]) / L];
    p.line("A-ROOM", a, e, { w: 0.2 });
    p.path("A-ROOM", [[e, add(add(e, d, -p.u(2.2)), [-d[1], d[0]], p.u(0.7)), add(add(e, d, -p.u(2.2)), [d[1], -d[0]], p.u(0.7))]], { w: 0.1, fill: "#15191d" });
    const z = mid(a, e);
    let rot = (Math.atan2(d[1], d[0]) * 180) / Math.PI;
    if (rot > 90) rot -= 180;
    if (rot <= -90) rot += 180;
    p.text(z[0], z[1] + p.u(1), "1:100", { size: 1.7, rot, at: "middle", halo: true });
  }
  // the tank over the stair room, else beside it
  if (s.tank_litres) {
    const side = Math.sqrt(s.tank_litres / 1000 / 1);
    const [tx, ty] = m ? [(m.x0 + m.x1) / 2 - side / 2, m.y1 - side - 0.3] : [b.x0 + w / 2 - side / 2, b.y0 + h / 2 + 0.6];
    p.rect("A-FIXTURE", tx, ty, side, side, { w: 0.2, dash: "1.2 0.7" });
    p.block(tx + side / 2, ty + side / 2, [{ s: "WATER TANK", size: 1.7, bold: true }, { s: `${num(s.tank_litres, 0)} litres`, size: 1.6 }], { halo: true });
  }
  if (s.solar) {
    const at = ([[b.x1 - 2.6, b.y0 + 1], [b.x0 + 0.6, b.y0 + 1], [b.x1 - 2.6, b.y1 - 2], [b.x0 + 0.6, b.y1 - 2]] as P2[]).find((q) => free(q) && free([q[0] + 2, q[1] + 1]));
    if (at) {
      p.rect("A-FIXTURE", at[0], at[1], 2, 1, { w: 0.2 });
      for (let i = 1; i < 4; i++) p.line("A-FIXTURE", [at[0] + i / 2, at[1]], [at[0] + i / 2, at[1] + 1], { w: 0.12 });
      p.text(at[0] + 1, at[1] - p.u(2.2), "SOLAR HEATER", { size: 1.7, at: "middle", halo: true });
    }
  }
  p.text(c[0], (m && c[0] > m.x0 && c[0] < m.x1 && c[1] > m.y0 && c[1] < m.y1 ? m.y0 - p.u(9) : c[1]) - p.u(4.5), "OPEN TERRACE", { size: 2.5, bold: true, at: "middle", halo: true });
  p.dim([b.x1, b.y0], [b.x0, b.y0], 7, { size: 2.3, ext: 5 });
  p.dim([b.x0, b.y0], [b.x0, b.y1], 7, { size: 2.3, ext: 5 });
  northArrow(p, b.x1 + p.u(12), b.y1 + p.u(4), f.north ?? 0, 6);
  return view("plan-roof", "Terrace plan", "plan", den, p, `${num(shapesArea(top.covered))} m², parapet ${num(f.heights.parapet)} m high`);
}

/** A ring moved inwards; anticlockwise ones shrink, holes grow. */
/** A ring without steps smaller than `t`: a thin line inside would cross itself there. */
function calm(r: Ring, t: number): Ring {
  let o = r;
  for (let turn = 0; turn < r.length && o.length > 4; turn++) {
    const n = o.length;
    const i = o.findIndex((q, k) => dist(q, o[(k + 1) % n]) < t);
    if (i < 0) break;
    const [a, b, d] = [o[(i + n - 1) % n], o[i], o[(i + 2) % n]];
    const L = dist(a, b) || 1;
    const u: P2 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
    // the next side moves onto the line of the one before
    const moved = add(a, u, (d[0] - a[0]) * u[0] + (d[1] - a[1]) * u[1]);
    o = o.map((q, k) => (k === (i + 2) % n ? moved : q)).filter((_, k) => k !== i && k !== (i + 1) % n);
  }
  return o;
}

export function inset(r: Ring, t: number): Ring {
  const n = r.length;
  return r.map((q, i) => {
    const a = r[(i + n - 1) % n];
    const b = r[(i + 1) % n];
    const u = (x: P2, y: P2): P2 => { const L = dist(x, y) || 1; return [(y[0] - x[0]) / L, (y[1] - x[1]) / L]; };
    const [d, e] = [u(a, q), u(q, b)];
    const [m, k]: [P2, P2] = [[-d[1], d[0]], [-e[1], e[0]]];
    const c = 1 + m[0] * k[0] + m[1] * k[1];
    if (Math.abs(c) < 0.05) return add(q, m, t);
    return [q[0] + ((m[0] + k[0]) * t) / c, q[1] + ((m[1] + k[1]) * t) / c];
  });
}

export { roomName, SIDES };
