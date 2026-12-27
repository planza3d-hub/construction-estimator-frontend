// Free designs. Claude places every element itself and writes each as one line
// of markup; this file reads those lines, draws them, and measures what a careful
// designer would measure: contrast, overlaps, words that had to shrink.
import { type Assets, type Drawable, contrast, garland, natural, photoKey, wrap } from "./draw";
import { type Area, EFFECTS, blend } from "./effects";
import { FACES, type Face, faceFont } from "./fonts";
import { ICONS } from "./icons";
import { type Align, type Brand, type ContactLayer, type Design, type Enter, type Layer, type ListLayer, type Paint, type Part, type PhotoLayer, type PhotoRef, SIZE, type Scene, type ShapeLayer, type TextLayer, type Transition } from "./types";

type Ctx = CanvasRenderingContext2D;

// ── reading and writing ──

const num = (v: string | undefined, usual: number, min = -4000, max = 4000) => { const n = Number.parseFloat(v ?? ""); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : usual; };
const one = <T extends string>(v: string | undefined, list: readonly T[], usual: T): T => (list.includes(v as T) ? (v as T) : usual);
const HEX = /#[0-9a-f]{3,8}\b/gi;
function hexes(v: string | undefined): string[] {
  return (v?.match(HEX) ?? []).map((h) => (h.length === 4 ? `#${[...h.slice(1)].map((c) => c + c).join("")}` : h.toLowerCase())).filter((h) => h.length === 7 || h.length === 9).slice(0, 5);
}
const paint = (v: string | undefined, to: string | undefined): Paint | null => { const colors = hexes(v); return colors.length ? { colors, angle: num(to, 90, -360, 360), radial: to === "radial" } : null; };
const PATH = /^[MmLlHhVvCcSsQqTtAaZz0-9 ,.\-+e\n]{2,6000}$/;
const path = (v: string | undefined) => (v && /^\s*[Mm]/.test(v) && PATH.test(v) ? v : "");
const PARTS = ["kicker", "headline", "sub", "points", "big", "small", "button", "more"] as const;
const ENTERS = ["none", "fade", "rise", "drop", "left", "right", "grow", "shrink", "wipe", "pop"] as const;
const BLENDS = ["source-over", "multiply", "screen", "overlay", "soft-light", "lighter", "color-dodge", "darken", "lighten"] as const;
const ALIGNS = ["left", "center", "right"] as const;
export const TRANSITIONS = ["fade", "push", "wipe", "zoom", "flash", "cut"] as const;

