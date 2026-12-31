// The complete set of structural sheets, drawn from the design. A sheet never
// states a value of its own: sizes and steel come from the engine's result.
import type { FloorPlan } from "@/lib/types";
import { barText, builtArea, columnFloors, columnName, cut, gridOf, ld, levelText, meshText, num, runs, totalConcrete, totalSteel } from "./read";
import { across, cageAt, covers, places } from "./rebar";
import { AREA, Pen, type Sheet } from "./sheet";
import type { Bars, Beam, Column, ColumnStorey, Design, Floor, Footing, P } from "./types";

const DENS = [20, 25, 40, 50, 75, 100, 125, 150, 200, 250, 300, 400];
const mm = (m: number) => String(Math.round(m * 1000));
const HATCH = "#dfe2dd";

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
interface View {
  X: (x: number) => number;
  Y: (y: number) => number;
  /** Paper millimetres for a metre. */
  k: number;
  den: number;
}

/** A plan with its grid, bubbles and dimensions, as large as the box allows. */
function planView(p: Pen, d: Design, box: Box, more: P[] = []): View {
  const pts = [...d.columns.map((c) => c.at), ...more];
  const [x0, x1] = [Math.min(...pts.map((q) => q[0])) - 0.3, Math.max(...pts.map((q) => q[0])) + 0.3];
  const [y0, y1] = [Math.min(...pts.map((q) => q[1])) - 0.3, Math.max(...pts.map((q) => q[1])) + 0.3];
  const [left, top, end] = [27, 27, 7];
  const den = DENS.find((s) => ((x1 - x0) * 1000) / s <= box.w - left - end && ((y1 - y0) * 1000) / s <= box.h - top - end) ?? 500;
  const k = 1000 / den;
  const ox = box.x + left + (box.w - left - end - (x1 - x0) * k) / 2;
  const oy = box.y + top;
  const X = (x: number) => ox + (x - x0) * k;
  const Y = (y: number) => oy + (y1 - y) * k;
  const g = gridOf(d.columns);
  const [L, T] = [X(x0), Y(y1)];
  const R = 3.6;
  const row = (at: number[], names: string[], flat: boolean) => {
    at.forEach((v, i) => {
      // lines closer than the bubbles are wide stand in two rows
      const near = i > 0 && Math.abs(v - at[i - 1]) < 2 * R + 0.4 && !(i > 1 && Math.abs(at[i - 1] - at[i - 2]) < 2 * R + 0.4);
      const out = near ? 2 * R + 0.6 : 0;
      const [bx, by] = flat ? [v, T - 18.5 - out] : [L - 18.5 - out, v];
      p.dot("S-GRID", bx, by, R, { w: 0.3 });
      p.text(bx, by + 1.3, names[i], { size: 3.6, bold: true, at: "middle", layer: "S-GRID", ink: "#14181c" });
      if (flat) p.line("S-GRID", v, by + R, v, Y(y0) + 4, { w: 0.13, dash: "6 1.2 1 1.2" });
      else p.line("S-GRID", bx + R, v, X(x1) + 4, v, { w: 0.13, dash: "6 1.2 1 1.2" });
    });
  };
  row(g.xs.map((v) => X(v.at)), g.xs.map((v) => v.name), true);
  row([...g.ys].reverse().map((v) => Y(v.at)), [...g.ys].reverse().map((v) => v.name), false);
  const chain = (v: number[], flat: boolean) => {
    for (let i = 1; i < v.length; i++) if (flat) p.dim(X(v[i - 1]), T - 5, X(v[i]), T - 5, mm(v[i] - v[i - 1]));
      else p.dim(L - 5, Y(v[i]), L - 5, Y(v[i - 1]), mm(v[i] - v[i - 1]));
    if (v.length > 2) {
      if (flat) p.dim(X(v[0]), T - 10.5, X(v[v.length - 1]), T - 10.5, mm(v[v.length - 1] - v[0]));
      else p.dim(L - 10.5, Y(v[v.length - 1]), L - 10.5, Y(v[0]), mm(v[v.length - 1] - v[0]));
    }
  };
  chain(g.xs.map((v) => v.at), true);
  chain(g.ys.map((v) => v.at), false);
  return { X, Y, k, den };
}

function columnsOn(p: Pen, v: View, list: Column[], label?: (c: Column) => string[]) {
  for (const c of list) {
    const [w, h] = [(c.bx / 1000) * v.k, (c.by / 1000) * v.k];
    const [x, y] = [v.X(c.at[0]), v.Y(c.at[1])];
    p.rect("S-COLS", x - w / 2, y - h / 2, w, h, { w: 0.35, fill: "#14181c" });
    label?.(c).forEach((t, i) => p.text(x + w / 2 + 1, y - h / 2 - 0.8 + i * 2.7, t, { size: i ? 1.9 : 2.7, bold: !i, layer: "S-COLS" }));
  }
}

function wallsOn(p: Pen, v: View, plan?: FloorPlan) {
  for (const w of plan?.walls ?? []) {
    const l = Math.hypot(w.end.x - w.start.x, w.end.y - w.start.y);
    if (l < 0.05) continue;
    const [nx, ny] = [(-(w.end.y - w.start.y) / l) * (w.thickness / 2), ((w.end.x - w.start.x) / l) * (w.thickness / 2)];
    p.poly("S-WALL", [[v.X(w.start.x + nx), v.Y(w.start.y + ny)], [v.X(w.end.x + nx), v.Y(w.end.y + ny)], [v.X(w.end.x - nx), v.Y(w.end.y - ny)], [v.X(w.start.x - nx), v.Y(w.start.y - ny)]], { w: 0.1, fill: "#eff0ed" });
  }
}

function caption(p: Pen, box: Box, s: string, scale: string) {
  p.text(box.x + box.w / 2, box.y + box.h - 3, s.toUpperCase(), { size: 3.4, bold: true, at: "middle" });
  p.text(box.x + box.w / 2, box.y + box.h + 1, scale, { size: 2.1, at: "middle", ink: "#6a7178" });
}

/** Which plan stands on a floor: plans repeat for equal storeys. */
export function planOf(plans: FloorPlan[], storey: number): FloorPlan | undefined {
  let n = 0;
  for (const p of plans) {
    n += Math.max(1, p.levels ?? 1);
    if (storey < n) return p;
  }
  return undefined;
}

// ---------------------------------------------------------------- the set

export function drawings(d: Design, plans: FloorPlan[]): Sheet[] {
  const made: Omit<Sheet, "no">[] = [
    columnLayout(d, plans),
    foundation(d),
    ...columnSchedule(d),
    ...d.floors.flatMap((f) => (d.beams.some((b) => b.floor === f.index) ? [framing(d, f, plans)] : [])),
    ...d.floors.flatMap((f) => (d.slabs.some((s) => s.floor === f.index && s.design) ? [slabSteel(d, f)] : [])),
    ...beamSchedule(d),
    ...beamElevations(d),
    ...stairSheets(d),
    details(d),
    ...barSchedule(d),
  ];
  const name = (i: number) => `S-${String(i).padStart(2, "0")}`;
  const rest = made.map((s, i) => ({ ...s, no: name(i + 2) }));
  return [{ ...notes(d, [{ no: "S-01", title: "General notes and design data" }, ...rest]), no: "S-01" }, ...rest];
}

// ---------------------------------------------------------------- S-01

