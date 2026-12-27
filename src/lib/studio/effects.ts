// Light, weather, festival and drawing-board effects for free designs. Everything
// is computed: the same numbers give the same picture, and `t` lets it move.

export type Ctx2D = CanvasRenderingContext2D;
export interface Area { x: number; y: number; w: number; h: number }
type Draw = (c: Ctx2D, a: Area, o: { colors: string[]; amount: number; seed: number; t: number }) => void;

const TAU = Math.PI * 2;
export function random(seed: number) {
  let a = (seed * 2654435761) >>> 0 || 1;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export const alpha = (h: string, a: number) => `rgba(${hex(h).join(",")},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
export const blend = (a: string, b: string, k: number) => `#${hex(a).map((v, i) => Math.round(v + (hex(b)[i] - v) * k).toString(16).padStart(2, "0")).join("")}`;
const pick = <T,>(l: T[], r: number) => l[Math.min(l.length - 1, Math.floor(r * l.length))];
const or = (c: string[], ...d: string[]) => (c.length ? c.map((x) => x.slice(0, 7)) : d);

// one soft dot per colour, stamped many times: far quicker than shadows
const dots = new Map<string, HTMLCanvasElement>();
function dot(color: string, hard = false) {
  const key = color + hard;
  let c = dots.get(key);
  if (!c) {
    c = Object.assign(document.createElement("canvas"), { width: 128, height: 128 });
    const x = c.getContext("2d")!, g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    if (hard) { g.addColorStop(0, alpha(color, 0.5)); g.addColorStop(0.8, alpha(color, 0.62)); g.addColorStop(0.93, alpha(color, 0.9)); g.addColorStop(1, alpha(color, 0)); }
    else { g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.08, alpha(blend(color, "#ffffff", 0.6), 0.95)); g.addColorStop(0.28, alpha(color, 0.42)); g.addColorStop(0.6, alpha(color, 0.1)); g.addColorStop(1, alpha(color, 0)); }
    x.fillStyle = g;
    x.fillRect(0, 0, 128, 128);
    dots.set(key, c);
  }
  return c;
}
function glowAt(c: Ctx2D, color: string, x: number, y: number, r: number, a: number, hard = false) {
  if (a <= 0.004 || r <= 0) return;
  c.globalAlpha = Math.min(1, a);
  c.drawImage(dot(color, hard), x - r, y - r, r * 2, r * 2);
}
/** Runs with its own transparency and light on top of what is there. */
function lit(c: Ctx2D, f: (base: number) => void) {
  const base = c.globalAlpha;
  c.save();
  if (c.globalCompositeOperation === "source-over") c.globalCompositeOperation = "lighter";
  f(base);
  c.restore();
}
const soft = (x: number) => { const k = Math.max(0, Math.min(1, x)); return k * k * (3 - 2 * k); };

const fireworks: Draw = (c, a, { colors, amount, seed, t }) => {
  const cs = or(colors, "#ffd36b", "#ff8a4c", "#ffe9b8", "#f25c9a"), n = Math.round(3 + amount * 5), r = random(seed), size = Math.min(a.w, a.h * 1.4);
  lit(c, (base) => {
    for (let i = 0; i < n; i++) {
      const big = i === 0 ? 0.36 : 0.13 + r() * 0.17, slot = (i + 0.5) / n;
      // spread along the width; the largest one off the centre
      const cx = a.x + a.w * (i === 0 ? (r() < 0.5 ? 0.3 : 0.7) : (slot * 0.94 + r() * 0.06)), cy = a.y + a.h * (i === 0 ? 0.4 : 0.14 + r() * 0.6), R = size * big, main = pick(cs, r()), tip = pick(cs, r()), rays = Math.round(46 + big * 150), late = i * 0.42 + r() * 0.3, kind = r();
      const cycle = 2.7 + r() * 0.8, age = Number.isFinite(t) ? ((t - late) % cycle) / 1.7 : 0.62 + r() * 0.2;
      if (age <= 0 || age > 1.45) { for (let j = 0; j < rays * 3; j++) r(); continue; }
      const open = 1 - (1 - Math.min(1, age)) ** 3, gone = 1 - soft((age - 0.75) / 0.7);
      glowAt(c, main, cx, cy, R * 1.25, base * 0.34 * gone);
      if (age < 0.25) glowAt(c, "#ffffff", cx, cy, R * 0.6, base * (1 - age * 4));
      for (let j = 0; j < rays; j++) {
        const an = (j / rays) * TAU + r() * 0.12, len = R * (kind < 0.35 ? 0.92 + r() * 0.08 : 0.45 + 0.55 * Math.sqrt(r())) * open, fall = R * 0.16 * age * age, hue = r() < 0.5 ? main : tip;
        const x1 = cx + Math.cos(an) * len, y1 = cy + Math.sin(an) * len + fall, x0 = cx + Math.cos(an) * len * 0.38, y0 = cy + Math.sin(an) * len * 0.38 + fall * 0.25;
        const g = c.createLinearGradient(x0, y0, x1, y1);
        g.addColorStop(0, alpha(hue, 0));
        g.addColorStop(0.75, alpha(hue, 0.55));
        g.addColorStop(1, alpha(blend(hue, "#ffffff", 0.65), 0.95));
        c.globalAlpha = base * gone;
        c.strokeStyle = g;
        c.lineWidth = Math.max(1, size * 0.0021);
        c.lineCap = "round";
        c.beginPath();
        c.moveTo(x0, y0);
        c.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2 - fall * 0.3, x1, y1);
        c.stroke();
        glowAt(c, hue, x1, y1, size * 0.0085 * (0.7 + (j % 3) * 0.35), base * gone);
      }
    }
  });
};

