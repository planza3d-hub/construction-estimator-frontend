// The pen for approval drawings. A view is drawn once in real metres; paper,
// PDF and CAD read the same lines, so a wall of 3.60 m measures 3.60 m in
// every file. Text and line widths are in millimetres on paper.
import type { P2, Ring, Shape } from "./types";

export type Layer = "A-WALL" | "A-DOOR" | "A-WINDOW" | "A-STAIR" | "A-COLUMN" | "A-FIXTURE" | "A-ROOM" | "A-DIM" | "A-TEXT" | "A-SECTION" | "A-BEYOND" | "A-SLAB" | "A-GROUND" | "P-PLOT" | "P-ROAD" | "P-ROAD-NEW" | "P-LINE" | "P-PROPOSED" | "P-DRAIN" | "P-WATER" | "P-SITE" | "P-TABLE" | "P-FILL";

/** CAD colour and ink on paper. Site colours follow Table 2.2 of the Model Building Bye-Laws. */
export const LAYERS: Record<Layer, { aci: number; ink: string }> = {
  "A-WALL": { aci: 7, ink: "#15191d" },
  "A-DOOR": { aci: 4, ink: "#23485f" },
  "A-WINDOW": { aci: 5, ink: "#23485f" },
  "A-STAIR": { aci: 3, ink: "#3d454c" },
  "A-COLUMN": { aci: 7, ink: "#15191d" },
  "A-FIXTURE": { aci: 8, ink: "#6d757c" },
  "A-ROOM": { aci: 7, ink: "#15191d" },
  "A-DIM": { aci: 8, ink: "#4d555c" },
  "A-TEXT": { aci: 7, ink: "#15191d" },
  "A-SECTION": { aci: 1, ink: "#a3271c" },
  "A-BEYOND": { aci: 9, ink: "#7c848b" },
  "A-SLAB": { aci: 7, ink: "#15191d" },
  "A-GROUND": { aci: 34, ink: "#5a4a3a" },
  "P-PLOT": { aci: 7, ink: "#000000" },
  "P-ROAD": { aci: 3, ink: "#1d8a45" },
  "P-ROAD-NEW": { aci: 3, ink: "#1d8a45" },
  "P-LINE": { aci: 7, ink: "#000000" },
  "P-PROPOSED": { aci: 1, ink: "#c62f22" },
  "P-DRAIN": { aci: 1, ink: "#d23b2d" },
  "P-WATER": { aci: 7, ink: "#15191d" },
  "P-SITE": { aci: 8, ink: "#4d555c" },
  "P-TABLE": { aci: 7, ink: "#15191d" },
  "P-FILL": { aci: 9, ink: "#cfd3d6" },
};

export type At = "start" | "middle" | "end";
export type Prim =
  | { k: "path"; rings: Ring[]; closed: boolean; w: number; layer: Layer; dash?: string; fill?: string; ink?: string }
  | { k: "circle"; x: number; y: number; r: number; w: number; layer: Layer; dash?: string; fill?: string; ink?: string }
  /** rot: degrees anticlockwise as read on paper. */
  | { k: "text"; x: number; y: number; s: string; size: number; at: At; bold?: boolean; rot?: number; layer: Layer; ink?: string; halo?: boolean };

export interface Style {
  w?: number;
  dash?: string;
  fill?: string;
  ink?: string;
  closed?: boolean;
}
export interface TextStyle {
  size?: number;
  at?: At;
  bold?: boolean;
  rot?: number;
  layer?: Layer;
  ink?: string;
  halo?: boolean;
}