function notes(d: Design, list: { no: string; title: string }[]): Omit<Sheet, "no"> {
  const p = new Pen();
  const b = d.basis;
  const W = (AREA.w - 12) / 3;
  const c = covers(d);
  const col = (i: number) => AREA.x + i * (W + 6);
  // 1: what the site has to do
  p.heading(col(0), AREA.y, "General notes", W);
  const text = [
    "All sizes are in millimetres and levels in metres unless noted. Use written sizes only.",
    `Concrete: ${[["footings", b.fck_footing], ["columns", b.fck_column], ["beams, slabs and stairs", b.fck_beam]].map(([n, g]) => `M${g} for ${n}`).join(", ")}, to IS 456. Blinding under footings: M10, 75 mm.`,
    `Steel: Fe ${b.fy}${b.fy > 415 ? "D" : ""} to IS 1786 for all bars. Test certificates for every lot.`,
    `Clear cover to the outer steel: footings ${c.footing}, columns ${c.column}, beams ${c.beam}, slabs and stairs ${c.slab}. Hold it with cover blocks of the same strength.`,
    `Dig to firm soil, ${b.foundation_depth.toFixed(2)} m below the ground at least. The engineer sees every pit before concrete is placed. If the soil differs from ${num(b.sbc)} kN/m² safe bearing capacity, stop and ask.`,
    "Stagger laps: not more than half of the bars at one place. No laps in beams within twice the depth from a column.",
    b.ductile ? "Lap column bars only in the middle half of the storey, with ties at 100 mm along the lap (IS 13920 cl. 7.3.2)." : "Lap column bars above the floor, with the ties of the column end along the lap.",
    b.ductile ? "Links and ties close with hooks of 135° and a straight end of 10 bar sizes, not less than 75 mm (IS 13920 cl. 6.3, 7.4)." : "Links and ties close with hooks of 135° and a straight end of 10 bar sizes, not less than 75 mm.",
    "Top bars over supports go 0.3 of the clear span into each side. At the end of a beam all bars bend into the column for their full anchorage.",
    "Bottom slab bars run right over the supports. Top bars go 0.3 of the short span into the slab. Use chairs of 10 mm bars at 1 m.",
    "Leave forms in place (IS 456 cl. 11.3): sides 24 h; slabs up to 4.5 m 7 days, more 14 days; beams up to 6 m 14 days, more 21 days.",
    "Keep concrete wet for 7 days at least, 10 days with blended cement or in hot, dry weather. Take cubes as in IS 456 cl. 15.",
    "Pipes do not pass through columns. Through beams only in the middle third of the depth and span, after asking the engineer.",
    "No wall, tank or machine stands on the structure that is not on these drawings.",
    "Anything not shown follows IS 456, IS 13920, SP 34 and IS 2502.",
  ];
  let y = AREA.y + 8;
  text.forEach((t, i) => {
    p.text(col(0), y + 2.1, `${i + 1}.`, { size: 2.1, bold: true });
    y += p.words(col(0) + 5, y, t, W - 5, 2.1) + 1.9;
  });
  // 2: what the design stands on
  p.heading(col(1), AREA.y, "Design data", W);
  let h = p.table(col(1), AREA.y + 7, [{ name: "Value", w: W * 0.42 }, { name: "Taken as", w: W * 0.31 }, { name: "From", w: W * 0.27 }], b.items.map((i) => [i.label, i.text, i.source === "engineer" ? "Engineer" : i.source === "project" ? "Project" : i.clause.split(",")[0]]), { size: 1.95, row: 4.3 });
  y = AREA.y + 7 + h + 7;
  p.heading(col(1), y, "Earthquake and wind", W);
  const L = d.lateral;
  h = p.table(col(1), y + 7, [{ name: "", w: W * 0.46 }, { name: "Along X", w: W * 0.27, at: "middle" }, { name: "Along Y", w: W * 0.27, at: "middle" }], [
    ["Seismic weight, kN", num(L.weight), num(L.weight)],
    ["Period, s", L.period[0].toFixed(3), L.period[1].toFixed(3)],
    ["Coefficient Ah", L.ah[0].toFixed(4), L.ah[1].toFixed(4)],
    ["Base shear, kN", num(L.base[0], 1), num(L.base[1], 1)],
    ["Wind at the base, kN", num(L.wind_base[0], 1), num(L.wind_base[1], 1)],
    ["Largest drift, limit 0.004", Math.max(...L.floors.map((f) => f.drift_x)).toFixed(4), Math.max(...L.floors.map((f) => f.drift_y)).toFixed(4)],
  ], { size: 1.95, row: 4.3 });
  y += 7 + h + 7;
  if (y < AREA.y + AREA.h - 40) {
    p.heading(col(1), y, "Quantities", W);
    p.table(col(1), y + 7, [{ name: "Part", w: W * 0.28 }, { name: "Concrete m³", w: W * 0.25, at: "end" }, { name: "Steel kg", w: W * 0.23, at: "end" }, { name: "Forms m²", w: W * 0.24, at: "end" }], [...d.volumes.filter((v) => v.concrete > 0).map((v) => [v.part, v.concrete.toFixed(2), num(v.steel), num(v.formwork, 1)]), ["Total", totalConcrete(d).toFixed(2), num(totalSteel(d)), num(d.volumes.reduce((s, v) => s + v.formwork, 0), 1)]], { size: 1.95, row: 4.3 });
  }
  // 3
  p.heading(col(2), AREA.y, "Anchorage and laps", W);
  const round = (v: number) => String(Math.ceil(v / 10) * 10);
  h = p.table(col(2), AREA.y + 7, [{ name: "Bar", w: W * 0.16, at: "middle" }, { name: `Anchorage|M${b.fck_beam}`, w: W * 0.28, at: "middle" }, { name: `Lap, beams|and slabs`, w: W * 0.28, at: "middle" }, { name: `Lap, columns|M${b.fck_column}`, w: W * 0.28, at: "middle" }], [8, 10, 12, 16, 20, 25].map((q) => [`${q}Ø`, round(ld(b.fck_beam, b.fy, q)), round(Math.max(ld(b.fck_beam, b.fy, q), 30 * q)), round(Math.max(ld(b.fck_column, b.fy, q), 30 * q))]), { size: 2.1, row: 4.4, head: 7.5 });
  y = AREA.y + 7 + h + 7;
  p.heading(col(2), y, "Drawings", W);
  const rows = list.slice(0, 34).map((s) => [s.no, s.title]);
  if (list.length > 34) rows.push(["…", `and ${list.length - 34} more`]);
  h = p.table(col(2), y + 7, [{ name: "Sheet", w: W * 0.18 }, { name: "Title", w: W * 0.82 }], rows, { size: 1.95, row: Math.min(4.3, (AREA.y + AREA.h - y - 58) / Math.max(rows.length, 1)) });
  y += 7 + h + 7;
  if (y < AREA.y + AREA.h - 34) {
    p.heading(col(2), y, "Codes", W);
    p.words(col(2), y + 7, `IS 456:2000 concrete · IS 875 parts 1, 2 and 3 loads · IS 1893-1:2016 earthquake · IS 13920:2016 ductile detailing${b.ductile ? "" : " (not required here)"} · IS 1904 and IS 6403 foundations · IS 2950 rafts · SP 16 and SP 34 · IS 2502 bending of bars. The engineer confirms the editions in force.`, W, 2.1);
  }
  return { title: "General notes and design data", group: "Notes", scale: "No scale", den: null, prims: p.prims };
}

// ---------------------------------------------------------------- columns on plan

function columnLayout(d: Design, plans: FloorPlan[]): Omit<Sheet, "no"> {
  const p = new Pen();
  const box = { x: AREA.x, y: AREA.y, w: AREA.w - 88, h: AREA.h - 8 };
  const v = planView(p, d, box);
  wallsOn(p, v, planOf(plans, 0));
  columnsOn(p, v, d.columns, (c) => [c.mark, `${c.bx}×${c.by}`]);
  caption(p, box, "Column centre lines", `1:${v.den}`);
  const x = AREA.x + AREA.w - 82;
  const g = gridOf(d.columns);
  p.heading(x, AREA.y, "Places of the columns", 82);
  const [ox, oy] = [g.xs[0].at, g.ys[0].at];
  const h = p.table(x, AREA.y + 7, [{ name: "Column", w: 14 }, { name: "Type", w: 12 }, { name: "Size", w: 12, at: "middle" }, { name: `From ${g.xs[0].name}|X mm`, w: 14, at: "end" }, { name: `From ${g.ys[0].name}|Y mm`, w: 14, at: "end" }, { name: "Up to", w: 16 }], d.columns.map((c) => [c.name, c.mark, `${c.bx}×${c.by}`, mm(c.at[0] - ox), mm(c.at[1] - oy), d.floors[c.top].name]), { size: 1.95, row: Math.min(4.3, (AREA.h - 60) / d.columns.length), head: 7 });
  p.words(x, AREA.y + 7 + h + 5, "Distances run to the middle of the column. Set out the grid from the corner of the plot, check both diagonals, then mark the columns.", 82, 2.1);
  return { title: "Column centre lines", group: "Columns", scale: `1:${v.den}`, den: v.den, prims: p.prims };
}

// ---------------------------------------------------------------- foundation

function foundation(d: Design): Omit<Sheet, "no"> {
  const p = new Pen();
  const box = { x: AREA.x, y: AREA.y, w: AREA.w - 122, h: AREA.h - 8 };
  const corners = d.footings.flatMap((f): P[] => [[f.design.x, f.design.y], [f.design.x + f.design.lx, f.design.y + f.design.ly]]);
  const v = planView(p, d, box, corners);
  for (const f of d.footings) {
    const z = f.design;
    const [x, y, w, h] = [v.X(z.x), v.Y(z.y + z.ly), z.lx * v.k, z.ly * v.k];
    const pcc = 0.1 * v.k;
    p.rect("S-FNDN", x - pcc, y - pcc, w + 2 * pcc, h + 2 * pcc, { w: 0.13, dash: "1.4 0.9", ink: "#8b9198" });
    p.rect("S-FNDN", x, y, w, h, { w: 0.4, fill: "#f3f4ef" });
    // two bars each way stand for the mesh
    p.line("S-REIN", x + 1, y + h * 0.72, x + w - 1, y + h * 0.72, { w: 0.3 });
    p.line("S-REIN", x + w * 0.26, y + 1, x + w * 0.26, y + h - 1, { w: 0.3 });
  }
  columnsOn(p, v, d.columns);
  for (const f of d.footings) {
    const z = f.design;
    p.text(v.X(z.x + z.lx) - 0.8, v.Y(z.y + z.ly) + 3, f.mark, { size: 2.8, bold: true, at: "end", layer: "S-FNDN" });
  }
  caption(p, box, "Foundation plan", `1:${v.den}`);

  const x = AREA.x + AREA.w - 116;
  const W = 116;
  p.heading(x, AREA.y, "Footing schedule", W);
  const marks = group(byMark(d.footings), (f) => f.mark);
  const top = marks.some(([f]) => f.design.top_x);
  const h = p.table(x, AREA.y + 7, [{ name: "Mark", w: 10 }, { name: "No.", w: 7, at: "middle" }, { name: "Size X × Y", w: 24, at: "middle" }, { name: "Depth", w: 11, at: "middle" }, { name: "Bottom|along X", w: 18, at: "middle" }, { name: "Bottom|along Y", w: 18, at: "middle" }, { name: top ? "Top, X | Y" : "Load kN", w: 28, at: "middle" }], marks.map(([f, n]) => [f.mark, String(n), `${mm(f.design.lx)} × ${mm(f.design.ly)}`, String(f.design.depth), meshText(f.design.bottom_x), meshText(f.design.bottom_y), top ? (f.design.top_x ? `${meshText(f.design.top_x)} | ${meshText(f.design.top_y)}` : "–") : num(f.design.load)]), { size: 1.95, row: Math.min(5, 96 / marks.length), head: 7.5 });
  let y = AREA.y + 7 + h + 8;
  const f = marks.reduce((a, b) => (b[0].design.depth > a[0].design.depth ? b : a))[0];
  if (y < AREA.y + AREA.h - 90) footingSection(p, d, f, { x, y, w: W, h: 84 });
  y += 92;
  if (y < AREA.y + AREA.h - 24) p.words(x, y, `Net safe bearing capacity ${num(d.basis.sbc)} kN/m². Largest pressure under dead and live load ${num(Math.max(...d.footings.map((q) => q.design.pressure)))} kN/m². Blinding of M10, 75 mm thick and 100 mm wider on every side. Bars bend up 200 mm at the ends, or as high as the cover allows.`, W, 2.1);
  return { title: d.footings.some((q) => q.kind === "raft") ? "Raft foundation" : "Foundation plan and schedule", group: "Foundation", scale: `1:${v.den}`, den: v.den, prims: p.prims };
}

