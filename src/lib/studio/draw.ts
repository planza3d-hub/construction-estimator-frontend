// Draws a design on a canvas. The same code makes the preview, the finished
// picture and every frame of a video, so what is shown is what is posted.
import { type ArtView, type Report, drawArt } from "./art";
import { family } from "./fonts";
import { type Brand, type Design, type Drawing, type Format, PLAIN, type PhotoRef, type Scene, SIZE, type Style, type Tone } from "./types";

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
export type Drawable = HTMLImageElement | HTMLVideoElement | ImageBitmap;
export interface Assets {
  photos: Map<string, Drawable>;
  logo: Drawable | null;
}
export const photoKey = (p: PhotoRef) => ("media" in p ? p.media : `stock:${p.stock}`);

const grounds = new WeakMap<object, string | null>();
/** Paper behind a logo with see-through parts: white, or dark for a light logo. */
function logoGround(L: Drawable): string | null {
  let g = grounds.get(L);
  if (g === undefined) {
    const n = 48, c = Object.assign(document.createElement("canvas"), { width: n, height: n }), x = c.getContext("2d", { willReadFrequently: true })!;
    x.drawImage(L, 0, 0, n, n);
    const d = x.getImageData(0, 0, n, n).data;
    let solid = 0, sum = 0;
    for (let i = 0; i < d.length; i += 4) { const a = d[i + 3] / 255; solid += a; sum += a * (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]); }
    g = solid > n * n * 0.97 ? null : sum / Math.max(1, solid) > 175 ? "#17191c" : "#ffffff";
    grounds.set(L, g);
  }
  return g;
}

interface Theme { bg: string; ink: string; soft: string; accent: string; onAccent: string; dark: boolean }
interface Box { x: number; y: number; w: number; h: number }

