// Tables, details and words on the sheets. Millimetres, y downwards.
import { rectangles, boxOf, shapesArea } from "./geo";
import { Pen, view, type View } from "./pen";
import { siteScale } from "./plans";
import { num, SIDES, type Facts, type Setup } from "./types";

type Row = string[] & { strong?: boolean; tone?: string };
const strong = (r: string[]): Row => Object.assign(r, { strong: true });
const RED = "#b3261a";

function panel(id: string, title: string, draw: (p: Pen) => void): View {
  const p = new Pen(1, false);
  draw(p);
  return view(id, title, "table", 1, p);
}
const lim = (v: number | null, unit = "") => (v === null ? "–" : `${num(v)}${unit}`);

export function areaStatement(f: Facts): View {
  return panel("areas", "Area statement", (p) => {
    const t = f.totals;
    const fr = f.limits.free;
    const cols = [
      { name: "Floor", w: 38 },
      { name: "Covered|m²", w: 20, at: "end" as const },
      { name: `Parking|m²${fr.parking ? " *" : ""}`, w: 18, at: "end" as const },
      { name: `Stairs, lift|m²${fr.stairs ? " *" : ""}`, w: 18, at: "end" as const },
      { name: `Balconies|m²${fr.balconies ? " *" : ""}`, w: 18, at: "end" as const },
      { name: "Counted|for FAR m²", w: 22, at: "end" as const },
    ];
    const rows: Row[] = f.floors.flatMap((x) => x.storeys.map((s) => [s.name, num(x.areas.covered), num(x.areas.parking), num(x.areas.stairs + x.areas.lift), num(x.areas.balconies), num(x.areas.counted)] as Row));
    rows.push(strong(["Total", num(t.covered), num(t.parking), num(f.floors.reduce((s, x) => s + (x.areas.stairs + x.areas.lift) * x.storeys.length, 0)), num(t.balconies), num(t.counted)]));
    let y = p.table(0, 0, cols, rows);
    y += p.words(0, y + 1, [fr.parking || fr.stairs || fr.balconies ? "* Not counted in the floor area ratio." : "", "Open terraces and shafts are not covered area."].filter(Boolean).join(" "), 134, 1.9, { ink: "#4d555c" }) + 3;
    const ok = (a: number, l: number | null) => (l === null || a <= l + 0.0051 ? undefined : RED);
    const L = f.limits;
    const height = L.height_without_stilt ? (f.heights.without_stilt ?? f.heights.roof) : f.heights.roof;
    const say = (l: (typeof L)["far"], u = "") => (l.value === null ? (l.unknown ? "to be confirmed" : "no limit") : `${num(l.value)}${u}`);
    const r2: Row[] = [
      ["Area of the plot", "", `${num(f.plot.area)} m²`],
      Object.assign(["Ground covered", say(L.cover, " %"), `${num(t.ground)} m² = ${num(t.cover)} %`], { tone: ok(t.cover, L.cover.value) }),
      Object.assign(["Floor area ratio (FAR, FSI)", say(L.far), num(t.far, 3)], { tone: ok(t.far, L.far.value) }),
      Object.assign([`Height to the roof slab${L.height_without_stilt && f.heights.without_stilt !== null ? ", without stilt" : ""}`, say(L.height, " m"), `${num(height)} m`], { tone: ok(height, L.height.value) }),
      ...f.spaces.map((q) => Object.assign([`${SIDES[q.side]} open space`, say(L.setbacks[q.side], " m"), q.have === null ? "outside the plot" : `${num(q.have)} m`], { tone: q.have !== null && q.have + 0.0051 >= (L.setbacks[q.side].value ?? 0) ? undefined : RED }) as Row),
      Object.assign(["Car spaces", say(L.cars).replace(/\.00$/, ""), String(t.cars)], { tone: t.cars >= (L.cars.value ?? 0) ? undefined : RED }),
      ["Homes", "", String(t.units)],
    ];
    p.table(0, y, [{ name: "Item", w: 58 }, { name: "Limit", w: 32, at: "end" }, { name: "Proposed", w: 44, at: "end" }], r2);
  });
}

