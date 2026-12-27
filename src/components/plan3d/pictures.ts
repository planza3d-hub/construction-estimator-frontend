"use client";
// Pictures painted in the browser for designed rooms: palm mural, leaf art,
// abstract canvas and glazed brick tiles.
import * as THREE from "three";

/** Darker or lighter version of a colour. */
export const shade = (color: string, k: number) => `#${new THREE.Color(color).multiplyScalar(k).getHexString()}`;

const known = new Map<string, THREE.MeshStandardMaterial>();
type Draw = (g: CanvasRenderingContext2D, w: number, h: number, rnd: () => number) => void;

function canvas(w: number, h: number, seed: number, draw: Draw) {
  const c = document.createElement("canvas");
  c.width = Math.round(w);
  c.height = Math.round(h);
  let s = seed;
  draw(c.getContext("2d")!, c.width, c.height, () => (s = (s * 16807) % 2147483647) / 2147483647);
  return c;
}
function picture(key: string, w: number, h: number, seed: number, draw: Draw, roughness = 0.85) {
  let m = known.get(key);
  if (!m) {
    const t = new THREE.CanvasTexture(canvas(w, h, seed, draw));
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    m = new THREE.MeshStandardMaterial({ map: t, roughness });
    known.set(key, m);
  }
  return m;
}

/** A banana leaf from its stem at (x, y), `len` long, pointing to `a` and drooping. */
function broadLeaf(g: CanvasRenderingContext2D, x: number, y: number, len: number, a: number, wide: number, colour: string, alpha: number, rnd: () => number) {
  const bend = Math.cos(a) * 0.55;
  const N = 34;
  const rib: [number, number, number][] = [];
  let [px, py, dir] = [x, y, a];
  for (let i = 0; i <= N; i++) {
    rib.push([px, py, dir]);
    px += Math.cos(dir) * (len / N);
    py += Math.sin(dir) * (len / N);
    dir += (bend * 1.6) / N;
  }
  const half = (t: number) => wide * Math.sin(Math.PI * Math.min(1, t * 0.93 + 0.07)) ** 0.7 * (1 - t * 0.25);
  for (const s of [-1, 1]) {
    g.globalAlpha = alpha * (s < 0 ? 0.8 : 1);
    g.fillStyle = shade(colour, s < 0 ? 0.88 : 1.06);
    g.beginPath();
    g.moveTo(rib[0][0], rib[0][1]);
    rib.forEach(([qx, qy, d], i) => {
      const t = i / N;
      const tear = i % 7 === 5 && rnd() > 0.35 ? 0.62 : 1;
      const k = half(t) * tear * s;
      g.lineTo(qx - Math.sin(d) * k + Math.cos(d) * wide * 0.3, qy + Math.cos(d) * k + Math.sin(d) * wide * 0.3);
    });
    for (let i = N; i >= 0; i--) g.lineTo(rib[i][0], rib[i][1]);
    g.fill();
    g.strokeStyle = shade(colour, 0.72);
    g.lineWidth = Math.max(0.6, len / 500);
    g.globalAlpha = alpha * 0.45;
    for (let i = 2; i < N; i++) {
      const [qx, qy, d] = rib[i];
      const k = half(i / N) * 0.92 * s;
      g.beginPath();
      g.moveTo(qx, qy);
      g.quadraticCurveTo(qx - Math.sin(d) * k * 0.6, qy + Math.cos(d) * k * 0.6, qx - Math.sin(d) * k + Math.cos(d) * wide * 0.28, qy + Math.cos(d) * k + Math.sin(d) * wide * 0.28);
      g.stroke();
    }
  }
  g.globalAlpha = alpha;
  g.strokeStyle = shade(colour, 0.66);
  g.lineWidth = Math.max(1, len / 130);
  g.beginPath();
  rib.forEach(([qx, qy], i) => (i ? g.lineTo(qx, qy) : g.moveTo(qx, qy)));
  g.stroke();
}