type Attr = Record<string, string>;
function attrs(s: string): Attr {
  const out: Attr = {};
  for (const m of s.matchAll(/([a-z][\w-]*)(?:\s*=\s*(?:'([^']*)'|"([^"]*)"|([^\s'"<>]+?)(?=\s|\/?>|\/?$)))?/gi)) out[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? "1";
  return out;
}
const yes = (v: string | undefined) => v !== undefined && !/^(0|no|false|none)$/.test(v);

/** One line of Claude's markup. Unknown things are left out, wild numbers are tamed. */
function read(line: string, format: Design["format"], photos: PhotoRef[]): Layer | null {
  const m = /<\s*([a-z]+)\b([^>]*)>/i.exec(line);
  if (!m) return null;
  const a = attrs(m[2]), type = m[1].toLowerCase(), [W, H] = SIZE[format];
  const base = {
    x: num(a.x, 0), y: num(a.y, 0), w: num(a.w, W, 1), h: num(a.h, H, 1), angle: num(a.turn, 0, -360, 360), opacity: num(a.opacity, 1, 0, 1), blend: one(a.blend, BLENDS, "source-over") as GlobalCompositeOperation,
    enter: one<Enter>(a.enter, ENTERS, type === "photo" || type === "effect" || type === "shape" ? "fade" : "rise"), at: num(a.at, 0, 0, 8), behind: yes(a.behind),
  };
  switch (type) {
    case "photo": {
      const f = (a.fade ?? "").trim().split(/[\s,]+/).map(Number), side = (i: number) => (Number.isFinite(f[i]) ? Math.min(1, Math.max(0, f[i])) : 0), at = (a.focus ?? "").trim().split(/[\s,]+/).map(Number), n = Number.parseInt(a.n ?? "", 10);
      return { type, ...base, photo: photos[n] ?? null, shape: path(a.d) ? "path" : (a.shape ?? "rect"), radius: num(a.radius, 0, 0, 1000), path: path(a.d), fx: Number.isFinite(at[0]) ? at[0] : null, fy: Number.isFinite(at[1]) ? at[1] : null, zoom: num(a.zoom, 1, 1, 4), flip: yes(a.flip), grade: one(a.grade, ["none", "warm", "cool", "night", "golden", "mono", "duotone", "soft"] as const, "none"), light: num(a.light, 1, 0.2, 1.6), duo: hexes(a.duo), blur: num(a.blur, 0, 0, 60), fade: { top: side(0), right: side(1), bottom: side(2), left: side(3) }, line: hexes(a.line)[0] ?? "", border: num(a.border, 0, 0, 60), shadow: num(a.shadow, 0, 0, 1) };
    }
    case "shape":
      return { type, ...base, shape: path(a.d) ? "path" : (a.kind ?? a.shape ?? "rect"), radius: num(a.radius, 0, 0, 1000), path: path(a.d), fill: paint(a.fill, a.to), line: hexes(a.line)[0] ?? "", border: num(a.border, hexes(a.line).length ? 3 : 0, 0, 80), dash: yes(a.dash), shadow: num(a.shadow, 0, 0, 1), glow: hexes(a.glow)[0] ?? "", blur: num(a.blur, 0, 0, 120) };
    case "text":
      return {
        type, ...base, part: one<Part>(a.part, PARTS, "headline"), line: Math.round(num(a.line, 0, 0, 12)), size: num(a.size, 60, 8, 900), face: one<Face>(a.font, FACES, "modern"), weight: num(a.weight, 700, 100, 900), align: one<Align>(a.align, ALIGNS, "left"), valign: one(a.valign, ["top", "middle", "bottom"] as const, "middle"),
        color: paint(a.color, a.to) ?? { colors: ["#ffffff"], angle: 90, radial: false }, accent: hexes(a.accent)[0] ?? "", material: one(a.material, ["plain", "gold", "silver", "rose", "neon", "photo", "chrome"] as const, "plain"), effect: one(a.effect, ["none", "shadow", "glow", "extrude", "outline", "hollow"] as const, "none"), effectColor: hexes(a["effect-color"])[0] ?? "",
        space: num(a.space, 0, -0.08, 1.2), lead: num(a.lead, 1.08, 0.7, 2.2), upper: yes(a.upper), pad: num(a.pad, 0, 0, 200), ground: paint(a.ground, a["ground-to"]), radius: num(a.radius, 0, 0, 500), line_color: hexes(a.line_color ?? a.border)[0] ?? "", icon: a.icon in ICONS ? a.icon : "",
      };
    case "list":
      return { type, ...base, part: one<Part>(a.part, PARTS, "points"), size: num(a.size, 36, 10, 200), face: one<Face>(a.font, FACES, "modern"), weight: num(a.weight, 600, 100, 900), color: paint(a.color, a.to) ?? { colors: ["#ffffff"], angle: 90, radial: false }, icons: (a.icons ?? "").split(/[\s,]+/).filter((x) => x in ICONS), mark: one(a.mark, ["icon", "disc", "number", "tick", "none"] as const, a.icons ? "icon" : "tick"), markColor: hexes(a["mark-color"])[0] ?? "", markInk: hexes(a["mark-ink"])[0] ?? "", columns: Math.round(num(a.columns, 1, 1, 4)), gap: num(a.gap, 22, 0, 200), card: paint(a.card, a["card-to"]), radius: num(a.radius, 18, 0, 200), align: one<Align>(a.align, ALIGNS, "left") };
    case "icon":
      return a.name in ICONS ? { type, ...base, icon: a.name, color: paint(a.color, a.to) ?? { colors: ["#ffffff"], angle: 90, radial: false }, width: num(a.width, 1.7, 0.4, 5), glow: hexes(a.glow)[0] ?? "" } : null;
    case "effect":
      return a.name in EFFECTS || a.name === "garland" ? { type, ...base, name: a.name, colors: hexes(a.colors ?? a.color), amount: num(a.amount, 0.5, 0, 1), seed: Math.round(num(a.seed, 3, 1, 9999)) } : null;
    case "drawing": {
      const shapes = [...line.matchAll(/<p\b([^>]*)>/gi)].map((p) => attrs(p[1])).map((p) => ({ path: path(p.d), fill: hexes(p.fill)[0] ?? "", line: hexes(p.line)[0] ?? "", width: num(p.width, 1, 0, 20) })).filter((p) => p.path && (p.fill || p.line)).slice(0, 60);
      return shapes.length ? { type, ...base, name: (a.name ?? "Drawing").slice(0, 40), shapes } : null;
    }
    case "brand":
      return { type, ...base, align: one<Align>(a.align, ALIGNS, "left"), color: hexes(a.color)[0] ?? "#ffffff", plate: yes(a.plate) };
    case "contact":
      return { type, ...base, align: one<Align>(a.align, ALIGNS, "left"), color: hexes(a.color)[0] ?? "#ffffff", accent: hexes(a.accent)[0] ?? "", ground: paint(a.ground, a["ground-to"]), radius: num(a.radius, 0, 0, 200), size: num(a.size, 30, 12, 80), stack: yes(a.stack) };
    default:
      return null;
  }
}
export const readLayers = (lines: string[], format: Design["format"], photos: PhotoRef[]): Layer[] => lines.slice(0, 60).flatMap((l) => read(l, format, photos) ?? []);

const r1 = (n: number) => String(Math.round(n * 100) / 100);
/** Back into markup, for Claude to change. */
export function writeLayers(layers: Layer[], indexOf: (p: PhotoRef) => number): string[] {
  return layers.map((l) => {
    const o: string[] = [`x=${r1(l.x)} y=${r1(l.y)} w=${r1(l.w)} h=${r1(l.h)}`];
    const put = (k: string, v: string | number | boolean, usual?: string | number | boolean) => { if (v !== usual && v !== "" && v !== false) o.push(`${k}=${typeof v === "number" ? r1(v) : v === true ? 1 : /[\s,]/.test(v) ? `'${v}'` : v}`); };
    const col = (k: string, p: Paint | null, to: string) => { if (p) { put(k, p.colors.join(",")); if (p.colors.length > 1) put(to, p.radial ? "radial" : p.angle, 90); } };
    put("turn", l.angle, 0); put("opacity", l.opacity, 1); put("blend", l.blend, "source-over"); put("enter", l.enter); put("at", l.at, 0); put("behind", l.behind);
    switch (l.type) {
      case "photo": if (l.photo) put("n", indexOf(l.photo)); if (l.path) put("d", l.path); else put("shape", l.shape, "rect"); put("radius", l.radius, 0); if (l.fx !== null && l.fy !== null) put("focus", `${r1(l.fx)} ${r1(l.fy)}`); put("zoom", l.zoom, 1); put("flip", l.flip); put("grade", l.grade, "none"); put("light", l.light, 1); put("duo", l.duo.join(",")); put("blur", l.blur, 0); { const f = l.fade; if (f.top || f.right || f.bottom || f.left) put("fade", [f.top, f.right, f.bottom, f.left].map(r1).join(" ")); } put("line", l.line); put("border", l.border, 0); put("shadow", l.shadow, 0); break;
      case "shape": if (l.path) put("d", l.path); else put("kind", l.shape, "rect"); put("radius", l.radius, 0); col("fill", l.fill, "to"); put("line", l.line); put("border", l.border, 0); put("dash", l.dash); put("shadow", l.shadow, 0); put("glow", l.glow); put("blur", l.blur, 0); break;
      case "text": put("part", l.part); put("line", l.line, 0); put("size", l.size); put("font", l.face, "modern"); put("weight", l.weight, 700); put("align", l.align, "left"); put("valign", l.valign, "middle"); col("color", l.color, "to"); put("accent", l.accent); put("material", l.material, "plain"); put("effect", l.effect, "none"); put("effect-color", l.effectColor); put("space", l.space, 0); put("lead", l.lead, 1.08); put("upper", l.upper); put("pad", l.pad, 0); col("ground", l.ground, "ground-to"); put("radius", l.radius, 0); put("border", l.line_color); put("icon", l.icon); break;
      case "list": put("part", l.part, "points"); put("size", l.size); put("font", l.face, "modern"); put("weight", l.weight, 600); col("color", l.color, "to"); put("icons", l.icons.join(",")); put("mark", l.mark); put("mark-color", l.markColor); put("mark-ink", l.markInk); put("columns", l.columns, 1); put("gap", l.gap, 22); col("card", l.card, "card-to"); put("radius", l.radius, 18); put("align", l.align, "left"); break;
      case "icon": put("name", l.icon); col("color", l.color, "to"); put("width", l.width, 1.7); put("glow", l.glow); break;
      case "effect": put("name", l.name); put("colors", l.colors.join(",")); put("amount", l.amount, 0.5); put("seed", l.seed, 3); break;
      case "drawing": put("name", l.name); return `<drawing ${o.join(" ")}>${l.shapes.map((s) => `<p d='${s.path}'${s.fill ? ` fill=${s.fill}` : ""}${s.line ? ` line=${s.line} width=${r1(s.width)}` : ""}/>`).join("")}</drawing>`;
      case "brand": put("align", l.align, "left"); put("color", l.color); put("plate", l.plate); break;
      case "contact": put("align", l.align, "left"); put("color", l.color); put("accent", l.accent); col("ground", l.ground, "ground-to"); put("radius", l.radius, 0); put("size", l.size, 30); put("stack", l.stack); break;
    }
    return `<${l.type} ${o.join(" ")}/>`;
  });
}

// ── words ──

/** The words of one part; `line` counts from 1, 0 means all. */
export function wordsOf(s: Scene, part: Part, line: number): string {
  const all = part === "points" ? s.points.join("\n") : part === "more" ? (s.more ?? []).join("\n") : s[part];
  const lines = all.split("\n").map((l) => l.trim()).filter(Boolean);
  return line ? (lines[line - 1] ?? "") : lines.join("\n");
}
const LATIN = /^[\u0000-\u024f\u2000-\u206f₹]*$/;

// ── helpers for drawing ──

const pool: HTMLCanvasElement[] = [];
/** A sheet of its own, at the same scale, laid over the picture afterwards. */
function sheet(ctx: Ctx, draw: (c: Ctx) => void) {
  const c = pool.pop() ?? document.createElement("canvas"), t = ctx.getTransform(), out = ctx.canvas;
  if (c.width !== out.width || c.height !== out.height) { c.width = out.width; c.height = out.height; }
  const x = c.getContext("2d")!;
  x.reset();
  x.setTransform(t);
  x.imageSmoothingQuality = "high";
  draw(x);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(c, 0, 0);
  ctx.restore();
  pool.push(c);
}
const scaleOf = (c: Ctx) => { const t = c.getTransform(); return Math.hypot(t.a, t.b); };
function fillOf(c: Ctx, p: Paint, a: Area): string | CanvasGradient {
  if (p.colors.length === 1) return p.colors[0];
  const cx = a.x + a.w / 2, cy = a.y + a.h / 2;
  let g: CanvasGradient;
  if (p.radial) g = c.createRadialGradient(cx, cy, 0, cx, cy, Math.max(a.w, a.h) / 2);
  else { const r = (p.angle * Math.PI) / 180, L = (Math.abs(Math.cos(r)) * a.w + Math.abs(Math.sin(r)) * a.h) / 2; g = c.createLinearGradient(cx - Math.cos(r) * L, cy - Math.sin(r) * L, cx + Math.cos(r) * L, cy + Math.sin(r) * L); }
  p.colors.forEach((x, i) => g.addColorStop(i / (p.colors.length - 1), x));
  return g;
}

const paths = new Map<string, Path2D>();
function own(d: string) { let p = paths.get(d); if (!p) paths.set(d, (p = new Path2D(d))); return p; }
function outline(shape: string, a: Area, radius: number, d: string): Path2D {
  const p = new Path2D(), { x, y, w, h } = a;
  if (d) { p.addPath(own(d), new DOMMatrix([w / 100, 0, 0, h / 100, x, y])); return p; }
  switch (shape) {
    case "circle": case "ellipse": p.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2); break;
    case "pill": p.roundRect(x, y, w, h, Math.min(w, h) / 2); break;
    case "round": p.roundRect(x, y, w, h, Math.min(radius || 32, w / 2, h / 2)); break;
    case "arch": { const q = Math.min(w / 2, h); p.moveTo(x, y + h); p.lineTo(x, y + q); p.ellipse(x + w / 2, y + q, w / 2, q, 0, Math.PI, 0); p.lineTo(x + w, y + h); p.closePath(); break; }
    case "slant": p.moveTo(x, y); p.lineTo(x + w, y); p.lineTo(x + w, y + h * 0.88); p.lineTo(x, y + h); p.closePath(); break;
    case "tilt": p.moveTo(x + w * 0.16, y); p.lineTo(x + w, y); p.lineTo(x + w * 0.84, y + h); p.lineTo(x, y + h); p.closePath(); break;
    case "hexagon": p.moveTo(x + w / 2, y); for (const [u, v] of [[1, 0.25], [1, 0.75], [0.5, 1], [0, 0.75], [0, 0.25]]) p.lineTo(x + w * u, y + h * v); p.closePath(); break;
    case "diamond": p.moveTo(x + w / 2, y); p.lineTo(x + w, y + h / 2); p.lineTo(x + w / 2, y + h); p.lineTo(x, y + h / 2); p.closePath(); break;
    case "house": p.moveTo(x + w / 2, y); p.lineTo(x + w, y + h * 0.36); p.lineTo(x + w, y + h); p.lineTo(x, y + h); p.lineTo(x, y + h * 0.36); p.closePath(); break;
    case "blob": p.moveTo(x + w * 0.5, y); p.bezierCurveTo(x + w * 0.86, y - h * 0.02, x + w * 1.04, y + h * 0.3, x + w * 0.97, y + h * 0.58); p.bezierCurveTo(x + w * 0.9, y + h * 0.9, x + w * 0.62, y + h * 1.03, x + w * 0.36, y + h * 0.97); p.bezierCurveTo(x + w * 0.05, y + h * 0.9, x - w * 0.04, y + h * 0.55, x + w * 0.05, y + h * 0.3); p.bezierCurveTo(x + w * 0.13, y + h * 0.08, x + w * 0.3, y + h * 0.01, x + w * 0.5, y); p.closePath(); break;
    case "seal": for (let i = 0; i < 48; i++) { const an = (i / 48) * Math.PI * 2, q = i % 2 ? 0.92 : 1; p.lineTo(x + w / 2 + Math.cos(an) * (w / 2) * q, y + h / 2 + Math.sin(an) * (h / 2) * q); } p.closePath(); break;
    case "ribbon": p.moveTo(x, y); p.lineTo(x + w, y); p.lineTo(x + w - h * 0.4, y + h / 2); p.lineTo(x + w, y + h); p.lineTo(x, y + h); p.lineTo(x + h * 0.4, y + h / 2); p.closePath(); break;
    case "wave": p.moveTo(x, y + h * 0.3); p.bezierCurveTo(x + w * 0.3, y - h * 0.2, x + w * 0.6, y + h * 0.75, x + w, y + h * 0.12); p.lineTo(x + w, y + h); p.lineTo(x, y + h); p.closePath(); break;
    case "line": p.moveTo(x, y); p.lineTo(x + w, y + (h <= 1 ? 0 : h)); break;
    default: p.rect(x, y, w, h);
  }
  return p;
}

// ── the sky of a photo ──

interface Sky { mask: HTMLCanvasElement; part: number }
const skies = new WeakMap<object, Sky | null>();
/** Where the sky is: grown from the upper edge over smooth, evenly lit places. */
export function skyOf(d: Drawable): Sky | null {
  const old = skies.get(d);
  if (old !== undefined) return old;
  const [iw, ih] = natural(d), w = 640, h = Math.round((ih / iw) * w);
  let out: Sky | null = null;
  if (!(d instanceof HTMLVideoElement) && iw && h > 40 && h < 1600) {
    const c = Object.assign(document.createElement("canvas"), { width: w, height: h }), x = c.getContext("2d", { willReadFrequently: true })!;
    x.drawImage(d, 0, 0, w, h);
    const im = x.getImageData(0, 0, w, h), p = im.data, seen = new Uint8Array(w * h), line: number[] = [];
    const bluish = (i: number) => p[i + 2] >= p[i] - 6 && p[i + 2] >= p[i + 1] - 14;
    for (let i = 0; i < w; i++) if (bluish(i * 4)) { seen[i] = 1; line.push(i); }
    for (let n = 0; n < line.length; n++) {
      const at = line[n], cx = at % w, cy = (at / w) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx, ny = cy + dy, to = ny * w + nx;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h || seen[to]) continue;
        const a = at * 4, b = to * 4;
        if (Math.abs(p[a] - p[b]) + Math.abs(p[a + 1] - p[b + 1]) + Math.abs(p[a + 2] - p[b + 2]) < 20 && bluish(b)) { seen[to] = 1; line.push(to); }
      }
    }
    const part = line.length / (w * h);
    if (part > 0.05 && part < 0.85) {
      // small islands inside the sky belong to it (stars, wires, leaves' gaps stay out)
      for (let i = 0; i < seen.length; i++) { const k = i * 4; p[k] = p[k + 1] = p[k + 2] = 0; p[k + 3] = seen[i] || (seen[i - 1] && seen[i + 1]) || (seen[i - w] && seen[i + w]) ? 255 : 0; }
      x.putImageData(im, 0, 0);
      const s = Object.assign(document.createElement("canvas"), { width: w, height: h }), y = s.getContext("2d")!;
      y.filter = "blur(0.8px)";
      y.drawImage(c, 0, 0);
      out = { mask: s, part };
    }
  }
  skies.set(d, out);
  return out;
}

