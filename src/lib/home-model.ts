// A small model of a building, drawn on canvas from its real floor plans. Light
// enough for every card of a list; the studio has the full 3D view.
import type { FloorPlan, Point, Room } from "./types";
import { openingInterval, planBBox, wallLength, wallSegmentPolygon } from "./geometry";

type Rgb = [number, number, number];
export type Light = "day" | "night";

const STOREY = 3;
const WALL = 2.75;
const COS = Math.cos(Math.PI / 6);
/** More floors than this add nothing to a small picture. */
const MOST = 8;

interface Paint {
  wall: [top: Rgb, lit: Rgb, shade: Rgb];
  slab: [top: Rgb, lit: Rgb, shade: Rgb];
  lawn: [top: Rgb, lit: Rgb, shade: Rgb];
  tree: [Rgb, Rgb];
  glass: string;
  glow: string | null;
  /** How much of a colour is left, and what it leans to. */
  dim: number;
  tint: Rgb;
}
const PAINT: Record<Light, Paint> = {
  day: {
    wall: [[255, 255, 255], [246, 241, 230], [214, 206, 190]],
    slab: [[232, 228, 218], [205, 199, 186], [178, 171, 157]],
    lawn: [[190, 212, 156], [160, 184, 126], [136, 160, 104]],
    tree: [[142, 178, 98], [92, 132, 66]],
    glass: "rgba(112,170,214,0.85)",
    glow: null,
    dim: 1,
    tint: [0, 0, 0],
  },
  night: {
    wall: [[186, 194, 214], [118, 128, 154], [78, 87, 112]],
    slab: [[96, 104, 126], [70, 78, 100], [52, 59, 80]],
    lawn: [[62, 88, 82], [44, 66, 66], [34, 52, 56]],
    tree: [[70, 104, 88], [38, 62, 62]],
    glass: "rgba(255,214,120,0.96)",
    glow: "rgba(255,196,84,0.9)",
    dim: 0.62,
    tint: [46, 54, 84],
  },
};

const FLOOR: Record<string, Rgb> = {
  living: [243, 224, 184], hall: [243, 224, 184], dining: [240, 214, 178], bedroom: [201, 217, 236], kitchen: [242, 200, 174],
  toilet: [190, 226, 220], bathroom: [190, 226, 220], pooja: [246, 214, 146], study: [216, 208, 234], balcony: [214, 222, 200],
  terrace: [214, 222, 200], verandah: [224, 218, 200], parking: [208, 207, 202], staircase: [222, 218, 208],
};
const PLAIN: Rgb = [232, 226, 212];

/** Height and colour of library pieces; what is not here is a low grey box. */
const PIECES: [prefix: string, height: number, colour: Rgb][] = [
  ["compound-wall", 1.1, [238, 232, 218]], ["fence", 1, [170, 150, 120]], ["gate", 1.2, [70, 74, 80]], ["pillar", 1.6, [220, 212, 196]],
  ["driveway", 0.03, [205, 198, 186]], ["parking-bay", 0.03, [205, 198, 186]], ["footpath", 0.03, [214, 208, 196]], ["ramp", 0.12, [205, 198, 186]],
  ["car", 1.3, [66, 88, 122]], ["pool", 0.05, [106, 190, 214]], ["lawn", 0.03, [176, 204, 138]], ["hedge", 0.8, [116, 154, 82]], ["flower", 0.3, [226, 134, 122]],
  ["sofa", 0.7, [126, 140, 122]], ["armchair", 0.7, [126, 140, 122]], ["bed", 0.55, [250, 246, 238]], ["wardrobe", 2, [186, 150, 110]], ["dining", 0.75, [176, 134, 92]],
  ["counter", 0.9, [120, 126, 128]], ["island", 0.9, [120, 126, 128]], ["fridge", 1.7, [190, 196, 200]], ["tv-unit", 0.5, [150, 116, 82]], ["bookshelf", 1.8, [170, 132, 94]],
  ["stair", 1.4, [200, 192, 176]], ["lift", 2.2, [168, 172, 178]], ["water-tank", 1.4, [44, 48, 54]], ["pergola", 2.4, [160, 122, 84]],
];
const SKIP = /^(rug|wall-art|geyser|manhole|sump|septic|borewell|sink|hob|shower|floor-lamp|street-light)/;