function footingSection(p: Pen, d: Design, f: Footing, box: Box) {
  p.heading(box.x, box.y, `Section through ${f.mark}`, box.w);
  const z = f.design;
  const c = d.columns.find((q) => q.id === f.columns[0])!;
  const wide = f.kind === "isolated" ? z.lx * 1000 : Math.min(z.lx * 1000, 2600);
  const den = DENS.find((s) => (wide + 200) / s <= box.w - 18 && (z.depth + 1100) / s <= box.h - 16) ?? 50;
  const k = 1 / den;
  const cx = box.x + box.w / 2 + 2;
  const base = box.y + box.h - 7;
  const [w, h] = [wide * k, z.depth * k];
  p.rect("S-HATCH", cx - w / 2 - 100 * k, base, w + 200 * k, 75 * k, { w: 0.15, fill: HATCH, ink: "#8b9198" });
  p.rect("S-FNDN", cx - w / 2, base - h, w, h, { w: 0.4, fill: "#f6f7f3" });
  const cw = c.bx * k;
  const up = Math.min(900 * k, box.h - 16 - h);
  p.poly("S-COLS", [[cx - cw / 2, base - h], [cx - cw / 2, base - h - up], [cx + cw / 2, base - h - up], [cx + cw / 2, base - h]], { w: 0.4, closed: false });
  const e = covers(d).footing * k;
  const bend = Math.min(200, z.depth - 2 * covers(d).footing) * k;
  p.poly("S-REIN", [[cx - w / 2 + e, base - e - bend], [cx - w / 2 + e, base - e], [cx + w / 2 - e, base - e], [cx + w / 2 - e, base - e - bend]], { w: 0.5, closed: false });
  const n = Math.max(3, Math.floor((wide - 2 * covers(d).footing) / z.bottom_y.spacing));
  for (let i = 0; i <= n; i++) p.dot("S-REIN", cx - w / 2 + e + 0.7 + ((w - 2 * e - 1.4) * i) / n, base - e - 0.7, 0.42, { w: 0, fill: "#c0392b" });
  if (z.top_x) {
    p.line("S-REIN", cx - w / 2 + e, base - h + e, cx + w / 2 - e, base - h + e, { w: 0.45 });
    for (let i = 0; i <= n; i++) p.dot("S-REIN", cx - w / 2 + e + 0.7 + ((w - 2 * e - 1.4) * i) / n, base - h + e + 0.7, 0.42, { w: 0, fill: "#c0392b" });
  }
  const s = c.storeys[0];
  const q = cw / 2 - (covers(d).column + 14) * k;
  for (const side of [-1, 1]) p.poly("S-REIN", [[cx + side * q, base - h - up], [cx + side * q, base - e - 1.4], [cx + side * (q + 300 * k), base - e - 1.4]], { w: 0.5, closed: false });
  for (let t = 0; t * (s?.design.ties.end || 100) * k < up - 1; t++) p.line("S-LINK", cx - q - 0.4, base - h - 1 - t * (s?.design.ties.end || 100) * k, cx + q + 0.4, base - h - 1 - t * (s?.design.ties.end || 100) * k, { w: 0.25 });
  p.dim(cx - w / 2 - 7, base - h, cx - w / 2 - 7, base, String(z.depth));
  p.text(cx + w / 2 + 2, base - h / 2 + 0.8, f.kind === "isolated" ? "" : "goes on", { size: 1.9, ink: "#6a7178" });
  p.text(cx + cw / 2 + 3, base - h - up + 4, `${c.mark}: ${s ? cageText(s) : ""}`, { size: 2.1, bold: true, layer: "S-REIN" });
  p.text(cx + cw / 2 + 3, base - h - up + 7.5, s ? `Ties ${tieText(s)}` : "", { size: 2, layer: "S-LINK" });
  p.text(cx - w / 2, base + 75 * k + 3.2, `Bottom: ${meshText(z.bottom_x)} along X, ${meshText(z.bottom_y)} along Y${z.top_x ? `. Top: ${meshText(z.top_x)}, ${meshText(z.top_y)}` : ""}. Section 1:${den}`, { size: 2 });
}

const byMark = <T extends { mark: string }>(l: T[]) => [...l].sort((a, b) => a.mark.localeCompare(b.mark, "en", { numeric: true }));

function group<T>(list: T[], key: (t: T) => string): [T, number][] {
  const m = new Map<string, [T, number]>();
  for (const t of list) {
    const k = key(t);
    const g = m.get(k);
    if (g) g[1]++;
    else m.set(k, [t, 1]);
  }
  return [...m.values()];
}

// ---------------------------------------------------------------- columns

const cageText = (s: ColumnStorey) => {
  const c = s.design.cage;
  const rest = 2 * c.nx + 2 * (c.ny - 2) - 4;
  return c.corner === c.side || !rest ? `${4 + rest}-${c.corner}Ø` : `4-${c.corner}Ø + ${rest}-${c.side}Ø`;
};
const tieText = (s: ColumnStorey) => {
  const t = s.design.ties;
  return t.length > 0 && t.end !== t.middle ? `${t.dia}Ø @ ${t.end} for ${mm(t.length)} at both ends, ${t.middle} between` : `${t.dia}Ø @ ${t.middle}`;
};

/** A column cut through, with ties and cross ties. `k`: paper mm for 1 mm. */
export function columnSection(p: Pen, d: Design, c: Column, s: ColumnStorey, cx: number, cy: number, k: number) {
  const cover = covers(d).column;
  const [w, h] = [c.bx * k, c.by * k];
  p.rect("S-COLS", cx - w / 2, cy - h / 2, w, h, { w: 0.4, fill: "#f3f4ef" });
  const t = s.design.ties;
  const [a, b] = [c.bx / 2 - cover - t.dia / 2, c.by / 2 - cover - t.dia / 2].map((v) => v * k);
  p.rect("S-LINK", cx - a, cy - b, 2 * a, 2 * b, { w: Math.max(0.28, t.dia * k) });
  p.poly("S-LINK", [[cx - a + 2.4, cy - b + 1], [cx - a, cy - b], [cx - a + 1, cy - b + 2.4]], { w: 0.28, closed: false });
  const at = cageAt(c.bx, c.by, cover + t.dia + s.design.cage.corner / 2, s.design.cage);
  // cross ties hold every bar between the corners
  for (const q of at) {
    const inner = Math.abs(q.x) < c.bx / 2 - cover - 40 && q.y < 0;
    const side = Math.abs(q.y) < c.by / 2 - cover - 40 && q.x < 0;
    if (inner) p.line("S-LINK", cx + q.x * k, cy - b, cx + q.x * k, cy + b, { w: 0.25 });
    if (side) p.line("S-LINK", cx - a, cy + q.y * k, cx + a, cy + q.y * k, { w: 0.25 });
  }
  for (const q of at) p.dot("S-REIN", cx + q.x * k, cy + q.y * k, Math.max((q.dia / 2) * k, 0.45), { w: 0, fill: "#c0392b" });
}

function columnSchedule(d: Design): Omit<Sheet, "no">[] {
  const cells: { c: Column; s: ColumnStorey; from: number; to: number; ids: string[] }[] = [];
  for (const [c] of group(d.columns, (q) => q.mark)) {
    const ids = d.columns.filter((q) => q.mark === c.mark).map((q) => q.name);
    for (const s of c.storeys) {
      const last = cells[cells.length - 1];
      const same = last && last.c === c && JSON.stringify([last.s.design.cage, last.s.design.ties]) === JSON.stringify([s.design.cage, s.design.ties]);
      if (same) last.to = s.floor;
      else cells.push({ c, s, from: s.floor, to: s.floor, ids });
    }
  }
  const [nx, ny] = [5, 3];
  const [cw, ch] = [AREA.w / nx, (AREA.h - 8) / ny];
  const out: Omit<Sheet, "no">[] = [];
  const pages = Math.ceil(cells.length / (nx * ny));
  for (let page = 0; page < pages; page++) {
    const p = new Pen();
    const list = cells.slice(page * nx * ny, (page + 1) * nx * ny);
    const big = Math.max(...list.map((q) => Math.max(q.c.bx, q.c.by)));
    const den = [10, 12.5, 15, 20, 25, 30, 40].find((s) => big / s <= 40) ?? 50;
    list.forEach((q, i) => {
      const [x, y] = [AREA.x + (i % nx) * cw, AREA.y + Math.floor(i / nx) * ch];
      p.rect("S-FRAME", x, y, cw, ch, { w: 0.2 });
      p.rect("S-FRAME", x, y, cw, 9, { w: 0.2, fill: "#ebece7" });
      p.text(x + 2, y + 6.2, q.c.mark, { size: 4.4, bold: true });
      p.text(x + cw - 2, y + 4, `${q.c.bx} × ${q.c.by}`, { size: 2.6, bold: true, at: "end" });
      p.text(x + cw - 2, y + 7.6, `${q.ids.length} ${q.ids.length > 1 ? "columns" : "column"}`, { size: 1.9, at: "end", ink: "#6a7178" });
      columnSection(p, d, q.c, q.s, x + cw / 2, y + 9 + 4 + 21, 1 / den);
      const [w, h] = [q.c.bx / den, q.c.by / den];
      p.dim(x + cw / 2 - w / 2, y + 34 + h / 2 + 3.6, x + cw / 2 + w / 2, y + 34 + h / 2 + 3.6, `X ${q.c.bx}`, 1.8);
      p.dim(x + cw / 2 - w / 2 - 2.6, y + 34 - h / 2, x + cw / 2 - w / 2 - 2.6, y + 34 + h / 2, `Y ${q.c.by}`, 1.8);
      let ty = y + ch - 25;
      const from = columnFloors(d, q.from);
      p.text(x + 2, ty, q.from === q.to ? from : `${from.split(" to ")[0]} to ${d.floors[q.to].name.toLowerCase()}`, { size: 2.1, ink: "#5d646b" });
      ty += 4.2;
      p.text(x + 2, ty, cageText(q.s), { size: 2.9, bold: true, layer: "S-REIN" });
      p.text(x + cw - 2, ty, `${q.s.design.percent.toFixed(2)} %`, { size: 2.1, at: "end", ink: "#6a7178" });
      ty += 0.8;
      ty += p.words(x + 2, ty, `Ties ${tieText(q.s)}`, cw - 4, 2.1);
      p.words(x + 2, Math.max(ty, y + ch - 13) + 0.4, q.ids.join(", "), cw - 4, q.ids.length > 14 ? 1.5 : 1.8, { ink: "#6a7178" });
    });
    p.text(AREA.x, AREA.y + AREA.h - 2, "X and Y as on the plan. Red: main bars. Blue: ties and cross ties. Turn the hooks of the ties from corner to corner.", { size: 2.1 });
    out.push({ title: `Column schedule${pages > 1 ? ` ${page + 1}` : ""}`, group: "Columns", scale: `1:${den}`, den: null, prims: p.prims });
  }
  return out;
}

// ---------------------------------------------------------------- framing