/** Letters of Arial are about this wide for their size. */
export const textWidth = (s: string, size: number, bold = false) => {
  let n = 0;
  for (const c of s) n += /[ilj.,:;'|!]/.test(c) ? 0.28 : /[A-ZMW@%]/.test(c) ? 0.69 : /[mw]/.test(c) ? 0.8 : /[\s()/\-ftr]/.test(c) ? 0.34 : 0.55;
  return n * size * (bold ? 1.06 : 1);
};

export class Pen {
  prims: Prim[] = [];
  /** `mm`: paper millimetres for one unit of the drawing. `up`: y grows upwards. */
  constructor(
    readonly mm: number,
    readonly up = true,
  ) {}
  /** Millimetres on paper in units of the drawing. */
  u(mm: number) {
    return mm / this.mm;
  }
  path(layer: Layer, rings: Ring[], o: Style = {}) {
    if (rings.some((r) => r.length > 1)) this.prims.push({ k: "path", rings, closed: o.closed ?? true, w: o.w ?? 0.18, layer, dash: o.dash, fill: o.fill, ink: o.ink });
  }
  shapes(layer: Layer, s: Shape[], o: Style = {}) {
    s.forEach((q) => this.path(layer, q, o));
  }
  line(layer: Layer, a: P2, b: P2, o: Style = {}) {
    this.path(layer, [[a, b]], { ...o, closed: false });
  }
  rect(layer: Layer, x: number, y: number, w: number, h: number, o: Style = {}) {
    this.path(layer, [[[x, y], [x + w, y], [x + w, y + h], [x, y + h]]], o);
  }
  circle(layer: Layer, x: number, y: number, r: number, o: Style = {}) {
    this.prims.push({ k: "circle", x, y, r, w: o.w ?? 0.18, layer, dash: o.dash, fill: o.fill, ink: o.ink });
  }
  text(x: number, y: number, s: string, o: TextStyle = {}) {
    if (s) this.prims.push({ k: "text", x, y, s, size: o.size ?? 2.5, at: o.at ?? "start", bold: o.bold, rot: o.rot, layer: o.layer ?? "A-TEXT", ink: o.ink, halo: o.halo ?? true });
  }
  /** Text with its middle on the point, over several lines. */
  block(x: number, y: number, lines: { s: string; size: number; bold?: boolean; ink?: string }[], o: { rot?: number; layer?: Layer; halo?: boolean } = {}) {
    const H = lines.reduce((s, l) => s + l.size * 1.35, 0);
    let y0 = -H / 2;
    const a = ((o.rot ?? 0) * Math.PI) / 180;
    const dir = this.up ? -1 : 1;
    for (const l of lines) {
      const down = this.u(y0 + l.size * 1.02);
      y0 += l.size * 1.35;
      this.text(x + (this.up ? Math.sin(a) * down : Math.sin(a) * down), y + dir * Math.cos(a) * down, l.s, { size: l.size, bold: l.bold, ink: l.ink, at: "middle", rot: o.rot, layer: o.layer, halo: o.halo ?? true });
    }
  }
  /**
   * A dimension from a to b, drawn `off` paper millimetres to the left of the
   * direction a→b. The figure is the real distance, unless given.
   */
  dim(a: P2, b: P2, off: number, o: { size?: number; s?: string; ext?: number; ink?: string; layer?: Layer; halo?: boolean } = {}) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < 1e-6) return;
    const layer = o.layer ?? "A-DIM";
    const d: P2 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
    const n: P2 = this.up ? [-d[1], d[0]] : [d[1], -d[0]];
    const at = (p: P2, k: number): P2 => [p[0] + n[0] * this.u(k), p[1] + n[1] * this.u(k)];
    const s0 = off >= 0 ? 1 : -1;
    const [p, q] = [at(a, off), at(b, off)];
    const st = { w: 0.13, ink: o.ink };
    this.line(layer, p, q, st);
    const ext = o.ext ?? Math.abs(off) - 1;
    if (ext > 0.4) for (const [e, f] of [[a, p], [b, q]] as const) this.line(layer, [f[0] - n[0] * s0 * this.u(ext), f[1] - n[1] * s0 * this.u(ext)], [f[0] + n[0] * s0 * this.u(0.8), f[1] + n[1] * s0 * this.u(0.8)], st), void e;
    // slashes at 45° to the line
    for (const e of [p, q]) {
      const k = this.u(0.75);
      const t: P2 = [(d[0] + n[0]) * k, (d[1] + n[1]) * k];
      this.line(layer, [e[0] - t[0], e[1] - t[1]], [e[0] + t[0], e[1] + t[1]], { w: 0.28, ink: o.ink });
    }
    const s = o.s ?? L.toFixed(2);
    // read from below or from the right
    let rot = (Math.atan2(this.up ? d[1] : -d[1], d[0]) * 180) / Math.PI;
    let side = 1;
    if (rot > 90.01 || rot <= -89.99) (rot += rot > 0 ? -180 : 180), (side = -1);
    let size = o.size ?? 2;
    const room = L * this.mm;
    const wide = textWidth(s, size);
    let gap = 0.7;
    // too narrow for the figure: smaller, then outside the line
    if (wide > room - 0.6) size = Math.max(1.35, (size * (room - 0.6)) / wide);
    if (textWidth(s, size) > room + 0.3) gap = 1.6;
    const k = off + side * gap + (side < 0 ? -size * 0 : 0);
    const m: P2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const base = at(m, k);
    this.text(base[0], base[1], s, { size, at: "middle", rot, layer, ink: o.ink ?? "#15191d", halo: o.halo ?? true });
  }
  /** Points on one line, one figure for each gap. `off` as in `dim`. */
  chain(pts: P2[], off: number, o: { size?: number; ext?: number } = {}) {
    for (let i = 0; i + 1 < pts.length; i++) this.dim(pts[i], pts[i + 1], off, o);
  }
  /** Words over several lines, y downwards (tables only). Answers the height used. */
  words(x: number, y: number, s: string, width: number, size = 2.4, o: { bold?: boolean; ink?: string; gap?: number } = {}): number {
    const step = size * (o.gap ?? 1.4);
    const lines = wrap(s, width, size, o.bold);
    lines.forEach((l, i) => this.text(x, y + size + i * step, l, { size, bold: o.bold, ink: o.ink, layer: "P-TABLE" }));
    return lines.length * step;
  }
  /** A table in millimetres. Answers its height. */
  table(x: number, y: number, cols: { name: string; w: number; at?: At }[], rows: (string[] & { strong?: boolean; tone?: string })[], o: { size?: number; row?: number } = {}): number {
    const size = o.size ?? 2.4;
    const h = o.row ?? size * 2.05;
    const heads = cols.map((c) => c.name.split("|"));
    const head = Math.max(...heads.map((n) => n.length)) * size * 1.25 + size * 0.9;
    const W = cols.reduce((s, c) => s + c.w, 0);
    this.rect("P-TABLE", x, y, W, head, { w: 0.3, fill: "#e9ebe8" });
    const px = (c: (typeof cols)[number], cx: number) => (c.at === "end" ? cx + c.w - 1.2 : c.at === "middle" ? cx + c.w / 2 : cx + 1.2);
    let cx = x;
    cols.forEach((c, j) => {
      heads[j].forEach((p, i) => this.text(px(c, cx), y + head / 2 + size * 0.36 + (i - (heads[j].length - 1) / 2) * size * 1.25, p, { size: Math.min(size * 0.95, ((c.w - 1.6) / Math.max(textWidth(p, 1, true), 0.1))), bold: true, at: c.at ?? "start", layer: "P-TABLE" }));
      cx += c.w;
    });
    let ry = y + head;
    for (const r of rows) {
      // long words take more lines
      const cells = cols.map((c, j) => wrap(r[j] ?? "", c.w - 2.4, size, r.strong));
      const rh = Math.max(h, Math.max(...cells.map((q) => q.length)) * size * 1.3 + size * 0.75);
      if (r.strong) this.rect("P-TABLE", x, ry, W, rh, { w: 0, fill: "#f3f4f1" });
      cx = x;
      cols.forEach((c, j) => {
        const n = cells[j].length;
        cells[j].forEach((s, i) => this.text(px(c, cx), ry + rh / 2 + size * 0.36 + (i - (n - 1) / 2) * size * 1.3, s, { size: Math.min(size, ((c.w - 1.4) / Math.max(textWidth(s, 1, r.strong), 0.1))), at: c.at ?? "start", bold: r.strong, ink: j === cols.length - 1 ? r.tone : undefined, layer: "P-TABLE" }));
        cx += c.w;
      });
      ry += rh;
      this.line("P-TABLE", [x, ry], [x + W, ry], { w: 0.12, ink: "#9ba1a5" });
    }
    cx = x;
    for (const c of cols.slice(0, -1)) {
      cx += c.w;
      this.line("P-TABLE", [cx, y], [cx, ry], { w: 0.12, ink: "#9ba1a5" });
    }
    this.rect("P-TABLE", x, y, W, ry - y, { w: 0.3 });
    return ry - y;
  }
}