// ── one scene ──

export interface ArtView { design: Design; index: number; layers: Layer[]; assets: Assets; brand: Brand; t?: number; of?: number }
/** What was drawn where, for checks and for moving things by hand. */
export interface Drawn { index: number; type: Layer["type"]; name: string; box: Area; words: boolean }
export interface Report { issues: string[]; drawn: Drawn[] }

const ease = (x: number) => 1 - (1 - Math.min(1, Math.max(0, x))) ** 3;
const over = (x: number) => { const k = Math.min(1, Math.max(0, x)); return 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2; };
const METAL: Record<string, string[]> = {
  gold: ["#fff6cf", "#f6d77d", "#c98f2f", "#f9e29a", "#fffbe6", "#d9a441", "#a86f1c"], silver: ["#ffffff", "#d7dde4", "#8c97a3", "#e9eef3", "#ffffff", "#aab4bf", "#76818d"],
  rose: ["#fff0ea", "#f2bfae", "#b8705d", "#f6cfc1", "#fff5f0", "#d08d7a", "#96503f"], chrome: ["#eaf4ff", "#8fb2d4", "#1e3350", "#f3f9ff", "#a9c6e2", "#5a7ea6", "#dcebf9"],
};

export function drawArt(ctx: Ctx, v: ArtView, report?: Report): boolean {
  const { design: d, assets, brand } = v, s = d.scenes[v.index], [W, H] = SIZE[d.format], time = v.t ?? Infinity, moving = v.t !== undefined, along = moving ? Math.min(1, v.t! / (v.of ?? s.seconds)) : -1;
  const say = (x: string) => { if (report && report.issues.length < 24) report.issues.push(x); };
  let ok = true, place: { d: Drawable; x: number; y: number; w: number; h: number; clip: Path2D; flip: boolean } | null = null;
  const main = (s.clip && assets.photos.get(s.clip.media)) || (s.photo && assets.photos.get(photoKey(s.photo))) || null;
  const boxes: { name: string; box: Area; part?: string }[] = [], shown = new Set<string>();

  /** Average light and colour of what is already there. */
  const under = (c: Ctx, b: Area) => {
    const t = c.getTransform(), x = Math.max(0, Math.floor(t.a * b.x + t.e)), y = Math.max(0, Math.floor(t.d * b.y + t.f)), w = Math.min(c.canvas.width - x, Math.ceil(b.w * t.a)), h = Math.min(c.canvas.height - y, Math.ceil(b.h * t.d));
    if (w < 2 || h < 2) return null;
    const p = c.getImageData(x, y, w, h).data, l: string[] = [], step = Math.max(1, Math.floor((w * h) / 500));
    for (let i = 0; i < w * h; i += step) l.push(`#${[0, 1, 2].map((k) => p[i * 4 + k].toString(16).padStart(2, "0")).join("")}`);
    return l;
  };

  const text = (c: Ctx, l: TextLayer, q: number, i: number) => {
    let words = wordsOf(s, l.part, l.line);
    if (!words) return;
    shown.add(l.part);
    const latin = LATIN.test(words), clean = (x: string) => x.replace(/\*/g, "");
    if (l.upper && latin) words = words.toUpperCase();
    const pad = l.ground ? l.pad || l.size * 0.45 : l.pad, icon = l.icon ? 1.25 : 0, k = scaleOf(c);
    const lay = (size: number) => {
      c.font = faceFont(d.language, l.face, latin, size, l.weight);
      c.letterSpacing = `${latin ? l.space * size : 0}px`;
      c.textAlign = "left";
      c.textBaseline = "alphabetic";
      const room = l.w - pad * 2 - icon * size, lines = wrap((x) => c.measureText(clean(x)).width, words, room);
      const m = lines.map((x) => c.measureText(clean(x))), lead = Math.max(l.lead, latin ? 0.7 : 1.2) * size, up = m[0].actualBoundingBoxAscent, down = m[m.length - 1].actualBoundingBoxDescent;
      return { size, lines, widths: m.map((x) => x.width - (latin ? l.space * size : 0)), lead, up, w: Math.max(...m.map((x) => x.width)), h: up + down + lead * (lines.length - 1), room };
    };
    let r = lay(l.size);
    while ((r.w > r.room + 1 || r.h > l.h - pad * 2 + 1) && r.size > Math.max(9, l.size * 0.25)) r = lay(r.size * 0.965);
    const small = Math.min(W, H) * (d.format === "wide" ? 0.026 : 0.021);
    if (r.size < l.size * 0.72) say(`${l.part}${l.line ? ` line ${l.line}` : ""}: its box ${Math.round(l.w)}x${Math.round(l.h)} is too small for size ${Math.round(l.size)}; it was shrunk to ${Math.round(r.size)}`);
    if (r.size < small) { say(`${l.part}: letters of ${Math.round(r.size)} are too small to read on a phone, at least ${Math.round(small) + 1} is needed`); if (r.size < small * 0.8) ok = false; }
    const bw = r.w + pad * 2 + icon * r.size, bh = r.h + pad * (l.ground ? 1.25 : 2), bx = l.align === "center" ? l.x + (l.w - bw) / 2 : l.align === "right" ? l.x + l.w - bw : l.x, by = l.valign === "top" ? l.y : l.valign === "bottom" ? l.y + l.h - bh : l.y + (l.h - bh) / 2;
    const ink: Area = { x: bx + pad + icon * r.size, y: by + (bh - r.h) / 2, w: r.w, h: r.h }, box: Area = l.ground ? { x: bx, y: by, w: bw, h: bh } : ink;
    boxes.push({ name: `${l.part}${l.line ? ` line ${l.line}` : ""}`, box, part: l.part });
    report?.drawn.push({ index: i, type: "text", name: l.part, box, words: true });
    if (l.ground) { c.fillStyle = fillOf(c, l.ground, box); const p = outline("round", box, l.radius || bh / 2, ""); if (l.effect === "shadow") { c.save(); c.shadowColor = "rgba(0,0,0,.35)"; c.shadowBlur = bh * 0.35 * k; c.shadowOffsetY = bh * 0.1 * k; c.fill(p); c.restore(); } else c.fill(p); if (l.line_color) { c.strokeStyle = l.line_color; c.lineWidth = Math.max(2, r.size * 0.06); c.stroke(p); } }
    const face = l.material in METAL ? METAL[l.material] : l.color.colors;
    if (report) {
      const b = under(c, ink), mid = l.material in METAL ? METAL[l.material][1] : l.material === "neon" ? "#ffffff" : face[Math.floor(face.length / 2)].slice(0, 7);
      if (b && l.material !== "photo") {
        const low = b.map((x) => contrast(mid, x)).sort((m, n) => m - n), big = r.size > 58, need = big ? 2.6 : 3.8, bad = low[Math.floor(low.length * 0.2)] * (l.effect === "shadow" || l.effect === "glow" || l.effect === "outline" || l.effect === "extrude" ? 1.25 : 1);
        if (bad < need) say(`${l.part}${l.line ? ` line ${l.line}` : ""}: hard to read, contrast ${bad.toFixed(1)} against what is behind it, needs ${need}`);
      }
    }
    if (icon) { c.save(); c.translate(bx + pad, ink.y + ink.h / 2 - r.size * 0.47); c.scale((r.size * 0.94) / 24, (r.size * 0.94) / 24); c.strokeStyle = l.color.colors[0]; c.lineWidth = 2.2; c.lineCap = c.lineJoin = "round"; c.stroke(own(ICONS[l.icon])); c.restore(); }
    c.font = faceFont(d.language, l.face, latin, r.size, l.weight);
    c.letterSpacing = `${latin ? l.space * r.size : 0}px`;
    const fill = fillOf(c, l.color, ink);
    // metal shines line by line
    const shine = l.material in METAL ? r.lines.map((_, n) => { const y = ink.y + r.lead * n, g = c.createLinearGradient(0, y, 0, y + r.up + (r.lines.length > 1 ? 0 : r.h - r.up)); METAL[l.material].forEach((x, m, a) => g.addColorStop(m / (a.length - 1), x)); return g; }) : null;
    let bold = false;
    const pieces = r.lines.map((x, n) => {
      const lx = l.align === "center" ? ink.x + (ink.w - r.widths[n]) / 2 : l.align === "right" ? ink.x + ink.w - r.widths[n] : ink.x, ly = ink.y + r.up + r.lead * n, out: { t: string; x: number; y: number; hi: boolean; n: number }[] = [];
      if (!x.includes("*") && !bold) return [{ t: x, x: lx, y: ly, hi: false, n }];
      let at = lx;
      for (const [m, t] of x.split("*").entries()) { if (m) bold = !bold; if (t) { out.push({ t, x: at, y: ly, hi: bold, n }); at += c.measureText(t).width; } }
      return out;
    }).flat();
    const each = (how: (x: { t: string; x: number; y: number; hi: boolean; n: number }) => void) => { for (const p of pieces) { const z = moving && l.enter !== "none" && !l.ground ? ease((q - p.n * 0.14) / 0.6) : 1; if (z <= 0) continue; c.save(); c.globalAlpha *= z; if (z < 1 && l.enter === "rise") c.translate(0, (1 - z) * r.size * 0.5); how(p); c.restore(); } };
    const plain = (f: string | CanvasGradient) => each((p) => { c.fillStyle = p.hi && l.accent ? l.accent : (shine?.[p.n] ?? f); c.fillText(p.t, p.x, p.y); });
    const dark = l.effectColor || "#000000";
    c.lineJoin = "round";
    if (l.effect === "shadow" && !l.ground) { c.save(); c.shadowColor = l.effectColor || "rgba(0,0,0,.55)"; c.shadowBlur = r.size * 0.22 * k; c.shadowOffsetY = r.size * 0.05 * k; plain(fill); c.restore(); }
    if (l.effect === "glow") { c.save(); c.shadowColor = l.effectColor || face[0]; for (const z of [0.7, 0.3]) { c.shadowBlur = r.size * z * k; plain(fill); } c.restore(); }
    if (l.effect === "extrude") { const n = Math.max(4, Math.round(r.size * 0.085)); for (let e = n; e > 0; e--) { c.save(); c.translate(e * 0.75, e); each((p) => { c.fillStyle = blend(dark.slice(0, 7), "#000000", (e / n) * 0.35); c.fillText(p.t, p.x, p.y); }); c.restore(); } }
    if (l.effect === "outline") each((p) => { c.strokeStyle = dark; c.lineWidth = r.size * 0.13; c.strokeText(p.t, p.x, p.y); });
    if (l.effect === "hollow") { each((p) => { c.strokeStyle = shine?.[p.n] ?? fill; c.lineWidth = Math.max(2, r.size * 0.022); c.strokeText(p.t, p.x, p.y); }); return; }
    if (l.material === "neon") {
      const col = l.color.colors[0].slice(0, 7);
      c.save(); c.shadowColor = col; for (const z of [0.55, 0.28, 0.12]) { c.shadowBlur = r.size * z * k; each((p) => { c.strokeStyle = col; c.lineWidth = r.size * 0.045; c.strokeText(p.t, p.x, p.y); }); } c.restore();
      each((p) => { c.fillStyle = blend(col, "#ffffff", 0.88); c.fillText(p.t, p.x, p.y); });
    } else if (l.material === "photo" && main) {
      sheet(c, (x) => { x.font = c.font; x.letterSpacing = c.letterSpacing; x.textAlign = "left"; x.fillStyle = "#fff"; for (const p of pieces) x.fillText(p.t, p.x, p.y); x.globalCompositeOperation = "source-in"; const [iw, ih] = natural(main), z = Math.max(ink.w / iw, (ink.h * 1.1) / ih), pw = iw * z, ph = ih * z; x.drawImage(main, ink.x - (pw - ink.w) * s.focus.x, ink.y - ink.h * 0.05 - (ph - ink.h * 1.1) * s.focus.y, pw, ph); });
    } else {
      plain(fill);
      if (l.material in METAL) { c.save(); c.globalAlpha *= 0.55; each((p) => { c.strokeStyle = l.material === "gold" ? "#fff3c0" : "#ffffff"; c.lineWidth = Math.max(0.8, r.size * 0.007); c.strokeText(p.t, p.x, p.y); }); c.restore(); }
    }
  };

  const list = (c: Ctx, l: ListLayer, i: number) => {
    const items = wordsOf(s, l.part, 0).split("\n").filter(Boolean);
    if (!items.length) return;
    shown.add(l.part);
    const cols = Math.min(l.columns, items.length), rowsN = Math.ceil(items.length / cols), cw = (l.w - l.gap * (cols - 1)) / cols, latin = LATIN.test(items.join(""));
    const lay = (size: number) => {
      c.font = faceFont(d.language, l.face, latin, size, l.weight); c.letterSpacing = "0px"; c.textAlign = "left"; c.textBaseline = "alphabetic";
      const pad = l.card ? size * 0.62 : 0, m = l.mark === "none" ? 0 : l.mark === "tick" ? size * 1.5 : size * 2.15, stacked = cols > 1 && l.mark !== "tick" && l.mark !== "none" && cw < size * 11, room = cw - pad * 2 - (stacked ? 0 : m);
      const wrapped = items.map((x) => wrap((y) => c.measureText(y.replace(/\*/g, "")).width, x, room)), lead = size * (latin ? 1.22 : 1.36), wide = Math.max(...wrapped.flat().map((x) => c.measureText(x.replace(/\*/g, "")).width)), hs = wrapped.map((x) => pad * 2 + (stacked ? m + x.length * lead : Math.max(x.length * lead, l.mark === "tick" || l.mark === "none" ? lead : size * 1.75)));
      const rowH = Array.from({ length: rowsN }, (_, n) => Math.max(...hs.slice(n * cols, n * cols + cols)));
      return { size, pad, m, stacked, wrapped, lead, rowH, bad: wide > room + 1, h: rowH.reduce((a, b) => a + b, 0) + l.gap * (rowsN - 1) };
    };
    let r = lay(l.size);
    while ((r.bad || r.h > l.h + 1) && r.size > l.size * 0.3) r = lay(r.size * 0.965);
    const small = Math.min(W, H) * (d.format === "wide" ? 0.028 : 0.023);
    if (r.size < small) { say(`${l.part}: letters of ${Math.round(r.size)} are too small to read on a phone; give the list more room or fewer columns`); if (r.size < small * 0.75) ok = false; }
    const box: Area = { x: l.x, y: l.y, w: l.w, h: r.h };
    boxes.push({ name: "list", box, part: l.part });
    report?.drawn.push({ index: i, type: "list", name: l.part, box, words: true });
    const markCol = l.markColor || l.color.colors[0].slice(0, 7), ink = l.markInk || (contrast(markCol, "#ffffff") > 2.6 ? "#ffffff" : "#17191c");
    if (report && !l.card) { const b = under(c, box); if (b) { const low = b.map((x) => contrast(l.color.colors[0].slice(0, 7), x)).sort((m, n) => m - n)[Math.floor(b.length * 0.2)]; if (low < 3.6) say(`${l.part}: hard to read, contrast ${low.toFixed(1)} against what is behind it, needs 4`); } }
    let y = l.y;
    for (let row = 0; row < rowsN; row++) {
      for (let col = 0; col < cols; col++) {
        const n = row * cols + col, lines = r.wrapped[n];
        if (!lines) continue;
        const z = moving ? ease((time - 0.2 - l.at - n * 0.16) / 0.55) : 1, x = l.x + col * (cw + l.gap), h = r.rowH[row];
        if (z <= 0) continue;
        c.save();
        c.globalAlpha *= z;
        c.translate((1 - z) * -r.size, 0);
        if (l.card) { const a = { x, y, w: cw, h }; c.fillStyle = fillOf(c, l.card, a); c.fill(outline("round", a, l.radius, "")); }
        const mid = r.stacked ? y + r.pad + r.size * 0.88 : y + h / 2, wide = Math.max(...lines.map((q) => c.measureText(q).width));
        const m0 = r.stacked ? (l.align === "center" ? x + cw / 2 - r.size * 0.88 : x + r.pad) : l.align === "center" && cols === 1 ? x + (cw - wide - r.m) / 2 : x + r.pad;
        if (l.mark === "tick") { c.strokeStyle = markCol; c.lineWidth = r.size * 0.14; c.lineCap = c.lineJoin = "round"; c.beginPath(); c.moveTo(m0 + r.size * 0.08, mid + r.size * 0.02); c.lineTo(m0 + r.size * 0.36, mid + r.size * 0.3); c.lineTo(m0 + r.size * 0.9, mid - r.size * 0.32); c.stroke(); }
        else if (l.mark !== "none") {
          const q = r.size * 0.88, icon = l.icons[n % Math.max(1, l.icons.length)];
          if (l.mark !== "icon" || !icon) { c.fillStyle = markCol; c.beginPath(); c.arc(m0 + q, mid, q, 0, 7); c.fill(); }
          if (l.mark === "number" || !icon) { c.save(); c.font = faceFont("English", "modern", true, r.size * 0.92, 800); c.fillStyle = ink; c.textAlign = "center"; c.fillText(String(n + 1), m0 + q, mid + r.size * 0.33); c.restore(); }
          else { const g = l.mark === "icon" ? r.size * 1.5 : r.size * 1.02; c.save(); c.translate(m0 + q - g / 2, mid - g / 2); c.scale(g / 24, g / 24); c.strokeStyle = l.mark === "icon" ? markCol : ink; c.lineWidth = 1.9; c.lineCap = c.lineJoin = "round"; c.stroke(own(ICONS[icon])); c.restore(); }
        }
        c.fillStyle = fillOf(c, l.color, { x, y, w: cw, h });
        const top = r.stacked ? y + r.pad + r.m : y + (h - lines.length * r.lead) / 2;
        lines.forEach((t, j) => { const q = t.replace(/\*/g, ""), tw = c.measureText(q).width; c.fillText(q, r.stacked ? (l.align === "center" ? x + (cw - tw) / 2 : x + r.pad) : m0 + r.m, top + r.lead * j + r.lead * 0.5 + r.size * 0.34); });
        c.restore();
      }
      y += r.rowH[row] + l.gap;
    }
  };

  const photo = (c: Ctx, l: PhotoLayer) => {
    const pic = l.photo ? assets.photos.get(photoKey(l.photo)) : main, a: Area = l, shape = outline(l.shape, a, l.radius, l.path), k = scaleOf(c);
    if (!pic) { c.fillStyle = "#8b8f94"; c.fill(shape); say("a photo layer has no photo; take it out or build the picture from shapes and effects"); return; }
    const [iw, ih] = natural(pic);
    if (!iw || !ih) return;
    const mine = !l.photo || (s.photo && photoKey(l.photo) === photoKey(s.photo)), fx = l.fx ?? (mine ? s.focus.x : 0.5), fy = l.fy ?? (mine ? s.focus.y : 0.5);
    const e = along < 0 ? 0 : along, zoom = l.zoom * (along < 0 ? 1 : s.move === "closer" ? 1.02 + 0.11 * e : s.move === "away" ? 1.13 - 0.11 * e : 1.12), z = Math.max(a.w / iw, a.h / ih) * zoom, w = iw * z, h = ih * z;
    const hold = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
    let x = a.x + a.w / 2 - (l.flip ? 1 - fx : fx) * w, y = a.y + a.h / 2 - fy * h;
    if (along >= 0) { const run = (e - 0.5) * 0.1; if (s.move === "left") x -= a.w * run; if (s.move === "right") x += a.w * run; if (s.move === "up") y += a.h * run; }
    x = hold(x, a.x + a.w - w, a.x); y = hold(y, a.y + a.h - h, a.y);
    if (!l.behind) place = { d: pic, x, y, w, h, clip: shape, flip: l.flip };
    if (report && z * iw > iw * 1.15 * 1 && Math.min(iw, ih) < 700) say("the photo is too small for this size and looks soft; use it smaller");
    if (l.shadow) { c.save(); c.shadowColor = `rgba(0,0,0,${0.25 + l.shadow * 0.45})`; c.shadowBlur = (30 + l.shadow * 60) * k; c.shadowOffsetY = 18 * l.shadow * k; c.fillStyle = "#000"; c.fill(shape); c.restore(); }
    const put = (q: Ctx) => { q.save(); if (l.flip) { q.translate(2 * x + w, 0); q.scale(-1, 1); } q.drawImage(pic, x, y, w, h); q.restore(); };
    const f = l.fade, faded = f.top || f.right || f.bottom || f.left, graded = l.grade !== "none" || l.light !== 1 || l.blur > 0;
    if (!faded && !graded) { c.save(); c.clip(shape); put(c); c.restore(); }
    else sheet(c, (q) => {
      const css = { none: "", warm: "sepia(.22) saturate(1.28)", cool: "saturate(.88) hue-rotate(-6deg)", night: "saturate(.92) brightness(.66) contrast(1.08)", golden: "sepia(.3) saturate(1.4)", mono: "grayscale(1) contrast(1.1)", duotone: "grayscale(1) contrast(1.15)", soft: "saturate(.84) contrast(.92) brightness(1.07)" }[l.grade];
      q.save();
      q.clip(shape);
      const filter = [css, l.light !== 1 && `brightness(${l.light})`, l.blur && `blur(${l.blur * k}px)`].filter(Boolean).join(" ");
      if (filter) q.filter = filter;
      put(q);
      q.filter = "none";
      const tint = (col: string, how: GlobalCompositeOperation, o: number) => { q.globalCompositeOperation = how; q.globalAlpha = o; q.fillStyle = col; q.fillRect(a.x - 1, a.y - 1, a.w + 2, a.h + 2); };
      if (l.grade === "golden") tint("#ffab3d", "soft-light", 0.55);
      if (l.grade === "cool") tint("#7fb0ff", "soft-light", 0.4);
      if (l.grade === "night") tint("#5f7fd6", "multiply", 0.55);
      if (l.grade === "duotone") { tint(l.duo[1] ?? "#f7e3af", "multiply", 1); tint(l.duo[0] ?? "#1b2a4a", "lighten", 1); }
      q.restore();
      q.globalCompositeOperation = "destination-out";
      for (const [part, x0, y0, x1, y1] of [[f.top, 0, a.y, 0, a.y + a.h * f.top], [f.bottom, 0, a.y + a.h, 0, a.y + a.h * (1 - f.bottom)], [f.left, a.x, 0, a.x + a.w * f.left, 0], [f.right, a.x + a.w, 0, a.x + a.w * (1 - f.right), 0]]) {
        if (!part) continue;
        const g = q.createLinearGradient(x0, y0, x1, y1);
        for (let n = 0; n <= 8; n++) { const u = n / 8; g.addColorStop(u, `rgba(0,0,0,${(1 - u * u * (3 - 2 * u)).toFixed(3)})`); }
        q.fillStyle = g;
        q.fillRect(a.x - 2, a.y - 2, a.w + 4, a.h + 4);
      }
    });
    if (l.line && l.border) { c.strokeStyle = l.line; c.lineWidth = l.border; c.stroke(shape); }
  };

  const shape = (c: Ctx, l: ShapeLayer) => {
    const p = outline(l.shape, l, l.radius, l.path), k = scaleOf(c);
    if (l.blur) c.filter = `blur(${l.blur * k}px)`;
    if (l.shadow) { c.shadowColor = `rgba(0,0,0,${0.2 + l.shadow * 0.4})`; c.shadowBlur = (24 + l.shadow * 60) * k; c.shadowOffsetY = 16 * l.shadow * k; }
    if (l.glow) { c.shadowColor = l.glow; c.shadowBlur = 46 * k; }
    if (l.fill && l.shape !== "line") { c.fillStyle = fillOf(c, l.fill, l); c.fill(p); c.shadowColor = "transparent"; }
    const line = l.line || (l.shape === "line" ? l.fill?.colors[0] : "");
    if (line && (l.border || l.shape === "line")) { c.strokeStyle = l.shape === "line" && l.fill && l.fill.colors.length > 1 ? fillOf(c, l.fill, l) : line; c.lineWidth = l.border || 4; c.lineCap = "round"; if (l.dash) c.setLineDash([c.lineWidth * 3, c.lineWidth * 2.4]); c.stroke(p); c.setLineDash([]); }
  };

  const logo = (c: Ctx, l: Layer & { type: "brand" }, i: number) => {
    const L = assets.logo, side = (w: number) => (l.align === "center" ? l.x + (l.w - w) / 2 : l.align === "right" ? l.x + l.w - w : l.x);
    let box: Area;
    if (L) {
      const [lw, lh] = natural(L), pad = 12, k = Math.min((l.w - pad * 2) / lw, (l.h - pad) / lh), w = lw * k, h = lh * k, ground = plateOf(L);
      box = { x: side(w + (ground ? pad * 2 : 0)), y: l.y + (l.h - h - pad) / 2, w: w + (ground ? pad * 2 : 0), h: h + (ground ? pad : 0) };
      if (ground) { c.fillStyle = ground; c.fill(outline("round", box, 12, "")); }
      c.drawImage(L, box.x + (ground ? pad : 0), box.y + (ground ? pad / 2 : 0), w, h);
    } else {
      if (!brand.company) return;
      const latin = LATIN.test(brand.company);
      let size = Math.min(l.h * 0.62, 60);
      c.letterSpacing = "0px"; c.textAlign = "left"; c.textBaseline = "alphabetic";
      do c.font = faceFont(d.language, "modern", latin, size, 800); while (c.measureText(brand.company).width > l.w && (size -= 1) > 30);
      const w = c.measureText(brand.company).width;
      box = { x: Math.max(40, Math.min(W - 40 - w, side(w))), y: l.y + (l.h - size) / 2, w, h: size };
      if (report) { const b = under(c, box); if (b && b.map((x) => contrast(l.color, x)).sort((m, n) => m - n)[Math.floor(b.length * 0.2)] < 3) say("company name: hard to read against what is behind it"); }
      c.fillStyle = l.color;
      c.fillText(brand.company, box.x, l.y + l.h / 2 + size * 0.34);
    }
    boxes.push({ name: "company name", box });
    report?.drawn.push({ index: i, type: "brand", name: "Company name", box, words: true });
  };

  const contact = (c: Ctx, l: ContactLayer, i: number) => {
    const full = v.index === d.scenes.length - 1 || d.kind === "image", main2: [string, string][] = [];
    if (!full) return;
    if (d.show.phone && brand.phone) main2.push(["phone", brand.phone]);
    if (d.show.website && brand.website) main2.push(["globe", brand.website.replace(/^https?:\/\/(www\.)?|\/$/g, "")]);
    const rera = d.show.rera && brand.rera ? `RERA: ${brand.rera}` : "";
    if (!main2.length && !rera) return;
    const pad = l.ground ? 26 : 0;
    const lay = (size: number) => {
      c.letterSpacing = "0px";
      c.wordSpacing = "0.12em";
      c.font = faceFont("English", "modern", true, size, 700);
      const gap = size * 1.3, w = main2.map(([, t]) => c.measureText(t).width + size * 1.45);
      c.font = faceFont("English", "modern", true, size * 0.74, 500);
      const rw = rera ? c.measureText(rera).width : 0, line = l.stack ? Math.max(0, ...w) : w.reduce((a, b) => a + b, 0) + gap * Math.max(0, w.length - 1);
      c.wordSpacing = "0px";
      return { size, gap, w, rw, wide: Math.max(line, rw), line, h: (l.stack ? main2.length : main2.length ? 1 : 0) * size * 1.5 + (rera ? size * 1.15 : 0) };
    };
    let r = lay(l.size);
    while ((r.wide > l.w - pad * 2 + 1 || r.h > l.h + 1) && r.size > 14) r = lay(r.size * 0.97);
    const side = (w: number) => (l.align === "center" ? l.x + (l.w - w) / 2 : l.align === "right" ? l.x + l.w - pad - w : l.x + pad), y0 = l.y + (l.h - r.h) / 2, box: Area = l.ground ? { x: l.x, y: l.y, w: l.w, h: l.h } : { x: side(r.wide), y: y0, w: r.wide, h: r.h };
    if (l.ground) { c.fillStyle = fillOf(c, l.ground, box); c.fill(l.radius ? outline("round", box, l.radius, "") : outline("rect", box, 0, "")); }
    if (report) { const b = under(c, { x: side(r.wide), y: y0, w: r.wide, h: r.h }); if (b && b.map((x) => contrast(l.color, x)).sort((m, n) => m - n)[Math.floor(b.length * 0.2)] < 3.6) say("contact line: hard to read against what is behind it"); if (r.size < Math.min(W, H) * 0.021) say(`contact line: letters of ${Math.round(r.size)} are too small, give it a wider box or stack=1`); }
    boxes.push({ name: "contact line", box });
    report?.drawn.push({ index: i, type: "contact", name: "Contact", box, words: true });
    c.textAlign = "left";
    let x = side(r.line), y = y0 + r.size * 0.75;
    main2.forEach(([icon, t], n) => {
      if (l.stack) x = side(r.w[n]);
      c.save(); c.translate(x, y - r.size * 0.52); c.scale((r.size * 1.04) / 24, (r.size * 1.04) / 24); c.strokeStyle = l.accent || l.color; c.lineWidth = 2.1; c.lineCap = c.lineJoin = "round"; c.stroke(own(ICONS[icon])); c.restore();
      c.font = faceFont("English", "modern", true, r.size, 700); c.fillStyle = l.color; c.wordSpacing = "0.12em";
      c.fillText(t, x + r.size * 1.45, y + r.size * 0.35);
      if (l.stack) y += r.size * 1.5; else x += r.w[n] + r.gap;
    });
    c.wordSpacing = "0px";
    if (rera) { c.save(); c.globalAlpha *= 0.85; c.font = faceFont("English", "modern", true, r.size * 0.74, 500); c.fillStyle = l.color; c.fillText(rera, side(r.rw), y0 + r.h - r.size * 0.3); c.restore(); }
  };

  v.layers.forEach((l, i) => {
    const q = time - 0.12 - l.at, slow = l.type === "photo" || l.type === "effect" ? 0.7 : 0.6, z = !moving || l.enter === "none" ? 1 : ease(q / slow);
    if (z <= 0) return;
    const draw = (c: Ctx) => {
      c.save();
      c.globalAlpha = l.opacity * (l.enter === "wipe" ? 1 : l.type === "list" ? 1 : z);
      c.globalCompositeOperation = l.blend;
      const cx = l.x + l.w / 2, cy = l.y + l.h / 2, far = Math.min(W, H) * 0.09 * (1 - z), byLine = l.type === "text" && !l.ground;
      if (z < 1) {
        if (l.enter === "rise" && !byLine) c.translate(0, far);
        if (l.enter === "drop") c.translate(0, -far);
        if (l.enter === "left") c.translate(-far * 1.6, 0);
        if (l.enter === "right") c.translate(far * 1.6, 0);
        if (l.enter === "grow" || l.enter === "shrink" || l.enter === "pop") { const g = l.enter === "grow" ? 0.8 + 0.2 * z : l.enter === "shrink" ? 1.25 - 0.25 * z : 0.5 + 0.5 * over(q / slow); c.translate(cx, cy); c.scale(g, g); c.translate(-cx, -cy); }
        if (l.enter === "wipe") { c.beginPath(); c.rect(l.x - 40, l.y - 200, (l.w + 80) * z, l.h + 400); c.clip(); }
      }
      if (l.angle) { c.translate(cx, cy); c.rotate((l.angle * Math.PI) / 180); c.translate(-cx, -cy); }
      switch (l.type) {
        case "photo": photo(c, l); report?.drawn.push({ index: i, type: l.type, name: "Photo", box: l, words: false }); break;
        case "shape": shape(c, l); report?.drawn.push({ index: i, type: l.type, name: "Shape", box: l, words: false }); break;
        case "text": text(c, l, moving ? q : Infinity, i); break;
        case "list": list(c, l, i); break;
        case "icon": c.save(); c.translate(l.x + (l.w - Math.min(l.w, l.h)) / 2, l.y + (l.h - Math.min(l.w, l.h)) / 2); { const g = Math.min(l.w, l.h) / 24; if (l.glow) { c.shadowColor = l.glow; c.shadowBlur = 40 * scaleOf(c); } c.scale(g, g); c.strokeStyle = fillOf(c, l.color, { x: 0, y: 0, w: 24, h: 24 }); c.lineWidth = l.width; c.lineCap = c.lineJoin = "round"; c.stroke(own(ICONS[l.icon])); } c.restore(); report?.drawn.push({ index: i, type: l.type, name: l.icon, box: l, words: false }); break;
        case "effect": if (l.name === "garland") { c.save(); c.translate(l.x, l.y); garland(c, l.w, 0, l.h * 0.6, moving ? time : 0); c.restore(); } else { c.save(); c.beginPath(); c.rect(l.x, l.y, l.w, l.h); if (["halftone", "skyline", "ribbons", "rain", "contours", "grid"].includes(l.name)) c.clip(); EFFECTS[l.name](c, l, { colors: l.colors, amount: l.amount, seed: l.seed, t: moving ? time : Infinity }); c.restore(); } report?.drawn.push({ index: i, type: l.type, name: l.name, box: l, words: false }); break;
        case "drawing": c.translate(l.x, l.y); c.scale(l.w / 100, l.h / 100); c.lineCap = c.lineJoin = "round"; for (const p of l.shapes) { if (p.fill) { c.fillStyle = p.fill; c.fill(own(p.path)); } if (p.line) { c.strokeStyle = p.line; c.lineWidth = p.width || 1; c.stroke(own(p.path)); } } report?.drawn.push({ index: i, type: l.type, name: l.name, box: l, words: false }); break;
        case "brand": logo(c, l, i); break;
        case "contact": contact(c, l, i); break;
      }
      c.restore();
    };
    if (l.behind && l.type !== "photo") {
      const p = place as { d: Drawable; x: number; y: number; w: number; h: number; clip: Path2D; flip: boolean } | null, sky = p && skyOf(p.d);
      if (!p || !sky) { say(`${l.type} layer with behind=1: no clear sky was found in the photo, so it was drawn in front`); draw(ctx); return; }
      if (report && l.type === "text") {
        const before = report.issues.length;
        sheet(ctx, (c) => { text(c, l, Infinity, i); c.reset(); });
        report.drawn.pop();
        report.issues.length = before;
        const b = boxes.pop()!.box, x = sky.mask.getContext("2d", { willReadFrequently: true })!, kx = sky.mask.width / p.w, ky = sky.mask.height / p.h, d2 = x.getImageData(Math.round((b.x - p.x) * kx), Math.round((b.y - p.y) * ky), Math.max(1, Math.round(b.w * kx)), Math.max(1, Math.round(b.h * ky))).data;
        let on = 0; for (let n = 3; n < d2.length; n += 4) on += d2[n] > 128 ? 1 : 0;
        const hidden = 1 - on / (d2.length / 4);
        if (hidden > 0.28) { say(`${l.part}${l.line ? ` line ${l.line}` : ""}: the building hides ${Math.round(hidden * 100)}% of it; move it up so that at most a quarter of its height is hidden, or take behind away`); if (hidden > 0.42) ok = false; }
      }
      const how = l.blend !== "source-over" ? l.blend : l.type === "effect" && !["skyline", "kites", "garland", "ribbons", "petals", "confetti"].includes(l.name) ? "screen" : "source-over";
      ctx.save();
      ctx.globalCompositeOperation = how;
      sheet(ctx, (c) => { draw(c); c.globalCompositeOperation = "destination-in"; c.globalAlpha = 1; c.save(); if (p.flip) { c.translate(2 * p.x + p.w, 0); c.scale(-1, 1); } c.drawImage(sky.mask, p.x, p.y, p.w, p.h); c.restore(); });
      ctx.restore();
    } else draw(ctx);
  });

  if (report) {
    const need: [Part, string][] = [["headline", s.headline], ["sub", s.sub], ["kicker", s.kicker], ["points", s.points.join("")], ["big", s.big], ["small", s.small], ["button", s.button], ["more", (s.more ?? []).join("")]];
    for (const [p, x] of need) {
      if (!x) continue;
      if (!shown.has(p)) { say(`the words of "${p}" are not shown anywhere`); if (p === "headline" || p === "big") ok = false; continue; }
      const lines = wordsOf(s, p, 0).split("\n").length, used = v.layers.filter((l): l is TextLayer => l.type === "text" && l.part === p).map((l) => l.line);
      if (used.length && !used.includes(0)) for (let n = 1; n <= lines; n++) if (!used.includes(n)) say(`line ${n} of "${p}" is not shown`);
    }
    const [top, bottom] = d.format === "story" ? [230, 330] : [0, 0], edge = Math.min(W, H) * 0.03;
    boxes.forEach((a, i) => {
      if (a.box.x < edge || a.box.y < edge || a.box.x + a.box.w > W - edge + 1 || a.box.y + a.box.h > H - edge + 1) { if (!(a.name === "contact line")) say(`${a.name}: too close to the edge or cut off`); }
      if (d.format === "story" && (a.box.y < top || a.box.y + a.box.h > H - bottom)) say(`${a.name}: lies under the buttons of the app; words belong between y=${top} and y=${H - bottom}`);
      for (const b of boxes.slice(i + 1)) {
        const w = Math.min(a.box.x + a.box.w, b.box.x + b.box.w) - Math.max(a.box.x, b.box.x), h = Math.min(a.box.y + a.box.h, b.box.y + b.box.h) - Math.max(a.box.y, b.box.y);
        if (w > 4 && h > 4 && (w * h) / Math.min(a.box.w * a.box.h, b.box.w * b.box.h) > 0.06) say(`${a.name} and ${b.name} overlap by ${Math.round(w)}x${Math.round(h)}`);
      }
    });
    if (brand.company && !v.layers.some((l) => l.type === "brand") && !boxes.some((b) => b.name === "company name") && (d.kind === "image" || v.index === d.scenes.length - 1)) say("the company name is missing: add a brand layer");
    if ((d.kind === "image" || v.index === d.scenes.length - 1) && !v.layers.some((l) => l.type === "contact") && ((d.show.phone && brand.phone) || (d.show.website && brand.website))) say("the contact line is missing: add a contact layer");
  }
  return ok;
}

