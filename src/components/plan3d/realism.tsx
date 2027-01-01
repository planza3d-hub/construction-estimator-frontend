"use client";
// Photo-real helpers for the 3D views, all procedural (no downloads):
// surface textures at true scale, rounded / organic geometry, an image-based
// lighting environment, and ambient-occlusion post-processing.
import * as React from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer } from "@react-three/drei";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { GTAOPass } from "three/examples/jsm/postprocessing/GTAOPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

import { dueShadows, wantShadows } from "./light-fade";
import { STILL, StillPicture } from "./still";
import { WalkFloor, walkOutput } from "./walk-light";
import { SkyAccess } from "./sky-access";
import { Uprights } from "./upright";

// ---------------------------------------------------------------- random + noise

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 100000) / 100000;
  };
}

/** Smooth value noise in [0,1], tileable over `period`. */
function valueNoise(period: number, seed: number) {
  const r = rng(seed);
  const g = Array.from({ length: period * period }, () => r());
  const at = (i: number, j: number) => g[((j % period) + period) % period * period + (((i % period) + period) % period)];
  const sm = (t: number) => t * t * (3 - 2 * t);
  return (x: number, y: number) => {
    const i = Math.floor(x);
    const j = Math.floor(y);
    const fx = sm(x - i);
    const fy = sm(y - j);
    const a = at(i, j) + (at(i + 1, j) - at(i, j)) * fx;
    const b = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * fx;
    return a + (b - a) * fy;
  };
}

function canvasTex(size: number, draw: (ctx: CanvasRenderingContext2D, img: ImageData | null) => void, color = true, pixel = false): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d")!;
  if (pixel) {
    const img = ctx.createImageData(size, size);
    draw(ctx, img);
    ctx.putImageData(img, 0, 0);
  } else draw(ctx, null);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Grey fractal noise (several octaves) written into an ImageData. */
function fractal(img: ImageData, size: number, seed: number, octaves: [number, number][], map: (v: number) => [number, number, number]) {
  const ns = octaves.map(([p], k) => valueNoise(p, seed + k * 101));
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      let v = 0;
      let wsum = 0;
      octaves.forEach(([p, w], k) => {
        v += ns[k]((x / size) * p, (y / size) * p) * w;
        wsum += w;
      });
      const [r, g, b] = map(v / wsum);
      const i = (y * size + x) * 4;
      img.data[i] = r;
      img.data[i + 1] = g;
      img.data[i + 2] = b;
      img.data[i + 3] = 255;
    }
}

// ---------------------------------------------------------------- surface textures

export interface Surface {
  map: THREE.Texture;
  bump?: THREE.Texture;
  rough?: THREE.Texture;
  /** Real-world metres covered by one texture repeat. */
  metres: number;
}

let surfaces: Record<string, Surface> | null = null;

