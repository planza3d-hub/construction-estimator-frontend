"use client";
// Plants modelled leaf by leaf: a tall areca palm and small trailing pots.
import * as THREE from "three";

type V = THREE.Vector3;
const cache = new Map<string, THREE.BufferGeometry>();

function rand(seed: number) {
  let s = Math.max(1, Math.floor(seed * 9973) % 2147483647);
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

function mesh(points: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(points), 3));
  g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array((points.length / 3) * 2), 2));
  g.computeVertexNormals();
  return g;
}

/** A leaf from `a` along `dir`, folded along its middle and drooping towards the tip. */
function leaf(out: number[], a: V, dir: V, up: V, len: number, wide: number, droop: number, shape: readonly number[]) {
  const side = new THREE.Vector3().crossVectors(dir, up).normalize();
  const lift = new THREE.Vector3().crossVectors(side, dir).normalize();
  const n = shape.length - 1;
  const row = (i: number) => {
    const t = i / n;
    const mid = a.clone().addScaledVector(dir, len * t);
    mid.y -= droop * len * t * t;
    const w = (wide / 2) * shape[i];
    return [mid.clone().addScaledVector(side, -w).addScaledVector(lift, w * 0.45), mid, mid.clone().addScaledVector(side, w).addScaledVector(lift, w * 0.45)];
  };
  let p = row(0);
  for (let i = 1; i <= n; i++) {
    const q = row(i);
    for (const k of [0, 1]) for (const v of [p[k], p[k + 1], q[k + 1], p[k], q[k + 1], q[k]]) out.push(v.x, v.y, v.z);
    p = q;
  }
}

