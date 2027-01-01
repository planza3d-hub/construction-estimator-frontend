"use client";
// First-person walkthrough: eye-level camera inside a storey.
// Click the floor to walk there (routed through doorways) · click an item,
// door or window to go and look at it · drag to look · scroll / W S to walk ·
// A D to side-step · Q E to turn · Shift to run. Walls block you, doorways let
// you through, tall furniture and site items are solid.
import * as React from "react";
import * as THREE from "three";
import { ease, wantShadows } from "@/components/plan3d/light-fade";
import type { Lamps } from "./room-interior";
import { useFrame, useThree } from "@react-three/fiber";
import type { FloorPlan, Point, Room, RoomDesign } from "@/lib/types";
import { pointInPolygon, polygonArea, polygonCentroid, projectOnSegment, wallLength } from "@/lib/geometry";
import { toLocal } from "@/lib/design/render2d";
import { catalogItem } from "@/lib/design/catalog";
import { designOf } from "@/lib/design/room-design";
import { LAMP, ceilingPlan, featureOf } from "@/components/plan3d/room-surfaces";
import type { Storey } from "@/lib/design/storeys";
import { DEFAULT_HEIGHTS, DOOR_OPEN } from "@/components/plan3d/model";
import { forwardOf, yawOf, type WalkHover, type WalkNav } from "./walk-nav";
import { WalkStride, lookAhead, turnTowards } from "./walk-stride";

import { EYE_HEIGHT as EYE, courtEntry, eyeAt, isDeck, straightFlight, stairStep } from "./walk-eye";
const RADIUS = 0.22;
/** Clearance to an open door leaf: you brush past it, as in real life. */
const LEAF = 0.1;
const WALK = 1.5; // m/s
/** Scroll: one mouse-wheel notch walks this far (m); pending scroll never runs further than MAX_PUSH. */
const STEP = 0.5;
const MAX_PUSH = 2.5;
/** Lens: natural eye-level view, and the Ctrl+scroll / pinch zoom range (vertical fov, degrees). */
const WALK_FOV = 62;
const MIN_FOV = 25;
const MAX_FOV = 90;
const PASSABLE = new Set(["door", "sliding_door", "opening"]);
const FLAT = /^(rug|lawn|driveway|footpath|parking-bay|flower-bed|manhole|rainwater-pit|stair-|septic|sump)/;

interface Obstacles {
  floor?: (p: Point) => boolean;
  walls: { a: Point; b: Point; r: number; gaps: [number, number][] }[];
  leaves: { a: Point; b: Point }[];
  boxes: { o: NonNullable<FloorPlan["objects"]>[number] }[];
}

function obstaclesOf(plan: FloorPlan, plinth: number) {
  const walls = plan.walls.map((w) => {
    const gaps = plan.openings
      .filter((o) => o.wall_id === w.id && PASSABLE.has(o.kind))
      .map((o) => [o.position - o.width / 2 + RADIUS * 0.6, o.position + o.width / 2 - RADIUS * 0.6] as [number, number])
      .filter(([a, b]) => b > a);
    return { a: w.start, b: w.end, r: w.thickness / 2 + RADIUS, gaps };
  });
  const decks = (plan.objects ?? []).filter(o => isDeck(o, plinth) && !plan.rooms.some(r => pointInPolygon(o, r.polygon)));
  const boxes = (plan.objects ?? [])
    .filter((o) => {
      const it = catalogItem(o.item);
      const h = o.height ?? it?.h ?? 0;
      const base = o.elevation ?? it?.elev ?? 0;
      if (decks.includes(o)) return false;
      // A roof drawn above open ground has posts of its own.
      if (o.item === "custom-piece" && o.parts?.length && o.parts.every(p => p.y + base >= EYE + plinth + 0.1)) return false;
      return h >= 0.35 && base < 1.2 && !FLAT.test(o.item);
    })
    .map(o => ({ o: /^(tree|tree-small|palm)$/.test(o.item)
      ? { ...o, width: Math.min(.38, o.width), depth: Math.min(.38, o.depth) } : o }));
  // open door leaves (hinged at the start jamb, as drawn in 3D)
  const byId = new Map(plan.walls.map((w) => [w.id, w]));
  const leaves = plan.openings
    .filter((o) => o.kind === "door")
    .flatMap((o) => {
      const w = byId.get(o.wall_id);
      if (!w) return [];
      const L = wallLength(w) || 1;
      const u = { x: (w.end.x - w.start.x) / L, y: (w.end.y - w.start.y) / L };
      const nrm = { x: -u.y, y: u.x };
      const a0 = o.position - o.width / 2 + 0.04;
      const hinge = { x: w.start.x + u.x * a0 + (nrm.x * w.thickness) / 2, y: w.start.y + u.y * a0 + (nrm.y * w.thickness) / 2 };
      const open = DOOR_OPEN;
      const dir = { x: u.x * Math.cos(open) + nrm.x * Math.sin(open), y: u.y * Math.cos(open) + nrm.y * Math.sin(open) };
      const len = o.width - 0.08;
      return [{ a: hinge, b: { x: hinge.x + dir.x * len, y: hinge.y + dir.y * len } }];
    });
  return { walls, boxes, leaves, decks };
}

function onUpperFloor(plan: FloorPlan, p: Point) {
  // Rooms stop at the wall finish. Keep the short gap between two rooms
  // walkable at the threshold, but never step out over the open courtyard.
  return plan.rooms.some(r => pointInPolygon(p, r.polygon) ||
    r.polygon.some((a, i) => projectOnSegment(p, a, r.polygon[(i+1)%r.polygon.length]).distance < .125));
}

function blocked(p: Point, ob: Obstacles): boolean {
  if (ob.floor && !ob.floor(p)) return true;
  for (const w of ob.walls) {
    const pr = projectOnSegment(p, w.a, w.b);
    if (pr.distance >= w.r) continue;
    if (w.gaps.some(([a, b]) => pr.along > a && pr.along < b)) continue;
    return true;
  }
  for (const l of ob.leaves) if (projectOnSegment(p, l.a, l.b).distance < LEAF) return true;
  for (const { o } of ob.boxes) {
    const l = toLocal(o, p);
    if (Math.abs(l.x) < o.width / 2 + RADIUS * 0.5 && Math.abs(l.y) < o.depth / 2 + RADIUS * 0.5) return true;
  }
  return false;
}

/** Direction with the longest clear view from p (so you arrive looking into the space, not at a wall). */
function bestView(p: Point, ob: Obstacles): number {
  let best = 0;
  let bestD = -1;
  for (let i = 0; i < 24; i++) {
    const yaw = (i / 24) * Math.PI * 2;
    const f = { x: -Math.sin(yaw), y: Math.cos(yaw) };
    let d = 0;
    while (d < 12 && !blocked({ x: p.x + f.x * (d + 0.2), y: p.y + f.y * (d + 0.2) }, ob)) d += 0.2;
    if (d > bestD) [best, bestD] = [yaw, d];
  }
  return best;
}

/** What you come to see in a room counts more than tall boxes beside it. */
const WORTH: Record<string, number> = { counter: 2, island: 2.5, "tall-unit": 0.6, chimney: 0.5, "bar-stool": 0.3, hob: 2, sink: 2, fridge: 0.5, wc: 7, "wc-indian": 7, basin: 6, vanity: 4, shower: 0.4, wardrobe: 0.6 };

/** Horizontal angle the lens covers on a typical wide view. */
const VIEW = (84 * Math.PI) / 180;

/** Everything that blocks the view at eye level: walls, open door leaves, wardrobes and the like. */
function sightBlockers(plan: FloorPlan, ob: Obstacles): [Point, Point][] {
  const out: [Point, Point][] = [...plan.walls.map((w) => [w.start, w.end] as [Point, Point]), ...ob.leaves.map((l) => [l.a, l.b] as [Point, Point])];
  for (const { o } of ob.boxes) {
    if ((o.height ?? catalogItem(o.item)?.h ?? 0) < 1.35 || o.item === "shower") continue; // shower screens are glass
    const a = (o.rotation * Math.PI) / 180;
    const at = (x: number, y: number) => ({ x: o.x + x * Math.cos(a) - y * Math.sin(a), y: o.y + x * Math.sin(a) + y * Math.cos(a) });
    const [w, d] = [o.width * 0.46, o.depth * 0.46];
    out.push([at(-w, -d), at(w, d)], [at(-w, d), at(w, -d)]);
  }
  return out;
}

/** Distance from p along d to the first thing that blocks the view, up to max. */
function sightLine(p: Point, d: Point, sight: [Point, Point][], max: number): number {
  let best = max;
  for (const [a, b] of sight) {
    const ex = b.x - a.x;
    const ey = b.y - a.y;
    const den = d.x * ey - d.y * ex;
    if (Math.abs(den) < 1e-9) continue;
    const qx = a.x - p.x;
    const qy = a.y - p.y;
    const t = (qx * ey - qy * ex) / den;
    const u = (qx * d.y - qy * d.x) / den;
    if (t > 0 && t < best && u >= 0 && u <= 1) best = t;
  }
  return best;
}