export function wrap(s: string, width: number, size: number, bold = false): string[] {
  const out: string[] = [];
  for (const part of s.split("\n")) {
    let line = "";
    for (const w of part.split(/\s+/)) {
      if (line && textWidth(`${line} ${w}`, size, bold) > width) {
        out.push(line);
        line = w;
      } else line = line ? `${line} ${w}` : w;
    }
    out.push(line);
  }
  return out.length ? out : [""];
}

/** One drawing or table, ready to be put on a sheet. */
export interface View {
  id: string;
  title: string;
  /** Real size for one on paper; 1 for tables. */
  den: number;
  /** Paper millimetres for one unit. */
  mm: number;
  up: boolean;
  /** In units of the drawing. */
  box: { x0: number; y0: number; x1: number; y1: number };
  prims: Prim[];
  kind: "site" | "plan" | "elevation" | "section" | "table" | "detail";
  sub?: string;
}

/** What a picture takes up, text included. */
export function bounds(prims: Prim[], mm: number, up: boolean) {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  const add = (x: number, y: number) => {
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    y0 = Math.min(y0, y);
    y1 = Math.max(y1, y);
  };
  for (const p of prims) {
    if (p.k === "path") for (const r of p.rings) for (const q of r) add(q[0], q[1]);
    else if (p.k === "circle") add(p.x - p.r, p.y - p.r), add(p.x + p.r, p.y + p.r);
    else {
      const w = textWidth(p.s, p.size, p.bold) / mm;
      const h = (p.size * 0.75) / mm;
      const from = p.at === "start" ? 0 : p.at === "end" ? -w : -w / 2;
      const a = ((p.rot ?? 0) * Math.PI) / 180;
      for (const [u, v] of [[from, 0], [from + w, 0], [from, h], [from + w, h]]) {
        const [dx, dy] = [u * Math.cos(a) - v * Math.sin(a), u * Math.sin(a) + v * Math.cos(a)];
        add(p.x + dx, p.y + (up ? dy : -dy));
      }
    }
  }
  return { x0, y0, x1, y1 };
}

export const view = (id: string, title: string, kind: View["kind"], den: number, pen: Pen, sub?: string): View => ({ id, title, kind, den, mm: pen.mm, up: pen.up, box: bounds(pen.prims, pen.mm, pen.up), prims: pen.prims, sub });