const bokeh: Draw = (c, a, { colors, amount, seed, t }) => {
  const cs = or(colors, "#ffcf70", "#ff9d4d", "#fff0c9"), r = random(seed), n = Math.round(14 + amount * 46), u = Math.min(a.w, a.h), tt = Number.isFinite(t) ? t : 0;
  lit(c, (base) => { for (let i = 0; i < n; i++) { const z = r(), q = u * (0.012 + z * z * 0.085), v = 0.25 + r() * 0.75; glowAt(c, pick(cs, r()), a.x + r() * a.w + Math.sin(tt * 0.4 + i) * q * 0.4, a.y + ((r() * a.h - tt * u * 0.012 * (1 + z)) % a.h + a.h) % a.h, q, base * v * (0.6 - z * 0.34) * (0.8 + 0.2 * Math.sin(tt * 1.5 + i * 2.1)), true); } });
};

const star4 = (c: Ctx2D, x: number, y: number, r: number, thin = 0.09) => { c.beginPath(); for (let i = 0; i < 8; i++) { const q = i % 2 ? r * thin * 1.6 : r, an = (i / 8) * TAU - Math.PI / 2; c.lineTo(x + Math.cos(an) * q, y + Math.sin(an) * q); } c.closePath(); c.fill(); };
const sparkles: Draw = (c, a, { colors, amount, seed, t }) => {
  const cs = or(colors, "#fff2c2", "#ffd873"), r = random(seed), n = Math.round(8 + amount * 34), u = Math.min(a.w, a.h), tt = Number.isFinite(t) ? t : 1;
  lit(c, (base) => { for (let i = 0; i < n; i++) { const x = a.x + r() * a.w, y = a.y + r() * a.h, big = r() ** 3, q = u * (0.008 + big * 0.045), p = 0.45 + 0.55 * Math.abs(Math.sin(tt * (1 + r()) + r() * 9)), col = pick(cs, r()); glowAt(c, col, x, y, q * 1.1, base * p * 0.7); c.globalAlpha = base * p; c.fillStyle = blend(col, "#ffffff", 0.6); star4(c, x, y, q * (0.7 + 0.3 * p)); } });
};

const dust: Draw = (c, a, { colors, amount, seed, t }) => {
  const cs = or(colors, "#ffd98a", "#fff3d0", "#e9a93c"), r = random(seed), n = Math.round(90 + amount * 380), u = Math.min(a.w, a.h), tt = Number.isFinite(t) ? t : 0;
  // a ribbon of gold dust with loose grains around it
  lit(c, (base) => { for (let i = 0; i < n; i++) { const p = r(), wide = (r() + r() + r() - 1.5) * a.h * 0.3, x = a.x + p * a.w, y = a.y + a.h * (0.5 + 0.22 * Math.sin(p * 5.2 + seed + tt * 0.25)) + wide, z = r() ** 5; glowAt(c, pick(cs, r()), x, y, u * (0.0042 + z * 0.02), base * (0.35 + 0.65 * r()) * (0.7 + 0.3 * Math.sin(tt * 3 + i))); } });
};

const confetti: Draw = (c, a, { colors, amount, seed, t }) => {
  const cs = or(colors, "#ffc93c", "#ff6b6b", "#4ecdc4", "#ffffff", "#8e7dff"), r = random(seed), n = Math.round(30 + amount * 130), u = Math.min(a.w, a.h), tt = Number.isFinite(t) ? t : 1.4, base = c.globalAlpha;
  c.save();
  for (let i = 0; i < n; i++) {
    const z = 0.5 + r() * 0.9, x = a.x + r() * a.w, y = a.y + (((r() * a.h + tt * u * 0.16 * z) % (a.h * 1.05)) + a.h * 1.05) % (a.h * 1.05), q = u * 0.011 * z, turn = r() * TAU + tt * (r() * 4 - 2), flat = Math.cos(tt * (2 + r() * 3) + r() * TAU), shape = r();
    c.save();
    c.globalAlpha = base * (0.75 + 0.25 * r());
    c.translate(x + Math.sin(tt * 1.3 + i) * q, y);
    c.rotate(turn);
    c.scale(1, 0.25 + 0.75 * Math.abs(flat));
    c.fillStyle = flat < 0 ? blend(pick(cs, shape), "#000000", 0.18) : pick(cs, shape);
    if (i % 5 === 0) { c.strokeStyle = c.fillStyle; c.lineWidth = q * 0.42; c.beginPath(); c.moveTo(-q * 2, 0); c.bezierCurveTo(-q, -q * 2, q, q * 2, q * 2, 0); c.stroke(); } else if (i % 3 === 0) { c.beginPath(); c.arc(0, 0, q * 0.7, 0, TAU); c.fill(); } else c.fillRect(-q, -q * 0.55, q * 2, q * 1.1);
    c.restore();
  }
  c.restore();
};