function framing(d: Design, f: Floor, plans: FloorPlan[]): Omit<Sheet, "no"> {
  const p = new Pen();
  const beams = d.beams.filter((b) => b.floor === f.index);
  const slabs = d.slabs.filter((s) => s.floor === f.index);
  const ledges = d.ledges.filter((s) => s.floor === f.index);
  const box = { x: AREA.x, y: AREA.y, w: AREA.w - 96, h: AREA.h - 8 };
  const v = planView(p, d, box, [...slabs, ...ledges].flatMap((s) => s.polygon));
  if (f.index === 0) wallsOn(p, v, planOf(plans, 0));
  for (const s of slabs) {
    const pts = s.polygon.map((q): P => [v.X(q[0]), v.Y(q[1])]);
    const m = middle(s.polygon);
    if (s.design) {
      p.dot("S-SLAB", v.X(m[0]), v.Y(m[1]) - 0.7, 4.3, { w: 0.2 });
      p.text(v.X(m[0]), v.Y(m[1]) - 0.2, s.mark, { size: 2.6, bold: true, at: "middle", layer: "S-SLAB", ink: "#14181c" });
      p.text(v.X(m[0]), v.Y(m[1]) + 2.4, String(s.design.thickness), { size: 1.9, at: "middle", layer: "S-SLAB", ink: "#14181c" });
      if (s.rooms.some((r) => /toilet|bath/i.test(r)) && f.index > 0 && f.index < d.floors.length - 1) p.text(v.X(m[0]), v.Y(m[1]) + 6, "sunken", { size: 1.7, at: "middle", layer: "S-SLAB" });
    } else {
      p.poly("S-SLAB", pts, { w: 0.1, fill: "#f6f3ea" });
      const [x0, x1, y0, y1] = [Math.min(...pts.map((q) => q[0])), Math.max(...pts.map((q) => q[0])), Math.min(...pts.map((q) => q[1])), Math.max(...pts.map((q) => q[1]))];
      p.line("S-SLAB", x0, y0, x1, y1, { w: 0.12 });
      p.line("S-SLAB", x0, y1, x1, y0, { w: 0.12 });
      p.text((x0 + x1) / 2, (y0 + y1) / 2 - 1, s.usage === "stair" ? "Stairs" : "Open", { size: 2.4, bold: true, at: "middle", layer: "S-SLAB", ink: "#14181c" });
    }
  }
  for (const l of ledges) {
    p.poly("S-SLAB", l.polygon.map((q): P => [v.X(q[0]), v.Y(q[1])]), { w: 0.25, dash: "2 1" });
    const m = middle(l.polygon);
    p.text(v.X(m[0]), v.Y(m[1]) + 0.8, `${l.mark} ${l.design.thickness}`, { size: 2, bold: true, at: "middle", layer: "S-SLAB", ink: "#14181c" });
  }
  const names: (() => void)[] = [];
  for (const b of beams) {
    const flat = Math.abs(b.b[0] - b.a[0]) > Math.abs(b.b[1] - b.a[1]);
    const h = (b.width / 2000) * v.k;
    const [x1, y1, x2, y2] = [v.X(b.a[0]), v.Y(b.a[1]), v.X(b.b[0]), v.Y(b.b[1])];
    const [nx, ny] = flat ? [0, h] : [h, 0];
    p.poly("S-BEAM", [[x1 - nx, y1 - ny], [x2 - nx, y2 - ny], [x2 + nx, y2 + ny], [x1 + nx, y1 + ny]], { w: 0.28, fill: "#ffffff", ink: "#14181c" });
    const long = Math.hypot(x2 - x1, y2 - y1);
    const size = Math.min(2.2, long / 7.5);
    // the name stands where no other beam crosses
    const at = flat ? 0 : 1;
    const crossing = beams.filter((q) => q !== b && Math.abs(q.a[at] - q.b[at]) < 0.05 && (q.a[at] - b.a[at]) * (q.a[at] - b.b[at]) < -0.01 && Math.min(q.a[1 - at], q.b[1 - at]) - 0.2 < b.a[1 - at] && Math.max(q.a[1 - at], q.b[1 - at]) + 0.2 > b.a[1 - at]).map((q) => (q.a[at] - b.a[at]) / (b.b[at] - b.a[at]));
    const free = [0.5, 0.35, 0.65, 0.25, 0.75].map((t) => ({ t, room: Math.min(...crossing.map((c) => Math.abs(c - t)), 0.5 - Math.abs(t - 0.5) + 0.2) }));
    const spot = free.find((q) => q.room * long > size * 4) ?? free.reduce((p, q) => (q.room > p.room ? q : p));
    const [mx, my] = [x1 + (x2 - x1) * spot.t, y1 + (y2 - y1) * spot.t];
    names.push(() => p.text(flat ? mx : mx - h - 0.7, flat ? my - h - 0.7 : my, `${b.mark} ${b.width}×${b.depth}`, { size, bold: true, at: "middle", rot: flat ? 0 : -90, layer: "S-BEAM", ink: "#1b5cb0" }));
  }
  names.forEach((n) => n());
  columnsOn(p, v, d.columns.filter((c) => c.top >= Math.max(f.index, 1)), (c) => [c.mark]);
  const title = f.index === 0 ? "Plinth beams" : `${f.name} framing`;
  caption(p, box, title, `1:${v.den} · level ${levelText(f.level)}`);
  const x = AREA.x + AREA.w - 90;
  p.heading(x, AREA.y, "Beams on this floor", 90);
  const g = group(byMark(beams), (b) => b.mark);
  let y = AREA.y + 7 + p.table(x, AREA.y + 7, [{ name: "Mark", w: 15 }, { name: "No.", w: 9, at: "middle" }, { name: "Width × depth", w: 26, at: "middle" }, { name: "Longest span", w: 21, at: "end" }, { name: "Used", w: 19, at: "end" }], g.map(([b, n]) => [b.mark, String(n), `${b.width} × ${b.depth}`, mm(Math.max(...beams.filter((q) => q.mark === b.mark).map((q) => q.length))), `${Math.round(Math.max(...beams.filter((q) => q.mark === b.mark).map((q) => q.used)) * 100)} %`]), { size: 1.95, row: Math.min(4.3, 130 / g.length) }) + 7;
  const gs = group(byMark(slabs.filter((s) => s.design)), (s) => s.mark);
  if (gs.length) {
    p.heading(x, y, "Slabs on this floor", 90);
    y += 7 + p.table(x, y + 7, [{ name: "Mark", w: 15 }, { name: "No.", w: 9, at: "middle" }, { name: "Thickness", w: 20, at: "middle" }, { name: "Dead|kN/m²", w: 23, at: "end" }, { name: "Live|kN/m²", w: 23, at: "end" }], gs.map(([s, n]) => [s.mark, String(n), String(s.design!.thickness), Math.max(...slabs.filter((q) => q.mark === s.mark).map((q) => q.design!.dead)).toFixed(2), Math.max(...slabs.filter((q) => q.mark === s.mark).map((q) => q.design!.live)).toFixed(2)]), { size: 1.95, row: Math.min(4.3, 60 / gs.length), head: 7 }) + 6;
  }
  if (y < AREA.y + AREA.h - 20) p.words(x, y, f.index === 0 ? "Top of the plinth beams at the level shown. The ground floor walls stand on them." : "Beam depths include the slab. The top of slabs and beams is level unless “sunken” is written.", 90, 2.1);
  return { title, group: "Framing", scale: `1:${v.den}`, den: v.den, prims: p.prims };
}

function middle(poly: P[]): P {
  let [a, x, y] = [0, 0, 0];
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length];
    const c = p[0] * q[1] - q[0] * p[1];
    a += c;
    x += (p[0] + q[0]) * c;
    y += (p[1] + q[1]) * c;
  });
  return Math.abs(a) < 1e-9 ? poly[0] : [x / (3 * a), y / (3 * a)];
}

// ---------------------------------------------------------------- slabs