const plates = new WeakMap<object, string | null>();
/** White or dark paper behind a logo with see-through parts. */
function plateOf(L: Drawable) {
  let g = plates.get(L);
  if (g === undefined) {
    const n = 48, c = Object.assign(document.createElement("canvas"), { width: n, height: n }), x = c.getContext("2d", { willReadFrequently: true })!;
    x.drawImage(L, 0, 0, n, n);
    const p = x.getImageData(0, 0, n, n).data;
    let solid = 0, sum = 0;
    for (let i = 0; i < p.length; i += 4) { const a = p[i + 3] / 255; solid += a; sum += a * (0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2]); }
    g = solid > n * n * 0.97 ? null : sum / Math.max(1, solid) > 175 ? "#17191c" : "#ffffff";
    plates.set(L, g);
  }
  return g;
}

/** Draws a scene only to measure it. */
export function inspect(v: ArtView): Report & { ok: boolean } {
  const [w, h] = SIZE[v.design.format], k = 0.5, c = Object.assign(document.createElement("canvas"), { width: w * k, height: h * k }), x = c.getContext("2d", { willReadFrequently: true })!, r: Report = { issues: [], drawn: [] };
  x.scale(k, k);
  const ok = drawArt(x, { ...v, t: undefined }, r);
  return { ...r, ok };
}
export const facesOf = (layers: Layer[]): Face[] => [...new Set(layers.flatMap((l) => (l.type === "text" || l.type === "list" ? [l.face] : [])))];
/** Photos that only layers use. */
export const photosOf = (s: Scene): PhotoRef[] => Object.values(s.art ?? {}).flat().flatMap((l) => (l.type === "photo" && l.photo ? [l.photo] : []));