/** Broad beams from the top middle of the area. */
const rays: Draw = (c, a, { colors, amount, seed, t }) => {
  const col = or(colors, "#ffe2a0")[0], r = random(seed), n = 14, tt = Number.isFinite(t) ? t : 0, L = Math.hypot(a.w, a.h) * 1.1, x = a.x + a.w / 2, y = a.y + a.h / 2;
  lit(c, (base) => { for (let i = 0; i < n; i++) { const an = (i / n) * TAU + r() * 0.2 + tt * 0.03, w = 0.05 + r() * 0.13, g = c.createRadialGradient(x, y, 0, x, y, L * 0.62); g.addColorStop(0, alpha(col, 0.34 * (0.4 + amount * 0.6))); g.addColorStop(1, alpha(col, 0)); c.globalAlpha = base; c.fillStyle = g; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(an - w) * L, y + Math.sin(an - w) * L); c.lineTo(x + Math.cos(an + w) * L, y + Math.sin(an + w) * L); c.closePath(); c.fill(); } });
};
/** A flat sunburst for posters. */
const burst: Draw = (c, a, { colors, amount, t }) => {
  const cs = or(colors, "#ffffff"), n = Math.round(14 + amount * 22), x = a.x + a.w / 2, y = a.y + a.h / 2, L = Math.hypot(a.w, a.h), turn = Number.isFinite(t) ? t * 0.04 : 0;
  c.save();
  c.beginPath();
  c.rect(a.x, a.y, a.w, a.h);
  c.clip();
  c.fillStyle = cs[0];
  for (let i = 0; i < n; i++) { const an = (i / n) * TAU + turn; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(an) * L, y + Math.sin(an) * L); c.lineTo(x + Math.cos(an + Math.PI / n) * L, y + Math.sin(an + Math.PI / n) * L); c.closePath(); c.fill(); }
  c.restore();
};
const glow: Draw = (c, a, { colors, amount }) => {
  const col = or(colors, "#ffc266")[0], x = a.x + a.w / 2, y = a.y + a.h / 2;
  lit(c, (base) => { c.globalAlpha = base; c.translate(x, y); c.scale(a.w / 2, a.h / 2); const g = c.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, alpha(col, 0.35 + amount * 0.6)); g.addColorStop(0.45, alpha(col, (0.35 + amount * 0.6) * 0.32)); g.addColorStop(1, alpha(col, 0)); c.fillStyle = g; c.fillRect(-1, -1, 2, 2); });
};
const stars: Draw = (c, a, { colors, amount, seed, t }) => {
  const cs = or(colors, "#ffffff", "#cfe0ff", "#ffeec4"), r = random(seed), n = Math.round(80 + amount * 320), u = Math.min(a.w, a.h), tt = Number.isFinite(t) ? t : 0;
  lit(c, (base) => { for (let i = 0; i < n; i++) { const m = r() ** 8; glowAt(c, pick(cs, r()), a.x + r() * a.w, a.y + r() * a.h, u * (0.0018 + m * 0.009), base * (0.3 + 0.7 * r()) * (0.75 + 0.25 * Math.sin(tt * 2 + i))); } });
};

/** Bulbs on a hanging wire. */
const lights: Draw = (c, a, { colors, amount, seed, t }) => {
  const cs = or(colors, "#ffc865"), wires = 1 + Math.round(amount * 2), tt = Number.isFinite(t) ? t : 0, base = c.globalAlpha, r = random(seed);
  for (let w = 0; w < wires; w++) {
    const y0 = a.y + r() * a.h * 0.3, y1 = a.y + r() * a.h * 0.3, sag = a.h * (0.45 + r() * 0.4), at = (u: number) => [a.x + a.w * u, y0 + (y1 - y0) * u + sag * 4 * u * (1 - u)] as const, n = 11 + w * 2;
    c.save();
    c.globalAlpha = base * 0.8;
    c.strokeStyle = "#3a2c20";
    c.lineWidth = Math.max(1.5, a.w * 0.0022);
    c.beginPath();
    for (let i = 0; i <= 40; i++) c.lineTo(...at(i / 40));
    c.stroke();
    c.restore();
    for (let i = 0; i < n; i++) { const [x, y] = at((i + 0.5) / n), q = a.w * 0.0085, col = pick(cs, r()), on = 0.82 + 0.18 * Math.sin(tt * 2.2 + i * 1.7); c.save(); c.globalAlpha = base; c.fillStyle = "#2a211a"; c.fillRect(x - q * 0.4, y, q * 0.8, q); c.restore(); lit(c, () => { glowAt(c, col, x, y + q * 2, q * 5.5, base * 0.5 * on); glowAt(c, blend(col, "#ffffff", 0.35), x, y + q * 2, q * 1.7, base * on); }); }
  }
};

