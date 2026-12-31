// The file for eDCR scrutiny (DIGIT OBPS): one DXF, metres, fixed layer names,
// closed polylines and real dimensions. Rules read from the drawing manual of
// the Meghalaya OBPS and from the published source of the software.
import { Dxf } from "./dxf";
import { boxOf, dist } from "./geo";
import { stairFrame } from "./plans";
import type { Facts, Floor, P2, Ring, Room, Setup } from "./types";

const NAMES = ["FRONT_SETBACK", "SIDE_SETBACK1", "REAR_SETBACK", "SIDE_SETBACK2"];
/** Colour of a room by its use. */
const roomColour = (r: Room) => ({ pooja: 3, store: 4 })[r.kind] ?? 1;
const OPEN = ["balcony", "terrace", "duct", "verandah", "parking", "staircase", "lift", "passage", "lobby"];

/** What still has to be filled in before the portal will read the file. */
export function edcrGaps(f: Facts, s: Setup): string[] {
  const out: string[] = [];
  if (!s.roads.some((r) => r.side === 0 && r.width > 0)) out.push("Width of the road in front");
  if (f.north === null) out.push("Direction of north");
  if (f.outline.length !== 1) out.push("One building outline: this design has separate parts");
  if (f.spaces.some((q) => !q.strip)) out.push("Open space on every side: the building touches the edge of the plot");
  if (!s.ids.plot_no && !s.ids.survey_no) out.push("Number of the plot");
  if (!s.ids.ward) out.push("Ward");
  return out;
}

