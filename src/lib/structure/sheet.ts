// One drawing, three outputs. Every structural sheet is drawn once with this
// pen, in millimetres on A3 paper; the screen, the PDF and the CAD file read
// the same lines, so they cannot disagree.

export type Layer = "S-FRAME" | "S-GRID" | "S-WALL" | "S-COLS" | "S-BEAM" | "S-SLAB" | "S-FNDN" | "S-STAIR" | "S-REIN" | "S-LINK" | "S-DIMS" | "S-TEXT" | "S-HATCH";
const COLOURS: Record<Layer, { aci: number; ink: string }> = {
  "S-FRAME": { aci: 7, ink: "#14181c" },
  "S-GRID": { aci: 8, ink: "#8b9198" },
  "S-WALL": { aci: 9, ink: "#c3c7cb" },
  "S-COLS": { aci: 1, ink: "#14181c" },
  "S-BEAM": { aci: 5, ink: "#14181c" },
  "S-SLAB": { aci: 3, ink: "#4a525a" },
  "S-FNDN": { aci: 30, ink: "#14181c" },
  "S-STAIR": { aci: 4, ink: "#14181c" },
  "S-REIN": { aci: 6, ink: "#c0392b" },
  "S-LINK": { aci: 150, ink: "#1f6fc4" },
  "S-DIMS": { aci: 2, ink: "#5d646b" },
  "S-TEXT": { aci: 7, ink: "#14181c" },
  "S-HATCH": { aci: 8, ink: "#e4e6e3" },
};

type Pt = [number, number];
export type Prim =
  | { k: "poly"; pts: Pt[]; closed: boolean; w: number; layer: Layer; dash?: string; fill?: string; ink?: string }
  | { k: "dot"; x: number; y: number; r: number; w: number; layer: Layer; fill?: string; ink?: string }
  | { k: "text"; x: number; y: number; s: string; size: number; at: "start" | "middle" | "end"; bold?: boolean; rot?: number; layer: Layer; ink?: string };

export interface Sheet {
  no: string;
  title: string;
  group: string;
  scale: string;
  /** Real millimetres for one on paper, when the whole sheet has one scale. */
  den: number | null;
  prims: Prim[];
}

export const PAPER = { w: 420, h: 297, m: 8, side: 62 };
/** Room for the drawing itself. */
export const AREA = { x: PAPER.m + 6, y: PAPER.m + 6, w: PAPER.w - 2 * PAPER.m - PAPER.side - 12, h: PAPER.h - 2 * PAPER.m - 12 };

interface Style {
  w?: number;
  dash?: string;
  fill?: string;
  ink?: string;
}