/**
 * How good the picture is from p looking along yaw: depth across the frame,
 * furniture in view at a comfortable distance, some daylight, and nothing
 * large right in front of the lens.
 */
function viewScore(p: Point, yaw: number, plan: FloorPlan, sight: [Point, Point][], deep = false): number {
  let depth = 0;
  let nearRays = 0;
  const RAYS = 7;
  for (let i = 0; i < RAYS; i++) {
    const a = yaw + ((i / (RAYS - 1)) * 2 - 1) * (VIEW / 2) * 0.9;
    const d = sightLine(p, forwardOf(a), sight, 6);
    depth += d;
    if (d < 1.2) nearRays++;
  }
  const ahead = sightLine(p, forwardOf(yaw), sight, 6);
  let score = (depth / RAYS) * 0.9 + Math.min(ahead, 4) * 0.5 - nearRays * 1.1;
  if (ahead < 1.4) score -= 3;
  // a passage has nothing to show but the way ahead: look along it or through a door
  if (deep) score += ahead * 1.6;
  const clear = (q: Point) => {
    const d = Math.hypot(q.x - p.x, q.y - p.y);
    return d < 0.05 || sightLine(p, { x: (q.x - p.x) / d, y: (q.y - p.y) / d }, sight, d) >= d - 0.45;
  };
  for (const o of plan.objects ?? []) {
    const d = Math.hypot(o.x - p.x, o.y - p.y);
    if (d > 8) continue;
    // a fridge or a wardrobe beside the lens must not fill the picture, even when its middle is outside it
    if (d < 2.6 && (o.elevation ?? 0) < 0.9 && (o.height ?? catalogItem(o.item)?.h ?? 0.5) > 1.2 && o.item !== "shower") {
      const l = toLocal(o, p);
      const near = Math.hypot(Math.max(0, Math.abs(l.x) - o.width / 2), Math.max(0, Math.abs(l.y) - o.depth / 2));
      if (near < 1.7) {
        const t = (o.rotation * Math.PI) / 180;
        const offs = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => {
          const [cx, cy] = [(i * o.width) / 2, (j * o.depth) / 2];
          return angleDiff(yawOf({ x: o.x + cx * Math.cos(t) - cy * Math.sin(t) - p.x, y: o.y + cx * Math.sin(t) + cy * Math.cos(t) - p.y }), yaw);
        });
        const [lo, hi] = [Math.min(...offs), Math.max(...offs)];
        const seen = hi - lo > Math.PI ? 0 : Math.max(0, Math.min(hi, VIEW * 0.6) - Math.max(lo, -VIEW * 0.6));
        score -= (seen / VIEW) * 12 * (2 - near);
      }
    }
    const off = Math.abs(angleDiff(yawOf({ x: o.x - p.x, y: o.y - p.y }), yaw));
    if (off > VIEW / 2 || !clear(o)) continue;
    const it = catalogItem(o.item);
    const h = o.height ?? it?.h ?? 0.5;
    if ((o.elevation ?? it?.elev ?? 0) > 1.5 || h < 0.05) continue;
    const size = Math.sqrt(o.width * o.depth * Math.max(0.4, h));
    const l = toLocal(o, p);
    const near = Math.hypot(Math.max(0, Math.abs(l.x) - o.width / 2), Math.max(0, Math.abs(l.y) - o.depth / 2));
    // a bed looks best from its foot, headboard in the picture
    const worth = (WORTH[o.item] ?? 1) * (/^(bed|sofa)-/.test(o.item) && l.y > -o.depth * 0.3 ? 0.25 : 1);
    if (near < 0.8 && h > 1.2) {
      score -= size * (o.item === "shower" ? 0.8 : 2.5);
      continue;
    }
    // it should fit the frame: not cut off at the side, not under your chin
    const half = Math.atan2(Math.max(o.width, o.depth) / 2, d);
    const fit = Math.min(1, Math.max(0.1, (VIEW / 2 - off + half * 0.3) / half));
    const drop = Math.atan2(EYE - (o.elevation ?? it?.elev ?? 0) - h / 2, d);
    score += size * worth * 1.9 * Math.cos(off) * fit * (drop > 0.75 ? 0.15 : drop > 0.62 ? 0.6 : 1) * (near < 0.5 ? 0.5 : 1);
  }
  for (const w of plan.walls)
    for (const o of plan.openings) {
      if (o.wall_id !== w.id || (o.kind !== "window" && o.kind !== "sliding_door")) continue;
      const L = wallLength(w) || 1;
      const q = { x: w.start.x + ((w.end.x - w.start.x) * o.position) / L, y: w.start.y + ((w.end.y - w.start.y) * o.position) / L };
      const off = Math.abs(angleDiff(yawOf({ x: q.x - p.x, y: q.y - p.y }), yaw));
      if (off < VIEW / 2 && clear(q)) score += 0.5 * Math.min(2, o.width) * Math.cos(off);
    }
  return score;
}

/** How far to look down from there: enough to see the low things in front of you. */
function viewPitch(p: Point, yaw: number, plan: FloorPlan, ob: Obstacles): number {
  const sight = sightBlockers(plan, ob);
  let sum = 0;
  let weight = 0;
  for (const o of plan.objects ?? []) {
    const d = Math.hypot(o.x - p.x, o.y - p.y);
    const dir = { x: o.x - p.x, y: o.y - p.y };
    if (d < 0.3 || d > 5 || Math.abs(angleDiff(yawOf(dir), yaw)) > VIEW / 2) continue;
    if (sightLine(p, { x: dir.x / d, y: dir.y / d }, sight, d) < d - 0.45) continue;
    const it = catalogItem(o.item);
    const h = o.height ?? it?.h ?? 0.5;
    if (h < 0.05 || (o.elevation ?? it?.elev ?? 0) > 1.5) continue;
    const w = Math.sqrt(o.width * o.depth) * (WORTH[o.item] ?? 1);
    sum += w * Math.atan2(EYE - (o.elevation ?? it?.elev ?? 0) - h / 2, d);
    weight += w;
  }
  return weight ? -Math.min(0.36, Math.max(0.05, (sum / weight) * 0.6)) : -0.05;
}

