// Puts the drawings on sheets, with the title block, and writes them as
// picture, PDF page and CAD file.
import { bounds, Pen, textWidth, wrap, LAYERS, type Layer, type Prim, type View } from "./pen";
import { floorPlan, keyPlan, sitePlan, terracePlan } from "./plans";
import { areaDiagram, areaStatement, colours, details, joinery, light, notes } from "./tables";
import { cutLines, elevation, section } from "./upright";
import type { Facts, Setup } from "./types";
import { esc, openPage } from "@/lib/structure/sheet";

/** Long side first, millimetres: Table 2.1 of the model bye-laws. */
export const PAPERS = { A0: [1189, 841], A1: [841, 594], A2: [594, 420], A3: [420, 297] } as const;
export type Paper = keyof typeof PAPERS;

export interface Placed {
  view: View;
  /** Top left on the paper. */
  x: number;
  y: number;
}
export interface Sheet {
  no: string;
  title: string;
  paper: Paper;
  placed: Placed[];
}
export interface Meta {
  project: string;
  company: string;
  date: string;
  /** Number of the kept set; null while it is still being changed. */
  revision: number | null;
}

const M = 10; // edge of the sheet
const GAP = 9;
const HEAD = 9; // room for the title under a drawing

const size = (v: View) => ({ w: Math.max((v.box.x1 - v.box.x0) * v.mm, v.kind === "table" ? 0 : textWidth(v.title.toUpperCase(), 4, true) + 4), h: (v.box.y1 - v.box.y0) * v.mm + HEAD + (v.sub ? 2.5 : 0) });