/** Thin stem through these points. */
function stem(out: number[], pts: V[], r0: number, r1: number) {
  const ring = (i: number) => {
    const r = r0 + ((r1 - r0) * i) / (pts.length - 1);
    const d = (pts[i + 1] ?? pts[i]).clone().sub(pts[i - 1] ?? pts[i]).normalize();
    const u = new THREE.Vector3().crossVectors(d, Math.abs(d.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).normalize();
    const v = new THREE.Vector3().crossVectors(d, u);
    return Array.from({ length: 5 }, (_, k) => pts[i].clone().addScaledVector(u, r * Math.cos((k * 2 * Math.PI) / 5)).addScaledVector(v, r * Math.sin((k * 2 * Math.PI) / 5)));
  };
  let p = ring(0);
  for (let i = 1; i < pts.length; i++) {
    const q = ring(i);
    for (let k = 0; k < 5; k++) {
      const j = (k + 1) % 5;
      for (const v of [p[k], q[j], p[j], p[k], q[k], q[j]]) out.push(v.x, v.y, v.z);
    }
    p = q;
  }
}

/** The number itself up to half of `max`, then closer and closer to it. */
const soft = (v: number, max: number) => {
  const h = max / 2;
  return Math.abs(v) <= h ? v : Math.sign(v) * (h + h * Math.tanh((Math.abs(v) - h) / h));
};

const BLADE = [0.25, 0.9, 1, 0.75, 0.04] as const;
const HEART = [0.1, 0.95, 1, 0.6, 0.03] as const;

export interface Greens {
  /** Older, darker leaves. */
  dark: THREE.BufferGeometry;
  /** Young, lighter leaves. */
  light: THREE.BufferGeometry;
  stems: THREE.BufferGeometry;
}

function grown(key: string, make: (dark: number[], light: number[], stems: number[]) => void): Greens {
  if (!cache.has(`${key}|stems`)) {
    const [dark, light, stems]: number[][] = [[], [], []];
    make(dark, light, stems);
    cache.set(`${key}|dark`, mesh(dark));
    cache.set(`${key}|light`, mesh(light));
    cache.set(`${key}|stems`, mesh(stems));
  }
  return { dark: cache.get(`${key}|dark`)!, light: cache.get(`${key}|light`)!, stems: cache.get(`${key}|stems`)! };
}

/** Small sprays on the outermost branches of a nearby street tree. The three
 * unit crowns are shared across the street, including their live leaves. */
export function crownBranches(crown: THREE.BufferGeometry, variant: number, shrub = false): Greens {
  const greens = grown(`street|${crown.uuid}|${shrub}`, (dark, light, stems) => {
    const r = rand(variant + 23);
    // Fork the trunk before distributing leaf clusters. Open space between
    // the branches lets the sky show through the edge of the crown.
    const point = (angle: number, radius: number, height: number) =>
      new THREE.Vector3(Math.cos(angle) * radius, height, Math.sin(angle) * radius);
    const tiers = shrub ? 9 : 25;
    for (let i = 0; i < tiers; i++) {
      const a = i * 2.4 + variant, level = i / (tiers - 1);
      const reach = Math.sqrt(1 - level ** 2) * (0.56 + 0.5 * r());
      const y = -0.53 + level * 1.44 + r() * 0.26;
      const fork = point(a, reach * 0.52, y - 0.33);
      if (!shrub) stem(stems, [point(0, 0, -1.14 + level * 0.68), point(a - 0.19, reach * 0.25, y - 0.58), fork], 0.03, 0.01);
      for (let j = 0; j < (shrub ? 4 : 7); j++) {
        const tip = point(a + (r() - 0.5) * 0.94, reach + r() * 0.17, y + r() * 0.38 - 0.22);
        if (!shrub) stem(stems, [fork, tip], 0.011, 0.002);
        const count = shrub ? 26 : 50;
        for (let k = 0; k < count; k++) {
          const t = k * 2.4 + j;
          const distance = Math.sqrt(r());
          const at = tip.clone().add(point(t, distance * 0.237, r() * 0.225 - distance * 0.14));
          const length = (shrub ? 0.172 : 0.085) * (0.8 + 0.73 * r());
          const end = at.clone().add(point(t, length, length * (r() - distance * 1.38 + (shrub ? 0.47 : 0.04))));
          const mid = at.clone().lerp(end, 0.47);
          mid.y += 0.014;
          const across = point(t + Math.PI / 2, length * (0.23 + r() * 0.19), length * 0.45 * (r() - 0.5));
          const left = mid.clone().add(across), right = mid.sub(across);
          const out = r() < (shrub ? 0.52 : 0.1) + level * 0.33 ? light : dark;
          for (const p of [at, left, end, at, end, right]) out.push(p.x, p.y, p.z);
        }
      }
    }
  });
  // Per-sprig UVs are retained when the whole street is batched.
  for (const g of [greens.dark, greens.light]) {
    if (g.userData.coloured) continue;
    const uv = g.getAttribute("uv");
    const random = rand(42 + variant);
    for (let i = 0; i < uv.count; i += 6) {
      const u = (Math.floor(random() * 8) + 0.5) / 8;
      uv.setXY(i, u, 0);
      uv.setXY(i + 1, u - 0.053, 0.42);
      uv.setXY(i + 2, u, 1);
      uv.setXY(i + 3, u, 0);
      uv.setXY(i + 4, u, 1);
      uv.setXY(i + 5, u + 0.053, 0.42);
    }
    g.userData.coloured = true;
  }
  return greens;
}

/** Seven small leaflets on each folded twig. The opacity mask also cuts out
 * the shadow so the outline survives even when looking up into the sun. */
export function leafColour() {
  const width = 512, height = 128;
  const bytes = new Uint8Array(width * height * 4);
  const tones = [0.73, 1.08, 0.65, 0.94, 1.04, 0.81, 0.61, 0.86];
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const u = (x % 64 - 31.5) / 64, v = y / height;
    let density = Math.abs(u) < 0.018 && v < 0.73 ? 0.63 : 0;
    for (let i = 0; i < 4; i++) {
      const t = (v - (0.06 + i * 0.185)) / 0.36;
      if (t < 0 || t > 1) continue;
      const bend = [0.34, 0.31, 0.21, 0.04][i];
      const half = 0.085 * Math.sin(Math.PI * t) ** 0.75;
      const d = Math.abs(Math.abs(u) - bend * t);
      if (d < half) density = 0.92 + 0.11 * t - 0.23 * d / half + (d < 0.012 ? 0.14 : 0);
    }
    const k = tones[x >> 6] * (0.74 + 0.33 * v) * (density || 0.78);
    const b = (y * width + x) * 4;
    bytes[b] = Math.min(255, 248 * k);
    bytes[b + 1] = Math.min(255, 252 * k);
    bytes[b + 2] = Math.min(255, 215 * k);
    bytes[b + 3] = density ? 255 : 0;
  }
  const t = new THREE.DataTexture(bytes, width, height);
  t.colorSpace = THREE.SRGBColorSpace;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

/**
 * Areca palm: arching fronds from the soil at y = 0 to `tall`. Leaves that
 * would go far into the walls bend back: `x` to both sides, `back` behind.
 */
export function areca(tall: number, x: number, back: number, seed: number): Greens {
  const key = ["areca", tall.toFixed(2), x.toFixed(2), back.toFixed(2), seed.toFixed(2)].join("|");
  return grown(key, (dark, light, stems) => {
    const rnd = rand(seed + 0.31);
    const n = 19;
    const keep = (out: number[], from: number) => {
      for (let i = from; i < out.length; i += 3) {
        out[i] = soft(out[i], x);
        if (out[i + 2] < 0) out[i + 2] = soft(out[i + 2], back);
      }
    };
    for (let k = 0; k < n; k++) {
      const [d0, l0, s0] = [dark.length, light.length, stems.length];
      const young = k / n; // the youngest stand upright in the middle
      const a = k * 2.4 + rnd() * 0.5;
      const lean = 0.26 + (1 - young) * 0.62 + rnd() * 0.1;
      const L = tall * (0.98 + rnd() * 0.16) * (0.82 + young * 0.18);
      const out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
      const base = out.clone().multiplyScalar(0.02 + rnd() * 0.05);
      const pts: V[] = [];
      const steps = 22;
      const p = base.clone();
      for (let i = 0; i <= steps; i++) {
        pts.push(p.clone());
        const t = i / steps;
        const tilt = lean * 0.35 + lean * 1.75 * t ** 1.7;
        p.addScaledVector(out, (Math.sin(tilt) * L) / steps);
        p.y += (Math.cos(tilt) * L) / steps;
      }
      stem(stems, pts, 0.0075, 0.002);
      const target = young > 0.45 ? light : dark;
      const leaves = 27;
      for (let i = 0; i < leaves; i++) {
        const t = 0.4 + (0.6 * i) / (leaves - 1);
        const f = t * steps;
        const i0 = Math.min(steps - 1, Math.floor(f));
        const at = pts[i0].clone().lerp(pts[i0 + 1], f - i0);
        const along = pts[i0 + 1].clone().sub(pts[i0]).normalize();
        const side = new THREE.Vector3().crossVectors(along, new THREE.Vector3(0, 1, 0)).normalize();
        const up = new THREE.Vector3().crossVectors(side, along);
        const len = tall * 0.235 * Math.sin(Math.PI * (0.2 + 0.72 * ((t - 0.4) / 0.6))) + 0.05;
        for (const s of [-1, 1]) {
          const dir = side.clone().multiplyScalar(s * (0.95 - 0.55 * ((t - 0.4) / 0.6))).addScaledVector(along, 0.72 + rnd() * 0.12).addScaledVector(up, 0.3 + rnd() * 0.12).normalize();
          leaf(target, at, dir, up, len * (0.9 + rnd() * 0.2), 0.021, 0.3 + rnd() * 0.2, BLADE);
        }
      }
      keep(dark, d0);
      keep(light, l0);
      keep(stems, s0);
    }
  });
}

/** Slender cuttings that start just inside the mouth of a vase. */
export function cuttings(): Greens {
  return grown("cuttings", (dark, light, stems) => {
    const random = rand(21);
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < 5; i++) {
      const a = i * 2.4;
      const across = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
      const length = 0.22 + random() * 0.16;
      const path = Array.from({ length: 9 }, (_, j) => {
        const t = j / 8;
        return across.clone().multiplyScalar(0.008 + t*t * (0.045 + i * 0.018)).setY(length*t - 0.019);
      });
      stem(stems, path, 0.0025, 0.0009);
      for (let j = 2; j <= 8; j++) {
        const dir = across.clone().applyAxisAngle(up, (j % 2 ? 1 : -1) * (0.8 + random())).setY(j / 8).normalize();
        leaf(j < 6 ? dark : light, path[j], dir, up, 0.069 + random() * 0.032, 0.044, 0.37, HEART);
      }
    }
  });
}

/** A small pothos, its leaves over the edge of a pot of radius `r`; soil at y = 0. */
export function pothos(r: number, seed: number): Greens {
  return grown(`pothos|${r.toFixed(3)}|${seed.toFixed(2)}`, (dark, light, stems) => {
    const rnd = rand(seed + 0.77);
    for (let k = 0; k < 30; k++) {
      const a = k * 2.4 + rnd();
      const out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
      const far = r * (0.5 + 1.5 * rnd());
      const high = r * (0.5 + 1.9 * rnd()) * (1.25 - (0.4 * far) / (2 * r));
      const end = out.clone().multiplyScalar(far).setY(high);
      stem(stems, [out.clone().multiplyScalar(r * 0.2), out.clone().multiplyScalar(far * 0.6).setY(high * 0.85), end], 0.0018, 0.0012);
      const dir = out.clone().add(new THREE.Vector3((rnd() - 0.5) * 0.8, 0.15 - rnd() * 0.7, (rnd() - 0.5) * 0.8)).normalize();
      leaf(rnd() > 0.45 ? light : dark, end, dir, new THREE.Vector3(0, 1, 0), r * (0.75 + rnd() * 0.5), r * (0.55 + rnd() * 0.3), 0.35, HEART);
    }
  });
}
