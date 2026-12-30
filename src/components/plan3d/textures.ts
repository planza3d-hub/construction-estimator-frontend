// Procedural floor textures drawn on canvas – no image downloads. Each texture
// covers a known real-world size (`metres`) so tiles render at true scale.
import * as THREE from "three";
import { floorPattern } from "./floor-patterns";

export type FloorFinish =
  | "ceramic_tile"
  | "anti_skid_tile"
  | "vitrified600"
  | "vitrified800"
  | "large_slab_tile"
  | "granite"
  | "marble"
  | "kota_stone"
  | "wooden"
  | "cement_concrete"
  | "terrazzo"
  | "pattern_tile"
  | "terracotta_tile"
  | "paver_block"
  | "cobble_stone";

export interface FinishLook {
  map: THREE.Texture;
  /** Real-world size covered by one repeat of the texture (m). */
  metres: number;
  roughness: number;
}

const PX = 1024;

/** Deterministic pseudo-random so the same plan always looks the same. */
function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 100000) / 100000;
  };
}

function canvas(): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = c.height = PX;
  return [c, c.getContext("2d")!];
}

const shade = (hex: string, amt: number) => {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v + amt * 255)));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
};

function speckle(ctx: CanvasRenderingContext2D, r: () => number, n: number, colors: string[], size: [number, number]) {
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = colors[Math.floor(r() * colors.length)];
    const s = size[0] + r() * (size[1] - size[0]);
    ctx.fillRect(r() * PX, r() * PX, s, s);
  }
}

function veins(ctx: CanvasRenderingContext2D, r: () => number, n: number, color: string, alpha: number, x0 = 0, y0 = 0, w = PX, h = PX) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x0, y0, w, h);
  ctx.clip();
  ctx.strokeStyle = color;
  for (let i = 0; i < n; i++) {
    ctx.globalAlpha = alpha * (0.4 + r() * 0.6);
    ctx.lineWidth = 0.6 + r() * 2.2;
    ctx.beginPath();
    let x = x0 + r() * w;
    let y = y0 + r() * h;
    ctx.moveTo(x, y);
    for (let k = 0; k < 8; k++) {
      x += (r() - 0.3) * w * 0.25;
      y += (r() - 0.5) * h * 0.18;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.restore();
}

/** Square tiles with grout; `perSide` tiles across the texture. */
function tiles(base: string, perSide: number, groutPx: number, grout: string, seed: number, decorate?: (ctx: CanvasRenderingContext2D, r: () => number, x: number, y: number, s: number) => void, cols = perSide) {
  const [c, ctx] = canvas();
  const r = rng(seed);
  const tw = PX / cols;
  const th = PX / perSide;
  ctx.fillStyle = grout;
  ctx.fillRect(0, 0, PX, PX);
  for (let i = 0; i < cols; i++)
    for (let j = 0; j < perSide; j++) {
      const x = i * tw + groutPx / 2;
      const y = j * th + groutPx / 2;
      ctx.fillStyle = shade(base, (r() - 0.5) * 0.035);
      ctx.fillRect(x, y, tw - groutPx, th - groutPx);
      decorate?.(ctx, r, x, y, Math.min(tw, th) - groutPx);
      // soft edge highlight for a slight bevel
      ctx.fillStyle = "rgba(255,255,255,0.10)";
      ctx.fillRect(x, y, tw - groutPx, 2);
    }
  return c;
}

function wood(seed: number) {
  const [c, ctx] = canvas();
  const r = rng(seed);
  const planks = 10; // 0.16 m planks over 1.6 m
  const pw = PX / planks;
  const tones = ["#b98a5a", "#a97b4d", "#c49668", "#9f7046", "#b48455"];
  for (let i = 0; i < planks; i++) {
    let y = -r() * PX * 0.6;
    while (y < PX) {
      const len = PX * (0.45 + r() * 0.5);
      const tone = tones[Math.floor(r() * tones.length)];
      ctx.fillStyle = tone;
      ctx.fillRect(i * pw, y, pw, len);
      // grain
      ctx.save();
      ctx.beginPath();
      ctx.rect(i * pw, y, pw, len);
      ctx.clip();
      for (let g = 0; g < 14; g++) {
        ctx.strokeStyle = shade(tone, -0.06 - r() * 0.06);
        ctx.globalAlpha = 0.35 + r() * 0.35;
        ctx.lineWidth = 0.6 + r() * 1.2;
        ctx.beginPath();
        const gx = i * pw + r() * pw;
        ctx.moveTo(gx, y);
        ctx.bezierCurveTo(gx + (r() - 0.5) * 10, y + len * 0.33, gx + (r() - 0.5) * 10, y + len * 0.66, gx + (r() - 0.5) * 6, y + len);
        ctx.stroke();
      }
      ctx.restore();
      ctx.globalAlpha = 1;
      ctx.fillStyle = "rgba(60,35,15,0.55)";
      ctx.fillRect(i * pw, y + len - 1.5, pw, 1.5); // butt joint
      y += len;
    }
    ctx.fillStyle = "rgba(60,35,15,0.5)";
    ctx.fillRect(i * pw, 0, 1.5, PX); // long joint
  }
  return c;
}

function noiseFloor(base: string, seed: number, colors: string[], n: number) {
  const [c, ctx] = canvas();
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, PX, PX);
  speckle(ctx, rng(seed), n, colors, [1, 3]);
  return c;
}