function slabSteel(d: Design, f: Floor): Omit<Sheet, "no"> {
  const p = new Pen();
  const slabs = d.slabs.filter((s) => s.floor === f.index);
  const ledges = d.ledges.filter((s) => s.floor === f.index);
  const box = { x: AREA.x, y: AREA.y, w: AREA.w - 130, h: AREA.h - 8 };
  const v = planView(p, d, box, [...slabs, ...ledges].flatMap((s) => s.polygon));
  for (const b of d.beams.filter((q) => q.floor === f.index)) {
    const flat = Math.abs(b.b[0] - b.a[0]) > Math.abs(b.b[1] - b.a[1]);
    const h = (b.width / 2000) * v.k;
    const [nx, ny] = flat ? [0, h] : [h, 0];
    const [x1, y1, x2, y2] = [v.X(b.a[0]), v.Y(b.a[1]), v.X(b.b[0]), v.Y(b.b[1])];
    p.poly("S-BEAM", [[x1 - nx, y1 - ny], [x2 - nx, y2 - ny], [x2 + nx, y2 + ny], [x1 + nx, y1 + ny]], { w: 0.12, fill: "#eceeea", ink: "#a9aeab" });
  }
  columnsOn(p, v, d.columns.filter((c) => c.top >= f.index));
  const bar = (x1: number, y1: number, x2: number, y2: number, label: string, top: boolean) => {
    const flat = Math.abs(x2 - x1) > Math.abs(y2 - y1);
    const long = Math.hypot(x2 - x1, y2 - y1);
    if (long < 2) return;
    p.line("S-REIN", x1, y1, x2, y2, { w: 0.4, dash: top ? "1.6 0.8" : undefined });
    // bent ends: down for top bars, up for bottom bars
    const t = top ? 0.9 : -0.9;
    for (const [x, y] of [[x1, y1], [x2, y2]]) p.line("S-REIN", x, y, flat ? x : x + t, flat ? y + t : y, { w: 0.4 });
    // the schedule says it too: no label where it would not be readable
    const size = Math.min(1.9, (long / label.length) * 1.85);
    if (size > 1.45) p.text(flat ? x1 + (x2 - x1) * (top ? 0.5 : 0.62) : x1 - 0.6, flat ? y1 - 0.6 : y1 + (y2 - y1) * (top ? 0.5 : 0.4), label, { size, at: "middle", rot: flat ? 0 : -90, layer: "S-REIN", ink: "#14181c" });
  };
  for (const s of slabs) {
    const xs = s.polygon.map((q) => v.X(q[0]));
    const ys = s.polygon.map((q) => v.Y(q[1]));
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const [w, h] = [x1 - x0, y1 - y0];
    if (!s.design) {
      p.line("S-SLAB", x0, y0, x1, y1, { w: 0.1 });
      p.line("S-SLAB", x0, y1, x1, y0, { w: 0.1 });
      continue;
    }
    const z = s.design;
    const [ax, ay] = z.short_x ? [z.short_bottom, z.long_bottom] : [z.long_bottom, z.short_bottom];
    const [tx, ty] = z.short_x ? [z.short_top, z.long_top] : [z.long_top, z.short_top];
    p.text(x0 + w * 0.6, y0 + h * 0.5 + 0.8, s.mark, { size: 2.8, bold: true, at: "middle", layer: "S-SLAB", ink: "#14181c" });
    bar(x0 + 1, y0 + h * 0.76, x1 - 1, y0 + h * 0.76, meshText(ax), false);
    bar(x0 + w * 0.32, y1 - 1, x0 + w * 0.32, y0 + 1, meshText(ay), false);
    const r = 0.3 * Math.min(w, h);
    if (tx) bar(x0, y0 + h * 0.3, x0 + Math.max(r, 5), y0 + h * 0.3, meshText(tx), true), bar(x1 - Math.max(r, 5), y0 + h * 0.3, x1, y0 + h * 0.3, meshText(tx), true);
    if (ty) bar(x0 + w * 0.82, y0 + Math.max(r, 5), x0 + w * 0.82, y0, meshText(ty), true), bar(x0 + w * 0.82, y1, x0 + w * 0.82, y1 - Math.max(r, 5), meshText(ty), true);
  }
  for (const l of ledges) {
    p.poly("S-SLAB", l.polygon.map((q): P => [v.X(q[0]), v.Y(q[1])]), { w: 0.2, dash: "2 1" });
    const m = middle(l.polygon);
    const [bx, by] = [l.out[0] * l.design.back, l.out[1] * l.design.back];
    bar(v.X(m[0] - l.out[0] * (l.design.reach / 2) - bx), v.Y(m[1] - l.out[1] * (l.design.reach / 2) - by), v.X(m[0] + l.out[0] * (l.design.reach / 2)), v.Y(m[1] + l.out[1] * (l.design.reach / 2)), `${l.mark} ${meshText(l.design.top)}`, true);
  }
  caption(p, box, `${f.name} slab steel`, `1:${v.den}`);
  const x = AREA.x + AREA.w - 124;
  p.heading(x, AREA.y, "Slab schedule", 124);
  const g = group(byMark(slabs.filter((s) => s.design)), (s) => s.mark);
  let y = AREA.y + 7 + p.table(x, AREA.y + 7, [{ name: "Mark", w: 11 }, { name: "Thick", w: 11, at: "middle" }, { name: "Bottom,|short way", w: 20, at: "middle" }, { name: "Bottom,|long way", w: 20, at: "middle" }, { name: "Top over|long edges", w: 20, at: "middle" }, { name: "Top over|short edges", w: 20, at: "middle" }, { name: "Top bar|holders", w: 22, at: "middle" }], g.map(([s]) => [s.mark, String(s.design!.thickness), meshText(s.design!.short_bottom), meshText(s.design!.long_bottom), meshText(s.design!.short_top), meshText(s.design!.long_top), meshText(s.design!.distribution)]), { size: 1.95, row: Math.min(4.8, 120 / Math.max(g.length, 1)), head: 7.5 }) + 7;
  if (ledges.length) {
    p.heading(x, y, "Projections", 124);
    const gl = group(ledges, (l) => l.mark);
    y += 7 + p.table(x, y + 7, [{ name: "Mark", w: 14 }, { name: "Thick", w: 14, at: "middle" }, { name: "Reach", w: 18, at: "middle" }, { name: "Top bars", w: 26, at: "middle" }, { name: "Into the room", w: 26, at: "middle" }, { name: "Along the edge", w: 26, at: "middle" }], gl.map(([l]) => [l.mark, String(l.design.thickness), mm(l.design.reach), meshText(l.design.top), mm(l.design.back), meshText(l.design.distribution)]), { size: 1.95, row: 4.6 }) + 7;
  }
  p.words(x, y, `Full lines: bottom bars. Broken lines: top bars, 0.3 of the short span into the slab. Bottom bars run over the supports.${g.some(([s]) => s.design!.corner) ? " At outer corners add four layers of 8Ø over a fifth of the short span (IS 456 cl. D-1.8)." : ""}${ledges.length ? " Keep the top bars of projections up on chairs and prop them until the concrete has its full strength." : ""}`, 124, 2.1);
  return { title: `${f.name} slab steel`, group: "Slabs", scale: `1:${v.den}`, den: v.den, prims: p.prims };
}

// ---------------------------------------------------------------- beams

function beamSchedule(d: Design): Omit<Sheet, "no">[] {
  const g = group([...d.beams].sort((a, b) => a.floor - b.floor || a.mark.localeCompare(b.mark, "en", { numeric: true })), (b) => b.mark);
  const per = 48;
  const out: Omit<Sheet, "no">[] = [];
  const pages = Math.ceil(g.length / per);
  for (let i = 0; i < pages; i++) {
    const p = new Pen();
    p.heading(AREA.x, AREA.y, "Beam schedule", AREA.w);
    const link = (b: Beam) => `${b.design.links.legs}-leg ${b.design.links.dia}Ø`;
    p.table(AREA.x, AREA.y + 7, [{ name: "Mark", w: 16 }, { name: "No.", w: 9, at: "middle" }, { name: "Floor", w: 26 }, { name: "Size", w: 22, at: "middle" }, { name: "Span", w: 14, at: "end" }, { name: "Top,|through", w: 20, at: "middle" }, { name: "Top, more|at the start", w: 22, at: "middle" }, { name: "Top, more|at the end", w: 22, at: "middle" }, { name: "Bottom,|through", w: 20, at: "middle" }, { name: "Bottom, more|in the middle", w: 23, at: "middle" }, { name: "Sides", w: 16, at: "middle" }, { name: "Links", w: 20, at: "middle" }, { name: "Near the supports", w: 32, at: "middle" }, { name: "Between", w: 16, at: "middle" }, { name: "Largest|shear kN", w: 18, at: "end" }, { name: "Largest|moment kNm", w: AREA.w - 296, at: "end" }], g.slice(i * per, (i + 1) * per).map(([b, n]) => {
      const z = b.design;
      return [b.mark, String(n), d.floors[b.floor].name, `${b.width} × ${b.depth}`, mm(b.length), barText(z.top), barText(z.left), barText(z.right), barText(z.bottom), barText(z.middle), barText(z.side), link(b), z.links.end === z.links.middle ? `@ ${z.links.end}` : `@ ${z.links.end} for ${mm(z.links.length)}`, `@ ${z.links.middle}`, num(Math.max(...b.curve.map((q) => q[3])), 1), num(Math.max(...b.curve.map((q) => Math.max(q[1], q[2]))), 1)];
    }), { size: 2, row: 5, head: 8 });
    out.push({ title: `Beam schedule${pages > 1 ? ` ${i + 1}` : ""}`, group: "Beams", scale: "No scale", den: null, prims: p.prims });
  }
  return out;
}

/** A beam cut through. `where`: at a support or in the middle. */
export function beamSection(p: Pen, d: Design, b: Beam, where: "start" | "middle" | "end", cx: number, top: number, k: number, flange = true) {
  const cover = covers(d).beam;
  const [w, h] = [b.width * k, b.depth * k];
  const slab = d.slabs.find((s) => s.floor === b.floor && s.design && s.polygon.some((q) => Math.hypot(q[0] - b.a[0], q[1] - b.a[1]) < 0.15 || Math.hypot(q[0] - b.b[0], q[1] - b.b[1]) < 0.15));
  if (flange && slab?.design) {
    const t = slab.design.thickness * k;
    p.poly("S-SLAB", [[cx - w / 2 - 5, top], [cx + w / 2 + 5, top]], { w: 0.25, closed: false });
    p.line("S-SLAB", cx - w / 2 - 5, top + t, cx - w / 2, top + t, { w: 0.25 });
    p.line("S-SLAB", cx + w / 2, top + t, cx + w / 2 + 5, top + t, { w: 0.25 });
  }
  p.rect("S-BEAM", cx - w / 2, top, w, h, { w: 0.4, fill: "#f3f4ef", ink: "#14181c" });
  const e = cover * k;
  p.rect("S-LINK", cx - w / 2 + e, top + e, w - 2 * e, h - 2 * e, { w: 0.3 });
  const z = b.design;
  const row = (bars: Bars | null, y: number) => {
    if (bars) for (const o of across(b.width, cover, bars.n, bars.dia)) p.dot("S-REIN", cx + o * k, y, Math.max((bars.dia / 2) * k, 0.45), { w: 0, fill: "#c0392b" });
  };
  const zt = top + (cover + 8 + z.top.dia / 2) * k;
  const zb = top + (b.depth - cover - 8 - z.bottom.dia / 2) * k;
  row(z.top, zt);
  row(z.bottom, zb);
  const more = where === "start" ? z.left : where === "end" ? z.right : null;
  if (more) row(more, zt + 32 * k + 0.2);
  if (where === "middle") row(z.middle, zb - 32 * k - 0.2);
  if (z.side) for (let i = 1; i <= z.side.n / 2; i++) for (const s of [-1, 1]) p.dot("S-REIN", cx + s * (w / 2 - e - 0.8), top + (h * i) / (z.side.n / 2 + 1), 0.4, { w: 0, fill: "#c0392b" });
}

function beamElevations(d: Design): Omit<Sheet, "no">[] {
  const lines = group(runs(d), (r) => `${r[0].floor}|${r.map((b) => `${b.mark}:${b.length.toFixed(2)}`).join("+")}`);
  const out: Omit<Sheet, "no">[] = [];
  const H = 65;
  let p = new Pen();
  let [y, x] = [AREA.y, AREA.x];
  const flush = () => {
    if (!p.prims.length) return;
    out.push({ title: `Beam elevations ${out.length + 1}`, group: "Beams", scale: "As shown", den: null, prims: p.prims });
    p = new Pen();
    [y, x] = [AREA.y, AREA.x];
  };
  for (const [run, n] of lines) {
    const total = run.reduce((s, b) => s + b.length, 0);
    const cuts = Math.min(run.length, 2) * 2;
    const den = [40, 50, 60, 75, 100].find((s) => (total * 1000) / s + 30 + cuts * 24 <= AREA.w) ?? 125;
    const need = (total * 1000) / den + 28 + cuts * 24;
    if (x + need > AREA.x + AREA.w + 1) {
      x = AREA.x;
      y += H + 2;
    }
    if (y + H > AREA.y + AREA.h + 2) flush();
    elevation(p, d, run, n, x, y, den, cuts);
    x += need + 8;
  }
  flush();
  if (out.length === 1) out[0].title = "Beam elevations";
  return out;
}

