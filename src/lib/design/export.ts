// Drawing exports: presentation sheets (SVG / PNG / print-to-PDF) and DXF.
import type { FloorPlan, Opening, PlacedObject, Point, Wall } from "@/lib/types";
import {
  add,
  columnPolygon,
  perp,
  planBBox,
  polygonArea,
  polygonCentroid,
  scale,
  sub,
  wallDir,
  wallLength,
  wallSegmentPolygon,
  wallSolidIntervals,
} from "@/lib/geometry";
import { DIR_WORD, sidesOf } from "@/lib/compass";
import { catalogItem } from "./catalog";
import { objectBody, objectPrims, toneColor } from "./render2d";
import type { Prim } from "./shapes";
import { feetInches, formatLength, type LengthUnit } from "./units";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const f = (n: number) => (Math.round(n * 100) / 100).toString();

const ROOM_TINT: Record<string, string> = {
  bedroom: "#eef0fb",
  master_bedroom: "#eef0fb",
  living: "#f4eefb",
  dining: "#f8eef6",
  kitchen: "#fbf3e6",
  toilet: "#e8f5f8",
  bathroom: "#e8f5f8",
  wc: "#e8f5f8",
  balcony: "#eef7ea",
  utility: "#f5f6e6",
  staircase: "#f8efe9",
  pooja: "#fbf6e2",
  store: "#f1f3ea",
  parking: "#f1f1f1",
};

// ---------------------------------------------------------------- opening symbols (world polylines)

function arc(c: Point, r: number, a0: number, a1: number, steps = 14): Point[] {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const a = a0 + ((a1 - a0) * i) / steps;
    return { x: c.x + r * Math.cos(a), y: c.y + r * Math.sin(a) };
  });
}

/** Lines that draw an opening symbol (door leaf + swing, window panes…). */
export function openingLines(w: Wall, o: Opening): { lines: Point[][]; dashed: Point[][] } {
  const d = wallDir(w);
  const n = perp(d);
  const t = w.thickness;
  const c = add(w.start, scale(d, o.position));
  const a = sub(c, scale(d, o.width / 2));
  const b = add(c, scale(d, o.width / 2));
  const off = (p: Point, k: number) => add(p, scale(n, k));
  const lines: Point[][] = [
    [off(a, t / 2), off(a, -t / 2)],
    [off(b, t / 2), off(b, -t / 2)],
  ];
  const dashed: Point[][] = [];
  switch (o.kind) {
    case "door": {
      const leafEnd = off(a, o.width);
      lines.push([a, leafEnd]);
      const a0 = Math.atan2(d.y, d.x);
      const a1 = Math.atan2(n.y, n.x);
      let delta = a1 - a0;
      while (delta > Math.PI) delta -= 2 * Math.PI;
      while (delta < -Math.PI) delta += 2 * Math.PI;
      dashed.push(arc(a, o.width, a0, a0 + delta));
      break;
    }
    case "sliding_door":
      lines.push([off(a, t / 6), off(add(c, scale(d, o.width * 0.05)), t / 6)], [off(sub(c, scale(d, o.width * 0.05)), -t / 6), off(b, -t / 6)]);
      break;
    case "window":
      lines.push([off(a, t / 2), off(b, t / 2)], [off(a, t / 8), off(b, t / 8)], [off(a, -t / 8), off(b, -t / 8)], [off(a, -t / 2), off(b, -t / 2)]);
      break;
    case "ventilator":
      lines.push([off(a, t / 2), off(b, t / 2)], [a, b], [off(a, -t / 2), off(b, -t / 2)]);
      break;
    default:
      dashed.push([a, b]);
  }
  return { lines, dashed };
}

// ---------------------------------------------------------------- object prims → world