/** A feathered palm frond. */
function frond(g: CanvasRenderingContext2D, x: number, y: number, len: number, a: number, colour: string, alpha: number) {
  const N = 30;
  let [px, py, dir] = [x, y, a];
  g.strokeStyle = colour;
  g.globalAlpha = alpha;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const l = len * 0.36 * Math.sin(Math.PI * (0.12 + t * 0.84)) ** 0.8;
    g.lineWidth = Math.max(1, len / 75) * (1 - t * 0.4);
    for (const s of [-1, 1]) {
      const d = dir + s * (1.05 - t * 0.55);
      g.beginPath();
      g.moveTo(px, py);
      g.quadraticCurveTo(px + Math.cos(d) * l * 0.55, py + Math.sin(d) * l * 0.55, px + Math.cos(d) * l, py + Math.sin(d) * l + l * 0.28);
      g.stroke();
    }
    px += Math.cos(dir) * (len / N);
    py += Math.sin(dir) * (len / N);
    dir += (Math.cos(a) * 1.5) / N;
  }
}

function palm(g: CanvasRenderingContext2D, x: number, foot: number, tall: number, colour: string, alpha: number, rnd: () => number) {
  const top = foot - tall;
  const w = tall * 0.035;
  g.globalAlpha = alpha;
  g.fillStyle = colour;
  g.beginPath();
  g.moveTo(x - w, foot);
  g.quadraticCurveTo(x - w * 0.2, foot - tall * 0.5, x - w * 0.5, top);
  g.lineTo(x + w * 0.5, top);
  g.quadraticCurveTo(x + w, foot - tall * 0.5, x + w, foot);
  g.fill();
  g.strokeStyle = shade(colour, 0.75);
  g.lineWidth = 1.5;
  for (let k = 0; k < 24; k++) {
    const y = foot - (tall * k) / 24;
    g.globalAlpha = alpha * 0.5;
    g.beginPath();
    g.moveTo(x - w * 0.8, y);
    g.quadraticCurveTo(x, y + 5, x + w * 0.8, y);
    g.stroke();
  }
  const n = 13;
  for (let i = 0; i < n; i++) frond(g, x, top, tall * (0.42 + rnd() * 0.14), -Math.PI * (0.02 + (0.96 * (i + rnd() * 0.5)) / n), shade(colour, 0.85 + rnd() * 0.35), alpha);
}

function banana(g: CanvasRenderingContext2D, x: number, foot: number, size: number, colour: string, alpha: number, rnd: () => number) {
  const angles = [-0.12, -0.9, -0.24, -0.78, -0.36, -0.64, -0.5];
  g.globalAlpha = alpha;
  g.strokeStyle = shade(colour, 0.9);
  for (const k of angles) {
    const a = k * Math.PI;
    const stem = size * (0.42 + rnd() * 0.18);
    const [sx, sy] = [x + Math.cos(a) * stem * 0.35, foot - stem];
    g.globalAlpha = alpha;
    g.lineWidth = size * 0.02;
    g.beginPath();
    g.moveTo(x, foot);
    g.quadraticCurveTo(x, foot - stem * 0.6, sx, sy);
    g.stroke();
    broadLeaf(g, sx, sy, size * (0.5 + rnd() * 0.12), a, size * 0.11, shade(colour, 0.9 + rnd() * 0.25), alpha, rnd);
  }
}

/** Washed palms and banana plants on plaster, `ratio` = width : height. */
export function palmMural(color: string, ratio: number) {
  const key = `mural|${color}|${ratio.toFixed(2)}`;
  return picture(key, Math.min(4096, 1536 * ratio), 1536, 11, (g, w, h, rnd) => {
    g.fillStyle = color;
    g.fillRect(0, 0, w, h);
    const ink = `#${new THREE.Color(color).lerp(new THREE.Color("#66502f"), 0.62).getHexString()}`;
    // clouds of plaster
    for (let i = 0; i < 260; i++) {
      const [x, y, r] = [rnd() * w, rnd() * h, h * (0.06 + rnd() * 0.22)];
      const f = g.createRadialGradient(x, y, 0, x, y, r);
      f.addColorStop(0, rnd() > 0.5 ? "rgba(255,255,255,0.10)" : "rgba(120,100,75,0.05)");
      f.addColorStop(1, "rgba(255,255,255,0)");
      g.globalAlpha = 1;
      g.fillStyle = f;
      g.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    const n = Math.max(3, Math.round(ratio * 3.6));
    for (let i = 0; i < n + 1; i++) palm(g, ((i + 0.2 + rnd() * 0.6) * w) / (n + 1), h * 0.78, h * (0.34 + rnd() * 0.12), ink, 0.28, rnd);
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5 + (rnd() - 0.5) * 0.35) * w) / n;
      if (i % 2 === 0) palm(g, x, h * 0.84, h * (0.44 + rnd() * 0.12), ink, 0.72, rnd);
      else banana(g, x, h * 0.84, h * (0.5 + rnd() * 0.1), ink, 0.8, rnd);
    }
    for (let i = 0; i < n * 2; i++) banana(g, rnd() * w, h * (0.86 + rnd() * 0.1), h * (0.2 + rnd() * 0.12), ink, 0.6, rnd);
  });
}