export class Pen {
  prims: Prim[] = [];
  line(layer: Layer, x1: number, y1: number, x2: number, y2: number, o: Style = {}) {
    this.poly(layer, [[x1, y1], [x2, y2]], { ...o, closed: false });
  }
  poly(layer: Layer, pts: Pt[], o: Style & { closed?: boolean } = {}) {
    this.prims.push({ k: "poly", pts, closed: o.closed ?? true, w: o.w ?? 0.18, layer, dash: o.dash, fill: o.fill, ink: o.ink });
  }
  rect(layer: Layer, x: number, y: number, w: number, h: number, o: Style = {}) {
    this.poly(layer, [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], o);
  }
  dot(layer: Layer, x: number, y: number, r: number, o: Style = {}) {
    this.prims.push({ k: "dot", x, y, r, w: o.w ?? 0.18, layer, fill: o.fill, ink: o.ink });
  }
  text(x: number, y: number, s: string, o: { size?: number; at?: "start" | "middle" | "end"; bold?: boolean; rot?: number; layer?: Layer; ink?: string } = {}) {
    if (s) this.prims.push({ k: "text", x, y, s, size: o.size ?? 2.2, at: o.at ?? "start", bold: o.bold, rot: o.rot, layer: o.layer ?? "S-TEXT", ink: o.ink });
  }
  /** Dimension line with slashes; along X or Y. */
  dim(x1: number, y1: number, x2: number, y2: number, s: string, size = 1.9) {
    if (Math.hypot(x2 - x1, y2 - y1) < 0.4) return;
    this.line("S-DIMS", x1, y1, x2, y2, { w: 0.13 });
    for (const [x, y] of [[x1, y1], [x2, y2]]) this.line("S-DIMS", x - 0.7, y + 0.7, x + 0.7, y - 0.7, { w: 0.25 });
    const flat = Math.abs(x2 - x1) >= Math.abs(y2 - y1);
    const long = Math.hypot(x2 - x1, y2 - y1);
    // narrower than the words: write smaller
    const fit = Math.min(size, Math.max(1.25, (long / Math.max(s.length, 1)) * 1.55));
    if (flat) this.text((x1 + x2) / 2, y1 - 0.8, s, { size: fit, at: "middle", layer: "S-DIMS", ink: "#14181c" });
    else this.text(x1 - 0.8, (y1 + y2) / 2, s, { size: fit, at: "middle", rot: -90, layer: "S-DIMS", ink: "#14181c" });
  }
  /** Words that go down over several lines; answers with the height used. */
  words(x: number, y: number, s: string, width: number, size = 2.2, o: { bold?: boolean; ink?: string; gap?: number } = {}): number {
    const step = size * (o.gap ?? 1.45);
    const lines = wrap(s, width, size);
    lines.forEach((l, i) => this.text(x, y + size + i * step, l, { size, bold: o.bold, ink: o.ink }));
    return lines.length * step;
  }
  heading(x: number, y: number, s: string, w: number) {
    this.text(x, y + 3, s.toUpperCase(), { size: 3, bold: true });
    this.line("S-FRAME", x, y + 4.6, x + w, y + 4.6, { w: 0.35 });
  }
  table(x: number, y: number, cols: { name: string; w: number; at?: "start" | "middle" | "end" }[], rows: string[][], o: { size?: number; row?: number; head?: number } = {}): number {
    const size = o.size ?? 2.1;
    const h = o.row ?? size * 2;
    const head = o.head ?? h * 1.25;
    const W = cols.reduce((s, c) => s + c.w, 0);
    this.rect("S-FRAME", x, y, W, head, { w: 0.25, fill: "#ebece7" });
    let cx = x;
    const cell = (c: (typeof cols)[number], cx: number) => (c.at === "end" ? cx + c.w - 1 : c.at === "middle" ? cx + c.w / 2 : cx + 1);
    cols.forEach((c) => {
      const parts = c.name.split("|");
      parts.forEach((p, i) => this.text(cell(c, cx), y + head / 2 + size * 0.36 + (i - (parts.length - 1) / 2) * size * 1.15, p, { size: size * 0.92, bold: true, at: c.at ?? "start" }));
      cx += c.w;
    });
    rows.forEach((r, i) => {
      const ry = y + head + i * h;
      cx = x;
      cols.forEach((c, j) => {
        const s = r[j] ?? "";
        const fit = Math.min(size, ((c.w - 1.6) / Math.max(s.length, 1)) * 1.85);
        this.text(cell(c, cx), ry + h / 2 + size * 0.36, s, { size: Math.max(fit, 1.1), at: c.at ?? "start", bold: j === 0 });
        cx += c.w;
      });
      this.line("S-FRAME", x, ry + h, x + W, ry + h, { w: 0.1, ink: "#b9bdb9" });
    });
    cx = x;
    const bottom = y + head + rows.length * h;
    cols.forEach((c) => {
      this.line("S-FRAME", cx, y, cx, bottom, { w: 0.1, ink: "#b9bdb9" });
      cx += c.w;
    });
    this.rect("S-FRAME", x, y, W, bottom - y, { w: 0.25 });
    return bottom - y;
  }
}

function wrap(s: string, width: number, size: number): string[] {
  const max = Math.max(8, Math.floor(width / (size * 0.5)));
  const out: string[] = [];
  let line = "";
  for (const w of s.split(/\s+/)) {
    if (line && line.length + w.length + 1 > max) {
      out.push(line);
      line = w;
    } else line = line ? `${line} ${w}` : w;
  }
  if (line) out.push(line);
  return out;
}