export function realSurfaces(): Record<string, Surface> {
  if (surfaces) return surfaces;
  const S = 512;
  // Plaster: near-white so the wall colour shows through; soft trowel cloudiness + fine sand grain.
  const plasterMap = canvasTex(S, (_c, img) => fractal(img!, S, 7, [[8, 0.35], [64, 0.35], [256, 0.3]], (v) => {
    const k = 242 + (v - 0.5) * 15;
    return [k, k - 1, k - 3];
  }), true, true);
  const plasterBump = canvasTex(S, (_c, img) => fractal(img!, S, 9, [[64, 0.3], [256, 0.7]], (v) => {
    const k = 128 + (v - 0.5) * 115;
    return [k, k, k];
  }), false, true);
  // Stone cladding for the plinth: random-length courses.
  const stone = canvasTex(S, (ctx) => {
    const r = rng(17);
    ctx.fillStyle = "#5d5852";
    ctx.fillRect(0, 0, S, S);
    const rows = 6;
    const h = S / rows;
    for (let j = 0; j < rows; j++) {
      let x = -r() * 80;
      while (x < S) {
        const w = 60 + r() * 120;
        const v = 120 + Math.floor(r() * 50);
        ctx.fillStyle = `rgb(${v + 12},${v + 4},${v - 8})`;
        ctx.fillRect(x + 3, j * h + 3, w - 6, h - 6);
        for (let k = 0; k < 60; k++) {
          ctx.fillStyle = `rgba(${r() > 0.5 ? "255,255,255" : "0,0,0"},${0.05 + r() * 0.08})`;
          ctx.fillRect(x + 3 + r() * (w - 6), j * h + 3 + r() * (h - 6), 2 + r() * 6, 2 + r() * 4);
        }
        x += w;
      }
    }
  });
  // Paver beds wrap by half a brick on alternate courses. Draw the other
  // half at the opposite edge to keep dark stripes out of long footpaths.
  const pavers = canvasTex(S, (ctx) => {
    const r = rng(23);
    ctx.fillStyle = "#6f6a63";
    ctx.fillRect(0, 0, S, S);
    const n = 8;
    const b = S / n;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n * 2; j++) {
        const v = 127 + Math.floor(r() * 50);
        const off = j % 2 ? b / 2 : 0;
        const y = j * b / 2;
        for (const x of [i * b + off, i * b + off - S]) {
          if (x + b <= 0) continue;
          ctx.fillStyle = `rgb(${v + 31},${v + 22},${v + 10})`;
          ctx.fillRect(x + 1, y + 1, b - 2, b / 2 - 2);
          ctx.fillStyle = `rgb(${v + 9},${v},${v - 10})`;
          ctx.fillRect(x + 2, y + 2, b - 4, b / 2 - 4);
        }
      }
    const scatter = ctx.getImageData(0, 0, S, S);
    for (let i = 0; i < scatter.data.length; i += 4) {
      const n = (r() - 0.5) * 41;
      for (let c = 0; c < 3; c++) scatter.data[i + c] += n;
    }
    ctx.putImageData(scatter, 0, 0);
  });
  const asphalt = canvasTex(S, (_c, img) => fractal(img!, S, 112,
    [[5, 0.12], [41, 0.09], [128, 0.18], [512, 0.61]], (v) => {
      const k = 89 + (v - 0.5) * 103;
      return [k + 1, k, k - 1];
    }), true, true);
  // Grass: many short blades over a mottled base – reads as lawn, not felt.
  const grass = canvasTex(S, (ctx) => {
    const r = rng(31);
    const n = valueNoise(64, 3);
    for (let y = 0; y < S; y += 2)
      for (let x = 0; x < S; x += 2) {
        const v = n((x / S) * 64, (y / S) * 64);
        ctx.fillStyle = `rgb(${Math.round(84 + v * 14)},${Math.round(110 + v * 16)},${Math.round(56 + v * 8)})`;
        ctx.fillRect(x, y, 2, 2);
      }
    for (let i = 0; i < 26000; i++) {
      const x = r() * S;
      const y = r() * S;
      const l = 3 + r() * 7;
      const a = -Math.PI / 2 + (r() - 0.5) * 0.9;
      const g = 90 + r() * 70;
      ctx.strokeStyle = `rgba(${Math.round(g * 0.62)},${Math.round(g)},${Math.round(g * 0.42)},${0.35 + r() * 0.5})`;
      ctx.lineWidth = 0.7 + r() * 0.8;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
      ctx.stroke();
    }
  });
  // Wood for doors: vertical grain.
  const wood = canvasTex(S, (ctx) => {
    const r = rng(41);
    // light teak: warm base, soft low-contrast grain (reads as polished wood, not stripes)
    ctx.fillStyle = "#b08560";
    ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 260; i++) {
      ctx.strokeStyle = `rgba(${r() > 0.5 ? "96,62,36" : "196,150,108"},${0.08 + r() * 0.16})`;
      ctx.lineWidth = 0.6 + r() * 2.4;
      const x = r() * S;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.bezierCurveTo(x + (r() - 0.5) * 14, S * 0.33, x + (r() - 0.5) * 14, S * 0.66, x + (r() - 0.5) * 8, S);
      ctx.stroke();
    }
  });
  // Concrete for slab edges, copings, chajjas.
  const concrete = canvasTex(S, (_c, img) => fractal(img!, S, 51, [[8, 0.4], [48, 0.35], [200, 0.25]], (v) => {
    const k = 196 + (v - 0.5) * 40;
    return [k, k - 2, k - 6];
  }), true, true);
  const curtain = canvasTex(256, (ctx) => {
    for (let x = 0; x < 256; x++) {
      const f = 0.5 + 0.5 * Math.sin((x / 256) * Math.PI * 2 * 8);
      const k = Math.round(205 + f * 45);
      ctx.fillStyle = `rgb(${k},${k},${k})`;
      ctx.fillRect(x, 0, 1, 256);
    }
  });
  // Near-white wood grain and fabric weave: the item's own colour shows through.
  const grain = canvasTex(S, (ctx) => {
    const r = rng(61);
    ctx.fillStyle = "#efe9e2";
    ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 420; i++) {
      ctx.strokeStyle = `rgba(${r() > 0.4 ? "92,70,52" : "255,255,255"},${0.05 + r() * 0.13})`;
      ctx.lineWidth = 0.5 + r() * 2;
      const x = r() * S;
      const wob = (r() - 0.5) * 16;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.bezierCurveTo(x + wob, S * 0.33, x - wob, S * 0.66, x, S);
      ctx.stroke();
    }
  });
  const weave = canvasTex(256, (ctx) => {
    const r = rng(71);
    for (let y = 0; y < 256; y += 4)
      for (let x = 0; x < 256; x += 4) {
        const k = ((x + y) / 4) % 2 ? 236 : 214;
        const v = Math.round(k + (r() - 0.5) * 22);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(x, y, 4, 4);
      }
  });
  grass.name = "grass";
  surfaces = {
    grain: { map: grain, metres: 0.9 },
    weave: { map: weave, bump: weave, metres: 0.22 },
    plaster: { map: plasterMap, bump: plasterBump, metres: 2.5 },
    stone: { map: stone, bump: stone, metres: 1.6 },
    pavers: { map: pavers, bump: pavers, metres: 1.6 },
    asphalt: { map: asphalt, bump: asphalt, metres: 2.3 },
    grass: { map: grass, bump: grass, metres: 2.2 },
    wood: { map: wood, metres: 1.2 },
    concrete: { map: concrete, bump: plasterBump, metres: 2 },
    curtain: { map: curtain, metres: 0.9 },
  };
  return surfaces;
}