/** Clay lamps with a living flame, in a row. */
export function diya(c: Ctx2D, x: number, y: number, s: number, t: number, col = "#ff9d2e") {
  const base = c.globalAlpha, sway = Math.sin(t * 5 + x) * 0.05;
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  lit(c, () => { glowAt(c, col, 0, -0.62, 1.5, base * 0.55); glowAt(c, "#ffe2a6", 0, -0.55, 0.6, base * 0.7); });
  const clay = c.createLinearGradient(-0.6, 0, 0.6, 0.4);
  clay.addColorStop(0, "#d9803f"); clay.addColorStop(0.45, "#a9501f"); clay.addColorStop(1, "#5e260d");
  c.fillStyle = clay;
  c.beginPath(); c.moveTo(-0.62, -0.06); c.bezierCurveTo(-0.55, 0.42, 0.55, 0.42, 0.62, -0.06); c.bezierCurveTo(0.4, 0.06, -0.4, 0.06, -0.62, -0.06); c.fill();
  c.fillStyle = "#7c3413"; c.beginPath(); c.ellipse(0, -0.06, 0.62, 0.115, 0, 0, TAU); c.fill();
  c.fillStyle = "#e9a24a"; c.beginPath(); c.ellipse(0, -0.05, 0.52, 0.08, 0, 0, TAU); c.fill();
  c.strokeStyle = "#ffd98f"; c.lineWidth = 0.03; c.beginPath(); c.ellipse(0, -0.06, 0.62, 0.115, 0, 0.15, Math.PI - 0.15); c.stroke();
  for (let i = -3; i <= 3; i++) { c.fillStyle = "#ffcf6e"; c.beginPath(); c.arc(i * 0.13, 0.15 - Math.abs(i) * 0.016, 0.026, 0, TAU); c.fill(); }
  c.rotate(sway);
  for (const [w, h, f] of [[0.19, 0.78, "#ff7a14"], [0.13, 0.6, "#ffb52e"], [0.07, 0.4, "#fff6d8"]] as const) { c.fillStyle = f; c.beginPath(); c.moveTo(0, -0.1); c.bezierCurveTo(w * 1.5, -0.18, w * 0.9, -h * 0.62, 0, -h - 0.05); c.bezierCurveTo(-w * 0.9, -h * 0.62, -w * 1.5, -0.18, 0, -0.1); c.fill(); }
  c.restore();
}
const diyas: Draw = (c, a, { colors, amount, t }) => {
  const n = Math.max(1, Math.round(1 + amount * 8)), s = Math.min((a.w / n) * 0.62, a.h * 0.62), tt = Number.isFinite(t) ? t : 0;
  for (let i = 0; i < n; i++) diya(c, a.x + (a.w * (i + 0.5)) / n, a.y + a.h * 0.66 + Math.sin((i / Math.max(1, n - 1)) * Math.PI) * a.h * 0.03, s, tt, or(colors, "#ff9d2e")[0]);
};

/** A round flower pattern in several colours, as laid out on the ground. */
const rangoli: Draw = (c, a, { colors, amount, t }) => {
  const cs = or(colors, "#f2b33d", "#e4572e", "#f7e3af", "#c2185b"), R = Math.min(a.w, a.h) / 2, x = a.x + a.w / 2, y = a.y + a.h / 2, turn = Number.isFinite(t) ? t * 0.03 : 0, rings = 4 + Math.round(amount * 2);
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  for (let k = rings; k >= 1; k--) {
    const q = (R * k) / rings, n = 8 + k * 4, col = cs[k % cs.length], w = (TAU * q) / n;
    for (let i = 0; i < n; i++) { c.save(); c.rotate((i / n) * TAU + (k % 2 ? Math.PI / n : 0)); c.fillStyle = col; c.beginPath(); c.moveTo(0, -q * 0.6); c.bezierCurveTo(w * 0.62, -q * 0.74, w * 0.42, -q * 0.94, 0, -q); c.bezierCurveTo(-w * 0.42, -q * 0.94, -w * 0.62, -q * 0.74, 0, -q * 0.6); c.fill(); c.fillStyle = blend(col, "#ffffff", 0.55); c.beginPath(); c.moveTo(0, -q * 0.68); c.bezierCurveTo(w * 0.28, -q * 0.76, w * 0.18, -q * 0.88, 0, -q * 0.92); c.bezierCurveTo(-w * 0.18, -q * 0.88, -w * 0.28, -q * 0.76, 0, -q * 0.68); c.fill(); c.fillStyle = cs[(k + 1) % cs.length]; c.beginPath(); c.arc(w * 0.5, -q * 0.93, q * 0.02 + 1.5, 0, TAU); c.fill(); c.restore(); }
  }
  c.fillStyle = cs[0]; c.beginPath(); c.arc(0, 0, R * 0.09, 0, TAU); c.fill();
  c.restore();
};

