import * as THREE from "three";

/** Approximate east-to-west arc. North is clockwise from the top of the plan. */
export function sunDirection(hour: number, north = 0) {
  const time = THREE.MathUtils.clamp((hour - 6) / 12, 0, 1);
  const azimuth = Math.PI * time;
  const elevation = Math.max(0.08, Math.sin(azimuth) * 1.2);
  return new THREE.Vector3(
    Math.cos(azimuth) * Math.cos(elevation),
    Math.sin(elevation),
    Math.sin(azimuth) * Math.cos(elevation),
  ).applyAxisAngle(new THREE.Vector3(0, 1, 0), -THREE.MathUtils.degToRad(north));
}

export type Lens = "view" | "level" | "natural";

/** Estimate the illumination from brighter, lightly coloured surfaces.
 * Under tungsten even white plaster can carry three times as much red as
 * blue. Leave some warmth and keep a saturated accent wall out of the meter. */
export function meterWhite(points: Float32Array, inside: boolean) {
  const sum = [0, 0, 0];
  for (let i = 0; i < points.length; i += 4) {
    const r = points[i], g = points[i + 1], b = points[i + 2];
    const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    if (!Number.isFinite(l) || l < 0.02 || l > 2) continue;
    const ratio = Math.min(r, g, b) / Math.max(r, g, b);
    if (ratio < (inside ? 0.25 : 0.5)) continue;
    const weight = inside ? Math.min(l, 0.82) : 1;
    for (let k = 0; k < 3; k++) sum[k] += weight * points[i + k] / l;
  }
  const mid = (sum[0] + sum[1] + sum[2]) / 3;
  const w = sum.map(v => mid > 0 ? THREE.MathUtils.clamp(mid / v, 0.68, inside ? 1.85 : 1.5) ** (inside ? 0.78 : 0.3) : 1);
  return new THREE.Color(w[0], w[1], w[2]);
}

/** Keep the walker's eye position. Level the camera without changing its heading. */
export function photoCamera(source: THREE.PerspectiveCamera, lens: Lens) {
  const camera = source.clone();
  camera.clearViewOffset();
  if (lens !== "view") {
    const direction = source.getWorldDirection(new THREE.Vector3());
    camera.rotation.set(0, Math.atan2(-direction.x, -direction.z), 0, "YXZ");
    if (lens === "natural") {
      camera.zoom = 1;
      camera.setFocalLength(28);
    }
  }
  camera.updateMatrixWorld();
  return camera;
}

/** Preserve the framing on portrait screens without allocating a 4K-wide, 8K-tall image. */
export function photoSize(edge: number, aspect: number) {
  const even = (v: number) => Math.max(2, Math.round(v / 2) * 2);
  return { width: even(edge * Math.min(1, aspect)), height: even(edge / Math.max(1, aspect)) };
}

/** Meter midtones and diffuse whites separately. A small bright window should
 * not darken the whole room, but a wall of white cabinets needs headroom. */
export function meterExposure(points: Float32Array, inside: boolean) {
  const values: number[] = [];
  let logSum = 0;
  for (let i = 0; i < points.length; i += 4) {
    const l = 0.2126 * points[i] + 0.7152 * points[i + 1] + 0.0722 * points[i + 2];
    if (!Number.isFinite(l)) continue;
    values.push(l);
    logSum += Math.log(THREE.MathUtils.clamp(l, 0.006, 4));
  }
  if (!values.length) return 1;
  values.sort((a, b) => a - b);
  const mean = Math.exp(logSum / values.length);
  const white = Math.max(0.01, values[Math.floor(values.length * 0.8)]);
  const key = (inside ? 0.32 : 0.29) / mean;
  const limit = (inside ? 0.67 : 0.72) / white;
  return THREE.MathUtils.clamp(Math.min(key, limit), inside ? 0.22 : 0.36, inside ? 4 : 1.6);
}

/** Target render time, in seconds. A busy or slow card can take longer. */
export const photoBudget = (best: boolean) => best ? 225 : 75;

/** Best invests in both a denser lighting grid and more paths per pixel. */
export function lightingPlan(width: number, height: number, speed: number, rays: number, best: boolean) {
  const budget = speed * photoBudget(best) * 1000;
  const scale = Math.sqrt(THREE.MathUtils.clamp(budget / (best ? 128 : 72) / (width * height), 0.045, 1));
  const w = Math.max(1, Math.round(width * scale));
  const h = Math.max(1, Math.round(height * scale));
  const samples = Math.round(THREE.MathUtils.clamp(budget / (w * h), best ? 80 : 48, rays));
  return { w, h, samples };
}