/** Standard material from a surface (textures are shared; repeat is baked into UVs). */
export function surfaceMaterial(name: keyof ReturnType<typeof realSurfaces> | string, params: THREE.MeshStandardMaterialParameters = {}, bumpScale = 1): THREE.MeshStandardMaterial {
  const s = realSurfaces()[name];
  const m = new THREE.MeshStandardMaterial({ map: s.map, bumpMap: s.bump ?? null, bumpScale: s.bump ? bumpScale : 1, ...params });
  m.userData.metres = s.metres;
  return m;
}

// ---------------------------------------------------------------- geometry

const sizedCache = new Map<string, THREE.BoxGeometry>();
/** A box of real size whose UVs repeat every `metres` – textures stay true-scale on any wall. */
export function sizedBox(L: number, H: number, D: number, metres: number): THREE.BoxGeometry {
  const key = `${L.toFixed(3)}|${H.toFixed(3)}|${D.toFixed(3)}|${metres}`;
  let g = sizedCache.get(key);
  if (g) return g;
  g = new THREE.BoxGeometry(L, H, D);
  const uv = g.getAttribute("uv") as THREE.BufferAttribute;
  // face order: +x, −x, +y, −y, +z, −z (4 vertices each)
  const dims: [number, number][] = [
    [D, H],
    [D, H],
    [L, D],
    [L, D],
    [L, H],
    [L, H],
  ];
  for (let f = 0; f < 6; f++)
    for (let v = 0; v < 4; v++) {
      const i = f * 4 + v;
      uv.setXY(i, (uv.getX(i) * dims[f][0]) / metres, (uv.getY(i) * dims[f][1]) / metres);
    }
  uv.needsUpdate = true;
  if (sizedCache.size > 4000) sizedCache.clear();
  sizedCache.set(key, g);
  return g;
}