/** The spot and direction that show a room best (the corner a photographer would pick). */
function bestSpot(plan: FloorPlan, ob: Obstacles, ok: (q: Point) => boolean, around: Point[], deep = false): { p: Point; yaw: number } | null {
  const xs = around.map((q) => q.x);
  const ys = around.map((q) => q.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const step = Math.max(0.3, Math.max(x1 - x0, y1 - y0) / 14);
  const sight = sightBlockers(plan, ob);
  let best: { p: Point; yaw: number } | null = null;
  let bestS = -Infinity;
  for (let x = x0 + 0.25; x <= x1 - 0.2; x += step)
    for (let y = y0 + 0.25; y <= y1 - 0.2; y += step) {
      const p = { x, y };
      if (!ok(p) || blocked(p, ob)) continue;
      for (let i = 0; i < 24; i++) {
        const yaw = (i / 24) * Math.PI * 2;
        const s = viewScore(p, yaw, plan, sight, deep);
        if (s > bestS) [best, bestS] = [{ p, yaw }, s];
      }
    }
  return best;
}

/** Best viewpoint inside one room. */
function roomView(plan: FloorPlan, ob: Obstacles, room: FloorPlan["rooms"][number]) {
  const inside = (q: Point) => pointInPolygon(q, room.polygon);
  const stairs = (plan.objects ?? []).find((o) => o.item.startsWith("stair-") && inside(o));
  if (stairs) {
    // on the landing in front of the steps, not in the middle of them; the
    // flight that goes up starts at the left
    const a = (stairs.rotation * Math.PI) / 180;
    const x = stairs.item === "stair-dogleg" ? (stairs.width / 4) * (stairs.mirrored ? 1 : -1) : 0;
    const at = (y: number) => ({ x: stairs.x + x * Math.cos(a) - y * Math.sin(a), y: stairs.y + x * Math.sin(a) + y * Math.cos(a) });
    for (const d of [0.7, 0.5, 0.35]) {
      const p = at(-stairs.depth / 2 - d);
      if (inside(p) && !blocked(p, ob)) return { p, yaw: yawOf({ x: at(0).x - p.x, y: at(0).y - p.y }) };
    }
  }
  const bare = !(plan.objects ?? []).some((o) => (o.elevation ?? 0) < 1 && inside(o));
  return bestSpot(plan, ob, inside, room.polygon, bare);
}

/** In front of one piece of the room, far enough to see it whole. */
function viewOf(plan: FloorPlan, ob: Obstacles, room: FloorPlan["rooms"][number], main: string[]) {
  const o = (plan.objects ?? []).find((x) => (main.includes(x.item) || main.includes(x.label ?? "") || main.some((m) => x.item.startsWith(`${m}-`))) && pointInPolygon(x, room.polygon));
  if (!o) return null;
  const a = (o.rotation * Math.PI) / 180;
  const ahead = { x: Math.sin(a), y: -Math.cos(a) };
  const xs = room.polygon.map((q) => q.x);
  const ys = room.polygon.map((q) => q.y);
  let best: { p: Point; score: number } | null = null;
  for (let x = Math.min(...xs) + 0.1; x < Math.max(...xs); x += 0.12)
    for (let y = Math.min(...ys) + 0.1; y < Math.max(...ys); y += 0.12) {
      const p = { x, y };
      const d = Math.hypot(x - o.x, y - o.y);
      const front = ((x - o.x) * ahead.x + (y - o.y) * ahead.y) / (d || 1);
      if (front < 0.6 || !pointInPolygon(p, room.polygon) || blocked(p, ob)) continue;
      // a little from the side looks better than head-on
      const score = Math.min(d, 3.4) - Math.max(0, d - 4) - Math.abs(front - 0.9);
      if (!best || score > best.score) best = { p, score };
    }
  if (!best) return null;
  const { p } = best;
  const d = Math.hypot(o.x - p.x, o.y - p.y);
  const middle = (o.elevation ?? 0) + (o.height ?? catalogItem(o.item)?.h ?? 1) / 2;
  return { p, yaw: yawOf({ x: o.x - p.x, y: o.y - p.y }), pitch: Math.min(0.1, Math.max(-0.45, -Math.atan2(EYE - middle, d) * 0.8)) };
}

/** Where to stand on arrival: just inside the main door (ground floor), else the largest room. */
function spawn(plan: FloorPlan, ground: boolean, ob: Obstacles): { p: Point; yaw: number } {
  if (ground) {
    const byId = new Map(plan.walls.map((w) => [w.id, w]));
    const door = plan.openings.find((o) => o.kind === "door" && byId.get(o.wall_id)?.kind === "external") ?? plan.openings.find((o) => o.kind === "door");
    const w = door && byId.get(door.wall_id);
    if (door && w) {
      const L = wallLength(w) || 1;
      const d = { x: (w.end.x - w.start.x) / L, y: (w.end.y - w.start.y) / L };
      let n = { x: -d.y, y: d.x };
      const at = { x: w.start.x + d.x * door.position, y: w.start.y + d.y * door.position };
      const inRoom = (q: Point) => plan.rooms.some((r) => pointInPolygon(q, r.polygon));
      const front = { x: at.x + n.x * 0.8, y: at.y + n.y * 0.8 };
      const mid = plan.walls.reduce((m, x) => ({ x: m.x + (x.start.x + x.end.x) / 2 / plan.walls.length, y: m.y + (x.start.y + x.end.y) / 2 / plan.walls.length }), { x: 0, y: 0 });
      // n points outward; without closed rooms, away from the middle of the walls
      if (plan.rooms.length ? inRoom(front) : (mid.x - at.x) * n.x + (mid.y - at.y) * n.y > 0) n = { x: -n.x, y: -n.y };
      // in the room you enter, at the spot that shows it best
      const inside = { x: at.x - n.x * 0.8, y: at.y - n.y * 0.8 };
      const room = plan.rooms.find((r) => pointInPolygon(inside, r.polygon));
      const view = room && roomView(plan, ob, room);
      if (view) return view;
      const p = { x: at.x - n.x * 1.8 + d.x * 0.25, y: at.y - n.y * 1.8 + d.y * 0.25 };
      return { p, yaw: NaN };
    }
  }
  const room = [...plan.rooms].sort((a, b) => polygonArea(b.polygon) - polygonArea(a.polygon))[0];
  if (room) return roomView(plan, ob, room) ?? { p: polygonCentroid(room.polygon), yaw: NaN };
  const xs = plan.walls.flatMap((w) => [w.start.x, w.end.x]);
  const ys = plan.walls.flatMap((w) => [w.start.y, w.end.y]);
  return { p: { x: xs.length ? (Math.min(...xs) + Math.max(...xs)) / 2 : 0, y: ys.length ? (Math.min(...ys) + Math.max(...ys)) / 2 : 0 }, yaw: 0 };
}

// ---------------------------------------------------------------- route finding

interface Grid {
  x0: number;
  y0: number;
  nx: number;
  ny: number;
  cell: number;
  free: Uint8Array;
}

/** Walkable cells over the storey and 3 m of site around it. */
function buildGrid(plan: FloorPlan, ob: Obstacles): Grid {
  const pts: Point[] = [...plan.walls.flatMap((w) => [w.start, w.end]), ...(plan.objects ?? []).map((o) => ({ x: o.x, y: o.y }))];
  if (!pts.length) pts.push({ x: 0, y: 0 });
  const m = 3;
  const x0 = Math.min(...pts.map((p) => p.x)) - m;
  const y0 = Math.min(...pts.map((p) => p.y)) - m;
  const w = Math.max(...pts.map((p) => p.x)) + m - x0;
  const h = Math.max(...pts.map((p) => p.y)) + m - y0;
  const cell = Math.max(0.2, Math.sqrt((w * h) / 90000));
  const nx = Math.ceil(w / cell);
  const ny = Math.ceil(h / cell);
  const free = new Uint8Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) free[j * nx + i] = blocked({ x: x0 + (i + 0.5) * cell, y: y0 + (j + 0.5) * cell }, ob) ? 0 : 1;
  return { x0, y0, nx, ny, cell, free };
}

const centreOf = (g: Grid, k: number): Point => ({ x: g.x0 + ((k % g.nx) + 0.5) * g.cell, y: g.y0 + (Math.floor(k / g.nx) + 0.5) * g.cell });

/** Nearest walkable cell to p (optionally only where `ok` holds), within maxR metres. */
function nearestFree(g: Grid, p: Point, maxR = 2.5, ok?: (q: Point) => boolean): number | null {
  const ci = Math.floor((p.x - g.x0) / g.cell);
  const cj = Math.floor((p.y - g.y0) / g.cell);
  const R = Math.ceil(maxR / g.cell);
  let best: number | null = null;
  let bestD = Infinity;
  for (let r = 0; r <= R; r++) {
    for (let j = cj - r; j <= cj + r; j++)
      for (let i = ci - r; i <= ci + r; i++) {
        if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== r) continue;
        if (i < 0 || j < 0 || i >= g.nx || j >= g.ny) continue;
        const k = j * g.nx + i;
        if (!g.free[k]) continue;
        const c = centreOf(g, k);
        if (ok && !ok(c)) continue;
        const d = Math.hypot(c.x - p.x, c.y - p.y);
        if (d < bestD) [best, bestD] = [k, d];
      }
    if (best !== null && bestD <= (r + 1) * g.cell) return best;
  }
  return best;
}

/** A* over the grid (8-way, no corner cutting). */
function astar(g: Grid, s: number, t: number): number[] | null {
  const n = g.nx * g.ny;
  const gs = new Float64Array(n).fill(Infinity);
  const from = new Int32Array(n).fill(-1);
  const closed = new Uint8Array(n);
  const heap: [number, number][] = [];
  const push = (f: number, k: number) => {
    heap.push([f, k]);
    let i = heap.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heap[p][0] <= heap[i][0]) break;
      [heap[p], heap[i]] = [heap[i], heap[p]];
      i = p;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]];
        i = m;
      }
    }
    return top;
  };
  const tx = t % g.nx;
  const ty = Math.floor(t / g.nx);
  const hcost = (k: number) => {
    const dx = Math.abs((k % g.nx) - tx);
    const dy = Math.abs(Math.floor(k / g.nx) - ty);
    return Math.max(dx, dy) + 0.4142 * Math.min(dx, dy);
  };
  gs[s] = 0;
  push(hcost(s), s);
  let guard = 0;
  while (heap.length && guard++ < n * 4) {
    const [, k] = pop();
    if (closed[k]) continue;
    if (k === t) {
      const path: number[] = [];
      for (let c = t; c !== -1; c = from[c]) path.push(c);
      return path.reverse();
    }
    closed[k] = 1;
    const i = k % g.nx;
    const j = Math.floor(k / g.nx);
    for (let dj = -1; dj <= 1; dj++)
      for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const ni = i + di;
        const nj = j + dj;
        if (ni < 0 || nj < 0 || ni >= g.nx || nj >= g.ny) continue;
        const nk = nj * g.nx + ni;
        if (!g.free[nk] || closed[nk]) continue;
        if (di && dj && (!g.free[j * g.nx + ni] || !g.free[nj * g.nx + i])) continue;
        const ng = gs[k] + (di && dj ? 1.4142 : 1);
        if (ng < gs[nk]) {
          gs[nk] = ng;
          from[nk] = k;
          push(ng + hcost(nk), nk);
        }
      }
  }
  return null;
}