function objMatrix(o: PlacedObject) {
  const r = (o.rotation * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  const m = o.mirrored ? -1 : 1;
  return (x: number, y: number): Point => ({ x: o.x + m * x * c - y * s, y: o.y + m * x * s + y * c });
}

function primWorld(o: PlacedObject, p: Prim): { closed: boolean; pts: Point[] } | { circle: Point; r: number } {
  const T = objMatrix(o);
  if (p.t === "circle") return { circle: T(p.x, p.y), r: p.r };
  if (p.t === "rect") {
    const x0 = p.x - p.w / 2;
    const x1 = p.x + p.w / 2;
    const y0 = p.y - p.h / 2;
    const y1 = p.y + p.h / 2;
    return { closed: true, pts: [T(x0, y0), T(x1, y0), T(x1, y1), T(x0, y1)] };
  }
  const pts: Point[] = [];
  for (let i = 0; i + 1 < p.pts.length; i += 2) pts.push(T(p.pts[i], p.pts[i + 1]));
  return { closed: !!p.closed, pts };
}

// ---------------------------------------------------------------- presentation sheet (SVG)

export interface SheetMeta {
  project: string;
  client?: string | null;
  floor: string;
  sheetNo?: string;
  unit?: LengthUnit;
  company?: string;
}

const SCALES = [20, 25, 50, 75, 100, 125, 150, 200, 250, 300, 400, 500, 750, 1000];

/** An A3-landscape drawing sheet (viewBox in mm) for one floor. */
export function sheetSvg(plan: FloorPlan, meta: SheetMeta): string {
  const W = 420;
  const H = 297;
  const M = 10; // border margin
  const TB = 78; // title block width (right strip)
  const areaW = W - 2 * M - TB - 8;
  const areaH = H - 2 * M - 8;
  const bb = planBBox(plan) ?? { minX: -5, minY: -5, maxX: 5, maxY: 5 };
  const pw = Math.max(bb.maxX - bb.minX, 1);
  const ph = Math.max(bb.maxY - bb.minY, 1);
  const scaleDen = SCALES.find((s) => (pw * 1000) / s <= areaW * 0.92 && (ph * 1000) / s <= areaH * 0.88) ?? 1000;
  const k = 1000 / scaleDen; // mm per metre
  const ox = M + 4 + (areaW - pw * k) / 2;
  const oy = M + 4 + (areaH - ph * k) / 2 - 4;
  const X = (x: number) => ox + (x - bb.minX) * k;
  const Y = (y: number) => oy + (bb.maxY - y) * k;
  const P = (p: Point) => `${f(X(p.x))},${f(Y(p.y))}`;
  const unit = meta.unit ?? "m";
  const ink = "#24272b";
  const out: string[] = [];

  out.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}mm" height="${H}mm" viewBox="0 0 ${W} ${H}" font-family="Inter, 'Segoe UI', Arial, sans-serif">`,
    `<rect width="${W}" height="${H}" fill="#ffffff"/>`,
    `<rect x="${M}" y="${M}" width="${W - 2 * M}" height="${H - 2 * M}" fill="none" stroke="${ink}" stroke-width="0.6"/>`,
    `<rect x="${M + 1.5}" y="${M + 1.5}" width="${W - 2 * M - 3}" height="${H - 2 * M - 3}" fill="none" stroke="${ink}" stroke-width="0.2"/>`,
  );

  // rooms
  for (const r of plan.rooms) {
    if (r.polygon.length < 3) continue;
    out.push(`<polygon points="${r.polygon.map(P).join(" ")}" fill="${ROOM_TINT[r.kind] ?? "#f6f6f4"}" stroke="none"/>`);
  }

  // objects (flat first)
  const flat = new Set(["lawn", "driveway", "parking-bay", "footpath", "rug", "pool", "sump", "septic", "flower-bed"]);
  const objs = [...(plan.objects ?? [])].sort((a, b) => Number(!flat.has(a.item)) - Number(!flat.has(b.item)));
  for (const o of objs) {
    const body = objectBody(o);
    const tr = `translate(${f(X(o.x))} ${f(Y(o.y))}) rotate(${f(-o.rotation)}) scale(${o.mirrored ? -k : k} ${-k})`;
    const sw = (w: number) => f(w / k);
    out.push(`<g transform="${tr}" stroke-linejoin="round" stroke-linecap="round">`);
    for (const p of objectPrims(o)) {
      const fill = toneColor(p.fill, body);
      const stroke = p.stroke === "none" ? "none" : "#3b3f45";
      const width = p.stroke === "thin" || (p.t === "poly" && !p.closed && p.stroke !== "line") ? 0.12 : 0.22;
      const dash = p.dash ? ` stroke-dasharray="${sw(0.8)} ${sw(0.6)}"` : "";
      const common = `fill="${p.t === "poly" && !p.closed ? "none" : fill}" stroke="${stroke}" stroke-width="${sw(width)}"${dash}`;
      if (p.t === "rect") out.push(`<rect x="${f(p.x - p.w / 2)}" y="${f(p.y - p.h / 2)}" width="${f(p.w)}" height="${f(p.h)}" rx="${f(p.r ?? 0)}" ${common}/>`);
      else if (p.t === "circle") out.push(`<circle cx="${f(p.x)}" cy="${f(p.y)}" r="${f(p.r)}" ${common}/>`);
      else {
        const pts: string[] = [];
        for (let i = 0; i + 1 < p.pts.length; i += 2) pts.push(`${f(p.pts[i])},${f(p.pts[i + 1])}`);
        out.push(p.closed ? `<polygon points="${pts.join(" ")}" ${common}/>` : `<polyline points="${pts.join(" ")}" ${common}/>`);
      }
    }
    out.push(`</g>`);
  }

  // walls (solid poché)
  for (const w of plan.walls) {
    if (wallLength(w) < 1e-6) continue;
    const fill = w.kind === "external" ? ink : w.kind === "internal" ? "#4b5058" : "#7a8088";
    for (const iv of wallSolidIntervals(w, plan.openings, plan.walls)) {
      out.push(`<polygon points="${wallSegmentPolygon(w, iv.from, iv.to).map(P).join(" ")}" fill="${fill}"/>`);
    }
  }
  for (const c of plan.columns) out.push(`<polygon points="${columnPolygon(c).map(P).join(" ")}" fill="#111" />`);

  // openings
  const walls = new Map(plan.walls.map((w) => [w.id, w]));
  for (const o of plan.openings) {
    const w = walls.get(o.wall_id);
    if (!w) continue;
    const { lines, dashed } = openingLines(w, o);
    for (const l of lines) out.push(`<polyline points="${l.map(P).join(" ")}" fill="none" stroke="${ink}" stroke-width="0.25"/>`);
    for (const l of dashed) out.push(`<polyline points="${l.map(P).join(" ")}" fill="none" stroke="${ink}" stroke-width="0.15" stroke-dasharray="1 0.7"/>`);
    if (o.tag) {
      const c = add(w.start, scale(wallDir(w), o.position));
      const n = perp(wallDir(w));
      const tp = add(c, scale(n, w.thickness / 2 + 0.35));
      out.push(`<text x="${f(X(tp.x))}" y="${f(Y(tp.y) + 0.8)}" font-size="2" text-anchor="middle" fill="#55595f">${esc(o.tag)}</text>`);
    }
  }

  // room labels
  for (const r of plan.rooms) {
    if (r.polygon.length < 3) continue;
    const a = polygonArea(r.polygon);
    if (a * k * k < 120) continue;
    const c = polygonCentroid(r.polygon);
    const fs = Math.min(3.2, Math.max(1.8, Math.sqrt(a) * k * 0.09));
    out.push(
      `<text x="${f(X(c.x))}" y="${f(Y(c.y))}" font-size="${f(fs)}" font-weight="600" text-anchor="middle" fill="${ink}" letter-spacing="0.1">${esc((r.name || r.kind || "Room").toUpperCase())}</text>`,
      `<text x="${f(X(c.x))}" y="${f(Y(c.y) + fs * 1.25)}" font-size="${f(fs * 0.72)}" text-anchor="middle" fill="#666b72">${a.toFixed(2)} m² · ${Math.round(a * 10.7639)} sqft</text>`,
    );
  }

  // object labels
  for (const o of plan.objects ?? []) {
    if (!o.label) continue;
    out.push(`<text x="${f(X(o.x))}" y="${f(Y(o.y) - (o.depth / 2) * k - 1)}" font-size="2" text-anchor="middle" fill="#3b3f45">${esc(o.label)}</text>`);
  }

  // annotations
  for (const an of plan.annotations ?? []) {
    if (an.kind === "dimension" && an.b) {
      const L = Math.hypot(an.b.x - an.a.x, an.b.y - an.a.y);
      const dx = (an.b.x - an.a.x) / (L || 1);
      const dy = (an.b.y - an.a.y) / (L || 1);
      const off = an.offset ?? 0;
      const pa = { x: an.a.x - dy * off, y: an.a.y + dx * off };
      const pb = { x: an.b.x - dy * off, y: an.b.y + dx * off };
      let ang = (Math.atan2(-(Y(pb.y) - Y(pa.y)), X(pb.x) - X(pa.x)) * 180) / Math.PI;
      if (ang > 90 || ang < -90) ang += 180;
      const mx = (X(pa.x) + X(pb.x)) / 2;
      const my = (Y(pa.y) + Y(pb.y)) / 2;
      const label = an.text?.trim() || formatLength(L, unit);
      if (off) out.push(`<line x1="${f(X(an.a.x))}" y1="${f(Y(an.a.y))}" x2="${f(X(pa.x))}" y2="${f(Y(pa.y))}" stroke="${ink}" stroke-width="0.12"/>`, `<line x1="${f(X(an.b.x))}" y1="${f(Y(an.b.y))}" x2="${f(X(pb.x))}" y2="${f(Y(pb.y))}" stroke="${ink}" stroke-width="0.12"/>`);
      out.push(`<line x1="${f(X(pa.x))}" y1="${f(Y(pa.y))}" x2="${f(X(pb.x))}" y2="${f(Y(pb.y))}" stroke="${ink}" stroke-width="0.18"/>`);
      for (const q of [pa, pb]) {
        const t = ((-ang + 45) * Math.PI) / 180;
        out.push(`<line x1="${f(X(q.x) - Math.cos(t) * 1.2)}" y1="${f(Y(q.y) - Math.sin(t) * 1.2)}" x2="${f(X(q.x) + Math.cos(t) * 1.2)}" y2="${f(Y(q.y) + Math.sin(t) * 1.2)}" stroke="${ink}" stroke-width="0.3"/>`);
      }
      out.push(`<text transform="translate(${f(mx)} ${f(my)}) rotate(${f(-ang)})" y="-0.9" font-size="2.2" text-anchor="middle" fill="${ink}">${esc(label)}</text>`);
    } else if (an.kind === "text") {
      out.push(`<text x="${f(X(an.a.x))}" y="${f(Y(an.a.y))}" font-size="${f(Math.max(1.8, (an.size ?? 0.3) * k))}" fill="${ink}">${esc(an.text ?? "")}</text>`);
    }
  }

  // north arrow + scale bar (bottom-left of drawing area)
  const nx = M + 16;
  const ny = H - M - 22;
  out.push(
    `<g transform="translate(${nx} ${ny}) rotate(${f(plan.north ?? 0)})"><circle r="6" fill="none" stroke="${ink}" stroke-width="0.3"/><polygon points="0,-6 2.2,3 0,1.5 -2.2,3" fill="${ink}"/><text transform="translate(0 -8.6) rotate(${f(-(plan.north ?? 0))})" y="1" font-size="3" font-weight="700" text-anchor="middle" fill="${ink}">N</text></g>`,
  );
  // what each side of the building looks towards
  if (plan.north != null) {
    const names = sidesOf(plan.north).map((d) => DIR_WORD[d].toUpperCase());
    const mid = { x: X((bb.minX + bb.maxX) / 2), y: Y((bb.minY + bb.maxY) / 2) };
    const place: [number, number, number][] = [
      [mid.x, Math.max(M + 6, Y(bb.maxY) - 5), 0],
      [Math.min(M + areaW + 5, X(bb.maxX) + 6), mid.y, 90],
      [mid.x, Math.min(H - M - 5, Y(bb.minY) + 8), 0],
      [Math.max(M + 5, X(bb.minX) - 5), mid.y, -90],
    ];
    place.forEach(([x, y, r], i) => out.push(`<text transform="translate(${f(x)} ${f(y)}) rotate(${r})" font-size="3.2" font-weight="700" letter-spacing="0.6" text-anchor="middle" fill="#6b7280">${names[i]}</text>`));
  }
  const barM = scaleDen <= 100 ? 5 : scaleDen <= 250 ? 10 : 20;
  const sx = M + 30;
  const sy = H - M - 14;
  for (let i = 0; i < 5; i++) out.push(`<rect x="${f(sx + (i * barM * k) / 5)}" y="${sy}" width="${f((barM * k) / 5)}" height="1.6" fill="${i % 2 ? "#fff" : ink}" stroke="${ink}" stroke-width="0.2"/>`);
  out.push(`<text x="${sx}" y="${sy + 5}" font-size="2" fill="${ink}">0</text><text x="${f(sx + barM * k)}" y="${sy + 5}" font-size="2" text-anchor="middle" fill="${ink}">${barM} m</text>`);

  // title block
  const tx = W - M - TB;
  const rows: [string, string][] = [
    ["PROJECT", meta.project],
    ["CLIENT", meta.client || "—"],
    ["DRAWING", `${meta.floor} – floor plan`],
    ["SCALE", `1:${scaleDen} @ A3`],
    ["DATE", new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })],
    ["SHEET", meta.sheetNo ?? "A-01"],
  ];
  out.push(`<line x1="${tx}" y1="${M}" x2="${tx}" y2="${H - M}" stroke="${ink}" stroke-width="0.4"/>`);
  out.push(
    `<rect x="${tx}" y="${M}" width="${TB}" height="30" fill="#1f2937"/>`,
    `<text x="${tx + 6}" y="${M + 13}" font-size="5" font-weight="700" fill="#fff">${esc(meta.company ?? "Design Studio")}</text>`,
    `<text x="${tx + 6}" y="${M + 21}" font-size="2.6" fill="#cbd5e1">Architectural floor plan</text>`,
  );
  let ry = M + 38;
  for (const [label, value] of rows) {
    out.push(
      `<text x="${tx + 6}" y="${ry}" font-size="2" fill="#6b7280" letter-spacing="0.3">${label}</text>`,
      `<text x="${tx + 6}" y="${ry + 5}" font-size="3.4" font-weight="600" fill="${ink}">${esc(truncate(value, 34))}</text>`,
      `<line x1="${tx}" y1="${ry + 8.5}" x2="${W - M}" y2="${ry + 8.5}" stroke="#d1d5db" stroke-width="0.2"/>`,
    );
    ry += 15;
  }
  // area schedule
  const carpet = plan.rooms.reduce((s, r) => s + (r.polygon.length >= 3 ? polygonArea(r.polygon) : 0), 0);
  out.push(`<text x="${tx + 6}" y="${ry + 2}" font-size="2" fill="#6b7280" letter-spacing="0.3">AREA STATEMENT</text>`);
  ry += 7;
  const rooms = [...plan.rooms].filter((r) => r.polygon.length >= 3).slice(0, 12);
  for (const r of rooms) {
    const a = polygonArea(r.polygon);
    out.push(
      `<text x="${tx + 6}" y="${ry}" font-size="2.2" fill="${ink}">${esc(truncate(r.name || r.kind || "Room", 22))}</text>`,
      `<text x="${W - M - 5}" y="${ry}" font-size="2.2" text-anchor="end" fill="${ink}">${a.toFixed(1)} m²</text>`,
    );
    ry += 3.6;
  }
  if (plan.rooms.length > rooms.length) {
    out.push(`<text x="${tx + 6}" y="${ry}" font-size="2" fill="#6b7280">+ ${plan.rooms.length - rooms.length} more</text>`);
    ry += 3.6;
  }
  out.push(
    `<line x1="${tx + 4}" y1="${ry - 1.5}" x2="${W - M - 4}" y2="${ry - 1.5}" stroke="${ink}" stroke-width="0.2"/>`,
    `<text x="${tx + 6}" y="${ry + 2.5}" font-size="2.4" font-weight="700" fill="${ink}">Carpet area</text>`,
    `<text x="${W - M - 5}" y="${ry + 2.5}" font-size="2.4" font-weight="700" text-anchor="end" fill="${ink}">${carpet.toFixed(1)} m² · ${Math.round(carpet * 10.7639)} sqft</text>`,
  );
  out.push(`<text x="${tx + 6}" y="${H - M - 5}" font-size="1.8" fill="#9ca3af">All dimensions in ${unit === "ft" ? "feet-inches" : "metres"} unless noted. Do not scale.</text>`);
  out.push(`</svg>`);
  return out.join("\n");
}