/** Scale an existing geometry's UVs so a texture spans `metres` (for shapes / planes). */
export function worldUV(g: THREE.BufferGeometry, metres: number, axes: "xy" | "xz" = "xy"): THREE.BufferGeometry {
  const pos = g.getAttribute("position") as THREE.BufferAttribute;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = pos.getX(i) / metres;
    uv[i * 2 + 1] = (axes === "xy" ? pos.getY(i) : pos.getZ(i)) / metres;
  }
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  return g;
}

/** A sheet with a real back face, so shadows and ambient occlusion see it from both sides. */
function twoSided(sheet: THREE.BufferGeometry): THREE.BufferGeometry {
  const front = sheet.toNonIndexed();
  const P = front.getAttribute("position").array as Float32Array;
  const N = front.getAttribute("normal").array as Float32Array;
  const U = front.getAttribute("uv").array as Float32Array;
  const n = P.length / 3;
  const pos = new Float32Array(n * 6);
  const nor = new Float32Array(n * 6);
  const uv = new Float32Array(n * 4);
  pos.set(P);
  nor.set(N);
  uv.set(U);
  for (let i = 0; i < n; i++) {
    const j = i - (i % 3) + [0, 2, 1][i % 3];
    for (let k = 0; k < 3; k++) {
      pos[(n + i) * 3 + k] = P[j * 3 + k] - N[j * 3 + k] * 0.004;
      nor[(n + i) * 3 + k] = -N[j * 3 + k];
    }
    uv[(n + i) * 2] = U[j * 2];
    uv[(n + i) * 2 + 1] = U[j * 2 + 1];
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  sheet.dispose();
  front.dispose();
  return g;
}

const pleatCache = new Map<string, THREE.BufferGeometry>();
/** A gathered curtain panel: one sheet of soft, slightly uneven folds. */
export function pleatedSheet(L: number, H: number): THREE.BufferGeometry {
  const key = `${L.toFixed(2)}|${H.toFixed(2)}`;
  let g = pleatCache.get(key);
  if (!g) {
    const folds = Math.max(3, Math.round(L / 0.095));
    g = new THREE.PlaneGeometry(L, H, folds * 10, 12);
    const p = g.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const t = p.getX(i) / L + 0.5;
      const down = 0.5 - p.getY(i) / H; // 0 at the rod, 1 at the floor
      // Pinched at the rail, the folds drift apart and relax towards the hem.
      const a = t * folds * Math.PI * 2 + 0.55 * Math.sin(t * 17 + down * 2) + down * Math.sin(t * 10);
      const amp = (0.019 + 0.009 * down) * (0.84 + 0.16 * Math.sin(t * 19 + 1));
      p.setZ(i, (Math.sin(a) + 0.16 * Math.sin(a * 2 + 0.8) * (1 - down)) * amp);
      p.setY(i, p.getY(i) + down ** 4 * (0.004 * Math.sin(a + 0.5) + 0.006 * Math.sin(t * 23)));
    }
    g.computeVertexNormals();
    g = twoSided(g);
    if (pleatCache.size > 400) pleatCache.clear();
    pleatCache.set(key, g);
  }
  return g;
}

const roundCache = new Map<string, THREE.BufferGeometry>();
/** Rounded box (soft furniture, car bodies). */
export function roundedBox(w: number, h: number, d: number, radius: number): THREE.BufferGeometry {
  const r = Math.max(0.002, Math.min(radius, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3));
  const key = `${w.toFixed(3)}|${h.toFixed(3)}|${d.toFixed(3)}|${r.toFixed(3)}`;
  let g = roundCache.get(key);
  if (!g) {
    g = new RoundedBoxGeometry(w, h, d, 3, r);
    if (roundCache.size > 3000) roundCache.clear();
    roundCache.set(key, g);
  }
  return g;
}