export interface HomeShape {
  floors: FloorPlan[];
  /** What the model stands on, and turns around. */
  base: { x0: number; y0: number; x1: number; y1: number };
  mid: Point;
  height: number;
  /** How thick the ground is drawn. */
  ground: number;
}

/** null while nothing is drawn yet. */
export function homeShape(plans: FloorPlan[]): HomeShape | null {
  const drawn = plans.filter((p) => p.walls.length > 0);
  if (!drawn.length) return null;
  const floors = drawn.flatMap((p) => Array.from({ length: Math.max(1, Math.min(p.levels, MOST)) }, () => p)).slice(0, MOST);
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const p of drawn) {
    const b = planBBox({ ...p, annotations: [], objects: p === drawn[0] ? (p.objects ?? []).filter((o) => /^(compound|gate|car|driveway)/.test(o.item)) : [] });
    if (b) [x0, y0, x1, y1] = [Math.min(x0, b.minX), Math.min(y0, b.minY), Math.max(x1, b.maxX), Math.max(y1, b.maxY)];
  }
  // a bare house gets a strip of ground around it
  const rim = (drawn[0].objects ?? []).some((o) => o.item === "compound-wall") ? 0.4 : Math.max(1.2, Math.min(x1 - x0, y1 - y0) * 0.14);
  const base = { x0: x0 - rim, y0: y0 - rim, x1: x1 + rim, y1: y1 + rim };
  return { floors, base, mid: { x: (base.x0 + base.x1) / 2, y: (base.y0 + base.y1) / 2 }, height: floors.length * STOREY, ground: Math.min(0.7, Math.max(x1 - x0, y1 - y0) * 0.05) };
}

export interface View {
  /** Turn around the middle, radians. */
  angle: number;
  scale: number;
  x: number;
  y: number;
}

/** Fits the model into a frame; `any`: at every angle, for a model that turns. */
export function fitView(s: HomeShape, w: number, h: number, angle: number, any = false): View {
  const { base, mid } = s;
  let half = 0;
  let deep = 0;
  if (any) {
    const r = Math.hypot(base.x1 - base.x0, base.y1 - base.y0) / 2;
    half = r * Math.SQRT2 * COS;
    deep = r * Math.SQRT2 * 0.5;
  } else {
    for (const [x, y] of [[base.x0, base.y0], [base.x1, base.y0], [base.x1, base.y1], [base.x0, base.y1]]) {
      const [a, b] = turn(x - mid.x, y - mid.y, angle);
      half = Math.max(half, Math.abs((a + b) * COS));
      deep = Math.max(deep, Math.abs((a - b) / 2));
    }
  }
  const tall = deep * 2 + s.height + s.ground;
  // a small margin, so that no edge touches the frame
  const scale = Math.min((w - 4) / (half * 2), (h - 4) / tall);
  // the walls rise above the back corner only in part: centre what is seen
  return { angle, scale, x: w / 2, y: h / 2 + ((s.height - s.ground) * scale) / 2 };
}

function turn(dx: number, dy: number, a: number): [number, number] {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [dx * c - dy * s, dx * s + dy * c];
}

const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const css = (c: Rgb): string => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;