/** Large leaves on plaster in a frame. */
export function leafArt(color: string, ratio: number) {
  return picture(`leaf|${color}|${ratio.toFixed(1)}`, 1024 * ratio, 1024, 5, (g, w, h, rnd) => {
    g.fillStyle = "#ece8df";
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 3000; i++) {
      g.globalAlpha = 0.05;
      g.fillStyle = rnd() > 0.5 ? "#fff" : "#8a7d6a";
      g.fillRect(rnd() * w, rnd() * h, 3 + rnd() * 14, 2 + rnd() * 5);
    }
    for (const [x, y, l, a] of [[0.36, 0.42, 0.42, -0.62], [0.5, 0.36, 0.38, -0.5], [0.6, 0.45, 0.42, -0.36], [0.4, 0.62, 0.36, -0.86], [0.62, 0.66, 0.36, -0.16]]) {
      g.globalAlpha = 1;
      g.strokeStyle = shade(color, 0.8);
      g.lineWidth = h * 0.008;
      g.beginPath();
      g.moveTo(w * 0.5, h * 0.97);
      g.quadraticCurveTo(w * (0.5 + (x - 0.5) * 0.4), h * 0.8, w * x, h * y);
      g.stroke();
      broadLeaf(g, w * x, h * y, h * l * 0.85, a * Math.PI, h * 0.095, shade(color, 0.85 + rnd() * 0.4), 1, rnd);
    }
  });
}

/** An abstract canvas in the room's own colours. */
export function abstractArt(a: string, b: string, ratio: number) {
  return picture(`abstract|${a}|${b}|${ratio.toFixed(1)}`, 1024, 1024 / ratio, 7, (g, w, h, rnd) => {
    g.fillStyle = "#ece5d8";
    g.fillRect(0, 0, w, h);
    for (const [colour, y, n] of [[shade(b, 0.9), 0.35, 5], [a, 0.6, 6], ["#2f2b28", 0.72, 2], ["#c9a15a", 0.5, 2]] as const) {
      for (let i = 0; i < n; i++) {
        g.fillStyle = colour;
        g.globalAlpha = 0.22 + rnd() * 0.4;
        g.beginPath();
        const [x0, x1] = [rnd() * 0.5 * w, (0.5 + rnd() * 0.5) * w];
        const top = (y + (rnd() - 0.5) * 0.35) * h;
        const t = (0.05 + rnd() * 0.24) * h;
        g.moveTo(x0, top);
        g.bezierCurveTo(x0 + (x1 - x0) * 0.3, top - t, x0 + (x1 - x0) * 0.7, top + t * 0.6, x1, top - t * 0.2);
        g.bezierCurveTo(x1 - (x1 - x0) * 0.2, top + t, x0 + (x1 - x0) * 0.4, top + t * 1.3, x0, top + t * 0.7);
        g.fill();
      }
    }
    // brush grain
    for (let i = 0; i < 5000; i++) {
      g.globalAlpha = 0.03 + rnd() * 0.05;
      g.fillStyle = rnd() > 0.5 ? "#ffffff" : "#3a2f26";
      g.fillRect(rnd() * w, rnd() * h, 20 + rnd() * 90, 1 + rnd() * 1.5);
    }
  });
}