const crowns = new Map<number, THREE.BufferGeometry[]>();
/** A few lumpy unit "leaf clusters" – organic canopies instead of smooth balls. `fine` 2 for trees close by, 1 or 0 for those further off. */
export function foliageGeometry(variant: number, fine: 0 | 1 | 2 = 2): THREE.BufferGeometry {
  let foliage = crowns.get(fine);
  if (!foliage) {
    // A crown built from many small leafy clumps (not one smooth blob): reads as a real
    // canopy with depth, gaps and broken silhouette instead of a cartoon ball.
    foliage = [0, 1, 2].map((k) => {
      let seed = 1234 + k * 977;
      const rnd = () => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
      };
      const parts: THREE.BufferGeometry[] = [];
      const clumps = fine ? 26 : 14;
      const v = new THREE.Vector3();
      for (let c = 0; c < clumps; c++) {
        // distribute on a fibonacci sphere, slightly flattened at the bottom
        const t = (c + 0.5) / clumps;
        const phi = Math.acos(1 - 2 * t);
        const th = c * 2.39996 + k;
        const rr = 0.62 + rnd() * 0.18;
        const cx = Math.sin(phi) * Math.cos(th) * rr;
        const cy = Math.cos(phi) * rr * (Math.cos(phi) < 0 ? 0.7 : 1);
        const cz = Math.sin(phi) * Math.sin(th) * rr;
        const size = (fine ? 0.3 : 0.4) + rnd() * 0.16;
        const g = new THREE.IcosahedronGeometry(1, fine);
        const p = g.getAttribute("position") as THREE.BufferAttribute;
        const o = rnd() * 10;
        for (let i = 0; i < p.count; i++) {
          v.fromBufferAttribute(p, i);
          const n =
            0.22 * Math.sin(v.x * 7.3 + o) * Math.sin(v.y * 6.1 + o * 1.3) * Math.sin(v.z * 6.7 + o * 0.7) +
            0.1 * Math.sin(v.x * 17 + v.z * 13 + o);
          v.multiplyScalar(size * (1 + n));
          p.setXYZ(i, v.x + cx, v.y + cy, v.z + cz);
        }
        parts.push(g.index ? g.toNonIndexed() : g);
      }
      // a dense core so the crown never looks hollow from below
      const core = new THREE.IcosahedronGeometry(0.62, fine);
      parts.push(core.index ? core.toNonIndexed() : core);
      let total = 0;
      for (const g of parts) total += g.getAttribute("position").count;
      const pos = new Float32Array(total * 3);
      let off = 0;
      for (const g of parts) {
        const a = g.getAttribute("position").array as Float32Array;
        pos.set(a, off);
        off += a.length;
        g.dispose();
      }
      const out = new THREE.BufferGeometry();
      out.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      out.computeVertexNormals();
      // lean the normals outwards: light falls softly over the crown instead of on flat facets
      const nor = out.getAttribute("normal") as THREE.BufferAttribute;
      for (let i = 0; i < total; i++) {
        v.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]).normalize().multiplyScalar(1.7);
        v.x += nor.getX(i);
        v.y += nor.getY(i);
        v.z += nor.getZ(i);
        v.normalize();
        nor.setXYZ(i, v.x, v.y, v.z);
      }
      // UVs from a spherical projection so the leaf texture tiles finely across the clumps
      const uv = new Float32Array(total * 2);
      for (let i = 0; i < total; i++) {
        const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
        uv[i * 2] = (Math.atan2(z, x) / (2 * Math.PI) + 0.5) * 4;
        uv[i * 2 + 1] = (y * 0.5 + 0.5) * 3;
      }
      out.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
      out.computeBoundingSphere();
      return out;
    });
    crowns.set(fine, foliage);
  }
  return foliage[Math.abs(variant) % foliage.length];
}

// ---------------------------------------------------------------- lighting environment

/** 0 by day, 1 once it is dark (from about half past seven). */
export const nightAt = (hour: number) => THREE.MathUtils.smoothstep(hour, 17.75, 19.5);
/** Lamp light behind a window, 0 = off. */
export function lampBehind(m: THREE.MeshStandardMaterial, strength: number) {
  m.emissive.set("#ffb765");
  m.emissiveIntensity = strength;
}
/**
 * White balance of the indoor picture. A photographer sets it so that a white
 * wall is white under warm lamps; without it every bounce makes the room more orange.
 */