// ---------------------------------------------------------------- the frame

export interface Meta {
  project: string;
  client?: string | null;
  place?: string;
  company: string;
  revision: number;
  date: string;
  /** Who approved this very design; without them it is preliminary. */
  approved?: { engineer: string; registration: string; date: string } | null;
}

function frame(s: Sheet, m: Meta, count: number, index: number): Prim[] {
  const p = new Pen();
  const { w: W, h: H, m: M, side } = PAPER;
  const x = W - M - side;
  p.rect("S-FRAME", M, M, W - 2 * M, H - 2 * M, { w: 0.5 });
  p.line("S-FRAME", x, M, x, H - M, { w: 0.35 });
  p.rect("S-FRAME", x, M, side, 22, { w: 0.35, fill: "#14181c" });
  p.rect("S-FRAME", x, M, 2.2, 22, { w: 0, fill: "#f7ce51" });
  p.text(x + 6, M + 10, cut(m.company, 26), { size: 4, bold: true, ink: "#ffffff" });
  p.text(x + 6, M + 16, "Structural design", { size: 2.4, ink: "#c9ced3" });
  let y = M + 28;
  for (const [label, value] of [["PROJECT", m.project], ["CLIENT", m.client || "–"], ["PLACE", m.place || "–"], ["DRAWING", s.title], ["SCALE", `${s.scale} on A3`]] as const) {
    p.text(x + 5, y, label, { size: 1.8, ink: "#6a7178" });
    const n = p.words(x + 5, y + 0.8, value, side - 10, 2.9, { bold: true });
    y += Math.max(n, 4) + 4.6;
    p.line("S-FRAME", x, y - 2.6, x + side, y - 2.6, { w: 0.12, ink: "#c9cdc8" });
  }
  const by = H - M - 98;
  if (m.approved) {
    p.rect("S-FRAME", x + 4, by, side - 8, 34, { w: 0.4, ink: "#1d7a46", fill: "#eef8f1" });
    p.text(x + 7, by + 6, "APPROVED BY THE ENGINEER", { size: 2.3, bold: true, ink: "#1d7a46" });
    p.words(x + 7, by + 8, m.approved.engineer, side - 14, 3, { bold: true });
    p.text(x + 7, by + 20, cut(`Reg. no. ${m.approved.registration}`, 40), { size: 2.2 });
    p.text(x + 7, by + 25, m.approved.date, { size: 2.2 });
    p.text(x + 7, by + 31, "Signature: ____________________", { size: 2.1, ink: "#6a7178" });
  } else {
    p.rect("S-FRAME", x + 4, by, side - 8, 34, { w: 0.6, ink: "#c0392b", fill: "#fdf1ef" });
    p.text(x + side / 2, by + 9, "PRELIMINARY", { size: 4.6, bold: true, at: "middle", ink: "#c0392b" });
    p.text(x + side / 2, by + 16, "NOT FOR CONSTRUCTION", { size: 3, bold: true, at: "middle", ink: "#c0392b" });
    p.words(x + 8, by + 19, "A licensed structural engineer has to check, correct and sign this design first.", side - 16, 2, { ink: "#7d2d24" });
  }
  p.words(x + 5, by + 38, "Read together with the architect’s drawings. Tell the engineer of any difference before work starts. Do not measure on the paper.", side - 10, 1.9, { ink: "#6a7178" });
  p.line("S-FRAME", x, H - M - 40, x + side, H - M - 40, { w: 0.35 });
  p.text(x + 5, H - M - 35, "SHEET", { size: 1.8, ink: "#6a7178" });
  p.text(x + 5, H - M - 23, s.no, { size: 10, bold: true });
  p.text(x + side - 5, H - M - 23, `${index + 1} of ${count}`, { size: 2.4, at: "end", ink: "#6a7178" });
  p.line("S-FRAME", x, H - M - 18, x + side, H - M - 18, { w: 0.2 });
  p.line("S-FRAME", x + side / 2, H - M - 18, x + side / 2, H - M, { w: 0.2 });
  p.text(x + 5, H - M - 13, "REVISION", { size: 1.8, ink: "#6a7178" });
  p.text(x + 5, H - M - 5.5, `R${m.revision}`, { size: 4.4, bold: true });
  p.text(x + side / 2 + 4, H - M - 13, "DATE", { size: 1.8, ink: "#6a7178" });
  p.text(x + side / 2 + 4, H - M - 6, m.date, { size: 2.7, bold: true });
  return p.prims;
}

