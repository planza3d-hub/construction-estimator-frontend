import * as THREE from "three";
import type { Box } from "./model";

/** A moulded polyethylene tank in a unit cylinder. Each tier has a pair of
 * rolled shoulders. Scale to the existing tank footprint and height. */
export function waterTank(segments: number) {
  const profile = [new THREE.Vector2(0, -0.5), new THREE.Vector2(0.89, -0.5)];
  for (let i = 0; i < 10; i++) {
    const y = -0.49 + i * 0.087;
    for (const [r, dy] of [[0.947, 0], [0.997, 0.011], [1, 0.021], [0.982, 0.059], [0.947, 0.072]]) {
      profile.push(new THREE.Vector2(r, y + dy));
    }
  }
  for (const [r, y] of [[0.92, 0.404], [0.81, 0.429], [0.45, 0.462], [0.45, 0.47], [0.48, 0.47], [0.48, 0.493], [0.45, 0.5], [0, 0.5]]) {
    profile.push(new THREE.Vector2(r, y));
  }
  return new THREE.LatheGeometry(profile, segments);
}

/** Welded bars on the outside of the window reveal. Keep bars clear of the
 * latch on the operable sash. In plan space the normal can point either way. */
export function windowGrille(window: Box, nx: number, ny: number): Box[] {
  const bars: Box[] = [];
  const { angle, length, depth, z0, z1 } = window;
  const w = length - 0.06, h = z1 - z0 - 0.06;
  if (w < 0.25 || h < 0.25) return bars;
  const plane = Math.max(0.087, depth / 2 - 0.025);
  function add(x: number, y: number, width: number, height: number, offset: number, size: number) {
    bars.push({
      key: window.key + "-bar-" + bars.length, part: "frame", angle,
      cx: window.cx + nx * (plane + offset) + x * Math.cos(angle),
      cy: window.cy + ny * (plane + offset) + x * Math.sin(angle),
      length: width, depth: size, z0: z0 + 0.03 + y - height / 2, z1: z0 + 0.03 + y + height / 2,
    });
  }
  const columns = Math.min(24, Math.max(2, Math.round(w / 0.22)));
  const rows = Math.min(32, Math.max(2, Math.round(h / 0.113)));
  for (let i = 0; i <= columns; i++) {
    const edge = i === 0 || i === columns;
    add(w * (i / columns - 0.5), h / 2, edge ? 0.024 : 0.012, h, 0, edge ? 0.033 : 0.014);
  }
  for (let i = 0; i <= rows; i++) {
    const edge = i === 0 || i === rows;
    add(0, h * i / rows, w, edge ? 0.024 : 0.012, 0.012, edge ? 0.021 : 0.012);
  }
  return bars;
}