// ── colour ──

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const fade = (hex: string, a: number) => `rgba(${rgb(hex).join(",")},${a})`;
const mix = (a: string, b: string, k: number) => `#${rgb(a).map((v, i) => Math.round(v + (rgb(b)[i] - v) * k).toString(16).padStart(2, "0")).join("")}`;
function light(hex: string) {
  const [r, g, b] = rgb(hex).map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export const contrast = (a: string, b: string) => (Math.max(light(a), light(b)) + 0.05) / (Math.min(light(a), light(b)) + 0.05);
const INK = "#17191c", WHITE = "#ffffff";
const readable = (bg: string) => (contrast(bg, WHITE) >= contrast(bg, INK) ? WHITE : INK);

const TONE: Record<Exclude<Tone, "brand">, [bg: string, accent: string, ink: string]> = {
  ink: ["#14181c", "#f7ce51", "#ffffff"],
  cream: ["#f6f0e4", "#b04a24", "#2a2320"],
  terracotta: ["#9c4027", "#ffd394", "#fff6ec"],
  forest: ["#1d3a2d", "#e0bb76", "#f6f2e6"],
  royal: ["#1c2d6b", "#ffcc4d", "#ffffff"],
  maroon: ["#5a1023", "#f2ba55", "#fff3e0"],
  sand: ["#e8dac4", "#7a3f1c", "#30241a"],
};
export function theme(tone: Tone, brand: Pick<Brand, "color" | "accent">, own?: Pick<Style, "ground" | "accent">): Theme {
  const usual = tone === "brand" ? [brand.color, brand.accent, readable(brand.color)] : TONE[tone];
  const bg = own?.ground || usual[0], wanted = own?.accent || usual[1], ink = own?.ground ? readable(bg) : usual[2];
  // an accent nobody can read on this ground becomes lighter or darker until it is
  let accent = wanted;
  for (let k = 0.15; contrast(accent, bg) < 3 && k <= 1; k += 0.15) accent = mix(wanted, ink, k);
  return { bg, ink, soft: mix(ink, bg, 0.22), accent, onAccent: readable(accent), dark: ink !== INK && light(bg) < 0.3 };
}
/** For words on a photo: always a dark ground. */
const night = (t: Theme): Theme => (t.dark ? t : { bg: "#15171a", ink: WHITE, soft: "#e3e1dc", accent: contrast(t.accent, "#15171a") >= 3 ? t.accent : mix(t.accent, WHITE, 0.55), onAccent: INK, dark: true });

// ── words ──

type Item =
  | { kind: "text"; text: string; size: number; weight: number; color: string; serif?: boolean; lead: number; gap: number; main?: boolean; spaced?: boolean }
  | { kind: "points"; list: string[]; size: number; color: string; mark: string; gap: number }
  | { kind: "badge"; big: string; small: string; size: number; color: string; ink: string; gap: number }
  | { kind: "button"; text: string; size: number; bg: string; ink: string; gap: number }
  | { kind: "bar"; color: string; gap: number };

const LATIN = /^[\u0000-\u024f\u2000-\u206f₹]*$/;

interface Pen { ctx: Ctx; language: string; serif: boolean }

function font(p: Pen, size: number, weight: number, serif = false, spaced = 0) {
  p.ctx.font = `${weight} ${size}px ${family(p.language, serif)}`;
  // letters of Indian scripts are joined; pulling them apart breaks words
  p.ctx.letterSpacing = `${spaced}px`;
}

/** Lines of about equal length: a headline never ends in one lonely word. */
export function wrap(measure: (s: string) => number, text: string, width: number): string[] {
  const out: string[] = [];
  for (const part of text.split("\n")) {
    const words = part.split(/\s+/).filter(Boolean);
    const lines = (w: number) => {
      const l: string[] = [];
      let now = "";
      for (const x of words) {
        const next = now ? `${now} ${x}` : x;
        if (now && measure(next) > w) { l.push(now); now = x; } else now = next;
      }
      if (now) l.push(now);
      return l;
    };
    let best = lines(width);
    const n = best.length;
    if (n > 1 && n < 6) {
      let lo = width * 0.4, hi = width;
      for (let i = 0; i < 7; i++) {
        const mid = (lo + hi) / 2, l = lines(mid);
        if (l.length === n && Math.max(...l.map(measure)) <= width) { hi = mid; best = l; } else lo = mid;
      }
    }
    out.push(...best);
  }
  return out;
}

interface Row { h: number; gap: number; draw: (x: number, y: number, w: number, align: Align, show: (part: number) => number) => void }
type Align = "left" | "center";

function rows(p: Pen, items: Item[], width: number, k: number): { rows: Row[]; h: number; wide: boolean } {
  const { ctx } = p;
  let wide = false;
  // when room is short the headline gives way before the small words, which
  // still have to be read on a phone; Indian letters look smaller at one size
  const small = k ** 0.55 * (p.language === "English" ? 1 : 1.1);
  const out = items.map((it): Row => {
    const at = (x: number, w: number, own: number, align: Align) => (align === "center" ? x + (w - own) / 2 : x);
    if (it.kind === "bar") {
      const w = 84 * k, h = 8 * k;
      return { h, gap: it.gap * k, draw: (x, y, bw, a, show) => { ctx.fillStyle = it.color; ctx.fillRect(at(x, bw, w, a), y, w * show(0), h); } };
    }
    if (it.kind === "text") {
      const size = it.size * (it.main ? k : small), spaced = it.spaced && LATIN.test(it.text) ? size * 0.14 : 0;
      const set = () => font(p, size, it.weight, it.serif, spaced);
      set();
      const text = it.spaced && LATIN.test(it.text) ? it.text.toUpperCase() : it.text;
      const lines = wrap((s) => ctx.measureText(s).width, text, width);
      if (lines.some((l) => ctx.measureText(l).width > width + 1)) wide = true;
      const lead = it.lead * (LATIN.test(it.text) ? 1 : 1.16) * size;
      return {
        h: lead * lines.length, gap: it.gap * k,
        draw: (x, y, w, a, show) => {
          set();
          ctx.fillStyle = it.color;
          ctx.textBaseline = "alphabetic";
          ctx.textAlign = "left";
          lines.forEach((l, i) => {
            const s = show(it.main ? i : 0);
            if (s <= 0) return;
            ctx.save();
            ctx.globalAlpha *= s;
            ctx.fillText(l, at(x, w, ctx.measureText(l).width, a), y + lead * i + lead * 0.5 + size * 0.34 + (1 - s) * size * 0.45);
            ctx.restore();
          });
        },
      };
    }
    if (it.kind === "points") {
      const size = it.size * small, lead = size * 1.62, dent = size * 1.55;
      font(p, size, 600);
      const list = it.list.map((t) => wrap((s) => ctx.measureText(s).width, t, width - dent));
      if (list.flat().some((l) => ctx.measureText(l).width > width - dent + 1)) wide = true;
      const own = Math.max(...list.flat().map((l) => ctx.measureText(l).width)) + dent;
      const heights = list.map((l) => lead + (l.length - 1) * size * 1.3);
      return {
        h: heights.reduce((a, b) => a + b, 0), gap: it.gap * k,
        draw: (x, y, w, a, show) => {
          const x0 = at(x, w, own, a);
          list.forEach((l, i) => {
            const s = show(i);
            if (s > 0) {
              ctx.save();
              ctx.globalAlpha *= s;
              const cy = y + lead / 2;
              ctx.strokeStyle = it.mark;
              ctx.lineWidth = size * 0.13;
              ctx.lineCap = ctx.lineJoin = "round";
              ctx.beginPath();
              ctx.moveTo(x0 + size * 0.1, cy + size * 0.02);
              ctx.lineTo(x0 + size * 0.38, cy + size * 0.3);
              ctx.lineTo(x0 + size * 0.92, cy - size * 0.32);
              ctx.stroke();
              font(p, size, 600);
              ctx.fillStyle = it.color;
              ctx.textAlign = "left";
              l.forEach((t, n) => ctx.fillText(t, x0 + dent + (1 - s) * size, cy + size * 0.34 + n * size * 1.3));
              ctx.restore();
            }
            y += heights[i];
          });
        },
      };
    }
    if (it.kind === "badge") {
      const size = it.size * k, note = Math.max(size * 0.3, 32 * small);
      font(p, size, 800);
      const bw = ctx.measureText(it.big).width;
      font(p, note, 600);
      const sw = it.small ? ctx.measureText(it.small).width : 0;
      const beside = bw + size * 0.22 + sw <= width;
      if (bw > width + 1 || (!beside && sw > width + 1)) wide = true;
      const h = size + (it.small && !beside ? note * 1.4 : 0);
      return {
        h, gap: it.gap * k,
        draw: (x, y, w, a, show) => {
          const s = show(0), x0 = at(x, w, beside && it.small ? bw + size * 0.22 + sw : bw, a);
          ctx.save();
          ctx.globalAlpha *= s;
          ctx.textAlign = "left";
          font(p, size, 800);
          ctx.fillStyle = it.color;
          ctx.fillText(it.big, x0, y + size * 0.82);
          font(p, note, 600);
          ctx.fillStyle = it.ink;
          if (it.small) ctx.fillText(it.small, beside ? x0 + bw + size * 0.22 : at(x, w, sw, a), y + (beside ? size * 0.82 : size * 0.94 + note));
          ctx.restore();
        },
      };
    }
    const size = it.size * small;
    font(p, size, 700);
    const w = ctx.measureText(it.text).width + size * 2, h = size * 2.1;
    if (w > width + 1) wide = true;
    return {
      h, gap: it.gap * k,
      draw: (x, y, bw, a, show) => {
        const s = show(0), x0 = at(x, bw, w, a);
        ctx.save();
        ctx.globalAlpha *= s;
        ctx.fillStyle = it.bg;
        ctx.beginPath();
        ctx.roundRect(x0, y, w, h, h / 2);
        ctx.fill();
        font(p, size, 700);
        ctx.fillStyle = it.ink;
        ctx.textAlign = "left";
        ctx.fillText(it.text, x0 + size, y + h / 2 + size * 0.34);
        ctx.restore();
      },
    };
  });
  const h = out.reduce((a, r, i) => a + r.h + (i < out.length - 1 ? r.gap : 0), 0);
  return { rows: out, h, wide };
}

const SMALLEST = 0.5;
/** Makes the words smaller until they fit; tells when even that is not enough. */
function fit(p: Pen, items: Item[], w: number, h: number) {
  // few words may be large
  let k = items.length <= 2 ? 1.36 : items.length === 3 ? 1.16 : 1, r = rows(p, items, w, k);
  while ((r.h > h || r.wide) && k > SMALLEST) r = rows(p, items, w, (k -= 0.04));
  return { ...r, k, ok: r.h <= h + 1 && !r.wide };
}

const ease = (x: number) => 1 - (1 - Math.min(1, Math.max(0, x))) ** 3;
function put(p: Pen, r: { rows: Row[]; h: number }, box: Box, align: Align, stick: "top" | "middle" | "bottom", t: number) {
  let y = stick === "top" ? box.y : stick === "bottom" ? box.y + box.h - r.h : box.y + (box.h - r.h) / 2;
  let order = 0;
  for (const row of r.rows) {
    const from = 0.2 + order * 0.16;
    row.draw(box.x, y, box.w, align, (part) => ease((t - from - part * 0.12) / 0.6));
    y += row.h + row.gap;
    order++;
  }
}

// ── photos ──

export const natural = (d: Drawable): [number, number] => ("videoWidth" in d ? [d.videoWidth, d.videoHeight] : "naturalWidth" in d ? [d.naturalWidth, d.naturalHeight] : [d.width, d.height]);

/** Fills the box. `see` is the part of it that no words cover: the subject goes there. */
function cover(ctx: Ctx, d: Drawable, box: Box, s: Scene, see: Box, along: number) {
  const [iw, ih] = natural(d);
  if (!iw || !ih) return;
  const e = along < 0 ? 0 : along; // still pictures stand still
  const zoom = along < 0 ? 1 : s.move === "closer" ? 1.02 + 0.12 * e : s.move === "away" ? 1.14 - 0.12 * e : 1.13;
  const k = Math.max(box.w / iw, box.h / ih) * zoom, w = iw * k, h = ih * k;
  const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
  let x = see.x + see.w / 2 - s.focus.x * w, y = see.y + see.h / 2 - s.focus.y * h;
  if (along >= 0) {
    const run = (e - 0.5) * 0.1;
    if (s.move === "left") x -= box.w * run;
    if (s.move === "right") x += box.w * run;
    if (s.move === "up") y += box.h * run;
  }
  x = clamp(x, box.x + box.w - w, box.x);
  y = clamp(y, box.y + box.h - h, box.y);
  ctx.save();
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(d, x, y, w, h);
  ctx.restore();
}

/** What stands in for a photo: a quiet drawing of a house. */
function sketch(ctx: Ctx, box: Box, t: Theme) {
  const g = ctx.createLinearGradient(box.x, box.y, box.x + box.w, box.y + box.h);
  g.addColorStop(0, mix(t.bg, t.ink, 0.14));
  g.addColorStop(1, mix(t.bg, t.ink, 0.04));
  ctx.fillStyle = g;
  ctx.fillRect(box.x, box.y, box.w, box.h);
  const u = Math.min(box.w, box.h) / 10, x = box.x + box.w / 2, y = box.y + box.h * 0.62;
  ctx.strokeStyle = fade(t.accent, 0.55);
  ctx.lineWidth = Math.max(2, u * 0.05);
  ctx.lineJoin = "round";
  ctx.beginPath();
  for (const [a, b, c, d] of [[-3.2, -2, 4, 4], [0.8, -3.4, 2.6, 5.4], [-2.6, -1.3, 1.2, 1.2], [-0.9, -1.3, 1.2, 1.2], [1.3, -2.7, 1.6, 1.1], [1.5, 0.1, 1, 1.9], [-3.6, -2.3, 4.4, 0.3], [0.5, -3.7, 3.2, 0.3]]) ctx.rect(x + a * u, y + b * u, c * u, d * u);
  ctx.moveTo(box.x, y + 2 * u);
  ctx.lineTo(box.x + box.w, y + 2 * u);
  ctx.stroke();
}

// ── one scene ──

export interface View {
  design: Design;
  index: number;
  assets: Assets;
  brand: Brand;
  /** Seconds since the scene began; leave out for a finished still. */
  t?: number;
  /** Length of the scene. */
  of?: number;
}

const AI_MARK = { image: "AI-generated image", voice: "AI-generated voice", both: "AI-generated image and voice" };
/** The free design for the present shape, unless a ready-made layout was chosen. */
export const freeOf = (d: Design, s: Scene) => (d.plain ? undefined : s.art?.[d.format]);
/** A sender named in the wish has no logo or numbers that we know. */
export const senderOf = (d: Design, b: Brand): Brand => (d.sender ? { ...b, company: d.sender, phone: "", website: "", rera: "", logo: null } : b);
/** Pictures, films and voices made by an AI say so; India's IT rules ask for a visible label. */
export function aiMark(d: Design, s: Scene): string | null {
  const made = (p: PhotoRef | null) => !!p && "media" in p && !!p.ai, free = freeOf(d, s);
  const image = s.clip ? s.clip.ai : free ? free.some((l) => (l.type === "photo" && made(l.photo ?? s.photo)) || (l.type === "text" && l.material === "photo" && made(s.photo))) : made(s.photo);
  const voice = d.kind === "video" && d.scenes.some((x) => !!x.spoken);
  return image && voice ? AI_MARK.both : image ? AI_MARK.image : voice ? AI_MARK.voice : null;
}
export const usesAi = (d: Design) => d.scenes.some((s) => aiMark(d, s) !== null);

function safe(f: Format): Box {
  const [W, H] = SIZE[f];
  // the apps lay their own buttons over the top and bottom of a story
  if (f === "story") return { x: 80, y: 210, w: W - 160, h: H - 210 - 330 };
  if (f === "wide") return { x: 52, y: 44, w: W - 104, h: H - 88 };
  return { x: 76, y: 70, w: W - 152, h: H - 134 };
}

/** Draws one scene in the units of `SIZE`. False when the words are too long for the look. */
export function drawScene(ctx: Ctx, v: View, report?: Report): boolean {
  const { design: d, index } = v, brand = senderOf(d, v.brand), assets = d.sender ? { ...v.assets, logo: null } : v.assets;
  const s = d.scenes[index];
  if (!s) return true;
  const [W, H] = SIZE[d.format];
  const wide = d.format === "wide", tall = d.format === "story";
  const own = d.style ?? PLAIN, t0 = theme(d.tone, brand, own);
  const time = v.t ?? Infinity;
  const along = v.t === undefined ? -1 : Math.min(1, v.t / (v.of ?? s.seconds));
  const last = index === d.scenes.length - 1;
  const serif = own.letters === "auto" ? d.look === "arch" || d.look === "festive" : own.letters === "classic";
  const pen: Pen = { ctx, language: d.language, serif };
  const area = safe(d.format);
  const pic = (s.clip && assets.photos.get(s.clip.media)) || (s.photo && assets.photos.get(photoKey(s.photo))) || null;
  const base = wide ? 0.7 : 1;

  ctx.save();
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.beginPath();
  ctx.rect(0, 0, W, H);
  ctx.clip();

  const photo = (box: Box, see = box, path?: () => void, th = t0) => {
    ctx.save();
    ctx.beginPath();
    if (path) path();
    else ctx.rect(box.x, box.y, box.w, box.h);
    ctx.clip();
    if (pic) cover(ctx, pic, box, s, see, along);
    else sketch(ctx, box, th);
    ctx.restore();
  };

  /** The usual order of the words. */
  const items = (t: Theme, size: { head: number; sub?: number; bar?: boolean; ink?: string }): Item[] => {
    const h = size.head * base * own.headline_size, sub = (size.sub ?? 38) * (wide ? 0.68 : 1), out: Item[] = [];
    if (s.kicker) out.push({ kind: "text", text: s.kicker, size: (wide ? 22 : 31), weight: 700, color: t.accent, lead: 1.35, gap: 14, spaced: true });
    else if (size.bar) out.push({ kind: "bar", color: t.accent, gap: 26 });
    if (s.headline) out.push({ kind: "text", text: s.headline, size: h, weight: serif ? 700 : 800, serif, color: size.ink ?? t.ink, lead: 1.14, gap: s.sub ? 20 : 30, main: true });
    if (s.sub) out.push({ kind: "text", text: s.sub, size: sub, weight: 500, color: t.soft, lead: 1.4, gap: 28 });
    if (s.big) out.push({ kind: "badge", big: s.big, small: s.small, size: 128 * base, color: t.accent, ink: t.ink, gap: 26 });
    if (s.points.length) out.push({ kind: "points", list: s.points, size: sub * 0.98, color: t.ink, mark: t.accent, gap: 28 });
    if (s.button) out.push({ kind: "button", text: s.button, size: (wide ? 25 : 35), bg: t.accent, ink: t.onAccent, gap: 0 });
    return out;
  };

  /** Name and contacts. Gives back its height. */
  const footSize = wide ? 21 : 29;
  const contacts = [d.show.phone && brand.phone, d.show.website && brand.website.replace(/^https?:\/\/(www\.)?|\/$/g, "")].filter(Boolean).join("   ·   ");
  const rera = d.show.rera && brand.rera ? `RERA: ${brand.rera}` : "";
  const full = last || d.kind === "image";
  const footLines = full ? [contacts, rera].filter(Boolean) : [];
  const footH = footLines.length ? footSize * (footLines.length * 1.5 + 0.9) : 0;
  const foot = (t: Theme, box: Box, align: Align = "left") => {
    if (!footLines.length) return;
    const y = box.y + box.h - footH;
    ctx.fillStyle = fade(t.ink, 0.28);
    ctx.fillRect(box.x, y, box.w, 2);
    footLines.forEach((l, i) => {
      let size = i ? footSize * 0.8 : footSize;
      do font(pen, size, i ? 500 : 700); while (ctx.measureText(l).width > box.w && (size -= 1) > 12);
      ctx.fillStyle = i ? t.soft : t.ink;
      const w = ctx.measureText(l).width;
      ctx.fillText(l, align === "center" ? box.x + (box.w - w) / 2 : box.x, y + footSize * (1.55 + i * 1.4));
    });
  };

  /** Logo, or the name in letters. `chip`: on a photo, with a ground of its own. */
  const nameH = wide ? 48 : 74;
  const name = (t: Theme, x: number, y: number, align: Align | "right" = "left", chip = false) => {
    const L = assets.logo;
    ctx.save();
    if (L) {
      const [lw, lh] = natural(L), h = nameH - 12, ground = logoGround(L), w = Math.min((lw / lh) * h, W * 0.36), hh = (w / lw) * lh;
      const pad = ground ? 10 : 0, x0 = align === "center" ? x - w / 2 : align === "right" ? x - w : x;
      if (ground) ctx.fillStyle = ground;
      ctx.beginPath();
      const x1 = x0 + (align === "left" ? pad : 0), y1 = y + 6 + (h - hh) / 2;
      ctx.roundRect(x1 - pad, y1 - pad, w + pad * 2, hh + pad * 2, ground ? 12 : 6);
      if (ground) ctx.fill();
      ctx.clip();
      ctx.drawImage(L, x1, y1, w, hh);
    } else if (brand.company) {
      let size = wide ? 26 : 34;
      do font({ ...pen, language: LATIN.test(brand.company) ? "English" : d.language }, size, 800); while (ctx.measureText(brand.company).width > W * 0.6 && (size -= 1) > 14);
      const w = ctx.measureText(brand.company).width, x0 = align === "center" ? x - w / 2 : align === "right" ? x - w : x;
      if (chip) { ctx.shadowColor = "rgba(0,0,0,.55)"; ctx.shadowBlur = 18; }
      ctx.fillStyle = t.ink;
      ctx.fillText(brand.company, x0, y + nameH / 2 + size * 0.34);
    }
    ctx.restore();
  };

  let ok = true;
  const words = (list: Item[], box: Box, align: Align, stick: "top" | "middle" | "bottom") => {
    const r = fit(pen, list, box.w, box.h);
    ok &&= r.ok;
    put(pen, r, box, align, stick, time);
    return r;
  };

  const free = freeOf(d, s);
  if (free) ok = drawArt(ctx as CanvasRenderingContext2D, { design: d, index, layers: free, assets, brand, t: v.t, of: v.of } satisfies ArtView, report);
  else switch (d.look) {
    case "horizon": {
      const t = night(t0);
      const all: Box = { x: 0, y: 0, w: W, h: H };
      photo(all, { x: 0, y: 0, w: wide ? W * 1.35 : W, h: wide ? H : H * (tall ? 0.62 : 0.6) }, undefined, t);
      const box: Box = { x: area.x, y: area.y + (wide ? nameH + 16 : area.h * 0.34), w: wide ? area.w * 0.62 : area.w, h: 0 };
      box.h = area.y + area.h - footH - 26 - box.y;
      const r = fit(pen, items(t, { head: 92, bar: true }), box.w, box.h);
      ok &&= r.ok;
      const start = box.y + box.h - r.h;
      const deep = mix(t.bg, "#000000", 0.35);
      const g = wide ? ctx.createLinearGradient(0, 0, W * 0.86, 0) : ctx.createLinearGradient(0, start - H * 0.2, 0, H);
      const span = H - start + H * 0.2;
      if (wide) { g.addColorStop(0, fade(deep, 0.94)); g.addColorStop(0.55, fade(deep, 0.72)); g.addColorStop(1, fade(deep, 0)); }
      else { g.addColorStop(0, fade(deep, 0)); g.addColorStop(Math.min(0.6, (H * 0.2) / span + 0.05), fade(deep, 0.74)); g.addColorStop(1, fade(deep, 0.96)); }
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      const top = ctx.createLinearGradient(0, 0, 0, area.y + nameH * 2.2);
      top.addColorStop(0, "rgba(0,0,0,.5)");
      top.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = top;
      ctx.fillRect(0, 0, W, area.y + nameH * 2.2);
      name(t, area.x, area.y, "left", true);
      put(pen, r, box, "left", "bottom", time);
      foot(t, area);
      break;
    }
    case "panel": {
      const t = t0;
      ctx.fillStyle = t.bg;
      ctx.fillRect(0, 0, W, H);
      if (wide) {
        const x = W * 0.56;
        photo({ x: x - 60, y: 0, w: W - x + 60, h: H }, undefined, () => { ctx.moveTo(x + 40, 0); ctx.lineTo(W, 0); ctx.lineTo(W, H); ctx.lineTo(x - 40, H); ctx.closePath(); });
        ctx.strokeStyle = t.accent;
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.moveTo(x + 40, -5);
        ctx.lineTo(x - 40, H + 5);
        ctx.stroke();
        name(t, area.x, area.y);
        words(items(t, { head: 82 }), { x: area.x, y: area.y + nameH + 14, w: x - 60 - area.x, h: area.h - nameH - footH - 34 }, "left", "middle");
        foot(t, { ...area, w: x - 74 - area.x });
      } else {
        const wantW = area.w, room = area.y + area.h - footH - 24;
        const r = fit(pen, items(t, { head: 82 }), wantW, area.h * 0.62 - footH);
        ok &&= r.ok;
        // the photo takes what the words leave
        const y = Math.max(H * 0.34, room - r.h - 70);
        photo({ x: 0, y: 0, w: W, h: y + 60 }, undefined, () => { ctx.moveTo(0, 0); ctx.lineTo(W, 0); ctx.lineTo(W, y - 34); ctx.lineTo(0, y + 34); ctx.closePath(); });
        ctx.strokeStyle = t.accent;
        ctx.lineWidth = 12;
        ctx.beginPath();
        ctx.moveTo(-10, y + 34);
        ctx.lineTo(W + 10, y - 34);
        ctx.stroke();
        const g = ctx.createLinearGradient(0, 0, 0, area.y + nameH * 2);
        g.addColorStop(0, "rgba(0,0,0,.5)");
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, area.y + nameH * 2);
        name(night(t), area.x, area.y, "left", true);
        put(pen, r, { x: area.x, y: y + 58, w: wantW, h: room - y - 58 }, "left", "middle", time);
        foot(t, area);
      }
      break;
    }
    case "arch": {
      const t = t0;
      ctx.fillStyle = t.bg;
      ctx.fillRect(0, 0, W, H);
      const half = wide ? { x: W * 0.5, w: W * 0.5 - area.x } : { x: area.x, w: area.w };
      const textTop = area.y + nameH + 20;
      const list = items(t, { head: 78, sub: 35 });
      const maxText = wide ? area.h - nameH - footH - 40 : area.h * 0.5 - footH;
      const r = fit(pen, list, half.w, maxText);
      ok &&= r.ok;
      const bottom = area.y + area.h - footH - (footH ? 26 : 0);
      const a: Box = wide ? { x: area.x + 10, y: area.y + 6, w: W * 0.36, h: area.h - 12 } : { x: 0, y: textTop, w: Math.min(W * (tall ? 0.76 : 0.62), W - 2 * area.x), h: bottom - r.h - 46 - textTop };
      if (!wide) { a.w = Math.min(a.w, a.h * 1.35); a.x = (W - a.w) / 2; }
      const arch = (b: Box) => () => { const q = Math.min(b.w / 2, b.h); ctx.moveTo(b.x, b.y + b.h); ctx.lineTo(b.x, b.y + q); ctx.arc(b.x + b.w / 2, b.y + q, b.w / 2, Math.PI, 0); ctx.lineTo(b.x + b.w, b.y + b.h); ctx.closePath(); };
      photo(a, undefined, arch(a));
      ctx.strokeStyle = t.accent;
      ctx.lineWidth = 3;
      ctx.beginPath();
      arch({ x: a.x - 18, y: a.y - 18, w: a.w + 36, h: a.h + 18 })();
      ctx.stroke();
      name(t, wide ? half.x + half.w / 2 : W / 2, area.y - (wide ? 0 : 14), "center");
      put(pen, r, wide ? { x: half.x, y: area.y + nameH + 14, w: half.w, h: maxText } : { x: half.x, y: bottom - r.h, w: half.w, h: r.h }, "center", "middle", time);
      foot(t, wide ? { ...area, ...half } : area, "center");
      break;
    }
    case "offer": {
      const t = t0;
      const g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, mix(t.bg, WHITE, t.dark ? 0.08 : 0.25));
      g.addColorStop(1, mix(t.bg, "#000000", t.dark ? 0.22 : 0.05));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      const col = wide ? area.w * 0.54 : area.w;
      // the number leads, then the words
      const list = items(t, { head: s.big ? 66 : 84 }).sort((a, b) => (a.kind === "badge" ? 0 : 1) - (b.kind === "badge" ? 0 : 1)).map((i) => (i.kind === "badge" ? { ...i, size: (tall ? 220 : 190) * base, gap: 18 } : i));
      const head = area.y + nameH + 26, room = area.y + area.h - footH - 26 - head;
      const r = fit(pen, list, col, wide ? room : room * (tall ? 0.66 : 0.68));
      ok &&= r.ok;
      if (wide) {
        const x = area.x + col + 40, b: Box = { x, y: area.y, w: W - x - area.x + 10, h: area.h };
        photo(b, undefined, () => ctx.roundRect(b.x, b.y, b.w, b.h, 28));
        put(pen, r, { x: area.x, y: head, w: col, h: room }, "left", "middle", time);
      } else {
        const y = head + r.h + 44, b: Box = { x: area.x, y, w: area.w, h: head + room - y - 6 };
        photo(b, undefined, () => ctx.roundRect(b.x, b.y, b.w, b.h, 36));
        put(pen, r, { x: area.x, y: head, w: col, h: r.h }, "left", "top", time);
      }
      name(t, area.x, area.y);
      foot(t, wide ? { ...area, w: col } : area);
      break;
    }
    case "festive": {
      const t = t0.dark || own.ground ? t0 : theme("maroon", brand);
      const g = ctx.createRadialGradient(W / 2, H * 0.42, 60, W / 2, H * 0.42, Math.max(W, H) * 0.75);
      g.addColorStop(0, mix(t.bg, WHITE, 0.12));
      g.addColorStop(1, mix(t.bg, "#000000", 0.4));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      rosette(ctx, W / 2, H * 0.44, Math.max(W, H) * 0.52, fade(t.accent, 0.1));
      const m = wide ? 20 : 30;
      ctx.strokeStyle = t.accent;
      for (const [o, w] of [[0, 5], [12, 1.5]]) { ctx.lineWidth = w; ctx.beginPath(); notched({ x: m + o, y: m + o, w: W - 2 * (m + o), h: H - 2 * (m + o) }, wide ? 26 : 44)(ctx); ctx.stroke(); }
      garland(ctx, W, m + 12, wide ? 34 : tall ? 80 : 56, v.t === undefined ? 0 : time);
      const topY = Math.max(area.y, m + (wide ? 66 : tall ? 170 : 112));
      const half = wide ? { x: W * 0.5, w: W * 0.5 - area.x - 10 } : { x: area.x, w: area.w };
      const bottom = area.y + area.h - footH - 22 - (wide || tall ? 0 : 8);
      const r = fit(pen, items(t, { head: 80, sub: 35 }), half.w, wide ? bottom - topY - nameH - 8 : (bottom - topY) * 0.52);
      ok &&= r.ok;
      const cusp = (b: Box) => () => {
        // the pointed, scalloped arch of a palace window
        const q = Math.min(b.w * 0.42, b.h * 0.6), n = 4;
        ctx.moveTo(b.x, b.y + b.h);
        ctx.lineTo(b.x, b.y + q);
        for (let i = 0; i < n * 2; i++) {
          const at = (j: number) => { const u = j / n; return u <= 1 ? [b.x + (b.w / 2) * u ** 1.25, b.y + q * (1 - u ** 0.8)] : [b.x + b.w - (b.w / 2) * (2 - u) ** 1.25, b.y + q * (1 - (2 - u) ** 0.8)]; };
          const [x1, y1] = at(i), [x2, y2] = at(i + 1);
          ctx.quadraticCurveTo((x1 + x2) / 2 + (i < n ? -1 : 1) * b.w * 0.045, (y1 + y2) / 2 - q * 0.1, x2, y2);
        }
        ctx.lineTo(b.x + b.w, b.y + b.h);
        ctx.closePath();
      };
      const b: Box = wide ? { x: area.x + 26, y: topY, w: W * 0.36, h: H - m - 40 - topY } : { x: 0, y: topY + nameH + 14, w: 0, h: bottom - r.h - 34 - (topY + nameH + 14) };
      if (!wide) { b.w = Math.min(W * 0.72, b.h * 1.3); b.x = (W - b.w) / 2; }
      photo(b, undefined, cusp(b), t);
      ctx.strokeStyle = t.accent;
      ctx.lineWidth = wide ? 4 : 6;
      ctx.beginPath();
      cusp(b)();
      ctx.stroke();
      name(t, wide ? half.x + half.w / 2 : W / 2, topY - (wide ? 6 : 8), "center");
      put(pen, r, wide ? { x: half.x, y: topY + nameH + 6, w: half.w, h: bottom - topY - nameH - 6 } : { x: half.x, y: bottom - r.h, w: half.w, h: r.h }, "center", "middle", time);
      foot(t, wide ? { ...area, ...half } : { ...area, h: area.h - (tall ? 0 : 8) }, "center");
      break;
    }
    case "blueprint": {
      const t = t0.dark || own.ground ? t0 : { ...night(t0), bg: "#12304a", accent: contrast(t0.accent, "#12304a") >= 3 ? t0.accent : "#f2b33d" };
      ctx.fillStyle = mix(t.bg, "#000000", 0.18);
      ctx.fillRect(0, 0, W, H);
      const u = wide ? 30 : 45;
      for (const [step, a] of [[u, 0.05], [u * 4, 0.12]]) {
        ctx.strokeStyle = fade(t.ink, a);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (let x = step / 2; x < W; x += step) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
        for (let y = step / 2; y < H; y += step) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
        ctx.stroke();
      }
      const col = wide ? area.w * 0.5 : area.w, head = area.y + nameH + 24, room = area.y + area.h - footH - 26 - head;
      const r = fit(pen, items(t, { head: 78, bar: true }), col, wide ? room : room * 0.64);
      ok &&= r.ok;
      const b: Box = wide ? { x: area.x + col + 50, y: area.y + 26, w: area.w - col - 50, h: area.h - 60 } : { x: area.x + 30, y: head + 6, w: area.w - 30, h: room - r.h - 74 };
      photo(b, undefined, undefined, t);
      // measured like a drawing
      const grow = ease((time - 0.1) / 1.1);
      ctx.strokeStyle = t.accent;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.rect(b.x, b.y, b.w, b.h);
      const ly = b.y + b.h + 24, lx = b.x - 24, tick = 9;
      ctx.moveTo(b.x, ly); ctx.lineTo(b.x + b.w * grow, ly);
      ctx.moveTo(lx, b.y + b.h); ctx.lineTo(lx, b.y + b.h * (1 - grow));
      for (const x of [b.x, b.x + b.w * grow]) { ctx.moveTo(x - tick, ly + tick); ctx.lineTo(x + tick, ly - tick); }
      for (const y of [b.y + b.h, b.y + b.h * (1 - grow)]) { ctx.moveTo(lx - tick, y + tick); ctx.lineTo(lx + tick, y - tick); }
      ctx.stroke();
      name(t, area.x, area.y);
      put(pen, r, { x: area.x, y: wide ? head : head + room - r.h, w: col, h: wide ? room : r.h }, "left", "middle", time);
      foot(t, wide ? { ...area, w: col } : area);
      break;
    }
    case "card": {
      const paper: Theme = t0.dark ? { bg: "#ffffff", ink: INK, soft: "#4c5157", accent: contrast(t0.bg, WHITE) >= 3 ? t0.bg : t0.accent, onAccent: readable(contrast(t0.bg, WHITE) >= 3 ? t0.bg : t0.accent), dark: false } : t0;
      const pad = wide ? 34 : 52, cw = wide ? W * 0.54 : W - 2 * (area.x - 24), inner = cw - 2 * pad;
      const top = area.y + nameH + 30, bottom = area.y + area.h + (tall ? 0 : 20);
      const r = fit(pen, items(paper, { head: 74 }), inner, (wide ? bottom - area.y : (bottom - top) * (tall ? 0.7 : 0.74)) - 2 * pad - footH - (footH ? 14 : 0));
      ok &&= r.ok;
      const ch = r.h + 2 * pad + (footH ? footH + 14 : 0), c: Box = { x: wide ? area.x - 14 : area.x - 24, y: wide ? (H - ch) / 2 : bottom - ch, w: cw, h: ch };
      const all: Box = { x: 0, y: 0, w: W, h: H };
      photo(all, wide ? { x: c.x + cw, y: 0, w: W - c.x - cw, h: H } : { x: 0, y: 0, w: W, h: c.y }, undefined, t0);
      const g = ctx.createLinearGradient(0, 0, 0, area.y + nameH * 2);
      g.addColorStop(0, "rgba(0,0,0,.5)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, area.y + nameH * 2);
      const up = (1 - ease(time / 0.7)) * 70;
      ctx.save();
      ctx.translate(0, up);
      ctx.globalAlpha *= ease(time / 0.5);
      ctx.save();
      ctx.shadowColor = "rgba(0,0,0,.35)";
      ctx.shadowBlur = 50;
      ctx.shadowOffsetY = 16;
      ctx.fillStyle = paper.bg;
      ctx.beginPath();
      ctx.roundRect(c.x, c.y, c.w, c.h, 34);
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = t0.accent;
      ctx.beginPath();
      ctx.roundRect(c.x, c.y + pad, 10, Math.min(120, ch - 2 * pad), [0, 6, 6, 0]);
      ctx.fill();
      const box: Box = { x: c.x + pad, y: c.y + pad, w: inner, h: r.h };
      put(pen, r, box, "left", "top", time - 0.2);
      foot(paper, { x: box.x, y: c.y, w: inner, h: ch - pad * 0.72 });
      ctx.restore();
      if (wide) name(night(t0), W - area.x, area.y, "right", true);
      else name(night(t0), area.x, area.y, "left", true);
      break;
    }
    case "bold": {
      const t = t0;
      ctx.fillStyle = t.bg;
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = fade(t.accent, 0.16);
      ctx.beginPath();
      ctx.arc(W * 0.94, H * 0.1, Math.min(W, H) * 0.42, 0, 7);
      ctx.fill();
      const head = area.y + nameH + 30, room = area.y + area.h - footH - 26 - head;
      const col = wide ? area.w * 0.64 : area.w;
      const r = fit(pen, items(t, { head: tall ? 168 : 146, sub: 42 }), col, wide ? room : room * 0.66);
      ok &&= r.ok;
      if (wide) {
        const x = area.x + col + 44, b: Box = { x, y: area.y + 40, w: W - x + 40, h: area.h - 40 };
        photo(b, undefined, () => ctx.roundRect(b.x, b.y, b.w, b.h, b.w * 0.3));
        put(pen, r, { x: area.x, y: head, w: col, h: room }, "left", "middle", time);
      } else {
        put(pen, r, { x: area.x, y: head, w: col, h: r.h }, "left", "top", time);
        const y = head + r.h + 46, b: Box = { x: area.x, y, w: W - area.x + 40, h: head + room - y };
        photo(b, { ...b, w: b.w - 40 }, () => ctx.roundRect(b.x, b.y, b.w, b.h, Math.min(b.h / 2, 160)));
      }
      name(t, area.x, area.y);
      foot(t, wide ? { ...area, w: col } : area);
      break;
    }
  }

  s.drawings?.forEach((o, i) => ornament(ctx, o, W, H, ease((time - 0.4 - i * 0.15) / 0.7)));

  if (d.kind === "carousel" && d.scenes.length > 1) {
    // where we are, and that there is more
    const n = d.scenes.length, r = wide ? 5 : 7, gap = r * 3.4, y = tall ? H - 290 : H - (wide ? 20 : 30);
    for (let i = 0; i < n; i++) {
      const x = W / 2 + (i - (n - 1) / 2) * gap;
      ctx.fillStyle = "rgba(0,0,0,.35)";
      ctx.beginPath();
      ctx.arc(x, y, r + 2, 0, 7);
      ctx.fill();
      ctx.fillStyle = i === index ? "#fff" : "rgba(255,255,255,.5)";
      ctx.beginPath();
      ctx.arc(x, y, r, 0, 7);
      ctx.fill();
    }
  }
  const mark = aiMark(d, s);
  if (mark) {
    const size = wide ? 18 : 25;
    font({ ...pen, language: "English" }, size, 600);
    const w = ctx.measureText(mark).width + size * 1.2, h = size * 1.7, x = W - w - (wide ? 16 : 24), y = tall ? 150 : wide ? 12 : 16;
    ctx.fillStyle = "rgba(0,0,0,.62)";
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, h / 2);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.fillText(mark, x + size * 0.6, y + h / 2 + size * 0.34);
  }
  ctx.restore();
  return ok;
}