const cache = new Map<FloorFinish, FinishLook>();

function make(finish: FloorFinish): FinishLook {
  switch (finish) {
    case "wooden":
      return { map: tex(wood(11)), metres: 1.6, roughness: 0.55 };
    case "vitrified600":
      return { map: tex(tiles("#e6ded1", 2, 4, "#b9b0a2", 21, (ctx, r, x, y, s) => veins(ctx, r, 3, "#bdb3a4", 0.35, x, y, s, s))), metres: 1.2, roughness: 0.22 };
    case "vitrified800":
      return { map: tex(tiles("#ebe6de", 2, 4, "#bdb5a8", 22, (ctx, r, x, y, s) => veins(ctx, r, 4, "#c2b9ab", 0.3, x, y, s, s))), metres: 1.6, roughness: 0.18 };
    case "large_slab_tile":
      return { map: tex(tiles("#e4dfd7", 2, 3, "#bab2a6", 23, (ctx, r, x, y, s) => veins(ctx, r, 6, "#b9b0a3", 0.4, x, y, s * 2, s), 1)), metres: 1.6, roughness: 0.15 };
    case "ceramic_tile":
      return { map: tex(tiles("#ddd5c8", 4, 4, "#aaa194", 24)), metres: 1.2, roughness: 0.4 };
    case "anti_skid_tile":
      return {
        map: tex(tiles("#c9ccce", 4, 4, "#9fa4a7", 25, (ctx, r, x, y, s) => {
          for (let i = 0; i < 220; i++) {
            ctx.fillStyle = r() > 0.5 ? "rgba(0,0,0,0.08)" : "rgba(255,255,255,0.12)";
            ctx.fillRect(x + r() * s, y + r() * s, 2, 2);
          }
        })),
        metres: 1.2,
        roughness: 0.85,
      };
    case "marble": {
      const [c, ctx] = canvas();
      ctx.fillStyle = "#f3f1ed";
      ctx.fillRect(0, 0, PX, PX);
      veins(ctx, rng(31), 26, "#a9a39a", 0.45);
      veins(ctx, rng(32), 10, "#c9a66b", 0.25);
      ctx.fillStyle = "#dcd8d1";
      for (let i = 1; i < 2; i++) {
        ctx.fillRect((i * PX) / 2 - 1, 0, 2, PX);
        ctx.fillRect(0, (i * PX) / 2 - 1, PX, 2);
      }
      return { map: tex(c), metres: 1.2, roughness: 0.12 };
    }
    case "granite":
      return { map: tex(noiseFloor("#3d3b3a", 41, ["#1f1e1d", "#6b6560", "#8c847c", "#2b2a29", "#a39a90"], 26000)), metres: 1.2, roughness: 0.2 };
    case "kota_stone":
      return { map: tex(tiles("#8f9a8a", 2, 3, "#6f786b", 51, (ctx, r, x, y, s) => veins(ctx, r, 5, "#7d8878", 0.5, x, y, s, s))), metres: 1.2, roughness: 0.5 };
    case "terrazzo":
      return floorPattern("terrazzo", "#e6ded1");
    case "pattern_tile":
      return floorPattern("pattern_tile", "#9c4a34");
    case "terracotta_tile":
      return floorPattern("terracotta", "#b3694a");
    case "paver_block":
      return floorPattern("pavers", "#a29a90");
    case "cobble_stone":
      return floorPattern("cobble", "#77736d");
    case "cement_concrete":
    default:
      return { map: tex(noiseFloor("#a9a6a0", 61, ["#9a978f", "#b7b3ac", "#8f8c86"], 14000)), metres: 1.2, roughness: 0.9 };
  }
}

function tex(c: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.generateMipmaps = true;
  return t;
}

export function finishLook(finish: FloorFinish): FinishLook {
  let f = cache.get(finish);
  if (!f) {
    f = make(finish);
    cache.set(finish, f);
  }
  return f;
}