/** Straight walk from a to b is clear of walls and furniture. */
function clearLine(a: Point, b: Point, ob: Obstacles): boolean {
  const d = Math.hypot(b.x - a.x, b.y - a.y);
  const n = Math.max(1, Math.ceil(d / 0.08));
  for (let i = 1; i <= n; i++) if (blocked({ x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n }, ob)) return false;
  return true;
}

/** Route from a to b: grid path pulled tight into a few straight legs. */
function route(g: Grid, ob: Obstacles, a: Point, b: Point, ok?: (q: Point) => boolean): Point[] | null {
  const s = blocked(a, ob) ? nearestFree(g, a, 1.5) : nearestFree(g, a, 0.6);
  const t = nearestFree(g, b, 2.5, ok);
  if (s === null || t === null) return null;
  const end = ok || blocked(b, ob) ? centreOf(g, t) : b;
  if (!blocked(a, ob) && clearLine(a, end, ob)) return [end];
  const cells = astar(g, s, t);
  if (!cells) return null;
  const pts = [a, ...cells.slice(1, -1).map((k) => centreOf(g, k)), end];
  const out: Point[] = [];
  let i = 0;
  while (i < pts.length - 1) {
    let j = pts.length - 1;
    while (j > i + 1 && !clearLine(pts[i], pts[j], ob)) j--;
    out.push(pts[j]);
    i = j;
  }
  return out;
}

const angleDiff = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

// ---------------------------------------------------------------- picking

interface Pick {
  kind: WalkHover["kind"];
  label: string;
  detail?: string;
  /** Plan point hit (floor point, or where the ray meets the item/wall). */
  at: Point;
  /** For items/walls/windows: the point to look at. */
  look?: Point;
}

const fmtM = (v: number) => (Math.round(v * 100) / 100).toString();

function pick(ray: THREE.Ray, storey: Storey, ob: Obstacles): Pick | null {
  const plan = storey.plan;
  const o = { x: ray.origin.x, y: -ray.origin.z };
  const d = { x: ray.direction.x, y: -ray.direction.z };
  const h0 = ray.origin.y - storey.z;
  const dh = ray.direction.y;
  const heightAt = (t: number) => h0 + dh * t;
  let best: { t: number; p: Pick } | null = null;
  const consider = (t: number, p: Pick) => {
    if (t > 0.05 && (!best || t < best.t)) best = { t, p };
  };

  // floor
  if (dh < -1e-4) {
    const t = -h0 / dh;
    if (t < 60) {
      const at = { x: o.x + d.x * t, y: o.y + d.y * t };
      const room = plan.rooms.find((r) => pointInPolygon(at, r.polygon));
      consider(t, { kind: "floor", label: room?.name ?? "Outside", detail: room ? `${fmtM(polygonArea(room.polygon))} m²` : undefined, at });
    }
  }

  // furniture and site items: ray vs the item's box in its own axes
  for (const it of plan.objects ?? []) {
    const c = catalogItem(it.item);
    const hgt = it.height ?? c?.h ?? 0;
    const base = it.elevation ?? c?.elev ?? 0;
    if (hgt < 0.05 || FLAT.test(it.item) || isDeck(it, storey.index === 0 ? storey.z : 0)) continue;
    const lo = toLocal(it, o);
    const tip = toLocal(it, { x: it.x + d.x, y: it.y + d.y });
    const ld = { x: tip.x, y: tip.y };
    let tmin = 0;
    let tmax = Infinity;
    const slab = (p0: number, dv: number, lo2: number, hi: number) => {
      if (Math.abs(dv) < 1e-9) return p0 >= lo2 && p0 <= hi;
      let a = (lo2 - p0) / dv;
      let b = (hi - p0) / dv;
      if (a > b) [a, b] = [b, a];
      tmin = Math.max(tmin, a);
      tmax = Math.min(tmax, b);
      return tmin <= tmax;
    };
    if (slab(lo.x, ld.x, -it.width / 2, it.width / 2) && slab(lo.y, ld.y, -it.depth / 2, it.depth / 2) && slab(h0, dh, base, base + hgt)) {
      const at = { x: o.x + d.x * tmin, y: o.y + d.y * tmin };
      consider(tmin, { kind: "object", label: c?.name ?? it.item, detail: `${fmtM(it.width)} × ${fmtM(it.depth)} × ${fmtM(hgt)} m`, at, look: { x: it.x, y: it.y } });
    }
  }

  // walls, windows and doorways
  let door: { t: number; p: Pick } | null = null;
  const wallTop = storey.ftf - 0.15;
  for (const w of plan.walls) {
    const ex = w.end.x - w.start.x;
    const ey = w.end.y - w.start.y;
    const den = d.x * ey - d.y * ex;
    if (Math.abs(den) < 1e-9) continue;
    const qx = w.start.x - o.x;
    const qy = w.start.y - o.y;
    const t = (qx * ey - qy * ex) / den;
    const u = (qx * d.y - qy * d.x) / den;
    if (t <= 0.05 || u < 0 || u > 1) continue;
    const hh = heightAt(t);
    const top = w.height ?? wallTop;
    if (hh < 0 || hh > top) continue;
    const L = Math.hypot(ex, ey);
    const along = u * L;
    const at = { x: o.x + d.x * t, y: o.y + d.y * t };
    const op = plan.openings.find((x) => x.wall_id === w.id && Math.abs(along - x.position) < x.width / 2);
    if (op) {
      const H = DEFAULT_HEIGHTS;
      const sill = op.kind === "window" ? (op.sill ?? H.sill) : op.kind === "ventilator" ? (op.sill ?? H.ventilatorSill) : (op.sill ?? 0);
      const topO = op.kind === "window" ? sill + (op.height ?? H.window) : op.kind === "ventilator" ? sill + (op.height ?? H.ventilator) : (op.height ?? H.door);
      if (hh >= sill && hh <= topO) {
        const name = op.kind === "sliding_door" ? "Sliding door" : op.kind === "opening" ? "Opening" : op.kind[0].toUpperCase() + op.kind.slice(1);
        const p: Pick = {
          kind: PASSABLE.has(op.kind) ? "door" : "window",
          label: `${name}${op.tag ? ` ${op.tag}` : ""}`,
          detail: `${fmtM(op.width)} × ${fmtM(topO - sill)} m${sill > 0 ? ` · sill ${fmtM(sill)} m` : ""}`,
          at,
          look: at,
        };
        if (PASSABLE.has(op.kind)) {
          if (!door || t < door.t) door = { t, p };
          continue; // you see (and walk) through a doorway
        }
        consider(t, p);
        continue;
      }
    }
    consider(t, { kind: "wall", label: w.kind === "external" ? "External wall" : w.kind === "partition" ? "Partition" : "Wall", detail: `${Math.round(w.thickness * 1000)} mm thick`, at, look: at });
  }
  const hit = best as { t: number; p: Pick } | null;
  const dr = door as { t: number; p: Pick } | null;
  if (dr && hit && dr.t < hit.t) {
    // hovering a doorway: label the door, walking goes through to what is beyond
    return { ...dr.p, at: hit.p.kind === "floor" ? hit.p.at : dr.p.at, look: hit.p.kind === "floor" ? undefined : hit.p.look };
  }
  void ob;
  return hit ? hit.p : null;
}

// ---------------------------------------------------------------- the walker

