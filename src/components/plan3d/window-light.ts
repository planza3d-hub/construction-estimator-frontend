// First-order directional daylight in plan space. Each texel stores the mean
// incoming direction and the solid angle of visible glass. Ten height slices
// fit in one small texture, shared by every camera position on this level.
import * as THREE from "three";
import type { Box } from "./model";

export const SLICES = 10;
const reach = 7;

export function windowLight(parts: Box[], area: THREE.Vector4, ceiling: number) {
  const width = Math.max(1, Math.min(128, Math.ceil(6 / area.z)));
  const height = Math.max(1, Math.min(128, Math.ceil(6 / area.w)));
  const pitch = 4 * width * height;
  const field = new Float32Array(pitch * SLICES);
  const dx = 1 / (area.z * width), dy = 1 / (area.w * height), dh = ceiling / SLICES;
  const walls = parts.filter(p => ["wall", "sill", "lintel", "door", "column"].includes(p.part))
    .map(p => ({ ...p, u: Math.cos(p.angle), v: Math.sin(p.angle) }));
  for (const pane of parts) {
    if (pane.part !== "glass" || pane.wallKind !== "external") continue;
    const { cx, cy, length, angle, z0, z1 } = pane;
    const u = Math.cos(angle), v = Math.sin(angle);
    const size = (z1 - z0) * length;
    if (size <= 0) continue;
    const nearby = walls.filter(w => Math.abs(w.cx - cx) < reach + w.length / 2 && Math.abs(w.cy - cy) < reach + w.length / 2);
    const x0 = Math.max(0, Math.floor((cx - area.x - reach) / dx));
    const x1 = Math.min(width, Math.ceil((cx - area.x + reach) / dx));
    const y0 = Math.max(0, Math.floor((cy - area.y - reach) / dy));
    const y1 = Math.min(height, Math.ceil((cy - area.y + reach) / dy));
    // Split a large window into four emitters. Intersect walls once per
    // column of receivers, masking the heights hidden by each solid piece.
    for (const offset of [-0.25, 0.25]) {
      const sx = cx + u * length * offset, sy = cy + v * length * offset;
      for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) {
        const x = area.x + (i + 0.5) * dx - sx, y = area.y + (j + 0.5) * dy - sy;
        const d2 = x*x + y*y;
        if (d2 >= reach*reach) continue;
        const facing = Math.abs(x*v - y*u);
        if (facing < 0.015) continue;
        const low = z0 + (z1 - z0) * 0.25, high = z1 - (z1 - z0) * 0.25;
        let lower = 0, upper = 0;
        for (const wall of nearby) {
          const det = x * wall.v - y * wall.u;
          if (Math.abs(det) < 1e-6) continue;
          const a = wall.cx - sx, b = wall.cy - sy;
          const t = (a * wall.v - b * wall.u) / det;
          if (t < 0.001 || t >= 1 || Math.abs((a*y - b*x) / det) > wall.length * 0.5) continue;
          if (wall.z0 <= 0 && wall.z1 >= ceiling) {
            lower = upper = (1 << SLICES) - 1;
            break;
          }
          for (let k = 0; k < SLICES; k++) {
            const h = dh * (k + 0.5) * t;
            const l = h + low * (1 - t), r = h + high * (1 - t);
            if (l >= wall.z0 && l <= wall.z1) lower |= 1 << k;
            if (r >= wall.z0 && r <= wall.z1) upper |= 1 << k;
          }
        }
        if ((lower & upper) === (1 << SLICES) - 1) continue;
        const flux = size * 0.25 * facing * (1 - d2 / (reach * reach)) ** 2;
        for (let half = 0; half < 2; half++) {
          const mask = half ? upper : lower, source = half ? high : low;
          for (let k = 0; k < SLICES; k++) {
            if (mask & (1 << k)) continue;
            const z = source - (k + 0.5) * dh;
            const inv = 1 / Math.sqrt(d2 + z*z + 0.06);
            const energy = flux * inv / (d2 + z*z + size * 0.18);
            const at = k*pitch + (j*width + i)*4;
            field[at] -= x * inv * energy;
            field[at+1] += z * inv * energy;
            field[at+2] += y * inv * energy;
            field[at+3] += energy;
          }
        }
      }
    }
  }
  const data = new Uint8Array(field.length);
  for (let i = 0; i < data.length; i += 4) {
    const e = field[i+3];
    const scale = 127 / Math.max(e, 0.0001);
    for (let n = 0; n < 3; n++) data[i+n] = Math.round(128 + field[i+n] * scale);
    data[i+3] = Math.round(255 * e / (0.58 + e));
  }
  const map = new THREE.DataTexture(data, width, height * SLICES);
  map.minFilter = map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}
