// Floors drawn on a canvas in the chosen colour: terrazzo, chequerboard,
// printed cement tiles, cobbles … Each picture repeats without a seam and
// covers a known real size, so the pieces have their true measure.
import * as THREE from "three";

export const FLOOR_PATTERNS = new Set(["terrazzo", "checker", "pattern_tile", "terracotta", "kota", "microcement", "hexagon", "matte_tile", "pavers", "cobble", "grass_pavers"]);

export interface FloorPattern {
  map: THREE.Texture;
  bump: THREE.Texture | null;
  depth: number;
  /** Real size of one repeat (m). */
  metres: number;
  roughness: number;
}

const PX = 1024;
type Ctx = CanvasRenderingContext2D;

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 100000) / 100000;
  };
}

const parse = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
/** The colour, lighter or darker by `v` of the full range. */
const tone = (hex: string, v: number) => `rgb(${parse(hex).map((c) => Math.max(0, Math.min(255, Math.round(c + v * 255)))).join(",")})`;
const blend = (a: string, b: string, k: number) => {
  const [p, q] = [parse(a), parse(b)];
  return `#${p.map((c, i) => Math.round(c * (1 - k) + q[i] * k).toString(16).padStart(2, "0")).join("")}`;
};

/** Draws the same thing wherever it crosses the edge, so the repeat has no seam. */
function wrapped(ctx: Ctx, x: number, y: number, reach: number, draw: () => void) {
  for (const dx of x < reach ? [0, PX] : x > PX - reach ? [0, -PX] : [0])
    for (const dy of y < reach ? [0, PX] : y > PX - reach ? [0, -PX] : [0]) {
      ctx.save();
      ctx.translate(x + dx, y + dy);
      draw();
      ctx.restore();
    }
}

