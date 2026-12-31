// A start for AutoDCR in Maharashtra: our plans on the PreDCR layers with a
// name inside each closed line. The "Mark" steps exist only inside PreDCR, so
// the architect finishes there.
import { Dxf } from "./dxf";
import { boxOf } from "./geo";
import { stairFrame } from "./plans";
import type { Facts, P2, Ring, Setup } from "./types";

const ORD = ["GROUND", "FIRST", "SECOND", "THIRD", "FOURTH", "FIFTH", "SIXTH", "SEVENTH", "EIGHTH", "NINTH", "TENTH"];
const floorName = (n: number, stilt: boolean) => (n < 0 ? `BASEMENT ${-n} FLOOR PLAN` : stilt && n === 0 ? "STILT FLOOR PLAN" : `${ORD[stilt ? n : n] ?? `${n}TH`} FLOOR PLAN`);
const LIST: Record<string, number> = { "_Main Plot": 7, "_Main Road": 3, _PropWork: 1, _Building: 6, _Floor: 4, _FloorInSection: 4, _Section: 6, _ResiFSI: 2, _CommFSI: 2, "_Carpet area": 30, _Room: 5, _Door: 140, _Window: 150, _Staircase: 3, _Liftwell: 32, _Parking: 40, _Balcony: 60, _Terrace: 70, _Tank: 150, _Column: 8, _Void: 9, _Tree: 94, "_Ground Level": 34, "_Section Line": 1, _Substructure: 50, _PrintAdditionalDetail: 8 };