export function joinery(f: Facts): View {
  const KIND = { door: "Door", sliding_door: "Sliding door", window: "Window", ventilator: "Ventilator", opening: "Opening" };
  return panel("joinery", "Doors, windows and ventilators", (p) => {
    p.table(0, 0, [{ name: "Mark", w: 16 }, { name: "Kind", w: 28 }, { name: "Width m", w: 18, at: "end" }, { name: "Height m", w: 18, at: "end" }, { name: "Sill m", w: 16, at: "end" }, { name: "Number", w: 16, at: "end" }], f.joinery.map((j) => [j.tag, KIND[j.kind], num(j.width), num(j.height), j.kind === "door" || j.kind === "opening" ? "–" : num(j.sill), String(j.count)]));
  });
}

export function light(f: Facts): View {
  const list = f.checks.filter((c) => c.group === "light");
  return panel("light", "Light and air", (p) => {
    p.table(0, 0, [{ name: "Room", w: 62 }, { name: "Needed", w: 30, at: "end" }, { name: "Provided", w: 24, at: "end" }], list.map((c) => Object.assign([c.place, c.need.replace(/^at least /, "").replace(/^opening of ([\d.]+ m²).*/, "$1"), c.have], { tone: c.status === "ok" ? undefined : RED }) as Row), { size: 2.1 });
  });
}

/** Each floor taken apart into rectangles, so that the office can add them up. */
export function areaDiagram(f: Facts, k: number): View | null {
  const fl = f.floors[k];
  const parts = rectangles(fl.covered);
  if (!parts || parts.length > 26) return null;
  const den = 200;
  const p = new Pen(1000 / den);
  const b = boxOf(fl.covered.map((q) => q[0]));
  const name = (i: number) => String.fromCharCode(65 + i);
  parts.forEach((r, i) => {
    p.rect("P-TABLE", r.x, r.y, r.w, r.h, { w: 0.2, fill: i % 2 ? "#eef1f3" : "#dfe5ea" });
    const small = Math.min(r.w, r.h) * p.mm < 3;
    p.text(r.x + r.w / 2, r.y + r.h / 2 - p.u(small ? 0.7 : 1), name(i), { size: small ? 1.8 : 2.8, bold: true, at: "middle", halo: true });
  });
  // the sums beside it
  const x = b.x1 + p.u(5);
  let y = b.y1 - p.u(2.2);
  let sum = 0;
  parts.forEach((r, i) => {
    const a = Math.round(r.w * r.h * 100) / 100;
    sum += r.w * r.h;
    p.text(x, y, `${name(i)}   ${r.w.toFixed(3)} × ${r.h.toFixed(3)} = ${a.toFixed(2)} m²`, { size: 2 });
    y -= p.u(3);
  });
  p.line("P-TABLE", [x, y + p.u(2)], [x + p.u(46), y + p.u(2)], { w: 0.2 });
  p.text(x, y - p.u(1), `Total ${num(sum)} m²`, { size: 2.3, bold: true });
  p.dim([b.x1, b.y0], [b.x0, b.y0], 4, { size: 1.8, ext: 2.5 });
  p.dim([b.x0, b.y0], [b.x0, b.y1], 4, { size: 1.8, ext: 2.5 });
  return view(`diagram-${fl.key}`, `Area diagram, ${fl.name.toLowerCase()}`, "table", den, p);
}

export function colours(f: Facts, s: Setup): View {
  return panel("colours", "Colour index", (p) => {
    const rows: [string, (y: number) => void][] = [
      ["Boundary of the plot", (y) => p.line("P-PLOT", [0, y], [16, y], { w: 0.9 })],
      ["Existing road", (y) => p.line("P-ROAD", [0, y], [16, y], { w: 0.4 })],
      ...(s.roads.some((r) => r.planned) ? ([["Planned road line", (y: number) => p.line("P-ROAD-NEW", [0, y], [16, y], { w: 0.4, dash: "0.6 0.9" })]] as [string, (y: number) => void][]) : []),
      ["Permitted building line", (y) => p.line("P-LINE", [0, y], [16, y], { w: 0.45, dash: "0.5 1.1" })],
      ["Proposed work", (y) => p.rect("P-PROPOSED", 0, y - 1.6, 16, 3.2, { w: 0.4, fill: "#f6c9c4" })],
      ["Open space", (y) => p.rect("P-SITE", 0, y - 1.6, 16, 3.2, { w: 0.15, fill: "#ffffff" })],
      ["Drainage and sewerage", (y) => p.line("P-DRAIN", [0, y], [16, y], { w: 0.45, dash: "0.7 0.9" })],
      ["Water supply", (y) => p.line("P-WATER", [0, y], [16, y], { w: 0.25, dash: "0.4 0.9" })],
    ];
    rows.forEach(([name, draw], i) => {
      const y = 2.5 + i * 5.2;
      draw(y);
      p.text(20, y + 0.9, name, { size: 2.3, layer: "P-TABLE" });
    });
    p.words(0, 2 + rows.length * 5.2, "Colours as in Table 2.2 of the Model Building Bye-Laws 2016.", 70, 1.8, { ink: "#4d555c" });
  });
}