export function Walker({ storey, levels, onFloor, token, nav }: {
  storey: Storey; levels: Storey[]; onFloor?: (index: number) => void; token: number; nav?: WalkNav;
}) {
  const gl = useThree((x) => x.gl);
  const get = useThree((x) => x.get);
  const plinth = storey.index === 0 ? storey.z : 0;
  // Only join matching floors when there is a real landing to step onto.
  const flights = React.useMemo(() => !onFloor ? [] : levels.flatMap((level, i) => {
    const upper = levels[i+1];
    if (!upper || (i !== storey.index && i+1 !== storey.index)) return [];
    return (level.plan.objects ?? []).flatMap(o => {
      const flight = straightFlight(o, i, level.z, upper.z-level.z);
      if (!flight || !upper.plan.rooms.some(r => pointInPolygon(flight.landing, r.polygon))) return [];
      return [flight];
    });
  }), [levels, storey.index, onFloor]);
  const ob = React.useMemo(() => ({
    ...obstaclesOf(storey.plan, plinth),
    floor: flights.some(f => f.floor < storey.index) ? (p: Point) => onUpperFloor(storey.plan, p) : undefined,
  }), [storey.plan, storey.index, plinth, flights]);
  const grid = React.useMemo(() => buildGrid(storey.plan, ob), [storey.plan, ob]);
  // walls only: used when furniture leaves no way through
  const bare = React.useMemo(() => ({ walls: ob.walls, boxes: [], leaves: [], floor: ob.floor }), [ob]);
  const bareGrid = React.useMemo(() => buildGrid(storey.plan, bare), [storey.plan, bare]);
  const st = React.useRef({
    p: { x: 0, y: 0 },
    yaw: 0,
    pitch: -0.05,
    keys: new Set<string>(),
    stride: new WalkStride(),
    drag: null as null | { x: number; y: number },
    down: null as null | { x: number; y: number; t: number },
    push: 0,
    pushDir: { x: 0, y: 1 },
    fov: WALK_FOV,
    route: null as Point[] | null,
    showDestination: false,
    endYaw: null as number | null,
    endPitch: -0.05,
    /** How far the walk has got up to speed, 0 to 1. */
    pace: 0,
    /** Usual time between two pictures (seconds). */
    usual: 0.03,
    lastPose: 0,
    stairZ: null as number | null,
    crossing: null as number | null,
    /** Guided tour: rooms still to visit, and the look-around in the current one. */
    tour: null as null | { left: string[]; n: number; look: number; pan: number; base: number },
  });
  const ring = React.useRef<THREE.Mesh>(null);
  const dest = React.useRef<THREE.Mesh>(null);

  // arrive on the storey; when only the plan changed (a design was tried), stay in the room
  const arrived = React.useRef("");
  /** Where the visitor was put, to turn to the main piece once it stands there. */
  const put = React.useRef<{ p: Point; yaw: number } | null>(null);
  React.useEffect(() => {
    const key = `${storey.index}|${token}`;
    const same = arrived.current === key;
    arrived.current = key;
    const now = st.current;
    if (now.crossing === storey.index) {
      // Retain gaze, speed and position across a stair landing.
      now.crossing = now.stairZ = null;
      return;
    }
    now.crossing = now.stairZ = null;
    now.stride.reset();
    if (same) {
      now.route = null;
      now.endYaw = null;
      nav?.set({ moving: false });
      const to = nav?.arrive;
      const waits = to?.main?.length && put.current?.p === now.p && put.current.yaw === now.yaw && storey.plan.id === to.plan ? storey.plan.rooms.find((r) => r.id === to.room) : undefined;
      const seen = waits && viewOf(storey.plan, ob, waits, to!.main!);
      if (seen) {
        Object.assign(now, { ...seen, push: 0 });
        put.current = null;
        return;
      }
      if (!blocked(now.p, ob)) return;
      const room = storey.plan.rooms.find((r) => r.polygon.length >= 3 && pointInPolygon(now.p, r.polygon));
      const view = room && roomView(storey.plan, ob, room);
      if (view) {
        now.p = view.p;
        now.yaw = view.yaw;
        now.pitch = viewPitch(view.p, view.yaw, storey.plan, ob);
        now.push = 0;
        return;
      }
    }
    const asked = nav?.arrive?.plan === storey.plan.id ? storey.plan.rooms.find((r) => r.id === nav?.arrive?.room && r.polygon.length >= 3) : undefined;
    const into = asked && (viewOf(storey.plan, ob, asked, nav?.arrive?.main ?? []) ?? roomView(storey.plan, ob, asked) ?? { p: polygonCentroid(asked.polygon), yaw: NaN });
    const s = nav?.start ?? into ?? courtEntry(storey.plan, ob.decks, plinth, p => blocked(p, ob)) ?? spawn(storey.plan, storey.index === 0, ob);
    now.p = s.p;
    now.yaw = Number.isNaN(s.yaw) ? bestView(s.p, ob) : s.yaw;
    now.pitch = nav?.start?.pitch ?? (into && "pitch" in into ? (into.pitch as number) : into && !Number.isNaN(into.yaw) ? viewPitch(into.p, into.yaw, storey.plan, ob) : -0.05);
    put.current = into ? { p: now.p, yaw: now.yaw } : null;
    now.push = 0;
    now.fov = WALK_FOV;
    now.route = null;
    now.endYaw = null;
    now.tour = null;
    nav?.set({ tour: null, moving: false });
  }, [storey.plan, storey.index, token, ob, nav, plinth]);

  // commands from the HUD
  // eslint-disable-next-line react-hooks/immutability -- the effect fills and clears the shared handle
  React.useEffect(() => {
    if (!nav) return;
    const stopTour = () => {
      if (!st.current.tour) return;
      st.current.tour = null;
      st.current.route = null;
      st.current.endYaw = null;
      nav.set({ tour: null, moving: false });
    };
    const onFlight = () => {
      const feet = st.current.stairZ;
      if (feet === null || Math.abs(feet - storey.z) < .001) return false;
      nav.say("Finish the stairs with the movement arrows before choosing a room");
      return true;
    };
    const go = (p: Point, yaw?: number) => {
      if (onFlight()) return false;
      stopTour();
      const r = route(grid, ob, st.current.p, p);
      if (!r) {
        nav.say("There is no way through to that spot");
        return false;
      }
      st.current.route = r;
      st.current.showDestination = true;
      st.current.endYaw = yaw ?? null;
      st.current.endPitch = -0.05;
      st.current.push = 0;
      nav.set({ moving: true });
      return true;
    };
    // eslint-disable-next-line react-hooks/immutability -- nav is a mutable command handle shared with the HUD
    nav.go = go;
    const toRoom = (id: string) => {
      const room = storey.plan.rooms.find((r) => r.id === id);
      if (!room) return false;
      const inside = (q: Point) => pointInPolygon(q, room.polygon);
      const view = roomView(storey.plan, ob, room);
      const to = view?.p ?? polygonCentroid(room.polygon);
      const r = route(grid, ob, st.current.p, to, inside) ?? route(bareGrid, bare, st.current.p, to, inside);
      if (r) {
        st.current.route = r;
        st.current.showDestination = false;
        st.current.endYaw = view?.yaw ?? bestView(r[r.length - 1], ob);
        st.current.endPitch = view ? viewPitch(view.p, view.yaw, storey.plan, ob) : -0.05;
      } else {
        // no door leads there (or it is drawn closed): step straight in
        st.current.p = to;
        st.current.yaw = view?.yaw ?? bestView(to, ob);
        st.current.pitch = view ? viewPitch(view.p, view.yaw, storey.plan, ob) : -0.05;
        st.current.route = null;
        st.current.endYaw = null;
        st.current.push = 0;
        nav.set({ moving: false });
        nav.say(`No open doorway leads to ${room.name}, so you were placed inside`);
        return true;
      }
      st.current.push = 0;
      nav.set({ moving: true });
      return true;
    };
    nav.goRoom = (id: string) => {
      if (onFlight()) return false;
      stopTour();
      return toRoom(id);
    };
    nav.tourRoom = toRoom;
    nav.startTour = () => {
      if (onFlight()) return;
      // from where you stand, always on to the nearest room not seen yet
      const rest = storey.plan.rooms.filter((r) => r.polygon.length >= 3 && r.kind !== "duct" && r.kind !== "lift" && polygonArea(r.polygon) > 0.8);
      const order: string[] = [];
      let from = st.current.p;
      while (rest.length) {
        const cost = rest.map((r) => {
          const c = polygonCentroid(r.polygon);
          const way = route(grid, ob, from, c, (q) => pointInPolygon(q, r.polygon));
          if (!way) return 1000 + Math.hypot(c.x - from.x, c.y - from.y);
          return way.reduce((acc, q, i) => acc + Math.hypot(q.x - (i ? way[i - 1].x : from.x), q.y - (i ? way[i - 1].y : from.y)), 0);
        });
        const k = cost.indexOf(Math.min(...cost));
        const [next] = rest.splice(k, 1);
        order.push(next.id);
        from = polygonCentroid(next.polygon);
      }
      if (!order.length) return;
      const n = order.length;
      const first = order.shift()!;
      st.current.tour = { left: order, n, look: 0, pan: 0, base: 0 };
      nav.set({ tour: { i: 1, n } });
      toRoom(first);
    };
    nav.stopTour = stopTour;
    const state = st.current;
    const { keys } = state;
    nav.hold = (key, on) => {
      if (on) {
        stopTour();
        keys.add(key);
      } else keys.delete(key);
    };
    return () => {
      nav.go = null;
      nav.goRoom = null;
      nav.tourRoom = null;
      nav.startTour = null;
      nav.stopTour = null;
      nav.hold = null;
      if (state.crossing === null) keys.clear();
    };
  }, [nav, grid, ob, bareGrid, bare, storey.plan, storey.z]);

  // wide lens while walking
  React.useEffect(() => {
    const cam = get().camera as THREE.PerspectiveCamera;
    const prev = { fov: cam.fov, near: cam.near };
    cam.fov = WALK_FOV;
    cam.near = 0.05;
    cam.updateProjectionMatrix();
    return () => {
      cam.fov = prev.fov;
      cam.near = prev.near;
      cam.updateProjectionMatrix();
    };
  }, [get]);

  // eslint-disable-next-line react-hooks/immutability -- listeners and cursor belong to the canvas DOM element
  React.useEffect(() => {
    const el = gl.domElement;
    const s = st.current;
    const raycaster = new THREE.Raycaster();
    const rayAt = (e: { clientX: number; clientY: number }) => {
      const rect = el.getBoundingClientRect();
      const ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(ndc, get().camera);
      return raycaster.ray;
    };
    let hoverFrame = 0;
    let lastHover: { clientX: number; clientY: number } | null = null;
    const updateHover = () => {
      hoverFrame = 0;
      if (!lastHover || s.drag) return;
      const p = pick(rayAt(lastHover), storey, ob);
      const r = ring.current;
      if (r) {
        const onFloor = p && (p.kind === "floor" || (p.kind === "door" && !p.look));
        r.visible = !!onFloor;
        get().scene.userData.redraw = 2;
        if (onFloor) r.position.set(p.at.x, storey.z + 0.02, -p.at.y);
      }
      el.style.cursor = p ? "pointer" : "grab";
      const rect = el.getBoundingClientRect();
      nav?.set({
        hover: p ? { kind: p.kind, label: p.label, detail: p.detail, x: lastHover.clientX - rect.left, y: lastHover.clientY - rect.top, w: rect.width, h: rect.height } : null,
      });
    };
    const clickAt = (e: PointerEvent) => {
      const p = pick(rayAt(e), storey, ob);
      if (!p) return;
      let target = p.at;
      let yaw: number | undefined;
      if (p.look) {
        // stand back from what you clicked and face it
        const from = { x: s.p.x - p.at.x, y: s.p.y - p.at.y };
        const L = Math.hypot(from.x, from.y) || 1;
        const back = p.kind === "object" ? 1.1 : 0.9;
        target = { x: p.at.x + (from.x / L) * back, y: p.at.y + (from.y / L) * back };
        yaw = yawOf({ x: p.look.x - target.x, y: p.look.y - target.y });
      }
      if (nav) {
        nav.go?.(target, yaw);
        return;
      }
      const r = route(grid, ob, s.p, target);
      if (!r) return;
      s.route = r;
      s.showDestination = true;
      s.endYaw = yaw ?? null;
      s.endPitch = -0.05;
      s.push = 0;
    };
    const down = (e: PointerEvent) => {
      nav?.stopTour?.();
      s.drag = { x: e.clientX, y: e.clientY };
      s.down = { x: e.clientX, y: e.clientY, t: performance.now() };
      el.setPointerCapture(e.pointerId);
      el.style.cursor = "grabbing";
    };
    const move = (e: PointerEvent) => {
      if (!s.drag) {
        lastHover = { clientX: e.clientX, clientY: e.clientY };
        if (!hoverFrame) hoverFrame = requestAnimationFrame(updateHover);
        return;
      }
      s.yaw -= (e.clientX - s.drag.x) * 0.0045;
      s.pitch = Math.max(-1.25, Math.min(1.25, s.pitch - (e.clientY - s.drag.y) * 0.0045));
      s.drag = { x: e.clientX, y: e.clientY };
    };
    const up = (e: PointerEvent) => {
      const d0 = s.down;
      s.drag = null;
      s.down = null;
      if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
      el.style.cursor = "grab";
      // a click (not a look-drag): walk there
      if (d0 && e.button === 0 && Math.hypot(e.clientX - d0.x, e.clientY - d0.y) < 5 && performance.now() - d0.t < 450) clickAt(e);
    };
    const leave = () => {
      lastHover = null;
      if (ring.current) ring.current.visible = false;
      get().scene.userData.redraw = 2;
      nav?.set({ hover: null });
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation(); // don't zoom the 2D plan underneath
      // same distance on every device: lines/pages → pixels; one mouse notch ≈ 100 px ≈ STEP metres
      const px = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? el.clientHeight : 1);
      nav?.stopTour?.();
      const notches = Math.max(-3, Math.min(3, -px / 100));
      if (e.ctrlKey) {
        // Ctrl+scroll or trackpad pinch: a true lens zoom, standing still
        s.fov = Math.max(MIN_FOV, Math.min(MAX_FOV, s.fov * Math.pow(0.9, notches)));
        return;
      }
      // walk towards what is under the cursor (level, never up or down)
      const ray = rayAt(e);
      const h = Math.hypot(ray.direction.x, ray.direction.z);
      const dir = h > 1e-3 ? { x: ray.direction.x / h, y: -ray.direction.z / h } : forwardOf(s.yaw);
      // a new direction replaces what is still pending; the same direction adds up, within a limit
      const same = s.pushDir.x * dir.x + s.pushDir.y * dir.y > 0.97;
      const pending = same ? s.push : 0;
      s.pushDir = dir;
      s.push = Math.max(-MAX_PUSH, Math.min(MAX_PUSH, pending + notches * STEP));
      if (s.route) {
        s.route = null;
        nav?.set({ moving: false });
      }
    };
    const keyOf = (e: KeyboardEvent) => e.key.toLowerCase();
    const kd = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return; // Ctrl+S saves, it doesn't step back
      const k = keyOf(e);
      if (k.startsWith("arrow") && t?.getAttribute("role") === "slider") return; // moving the sun
      if (["w", "a", "s", "d", "q", "e", "arrowup", "arrowdown", "arrowleft", "arrowright", "shift"].includes(k)) {
        s.keys.add(k);
        if (k !== "shift") nav?.stopTour?.();
        if (k.startsWith("arrow")) e.preventDefault();
      }
    };
    const ku = (e: KeyboardEvent) => s.keys.delete(keyOf(e));
    const blur = () => {
      s.keys.clear();
      s.stride.reset();
    };
    // eslint-disable-next-line react-hooks/immutability -- DOM element, not React state
    el.style.cursor = "grab";
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointerleave", leave);
    el.addEventListener("wheel", wheel, { passive: false });
    window.addEventListener("keydown", kd);
    window.addEventListener("keyup", ku);
    window.addEventListener("blur", blur);
    return () => {
      if (hoverFrame) cancelAnimationFrame(hoverFrame);
      el.style.cursor = "";
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointerleave", leave);
      el.removeEventListener("wheel", wheel);
      window.removeEventListener("keydown", kd);
      window.removeEventListener("keyup", ku);
      window.removeEventListener("blur", blur);
    };
  }, [gl, get, storey, ob, grid, nav]);

  useFrame(({ camera, clock, scene }, dtRaw) => {
    if (scene.userData.takingPhoto) {
      st.current.keys.clear();
      st.current.stride.reset();
      return;
    }
    // generous cap so slow machines still move at true speed; steps are split below
    const s = st.current;
    // one slow picture must not become a leap: follow the usual pace of the last pictures
    const dt = Math.min(dtRaw, 0.25, s.usual * 1.5 + 0.004);
    s.usual += (Math.min(dtRaw, 0.25) - s.usual) * 0.15;
    const k = s.keys;
    if (k.has("q")) s.yaw += 1.6 * dt;
    if (k.has("e")) s.yaw -= 1.6 * dt;
    if (k.has("arrowleft") && !k.has("shift")) s.yaw += 1.6 * dt;
    if (k.has("arrowright") && !k.has("shift")) s.yaw -= 1.6 * dt;
    let fwd = 0;
    let side = 0;
    if (k.has("w") || k.has("arrowup")) fwd += 1;
    if (k.has("s") || k.has("arrowdown")) fwd -= 1;
    if (k.has("d")) side += 1;
    if (k.has("a")) side -= 1;
    if (!s.route) s.pace = 0;
    const manual = fwd !== 0 || side !== 0 || k.has("q") || k.has("e");
    if (manual && (s.route || s.endYaw !== null)) {
      s.route = null;
      s.endYaw = null;
      nav?.set({ moving: false });
    }
    const speed = WALK * (k.has("shift") ? 2 : 1);
    const f = forwardOf(s.yaw);
    const r = { x: Math.cos(s.yaw), y: Math.sin(s.yaw) };

    if (s.route || s.tour || s.push) s.stride.reset();
    // following a route: glide leg by leg, looking where you are going
    if (s.route && s.route.length) {
      const total = s.route.reduce((acc, q, i) => acc + Math.hypot(q.x - (i ? s.route![i - 1].x : s.p.x), q.y - (i ? s.route![i - 1].y : s.p.y)), 0);
      // sets off and arrives softly
      s.pace = Math.min(1, s.pace + dt / 0.7);
      const v = (s.tour ? Math.min(1.32, Math.max(0.32, total * 1.12)) : Math.min(1.85, Math.max(0.38, total * 1.5))) * (0.12 + 0.88 * ease(s.pace));
      let stepLeft = v * dt;
      while (stepLeft > 1e-6 && s.route.length) {
        const q = s.route[0];
        const dx = q.x - s.p.x;
        const dy = q.y - s.p.y;
        const dd = Math.hypot(dx, dy);
        if (dd <= stepLeft) {
          s.p = q;
          stepLeft -= dd;
          s.route.shift();
        } else {
          s.p = { x: s.p.x + (dx / dd) * stepLeft, y: s.p.y + (dy / dd) * stepLeft };
          stepLeft = 0;
        }
      }
      if (!s.drag && s.route.length) {
        const q = lookAhead(s.p, s.route);
        const dir = { x: q.x - s.p.x, y: q.y - s.p.y };
        const heading = Math.hypot(dir.x, dir.y) > 0.1 ? yawOf(dir) : s.yaw;
        // Ease towards the final view over the last step through the door.
        const blend = s.endYaw === null ? 0 : 1 - THREE.MathUtils.smoothstep(total, 0.22, 1.4);
        const want = heading + blend * angleDiff(s.endYaw ?? heading, heading);
        s.yaw = turnTowards(s.yaw, want, dt, (s.tour ? 1.18 : 1.85) * (0.35 + 0.65 * ease(s.pace)));
        s.pitch += (THREE.MathUtils.lerp(-0.085, s.endPitch, blend) - s.pitch) * -Math.expm1(-dt * 3);
      }
      if (!s.route.length) {
        s.route = null;
        s.pace = 0;
        if (s.endYaw === null) nav?.set({ moving: false });
      }
    } else if (s.endYaw !== null && !s.drag) {
      // arrived: turn to face what you clicked
      const dYaw = angleDiff(s.endYaw, s.yaw);
      const dPitch = s.endPitch - s.pitch;
      s.yaw = turnTowards(s.yaw, s.endYaw, dt, s.tour ? 1.18 : 1.85);
      s.pitch += dPitch * Math.min(1, dt * 5);
      if (Math.abs(dYaw) < 0.01 && Math.abs(dPitch) < 0.01) {
        s.endYaw = null;
        nav?.set({ moving: false });
      }
    } else if (s.tour) {
      // guided tour: look slowly left and right, then on to the next room
      const t = s.tour;
      if (t.look === 0) {
        t.base = s.yaw;
        const here = storey.plan.rooms.find((rm) => pointInPolygon(s.p, rm.polygon));
        t.pan = here && polygonArea(here.polygon) > 6 ? 6.5 : 3;
      }
      t.look += dt;
      const swing = t.pan > 4 ? 0.45 : 0.2;
      s.yaw = t.base + Math.sin(ease(Math.min(1, t.look / t.pan)) * Math.PI * 2) * swing;
      if (t.look >= t.pan) {
        t.look = 0;
        const next = t.left.shift();
        if (next && nav?.tourRoom) {
          nav.set({ tour: { i: t.n - t.left.length, n: t.n } });
          nav.tourRoom(next);
        } else {
          s.tour = null;
          nav?.set({ tour: null });
          nav?.say("Tour finished. Click anywhere to look closer");
        }
      }
    }

    // The floor route planner is 2D. Keyboard, pad and wheel can traverse
    // an open straight flight in either direction, without any head bob.
    if (s.route || s.tour) s.stairZ = null;
    const advance = (to: Point) => {
      if (s.crossing !== null) return false;
      for (const flight of flights) {
        const step = stairStep(flight, storey.index, s.p, to);
        if (step === null) continue;
        if (!step) return false;
        s.p = to;
        s.stairZ = step.feet;
        if (step.floor !== storey.index) {
          s.crossing = step.floor;
          onFloor?.(step.floor);
        }
        return true;
      }
      if (blocked(to, ob)) return false;
      s.p = to;
      s.stairZ = null;
      return true;
    };

    // scroll: cover exactly the scrolled distance, easing out, and stop dead at walls and furniture
    if (s.push !== 0) {
      let glide = s.push * Math.min(1, dt * 9);
      if (Math.abs(s.push) < 0.004) glide = s.push;
      const n = Math.max(1, Math.ceil(Math.abs(glide) / 0.05));
      let hit = false;
      for (let i = 0; i < n && !hit; i++) {
        const next = { x: s.p.x + (s.pushDir.x * glide) / n, y: s.p.y + (s.pushDir.y * glide) / n };
        hit = !advance(next);
      }
      s.push = hit ? 0 : s.push - glide;
    }
    const { dx, dy } = s.stride.advance(f.x * fwd + r.x * side, f.y * fwd + r.y * side, speed, dt);
    if (dx || dy) {
      // small sub-steps so a fast step can never tunnel through a thin wall
      const n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 0.08));
      for (let i = 0; i < n; i++) {
        const next = { x: s.p.x + dx / n, y: s.p.y + dy / n };
        // slide along walls: try full step, then each axis
        if (!advance(next) && !advance({ x: next.x, y: s.p.y })) advance({ x: s.p.x, y: next.y });
      }
    }
    const pc = camera as THREE.PerspectiveCamera;
    if (Math.abs(pc.fov - s.fov) > 0.01) {
      pc.fov += (s.fov - pc.fov) * Math.min(1, dt * 12);
      pc.updateProjectionMatrix();
    }
    camera.position.set(s.p.x, eyeAt(s.stairZ ?? storey.z), -s.p.y);
    camera.rotation.set(s.pitch, s.yaw, 0, "YXZ");

    if (s.route) scene.userData.redraw = 2;
    // destination marker
    const end = s.route?.[s.route.length - 1];
    if (dest.current) {
      dest.current.visible = !!end && s.showDestination;
      if (end) {
        dest.current.position.set(end.x, storey.z + 0.025, -end.y);
        const pulse = 1 + 0.12 * Math.sin(clock.elapsedTime * 6);
        dest.current.scale.set(pulse, pulse, pulse);
      }
    }
    // tell the HUD where you are (a few times a second)
    const now = clock.elapsedTime;
    if (nav && now - s.lastPose > 0.12) {
      s.lastPose = now;
      const room = storey.plan.rooms.find((rm) => pointInPolygon(s.p, rm.polygon));
      nav.set({ pose: { p: { ...s.p }, yaw: s.yaw, room: room?.id ?? null } });
    }
  });

  return (
    <group>
      {/* floor cursor: where a click will take you */}
      <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]} visible={false} renderOrder={10}>
        <ringGeometry args={[0.2, 0.26, 48]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.85} depthWrite={false} />
      </mesh>
      <mesh ref={dest} rotation={[-Math.PI / 2, 0, 0]} visible={false} renderOrder={10}>
        <ringGeometry args={[0.12, 0.3, 48]} />
        <meshBasicMaterial color="#f7ce51" transparent opacity={0.9} depthWrite={false} />
      </mesh>
    </group>
  );
}