export function edcr(f: Facts, s: Setup): string {
  const d = new Dxf();
  const occupancy = s.colour ?? f.place.colour ?? 25;
  const plot = boxOf([f.plot.corners]);
  const B = "BLK_1";

  // ------------------------------------------------ the site, where it stands
  d.poly("PLOT_BOUNDARY", f.plot.corners);
  const foot = f.outline.map((q) => q[0]).sort((a, b) => b.length - a.length)[0];
  d.poly(`${B}_LVL_0_BLDG_FOOT_PRINT`, foot);
  for (const q of f.ground) {
    d.poly(`${B}_COVERED_AREA`, q[0], { color: occupancy });
    for (const h of q.slice(1)) d.poly(`${B}_COVERED_AREA_DEDUCT`, h, { color: occupancy });
  }
  for (const q of f.spaces) {
    const l = `${B}_LVL_0_${NAMES[q.side]}`;
    if (q.strip) d.poly(l, q.strip);
    // colour 2: the least distance as measured
    if (q.at && q.have) d.dim(l, q.at[0], q.at[1], 0.15, { color: 2 });
  }
  for (const e of f.plot.edges) {
    const r = s.roads.find((x) => x.side === e.side && x.width > 0);
    if (!r) continue;
    const u: P2 = [(e.b[0] - e.a[0]) / e.length, (e.b[1] - e.a[1]) / e.length];
    const out: P2 = [u[1], -u[0]];
    const go = (p: P2, k: number, w: number): P2 => [p[0] + u[0] * k + out[0] * w, p[1] + u[1] * k + out[1] * w];
    d.poly(d.layer("ROAD", 3), [go(e.a, -2, 0), go(e.b, 2, 0), go(e.b, 2, r.width), go(e.a, -2, r.width)]);
    const text = go(e.a, e.length / 2, r.width / 2);
    d.text("ROAD", text, `${r.name || "ROAD"} ${r.width.toFixed(2)} M WIDE`, 0.35, { at: "middle", rot: Math.abs(u[0]) > 0.7 ? 0 : 90 });
    // from the edge of the plot and of the house to the middle of the road
    const m = go(e.a, e.length * 0.25, 0);
    const l = "NOTIFIED_ROAD";
    d.dim(l, m, go(e.a, e.length * 0.25, r.width / 2), 0.2, { color: 1 });
    const near = f.spaces.find((x) => x.side === e.side)?.at;
    if (near) d.dim(l, near[0], [near[0][0] + out[0] * (dist(near[0], near[1]) + r.width / 2), near[0][1] + out[1] * (dist(near[0], near[1]) + r.width / 2)], -0.4, { color: 2 });
  }
  if (f.north !== null) {
    const c: P2 = [plot.x1 + 5, plot.y1 - 1];
    const a = ((90 - f.north) * Math.PI) / 180;
    const at = (r: number, k: number): P2 => [c[0] + Math.cos(a + k) * r, c[1] + Math.sin(a + k) * r];
    d.poly("NORTH_DIRECTION", [at(1.6, 0), at(1, 2.6), at(0.45, Math.PI), at(1, -2.6)]);
    d.mtext("NORTH_DIRECTION", at(2.1, 0), ["NORTH"], 0.3);
  }
  // sizes beside the plot, on a layer the software does not read
  for (const e of f.plot.edges) d.dim(d.layer("SITE_DIMENSION", 8), e.b, e.a, 1, { size: 0.2 });

  const well = f.marks.find((m) => m.kind === "borewell");
  let parked = 0;
  for (const m of f.marks) {
    const turned = m.turn % 2 === 1;
    const [w, h] = turned ? [m.depth ?? 1, m.width ?? 1] : [m.width ?? 1, m.depth ?? 1];
    const box: Ring = [[m.x - w / 2, m.y - h / 2], [m.x + w / 2, m.y - h / 2], [m.x + w / 2, m.y + h / 2], [m.x - w / 2, m.y + h / 2]];
    if (m.kind === "car") {
      parked++;
      d.poly("PARKING_SLOT", box, { color: occupancy });
      if (!within(m, f)) d.poly("OPEN_PARKING", box, { color: occupancy });
    } else if (m.kind === "two-wheeler") d.poly("TWO_WHEELER_PARKING", box, { color: occupancy });
    else if (m.kind === "rwh") d.poly("RWH", box);
    else if (m.kind === "septic") {
      d.poly("SEPTIC_TANK", box);
      const wall = nearest([m.x, m.y], foot);
      const from = nearest(wall, box);
      if (dist(from, wall) > 0.05) d.dim("SEPTIC_TANK", from, wall, 0.2, { color: 2 });
      if (well) {
        const e = nearest([well.x, well.y], box);
        if (dist(e, [well.x, well.y]) > 0.05) d.dim("SEPTIC_TANK", e, [well.x, well.y], 0.2, { color: 1 });
      }
    } else if (m.kind === "waste") d.poly("WASTE_DISPOSAL", box, { color: 2 });
    else if (m.kind === "gate" || m.kind === "wicket") d.poly(d.layer("GATE_PLAN", 4), box);
    else if (m.kind === "borewell") d.circle(d.layer("WELL_PLAN", 5), [m.x, m.y], w / 2);
    else if (m.kind === "tree") d.circle("PLANTATION_TREECOVER", [m.x, m.y], w / 2);
    else d.poly(d.layer("SITE_OBJECTS", 8), box);
  }
  const litres = s.rwh_litres ?? 0;
  if (litres > 0) d.mtext("RWH", [plot.x0, plot.y1 + 1.2], [`RWH_CAPACITY_L=${Math.round(litres)}`], 0.25);
  if (s.drain === "sewer" || s.water) {
    // the lines that serve the house, along the wider side
    const right = (f.spaces[1]?.have ?? 0) >= (f.spaces[3]?.have ?? 0);
    const g = boxOf([foot]);
    const lane = (r: boolean) => (r ? (g.x1 + plot.x1) / 2 : (g.x0 + plot.x0) / 2);
    const end = f.plot.edges.find((e) => e.side === 0);
    const y0 = end ? Math.min(end.a[1], end.b[1]) : plot.y0;
    if (s.drain === "sewer") d.poly("UTILITY_SUPPLY_LINE", [[lane(right), (g.y0 + g.y1) / 2], [lane(right), y0]], { closed: false, color: 48 });
    if (s.water && s.water !== "borewell") d.poly("UTILITY_SUPPLY_LINE", [[lane(!right), y0], [lane(!right), g.y0]], { closed: false, color: 2 });
  }
  if (s.solar) {
    const r = f.floors[f.floors.length - 1].roof[0]?.[0] ?? foot;
    const b = boxOf([r]);
    d.poly("SOLAR_WATER_HEATER", [[b.x0 + 0.6, b.y1 - 2.6], [b.x0 + 2.6, b.y1 - 2.6], [b.x0 + 2.6, b.y1 - 0.6], [b.x0 + 0.6, b.y1 - 0.6]]);
  }

  // ------------------------------------------------ one plan for each floor
  const all = boxOf([foot, f.plot.corners]);
  const wide = all.x1 - all.x0;
  let ox = all.x1 + 16 - all.x0;
  const clear = (z: number) => z - f.heights.slab;
  for (const fl of f.floors)
    for (const st of fl.storeys) {
      floor(d, f, fl, st, ox, occupancy, clear(st.height));
      ox += wide + 14;
    }
  // the roof as its own floor
  const top = f.floors[f.floors.length - 1];
  const n = top.storeys[top.storeys.length - 1].number + 1;
  for (const q of top.covered) d.poly(`${B}_FLR_${n}_ROOF_AREA`, q[0].map((p): P2 => [p[0] + ox, p[1]]));
  d.text(d.layer("PLAN_TEXT", 7), [ox + all.x0, all.y0 - 1.4], "TERRACE", 0.4);
  ox += wide + 14;

  // ------------------------------------------------ heights, beside a section
  const x = ox;
  const h = f.heights;
  const body = d.layer("SECTION_PLAN", 8);
  d.line(d.layer("GROUND_LINE", 34), [x - 2, 0], [x + 16, 0]);
  for (const fl of f.floors) for (const st of fl.storeys) d.poly(body, [[x, st.z], [x + 9, st.z], [x + 9, st.z - h.slab], [x, st.z - h.slab]]);
  d.poly(body, [[x, h.roof], [x + 9, h.roof], [x + 9, h.roof - h.slab], [x, h.roof - h.slab]]);
  for (const [a, w] of [[x, 0.23], [x + 8.77, 0.23]]) d.poly(body, [[a, 0], [a + w, 0], [a + w, h.roof + h.parapet], [a, h.roof + h.parapet]]);
  const high = (l: string, z0: number, z1: number, at: number, color?: number) => z1 - z0 > 0.02 && d.dim(l, [x + 9, z0], [x + 9, z1], -at, { color });
  high(`${B}_HT_OF_BLDG`, 0, h.without_stilt ?? h.roof, 4.6);
  high(`${B}_PLINTH_HEIGHT`, 0, h.plinth, 0.6);
  high(`${B}_PARAPET_HT`, h.roof, h.roof + h.parapet, 0.6);
  if (h.mumty) high(`${B}_MUMTY_HT`, h.roof, h.roof + h.mumty, 2);
  for (const fl of f.floors) for (const st of fl.storeys) high(`${B}_FLR_${st.number}_FLOOR_HEIGHT`, st.z, st.z + st.height, 2);

  // ------------------------------------------------ what the plan is about
  const yes = (v: boolean) => (v ? "YES" : "NO");
  const front = s.roads.find((r) => r.side === 0);
  const id = (k: string) => (s.ids[k] ?? "").trim();
  const info: [string, string | number | null | undefined][] = [
    ["PLOT_NO", id("plot_no") || id("survey_no")],
    ["KHATA_NO", id("khata_no")],
    ["MAUZA", id("village")],
    ["LOCALITY_NAME", id("layout") || id("address")],
    ["WARD_NO", id("ward")],
    ["CITY_TOWN", id("city") || f.place.name],
    ["DISTRICT", id("district")],
    ["LATITUDE", id("lat")],
    ["LONGITUDE", id("lon")],
    ["PLOT_AREA_M2", f.plot.area.toFixed(2)],
    ["AVG_PLOT_DEPTH", f.plot.depth.toFixed(2)],
    ["AVG_PLOT_WIDTH", f.plot.width.toFixed(2)],
    ["ROAD_WIDTH", front?.width ? front.width.toFixed(2) : ""],
    ["ACCESS_WIDTH_M", front?.width ? front.width.toFixed(2) : ""],
    ["LAND_USE_ZONE", id("zone") || (f.usage === "commercial" ? "COMMERCIAL" : "RESIDENTIAL")],
    ["SINGLE_FAMILY_BLDG", yes(f.totals.units <= 1 && f.usage === "single")],
    ["RWH_DECLARED", yes(litres > 0 || f.marks.some((m) => m.kind === "rwh"))],
    ["DEPTH_CUTTING_MORE_THAN_1.5_M", yes(h.foundation > 1.5)],
    ["CRZ", id("crz")],
    ["SECURITY_ZONE", id("security_zone")],
    ["SEISMIC_ZONE", id("seismic_zone")],
    ["BUILDING_NEAR_MONUMENT", id("near_monument")],
    ["BUILDING_NEAR_GOVT_BLDG", id("near_govt")],
    ["BUILDING_NEAR_TO_RIVER", id("near_river")],
    ["NO_OF_CAR_PARKING", parked || ""],
  ];
  // unknown answers stay out: the portal then asks for them by name
  d.mtext("PLAN_INFO", [plot.x0, plot.y0 - 9 - (front?.width ?? 0)], info.filter(([, v]) => v !== null && v !== undefined && v !== "").map(([k, v]) => `${k}=${String(v).toUpperCase().replace(/[;\\{}=]/g, " ")}`), 0.35);
  return d.out();
}