/** All drawings of the set, in the order of the sheets. */
export function views(f: Facts, s: Setup): { drawings: View[]; tables: View[] } {
  const cut = cutLines(f);
  const flat = f.floors.map((_, k) => floorPlan(f, s, k, cut));
  return {
    drawings: [sitePlan(f, s), keyPlan(f, s), ...flat, terracePlan(f, s), ...[0, 1, 2, 3].map((k) => elevation(f, s, k)), ...cut.map((c) => section(f, s, c))],
    tables: [areaStatement(f), joinery(f), light(f), colours(f, s), notes(f, s), ...f.floors.map((_, k) => areaDiagram(f, k)).filter((v): v is View => !!v), ...details(f, s)],
  };
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
const blockWidth = (p: Paper) => (p === "A3" ? 74 : p === "A2" ? 100 : 130);
const area = (p: Paper): Rect => ({ x: M + 5, y: M + 5, w: PAPERS[p][0] - 2 * M - blockWidth(p) - 10 - (p === "A3" ? 0 : 4), h: PAPERS[p][1] - 2 * M - 10 });

/** Drawings in rows in their order; tables fill the room that is left. */
function layOut(drawings: View[], tables: View[], paper: Paper, most: number, column: number): Placed[][] | null {
  const a = area(paper);
  const sheets: { placed: Placed[]; free: Rect[] }[] = [];
  let row: { v: View; w: number; h: number }[] = [];
  let y = 0;
  const open = () => {
    sheets.push({ placed: [], free: [{ x: PAPERS[paper][0] - M - blockWidth(paper) + 5, y: column + 5, w: blockWidth(paper) - 8, h: PAPERS[paper][1] - M - 32 - column - 8 }] });
    y = 0;
  };
  open();
  const flush = () => {
    if (!row.length) return;
    const h = Math.max(...row.map((r) => r.h));
    if (y > 0 && y + h > a.h) {
      const last = sheets[sheets.length - 1];
      last.free.push({ x: a.x, y: a.y + y, w: a.w, h: a.h - y });
      open();
    }
    const now = sheets[sheets.length - 1];
    let x = 0;
    for (const r of row) {
      now.placed.push({ view: r.v, x: a.x + x, y: a.y + y + (h - r.h) });
      x += r.w + GAP;
    }
    now.free.push({ x: a.x + x, y: a.y + y, w: a.w - x, h });
    y += h + GAP;
    row = [];
  };
  for (const v of drawings) {
    const q = size(v);
    if (q.w > a.w || q.h > a.h) return null;
    if (row.reduce((s, r) => s + r.w + GAP, 0) + q.w > a.w) flush();
    // no pair of a very high and a flat one
    row.push({ v, ...q });
  }
  flush();
  sheets[sheets.length - 1].free.push({ x: a.x, y: a.y + y, w: a.w, h: a.h - y });
  // words and colours belong into the column of the title
  const side = (id: string) => (id === "notes" || id === "colours" ? 1 : 0);
  const rest = tables.map((v) => ({ v, ...size(v) })).sort((p, q) => side(q.v.id) - side(p.v.id) || q.h * q.w - p.h * p.w);
  for (const t of rest) {
    if (t.w > a.w || t.h > a.h) return null;
    let best: { s: number; i: number; waste: number } | null = null;
    const look = () =>
      sheets.forEach((sh, s) =>
        sh.free.forEach((r, i) => {
          if (t.w <= r.w + 0.01 && t.h <= r.h + 0.01) {
            const waste = side(t.v.id) && r.x > a.x + a.w ? -1 : Math.min(r.w - t.w, r.h - t.h) + s * 40;
            if (!best || waste < best.waste) best = { s, i, waste };
          }
        }),
      );
    look();
    if (!best) {
      open();
      sheets[sheets.length - 1].free.push({ ...a });
      look();
    }
    const at = best as { s: number; i: number } | null;
    if (!at) return null;
    const sh = sheets[at.s];
    const r = sh.free.splice(at.i, 1)[0];
    sh.placed.push({ view: t.v, x: r.x, y: r.y });
    const [w, h] = [t.w + GAP, t.h + GAP];
    // cut what is left so that the larger piece stays whole
    if (r.w - w > r.h - h) sh.free.push({ x: r.x + w, y: r.y, w: r.w - w, h: r.h }, { x: r.x, y: r.y + h, w: t.w, h: r.h - h });
    else sh.free.push({ x: r.x, y: r.y + h, w: r.w, h: r.h - h }, { x: r.x + w, y: r.y, w: r.w - w, h: t.h });
    sh.free = sh.free.filter((q) => q.w > 20 && q.h > 12);
  }
  return sheets.length <= most ? sheets.map((q) => q.placed) : null;
}

export function sheetsOf(f: Facts, s: Setup): Sheet[] {
  const { drawings, tables } = views(f, s);
  // where the signatures end in the column at the right
  const column = (p: Paper) => block({ no: "1/9", title: "Site plan, floor plans, elevations, sections", paper: p, placed: drawings.map((view) => ({ view, x: 0, y: 0 })) }, f, s, { project: "", company: "", date: "", revision: null }, 9).end;
  let paper = (s.paper || "") as Paper | "";
  let sets: Placed[][] | null = null;
  if (paper) {
    // larger when a drawing is bigger than the paper
    for (const p of (["A3", "A2", "A1", "A0"] as Paper[]).slice(["A3", "A2", "A1", "A0"].indexOf(paper))) {
      sets = layOut(drawings, tables, p, 99, column(p));
      if (sets) {
        paper = p;
        break;
      }
    }
  } else {
    for (const [p, most] of [["A2", 1], ["A1", 1], ["A1", 2], ["A0", 1], ["A1", 4], ["A0", 99]] as [Paper, number][]) {
      sets = layOut(drawings, tables, p, most, column(p));
      if (sets) {
        paper = p;
        break;
      }
    }
  }
  if (!sets) return [];
  const n = sets.length;
  return sets.map((placed, i) => {
    const kinds = new Set(placed.map((q) => q.view.kind));
    const words = [kinds.has("site") && "site plan", kinds.has("plan") && "floor plans", kinds.has("elevation") && "elevations", kinds.has("section") && "sections"].filter(Boolean) as string[];
    const t = words.length ? words.join(", ") : "statements and details";
    return { no: `${i + 1}/${n}`, title: t[0].toUpperCase() + t.slice(1), paper: paper as Paper, placed: spread(placed, area(paper as Paper)) };
  });
}

/** Rows of drawings share the height that is left. */
function spread(placed: Placed[], a: Rect): Placed[] {
  const right = placed.filter((q) => q.x > a.x + a.w);
  placed = placed.filter((q) => q.x <= a.x + a.w);
  if (!placed.length) return right;
  const low = Math.max(...placed.map((q) => q.y + size(q.view).h));
  const extra = a.y + a.h - low;
  const rows = [...new Set(placed.filter((q) => q.view.kind !== "table" && q.view.kind !== "detail").map((q) => Math.round(q.y + size(q.view).h)))].sort((p, q) => p - q);
  if (extra < 3 || rows.length < 2) return [...placed, ...right];
  const step = Math.min(extra / rows.length, 14);
  // a table moves with the row it stands beside
  return [...right, ...placed.map((q) => {
    const at = Math.round(q.y + size(q.view).h);
    let k = rows.findIndex((r) => q.y < r - 1 && at <= r + 1);
    if (k < 0) k = rows.findIndex((r) => at <= r + 1);
    if (k < 0) k = rows.length - 1;
    return { ...q, y: q.y + step * k };
  })];
}

// ---------------------------------------------------------------- title block

const cut = (s: string, w: number, z: number, bold = false) => {
  if (textWidth(s, z, bold) <= w) return s;
  while (s.length > 2 && textWidth(`${s}…`, z, bold) > w) s = s.slice(0, -1);
  return `${s}…`;
};

export function titleOf(f: Facts, s: Setup) {
  if (s.ids.title?.trim()) return s.ids.title.trim();
  const what = { single: "residential building", flats: "residential flats", mixed: "residential and commercial building", commercial: "commercial building" }[f.usage] ?? "building";
  const n = s.ids;
  const where = [n.plot_no && `plot no. ${n.plot_no}`, n.survey_no && `survey no. ${n.survey_no}`, n.khata_no && `khata no. ${n.khata_no}`, n.block && `block ${n.block}`, n.layout, n.village, n.ward && `ward ${n.ward}`, n.address].map((x) => (x || "").trim()).filter(Boolean).join(", ");
  return `Proposed ${what}${where ? ` on ${where}` : ""}${s.owner.name.trim() ? ` for ${s.owner.name.trim()}` : ""}`;
}

function block(sheet: Sheet, f: Facts, s: Setup, m: Meta, count: number): { prims: Prim[]; end: number } {
  const p = new Pen(1, false);
  const [W, H] = PAPERS[sheet.paper];
  const w = blockWidth(sheet.paper);
  const k = sheet.paper === "A3" ? 0.72 : sheet.paper === "A2" ? 0.88 : 1;
  const x = W - M - w;
  const L: Layer = "P-TABLE";
  p.rect(L, M, M, W - 2 * M, H - 2 * M, { w: 0.7 });
  p.line(L, [x, M], [x, H - M], { w: 0.5 });
  const pad = 4 * k;
  const inner = w - 2 * pad;
  let y = M + pad;
  const label = (t: string, at = y) => p.text(x + pad, at + 2 * k, t, { size: 2 * k, ink: "#5d646b", layer: L });
  const rule = () => p.line(L, [x, y], [x + w, y], { w: 0.3 });
  // the authority's stamp gets the upper part
  const stamp = Math.max(H * 0.24, 62);
  label("FOR THE USE OF THE OFFICE");
  y = M + stamp;
  rule();
  y += 3 * k;
  label("PROJECT");
  y += 3 * k + p.words(x + pad, y + 2.4 * k, titleOf(f, s).toUpperCase(), inner, 3.5 * k, { bold: true }) + 3 * k;
  rule();
  y += 3 * k;
  label("SHEET");
  y += 3 * k + p.words(x + pad, y + 2.4 * k, sheet.title, inner, 3.8 * k, { bold: true }) + 1 * k;
  y += p.words(x + pad, y, sheet.placed.filter((q) => q.view.kind !== "table").map((q) => q.view.title).join(", "), inner, 2.1 * k, { ink: "#4d555c" }) + 3 * k;
  rule();
  const sign = (head: string, name: string, more: string[], text: string) => {
    y += 3 * k;
    label(head);
    y += 3.4 * k;
    if (text) y += p.words(x + pad, y, text, inner, 1.95 * k, { ink: "#4d555c" }) + 1 * k;
    // room to sign
    y += 15 * k;
    p.line(L, [x + pad, y], [x + pad + inner * 0.62, y], { w: 0.2 });
    p.text(x + pad + inner, y, "Date:                    ", { size: 2 * k, at: "end", ink: "#5d646b", layer: L });
    y += 1 * k;
    y += p.words(x + pad, y, name || "Name", inner, 3 * k, { bold: true, ink: name ? undefined : "#a3a9ae" });
    for (const t of more.filter(Boolean)) y += p.words(x + pad, y, t, inner, 2.1 * k) + 0.4;
    y += 2.4 * k;
    rule();
  };
  const role = { architect: "Architect", engineer: "Engineer", supervisor: "Licensed supervisor" }[s.architect.role] ?? "Architect or licensed engineer";
  sign("SIGNATURE OF THE OWNER", s.owner.name, [s.owner.address, s.owner.phone && `Phone ${s.owner.phone}`], "I own this plot and will build only as approved.");
  sign(`SIGNATURE OF THE ${role.toUpperCase()}`, s.architect.name, [s.architect.number ? `Registration no. ${s.architect.number}` : "Registration no.", s.architect.address], "");
  if (s.engineer.name.trim()) sign("STRUCTURAL ENGINEER", s.engineer.name, [s.engineer.number && `Registration no. ${s.engineer.number}`], "");
  const end = y;
  // lower end
  const by = H - M - 27 * k;
  p.line(L, [x, by], [x + w, by], { w: 0.5 });
  const third = w / 3;
  const cell = (i: number, head: string, v: string, z = 4.4) => {
    p.text(x + i * third + pad, by + 4.5 * k, head, { size: 2 * k, ink: "#5d646b", layer: L });
    p.text(x + i * third + pad, by + 13 * k, v, { size: Math.min(z * k, (third - pad - 1) / Math.max(textWidth(v, 1, true), 0.1)), bold: true, layer: L });
    if (i) p.line(L, [x + i * third, by], [x + i * third, by + 17 * k], { w: 0.2 });
  };
  cell(0, "SHEET", `${sheet.no.split("/")[0]} of ${count}`, 6.5);
  cell(1, "SET", m.revision ? `P${m.revision}` : "Draft", 6.5);
  cell(2, "DATE", m.date, 4);
  p.line(L, [x, by + 17 * k], [x + w, by + 17 * k], { w: 0.2 });
  const scales = [...new Set(sheet.placed.filter((q) => q.view.kind !== "table").map((q) => q.view.den))].sort((a, b) => a - b).map((d) => `1:${d}`).join(", ");
  p.text(x + pad, by + 21.5 * k, cut(`Paper ${sheet.paper}. Scale ${scales || "none"}, metres`, inner, 2.2 * k), { size: 2.2 * k, layer: L });
  p.text(x + pad, by + 25 * k, cut(`Drawn with ${m.company}`, inner, 1.9 * k), { size: 1.9 * k, ink: "#5d646b", layer: L });
  return { prims: p.prims, end };
}

// ---------------------------------------------------------------- picture

const n2 = (n: number) => (Math.round(n * 1000) / 1000).toString();

export function drawPrim(q: Prim, mm: number, up: boolean, ox: number, oy: number): string {
  const X = (x: number) => n2(ox + x * mm);
  const Y = (y: number) => n2(oy + (up ? -y : y) * mm);
  const ink = q.ink ?? LAYERS[q.layer].ink;
  if (q.k === "text") {
    const place = q.rot ? `transform="translate(${X(q.x)} ${Y(q.y)}) rotate(${n2(-q.rot)})"` : `x="${X(q.x)}" y="${Y(q.y)}"`;
    return `<text ${place} font-size="${n2(q.size)}"${q.at === "start" ? "" : ` text-anchor="${q.at}"`}${q.bold ? ' font-weight="700"' : ""} fill="${ink}"${q.halo ? ' stroke="#ffffff" stroke-width="0.7" paint-order="stroke"' : ""}>${esc(q.s)}</text>`;
  }
  const look = `fill="${q.fill ?? "none"}"${q.w ? ` stroke="${ink}" stroke-width="${n2(q.w)}"` : ""}${q.dash ? ` stroke-dasharray="${q.dash}"` : ""}`;
  if (q.k === "circle") return `<circle cx="${X(q.x)}" cy="${Y(q.y)}" r="${n2(q.r * mm)}" ${look}/>`;
  return `<path fill-rule="evenodd" d="${q.rings.map((r) => `M${r.map((a) => `${X(a[0])} ${Y(a[1])}`).join("L")}${q.closed ? "Z" : ""}`).join("")}" ${look}/>`;
}

export function drawView(v: View, x: number, y: number): string {
  const w = size(v).w;
  const inner = (v.box.x1 - v.box.x0) * v.mm;
  const h = (v.box.y1 - v.box.y0) * v.mm;
  const table = v.kind === "table";
  // tables carry their title above, drawings below
  const top = table ? HEAD - 1.5 : 0;
  const ox = x - v.box.x0 * v.mm + (table ? 0 : (w - inner) / 2);
  const oy = y + top + (v.up ? v.box.y1 : -v.box.y0) * v.mm;
  const g = v.prims.map((q) => drawPrim(q, v.mm, v.up, ox, oy)).join("");
  const cx = x + (table ? 0 : w / 2);
  const t = y + (table ? 3.6 : h + 5.6);
  const at = table ? "" : ' text-anchor="middle"';
  const scale = v.den > 1 ? `Scale 1:${v.den}` : "";
  const title = `<text x="${n2(cx)}" y="${n2(t)}" font-size="${table ? 3.1 : 3.7}" font-weight="700"${at} fill="#15191d">${esc(v.title.toUpperCase())}</text>`;
  const sub = [scale, v.sub].filter(Boolean).join(". ");
  const line = table ? "" : `<path d="M${n2(cx - textWidth(v.title.toUpperCase(), 3.7, true) / 2)} ${n2(t + 1)}h${n2(textWidth(v.title.toUpperCase(), 3.7, true))}" stroke="#15191d" stroke-width="0.3" fill="none"/>`;
  return `${g}${title}${line}${sub ? (table ? `<text x="${n2(x + textWidth(v.title.toUpperCase(), 3.1, true) + 4)}" y="${n2(t)}" font-size="2" fill="#5d646b">${esc(sub)}</text>` : `<text x="${n2(cx)}" y="${n2(t + 4.2)}" font-size="2.3" text-anchor="middle" fill="#4d555c">${esc(sub)}</text>`) : ""}`;
}

export function toSvg(sheet: Sheet, f: Facts, s: Setup, m: Meta, count: number): string {
  const [W, H] = PAPERS[sheet.paper];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" font-family="Arial, Helvetica, sans-serif" stroke-linejoin="round" stroke-linecap="butt" role="img" aria-label="${esc(`Sheet ${sheet.no}: ${sheet.title}`)}"><rect width="${W}" height="${H}" fill="#ffffff"/>${sheet.placed.map((q) => drawView(q.view, q.x, q.y)).join("")}${block(sheet, f, s, m, count).prims.map((q) => drawPrim(q, 1, false, 0, 0)).join("")}</svg>`;
}

/** One view alone, for the screen. */
export function viewSvg(v: View): string {
  const [w, h] = [(v.box.x1 - v.box.x0) * v.mm, (v.box.y1 - v.box.y0) * v.mm];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-3 -3 ${n2(w + 6)} ${n2(h + 6)}" font-family="Arial, Helvetica, sans-serif" role="img" aria-label="${esc(v.title)}">${v.prims.map((q) => drawPrim(q, v.mm, v.up, -v.box.x0 * v.mm, (v.up ? v.box.y1 : -v.box.y0) * v.mm)).join("")}</svg>`;
}

/** The whole set in a new tab with the print dialog: "Save as PDF", true to scale. */
export function printSet(list: Sheet[], all: Sheet[], f: Facts, s: Setup, m: Meta) {
  const [W, H] = PAPERS[list[0].paper];
  openPage(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(m.project)} – approval drawings${m.revision ? ` P${m.revision}` : ""}</title><style>
@page{size:${W}mm ${H}mm;margin:0}html,body{margin:0;background:#e5e7eb}
section{width:${W}mm;height:${H - 0.5}mm;margin:8mm auto;background:#fff;box-shadow:0 4px 24px rgba(0,0,0,.15);break-after:page;overflow:hidden}svg{width:${W}mm;height:${H}mm;display:block}
@media print{html,body{background:#fff}section{margin:0;box-shadow:none}section:last-of-type{break-after:auto}}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}
</style></head><body>${list.map((q) => `<section>${toSvg(q, f, s, m, all.length)}</section>`).join("")}<script>window.onload=()=>setTimeout(()=>window.print(),400)</script></body></html>`);
}

export { bounds, wrap };