function elevation(p: Pen, d: Design, run: Beam[], n: number, x: number, y: number, den: number, cuts: number) {
  const k = 1000 / den;
  const kv = 1 / 25; // depth larger than length, or the bars merge
  const h = run[0].depth * kv;
  const total = run.reduce((s, b) => s + b.length, 0);
  const x0 = x + 9;
  const top = y + 17;
  p.text(x, y + 4, `${run.map((b) => b.mark).filter((m, i, a) => a.indexOf(m) === i).join(", ")}`, { size: 3.4, bold: true });
  p.text(x, y + 7.8, `${d.floors[run[0].floor].name}, ${n === 1 ? "one beam line" : `${n} equal beam lines`} · ${run[0].width} × ${run[0].depth} · length 1:${den}, depth 1:25`, { size: 2, ink: "#5d646b" });
  const cover = covers(d).beam * kv;
  // supports
  let s = 0;
  const post = (at: number, who: string, half: number) => {
    const w = Math.max(half * 2 * k, 1.6);
    if (who === "free") return;
    if (who === "beam") {
      p.rect("S-BEAM", x0 + at * k - 1.4, top, 2.8, h, { w: 0.2, dash: "1 0.7", ink: "#8b9198" });
      return;
    }
    p.poly("S-COLS", [[x0 + at * k - w / 2, top - 4], [x0 + at * k - w / 2, top + h + 5], [x0 + at * k + w / 2, top + h + 5], [x0 + at * k + w / 2, top - 4]], { w: 0.25, fill: HATCH, ink: "#8b9198" });
    p.text(x0 + at * k, top - 5, columnName(d, who), { size: 2, bold: true, at: "middle" });
  };
  const half = (b: Beam, e: 0 | 1) => {
    const c = d.columns.find((q) => q.id === b.ends[e]);
    const flat = Math.abs(b.b[0] - b.a[0]) > Math.abs(b.b[1] - b.a[1]);
    return c ? (flat ? c.bx : c.by) / 2000 : 0;
  };
  run.forEach((b, i) => {
    if (!i) post(0, b.ends[0], half(b, 0));
    s += b.length;
    post(s, b.ends[1], half(b, 1));
  });
  p.rect("S-BEAM", x0, top, total * k, h, { w: 0.35, ink: "#14181c" });
  // through bars
  const [zt, zb] = [top + cover + 0.4, top + h - cover - 0.4];
  p.poly("S-REIN", [[x0 + 0.8, zt + 3], [x0 + 0.8, zt], [x0 + total * k - 0.8, zt], [x0 + total * k - 0.8, zt + 3]], { w: 0.45, closed: false });
  p.text(x0 + (total * k) / 2, top + h + 8.6, `Top, through: ${barText(run[0].design.top)}`, { size: 2.1, bold: true, at: "middle", layer: "S-REIN" });
  s = 0;
  run.forEach((b, i) => {
    const z = b.design;
    const [a, e] = [x0 + s * k, x0 + (s + b.length) * k];
    const [ha, hb] = [half(b, 0) * k, half(b, 1) * k];
    const clear = b.clear * k;
    const next = run[i + 1];
    p.poly("S-REIN", [[a + 0.8, zb - (i ? 0 : 2.4)], [a + 0.8, zb], [e - 0.8, zb], [e - 0.8, zb - (next ? 0 : 2.4)]], { w: 0.45, closed: false });
    const label = (cx: number, t: string, below = false) => p.text(cx, below ? top + h + 4.6 : top - 1.2, t, { size: 1.9, at: "middle", layer: "S-REIN", ink: "#14181c" });
    if (z.left && !i) {
      p.line("S-REIN", a + 1.2, zt + 1, a + ha + cut(b.clear) * k, zt + 1, { w: 0.45 });
      label(a + ha + (cut(b.clear) / 2) * k + 1, `+${barText(z.left)}`);
    }
    if (z.right) {
      const far = next ? half(next, 0) * k + cut(next.clear) * k : 0;
      p.line("S-REIN", e - hb - cut(b.clear) * k, zt + 1, next ? e + far : e - 1.2, zt + 1, { w: 0.45 });
      p.text(next ? e + Math.max(hb, 0.8) + 0.6 : e - hb - (cut(b.clear) / 2) * k - 1, top - 1.2, `+${barText(z.right)}`, { size: 1.9, at: next ? "start" : "middle", layer: "S-REIN", ink: "#14181c" });
    }
    if (z.middle) p.line("S-REIN", a + ha + 0.1 * clear, zb - 1, e - hb - 0.1 * clear, zb - 1, { w: 0.45 });
    label((a + e) / 2, `${barText(z.bottom)}${z.middle ? ` + ${barText(z.middle)}` : ""}`, true);
    // links
    for (const q of places(half(b, 0), b.length - half(b, 1), z.links.end, z.links.length, z.links.middle)) p.line("S-LINK", a + q * k, top + cover, a + q * k, top + h - cover, { w: 0.13 });
    const ly = top + h + 12.6;
    const zone = z.links.length * k;
    const size = Math.min(1.8, clear / 22);
    if (z.links.end !== z.links.middle && clear > 26) {
      p.dim(a + ha, ly, a + ha + zone, ly, `@${z.links.end}`, size);
      p.dim(a + ha + zone, ly, e - hb - zone, ly, `${z.links.legs}L-${z.links.dia}Ø @${z.links.middle}`, size);
      p.dim(e - hb - zone, ly, e - hb, ly, `@${z.links.end}`, size);
    } else p.dim(a + ha, ly, e - hb, ly, z.links.end === z.links.middle ? `${z.links.legs}L-${z.links.dia}Ø @${z.links.end}` : `${z.links.dia}Ø @${z.links.end} ends, @${z.links.middle}`, size);
    p.dim(a, ly + 5.5, e, ly + 5.5, mm(b.length), 1.9);
    if (z.left || z.right) p.dim(a + ha, top + h + 17.9 + 5, a + ha + cut(b.clear) * k, top + h + 17.9 + 5, mm(cut(b.clear)), 1.5);
    s += b.length;
  });
  // cuts at the support and in the middle
  let cx = x0 + total * k + 20;
  for (const b of run.slice(0, cuts / 2)) {
    const area = (q: Bars | null) => (q ? q.n * q.dia * q.dia : 0);
    const strong = area(b.design.right) > area(b.design.left) ? "end" : "start";
    for (const w of [strong, "middle"] as const) {
      const kk = Math.min(1 / 25, 26 / b.depth, 14 / b.width);
      beamSection(p, d, b, w, cx, top, kk, true);
      p.text(cx, top + b.depth * kk + 3.4, w === "middle" ? "In the middle" : w === "start" ? "At the left end" : "At the right end", { size: 1.8, at: "middle", ink: "#5d646b" });
      p.text(cx, top + b.depth * kk + 6, b.mark, { size: 1.8, bold: true, at: "middle" });
      cx += 24;
    }
  }
}

// ---------------------------------------------------------------- stairs

function stairSheets(d: Design): Omit<Sheet, "no">[] {
  return group(d.stairs, (s) => [s.w, s.h, s.rise, s.waist, s.risers, s.main.dia, s.main.spacing].join()).map(([s, n]) => {
    const p = new Pen();
    const where = d.stairs.filter((q) => q.w === s.w && q.h === s.h && q.rise === s.rise).map((q) => `ST${q.storey}`).join(", ");
    // plan
    const long = Math.max(s.w, s.h);
    const short = Math.min(s.w, s.h);
    const den = DENS.find((q) => (long * 1000) / q <= 150 && (short * 1000) / q <= 90) ?? 50;
    const k = 1000 / den;
    const [x, y] = [AREA.x + 14, AREA.y + 18];
    p.heading(AREA.x, AREA.y, `Plan of ${where}`, 170);
    p.rect("S-BEAM", x, y, long * k, short * k, { w: 0.5, ink: "#14181c" });
    const start = long - s.landing - s.going;
    const steps = s.risers / 2 - 1;
    for (const [row, up] of [[0, true], [short - s.width, false]] as const) {
      const yy = y + row * k;
      for (let i = 0; i <= steps; i++) p.line("S-STAIR", x + (start + (i * s.tread) / 1000) * k, yy, x + (start + (i * s.tread) / 1000) * k, yy + s.width * k, { w: 0.2 });
      const m = yy + (s.width * k) / 2;
      const [a, b] = up ? [x + start * k + 2, x + (start + s.going) * k - 2] : [x + (start + s.going) * k - 2, x + start * k + 2];
      p.line("S-STAIR", a, m, b, m, { w: 0.3 });
      p.poly("S-STAIR", [[b, m], [b + (up ? -3 : 3), m - 1.2], [b + (up ? -3 : 3), m + 1.2]], { w: 0.2, fill: "#14181c" });
      p.text((a + b) / 2, m - 1.2, "Up", { size: 2.4, at: "middle", bold: true });
    }
    p.text(x + (long - s.landing / 2) * k, y + (short * k) / 2 + 1, "Landing", { size: 2.4, at: "middle", bold: true });
    p.dim(x, y - 4, x + start * k, y - 4, mm(start));
    p.dim(x + start * k, y - 4, x + (start + s.going) * k, y - 4, `${steps} × ${s.tread} = ${mm(s.going)}`);
    p.dim(x + (start + s.going) * k, y - 4, x + long * k, y - 4, mm(s.landing));
    p.dim(x - 4, y, x - 4, y + s.width * k, mm(s.width));
    p.dim(x - 4, y + (short - s.width) * k, x - 4, y + short * k, mm(s.width));
    // section
    const sy = AREA.y + 128;
    p.heading(AREA.x, sy, "Section along a flight", 210);
    const ds = DENS.find((q) => (long * 1000) / q <= 180 && (s.rise * 1000) / q / 2 + (s.waist * 2) / q <= 88) ?? 50;
    const q = 1000 / ds;
    const [bx, by] = [AREA.x + 14, sy + 100];
    const X = (v: number) => bx + v * q;
    const Y = (v: number) => by - v * q;
    const [t, r, w] = [s.tread / 1000, s.riser / 1000, s.waist / 1000];
    const slope = Math.hypot(t, r) / t;
    const mid = s.rise / 2;
    const up: P[] = [[X(0), Y(0)], [X(start), Y(0)]];
    for (let i = 0; i <= steps; i++) {
      up.push([X(start + i * t), Y((i + 1) * r)]);
      if (i < steps) up.push([X(start + (i + 1) * t), Y((i + 1) * r)]);
    }
    // the soffit: level, up with the steps, level
    const turn = start + s.going + t + ((w * slope - w) * t) / r;
    const foot = start + ((w * slope - w) * t) / r;
    up.push([X(long), Y(mid)], [X(long), Y(mid - w)], [X(turn), Y(mid - w)]);
    if (start > 0.05) up.push([X(foot), Y(-w)], [X(0), Y(-w)]);
    else up.push([X(0), Y(-w * slope)]);
    p.poly("S-STAIR", up, { w: 0.4, fill: "#f6f7f3" });
    for (const [bxv, z] of [[0, 0], [long, mid]] as const) p.rect("S-BEAM", X(bxv) - (bxv ? 0 : 0.23 * q), Y(z), 0.23 * q, 0.35 * q, { w: 0.35, fill: HATCH, ink: "#14181c" });
    const c = 0.03;
    // the bars of the flight run on into the top of the landing; those of the landing into the top of the flight
    const hold = ld(d.basis.fck_beam, d.basis.fy, s.main.dia) / 1000;
    const low = (v: number) => ((v - start) * r) / t - (w - c) * slope;
    const topAt = start + ((mid - c + (w - c) * slope) * t) / r;
    p.poly("S-REIN", [[X(0) - 2, Y(start > 0.05 ? -w + c : low(0))], ...(start > 0.05 ? [[X(start + ((w - c) * (slope - 1) * t) / r), Y(-w + c)] as P] : []), [X(topAt), Y(mid - c)], [X(Math.min(topAt + hold * 0.7, long)), Y(mid - c)]], { w: 0.5, closed: false });
    const cross = start + ((mid - w + c + 0.045 * slope) * t) / r;
    p.poly("S-REIN", [[X(long) + 2, Y(mid - w + c)], [X(cross), Y(mid - w + c)], [X(cross - hold * 0.8), Y(mid - w + c - (hold * 0.8 * r) / t)]], { w: 0.5, closed: false });
    p.poly("S-REIN", [[X(0) - 2, Y(-0.03)], [X(start + 0.02), Y(-0.03)], [X(start + 0.25 * s.span), Y(((0.25 * s.span) / t) * r - 0.06)]], { w: 0.45, closed: false });
    p.poly("S-REIN", [[X(long) + 2, Y(mid - 0.03)], [X(start + s.going - 0.02), Y(mid - 0.05)], [X(start + s.going - 0.2 * s.span), Y(mid - ((0.2 * s.span) / t) * r - 0.05)]], { w: 0.45, closed: false });
    const nn = Math.floor((s.going * 1000) / s.distribution.spacing);
    for (let i = 0; i <= nn; i++) p.dot("S-REIN", X(start + (s.going * i) / nn), Y(low(start + (s.going * i) / nn) + 0.016), 0.4, { w: 0, fill: "#c0392b" });
    p.dim(X(long) + 16, Y(mid), X(long) + 16, Y(0), `${s.risers / 2} × ${s.riser.toFixed(1)} = ${mm(mid)}`);
    p.text(X(long * 0.6), Y(mid * 0.25) + 6, `Main bars ${meshText(s.main)}`, { size: 2.4, bold: true, layer: "S-REIN" });
    p.text(X(long * 0.6), Y(mid * 0.25) + 10, `Cross bars ${meshText(s.distribution)}`, { size: 2.2, layer: "S-REIN" });
    p.text(X(long * 0.6), Y(mid * 0.25) + 14, `Waist ${s.waist}`, { size: 2.2 });
    p.text(AREA.x, sy + 118, `Plan 1:${den}, section 1:${ds}`, { size: 2, ink: "#6a7178" });
    // data
    const tx = AREA.x + AREA.w - 112;
    p.heading(tx, AREA.y, "Stairs", 112);
    const h = p.table(tx, AREA.y + 7, [{ name: "", w: 62 }, { name: where, w: 50, at: "end" }], [["Rises by", `${mm(s.rise)} mm`], ["Risers", `${s.risers} of ${s.riser.toFixed(1)} mm`], ["Treads", `${s.tread} mm`], ["Width of a flight", `${mm(s.width)} mm`], ["Effective span", `${s.span.toFixed(2)} m`], ["Waist", `${s.waist} mm`], ["Factored load", `${s.load.toFixed(2)} kN/m²`], ["Moment", `${s.moment.toFixed(1)} kNm/m`], ["Main bars", meshText(s.main)], ["Cross bars", meshText(s.distribution)], ["Number of equal stairs", String(n)]], { size: 2.3, row: 5.4 });
    p.words(tx, AREA.y + 7 + h + 6, "The flights and the landing span together between the beams at both ends. Bars at the inner corner under the landing cross each other: never bend one bar round that corner, it would break the cover off. The first step stands on the plinth beam or on a footing of its own.", 112, 2.2);
    return { title: `Stairs ${where}`, group: "Stairs", scale: "As shown", den: null, prims: p.prims };
  });
}