const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

// ---------------------------------------------------------------- screen and paper

export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const f = (n: number) => (Math.round(n * 100) / 100).toString();

function draw(p: Prim): string {
  const ink = p.ink ?? COLOURS[p.layer].ink;
  if (p.k === "text") {
    const place = p.rot ? `transform="translate(${f(p.x)} ${f(p.y)}) rotate(${p.rot})"` : `x="${f(p.x)}" y="${f(p.y)}"`;
    return `<text ${place} font-size="${f(p.size)}"${p.at === "start" ? "" : ` text-anchor="${p.at}"`}${p.bold ? ' font-weight="700"' : ""} fill="${ink}">${esc(p.s)}</text>`;
  }
  const look = `fill="${p.fill ?? "none"}" stroke="${p.w ? ink : "none"}" stroke-width="${f(p.w)}"`;
  if (p.k === "dot") return `<circle cx="${f(p.x)}" cy="${f(p.y)}" r="${f(p.r)}" ${look}/>`;
  const d = p.dash ? ` stroke-dasharray="${p.dash}"` : "";
  return `<path d="M${p.pts.map((q) => `${f(q[0])} ${f(q[1])}`).join("L")}${p.closed ? "Z" : ""}" ${look}${d}/>`;
}

export function toSvg(s: Sheet, m: Meta, count: number, index: number): string {
  const mark = m.approved ? "" : `<text transform="translate(${PAPER.m + (PAPER.w - PAPER.side) / 2} ${PAPER.h / 2 + 10}) rotate(-28)" font-size="34" font-weight="800" text-anchor="middle" fill="#c0392b" opacity="0.055" letter-spacing="2">PRELIMINARY</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${PAPER.w} ${PAPER.h}" font-family="Arial, Helvetica, sans-serif" stroke-linejoin="round" stroke-linecap="round" role="img" aria-label="${esc(`${s.no} ${s.title}`)}"><rect width="${PAPER.w}" height="${PAPER.h}" fill="#ffffff"/>${mark}${s.prims.map(draw).join("")}${frame(s, m, count, index).map(draw).join("")}</svg>`;
}

/** A loose drawing without a frame, for the screen and the report. */
export function sketch(p: Pen, w: number, h: number, label: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" font-family="Arial, Helvetica, sans-serif" stroke-linejoin="round" stroke-linecap="round" role="img" aria-label="${esc(label)}">${p.prims.map(draw).join("")}</svg>`;
}