function within(m: { x: number; y: number }, f: Facts) {
  const b = boxOf(f.ground.map((q) => q[0]));
  return m.x > b.x0 && m.x < b.x1 && m.y > b.y0 && m.y < b.y1;
}

/** The point of an outline closest to p. */
function nearest(p: P2, r: Ring): P2 {
  let best: P2 = r[0];
  r.forEach((a, i) => {
    const b = r[(i + 1) % r.length];
    const L2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 || 1;
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / L2));
    const q: P2 = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    if (dist(p, q) < dist(p, best)) best = q;
  });
  return best;
}

function floor(d: Dxf, f: Facts, fl: Floor, st: Floor["storeys"][number], ox: number, occupancy: number, height: number) {
  const L = `BLK_1_FLR_${st.number}`;
  const at = (p: P2): P2 => [p[0] + ox, p[1]];
  const ring = (r: Ring) => r.map(at);
  const wall = d.layer("WALL_PLAN", 8);
  for (const q of fl.walls) for (const r of q) d.poly(wall, ring(r));
  for (const c of fl.columns) d.poly(d.layer("COLUMN_PLAN", 252), ring(c));
  for (const o of fl.openings) {
    const u: P2 = [(o.b[0] - o.a[0]) / o.width, (o.b[1] - o.a[1]) / o.width];
    const n: P2 = [-u[1] * (o.thickness / 2), u[0] * (o.thickness / 2)];
    const l = d.layer(o.kind === "door" || o.kind === "opening" ? "DOOR_PLAN" : "WINDOW_PLAN", o.kind === "door" ? 4 : 5);
    d.poly(l, ring([[o.a[0] + n[0], o.a[1] + n[1]], [o.b[0] + n[0], o.b[1] + n[1]], [o.b[0] - n[0], o.b[1] - n[1]], [o.a[0] - n[0], o.a[1] - n[1]]]));
    d.text(l, at([(o.a[0] + o.b[0]) / 2, (o.a[1] + o.b[1]) / 2 + 0.2]), o.tag, 0.1, { at: "middle" });
  }
  for (const q of fl.covered) {
    d.poly(`${L}_BLT_UP_AREA`, ring(q[0]), { color: occupancy });
    for (const h of q.slice(1)) d.poly(`${L}_BLT_UP_AREA_DEDUCT`, ring(h), { color: occupancy });
  }
  const b = boxOf(fl.covered.map((q) => q[0]));
  const words = d.layer("PLAN_TEXT", 7);
  d.text(words, at([b.x0, b.y0 - 1.4]), `${st.name.toUpperCase()} PLAN`, 0.4);
  // clear heights stand in a row beside the plan, each with its room below
  let k = 0;
  const tall = (layer: string, name: string, color?: number) => {
    const x = b.x1 + 1.6 + k * 0.75;
    d.dim(layer, at([x, b.y0]), at([x, b.y0 + height]), 0.15, { color });
    d.text(words, at([x + 0.1, b.y0 - 0.25]), name, 0.12, { rot: -60 });
    k++;
  };
  let no = 0;
  for (const r of fl.rooms) {
    const name = (r.name || r.kind).toUpperCase();
    d.text(words, at([r.clear[0] + r.clear[2] / 2, r.clear[1] + r.clear[3] / 2 + 0.12]), name, 0.13, { at: "middle" });
    const [x, y, w, h] = r.clear;
    const width = (layer: string, color?: number) => (w <= h ? d.dim(layer, at([x, y + h * 0.28]), at([x + w, y + h * 0.28]), 0.01, { color }) : d.dim(layer, at([x + w * 0.28, y]), at([x + w * 0.28, y + h]), 0.01, { color }));
    if (r.kind === "kitchen") {
      const c = r.joined.some((j) => fl.rooms[j]?.kind === "dining") ? 5 : 1;
      d.poly(`${L}_KITCHEN`, ring(r.polygon), { color: c });
      width(`${L}_KITCHEN`, 2);
      tall(`${L}_KITCHEN`, name, 1);
    } else if (r.kind === "toilet" || r.kind === "bathroom") {
      const l = `${L}_${r.wet === "wc" ? "WC" : r.wet === "bath" ? "BATH" : "WC_BATH"}`;
      d.poly(l, ring(r.polygon), { color: 1 });
      width(`${l}_HT`, 2);
      tall(`${l}_HT`, name, 1);
    } else if (r.kind === "parking") d.poly(`${L}_COVERED_PARKING`, ring(r.polygon), { color: occupancy });
    else if (r.kind === "balcony") d.poly(`${L}_BALCONY_1`, ring(r.polygon));
    else if (r.kind === "lift") d.poly(`${L}_LIFT_1`, ring(r.polygon), { color: 1 });
    else if (!OPEN.includes(r.kind)) {
      no++;
      const l = `${L}_REGULAR_ROOM_${no}`;
      const c = roomColour(r);
      d.poly(l, ring(r.polygon), { color: c });
      width(l, 2);
      tall(l, name, c);
      const own = fl.rooms.indexOf(r);
      let v = 0;
      for (const o of fl.openings) {
        if (!o.outside || !["window", "ventilator", "sliding_door"].includes(o.kind) || !o.rooms.includes(own)) continue;
        v++;
        // length × height: the opening in the wall, and its height
        const u: P2 = [(o.b[0] - o.a[0]) / o.width, (o.b[1] - o.a[1]) / o.width];
        const n: P2 = [-u[1] * (o.thickness / 2), u[0] * (o.thickness / 2)];
        const lv = `${l}_LIGHT_VENTILATION_${v}`;
        d.poly(lv, ring([[o.a[0] + n[0], o.a[1] + n[1]], [o.b[0] + n[0], o.b[1] + n[1]], [o.b[0] - n[0], o.b[1] - n[1]], [o.a[0] - n[0], o.a[1] - n[1]]]));
        const hx = b.x0 - 1.4 - v * 0.6 - no * 0.02;
        d.dim(lv, at([hx, b.y0 + no * 2.2]), at([hx, b.y0 + no * 2.2 + o.height]), 0.1);
      }
    }
  }
  let widest = 0;
  for (const o of fl.openings) if (o.outside && o.kind === "door") widest = Math.max(widest, o.width);
  if (st.number === 0 && widest) d.dim(`${L}_EXIT_WIDTH_DOOR`, at([b.x0, b.y0 - 0.9]), at([b.x0 + widest, b.y0 - 0.9]), 0.1);
  fl.stairs.forEach((q, i) => {
    if (!q.up) return;
    const l = `${L}_STAIR_${i + 1}`;
    const { short, long, at: on, start, top } = stairFrame(q);
    const quad = (t0: number, t1: number, c0: number, c1: number): Ring => ring([on(t0, c0), on(t1, c0), on(t1, c1), on(t0, c1)]);
    d.poly(l, quad(0, long, 0, short));
    d.mtext(l, at([q.x + 0.1, q.y + q.h + 0.3]), [`FLR_HT_M=${st.height.toFixed(2)}`], 0.12);
    const per = Math.ceil(q.risers / q.flights);
    for (let m = 0; m < Math.min(q.flights, 2); m++) {
      const [c0, c1] = m === 0 ? [0, q.width] : [short - q.width, short];
      const fl1 = `${l}_FLIGHT_${m + 1}`;
      d.poly(fl1, quad(start, top, c0, c1));
      const here = m === 0 ? per : q.risers - per;
      for (let j = 0; j < here; j++) d.line(fl1, at(on(Math.min(start + (j * q.tread) / 1000, top), c0)), at(on(Math.min(start + (j * q.tread) / 1000, top), c1)));
      d.dim(fl1, at(on(start, c0 + 0.08)), at(on(top, c0 + 0.08)), 0.01, { color: 1 });
      d.dim(fl1, at(on(start + 0.12, c0)), at(on(start + 0.12, c1)), 0.01, { color: 2 });
    }
    const la = `${l}_LANDING_1`;
    d.poly(la, quad(top, long, 0, short));
    d.dim(la, at(on(top + 0.1, 0)), at(on(top + 0.1, short)), 0.01, { color: 1 });
    d.dim(la, at(on(top, 0.1)), at(on(long, 0.1)), 0.01, { color: 2 });
    if (st.number === 0) d.dim(`${L}_EXIT_WIDTH_STAIR`, at(on(start - 0.15, 0)), at(on(start - 0.15, q.width)), 0.1);
  });
}