// ---------------------------------------------------------------- details

function details(d: Design): Omit<Sheet, "no"> {
  const p = new Pen();
  const b = d.basis;
  const [W, H] = [(AREA.w - 10) / 2, (AREA.h - 10) / 2];
  const cell = (i: number): Box => ({ x: AREA.x + (i % 2) * (W + 10), y: AREA.y + Math.floor(i / 2) * (H + 10), w: W, h: H });
  const red = (pts: P[]) => p.poly("S-REIN", pts, { w: 0.5, closed: false });
  const note = (x: number, y: number, t: string, w = 58) => p.words(x, y, t, w, 2.1);
  const c = d.columns.reduce((a, q) => (q.storeys.length > a.storeys.length ? q : a), d.columns[0]);
  const s = c.storeys[Math.min(1, c.storeys.length - 1)];
  const beam = d.beams.filter((q) => q.floor > 0).reduce((a, q) => (q.depth > a.depth ? q : a), d.beams[0]);

  // 1: column in one storey
  {
    const a = cell(0);
    p.heading(a.x, a.y, "Column ties and laps", a.w);
    const ht = s.to - s.from;
    const k = (a.h - 24) / (ht + 0.9);
    const [cx, base] = [a.x + 42, a.y + a.h - 8];
    const Y = (z: number) => base - (z + 0.3) * k;
    const w = Math.max((Math.max(c.bx, c.by) / 1000) * k, 9);
    const deep = (beam.depth / 1000) * k;
    for (const z of [0, ht]) p.rect("S-BEAM", cx - w / 2 - 16, Y(z), w + 32, deep, { w: 0.25, fill: "#eceeea", ink: "#8b9198" });
    p.rect("S-COLS", cx - w / 2, Y(ht + 0.5), w, (ht + 0.8) * k, { w: 0.4, fill: "#f8f9f6" });
    const g = w / 2 - 1.3;
    for (const e of [-1, 1]) p.line("S-REIN", cx + e * g, Y(ht + 0.5), cx + e * g, Y(-0.3), { w: 0.5 });
    const t = s.design.ties;
    const clear = ht - beam.depth / 1000;
    for (const z of places(0, clear, t.end, t.length, t.middle)) p.line("S-LINK", cx - g - 0.5, Y(z), cx + g + 0.5, Y(z), { w: 0.22 });
    const lap = Math.ceil(Math.max(ld(b.fck_column, b.fy, s.design.cage.corner), 30 * s.design.cage.corner) / 10) * 10;
    const from = b.ductile ? clear / 2 - lap / 2000 : 0.05;
    for (const e of [-1, 1]) red([[cx + e * (g - 0.9), Y(from)], [cx + e * (g - 0.9), Y(from + lap / 1000)]]);
    p.dim(cx + w / 2 + 6, Y(from + lap / 1000), cx + w / 2 + 6, Y(from), `lap ${lap}`);
    if (t.length > 0 && t.end !== t.middle) {
      const l = Math.min(t.length, clear / 2);
      p.dim(cx - w / 2 - 5, Y(l), cx - w / 2 - 5, Y(0), `@ ${t.end}`);
      p.dim(cx - w / 2 - 5, Y(clear), cx - w / 2 - 5, Y(clear - l), `@ ${t.end}`);
      p.dim(cx - w / 2 - 5, Y(clear - l), cx - w / 2 - 5, Y(l), `@ ${t.middle}`);
    }
    note(a.x + 88, a.y + 9, `Example ${c.mark}, ${columnFloors(d, s.floor).toLowerCase()}. ${b.ductile ? "Close ties run through the joint with the beams. Lap in the middle half of the storey, ties at 100 along the lap." : "Ties go on through the depth of the beams."} The first tie sits 50 above the floor. Turn the hooks from corner to corner.`, a.w - 90);
    p.table(a.x + 88, a.y + 46, [{ name: "Mark", w: 14 }, { name: "Lap at", w: 20, at: "middle" }, { name: "Close ties", w: a.w - 124, at: "middle" }], group(d.columns, (q) => q.mark).slice(0, 11).map(([q]) => { const u = q.storeys[Math.min(1, q.storeys.length - 1)]; return [q.mark, `${Math.ceil(Math.max(ld(b.fck_column, b.fy, u.design.cage.corner), 30 * u.design.cage.corner) / 10) * 10}`, u.design.ties.length ? `${mm(u.design.ties.length)} @ ${u.design.ties.end}` : `all @ ${u.design.ties.middle}`]; }), { size: 1.95, row: 4.4 });
  }
  // 2: beam at an outer column
  {
    const a = cell(1);
    p.heading(a.x, a.y, "Beam at an outer column", a.w);
    const k = 1 / 14;
    const [x, y] = [a.x + 22, a.y + 38];
    const cw = Math.max(c.bx, 230) * k;
    const h = beam.depth * k;
    p.poly("S-COLS", [[x, y - 24], [x, y + h + 24], [x + cw, y + h + 24], [x + cw, y + h]], { w: 0.4, closed: false });
    p.poly("S-COLS", [[x, y - 24], [x + cw, y - 24], [x + cw, y]], { w: 0.4, closed: false });
    p.line("S-BEAM", x + cw, y, x + 100, y, { w: 0.4, ink: "#14181c" });
    p.line("S-BEAM", x + cw, y + h, x + 100, y + h, { w: 0.4, ink: "#14181c" });
    const e = 3.4;
    const an = Math.ceil(ld(b.fck_beam, b.fy, beam.design.top.dia) / 10) * 10;
    red([[x + 100, y + 2.6], [x + e, y + 2.6], [x + e, y + 2.6 + Math.min(((an - c.bx + 50) * k), 24)]]);
    red([[x + 100, y + h - 2.6], [x + e + 1.6, y + h - 2.6], [x + e + 1.6, y + h - 2.6 - Math.min(((an - c.bx + 50) * k), 20)]]);
    for (const q of [2.6, cw - 2.6]) p.line("S-REIN", x + q, y - 24, x + q, y + h + 24, { w: 0.4, dash: "3 1" });
    const l = beam.design.links;
    for (let i = 0; i < 14; i++) if (50 * k + i * l.end * k < 100 - cw) p.line("S-LINK", x + cw + 50 * k + i * l.end * k, y + 2, x + cw + 50 * k + i * l.end * k, y + h - 2, { w: 0.25 });
    const t = s.design.ties;
    for (let z = y - 22; z < y + h + 23; z += (t.end || t.middle) * k) p.line("S-LINK", x + 2, z, x + cw - 2, z, { w: 0.25 });
    p.dim(x + cw, y - 5, x + cw + 50 * k, y - 5, "50", 1.6);
    p.text(x + cw + 8, y - 4, `Links ${l.dia}Ø @ ${l.end}${l.end === l.middle ? "" : ` for ${mm(l.length)}`}`, { size: 2.1, layer: "S-LINK" });
    note(a.x, a.y + a.h - 24, `Top and bottom bars bend into the column. From the face of the column each bar needs its anchorage: ${an} for ${beam.design.top.dia}Ø, bend included. ${b.ductile ? "At least half of the top steel at the face runs at the bottom too." : ""} The ties of the column go on through the joint.`, a.w);
  }
  // 3: slab at a beam
  {
    const a = cell(2);
    p.heading(a.x, a.y, "Slab over an inner beam", a.w);
    const sl = d.slabs.find((q) => q.design?.short_top) ?? d.slabs.find((q) => q.design);
    const z = sl?.design;
    if (z) {
      const k = 1 / 12;
      const t = z.thickness * k;
      const [cx, y] = [a.x + a.w / 2, a.y + 34];
      const bw = beam.width * k;
      const bd = Math.min(beam.depth * k, 38);
      p.poly("S-SLAB", [[cx - 70, y], [cx + 70, y]], { w: 0.4, closed: false, ink: "#14181c" });
      p.poly("S-SLAB", [[cx - 70, y + t], [cx - bw / 2, y + t], [cx - bw / 2, y + bd], [cx + bw / 2, y + bd], [cx + bw / 2, y + t], [cx + 70, y + t]], { w: 0.4, closed: false, ink: "#14181c" });
      red([[cx - 55, y + t - 3], [cx - 55, y + 2], [cx + 55, y + 2], [cx + 55, y + t - 3]]);
      red([[cx - 70, y + t - 2], [cx + 4, y + t - 2]]);
      red([[cx - 4, y + t - 2.7], [cx + 70, y + t - 2.7]]);
      for (let i = -4; i <= 4; i++) if (i) p.dot("S-REIN", cx + i * 12, y + 3, 0.45, { w: 0, fill: "#c0392b" }), p.dot("S-REIN", cx + i * 15, y + t - 3.6, 0.45, { w: 0, fill: "#c0392b" });
      p.rect("S-LINK", cx - bw / 2 + 2, y + 2.8, bw - 4, bd - 5, { w: 0.3 });
      const reach = mm(cut(Math.min(z.lx, z.ly)));
      p.dim(cx + bw / 2, y - 5, cx + 55, y - 5, `0.3 of the short span, here ${reach}`);
      p.text(cx - 54, y - 1.4, `Top ${meshText(z.short_top)}`, { size: 2.1, layer: "S-REIN" });
      p.text(cx - 68, y + t + 4, `Bottom ${meshText(z.short_bottom)}`, { size: 2.1, layer: "S-REIN" });
      note(a.x, a.y + a.h - 26, `Example ${sl.mark}. Bottom bars go past the middle of the beam. Top bars stand on chairs, one for every square metre, so that nobody treads them down. Slab bars lie over the links of the beam.`, a.w);
    }
  }
  // 4: laps and hooks
  {
    const a = cell(3);
    p.heading(a.x, a.y, "Hooks and laps", a.w);
    const [x, y] = [a.x + 16, a.y + 20];
    p.rect("S-LINK", x, y, 26, 36, { w: 0.6 });
    p.poly("S-LINK", [[x + 7, y + 7.5], [x, y], [x + 7.5, y + 7]], { w: 0.6, closed: false });
    p.text(x + 10, y + 11, "135°", { size: 2.4, bold: true });
    p.text(x + 13, y + 41, "Link or tie", { size: 2.2, at: "middle", bold: true });
    p.text(x + 13, y + 44.6, "end 10 × bar, 75 at least", { size: 1.9, at: "middle" });
    const [lx, ly] = [a.x + 66, a.y + 26];
    red([[lx, ly], [lx + 56, ly]]);
    red([[lx + 26, ly + 1.4], [lx + 88, ly + 1.4]]);
    red([[lx, ly + 10], [lx + 24, ly + 10]]);
    red([[lx - 0.1, ly + 11.4], [lx + 88, ly + 11.4]]);
    p.dim(lx + 26, ly - 4, lx + 56, ly - 4, "one lap");
    p.text(lx, ly + 18, "Laps of neighbouring bars lie 1.3 laps apart.", { size: 2.1 });
    p.table(lx, ly + 23, [{ name: "Bar", w: 12, at: "middle" }, ...[8, 10, 12, 16, 20, 25].map((q) => ({ name: `${q}Ø`, w: 12.5, at: "middle" as const }))], [["Beam", ...[8, 10, 12, 16, 20, 25].map((q) => String(Math.ceil(Math.max(ld(b.fck_beam, b.fy, q), 30 * q) / 10) * 10))], ["Column", ...[8, 10, 12, 16, 20, 25].map((q) => String(Math.ceil(Math.max(ld(b.fck_column, b.fy, q), 30 * q) / 10) * 10))]], { size: 2, row: 4.8 });
    note(a.x, a.y + a.h - 38, b.ductile ? "This building is a ductile frame (IS 13920). In an earthquake the ends of beams and columns bend far beyond normal use, and only close links with hooks of 135° hold the concrete there. Links with 90° ends open up: do not accept them." : "This building is an ordinary frame in zone II, so IS 13920 is not compulsory. Hooks of 135° cost nothing more and hold far better: use them everywhere.", a.w);
  }
  return { title: "Standard details", group: "Details", scale: "As shown", den: null, prims: p.prims };
}