/** Opens the whole set, one A3 sheet per page, with the print dialog: "Save as PDF". */
export function printSheets(sheets: Sheet[], all: Sheet[], m: Meta) {
  openPage(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(m.project)} – structural drawings R${m.revision}</title><style>
@page{size:A3 landscape;margin:0}html,body{margin:0;background:#e5e7eb}
section{width:420mm;height:296.5mm;margin:8mm auto;background:#fff;box-shadow:0 4px 24px rgba(0,0,0,.15);break-after:page;overflow:hidden}svg{width:420mm;height:297mm;display:block}
@media print{html,body{background:#fff}section{margin:0;box-shadow:none}section:last-of-type{break-after:auto}}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}
</style></head><body>${sheets.map((s) => `<section>${toSvg(s, m, all.length, all.indexOf(s))}</section>`).join("")}<script>window.onload=()=>setTimeout(()=>window.print(),400)</script></body></html>`);
}

/** A page of our own in a new tab, ready to print. */
export function openPage(html: string) {
  const w = window.open("", "_blank");
  if (!w) throw new Error("Allow pop-ups for this site to make the PDF.");
  w.document.write(html);
  w.document.close();
}

// ---------------------------------------------------------------- CAD

const PLAIN: [RegExp, string][] = [[/Ø/g, "%%c"], [/±/g, "%%p"], [/°/g, "%%d"], [/[–−]/g, "-"], [/×/g, "x"], [/[’‘]/g, "'"], [/[“”]/g, '"'], [/²/g, "2"], [/³/g, "3"], [/…/g, "..."], [/τ/g, "t"], [/≥/g, ">="], [/≤/g, "<="], [/·/g, "-"], [/₹/g, "Rs"]];
const plain = (s: string) => PLAIN.reduce((t, [a, b]) => t.replace(a, b), s).replace(/[^\x20-\x7e]/g, "");

/**
 * DXF R12, which every CAD program opens. Millimetres. Plans come in at real
 * size, so a beam of 4.65 m measures 4650; other sheets at paper size × 50.
 * Sheets stand side by side with their number above.
 */
export function toDxf(sheets: Sheet[], all: Sheet[], m: Meta): string {
  const out: string[] = [];
  const g = (code: number, v: string | number) => out.push(String(code), typeof v === "number" ? (Math.round(v * 1000) / 1000).toString() : v);
  g(0, "SECTION"), g(2, "HEADER"), g(9, "$ACADVER"), g(1, "AC1009"), g(9, "$INSUNITS"), g(70, "4"), g(0, "ENDSEC");
  g(0, "SECTION"), g(2, "TABLES");
  g(0, "TABLE"), g(2, "LTYPE"), g(70, "2");
  g(0, "LTYPE"), g(2, "CONTINUOUS"), g(70, "0"), g(3, "Solid"), g(72, "65"), g(73, "0"), g(40, 0);
  g(0, "LTYPE"), g(2, "DASHED"), g(70, "0"), g(3, "Dashed"), g(72, "65"), g(73, "2"), g(40, 225), g(49, 150), g(49, -75);
  g(0, "ENDTAB");
  const layers = Object.entries(COLOURS);
  g(0, "TABLE"), g(2, "LAYER"), g(70, String(layers.length));
  for (const [name, c] of layers) g(0, "LAYER"), g(2, name), g(70, "0"), g(62, String(c.aci)), g(6, "CONTINUOUS");
  g(0, "ENDTAB"), g(0, "ENDSEC"), g(0, "SECTION"), g(2, "ENTITIES");
  let dx = 0;
  for (const s of sheets) {
    const k = s.den ?? 50;
    const X = (x: number) => dx + x * k;
    const Y = (y: number) => (PAPER.h - y) * k;
    for (const p of [...s.prims, ...frame(s, m, all.length, all.indexOf(s))]) {
      if (p.k === "poly") {
        g(0, "POLYLINE"), g(8, p.layer), g(6, p.dash ? "DASHED" : "CONTINUOUS"), g(66, "1"), g(70, p.closed ? "1" : "0");
        for (const [x, y] of p.pts) g(0, "VERTEX"), g(8, p.layer), g(10, X(x)), g(20, Y(y)), g(30, 0);
        g(0, "SEQEND"), g(8, p.layer);
      } else if (p.k === "dot") g(0, "CIRCLE"), g(8, p.layer), g(10, X(p.x)), g(20, Y(p.y)), g(30, 0), g(40, p.r * k);
      else {
        const t = plain(p.s);
        if (!t) continue;
        g(0, "TEXT"), g(8, p.layer), g(10, X(p.x)), g(20, Y(p.y)), g(30, 0), g(40, p.size * 0.72 * k), g(1, t);
        if (p.rot) g(50, -p.rot);
        if (p.at !== "start") g(72, p.at === "middle" ? "1" : "2"), g(11, X(p.x)), g(21, Y(p.y)), g(31, 0);
      }
    }
    dx += (PAPER.w + 40) * k;
  }
  g(0, "ENDSEC"), g(0, "EOF");
  return `${out.join("\r\n")}\r\n`;
}

export function save(content: BlobPart, type: string, name: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