/** Draws one floor (0 = ground, with the plot). The canvas is in CSS pixels. */
export function drawFloor(ctx: CanvasRenderingContext2D, s: HomeShape, n: number, v: View, light: Light): void {
  const plan = s.floors[n];
  const paint = PAINT[light];
  const lift = n * STOREY;
  const c = Math.cos(v.angle);
  const sn = Math.sin(v.angle);
  const at = (x: number, y: number, z: number): [number, number] => {
    const dx = x - s.mid.x;
    const dy = y - s.mid.y;
    const a = dx * c - dy * sn;
    const b = dx * sn + dy * c;
    return [v.x + (a + b) * COS * v.scale, v.y + ((a - b) / 2 - z - lift) * v.scale];
  };
  const depth = (x: number, y: number) => (x - s.mid.x) * (c - sn) - (y - s.mid.y) * (sn + c);
  const soft = (k: Rgb): Rgb => mix(paint.tint, k, paint.dim);

  const fill = (pts: [number, number][], colour: string) => {
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
    ctx.closePath();
    ctx.fillStyle = colour;
    ctx.fill();
    // closes the hairline between neighbours
    ctx.strokeStyle = colour;
    ctx.lineWidth = 0.6;
    ctx.stroke();
  };
  /** The sides that face the viewer. */
  const sides = (poly: Point[], z0: number, z1: number, lit: Rgb, shade: Rgb, glass?: string) => {
    let area = 0;
    for (let i = 0; i < poly.length; i++) {
      const q = poly[(i + 1) % poly.length];
      area += poly[i].x * q.y - q.x * poly[i].y;
    }
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i];
      const q = poly[(i + 1) % poly.length];
      const k = area > 0 ? 1 : -1;
      const len = Math.hypot(q.x - p.x, q.y - p.y);
      if (len < 1e-4) continue;
      const nx = (k * (q.y - p.y)) / len;
      const ny = (-k * (q.x - p.x)) / len;
      const a = nx * c - ny * sn;
      const b = nx * sn + ny * c;
      if (a - b <= 0.001) continue;
      // light comes from the front left
      fill([at(p.x, p.y, z0), at(q.x, q.y, z0), at(q.x, q.y, z1), at(p.x, p.y, z1)], glass ?? css(mix(lit, shade, Math.min(1, Math.max(0, a)))));
    }
  };
  const solid = (poly: Point[], z0: number, z1: number, [top, lit, shade]: [Rgb, Rgb, Rgb]) => {
    sides(poly, z0, z1, lit, shade);
    fill(poly.map((p) => at(p.x, p.y, z1)), css(top));
  };

  if (n === 0) {
    const { x0, y0, x1, y1 } = s.base;
    solid([{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }], -s.ground, -0.05, paint.lawn);
  }

  // floors of the rooms on their slab
  const rooms = plan.rooms.filter((r) => r.polygon.length >= 3);
  for (const r of rooms) sides(r.polygon, -0.25, 0, paint.slab[1], paint.slab[2]);
  for (const w of plan.walls) if (wallLength(w) > 0) solid(wallSegmentPolygon(w, 0, wallLength(w)), -0.25, 0, paint.slab);
  for (const r of rooms) {
    const lit = light === "night" && !/balcony|terrace|parking/.test(r.kind);
    const colour = floorColour(r);
    fill(r.polygon.map((p) => at(p.x, p.y, 0)), css(lit ? mix(colour, [255, 198, 104], 0.45) : soft(colour)));
  }

  // everything that stands, from the back to the front
  const things: { d: number; draw: () => void }[] = [];
  for (const w of plan.walls) {
    const len = wallLength(w);
    if (len <= 0) continue;
    const high = Math.min(w.height ?? WALL, WALL);
    const holes = plan.openings.filter((o) => o.wall_id === w.id).map((o) => ({ ...openingInterval(o, len), o })).sort((a, b) => a.from - b.from);
    const cuts = [0, len, ...holes.flatMap((h) => [h.from, h.to])].sort((a, b) => a - b);
    for (let i = 0; i + 1 < cuts.length; i++) {
      const from = cuts[i];
      const to = cuts[i + 1];
      if (to - from < 0.01) continue;
      const hole = holes.find((h) => (from + to) / 2 > h.from && (from + to) / 2 < h.to)?.o;
      const parts = Math.max(1, Math.ceil((to - from) / 1.4));
      for (let k = 0; k < parts; k++) {
        const poly = wallSegmentPolygon(w, from + ((to - from) * k) / parts, from + ((to - from) * (k + 1)) / parts);
        const mx = poly.reduce((t, p) => t + p.x, 0) / poly.length;
        const my = poly.reduce((t, p) => t + p.y, 0) / poly.length;
        things.push({
          d: depth(mx, my),
          draw: () => {
            if (!hole) return solid(poly, 0, high, paint.wall);
            const door = hole.kind === "door" || hole.kind === "opening" || hole.kind === "sliding_door";
            const sill = door ? 0 : Math.min(hole.sill ?? 0.9, high - 0.4);
            const head = Math.min(sill + (hole.height ?? (door ? 2.1 : 1.2)), high - 0.12);
            if (sill > 0.02) sides(poly, 0, sill, paint.wall[1], paint.wall[2]);
            if (!door || hole.kind === "sliding_door") {
              if (paint.glow && w.kind === "external") {
                ctx.shadowColor = paint.glow;
                ctx.shadowBlur = 0.7 * v.scale;
              }
              sides(poly, sill, head, paint.wall[1], paint.wall[2], paint.glass);
              ctx.shadowBlur = 0;
            }
            solid(poly, head, high, paint.wall);
          },
        });
      }
    }
  }
  const pieces = plan.objects ?? [];
  for (const o of pieces) {
    if (SKIP.test(o.item)) continue;
    if (/^(tree|palm|shrub|planter|tulsi)/.test(o.item)) {
      const big = /^(tree|palm)/.test(o.item);
      things.push(tree(o.x, o.y, big ? Math.min(1.7, Math.max(0.9, o.width / 2)) : 0.4, big ? 1.5 : 0.1));
      continue;
    }
    const [, h, colour] = PIECES.find(([p]) => o.item.startsWith(p)) ?? ["", 0.6, [196, 190, 178] as Rgb];
    const base = soft(colour);
    const t = (o.rotation * Math.PI) / 180;
    const parts = Math.max(1, Math.ceil(o.width / 2.6));
    for (let k = 0; k < parts; k++) {
      const u0 = -o.width / 2 + (o.width * k) / parts;
      const u1 = -o.width / 2 + (o.width * (k + 1)) / parts;
      const poly = [[u0, -o.depth / 2], [u1, -o.depth / 2], [u1, o.depth / 2], [u0, o.depth / 2]].map(([a, b]) => ({ x: o.x + a * Math.cos(t) - b * Math.sin(t), y: o.y + a * Math.sin(t) + b * Math.cos(t) }));
      const mx = (poly[0].x + poly[2].x) / 2;
      const my = (poly[0].y + poly[2].y) / 2;
      const flat = h < 0.1;
      things.push({
        d: flat ? -1e6 : depth(mx, my),
        draw: () => {
          solid(poly, 0, h, [mix(base, [255, 255, 255], light === "day" ? 0.22 : 0.08), base, mix(base, [0, 0, 0], 0.22)]);
          if (o.item.startsWith("car")) {
            const roof = poly.map((p) => ({ x: o.x + (p.x - o.x) * 0.78, y: o.y + (p.y - o.y) * 0.52 }));
            solid(roof, h * 0.7, h * 1.12, [mix(base, [255, 255, 255], 0.35), mix(base, [20, 26, 34], 0.55), mix(base, [20, 26, 34], 0.7)]);
          }
        },
      });
    }
  }
  // a little green in the free corners of the plot
  if (n === 0 && !pieces.some((o) => /^(tree|palm)/.test(o.item))) {
    const { x0, y0, x1, y1 } = s.base;
    const taken = [...plan.walls.flatMap((w) => [w.start, w.end]), ...pieces.filter((o) => !/^compound/.test(o.item)).map((o) => ({ x: o.x, y: o.y }))];
    for (const [x, y] of [[x0 + 1.5, y1 - 1.5], [x1 - 1.5, y1 - 1.5], [x0 + 1.5, y0 + 1.6], [x1 - 1.5, y0 + 1.6]]) {
      if (taken.every((p) => Math.hypot(p.x - x, p.y - y) > 2.8)) things.push(tree(x, y, 1.25, 1.4));
    }
  }
  things.sort((a, b) => a.d - b.d);
  for (const t of things) t.draw();

  function tree(x: number, y: number, r: number, trunk: number) {
    return {
      d: depth(x, y),
      draw: () => {
        const [fx, fy] = at(x, y, 0);
        const [tx, ty] = at(x, y, trunk + r * 0.8);
        const px = r * v.scale;
        ctx.fillStyle = "rgba(20,30,20,0.16)";
        ctx.beginPath();
        ctx.ellipse(fx + px * 0.35, fy, px, px * 0.5, 0, 0, 7);
        ctx.fill();
        ctx.strokeStyle = css(soft([122, 96, 70]));
        ctx.lineWidth = Math.max(1, 0.16 * v.scale);
        ctx.beginPath();
        ctx.moveTo(fx, fy);
        ctx.lineTo(tx, ty);
        ctx.stroke();
        const g = ctx.createRadialGradient(tx - px * 0.35, ty - px * 0.4, px * 0.1, tx, ty, px * 1.05);
        g.addColorStop(0, css(paint.tree[0]));
        g.addColorStop(1, css(paint.tree[1]));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(tx, ty, px, 0, 7);
        ctx.fill();
      },
    };
  }
}

function floorColour(r: Room): Rgb {
  return FLOOR[r.kind] ?? PLAIN;
}