// ---------------------------------------------------------------- bars

function shape(p: Pen, s: string, x: number, y: number, w: number, h: number) {
  const m = y + h / 2;
  const pts: Record<string, P[]> = {
    straight: [[x, m], [x + w, m]],
    l: [[x, m - h * 0.3], [x, m + h * 0.3], [x + w, m + h * 0.3]],
    u: [[x, m - h * 0.3], [x, m + h * 0.3], [x + w, m + h * 0.3], [x + w, m - h * 0.3]],
    crank: [[x, m + h * 0.3], [x + w * 0.3, m + h * 0.3], [x + w * 0.65, m - h * 0.3], [x + w, m - h * 0.3]],
    tie: [[x + 1, m + h * 0.25], [x, m - h * 0.1], [x + w, m - h * 0.1], [x + w - 1, m + h * 0.25]],
  };
  if (s === "link") {
    p.rect("S-LINK", x + w * 0.2, m - h * 0.34, w * 0.6, h * 0.68, { w: 0.3 });
    p.line("S-LINK", x + w * 0.2, m - h * 0.34, x + w * 0.2 + 1.4, m - h * 0.34 + 1.1, { w: 0.3 });
  } else p.poly("S-REIN", pts[s] ?? pts.straight, { w: 0.35, closed: false });
}

const PARTS = { footing: "Footings", column: "Columns", beam: "Beams", slab: "Slabs", stair: "Stairs" } as const;

function barSchedule(d: Design): Omit<Sheet, "no">[] {
  const [per, rowH] = [50, 5];
  const out: Omit<Sheet, "no">[] = [];
  // two halves on a sheet
  const half = (AREA.w - 8) / 2;
  const cols = [{ name: "Bar", w: 22 }, { name: "Where", w: 41 }, { name: "Ø", w: 7, at: "middle" as const }, { name: "Shape", w: 15, at: "middle" as const }, { name: "Sides mm", w: 28, at: "middle" as const }, { name: "Cut m", w: 11, at: "end" as const }, { name: "No.", w: 11, at: "end" as const }, { name: "Total m", w: 13, at: "end" as const }, { name: "kg", w: half - 148, at: "end" as const }];
  const pages = Math.ceil(d.bars.length / (per * 2));
  for (let page = 0; page < pages; page++) {
    const p = new Pen();
    for (const side of [0, 1]) {
      const list = d.bars.slice((page * 2 + side) * per, (page * 2 + side + 1) * per);
      if (!list.length) continue;
      const x = AREA.x + side * (half + 8);
      p.table(x, AREA.y, cols, list.map((l) => [l.mark, l.what, String(l.dia), "", l.sides.length > 3 ? l.sides.slice(0, 2).join(" × ") : l.sides.join(" + "), l.length.toFixed(2), num(l.total), num(l.total * l.length, 1), num(l.weight, 1)]), { size: 1.85, row: rowH, head: 6 });
      list.forEach((l, i) => shape(p, l.shape, x + 72, AREA.y + 6 + i * rowH, 11, rowH));
    }
    out.push({ title: `Bar bending schedule${pages > 1 ? ` ${page + 1}` : ""}`, group: "Bars", scale: "No scale", den: null, prims: p.prims });
  }
  const p = new Pen();
  p.heading(AREA.x, AREA.y, "Steel by bar size", 150);
  const by = d.steel;
  let h = p.table(AREA.x, AREA.y + 7, [{ name: "Bar", w: 24 }, { name: "Length m", w: 40, at: "end" }, { name: "Weight kg", w: 40, at: "end" }, { name: "Bars of 12 m", w: 46, at: "end" }], [...by.map((t) => [`${t.dia}Ø`, num(t.length), num(t.weight), num(Math.ceil(t.length / 12))]), ["Total", "", num(totalSteel(d)), ""]], { size: 2.6, row: 6.5 });
  p.words(AREA.x, AREA.y + 7 + h + 5, "Weights without waste. Add 3 to 5 % for cutting, and binding wire at about 10 kg per tonne. Cutting lengths to IS 2502: bends and hooks are counted.", 150, 2.3);
  const x = AREA.x + 166;
  p.heading(x, AREA.y, "Concrete, steel and forms", AREA.w - 166);
  h = p.table(x, AREA.y + 7, [{ name: "Part", w: 34 }, { name: "Concrete m³", w: 32, at: "end" }, { name: "Steel kg", w: 32, at: "end" }, { name: "kg per m³", w: 30, at: "end" }, { name: "Forms m²", w: AREA.w - 294, at: "end" }], [...d.volumes.filter((v) => v.concrete > 0).map((v) => [v.part, v.concrete.toFixed(2), num(v.steel), num(v.steel / v.concrete), num(v.formwork, 1)]), ["Total", totalConcrete(d).toFixed(2), num(totalSteel(d)), num(totalSteel(d) / totalConcrete(d)), num(d.volumes.reduce((s, v) => s + v.formwork, 0), 1)]], { size: 2.6, row: 6.5 });
  p.text(x, AREA.y + 7 + h + 7, `${num(totalSteel(d) / Math.max(builtArea(d), 1), 1)} kg of steel for each m² of slab.`, { size: 2.3 });
  out.push({ title: "Steel and concrete totals", group: "Bars", scale: "No scale", den: null, prims: p.prims });
  return out;
}

export { PARTS };
