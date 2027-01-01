import * as THREE from "three";
import type { PlacedObject } from "@/lib/types";

type Rect = { x0: number; y0: number; x1: number; y1: number };
export const GRASS_REPEAT = 2.2;

// Each blade samples one column, from the shaded root to the sunlit tip.
// UVs survive both the live material merger and the Real photo triangle table.
function bladeMaterial() {
  const colours = new Uint8Array([
    78,100,44,255, 91,110,40,255, 74,98,40,255, 108,110,47,255,
    133,164,72,255, 152,175,78,255, 110,155,65,255, 185,176,99,255,
  ]);
  const map = new THREE.DataTexture(colours, 4, 2);
  map.colorSpace = THREE.SRGBColorSpace;
  map.minFilter = map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return new THREE.MeshStandardMaterial({ map, roughness: 0.95, side: THREE.DoubleSide, envMapIntensity: 0.85 });
}
export const grassBlades = bladeMaterial();

/** Test the same oriented footprints used by the plan, including turned paths. */
export function grassExclusions(objects: PlacedObject[]) {
  const blocked = objects.filter(o => /^(driveway|footpath|parking-bay|pool|flower-bed|lawn|manhole|sump|septic|rainwater-pit|gate-|compound-wall)/.test(o.item)).map(o => {
    const angle = THREE.MathUtils.degToRad(o.rotation);
    return { x: o.x, y: o.y, c: Math.cos(angle), s: Math.sin(angle), w: o.width / 2 + 0.022, d: o.depth / 2 + 0.022 };
  });
  return (x: number, y: number) => blocked.some(b => {
    const dx = x - b.x, dy = y - b.y;
    return Math.abs(b.c * dx + b.s * dy) <= b.w && Math.abs(b.c * dy - b.s * dx) <= b.d;
  });
}

/** Fixed seed and bounded work, even on a very large plot. Coordinates are in
 * plan metres, with the blades rooted on local y=0 in Three's coordinates. */
export function grassTufts(rect: Rect, limit: number, blocked: (x: number, y: number) => boolean) {
  const width = rect.x1 - rect.x0, depth = rect.y1 - rect.y0;
  const count = Math.floor(Math.min(limit, width * depth * 173));
  if (width < 0.12 || depth < 0.12 || count < 1) return null;
  let seed = 631;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const p = new Float32Array(count * 4 * 9), n = new Float32Array(p.length), uv = new Float32Array(count * 4 * 6);
  let k = 0;
  for (let i = 0; i < count; i++) {
    const x = rect.x0 + 0.05 + random() * (width - 0.1);
    const y = rect.y0 + 0.05 + random() * (depth - 0.1);
    if (blocked(x, y)) continue;
    const patch = Math.sin(3.4 * x + y) * Math.sin(y * 2.7 - x);
    const height = (0.022 + 0.035 * random()) * (1 + 0.32 * patch);
    const angle = random() * Math.PI * 2;
    const u = 0.16 + random() * 0.5 + patch * 0.09;
    for (let j = 0; j < 4; j++) {
      const a = angle + j * 1.57 + random() * 0.72;
      const c = Math.cos(a), s = Math.sin(a);
      const w = 0.0018 + random() * 0.0024;
      const lean = 0.012 + 0.018 * random();
      // Normals lean up so that light catches both sides of a thin leaf.
      p.set([x + s*w, -0.002, -y - c*w, x - s*w, -0.002, -y + c*w, x + c*lean, height * (0.58 + random() * 0.42), -y + s*lean], k * 9);
      n.set([-c*0.8, 0.6, -s*0.8, -c*0.8, 0.6, -s*0.8, -c*0.6, 0.8, -s*0.6], k * 9);
      uv.set([u, 0.26, u, 0.26, u, 0.74], k * 6);
      k++;
    }
  }
  if (!k) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(p.slice(0, k * 9), 3));
  g.setAttribute("normal", new THREE.BufferAttribute(n.slice(0, k * 9), 3));
  g.setAttribute("uv", new THREE.BufferAttribute(uv.slice(0, k * 6), 2));
  return g;
}