const kites: Draw = (c, a, { colors, amount, seed, t }) => {
  const cs = or(colors, "#e4572e", "#f2b33d", "#17a398", "#c2185b", "#3a7bd5"), n = Math.round(3 + amount * 9), r = random(seed), u = Math.min(a.w, a.h), tt = Number.isFinite(t) ? t : 0;
  for (let i = 0; i < n; i++) {
    const z = i === 0 ? 1.25 : 0.35 + r() * 0.65, q = u * 0.095 * z, x = a.x + a.w * ((i + 0.2 + r() * 0.6) / n) + Math.sin(tt * 0.8 + i) * q * 0.35, y = a.y + a.h * (0.1 + r() * 0.75) + Math.cos(tt * 1.1 + i * 2) * q * 0.25, col = cs[i % cs.length], two = cs[(i + 2) % cs.length];
    c.save();
    c.translate(x, y);
    c.rotate((r() - 0.5) * 0.9 + Math.sin(tt * 1.3 + i) * 0.08);
    c.strokeStyle = "rgba(255,255,255,.55)"; c.lineWidth = Math.max(1, q * 0.018); c.beginPath(); c.moveTo(0, q * 0.1); c.quadraticCurveTo(q * 0.9, q * 3, q * 0.2, q * 5.5); c.stroke();
    const half = (s: 1 | -1, f: string) => { c.fillStyle = f; c.beginPath(); c.moveTo(0, -q); c.lineTo(s * q * 0.86, 0); c.lineTo(0, q); c.closePath(); c.fill(); };
    half(-1, col); half(1, blend(col, "#000000", 0.16));
    c.fillStyle = two; c.beginPath(); c.moveTo(0, -q * 0.5); c.lineTo(q * 0.43, 0); c.lineTo(0, q * 0.5); c.lineTo(-q * 0.43, 0); c.closePath(); c.fill();
    c.fillStyle = "rgba(255,255,255,.22)"; c.beginPath(); c.moveTo(0, -q); c.lineTo(-q * 0.86, 0); c.lineTo(0, -q * 0.1); c.closePath(); c.fill();
    c.strokeStyle = "rgba(60,30,10,.65)"; c.lineWidth = q * 0.03; c.beginPath(); c.moveTo(0, -q); c.lineTo(0, q); c.moveTo(-q * 0.86, 0); c.quadraticCurveTo(0, -q * 0.62, q * 0.86, 0); c.stroke();
    c.fillStyle = two; c.beginPath(); c.moveTo(0, q * 0.92); c.lineTo(q * 0.24, q * 1.36); c.lineTo(-q * 0.24, q * 1.36); c.closePath(); c.fill();
    c.restore();
  }
};

/** Paper lanterns floating up. */
const lanterns: Draw = (c, a, { colors, amount, seed, t }) => {
  const cs = or(colors, "#ff9b3d", "#ffbe5c"), n = Math.round(5 + amount * 22), r = random(seed), u = Math.min(a.w, a.h), tt = Number.isFinite(t) ? t : 0, base = c.globalAlpha;
  for (let i = 0; i < n; i++) {
    const z = 0.18 + 0.82 * r() ** 2.4, q = u * 0.055 * z, x = a.x + r() * a.w + Math.sin(tt * 0.5 + i) * q * 0.5, y = a.y + (((r() * a.h - tt * u * 0.02 * z) % a.h) + a.h) % a.h, col = pick(cs, r());
    lit(c, () => glowAt(c, col, x, y, q * 3, base * (0.35 + 0.3 * z)));
    c.save();
    c.globalAlpha = base * (0.6 + 0.4 * z);
    c.translate(x, y);
    const g = c.createLinearGradient(0, -q * 1.2, 0, q * 1.2);
    g.addColorStop(0, blend(col, "#a03a10", 0.55)); g.addColorStop(0.65, col); g.addColorStop(1, "#fff0c0");
    c.fillStyle = g;
    c.beginPath(); c.moveTo(-q * 0.5, q * 1.1); c.bezierCurveTo(-q * 1.05, -q * 0.2, -q * 0.8, -q * 1.25, 0, -q * 1.25); c.bezierCurveTo(q * 0.8, -q * 1.25, q * 1.05, -q * 0.2, q * 0.5, q * 1.1); c.closePath(); c.fill();
    c.restore();
  }
};
const petals: Draw = (c, a, { colors, amount, seed, t }) => {
  const cs = or(colors, "#ff9d1e", "#ffc02e", "#f2703a"), n = Math.round(14 + amount * 60), r = random(seed), u = Math.min(a.w, a.h), tt = Number.isFinite(t) ? t : 0, base = c.globalAlpha;
  c.save();
  for (let i = 0; i < n; i++) { const z = 0.4 + r() * r() * 1.5, q = u * 0.014 * z, x = a.x + r() * a.w + Math.sin(tt + i) * q * 2, y = a.y + (r() * a.h + tt * u * 0.07 * z) % a.h, col = pick(cs, r()); c.save(); c.globalAlpha = base * 0.95; c.translate(x, y); c.rotate(r() * TAU + tt * 0.7); c.scale(1, 0.45 + 0.55 * r()); const g = c.createLinearGradient(-q, 0, q, 0); g.addColorStop(0, blend(col, "#8a2b00", 0.35)); g.addColorStop(1, blend(col, "#ffffff", 0.25)); c.fillStyle = g; c.beginPath(); c.moveTo(-q, 0); c.bezierCurveTo(-q * 0.5, -q * 0.9, q * 0.7, -q * 0.8, q, 0); c.bezierCurveTo(q * 0.7, q * 0.8, -q * 0.5, q * 0.9, -q, 0); c.fill(); c.restore(); }
  c.restore();
};