/** Soft clouds of lighter and darker colour. */
function clouds(ctx: Ctx, r: () => number, n: number, size: number, strength: number) {
  for (let i = 0; i < n; i++) {
    const s = size * (0.5 + r());
    const c = r() > 0.5 ? "255,255,255" : "40,34,26";
    wrapped(ctx, r() * PX, r() * PX, s, () => {
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, s);
      g.addColorStop(0, `rgba(${c},${strength})`);
      g.addColorStop(1, `rgba(${c},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(-s, -s, 2 * s, 2 * s);
    });
  }
}

function speckle(ctx: Ctx, r: () => number, n: number, dark: number, light: number, size = 2) {
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = r() > 0.5 ? `rgba(20,16,12,${dark})` : `rgba(255,255,255,${light})`;
    ctx.fillRect(r() * PX, r() * PX, size, size);
  }
}

function veins(ctx: Ctx, r: () => number, n: number, color: string, alpha: number, w: number, h: number) {
  ctx.strokeStyle = color;
  for (let i = 0; i < n; i++) {
    ctx.globalAlpha = alpha * (0.35 + r() * 0.65);
    ctx.lineWidth = 0.6 + r() * 2.4;
    let [x, y] = [-w * 0.2 + r() * w * 0.6, r() * h];
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let k = 0; k < 9; k++) {
      x += w * (0.05 + r() * 0.13);
      y += (r() - 0.42) * h * 0.17;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

/** `ink` draws the colours, `rise` the heights (white = high). */
type Draw = (ink: Ctx, rise: Ctx, color: string, r: () => number) => void;

/** Square or oblong tiles with a joint; `inside` draws on one tile, its corner at 0, 0. */
const laid =
  (cols: number, rows: number, joint: number, grout: (c: string) => string, inside?: (ctx: Ctx, r: () => number, w: number, h: number, color: string) => void, vary = 0.045): Draw =>
  (ink, rise, color, r) => {
    ink.fillStyle = grout(color);
    ink.fillRect(0, 0, PX, PX);
    rise.fillStyle = "#555";
    rise.fillRect(0, 0, PX, PX);
    const [w, h] = [PX / cols, PX / rows];
    for (let i = 0; i < cols; i++)
      for (let j = 0; j < rows; j++)
        for (const ctx of [ink, rise]) {
          ctx.save();
          ctx.translate(i * w + joint / 2, j * h + joint / 2);
          ctx.beginPath();
          ctx.rect(0, 0, w - joint, h - joint);
          ctx.clip();
          ctx.fillStyle = ctx === ink ? tone(color, (r() - 0.5) * vary) : "#fff";
          ctx.fillRect(0, 0, w, h);
          if (ctx === ink) inside?.(ink, r, w - joint, h - joint, color);
          ctx.restore();
        }
  };

const terrazzo: Draw = (ink, _, color, r) => {
  ink.fillStyle = color;
  ink.fillRect(0, 0, PX, PX);
  speckle(ink, r, 5000, 0.05, 0.12);
  const chips = ["#f6f2ea", blend(color, "#7a5a40", 0.55), blend(color, "#2f3133", 0.7), blend(color, "#b9714a", 0.6), blend(color, "#8b9582", 0.55), blend(color, "#ffffff", 0.5)];
  for (let i = 0; i < 1150; i++) {
    const s = 4 + r() ** 3 * 34;
    const n = 5 + Math.floor(r() * 3);
    const turn = r() * 6.28;
    const pts = Array.from({ length: n }, (_, k) => [Math.cos(turn + (k / n) * 6.28) * s * (0.55 + r() * 0.5), Math.sin(turn + (k / n) * 6.28) * s * (0.55 + r() * 0.5)]);
    ink.fillStyle = chips[Math.floor(r() * chips.length)];
    wrapped(ink, r() * PX, r() * PX, 40, () => {
      ink.beginPath();
      pts.forEach(([x, y], k) => (k ? ink.lineTo(x, y) : ink.moveTo(x, y)));
      ink.fill();
    });
  }
};

/** Chequerboard laid on the diagonal, as in old European halls. */
const checker: Draw = (ink, _, color) => {
  const h = PX / 4;
  const stone = (x: number, y: number, dark: boolean) =>
    wrapped(ink, x, y, h, () => {
      ink.beginPath();
      ink.moveTo(0, -h);
      ink.lineTo(h, 0);
      ink.lineTo(0, h);
      ink.lineTo(-h, 0);
      ink.closePath();
      ink.save();
      ink.clip();
      ink.fillStyle = dark ? color : "#efebe4";
      ink.fillRect(-h, -h, 2 * h, 2 * h);
      ink.translate(-h, -h);
      const v = rng(Math.round(x * 7 + y * 13) + 5);
      veins(ink, v, dark ? 5 : 7, dark ? "#ffffff" : "#8f8a83", dark ? 0.22 : 0.32, 2 * h, 2 * h);
      ink.restore();
      ink.strokeStyle = "rgba(110,100,88,.55)";
      ink.lineWidth = 1.5;
      ink.stroke();
    });
  for (let i = 0; i < 2; i++)
    for (let j = 0; j < 2; j++) {
      stone(i * 2 * h, j * 2 * h, true);
      stone(i * 2 * h + h, j * 2 * h + h, false);
    }
};

/** A flower in a star, quarter circles in the corners that close into rings with the next tile. */
const athangudi = (ctx: Ctx, r: () => number, w: number, h: number, color: string) => {
  const cream = "#efe3cb";
  const dark = blend(color, "#1f2a30", 0.62);
  const gold = blend(color, "#dca640", 0.72);
  ctx.fillStyle = cream;
  ctx.fillRect(0, 0, w, h);
  const ring = (x: number, y: number) => {
    for (const [q, c] of [[0.42, color], [0.34, cream], [0.29, dark], [0.2, gold], [0.1, color]] as const) {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(x, y, q * w, 0, 6.284);
      ctx.fill();
    }
  };
  for (const x of [0, w]) for (const y of [0, h]) ring(x, y);
  ctx.save();
  ctx.translate(w / 2, h / 2);
  for (const [n, len, wide, c] of [[4, 0.46, 0.13, dark], [8, 0.3, 0.075, color], [4, 0.2, 0.07, gold]] as const)
    for (let k = 0; k < n; k++) {
      ctx.save();
      ctx.rotate((k * 6.2832) / n);
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(wide * w, -len * 0.5 * w, 0, -len * w);
      ctx.quadraticCurveTo(-wide * w, -len * 0.5 * w, 0, 0);
      ctx.fill();
      ctx.restore();
    }
  ctx.fillStyle = cream;
  ctx.beginPath();
  ctx.arc(0, 0, 0.05 * w, 0, 6.284);
  ctx.fill();
  ctx.restore();
  // hand-poured colours are never quite even
  ctx.fillStyle = `rgba(60,40,20,${0.02 + r() * 0.05})`;
  ctx.fillRect(0, 0, w, h);
};

const hexagon: Draw = (ink, rise, color, r) => {
  const [cols, rows] = [7, 8];
  const w = PX / cols;
  const v = PX / rows;
  const R = v / 1.5;
  ink.fillStyle = blend(color, "#d8d2c6", 0.55);
  ink.fillRect(0, 0, PX, PX);
  rise.fillStyle = "#555";
  rise.fillRect(0, 0, PX, PX);
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const c = tone(color, (r() - 0.5) * 0.13);
      for (const ctx of [ink, rise])
        wrapped(ctx, (i + (j % 2) / 2) * w, j * v, R * 1.1, () => {
          ctx.beginPath();
          for (let k = 0; k < 6; k++) {
            const a = Math.PI / 6 + (k * Math.PI) / 3;
            ctx.lineTo(Math.cos(a) * (w / Math.sqrt(3)) * 0.965, Math.sin(a) * R * 0.965);
          }
          ctx.closePath();
          ctx.fillStyle = ctx === ink ? c : "#fff";
          ctx.fill();
        });
    }
  speckle(ink, r, 9000, 0.05, 0.07);
};

/** Blocks of 2 : 1 in a herringbone bond. */
const pavers: Draw = (ink, rise, color, r) => {
  const n = 12;
  const s = PX / n;
  ink.fillStyle = tone(color, -0.3);
  ink.fillRect(0, 0, PX, PX);
  rise.fillStyle = "#222";
  rise.fillRect(0, 0, PX, PX);
  for (let x = 0; x < n; x++)
    for (let y = 0; y < n; y++) {
      const k = (((x - y) % 4) + 4) % 4;
      if (k !== 0 && k !== 3) continue;
      const [w, h] = k === 0 ? [2 * s, s] : [s, 2 * s];
      const c = tone(r() > 0.72 ? blend(color, "#8d5a45", 0.45) : color, (r() - 0.5) * 0.12);
      for (const ctx of [ink, rise])
        wrapped(ctx, x * s, y * s, 2 * s + 1, () => {
          ctx.fillStyle = ctx === ink ? c : "#fff";
          ctx.beginPath();
          ctx.roundRect(3, 3, w - 6, h - 6, 7);
          ctx.fill();
          if (ctx === ink) {
            ctx.strokeStyle = "rgba(255,255,255,.13)";
            ctx.lineWidth = 2.5;
            ctx.stroke();
          }
        });
    }
  speckle(ink, r, 42000, 0.13, 0.1, 2);
};

const cobble: Draw = (ink, rise, color, r) => {
  const n = 12;
  const s = PX / n;
  ink.fillStyle = tone(blend(color, "#4a4238", 0.6), -0.1);
  ink.fillRect(0, 0, PX, PX);
  rise.fillStyle = "#000";
  rise.fillRect(0, 0, PX, PX);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const c = tone(color, (r() - 0.5) * 0.2);
      const [w, h, lean] = [s * (0.86 + r() * 0.07), s * (0.86 + r() * 0.07), (r() - 0.5) * 0.09];
      for (const ctx of [ink, rise])
        wrapped(ctx, (i + (j % 2) / 2) * s + s / 2, j * s + s / 2, s, () => {
          ctx.rotate(lean);
          ctx.beginPath();
          ctx.roundRect(-w / 2, -h / 2, w, h, s * 0.2);
          if (ctx === ink) ctx.fillStyle = c;
          else {
            const g = ctx.createRadialGradient(0, 0, s * 0.12, 0, 0, s * 0.62);
            g.addColorStop(0, "#fff");
            g.addColorStop(1, "#555");
            ctx.fillStyle = g;
          }
          ctx.fill();
          if (ctx === ink) {
            const g = ctx.createRadialGradient(0, 0, s * 0.2, 0, 0, s * 0.6);
            g.addColorStop(0, "rgba(255,255,255,.1)");
            g.addColorStop(1, "rgba(0,0,0,.28)");
            ctx.fillStyle = g;
            ctx.fill();
          }
        });
    }
  speckle(ink, r, 60000, 0.16, 0.13, 2);
};

const grass: Draw = (ink, rise, color, r) => {
  const n = 6;
  const s = PX / n;
  ink.fillStyle = color;
  ink.fillRect(0, 0, PX, PX);
  speckle(ink, r, 40000, 0.1, 0.1);
  rise.fillStyle = "#fff";
  rise.fillRect(0, 0, PX, PX);
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const [x, y, w] = [i * s + s * 0.14, j * s + s * 0.14, s * 0.72];
      rise.fillStyle = "#777";
      rise.fillRect(x, y, w, w);
      ink.save();
      ink.beginPath();
      ink.roundRect(x, y, w, w, 10);
      ink.clip();
      ink.fillStyle = "#3d5a26";
      ink.fillRect(x, y, w, w);
      for (let k = 0; k < 620; k++) {
        const [a, b, t] = [x + r() * w, y + r() * w, r() * 6.28];
        ink.strokeStyle = `rgb(${60 + r() * 60},${96 + r() * 70},${34 + r() * 34})`;
        ink.lineWidth = 1 + r() * 1.6;
        ink.beginPath();
        ink.moveTo(a, b);
        ink.lineTo(a + Math.cos(t) * 11, b + Math.sin(t) * 11);
        ink.stroke();
      }
      ink.restore();
    }
};

const micro: Draw = (ink, _, color, r) => {
  ink.fillStyle = color;
  ink.fillRect(0, 0, PX, PX);
  clouds(ink, r, 150, 170, 0.05);
  clouds(ink, r, 260, 60, 0.035);
  speckle(ink, r, 9000, 0.035, 0.04);
};

const PATTERNS: Record<string, { draw: Draw; metres: number; roughness: number; depth: number; seed: number }> = {
  terrazzo: { draw: terrazzo, metres: 1.2, roughness: 0.34, depth: 0, seed: 71 },
  checker: { draw: checker, metres: 1.7, roughness: 0.26, depth: 0, seed: 72 },
  pattern_tile: { draw: laid(4, 4, 2, (c) => blend(c, "#cfc4ae", 0.75), athangudi), metres: 0.9, roughness: 0.42, depth: 0.3, seed: 73 },
  terracotta: {
    draw: laid(4, 4, 12, (c) => blend(c, "#c9bba4", 0.7), (ctx, r, w, h) => {
      for (let i = 0; i < 9; i++) {
        const [x, y, s] = [r() * w, r() * h, w * (0.2 + r() * 0.5)];
        const g = ctx.createRadialGradient(x, y, 0, x, y, s);
        const c = r() > 0.5 ? "255,205,160" : "70,25,10";
        g.addColorStop(0, `rgba(${c},.13)`);
        g.addColorStop(1, `rgba(${c},0)`);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      }
    }, 0.13),
    metres: 1.2, roughness: 0.78, depth: 1.2, seed: 74,
  },
  kota: {
    draw: laid(3, 3, 3, (c) => tone(c, -0.14), (ctx, r, w, h, c) => {
      veins(ctx, r, 7, tone(c, -0.12), 0.4, w, h);
      veins(ctx, r, 4, tone(c, 0.16), 0.32, w, h);
    }, 0.08),
    metres: 1.8, roughness: 0.46, depth: 0.3, seed: 75,
  },
  microcement: { draw: micro, metres: 3, roughness: 0.5, depth: 0, seed: 76 },
  hexagon: { draw: hexagon, metres: 1.4, roughness: 0.55, depth: 0.7, seed: 77 },
  matte_tile: { draw: laid(3, 3, 4, (c) => tone(c, -0.13), (ctx, r, w, h) => { for (let i = 0; i < 1500; i++) { ctx.fillStyle = r() > 0.5 ? "rgba(0,0,0,.06)" : "rgba(255,255,255,.1)"; ctx.fillRect(r() * w, r() * h, 2, 2); } }), metres: 1.8, roughness: 0.82, depth: 0.5, seed: 78 },
  pavers: { draw: pavers, metres: 1.2, roughness: 0.92, depth: 2.2, seed: 79 },
  cobble: { draw: cobble, metres: 1.3, roughness: 0.85, depth: 4, seed: 80 },
  grass_pavers: { draw: grass, metres: 1.8, roughness: 1, depth: 2.2, seed: 81 },
};

const cache = new Map<string, FloorPattern>();

const texture = (c: HTMLCanvasElement, colour: boolean) => {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (colour) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};

/** The picture of a floor, as a canvas (also for swatches). */
export function floorCanvas(name: string, color: string): { ink: HTMLCanvasElement; rise: HTMLCanvasElement } {
  const p = PATTERNS[name];
  const [ink, rise] = [document.createElement("canvas"), document.createElement("canvas")];
  ink.width = ink.height = rise.width = rise.height = PX;
  p.draw(ink.getContext("2d")!, rise.getContext("2d")!, color.toLowerCase(), rng(p.seed));
  return { ink, rise };
}

export function floorPattern(name: string, color: string): FloorPattern {
  const key = `${name}|${color}`;
  let f = cache.get(key);
  if (!f) {
    const p = PATTERNS[name];
    const { ink, rise } = floorCanvas(name, color);
    f = { map: texture(ink, true), bump: p.depth ? texture(rise, false) : null, depth: p.depth, metres: p.metres, roughness: p.roughness };
    cache.set(key, f);
    // pickers of colours would fill the memory
    if (cache.size > 40) {
      const old = cache.keys().next().value!;
      cache.delete(old);
    }
  }
  return f;
}
export const patternMetres = (name: string) => PATTERNS[name]?.metres ?? 1;