function truncate(s: string, n: number) {
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}

// ---------------------------------------------------------------- downloads

function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export const fileStem = (s: string) => s.replace(/[^\w-]+/g, "_").replace(/^_+|_+$/g, "") || "plan";

export function downloadSvg(plan: FloorPlan, meta: SheetMeta) {
  save(new Blob([sheetSvg(plan, meta)], { type: "image/svg+xml" }), `${fileStem(meta.project)}_${fileStem(meta.floor)}.svg`);
}

export async function downloadPng(plan: FloorPlan, meta: SheetMeta, dpi = 200) {
  const svg = sheetSvg(plan, meta);
  const img = new Image();
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    await new Promise<void>((res, rej) => {
      img.onload = () => res();
      img.onerror = () => rej(new Error("Couldn't render the drawing"));
      img.src = url;
    });
    const w = Math.round((420 / 25.4) * dpi);
    const h = Math.round((297 / 25.4) * dpi);
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const g = c.getContext("2d")!;
    g.fillStyle = "#fff";
    g.fillRect(0, 0, w, h);
    g.drawImage(img, 0, 0, w, h);
    const blob = await new Promise<Blob | null>((res) => c.toBlob(res, "image/png"));
    if (blob) save(blob, `${fileStem(meta.project)}_${fileStem(meta.floor)}.png`);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Opens a print-ready drawing set (one A3 sheet per floor) and the print dialog: choose “Save as PDF”. */
export function printDrawingSet(plans: FloorPlan[], meta: Omit<SheetMeta, "floor" | "sheetNo">) {
  const w = window.open("", "_blank");
  if (!w) throw new Error("Allow pop-ups for this site to export the PDF.");
  const sheets = plans.map((p, i) => `<section class="sheet">${sheetSvg(p, { ...meta, floor: p.name, sheetNo: `A-${String(i + 1).padStart(2, "0")}` })}</section>`).join("");
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(meta.project)} – drawings</title>
<style>
@page { size: A3 landscape; margin: 0; }
html,body{margin:0;background:#e5e7eb}
.sheet{width:420mm;height:297mm;margin:10mm auto;background:#fff;box-shadow:0 4px 24px rgba(0,0,0,.15);page-break-after:always;break-after:page}
.sheet svg{width:420mm;height:297mm;display:block}
@media print{html,body{background:#fff}.sheet{margin:0;box-shadow:none}}
</style></head><body>${sheets}<script>window.onload=()=>setTimeout(()=>window.print(),300)</script></body></html>`);
  w.document.close();
}

// ---------------------------------------------------------------- DXF (R12, metres)

export function planToDxf(plans: FloorPlan[]): string {
  const out: string[] = [];
  const g = (code: number, v: string | number) => out.push(String(code), typeof v === "number" ? f3(v) : v);
  const layers: [string, number][] = [
    ["A-WALL", 7],
    ["A-WALL-PART", 8],
    ["A-DOOR", 3],
    ["A-GLAZ", 4],
    ["A-COLS", 1],
    ["A-AREA-IDEN", 2],
    ["A-FURN", 30],
    ["A-SITE", 92],
    ["A-PLNT", 94],
    ["A-VEHI", 150],
    ["A-ANNO-DIMS", 6],
    ["A-ANNO-TEXT", 7],
  ];
  g(0, "SECTION");
  g(2, "HEADER");
  g(9, "$ACADVER");
  g(1, "AC1009");
  g(9, "$INSUNITS");
  g(70, "6");
  g(0, "ENDSEC");
  g(0, "SECTION");
  g(2, "TABLES");
  g(0, "TABLE");
  g(2, "LAYER");
  g(70, String(layers.length));
  for (const [name, color] of layers) {
    g(0, "LAYER");
    g(2, name);
    g(70, "0");
    g(62, String(color));
    g(6, "CONTINUOUS");
  }
  g(0, "ENDTAB");
  g(0, "ENDSEC");
  g(0, "SECTION");
  g(2, "ENTITIES");

  const poly = (layer: string, pts: Point[], closed: boolean, dx: number) => {
    if (pts.length < 2) return;
    g(0, "POLYLINE");
    g(8, layer);
    g(66, "1");
    g(70, closed ? "1" : "0");
    for (const p of pts) {
      g(0, "VERTEX");
      g(8, layer);
      g(10, p.x + dx);
      g(20, p.y);
      g(30, 0);
    }
    g(0, "SEQEND");
    g(8, layer);
  };
  const text = (layer: string, p: Point, h: number, s: string, dx: number, rot = 0) => {
    g(0, "TEXT");
    g(8, layer);
    g(10, p.x + dx);
    g(20, p.y);
    g(30, 0);
    g(40, h);
    g(1, s.replace(/[\r\n]+/g, " "));
    if (rot) g(50, rot);
  };
  const layerFor = (o: PlacedObject) => {
    const c = catalogItem(o.item)?.category;
    if (c === "vehicles") return "A-VEHI";
    if (c === "landscape") return "A-PLNT";
    if (c === "site" || c === "services") return "A-SITE";
    return "A-FURN";
  };

  // floors side by side, 10 m apart
  let dx = 0;
  for (const plan of plans) {
    const bb = planBBox(plan) ?? { minX: 0, minY: 0, maxX: 10, maxY: 10 };
    const shift = dx - bb.minX;
    text("A-ANNO-TEXT", { x: bb.minX, y: bb.maxY + 1.5 }, 0.5, plan.name.toUpperCase(), shift);
    for (const w of plan.walls) {
      if (wallLength(w) < 1e-6) continue;
      for (const iv of wallSolidIntervals(w, plan.openings, plan.walls)) poly(w.kind === "partition" ? "A-WALL-PART" : "A-WALL", wallSegmentPolygon(w, iv.from, iv.to), true, shift);
    }
    for (const c of plan.columns) poly("A-COLS", columnPolygon(c), true, shift);
    const walls = new Map(plan.walls.map((w) => [w.id, w]));
    for (const o of plan.openings) {
      const w = walls.get(o.wall_id);
      if (!w) continue;
      const layer = o.kind === "window" || o.kind === "ventilator" ? "A-GLAZ" : "A-DOOR";
      const { lines, dashed } = openingLines(w, o);
      for (const l of [...lines, ...dashed]) poly(layer, l, false, shift);
    }
    for (const r of plan.rooms) {
      if (r.polygon.length < 3) continue;
      const c = polygonCentroid(r.polygon);
      const a = polygonArea(r.polygon);
      text("A-AREA-IDEN", c, 0.25, (r.name || r.kind || "ROOM").toUpperCase(), shift);
      text("A-AREA-IDEN", { x: c.x, y: c.y - 0.4 }, 0.18, `${a.toFixed(2)} SQM`, shift);
    }
    for (const o of plan.objects ?? []) {
      const layer = layerFor(o);
      for (const p of objectPrims(o)) {
        const wp = primWorld(o, p);
        if ("circle" in wp) {
          g(0, "CIRCLE");
          g(8, layer);
          g(10, wp.circle.x + shift);
          g(20, wp.circle.y);
          g(30, 0);
          g(40, wp.r);
        } else poly(layer, wp.pts, wp.closed, shift);
      }
      if (o.label) text(layer, { x: o.x, y: o.y + o.depth / 2 + 0.15 }, 0.2, o.label, shift);
    }
    for (const an of plan.annotations ?? []) {
      if (an.kind === "dimension" && an.b) {
        const L = Math.hypot(an.b.x - an.a.x, an.b.y - an.a.y);
        const ux = (an.b.x - an.a.x) / (L || 1);
        const uy = (an.b.y - an.a.y) / (L || 1);
        const off = an.offset ?? 0;
        const pa = { x: an.a.x - uy * off, y: an.a.y + ux * off };
        const pb = { x: an.b.x - uy * off, y: an.b.y + ux * off };
        poly("A-ANNO-DIMS", [pa, pb], false, shift);
        for (const q of [pa, pb]) poly("A-ANNO-DIMS", [{ x: q.x - 0.1 * (ux - uy), y: q.y - 0.1 * (uy + ux) }, { x: q.x + 0.1 * (ux - uy), y: q.y + 0.1 * (uy + ux) }], false, shift);
        const mid = { x: (pa.x + pb.x) / 2 - uy * 0.12, y: (pa.y + pb.y) / 2 + ux * 0.12 };
        text("A-ANNO-DIMS", mid, 0.18, an.text?.trim() || `${L.toFixed(3)}`, shift, (Math.atan2(uy, ux) * 180) / Math.PI);
      } else if (an.kind === "text") {
        text("A-ANNO-TEXT", an.a, an.size ?? 0.3, an.text ?? "", shift);
      }
    }
    dx += bb.maxX - bb.minX + 10;
  }
  g(0, "ENDSEC");
  g(0, "EOF");
  return out.join("\r\n");
}

const f3 = (n: number) => (Math.round(n * 10000) / 10000).toString();

export function downloadDxf(plans: FloorPlan[], project: string) {
  save(new Blob([planToDxf(plans)], { type: "application/dxf" }), `${fileStem(project)}.dxf`);
}

export function downloadJson(plans: FloorPlan[], project: string) {
  save(new Blob([JSON.stringify({ project, plans, exported_at: new Date().toISOString() }, null, 2)], { type: "application/json" }), `${fileStem(project)}_design.json`);
}

/** Feet-inches helper re-exported for UIs that show both. */
export { feetInches };