/** Rug with rows of arches over half of it. */
export function arcRug(color: string, ratio: number) {
  return picture(`arc|${color}|${ratio.toFixed(1)}`, 1024 * ratio, 1024, 3, (g, w, h, rnd) => {
    g.fillStyle = color;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = shade(color, 0.42);
    g.lineWidth = h * 0.011;
    g.save();
    g.beginPath();
    g.rect(0, 0, w * 0.5, h);
    g.clip();
    for (const [cx, cy] of [[0.25, 1], [0, 0.42], [0.5, 0.42]]) {
      g.fillStyle = color;
      g.beginPath();
      g.arc(cx * w, cy * h, h * 0.5, 0, Math.PI * 2);
      g.fill();
      for (let r = h * 0.05; r < h * 0.5; r += h * 0.034) {
        g.beginPath();
        g.arc(cx * w, cy * h, r, 0, Math.PI * 2);
        g.stroke();
      }
    }
    g.restore();
    g.fillStyle = shade(color, 0.8);
    g.globalAlpha = 0.5;
    g.fillRect(w * 0.5, 0, w * 0.5, h);
    for (let i = 0; i < 26000; i++) {
      g.globalAlpha = 0.1;
      g.fillStyle = rnd() > 0.5 ? "#fff" : "#222";
      g.fillRect(rnd() * w, rnd() * h, 2, 5);
    }
  }, 1);
}

