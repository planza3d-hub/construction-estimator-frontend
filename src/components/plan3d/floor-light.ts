import * as THREE from "three";
import type { FloorPlan } from "@/lib/types";

// A small plan-space light map for the walkthrough. The red channel holds the
// fraction of ambient light that reaches the floor, including from off screen.
// Green estimates diffuse window light. Direct shadows stay on the GPU.
export function floorLight(plan: FloorPlan) {
  const points = plan.rooms.flatMap(r => r.polygon);
  const x0 = points.length ? Math.min(...points.map(p => p.x)) : 0;
  const y0 = points.length ? Math.min(...points.map(p => p.y)) : 0;
  const w = Math.max(1, ...points.map(p => p.x - x0)), h = Math.max(1, ...points.map(p => p.y - y0));
  const scale = Math.min(40, 1024 / Math.max(w, h));
  const width = Math.ceil(w * scale), height = Math.ceil(h * scale);
  const data = new Uint8Array(width * height * 2);
  for (let i = 0; i < data.length; i += 2) data[i] = 255;

  function stamp(x: number, y: number, angle: number, halfX: number, halfY: number, reach: number, strength: number, daylight = false) {
    const c = Math.cos(angle), s = Math.sin(angle);
    const dx = Math.abs(c) * halfX + Math.abs(s) * halfY + reach;
    const dy = Math.abs(s) * halfX + Math.abs(c) * halfY + reach;
    const right = Math.min(width, Math.ceil((x + dx - x0) * scale));
    const bottom = Math.min(height, Math.ceil((y + dy - y0) * scale));
    const left = Math.max(0, Math.floor((x - dx - x0) * scale));
    for (let j = Math.max(0, Math.floor((y - dy - y0) * scale)); j < bottom; j++) {
      for (let i = left; i < right; i++) {
        const a = (i + 0.5) / scale + x0 - x, b = (j + 0.5) / scale + y0 - y;
        const u = Math.max(0, Math.abs(a * c + b * s) - halfX);
        const v = Math.max(0, Math.abs(b * c - a * s) - halfY);
        const d2 = (u*u + v*v) / (reach*reach);
        if (d2 >= 1) continue;
        const amount = Math.round(255 * strength * (1 - d2) ** 2 / (1 + 8 * d2));
        const k = (j * width + i) * 2;
        if (daylight) data[k+1] = Math.max(data[k+1], amount);
        else data[k] = Math.min(data[k], 255 - amount);
      }
    }
  }
  for (const wall of plan.walls) {
    const dx = wall.end.x - wall.start.x, dy = wall.end.y - wall.start.y;
    const len = Math.hypot(dx, dy);
    if (!len) continue;
    const angle = Math.atan2(dy, dx);
    const segment = (a: number, b: number, light = false) => {
      if (b <= a) return;
      const t = (a + b) / (2 * len);
      stamp(wall.start.x + dx*t, wall.start.y + dy*t, angle, (b-a)/2, wall.thickness/2,
        light ? 2.6 : 0.45, light ? Math.min(1, (b-a)/1.8) : 0.48, light);
    };
    let start = 0;
    for (const o of plan.openings.filter(o => o.wall_id === wall.id).sort((a, b) => a.position - b.position)) {
      const from = o.position - o.width/2, to = o.position + o.width/2;
      if (wall.kind === "external" && (o.kind === "window" || o.kind === "sliding_door")) segment(from, to, true);
      if (o.kind === "door" || o.kind === "opening" || o.kind === "sliding_door") {
        segment(start, from);
        start = to;
      }
    }
    segment(start, len);
  }
  for (const o of plan.objects ?? []) {
    if (!/^(bed-|wardrobe|sofa-|armchair|coffee-table|counter|island|tall-unit|fridge|bookshelf|tv-unit|shoe-rack|nightstand|dresser|washing-machine|car-)/.test(o.item)) continue;
    const high = (o.elevation ?? 0) > 0.28;
    if (high) continue;
    const open = o.item === "coffee-table" || o.item === "tv-unit" || o.item.startsWith("car-");
    const k = open ? 0.35 : 0.482;
    stamp(o.x, o.y, THREE.MathUtils.degToRad(o.rotation), o.width*k, o.depth*k, open ? 0.72 : 0.46, open ? 0.43 : 0.75);
  }
  const map = new THREE.DataTexture(data, width, height, THREE.RGFormat);
  map.minFilter = map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return { map, area: new THREE.Vector4(x0, y0, scale / width, scale / height) };
}