/** How many room lights shine at once: the rooms nearest to you. */
const LIT = 4;
/** Seconds in which a lamp fades out or in when it changes rooms. */
const LAMP_FADE = 0.45;
/** A lamp: the room it lights and how strongly (0 to 1). */
interface Slot {
  room: string | null;
  level: number;
}

/**
 * Warm ceiling lights. Every room shows its fitting; the nearest rooms are
 * really lit, with shadows, so light stays in its room instead of shining
 * through walls.
 */
/** Ceiling spots that light a feature wall. */
const WASH = 4;
function washSpots(plan: FloorPlan, room: Room, design: RoomDesign, z: number, top: number) {
  const f = featureOf(plan, room, design);
  if (!f || !design.ceiling.spots) return [];
  const c = ceilingPlan(room, design, top);
  const ahead = (p: Point) => (p.x - f.mid.x) * f.n.x + (p.y - f.mid.y) * f.n.y;
  const beside = (p: Point) => Math.abs((p.x - f.mid.x) * f.n.y - (p.y - f.mid.y) * f.n.x);
  return c.spots
    .filter((p) => ahead(p) > 0 && ahead(p) < 0.9)
    .sort((a, b) => beside(a) - beside(b))
    .slice(0, WASH)
    .map((p) => ({ ...p, z: z + c.low - 0.02, to: { x: -f.n.x * ahead(p) * 0.6, y: -f.n.y * ahead(p) * 0.6 } }));
}