/** Goes from the last scene, which is drawn already, to the next one, drawn on `next`. */
export function change(ctx: Ctx, next: HTMLCanvasElement, how: Transition, k: number) {
  const { width: W, height: H } = ctx.canvas, e = k * k * (3 - 2 * k);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (how === "push") { const copy = pool.pop() ?? document.createElement("canvas"); copy.width = W; copy.height = H; copy.getContext("2d")!.drawImage(ctx.canvas, 0, 0); ctx.drawImage(copy, -W * e, 0); ctx.drawImage(next, W * (1 - e), 0); pool.push(copy); }
  else if (how === "wipe") { const x = W * 1.25 * e; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(x, 0); ctx.lineTo(x - W * 0.25, H); ctx.lineTo(0, H); ctx.closePath(); ctx.clip(); ctx.drawImage(next, 0, 0); }
  else if (how === "zoom") { ctx.globalAlpha = e; const g = 1.25 - 0.25 * e; ctx.drawImage(next, (W - W * g) / 2, (H - H * g) / 2, W * g, H * g); }
  else if (how === "flash") { if (k > 0.45) ctx.drawImage(next, 0, 0); ctx.fillStyle = `rgba(255,255,255,${(1 - Math.abs(k - 0.45) / 0.55).toFixed(3)})`; ctx.fillRect(0, 0, W, H); }
  else if (how === "cut") ctx.drawImage(next, 0, 0);
  else { ctx.globalAlpha = k; ctx.drawImage(next, 0, 0); }
  ctx.restore();
}