/** Houses and towers with lit windows along the bottom of the area. */
const skyline: Draw = (c, a, { colors, amount, seed, t }) => {
  const cs = or(colors, "#0d1b33", "#ffcb6b"), r = random(seed), tt = Number.isFinite(t) ? t : 9, base = c.globalAlpha, lamp = cs[1] ?? "#ffcb6b";
  for (const [depth, tone, low] of [[0, 0.32, 0.5], [1, 0.14, 0.72], [2, 0, 1]] as const) {
    let x = a.x - 20;
    const col = blend(cs[0], cs[2] ?? "#8fb0e0", tone), bottom = a.y + a.h;
    while (x < a.x + a.w) {
      const w = a.w * (0.055 + r() * 0.075), tall = a.h * (depth === 2 ? 0.2 + r() * 0.42 : 0.48 + r() * 0.5) * (depth ? 1 : 0.98), h = tall * (0.6 + 0.4 * low) * soft((tt - depth * 0.15) / 0.9 + 0.2), top = bottom - h, kind = r();
      c.globalAlpha = base;
      c.fillStyle = col;
      c.fillRect(x, top, w + 1, h);
      if (kind < 0.22) c.fillRect(x + w * 0.3, top - w * 0.25, w * 0.4, w * 0.25); else if (kind < 0.4) { c.beginPath(); c.moveTo(x, top); c.lineTo(x + w, top - w * 0.4); c.lineTo(x + w, top); c.fill(); } else if (kind < 0.5) c.fillRect(x + w * 0.48, top - w * 0.6, w * 0.05, w * 0.6);
      const q = Math.max(3, w / 9);
      for (let yy = top + q * 1.4; yy < bottom - q * 2; yy += q * 2.1) for (let xx = x + q; xx < x + w - q; xx += q * 1.9) { const on = r(); if (on < 0.2 + amount * 0.38) { c.globalAlpha = base * (0.35 + depth * 0.25) * (0.6 + on * 1.6); c.fillStyle = on < 0.05 ? "#fff3d2" : lamp; c.fillRect(xx, yy, q, q * 1.15); } }
      x += w + (r() < 0.3 ? a.w * 0.012 : 0);
    }
  }
  c.globalAlpha = base;
};