// ── ornaments ──

const paths = new Map<string, Path2D>();
function ornament(ctx: Ctx, o: Drawing, W: number, H: number, s: number) {
  if (s <= 0) return;
  const k = ((o.size * W) / 100) * (0.8 + 0.2 * s);
  ctx.save();
  ctx.globalAlpha *= s;
  ctx.translate(o.x * W, o.y * H);
  ctx.rotate((o.angle * Math.PI) / 180);
  ctx.scale(k, k);
  ctx.translate(-50, -50);
  ctx.lineCap = ctx.lineJoin = "round";
  for (const p of o.shapes) {
    let path = paths.get(p.path);
    if (!path) paths.set(p.path, (path = new Path2D(p.path)));
    if (p.fill) { ctx.fillStyle = p.fill; ctx.fill(path); }
    if (p.line) { ctx.strokeStyle = p.line; ctx.lineWidth = p.width || 1; ctx.stroke(path); }
  }
  ctx.restore();
}

const notched = (b: Box, q: number) => (ctx: Ctx) => {
  ctx.moveTo(b.x + q, b.y);
  ctx.lineTo(b.x + b.w - q, b.y);
  ctx.arc(b.x + b.w, b.y, q, Math.PI, Math.PI / 2, true);
  ctx.lineTo(b.x + b.w, b.y + b.h - q);
  ctx.arc(b.x + b.w, b.y + b.h, q, -Math.PI / 2, Math.PI, true);
  ctx.lineTo(b.x + q, b.y + b.h);
  ctx.arc(b.x, b.y + b.h, q, 0, -Math.PI / 2, true);
  ctx.lineTo(b.x, b.y + q);
  ctx.arc(b.x, b.y, q, Math.PI / 2, 0, true);
  ctx.closePath();
};