/** Woven rug: rows of small diamonds, worn away in places. */
export function wornRug(color: string, ratio: number) {
  return picture(`worn|${color}|${ratio.toFixed(1)}`, 1400 * ratio, 1400, 9, (g, w, h, rnd) => {
    g.fillStyle = shade(color, 1.12);
    g.fillRect(0, 0, w, h);
    const s = h / 26;
    for (let r = 0; r * s < h; r++)
      for (let c = 0; c * s * 1.5 < w + s; c++) {
        const [x, y] = [c * s * 1.5 + (r % 2 ? s * 0.75 : 0), (r + 0.5) * s];
        for (const [k, a] of [[0.92, 0.5], [0.5, 0.75]]) {
          g.globalAlpha = a * (0.35 + 0.65 * rnd());
          g.strokeStyle = shade(color, 0.42 + rnd() * 0.25);
          g.lineWidth = h * 0.0034;
          g.beginPath();
          g.moveTo(x - s * 0.72 * k, y);
          g.lineTo(x, y - s * 0.48 * k);
          g.lineTo(x + s * 0.72 * k, y);
          g.lineTo(x, y + s * 0.48 * k);
          g.closePath();
          g.stroke();
        }
      }
    for (let i = 0; i < 420; i++) {
      const [x, y, r] = [rnd() * w, rnd() * h, h * (0.02 + rnd() * 0.09)];
      const f = g.createRadialGradient(x, y, 0, x, y, r);
      const c = new THREE.Color(shade(color, rnd() > 0.3 ? 1.12 : 0.75)).getStyle().slice(4, -1);
      f.addColorStop(0, `rgba(${c},0.5)`);
      f.addColorStop(1, `rgba(${c},0)`);
      g.globalAlpha = 1;
      g.fillStyle = f;
      g.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    // threads
    for (let i = 0; i < 90000; i++) {
      g.globalAlpha = 0.13;
      g.fillStyle = rnd() > 0.5 ? "#fff" : "#2a2a2a";
      g.fillRect(rnd() * w, rnd() * h, 5, 2);
    }
  }, 1);
}

const tiles = new Map<string, THREE.MeshPhysicalMaterial>();
/** Glazed brick tiles 20 × 10 cm in running bond; one repeat covers 0.8 m. */
export function brickTiles(color: string): THREE.MeshPhysicalMaterial {
  let m = tiles.get(color);
  if (m) return m;
  const N = 1024;
  const draw = (base: (rnd: () => number) => string, joint: string, edge: [string, string] | null) =>
    canvas(N, N, 9, (g, w, h, rnd) => {
      g.fillStyle = joint;
      g.fillRect(0, 0, w, h);
      const [tw, th, j] = [w / 4, h / 8, 3];
      for (let r = 0; r < 8; r++)
        for (let c = -1; c < 4; c++) {
          const x = c * tw + (r % 2) * (tw / 2);
          // the tile cut by the edge must look the same on both sides
          const tone = r % 2 && c === -1 ? base(() => 0.5) : base(r % 2 && c === 3 ? () => 0.5 : rnd);
          g.fillStyle = tone;
          g.fillRect(x + j, r * th + j, tw - 2 * j, th - 2 * j);
          if (!edge) continue;
          const b = 13;
          for (const [k, colour] of [[0, edge[0]], [1, edge[1]]] as const) {
            g.fillStyle = colour;
            g.fillRect(x + j, k ? (r + 1) * th - j - b : r * th + j, tw - 2 * j, b);
            g.fillRect(k ? x + tw - j - b : x + j, r * th + j, b, th - 2 * j);
          }
        }
    });
  const map = new THREE.CanvasTexture(draw((rnd) => shade(color, 0.95 + rnd() * 0.07), shade(color, 0.72), null));
  map.colorSpace = THREE.SRGBColorSpace;
  const bump = new THREE.CanvasTexture(draw(() => "#ffffff", "#000000", ["#9a9a9a", "#9a9a9a"]));
  for (const t of [map, bump]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
  }
  m = new THREE.MeshPhysicalMaterial({ map, bumpMap: bump, bumpScale: 1.6, roughness: 0.16, clearcoat: 0.6, clearcoatRoughness: 0.06 });
  m.userData.project = 0.8;
  m.userData.upright = true;
  tiles.set(color, m);
  return m;
}

const roofs = new Map<string, THREE.MeshStandardMaterial>();
/** Clay roof tiles in rows, 1.6 m to a repeat; the shape brings its own coordinates. */
export function roofTiles(color: string): THREE.MeshStandardMaterial {
  let m = roofs.get(color);
  if (m) return m;
  const N = 1024;
  const [rows, cols] = [5, 7];
  const paint = (tone: boolean) =>
    canvas(N, N, 31, (g, w, h, rnd) => {
      const [tw, th] = [w / cols, h / rows];
      for (let r = 0; r < rows; r++)
        for (let c = 0; c < cols; c++) {
          const [x, y] = [c * tw, r * th];
          const base = tone ? shade(color, 0.86 + rnd() * 0.26) : "#8c8c8c";
          // a hollow and a roll beside each other
          const f = g.createLinearGradient(x, 0, x + tw, 0);
          const at = (p: number, k: number) => f.addColorStop(p, shade(base, k));
          at(0, 0.55);
          at(0.16, 0.95);
          at(0.42, 0.8);
          at(0.62, 1.12);
          at(0.8, 1.2);
          at(1, 0.6);
          g.fillStyle = f;
          g.fillRect(x, y, tw + 1, th + 1);
          // each row lies on the next one and shades it
          const d = g.createLinearGradient(0, y, 0, y + th);
          d.addColorStop(0, "rgba(0,0,0,0.55)");
          d.addColorStop(0.14, "rgba(0,0,0,0.08)");
          d.addColorStop(0.9, "rgba(255,255,255,0.1)");
          d.addColorStop(1, "rgba(255,255,255,0.22)");
          g.fillStyle = d;
          g.fillRect(x, y, tw + 1, th + 1);
        }
    });
  const map = new THREE.CanvasTexture(paint(true));
  map.colorSpace = THREE.SRGBColorSpace;
  const bump = new THREE.CanvasTexture(paint(false));
  for (const t of [map, bump]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
  }
  m = new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 3, roughness: 0.82 });
  m.userData.metres = 1.6;
  roofs.set(color, m);
  return m;
}

const signs = new Map<string, THREE.MeshStandardMaterial>();
/** Raised letters of a name plate on a clear sheet of `ratio` times its height. */
export function signText(text: string, color: string, ratio: number): THREE.MeshStandardMaterial {
  const key = `${text}|${color}|${ratio.toFixed(1)}`;
  let m = signs.get(key);
  if (m) return m;
  const map = new THREE.CanvasTexture(
    canvas(Math.min(2048, 256 * ratio), 256, 1, (g, w, h) => {
      let px = h * 0.7;
      const set = () => (g.font = `600 ${px}px Georgia, "Times New Roman", serif`);
      set();
      while (g.measureText(text).width > w * 0.94 && px > 12) {
        px *= 0.94;
        set();
      }
      g.fillStyle = color;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(text, w / 2, h / 2);
    }),
  );
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  m = new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.4, metalness: 0.3 });
  signs.set(key, m);
  return m;
}