/** A house on a drawing board: plan with walls, doors, stairs and measures. */
const plan: Draw = (c, a, { colors, t }) => {
  const col = or(colors, "#ffffff")[0], base = c.globalAlpha, W = 14, H = 10, k = Math.min(a.w / (W + 3), a.h / (H + 3)), ox = a.x + (a.w - W * k) / 2, oy = a.y + (a.h - H * k) / 2, grow = Number.isFinite(t) ? soft((t - 0.1) / 2) : 1;
  const L = (list: number[][], w: number, dim = 1) => { c.globalAlpha = base * dim; c.lineWidth = w; let todo = grow * list.length; for (const [x1, y1, x2, y2] of list) { if (todo <= 0) break; const f = Math.min(1, todo--); c.beginPath(); c.moveTo(ox + x1 * k, oy + y1 * k); c.lineTo(ox + (x1 + (x2 - x1) * f) * k, oy + (y1 + (y2 - y1) * f) * k); c.stroke(); } };
  c.save();
  c.strokeStyle = c.fillStyle = col;
  c.lineCap = "square";
  L([[0, 0, 14, 0], [14, 0, 14, 10], [14, 10, 8.6, 10], [6.9, 10, 0, 10], [0, 10, 0, 0], [5, 0, 5, 2.6], [5, 3.8, 5, 5.5], [0, 5.5, 3.4, 5.5], [4.6, 5.5, 9.5, 5.5], [9.5, 0, 9.5, 1.2], [9.5, 2.4, 9.5, 7], [9.5, 8.2, 9.5, 10], [9.5, 6.2, 14, 6.2]], k * 0.17);
  L([[1.4, 0, 3.6, 0], [6.3, 0, 8.3, 0], [14, 1.6, 14, 4.4], [0, 7, 0, 9], [10.6, 10, 12.8, 10]].map(([x1, y1, x2, y2]) => [x1 + (x1 === x2 ? 0.16 : 0), y1 + (y1 === y2 ? 0.16 : 0), x2 + (x1 === x2 ? 0.16 : 0), y2 + (y1 === y2 ? 0.16 : 0)]), k * 0.045, 0.8);
  L([...Array.from({ length: 8 }, (_, i) => [5.4 + i * 0.42, 6, 5.4 + i * 0.42, 7.4]), [5.4, 6, 8.34, 6], [5.4, 7.4, 8.34, 7.4], [1, 1, 3.6, 1], [3.6, 1, 3.6, 3.4], [3.6, 3.4, 1, 3.4], [1, 3.4, 1, 1], [1, 1.7, 3.6, 1.7], [10.6, 1, 13, 1], [13, 1, 13, 3.6], [13, 3.6, 10.6, 3.6], [10.6, 3.6, 10.6, 1], [1, 7, 1.9, 7], [1.9, 7, 1.9, 9.2], [1.9, 9.2, 1, 9.2], [1, 9.2, 1, 7], [3, 7.4, 4.4, 7.4], [4.4, 7.4, 4.4, 8.8], [4.4, 8.8, 3, 8.8], [3, 8.8, 3, 7.4], [10, 9.5, 13.5, 9.5], [10, 9.5, 10, 7.4]], k * 0.04, 0.6);
  c.globalAlpha = base * 0.7 * grow; c.lineWidth = k * 0.04;
  for (const [x, y, r, s] of [[5, 2.6, 1.2, 0], [3.4, 5.5, 1.2, 0], [9.5, 1.2, 1.2, 0], [9.5, 7, 1.2, 0], [6.9, 10, 1.7, -Math.PI / 2]]) { c.beginPath(); c.moveTo(ox + x * k, oy + y * k); c.arc(ox + x * k, oy + y * k, r * k, s, s + Math.PI / 2); c.stroke(); }
  L([[0, -0.9, 14, -0.9], [-0.9, 0, -0.9, 10], ...[0, 5, 9.5, 14].map((x) => [x - 0.15, -0.75, x + 0.15, -1.05]), ...[0, 5.5, 10].map((y) => [-1.05, y + 0.15, -0.75, y - 0.15])], k * 0.04, 0.85);
  c.restore();
};
const grid: Draw = (c, a, { colors, amount }) => {
  const col = or(colors, "#ffffff")[0], u = Math.min(a.w, a.h) * (0.075 - amount * 0.045), base = c.globalAlpha;
  c.save();
  c.strokeStyle = col;
  for (const [n, o, w] of [[1, 0.25, 1], [5, 0.7, 1.4]]) { c.globalAlpha = base * o; c.lineWidth = w; c.beginPath(); for (let x = a.x; x <= a.x + a.w + 1; x += u * n) { c.moveTo(x, a.y); c.lineTo(x, a.y + a.h); } for (let y = a.y; y <= a.y + a.h + 1; y += u * n) { c.moveTo(a.x, y); c.lineTo(a.x + a.w, y); } c.stroke(); }
  c.restore();
};
/** Flowing parallel lines, as in elegant prints. */
const contours: Draw = (c, a, { colors, amount, seed, t }) => {
  const cs = or(colors, "#ffffff"), n = Math.round(12 + amount * 26), tt = Number.isFinite(t) ? t * 0.15 : 0, base = c.globalAlpha;
  c.save();
  c.beginPath(); c.rect(a.x, a.y, a.w, a.h); c.clip();
  c.lineWidth = Math.max(1, a.w * 0.0013);
  for (let i = 0; i < n; i++) { const p = i / n; c.globalAlpha = base * (0.35 + 0.65 * Math.sin(p * Math.PI)); c.strokeStyle = cs[i % cs.length]; c.beginPath(); for (let j = 0; j <= 60; j++) { const u = j / 60, y = a.y + a.h * (0.05 + 0.9 * p) + Math.sin(u * 4.4 + p * 3 + seed + tt) * a.h * 0.16 * (0.4 + p) + Math.sin(u * 9 + p * 6 - tt) * a.h * 0.035; c.lineTo(a.x + a.w * u, y); } c.stroke(); }
  c.restore();
};
const halftone: Draw = (c, a, { colors, amount }) => {
  const col = or(colors, "#ffffff")[0], u = Math.min(a.w, a.h) * (0.05 - amount * 0.026);
  c.save();
  c.fillStyle = col;
  for (let j = 0, y = a.y; y < a.y + a.h; y += u * 0.87, j++) for (let x = a.x + (j % 2 ? u / 2 : 0); x < a.x + a.w; x += u) { const d = 1 - Math.hypot((x - a.x) / a.w, (y - a.y) / a.h) / 1.15; if (d > 0.04) { c.beginPath(); c.arc(x, y, u * 0.46 * d, 0, TAU); c.fill(); } }
  c.restore();
};
/** Wide ribbons of cloth in the given colours, for national days and offers. */
const ribbons: Draw = (c, a, { colors, seed, t }) => {
  const cs = or(colors, "#ff9933", "#ffffff", "#138808"), tt = Number.isFinite(t) ? t : 0, base = c.globalAlpha, band = a.h / cs.length;
  c.save();
  cs.forEach((col, i) => {
    const edge = (u: number, off: number) => a.y + band * (i + off) * 0.86 + a.h * 0.07 + Math.sin(u * 4.3 + seed + tt * 0.9) * a.h * 0.075 + Math.sin(u * 8.1 - tt * 1.2) * a.h * 0.02;
    const g = c.createLinearGradient(a.x, 0, a.x + a.w, 0);
    for (let j = 0; j <= 10; j++) { const lightness = Math.cos((j / 10) * 4.3 + seed + tt * 0.9); g.addColorStop(j / 10, lightness > 0 ? blend(col, "#ffffff", lightness * 0.28) : blend(col, "#000000", -lightness * 0.3)); }
    c.globalAlpha = base;
    c.fillStyle = g;
    c.beginPath();
    for (let j = 0; j <= 50; j++) c.lineTo(a.x + (a.w * j) / 50, edge(j / 50, 0));
    for (let j = 50; j >= 0; j--) c.lineTo(a.x + (a.w * j) / 50, edge(j / 50, 1.02));
    c.fill();
  });
  c.restore();
};
/** The wheel of the Indian flag. */
const chakra: Draw = (c, a, { colors, t }) => {
  const col = or(colors, "#0a3a8c")[0], R = Math.min(a.w, a.h) / 2;
  c.save();
  c.translate(a.x + a.w / 2, a.y + a.h / 2);
  c.rotate(Number.isFinite(t) ? t * 0.2 : 0);
  c.strokeStyle = c.fillStyle = col;
  c.lineWidth = R * 0.07; c.beginPath(); c.arc(0, 0, R * 0.93, 0, TAU); c.stroke();
  c.beginPath(); c.arc(0, 0, R * 0.16, 0, TAU); c.fill();
  for (let i = 0; i < 24; i++) { c.rotate(TAU / 24); c.beginPath(); c.moveTo(0, 0); c.lineTo(R * 0.035, -R * 0.45); c.lineTo(0, -R * 0.9); c.lineTo(-R * 0.035, -R * 0.45); c.fill(); c.beginPath(); c.arc(Math.sin(TAU / 48) * R * 0.87, -Math.cos(TAU / 48) * R * 0.87, R * 0.03, 0, TAU); c.fill(); }
  c.restore();
};
const moon: Draw = (c, a, { colors, amount }) => {
  const col = or(colors, "#fdf3d3")[0], R = (Math.min(a.w, a.h) / 2) * 0.62, x = a.x + a.w / 2, y = a.y + a.h / 2;
  lit(c, (base) => glowAt(c, col, x, y, R * 2.4, base * 0.22));
  // amount 1 is a full moon, less a crescent
  c.save(); c.fillStyle = col; c.beginPath(); c.arc(x, y, R, Math.PI * 0.35, Math.PI * 1.65);
  if (amount < 0.95) { const q = R * (0.72 + amount * 0.3); c.arc(x + R * 0.454 + Math.sqrt(Math.max(0, q * q - (R * 0.891) ** 2)) * 0, y, R * 0.891, Math.PI * 1.5, Math.PI * 0.5, true); } else c.arc(x, y, R, 0, TAU);
  c.fill(); c.restore();
};
const snow: Draw = (c, a, { colors, amount, seed, t }) => {
  const cs = or(colors, "#ffffff"), r = random(seed), n = Math.round(50 + amount * 200), u = Math.min(a.w, a.h), tt = Number.isFinite(t) ? t : 0, base = c.globalAlpha;
  c.save();
  for (let i = 0; i < n; i++) { const z = r() ** 2; glowAt(c, pick(cs, r()), a.x + r() * a.w + Math.sin(tt + i) * u * 0.012, a.y + (r() * a.h + tt * u * 0.06 * (0.5 + z)) % a.h, u * (0.004 + z * 0.018), base * (0.35 + 0.6 * r())); }
  c.restore();
};
const rain: Draw = (c, a, { colors, amount, seed, t }) => {
  const col = or(colors, "#cfe4ff")[0], r = random(seed), n = Math.round(80 + amount * 320), u = Math.min(a.w, a.h), tt = Number.isFinite(t) ? t : 0, base = c.globalAlpha;
  c.save();
  c.lineCap = "round";
  c.strokeStyle = col;
  for (let i = 0; i < n; i++) { const z = 0.3 + r() * 0.7, x = a.x + r() * a.w * 1.1, y = a.y + (r() * a.h + tt * u * 1.7 * z) % a.h; c.globalAlpha = base * 0.6 * z; c.lineWidth = u * 0.003 * z; c.beginPath(); c.moveTo(x, y); c.lineTo(x - u * 0.013 * z, y + u * 0.062 * z); c.stroke(); }
  c.restore();
};
let noise: HTMLCanvasElement | null = null;
/** Film grain: takes the plastic look from flat colours. */
const grain: Draw = (c, a, { amount, t }) => {
  if (!noise) { noise = Object.assign(document.createElement("canvas"), { width: 256, height: 256 }); const x = noise.getContext("2d")!, d = x.createImageData(256, 256), r = random(7); for (let i = 0; i < d.data.length; i += 4) { const v = r() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; } x.putImageData(d, 0, 0); }
  c.save();
  c.globalAlpha *= 0.05 + amount * 0.16;
  c.globalCompositeOperation = "overlay";
  c.beginPath(); c.rect(a.x, a.y, a.w, a.h); c.clip();
  const shift = Number.isFinite(t) ? (Math.floor(t * 12) * 97) % 256 : 0;
  c.translate(a.x - shift, a.y - ((shift * 3) % 256));
  c.fillStyle = c.createPattern(noise, "repeat")!;
  c.fillRect(0, 0, a.w + 256, a.h + 256);
  c.restore();
};
const vignette: Draw = (c, a, { colors, amount }) => {
  const col = or(colors, "#000000")[0];
  c.save(); c.translate(a.x + a.w / 2, a.y + a.h / 2); c.scale(a.w / 2, a.h / 2);
  const g = c.createRadialGradient(0, 0, 0.55, 0, 0, 1.45); g.addColorStop(0, alpha(col, 0)); g.addColorStop(1, alpha(col, 0.35 + amount * 0.6)); c.fillStyle = g; c.fillRect(-1, -1, 2, 2); c.restore();
};

export const EFFECTS: Record<string, Draw> = { fireworks, bokeh, sparkles, dust, confetti, rays, burst, glow, stars, lights, diyas, rangoli, kites, lanterns, petals, skyline, plan, grid, contours, halftone, ribbons, chakra, moon, snow, rain, grain, vignette };