function rosette(ctx: Ctx, x: number, y: number, r: number, color: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  for (const [n, a, b] of [[16, 0.22, 0.5], [24, 0.5, 0.78], [32, 0.78, 1]]) {
    for (let i = 0; i < n; i++) {
      ctx.rotate((Math.PI * 2) / n);
      const w = ((Math.PI * 2 * a) / n) * r * 0.62;
      ctx.beginPath();
      ctx.moveTo(0, -a * r);
      ctx.bezierCurveTo(w * 1.5, -(a + (b - a) * 0.35) * r, w, -(a + (b - a) * 0.8) * r, 0, -b * r);
      ctx.bezierCurveTo(-w, -(a + (b - a) * 0.8) * r, -w * 1.5, -(a + (b - a) * 0.35) * r, 0, -a * r);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(0, 0, a * r, 0, 7);
    ctx.stroke();
  }
  ctx.restore();
}

/** Marigolds on strings with mango leaves between them. */
export function garland(ctx: Ctx, W: number, y: number, sag: number, t: number) {
  const n = W > 1100 ? 6 : 5, step = W / n, r = sag * 0.19;
  const flower = (x: number, cy: number, q: number, c: [string, string]) => {
    ctx.fillStyle = c[0];
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * q * 0.66, cy + Math.sin(a) * q * 0.66, q * 0.42, 0, 7);
      ctx.fill();
    }
    ctx.fillStyle = c[1];
    ctx.beginPath();
    ctx.arc(x, cy, q * 0.55, 0, 7);
    ctx.fill();
  };
  const orange: [string, string] = ["#f08a1c", "#d86a10"], yellow: [string, string] = ["#fbc02d", "#eda417"];
  for (let i = 0; i <= n; i++) {
    const x = i * step, sway = t ? Math.sin(t * 1.4 + i) * 0.05 : 0;
    for (const a of [-0.42, 0, 0.42]) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(a + sway);
      ctx.fillStyle = a ? "#2f7d3b" : "#3d9447";
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(r * 1.1, sag * 0.6, 0, sag * 1.35);
      ctx.quadraticCurveTo(-r * 1.1, sag * 0.6, 0, 0);
      ctx.fill();
      ctx.restore();
    }
  }
  for (let i = 0; i < n; i++) {
    const m = Math.max(5, Math.round(step / (r * 1.7)));
    for (let j = 0; j <= m; j++) {
      const u = j / m, x = (i + u) * step;
      flower(x, y + sag * 4 * u * (1 - u) * (1 + (t ? Math.sin(t * 1.4 + i) * 0.04 : 0)), r, j % 2 ? yellow : orange);
    }
  }
  for (let i = 0; i <= n; i++) flower(i * step, y, r * 1.5, orange);
}