export function RoomLights({ storey, slab }: { storey: Storey; slab: number }) {
  const rooms = React.useMemo(
    () =>
      storey.plan.rooms
        .filter((r) => r.polygon.length >= 3 && r.kind !== "balcony")
        .map((r) => {
          const c = polygonCentroid(r.polygon);
          const area = Math.abs(polygonArea(r.polygon));
          const xs = r.polygon.map((q) => q.x);
          const ys = r.polygon.map((q) => q.y);
          const [w, h] = [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
          // beside the ceiling fan, not above it
          const fan = (storey.plan.objects ?? []).some((o) => o.item.startsWith("ceiling-fan") && Math.hypot(o.x - c.x, o.y - c.y) < 0.9);
          const off = fan ? Math.max(0.95, Math.max(w, h) * 0.24) : 0;
          const at = w >= h ? { x: c.x + off, y: c.y } : { x: c.x, y: c.y + off };
          const design = designOf(storey.plan, r.id);
          return { id: r.id, c, area, at: pointInPolygon(at, r.polygon) ? at : c, power: Math.min(13.8, 3.75 + area * 0.49) * ({ dim: 0.5, normal: 1, bright: 1.7 }[design?.light.level ?? "normal"] ?? 1), polygon: r.polygon, spots: design ? washSpots(storey.plan, r, design, storey.z, storey.ftf - slab) : [], tone: design ? LAMP[design.light.tone] : "#fff1e2", design, disc: !design || (!design.ceiling.spots && design.light.fixture === "none") };
        }),
    [storey, slab],
  );
  const y = storey.z + storey.ftf - slab - 0.02;
  const lights = React.useRef<(THREE.PointLight | null)[]>([]);
  const spots = React.useRef<(THREE.SpotLight | null)[]>([]);
  const washes = rooms.some((r) => r.spots.length > 0);
  const n = Math.min(LIT, rooms.length);
  // each lamp keeps its room until it is needed elsewhere; then it fades out, moves and fades in
  const slots = React.useRef<{ lamps: Slot[]; wash: Slot; aimed: boolean; busy: boolean; fresh: boolean }>({ lamps: [], wash: { room: null, level: 0 }, aimed: false, busy: false, fresh: true });
  const get = useThree((x) => x.get);

  const tools = React.useMemo(() => {
    // Rooms you are likely to see come first: the one you are in, large ones and
    // those ahead of you. Small ones behind a door can wait.
    const nearest = (p: Point, keep: (string | null)[], look?: Point) =>
      rooms
        .map((r) => {
          if (pointInPolygon(p, r.polygon)) return { r, d: -100 };
          const edge = Math.min(...r.polygon.map((q, i) => projectOnSegment(p, q, r.polygon[(i + 1) % r.polygon.length]).distance));
          const to = { x: r.c.x - p.x, y: r.c.y - p.y };
          const ahead = look ? (to.x * look.x + to.y * look.y) / (Math.hypot(to.x, to.y) || 1) : 0;
          return { r, d: edge - Math.min(2.5, r.area / 10) - 1.2 * ahead - (keep.includes(r.id) ? 0.8 : 0) };
        })
        .sort((a, b) => a.d - b.d)
        .slice(0, n)
        .map((x) => x.r);
    /** Puts lamp `i` into a room at part of its strength; true if anything changed. */
    const put = (scene: THREE.Scene, i: number, slot: Slot) => {
      const l = lights.current[i];
      const r = rooms.find((x) => x.id === slot.room);
      if (!l) return false;
      // by evening the lamp is the main light, so it need not fight the sun
      const power = r ? r.power * (1 - 0.35 * ((scene.userData.night as number | undefined) ?? 0)) * ease(slot.level) : 0;
      const h = r ? y - (r.design ? 0.6 : 0.22) : 0;
      const moved = !!r && (l.position.x !== r.at.x || l.position.y !== h || l.position.z !== -r.at.y);
      if (moved && r) {
        l.position.set(r.at.x, h, -r.at.y);
        l.color.set(r.tone);
        wantShadows(scene, l);
      }
      if (!moved && Math.abs(l.intensity - power) < 1e-4) return false;
      l.intensity = power;
      return true;
    };
    /** Ceiling spots wash the feature wall of a designed room. */
    const wash = (slot: Slot) => {
      const r = rooms.find((x) => x.id === slot.room);
      let changed = false;
      spots.current.forEach((l, i) => {
        if (!l) return;
        const s = r?.spots[i];
        const power = s ? 7 * ease(slot.level) : 0;
        if (s && r && (l.position.x !== s.x || l.position.y !== s.z || l.position.z !== -s.y)) {
          l.color.set(r.tone);
          l.position.set(s.x, s.z, -s.y);
          l.target.position.set(s.x + s.to.x, s.z - 1.6, -(s.y + s.to.y));
          l.target.updateMatrixWorld();
          changed = true;
        }
        if (Math.abs(l.intensity - power) > 1e-4) {
          l.intensity = power;
          changed = true;
        }
      });
      return changed;
    };
    const washRoom = (p: Point, near: typeof rooms) => (near.find((r) => r.spots.length > 0 && pointInPolygon(p, r.polygon)) ?? near.find((r) => r.spots.length > 0))?.id ?? null;
    return { nearest, put, wash, washRoom };
  }, [rooms, n, y]);

  React.useEffect(() => {
    const { scene } = get();
    const s = slots.current;
    s.fresh = true;
    s.aimed = false;
    const lamps: Lamps = {
      busy: () => s.busy || s.fresh,
      aim: (id) => {
        if (id === null) {
          if (!s.aimed) return;
          s.aimed = false;
          s.lamps.forEach((slot, i) => tools.put(scene, i, slot));
          tools.wash(s.wash);
          return;
        }
        const r = rooms.find((x) => x.id === id);
        if (!r) return;
        s.aimed = true;
        const near = tools.nearest(r.c, []);
        // lamps already in one of these rooms stay where they are
        const rest = near.filter((x) => !s.lamps.some((l) => l.room === x.id));
        s.lamps.forEach((slot, i) => tools.put(scene, i, { room: near.some((x) => x.id === slot.room) ? slot.room : (rest.shift()?.id ?? null), level: 1 }));
        tools.wash({ room: tools.washRoom(r.c, near), level: 1 });
      },
    };
    scene.userData.lamps = lamps;
    // switched on or off: the reflected light has to follow
    scene.userData.relight = true;
    return () => {
      if (scene.userData.lamps === lamps) scene.userData.lamps = undefined;
      scene.userData.relight = true;
    };
  }, [get, rooms, tools]);

  useFrame(({ camera, scene }, dt) => {
    const s = slots.current;
    if (s.aimed) return;
    const p = { x: camera.position.x, y: -camera.position.z };
    const e = camera.matrixWorld.elements;
    const near = tools.nearest(p, s.lamps.map((l) => l.room), { x: -e[8], y: e[10] });
    const washed = tools.washRoom(p, near);
    if (s.fresh || s.lamps.length !== n) {
      s.fresh = false;
      s.lamps = near.map((r) => ({ room: r.id, level: 1 }));
      s.wash = { room: washed, level: 1 };
    }
    const step = Math.min(dt, 0.06) / LAMP_FADE;
    const waiting = near.filter((r) => !s.lamps.some((l) => l.room === r.id));
    const turn = (slot: Slot, stay: boolean, next: () => string | null) => {
      if (stay) slot.level = Math.min(1, slot.level + step);
      else if ((slot.level = Math.max(0, slot.level - step)) === 0) slot.room = next();
    };
    let changed = false;
    s.lamps.forEach((slot, i) => {
      turn(slot, near.some((r) => r.id === slot.room), () => waiting.shift()?.id ?? null);
      changed = tools.put(scene, i, slot) || changed;
    });
    turn(s.wash, s.wash.room === washed, () => washed);
    changed = tools.wash(s.wash) || changed;
    s.busy = changed;
    if (changed) scene.userData.redraw = Math.max((scene.userData.redraw as number | undefined) ?? 0, 2);
  });
  return (
    <group>
      {Array.from({ length: n }, (_, i) => (
        <pointLight
          key={i}
          ref={(l) => {
            lights.current[i] = l;
          }}
          decay={2}
          color="#ffe9cc"
          castShadow
          shadow-mapSize={[512, 512]}
          shadow-bias={-0.0015}
          shadow-normalBias={0.018}
          shadow-radius={4.5}
          shadow-camera-near={0.08}
          shadow-camera-far={14}
        />
      ))}
      {washes &&
        Array.from({ length: WASH }, (_, i) => (
          <spotLight
            key={`s${i}`}
            ref={(l) => {
              spots.current[i] = l;
            }}
            decay={2}
            distance={5}
            angle={0.62}
            penumbra={0.9}
          />
        ))}
      {rooms.filter((r) => r.disc).map((r) => (
        <mesh key={r.id} position={[r.at.x, y, -r.at.y]} rotation={[Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.14, 32]} />
          <meshStandardMaterial color="#fff6e6" emissive="#fff0d8" emissiveIntensity={1.6} side={THREE.DoubleSide} />
        </mesh>
      ))}
    </group>
  );
}