export function notes(f: Facts, s: Setup): View {
  const own = s.notes.map((n) => n.trim()).filter(Boolean);
  const list = [
    "All dimensions are in metres. Written figures count, do not measure on the paper.",
    `Outer walls ${num((f.floors[0].openings.find((o) => o.outside)?.thickness ?? 0.23) * 1000, 0)} mm. Room sizes are between unplastered walls.`,
    `Plinth ${num(f.heights.plinth)} m above the ground at the road. Slabs ${num(f.heights.slab * 1000, 0)} mm.`,
    "Baths and toilets get a watertight floor and tiles or smooth cement up to at least 1 m.",
    s.drain === "septic" ? "Waste water goes to the septic tank and the soak pit." : s.drain === "sewer" ? "Waste water goes to the public sewer." : "",
    s.water === "both" ? "Water from the public supply and a borewell." : s.water === "borewell" ? "Water from a borewell." : s.water === "mains" ? "Water from the public supply." : "",
    s.rwh_litres || f.marks.some((m) => m.kind === "rwh") ? "Rain water from the roof goes through the rainwater pit into the ground." : "",
    "Drains, water pipes and foundations are shown in principle. The structural drawings count for concrete and steel.",
    ...own,
  ].filter(Boolean);
  return panel("notes", "Notes", (p) => {
    let y = 0;
    list.forEach((n, i) => {
      p.text(0, y + 2.3, `${i + 1}.`, { size: 2.3, layer: "P-TABLE" });
      y += p.words(5, y, n, 105, 2.3) + 1.2;
    });
  });
}