export function predcr(f: Facts, s: Setup): string {
  const d = new Dxf();
  for (const [n, c] of Object.entries(LIST)) d.layer(n, c);
  const fsi = f.usage === "commercial" ? "_CommFSI" : "_ResiFSI";
  const stilt = f.heights.without_stilt !== null;
  const plot = boxOf([f.plot.corners]);
  /** A closed line and its name inside, on the same layer. */
  const named = (layer: string, r: Ring, name: string, at?: P2, size = 0.2) => {
    d.poly(layer, r);
    const b = boxOf([r]);
    d.text(layer, at ?? [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2], name.toUpperCase(), size, { at: "middle" });
  };
  const rect = (x: number, y: number, w: number, h: number): Ring => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
  // one point that all floors share: the stair, else the middle of the house
  const g = boxOf(f.ground.map((q) => q[0]));
  const st0 = f.floors.flatMap((x) => x.stairs)[0];
  const common: P2 = st0 ? [st0.x + st0.w / 2, st0.y + st0.h / 2] : [(g.x0 + g.x1) / 2, (g.y0 + g.y1) / 2];

  named("_Main Plot", f.plot.corners, `PLOT NO. ${s.ids.plot_no?.trim() || s.ids.survey_no?.trim() || "1"}`, [plot.x0 + 1.5, plot.y0 + 0.4]);
  for (const e of f.plot.edges) {
    const r = s.roads.find((x) => x.side === e.side && x.width > 0);
    if (!r) continue;
    const u: P2 = [(e.b[0] - e.a[0]) / e.length, (e.b[1] - e.a[1]) / e.length];
    const go = (p: P2, k: number, w: number): P2 => [p[0] + u[0] * k + u[1] * w, p[1] + u[1] * k - u[0] * w];
    named("_Main Road", [go(e.a, -3, 0), go(e.b, 3, 0), go(e.b, 3, r.width), go(e.a, -3, r.width)], `${r.width.toFixed(2)}M WIDE ${r.name || "ROAD"}`, undefined, 0.35);
  }
  for (const q of f.outline) named("_PropWork", q[0], "A (HOUSE)", undefined, 0.3);
  for (const l of [fsi, "_Floor"]) d.circle(l, common, 0.1);
  let tank = 0;
  let car = 0;
  for (const m of f.marks) {
    const [w, h] = m.turn % 2 ? [m.depth ?? 1, m.width ?? 1] : [m.width ?? 1, m.depth ?? 1];
    const box = rect(m.x - w / 2, m.y - h / 2, w, h);
    if (m.kind === "sump") named("_Tank", box, `TANK-${++tank} (U/G)`, undefined, 0.12);
    else if (m.kind === "car") named("_Parking", box, `${++car}`, undefined, 0.25);
    else if (m.kind === "tree") d.circle("_Tree", [m.x, m.y], w / 2);
    else if (["septic", "soak", "rwh", "meter", "transformer"].includes(m.kind)) named("_Substructure", box, { septic: "SEPTIC TANK", soak: "SOAK PIT", rwh: "RAIN WATER PIT", meter: "METER", transformer: "TRANSFORMER" }[m.kind as "septic"], undefined, 0.12);
  }

  // the building: every floor and the section inside one line
  const all = boxOf(f.floors.flatMap((x) => x.covered.map((q) => q[0])));
  const W = all.x1 - all.x0;
  const H = all.y1 - all.y0;
  let ox = plot.x1 + 20 - all.x0;
  const left = ox + all.x0 - 3;
  const numbers: number[] = [];
  for (const fl of f.floors)
    for (const st of fl.storeys) {
      numbers.push(st.number);
      const at = (p: P2): P2 => [p[0] + ox, p[1]];
      const ring = (r: Ring) => r.map(at);
      const b = boxOf(fl.covered.map((q) => q[0]));
      // outside of everything on this floor
      if (fl.covered.length === 1) d.poly("_Floor", ring(fl.covered[0][0]));
      else d.poly("_Floor", ring(rect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0)));
      d.text("_Floor", at([(b.x0 + b.x1) / 2, b.y0 + 0.06]), floorName(st.number, stilt), 0.1, { at: "middle" });
      d.circle(fsi, at(common), 0.1);
      for (const q of fl.covered) {
        d.poly(fsi, ring(q[0]));
        for (const h of q.slice(1)) named("_Void", ring(h), "VOID", undefined, 0.12);
      }
      for (const c of fl.columns) d.poly("_Column", ring(c));
      for (const q of fl.walls) for (const r of q) d.poly("_PrintAdditionalDetail", ring(r));
      let n = 0;
      for (const r of fl.rooms) {
        n++;
        const name = `${(r.name || r.kind).toUpperCase()}-${n}`;
        const layer = r.kind === "parking" ? "_Parking" : r.kind === "balcony" ? "_Balcony" : r.kind === "terrace" ? "_Terrace" : r.kind === "lift" ? "_Liftwell" : r.kind === "duct" ? "_Void" : "_Room";
        if (r.kind !== "staircase") named(layer, ring(r.polygon), name, at([r.clear[0] + r.clear[2] / 2, r.clear[1] + r.clear[3] / 2]), 0.13);
      }
      for (const o of fl.openings) {
        const u: P2 = [(o.b[0] - o.a[0]) / o.width, (o.b[1] - o.a[1]) / o.width];
        const k: P2 = [-u[1] * (o.thickness / 2), u[0] * (o.thickness / 2)];
        const box: Ring = [[o.a[0] + k[0], o.a[1] + k[1]], [o.b[0] + k[0], o.b[1] + k[1]], [o.b[0] - k[0], o.b[1] - k[1]], [o.a[0] - k[0], o.a[1] - k[1]]];
        named(o.kind === "door" || o.kind === "opening" ? "_Door" : "_Window", ring(box), o.tag, undefined, 0.06);
      }
      fl.stairs.forEach((q, i) => {
        named("_Staircase", ring(rect(q.x, q.y, q.w, q.h)), `STAIRCASE-${i + 1}`, undefined, 0.12);
        const { short, at: on, start, top } = stairFrame(q);
        const per = Math.ceil(q.risers / q.flights);
        const open = (a: P2, c: P2) => d.poly("_Staircase", [at(a), at(c)], { closed: false });
        for (const [c0, c1] of [[0, q.width], [short - q.width, short]]) for (let j = 0; j < per; j++) open(on(Math.min(start + (j * q.tread) / 1000, top), c0), on(Math.min(start + (j * q.tread) / 1000, top), c1));
        open(on(top + 0.02, 0), on(top + 0.02, short));
      });
      ox += W + 5;
    }
  // the roof
  const top = f.floors[f.floors.length - 1];
  const at = (p: P2): P2 => [p[0] + ox, p[1]];
  for (const q of top.covered.slice(0, 1)) {
    const r = q[0].map(at);
    d.poly("_Floor", r);
    const b = boxOf([r]);
    d.text("_Floor", [(b.x0 + b.x1) / 2, b.y0 + 0.4], "TERRACE FLOOR", 0.2, { at: "middle" });
    d.circle(fsi, at(common), 0.1);
    if (f.mumty) named("_Staircase", f.mumty.map(at), "STAIRCASE-1", undefined, 0.12);
    named("_Tank", rect(b.x1 - 2.4, b.y1 - 2, 1.5, 1.2), "TANK-1 (O/H)", undefined, 0.1);
  }
  ox += W + 7;
  // the section, storey by storey
  const h = f.heights;
  const [sx, wide] = [ox + all.x0, Math.max(H, 6)];
  const up = h.roof + Math.max(h.mumty ?? 0, h.parapet) + 1;
  d.poly("_Section", rect(sx - 1.2, -h.foundation - 0.5, wide + 2.4, up + h.foundation + 1));
  d.text("_Section", [sx + wide / 2, -h.foundation - 0.3], "SECTION", 0.25, { at: "middle" });
  d.poly("_Ground Level", [[sx - 1, 0], [sx + wide + 1, 0]], { closed: false });
  for (const fl of f.floors) for (const st of fl.storeys) named("_FloorInSection", rect(sx, st.z, wide, st.height), floorName(st.number, stilt));
  if (h.mumty) named("_FloorInSection", rect(sx, h.roof, wide, h.mumty), "TERRACE FLOOR");
  const right = sx + wide + 3;
  const low = Math.min(all.y0, -h.foundation - 0.5) - 3;
  const high = Math.max(all.y1, up) + 3;
  d.poly("_Building", rect(left, low, right - left, high - low));
  d.text("_Building", [left + 1.5, low + 0.6], "A (HOUSE)", 0.5);
  return d.out();
}