const WHITE = "vec3( 0.955, 1.0, 1.11 )";
const chunk = THREE.ShaderChunk as Record<string, string>;
if (!chunk.tonemapping_pars_fragment.includes(WHITE))
  chunk.tonemapping_pars_fragment = chunk.tonemapping_pars_fragment.replace(/(vec3 NeutralToneMapping\([^{]*\{)/, `$1\n\tcolor *= ${WHITE};\n`);

export const blend = (day: string, dark: string, n: number) => new THREE.Color(day).lerp(new THREE.Color(dark), n);

/** Image-based lighting from a procedural sky dome + sun + ground bounce (gives real reflections). */
export function SkyEnvironment({ sun, warm, strength = 0.9, night = 0, resolution = 512 }: { sun: THREE.Vector3; warm: boolean; strength?: number; night?: number; resolution?: number }) {
  const day = 1 - night;
  const s = sun.clone().normalize().multiplyScalar(40);
  return (
    <Environment resolution={resolution} frames={1} background={false} environmentIntensity={strength}>
      <mesh scale={100}>
        <sphereGeometry args={[1, 32, 16]} />
        <meshBasicMaterial color={blend(warm ? "#e9c9a8" : strength > 0.7 ? "#cdd8e0" : "#b9d3ea", "#1d2a47", night)} side={THREE.BackSide} />
      </mesh>
      {/* bright overcast band near the horizon */}
      <Lightformer form="ring" intensity={1.2 * day + 0.25 * night} color={blend(warm ? "#ffe2c0" : "#ffffff", "#5b6fa6", night)} scale={[80, 80, 1]} position={[0, 4, 0]} rotation={[Math.PI / 2, 0, 0]} />
      {/* the sun disc */}
      <Lightformer form="circle" intensity={(warm ? 18 : 28) * day} color={warm ? "#ffc58a" : "#fff6e5"} scale={6} position={[s.x, s.y, s.z]} target={[0, 0, 0]} />
      {/* green-brown bounce from the ground */}
      <Lightformer form="rect" intensity={0.35 * day + 0.04 * night} color="#b3aa98" scale={[120, 120, 1]} position={[0, -6, 0]} rotation={[Math.PI / 2, 0, 0]} />
    </Environment>
  );
}

// ---------------------------------------------------------------- ambient occlusion

/** Starts building the programs of the contact shadows: the scene's directions, then flat sheets without lights or normals. */
function startShadowPrograms(gl: THREE.WebGLRenderer, ao: GTAOPass, scene: THREE.Scene, camera: THREE.Camera) {
  const shape = new THREE.PlaneGeometry(2, 2);
  gl.compile(new THREE.Mesh(shape, ao.normalMaterial), camera, scene);
  const sheets = new THREE.Scene();
  const flat = shape.clone().deleteAttribute("normal");
  for (const m of [ao.gtaoMaterial, ao.pdMaterial, ao.copyMaterial, ao.blendMaterial]) sheets.add(new THREE.Mesh(flat, m));
  gl.compile(sheets, camera);
}

/** Pictures in the scene that the graphics card does not have yet. */
function newPictures(gl: THREE.WebGLRenderer, scene: THREE.Scene): THREE.Texture[] {
  const out = new Set<THREE.Texture>();
  scene.traverse((o) => {
    const own = (o as THREE.Mesh).material;
    for (const m of Array.isArray(own) ? own : own ? [own] : [])
      for (const t of Object.values(m)) {
        if (!(t instanceof THREE.Texture) || t.isRenderTargetTexture || !t.image || t.version === 0) continue;
        if ((gl.properties.get(t) as { __version?: number }).__version !== t.version) out.add(t);
      }
  });
  return [...out];
}

/** Frame rate the moving picture aims for; below it the resolution drops until you stop. */
const MOVING_FPS = 28;

/**
 * Renders the scene through an AO pipeline (soft contact shadows in corners,
 * under furniture, where walls meet slabs). Takes over rendering from R3F.
 * `renderRef` gets a function that renders one frame (used for snapshots).
 *
 * `idle`: draw only when something changed. The scene asks for frames through
 * `scene.userData.redraw` (a count); a moving camera is noticed by itself. While
 * moving, slow graphics cards get a lower resolution, restored on standing still.
 *
 * New materials need programs on the graphics card, about a second each when
 * built one by one while the page waits. After `scene.userData.prepare` they
 * are all started together and the last picture stays until they are ready;
 * meanwhile the pictures go to the card, a few per frame.
 */
export function AmbientOcclusion({ enabled, renderRef, idle = false, onPreparing, plot }: { plot?: THREE.Box3; enabled: boolean; renderRef?: React.RefObject<(() => void) | null>; idle?: boolean; onPreparing?: React.RefObject<((busy: boolean) => void) | null> }) {
  const { gl, scene, camera, size } = useThree();
  const reflection = React.useContext(WalkFloor);
  const views = React.useContext(Uprights);
  const walking = !!reflection;
  const access = React.useMemo(() => plot && enabled ? new SkyAccess(plot) : null, [plot, enabled]);
  React.useEffect(() => () => access?.dispose(), [access]);
  const composer = React.useMemo(() => {
    if (!enabled) return null;
    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
    const c = new EffectComposer(gl, target);
    // Only the scene pass needs a multisampled depth buffer. GTAO and
    // OutputPass swap twice, so this buffer only ever holds a fullscreen pass.
    c.writeBuffer.samples = 0;
    c.writeBuffer.depthBuffer = false;
    c.addPass(new RenderPass(scene, camera));
    const ao = new GTAOPass(scene, camera, 1, 1);
    // The normal override would turn clear glass, lamp halos and contact
    // decals into solid occluders. Keep the actual depth behind these layers.
    const renderAO = ao.render.bind(ao);
    const hidden: THREE.Mesh[] = [];
    ao.render = (...args) => {
      scene.traverseVisible((item) => {
        if (!(item instanceof THREE.Mesh)) return;
        const m = item.material;
        if (m.transparent && (m.userData.pane || m.blending === THREE.AdditiveBlending || m.blending === THREE.MultiplyBlending)) {
          hidden.push(item);
          item.visible = false;
        }
      });
      try {
        renderAO(...args);
      } finally {
        for (const item of hidden) item.visible = true;
        hidden.length = 0;
      }
    };
    ao.updateGtaoMaterial({ radius: 0.6, distanceExponent: 1.4, thickness: 1.2, scale: 1.1, samples: 16 });
    ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 1, normalPhi: 1, radius: 8, samples: 16 });
    ao.blendIntensity = walking ? 1.08 : views ? 1.18 : 0.7;
    // soft shadows need no fine picture: half the size is far quicker and looks the same
    const setSize = ao.setSize.bind(ao);
    ao.setSize = (w, h) => {
      const scale = views ? Math.min(0.7, 1600 / Math.max(w, h)) : 0.5;
      setSize(Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale)));
    };
    c.addPass(ao);
    c.addPass(views ? walkOutput(camera, ao.depthTexture, ao.normalTexture, reflection, access) : new OutputPass());
    return c;
  }, [enabled, gl, scene, camera, walking, views, reflection, access]);

  React.useEffect(() => {
    if (!composer) return;
    composer.setPixelRatio(gl.getPixelRatio());
    composer.setSize(size.width, size.height);
  }, [composer, gl, size.width, size.height]);

  React.useEffect(() => () => {
    composer?.passes.forEach(p => p.dispose());
    composer?.dispose();
  }, [composer]);

  const fine = React.useRef<StillPicture | null>(null);
  React.useEffect(() => {
    const ao = composer?.passes.find((x) => x instanceof GTAOPass);
    fine.current = composer && ao ? new StillPicture(gl, composer, ao) : null;
    return () => {
      fine.current?.dispose();
      fine.current = null;
    };
  }, [composer, gl]);

  React.useEffect(() => {
    if (!renderRef) return;
    renderRef.current = composer
      ? () => {
          composer.setPixelRatio(gl.getPixelRatio());
          composer.setSize(size.width, size.height);
          dueShadows(gl, scene);
          const f = fine.current;
          if (!f || !(camera instanceof THREE.PerspectiveCamera)) return composer.render();
          reflection?.draw(gl, scene, camera, false);
          views?.draw(gl, scene, camera, false);
          f.n = 0;
          for (let k = 0; k < STILL; k++) f.add(camera);
          f.n = STILL;
        }
      : null;
    return () => {
      renderRef.current = null;
    };
  }, [composer, renderRef, gl, scene, camera, size.width, size.height, reflection, views]);

  // priority 1 ⇒ R3F stops its own render; we draw through the composer.
  const pace = React.useRef({ last: new THREE.Matrix4(), fov: 0, still: 0, quiet: 0, scale: 1, applied: 1, ms: 20 });
  const hold = React.useRef(false);
  const pictures = React.useRef<THREE.Texture[]>([]);
  useFrame((state, dt) => {
    const p = pace.current;
    const asks = state.scene.userData as { redraw?: number; prepare?: boolean; preparing?: boolean };
    const ready = () => !(state.gl.info.programs as unknown as { isReady: () => boolean }[] | null)?.some((x) => !x.isReady());
    if (asks.prepare !== false) {
      asks.prepare = false;
      access?.reset();
      const before = state.gl.getRenderTarget();
      state.gl.setRenderTarget(composer?.readBuffer ?? null); // programs differ between a buffer and the screen
      state.gl.compile(scene, camera);
      const ao = composer?.passes.find((x) => x instanceof GTAOPass);
      if (ao) startShadowPrograms(state.gl, ao, scene, camera);
      state.gl.setRenderTarget(before);
      pictures.current = newPictures(state.gl, scene);
      hold.current = asks.preparing = pictures.current.length > 0 || !ready();
      onPreparing?.current?.(hold.current);
    }
    if (hold.current) {
      const until = performance.now() + 12;
      while (pictures.current.length && performance.now() < until) state.gl.initTexture(pictures.current.pop()!);
      if (pictures.current.length || !ready()) return;
      hold.current = asks.preparing = false;
      asks.redraw = Math.max(asks.redraw ?? 0, 30);
      wantShadows(state.scene);
      onPreparing?.current?.(false);
    }
    if (idle) {
      const lens = (camera as THREE.PerspectiveCamera).fov ?? 0;
      // the matrix is only refreshed by drawing, so without this a jump from standstill goes unseen
      camera.updateMatrixWorld();
      const moved = !p.last.equals(camera.matrixWorld) || Math.abs(lens - p.fov) > 1e-4;
      const asked = asks.redraw ?? 0;
      if (moved) {
        p.last.copy(camera.matrixWorld);
        p.fov = lens;
        // the first frame after a pause is not a measure of speed
        if (p.still === 0) p.ms += (Math.min(dt, 0.2) * 1000 - p.ms) * 0.12;
        p.still = 0;
        if (p.ms > 1000 / MOVING_FPS) p.scale = Math.max(0.55, p.scale - 0.03);
        else if (p.ms < 1000 / 50) p.scale = Math.min(1, p.scale + 0.01);
      } else p.still++;
      const quality = views && p.ms < 65 ? 0.8 : 0.6;
      const want = p.still > 8 || p.scale > 0.9 ? 1 : p.scale > 0.7 ? (views ? 0.9 : 0.8) : quality;
      const resized = want !== p.applied;
      if (resized && composer) {
        p.applied = want;
        composer.setPixelRatio(gl.getPixelRatio() * want);
      }
      if (!moved && !asked && !resized) {
        p.quiet++;
        // done before RoomProbe borrows the lamps (after 30 quiet frames)
        const f = fine.current;
        if (f && f.n < STILL && p.still > 8 && p.quiet > 2 && p.quiet < 28 && camera instanceof THREE.PerspectiveCamera) {
          if (f.n === 0) {
            reflection?.draw(gl, scene, camera, false);
            views?.draw(gl, scene, camera, false);
          }
          f.add(camera);
        }
        return;
      }
      p.quiet = 0;
      if (fine.current) fine.current.n = 0;
      if (asked) asks.redraw = asked - 1;
    }
    access?.update(gl, scene);
    dueShadows(gl, scene);
    if (camera instanceof THREE.PerspectiveCamera) {
      reflection?.draw(gl, scene, camera, p.still < 8);
      views?.draw(gl, scene, camera, p.still < 8);
    }
    if (composer) composer.render();
    else gl.render(scene, camera);
  }, 1);
  return null;
}

/** Asking the graphics card for an error report on every shader stops the page for over a second; only useful while developing. */
export function quickShaders({ gl }: { gl: THREE.WebGLRenderer }) {
  gl.debug.checkShaderErrors = process.env.NODE_ENV !== "production";
}