/** Rainwater pit, septic tank and soak pit, with the least sizes of the bye-laws. */
export function details(f: Facts, s: Setup): View[] {
  const out: View[] = [];
  const pen = () => new Pen(1000 / 50);
  const fill = { w: 0.3, fill: "#c9ced2" };
  const rwh = f.marks.find((m) => m.kind === "rwh");
  if (rwh || s.rwh_litres) {
    const p = pen();
    const w = rwh?.width ?? 1;
    const d = Math.max(1.5, s.rwh_litres ? s.rwh_litres / 1000 / ((Math.PI * w * w) / 4) : 1.5);
    const t = 0.1;
    p.rect("A-WALL", -t, -d, t, d, fill);
    p.rect("A-WALL", w, -d, t, d, fill);
    p.rect("A-SLAB", -t, 0, w + 2 * t, 0.08, { w: 0.3, fill: "#8c949a" });
    const layers: [number, string, string][] = [[0.3, "Coarse sand", "#efe6cf"], [0.3, "Gravel 6–10 mm", "#dcd8cf"], [0.4, "Broken stone 40–60 mm", "#c9c8c4"]];
    let y = -d;
    for (const [h, name, c] of [...layers].reverse()) {
      p.rect("P-FILL", 0, y, w, h, { w: 0.15, fill: c, ink: "#6d757c" });
      p.line("A-DIM", [w, y + h / 2], [w + 0.45, y + h / 2], { w: 0.13 });
      p.text(w + 0.5, y + h / 2 - p.u(0.7), name, { size: 1.9 });
      y += h;
    }
    p.line("P-DRAIN", [-0.7, -0.25], [0.1, -0.25], { w: 0.5, dash: "0.7 0.9" });
    p.text(-0.72, -0.2, "From the roof", { size: 1.8, at: "end" });
    p.line("P-DRAIN", [w - 0.1, -0.15], [w + 0.6, -0.15], { w: 0.5, dash: "0.7 0.9" });
    p.text(w + 0.65, -0.18, "Overflow to the drain", { size: 1.8 });
    p.line("A-GROUND", [-0.9, 0], [-t, 0], { w: 0.6 });
    p.line("A-GROUND", [w + t, 0], [w + 1.2, 0], { w: 0.6 });
    p.dim([-t, -d], [-t, 0], 7, { size: 1.9 });
    p.dim([0, -d], [w, -d], -5, { size: 1.9 });
    out.push(view("rwh", "Rainwater pit", "detail", 50, p, `${num(((Math.PI * w * w) / 4) * d * 1000, 0)} litres with filling`));
  }
  const tank = f.marks.find((m) => m.kind === "septic");
  if (s.drain === "septic" && tank) {
    const p = pen();
    const [L] = [Math.max(tank.width ?? 2.2, tank.depth ?? 1.1)];
    const B = Math.min(tank.width ?? 2.2, tank.depth ?? 1.1);
    const [t, wet, air] = [0.23, Math.max(1, 1 / Math.max((L - 0.46) * (B - 0.46), 0.3)), 0.3];
    const i = L - 2 * t;
    const D = wet + air;
    p.rect("A-WALL", 0, -D - 0.1, t, D + 0.1, fill);
    p.rect("A-WALL", L - t, -D - 0.1, t, D + 0.1, fill);
    p.rect("A-WALL", t + (i * 2) / 3 - 0.06, -D, 0.12, wet + 0.1, fill);
    p.rect("A-SLAB", 0, -D - 0.25, L, 0.15, { w: 0.3, fill: "#8c949a" });
    p.rect("A-SLAB", 0, -0.1, L, 0.1, { w: 0.3, fill: "#8c949a" });
    p.line("P-WATER", [t, -air], [L - t, -air], { w: 0.2, dash: "2 1" });
    p.text(t + 0.08, -air - p.u(2.6), "Water level", { size: 1.7 });
    for (const [x, a] of [[-0.3, 0.35], [L - t - 0.15, L + 0.3]]) p.line("P-DRAIN", [x, -air + (x < 0 ? 0.05 : 0)], [a, -air + (x < 0 ? 0.05 : 0)], { w: 0.5, dash: "0.7 0.9" });
    p.text(-0.35, -air + 0.08, "In", { size: 1.8, at: "end" });
    p.text(L + 0.34, -air - 0.02, "To the soak pit", { size: 1.8 });
    p.dim([t, -D], [L - t, -D], -8, { size: 1.9 });
    p.dim([0, -D], [0, -air], 6, { size: 1.9 });
    out.push(view("septic", "Septic tank", "detail", 50, p, `Inside ${num(i)} × ${num(B - 2 * t)} m, ${num(i * (B - 2 * t) * wet)} m³ of water`));
    const soak = f.marks.find((m) => m.kind === "soak");
    if (soak) {
      const q = pen();
      const w = Math.max(soak.width ?? 1.2, 0.9);
      const d = 1.5;
      q.rect("P-FILL", 0, -d, w, d - 0.25, { w: 0.3, fill: "#d8d6d1", ink: "#15191d" });
      q.rect("A-SLAB", -0.1, 0, w + 0.2, 0.08, { w: 0.3, fill: "#8c949a" });
      q.text(w / 2, -d / 2 - 0.1, "Brick bats", { size: 1.8, at: "middle" });
      q.line("P-DRAIN", [-0.5, -0.4], [w / 2, -0.4], { w: 0.5, dash: "0.7 0.9" });
      q.line("A-GROUND", [-0.6, 0], [-0.1, 0], { w: 0.6 });
      q.line("A-GROUND", [w + 0.1, 0], [w + 0.6, 0], { w: 0.6 });
      q.dim([0, -d], [w, -d], -5, { size: 1.9 });
      q.dim([w, 0], [w, -d], 6, { size: 1.9 });
      out.push(view("soak", "Soak pit", "detail", 50, q));
    }
  }
  return out;
}

export { shapesArea, siteScale, lim };
