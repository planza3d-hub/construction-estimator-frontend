// Writes DXF files (AutoCAD 2000) that every CAD program and the scrutiny
// software of the authorities can read. One unit is one metre.
import { LAYERS, type Prim, type View } from "./pen";
import type { P2, Ring } from "./types";

type Pair = [number, string | number];
const r6 = (n: number) => Math.round(n * 1e6) / 1e6 + 0;
const p6 = (p: P2): P2 => [r6(p[0]), r6(p[1])];
/** Other than plain letters: written as CAD programs expect it. */
const PLAIN: [RegExp, string][] = [[/m²/g, "sq m"], [/m³/g, "cu m"], [/×/g, "x"], [/[–−]/g, "-"], [/[‘’]/g, "'"], [/±/g, "%%p"], [/ · /g, ", "]];
const cad = (s: string) => PLAIN.reduce((t, [a, b]) => t.replace(a, b), s).replace(/[\r\n]+/g, " ").replace(/[^\x20-\x7e]/g, (c) => `\\U+${c.charCodeAt(0).toString(16).toUpperCase().padStart(4, "0")}`);

/** CAD line types, metres at 1:100. */
const TYPES: Record<string, number[]> = { CONTINUOUS: [], DASHED: [0.3, -0.15], DOTTED: [0.02, -0.12], DASHDOT: [0.6, -0.12, 0.05, -0.12] };
const typeOf = (dash?: string) => (!dash ? "CONTINUOUS" : dash.split(" ").length > 2 ? "DASHDOT" : Number(dash.split(" ")[0]) <= 0.7 ? "DOTTED" : "DASHED");
const LW = [0, 5, 9, 13, 15, 18, 20, 25, 30, 35, 40, 50, 53, 60, 70, 80, 90, 100];
const lw = (mm: number) => LW.reduce((a, b) => (Math.abs(b - mm * 100) < Math.abs(a - mm * 100) ? b : a), 0);

export interface Look {
  color?: number;
  closed?: boolean;
  dash?: string;
  w?: number;
}

export class Dxf {
  private next = 0x100;
  private body: Pair[] = [];
  private blocks: { name: string; rec: string; body: (owner: string) => Pair[] }[] = [];
  private layers = new Map<string, number>([["0", 7]]);
  readonly model = "1F";
  private box = [Infinity, Infinity, -Infinity, -Infinity];

  private h() {
    return (this.next++).toString(16).toUpperCase();
  }
  layer(name: string, color = 7) {
    if (!this.layers.has(name)) this.layers.set(name, color);
    return name;
  }
  private see(p: P2) {
    this.box = [Math.min(this.box[0], p[0]), Math.min(this.box[1], p[1]), Math.max(this.box[2], p[0]), Math.max(this.box[3], p[1])];
  }
  private head(type: string, layer: string, owner: string, o: Look = {}): Pair[] {
    this.layer(layer);
    const v: Pair[] = [[0, type], [5, this.h()], [330, owner], [100, "AcDbEntity"], [8, layer]];
    if (o.dash) v.push([6, typeOf(o.dash)]);
    if (o.color) v.push([62, o.color]);
    if (o.w) v.push([370, lw(o.w)]);
    return v;
  }
  poly(layer: string, pts: Ring, o: Look = {}) {
    // no point twice, and a closed line does not repeat its first point
    let q = pts.map(p6).filter((p, i, l) => i === 0 || Math.hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1]) > 1e-4);
    const closed = o.closed ?? true;
    if (closed && q.length > 2 && Math.hypot(q[0][0] - q[q.length - 1][0], q[0][1] - q[q.length - 1][1]) < 1e-4) q = q.slice(0, -1);
    if (q.length < 2) return;
    this.body.push(...this.head("LWPOLYLINE", layer, this.model, o), [100, "AcDbPolyline"], [90, q.length], [70, closed ? 1 : 0], [43, 0]);
    for (const p of q) this.see(p), this.body.push([10, p[0]], [20, p[1]]);
  }
  line(layer: string, a: P2, b: P2, o: Look = {}) {
    [a, b] = [p6(a), p6(b)];
    this.see(a), this.see(b);
    this.body.push(...this.head("LINE", layer, this.model, o), [100, "AcDbLine"], [10, a[0]], [20, a[1]], [30, 0], [11, b[0]], [21, b[1]], [31, 0]);
  }
  circle(layer: string, c: P2, r: number, o: Look = {}) {
    c = p6(c);
    this.see([c[0] - r, c[1] - r]), this.see([c[0] + r, c[1] + r]);
    this.body.push(...this.head("CIRCLE", layer, this.model, o), [100, "AcDbCircle"], [10, c[0]], [20, c[1]], [30, 0], [40, r6(r)]);
  }
  /** Filled area. */
  solid(layer: string, rings: Ring[], color: number) {
    this.body.push(...this.head("HATCH", layer, this.model, { color }), [100, "AcDbHatch"], [10, 0], [20, 0], [30, 0], [210, 0], [220, 0], [230, 1], [2, "SOLID"], [70, 1], [71, 0], [91, rings.length]);
    rings.forEach((r, i) => {
      this.body.push([92, i ? 18 : 3], [72, 0], [73, 1], [93, r.length]);
      for (const p of r.map(p6)) this.body.push([10, p[0]], [20, p[1]]);
      this.body.push([97, 0]);
    });
    this.body.push([75, 0], [76, 1], [98, 0]);
  }
  /** height: of the capital letters, m. */
  text(layer: string, at: P2, s: string, height: number, o: Look & { rot?: number; at?: "start" | "middle" | "end" } = {}) {
    if (!s) return;
    at = p6(at);
    this.see(at);
    this.body.push(...this.head("TEXT", layer, this.model, { color: o.color }), [100, "AcDbText"], [10, at[0]], [20, at[1]], [30, 0], [40, r6(height)], [1, cad(s)], [50, r6(o.rot ?? 0)], [7, "STANDARD"]);
    if (o.at && o.at !== "start") this.body.push([72, o.at === "middle" ? 1 : 2], [11, at[0]], [21, at[1]], [31, 0]);
    this.body.push([100, "AcDbText"]);
  }
  /** Several lines in one text. */
  mtext(layer: string, at: P2, lines: string[], height: number, o: Look = {}) {
    at = p6(at);
    this.see(at);
    this.body.push(...this.head("MTEXT", layer, this.model, o), ...this.words(at, lines, height, 1, 0));
  }
  private words(at: P2, lines: string[], height: number, attach: number, rot: number): Pair[] {
    const s = lines.map(cad).join("\\P");
    const v: Pair[] = [[100, "AcDbMText"], [10, at[0]], [20, at[1]], [30, 0], [40, r6(height)], [41, 0], [71, attach], [72, 5]];
    for (let i = 0; i < s.length; i += 250) v.push([i + 250 >= s.length ? 1 : 3, s.slice(i, i + 250)]);
    v.push([7, "STANDARD"], [50, r6(rot)]);
    return v;
  }
  /**
   * An aligned dimension with its picture: two equal lines out, one line
   * between, arrows and the figure. Scrutiny software reads the picture.
   */
  dim(layer: string, a: P2, b: P2, off: number, o: { color?: number; size?: number } = {}): string {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const u: P2 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
    const n: P2 = [-u[1], u[0]];
    const size = o.size ?? 0.1;
    const s = off < 0 ? -1 : 1;
    const go = (p: P2, k: number): P2 => p6([p[0] + n[0] * k, p[1] + n[1] * k]);
    [a, b] = [p6(a), p6(b)];
    const p = go(a, off);
    let q = go(b, off);
    // half a centimetre may be rounded either way: half a millimetre more decides it
    const cm = Math.hypot(q[0] - p[0], q[1] - p[1]) * 100;
    if (Math.abs(cm - Math.floor(cm) - 0.5) < 0.02) q = p6([q[0] + u[0] * 0.0005, q[1] + u[1] * 0.0005]);
    // the figure is the length of the line as it is written into the file
    const text = Math.hypot(q[0] - p[0], q[1] - p[1]).toFixed(2);
    const name = `*D${this.blocks.length + 1}`;
    const m: P2 = p6([(p[0] + q[0]) / 2 + n[0] * size * 0.95 * s, (p[1] + q[1]) / 2 + n[1] * size * 0.95 * s]);
    let rot = (Math.atan2(u[1], u[0]) * 180) / Math.PI;
    if (rot > 90.01 || rot <= -89.99) rot += rot > 0 ? -180 : 180;
    const rec = this.h();
    this.layer(layer);
    // lines out of 0.30 m, or longer when the dimension stands further away
    const out = Math.max(0.3, Math.abs(off));
    this.blocks.push({
      name,
      rec,
      body: (owner) => {
        const line = (x: P2, y: P2): Pair[] => [...this.head("LINE", layer, owner), [100, "AcDbLine"], [10, x[0]], [20, x[1]], [30, 0], [11, y[0]], [21, y[1]], [31, 0]];
        const ar = Math.min(size * 0.9, L / 3);
        const arrow = (e: P2, k: number): Pair[] => {
          const c: P2 = [e[0] + u[0] * ar * k, e[1] + u[1] * ar * k];
          const [x, y] = [p6([c[0] + n[0] * ar * 0.17, c[1] + n[1] * ar * 0.17]), p6([c[0] - n[0] * ar * 0.17, c[1] - n[1] * ar * 0.17])];
          return [...this.head("SOLID", layer, owner), [100, "AcDbTrace"], [10, x[0]], [20, x[1]], [30, 0], [11, y[0]], [21, y[1]], [31, 0], [12, e[0]], [22, e[1]], [32, 0], [13, e[0]], [23, e[1]], [33, 0]];
        };
        const [e0, e1] = [go(a, s * (Math.abs(off) + 0.05)), go(b, s * (Math.abs(off) + 0.05))];
        const [f0, f1] = [go(e0, -s * out), go(e1, -s * out)];
        return [...line(f0, e0), ...line(f1, e1), ...line(p, q), ...arrow(p, 1), ...arrow(q, -1), ...this.head("MTEXT", layer, owner), ...this.words(m, [text], size, 5, rot)];
      },
    });
    for (const x of [a, b, p, q]) this.see(x);
    this.body.push(...this.head("DIMENSION", layer, this.model, { color: o.color }), [100, "AcDbDimension"], [2, name], [10, q[0]], [20, q[1]], [30, 0], [11, m[0]], [21, m[1]], [31, 0], [70, 33], [71, 5], [42, r6(Math.hypot(q[0] - p[0], q[1] - p[1]))], [3, "STANDARD"], [100, "AcDbAlignedDimension"], [13, a[0]], [23, a[1]], [33, 0], [14, b[0]], [24, b[1]], [34, 0]);
    return text;
  }

  out(): string {
    const v: Pair[] = [];
    const g = (...p: Pair[]) => v.push(...p);
    const names = [{ name: "*Model_Space", rec: this.model }, { name: "*Paper_Space", rec: "1B" }, ...this.blocks];
    const layout: Record<string, string> = { [this.model]: "22", "1B": "1E" };
    const table = (name: string, handle: string, rows: Pair[][], extra: Pair[] = []) => {
      g([0, "TABLE"], [2, name], [5, handle], [330, "0"], [100, "AcDbSymbolTable"], [70, rows.length], ...extra);
      rows.forEach((r) => g(...r));
      g([0, "ENDTAB"]);
    };
    // blocks first: they take the last handles
    const parts = names.map((b) => {
      const start: Pair[] = [[0, "BLOCK"], [5, this.h()], [330, b.rec], [100, "AcDbEntity"], [8, "0"], [100, "AcDbBlockBegin"], [2, b.name], [70, b.name.startsWith("*D") ? 1 : 0], [10, 0], [20, 0], [30, 0], [3, b.name], [1, ""]];
      const inner = "body" in b ? b.body(b.rec) : [];
      return [...start, ...inner, [0, "ENDBLK"], [5, this.h()], [330, b.rec], [100, "AcDbEntity"], [8, "0"], [100, "AcDbBlockEnd"]] as Pair[];
    });
    const ltypes: Pair[][] = ["ByBlock", "ByLayer"].map((n) => [[0, "LTYPE"], [5, this.h()], [330, "5"], [100, "AcDbSymbolTableRecord"], [100, "AcDbLinetypeTableRecord"], [2, n], [70, 0], [3, ""], [72, 65], [73, 0], [40, 0]]);
    for (const [n, d] of Object.entries(TYPES)) ltypes.push([[0, "LTYPE"], [5, this.h()], [330, "5"], [100, "AcDbSymbolTableRecord"], [100, "AcDbLinetypeTableRecord"], [2, n], [70, 0], [3, n.toLowerCase()], [72, 65], [73, d.length], [40, r6(d.reduce((s, x) => s + Math.abs(x), 0))], ...d.flatMap((x): Pair[] => [[49, x], [74, 0]])]);
    const layers: Pair[][] = [...this.layers].map(([n, c]) => [[0, "LAYER"], [5, n === "0" ? "10" : this.h()], [330, "2"], [100, "AcDbSymbolTableRecord"], [100, "AcDbLayerTableRecord"], [2, n], [70, 0], [62, c], [6, "CONTINUOUS"], [370, -3], [390, "F"]]);
    const recs: Pair[][] = names.map((b) => [[0, "BLOCK_RECORD"], [5, b.rec], [330, "1"], [100, "AcDbSymbolTableRecord"], [100, "AcDbBlockTableRecord"], [2, b.name], [340, layout[b.rec] ?? "0"]]);
    const [x0, y0, x1, y1] = this.box.every(Number.isFinite) ? this.box : [0, 0, 1, 1];
    const seed = (this.next + 0x100).toString(16).toUpperCase();
    g([0, "SECTION"], [2, "HEADER"], [9, "$ACADVER"], [1, "AC1015"], [9, "$DWGCODEPAGE"], [3, "ANSI_1252"], [9, "$HANDSEED"], [5, seed], [9, "$INSUNITS"], [70, 6], [9, "$MEASUREMENT"], [70, 1], [9, "$LUNITS"], [70, 2], [9, "$LUPREC"], [70, 3], [9, "$LTSCALE"], [40, 1], [9, "$EXTMIN"], [10, r6(x0)], [20, r6(y0)], [30, 0], [9, "$EXTMAX"], [10, r6(x1)], [20, r6(y1)], [30, 0], [0, "ENDSEC"]);
    g([0, "SECTION"], [2, "CLASSES"], [0, "ENDSEC"]);
    g([0, "SECTION"], [2, "TABLES"]);
    table("VPORT", "8", [[[0, "VPORT"], [5, this.h()], [330, "8"], [100, "AcDbSymbolTableRecord"], [100, "AcDbViewportTableRecord"], [2, "*ACTIVE"], [70, 0], [10, 0], [20, 0], [11, 1], [21, 1], [12, r6((x0 + x1) / 2)], [22, r6((y0 + y1) / 2)], [13, 0], [23, 0], [14, 0.5], [24, 0.5], [15, 0.5], [25, 0.5], [16, 0], [26, 0], [36, 1], [17, 0], [27, 0], [37, 0], [40, r6(Math.max(y1 - y0, (x1 - x0) / 1.8) * 1.1)], [41, 1.8], [42, 50], [43, 0], [44, 0], [50, 0], [51, 0], [71, 0], [72, 100], [73, 1], [74, 3], [75, 0], [76, 0], [77, 0], [78, 0]]]);
    table("LTYPE", "5", ltypes);
    table("LAYER", "2", layers);
    table("STYLE", "3", [[[0, "STYLE"], [5, "11"], [330, "3"], [100, "AcDbSymbolTableRecord"], [100, "AcDbTextStyleTableRecord"], [2, "STANDARD"], [70, 0], [40, 0], [41, 1], [50, 0], [71, 0], [42, 0.2], [3, "arial.ttf"], [4, ""]]]);
    table("VIEW", "6", []);
    table("UCS", "7", []);
    table("APPID", "9", [[[0, "APPID"], [5, "12"], [330, "9"], [100, "AcDbSymbolTableRecord"], [100, "AcDbRegAppTableRecord"], [2, "ACAD"], [70, 0]]]);
    // figure above an unbroken line: the three lines stay three when it is edited
    table("DIMSTYLE", "A", [[[0, "DIMSTYLE"], [105, "27"], [330, "A"], [100, "AcDbSymbolTableRecord"], [100, "AcDbDimStyleTableRecord"], [2, "STANDARD"], [70, 0], [40, 1], [41, 0.09], [42, 0.05], [44, 0.05], [140, 0.1], [147, 0.04], [73, 0], [74, 0], [77, 1], [78, 0], [172, 1], [174, 1], [271, 2], [277, 2], [278, 46], [340, "11"]]], [[100, "AcDbDimStyleTable"]]);
    table("BLOCK_RECORD", "1", recs);
    g([0, "ENDSEC"], [0, "SECTION"], [2, "BLOCKS"]);
    parts.forEach((b) => g(...b));
    g([0, "ENDSEC"], [0, "SECTION"], [2, "ENTITIES"]);
    g(...this.body);
    g([0, "ENDSEC"], [0, "SECTION"], [2, "OBJECTS"]);
    g([0, "DICTIONARY"], [5, "C"], [330, "0"], [100, "AcDbDictionary"], [281, 1], [3, "ACAD_GROUP"], [350, "D"], [3, "ACAD_LAYOUT"], [350, "1A"], [3, "ACAD_PLOTSTYLENAME"], [350, "E"]);
    g([0, "DICTIONARY"], [5, "D"], [330, "C"], [100, "AcDbDictionary"], [281, 1]);
    g([0, "ACDBDICTIONARYWDFLT"], [5, "E"], [330, "C"], [100, "AcDbDictionary"], [281, 1], [3, "Normal"], [350, "F"], [100, "AcDbDictionaryWithDefault"], [340, "F"]);
    g([0, "ACDBPLACEHOLDER"], [5, "F"], [330, "E"]);
    g([0, "DICTIONARY"], [5, "1A"], [330, "C"], [100, "AcDbDictionary"], [281, 1], [3, "Layout1"], [350, "1E"], [3, "Model"], [350, "22"]);
    for (const [h, name, tab, rec, flag] of [["22", "Model", 0, this.model, 1712], ["1E", "Layout1", 1, "1B", 688]] as const)
      g([0, "LAYOUT"], [5, h], [330, "1A"], [100, "AcDbPlotSettings"], [1, ""], [2, "none_device"], [4, ""], [6, ""], [40, 0], [41, 0], [42, 0], [43, 0], [44, 0], [45, 0], [46, 0], [47, 0], [48, 0], [49, 0], [140, 0], [141, 0], [142, 1], [143, 1], [70, flag], [72, 1], [73, 0], [74, 5], [7, ""], [75, 16], [147, 1], [148, 0], [149, 0], [100, "AcDbLayout"], [1, name], [70, 1], [71, tab], [10, 0], [20, 0], [11, 420], [21, 297], [12, 0], [22, 0], [32, 0], [14, r6(x0)], [24, r6(y0)], [34, 0], [15, r6(x1)], [25, r6(y1)], [35, 0], [146, 0], [13, 0], [23, 0], [33, 0], [16, 1], [26, 0], [36, 0], [17, 0], [27, 1], [37, 0], [76, 0], [330, rec]);
    g([0, "ENDSEC"], [0, "EOF"]);
    return `${v.map(([c, x]) => `${String(c).padStart(3, " ")}\r\n${x}`).join("\r\n")}\r\n`;
  }
}

const near = (hex: string) => {
  // fills keep their own shade: the closest of the usual CAD greys and reds
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  if (r - b > 40 && r > 180) return 11;
  if (g - r > 12) return 93;
  return r > 225 ? 255 : r > 190 ? 254 : r > 150 ? 253 : r > 100 ? 252 : r > 60 ? 251 : 250;
};

/** Everything of the set at real size, side by side. */
export function viewsToDxf(views: View[]): string {
  const d = new Dxf();
  let x = 0;
  let y = 0;
  let low = 0;
  let kind = "";
  for (const v of views) {
    const group = v.kind === "table" || v.kind === "detail" ? "table" : v.kind === "site" ? "site" : v.kind === "plan" ? "plan" : "upright";
    // tables: a paper millimetre becomes 0.1 m, as if printed 1:100
    // a key plan of a kilometre is brought down to the size of the other drawings
    const k = v.den > 1000 ? 100 / v.den : v.den > 1 ? 1 : 0.1;
    if (group !== kind) {
      if (kind) y = low - 6;
      x = 0;
      kind = group;
    }
    const dy = y - (v.up ? v.box.y1 : -v.box.y0) * k;
    const dx = x - v.box.x0 * k;
    const at = (p: P2): P2 => [p[0] * k + dx, (v.up ? p[1] : -p[1]) * k + dy];
    for (const q of v.prims) one(d, q, at, k, v.mm);
    const h = v.den > 1 ? ((v.den * k) / 1000) * 2.7 : 0.27;
    const down = (v.up ? v.box.y0 : -v.box.y1) * k + dy;
    d.text(d.layer("A-TEXT"), [x, down - h * 2.6], v.title.toUpperCase(), v.den > 1 ? h * 1.2 : 0.35, {});
    if (v.den > 1) d.text("A-TEXT", [x, down - h * 4.4], k < 1 ? `One unit is ${v.den / 100} m` : `Drawn at real size, for 1:${v.den}`, h * 0.75, {});
    low = Math.min(low, down - h * 5);
    x += (v.box.x1 - v.box.x0) * k + 4;
  }
  return d.out();
}

function one(d: Dxf, q: Prim, at: (p: P2) => P2, k: number, mm: number) {
  d.layer(q.layer, LAYERS[q.layer].aci);
  if (q.k === "text") return d.text(q.layer, at([q.x, q.y]), q.s, (q.size * 0.72 * k) / mm, { rot: q.rot, at: q.at });
  const o = { dash: q.dash, w: q.w || undefined };
  if (q.k === "circle") return d.circle(q.layer, at([q.x, q.y]), q.r * k, o);
  const rings = q.rings.map((r) => r.map(at));
  if (q.fill && q.fill !== "#ffffff" && q.closed) d.solid(q.layer, rings, near(q.fill));
  if (q.w) for (const r of rings) if (r.length === 2) d.line(q.layer, r[0], r[1], o); else d.poly(q.layer, r, { ...o, closed: q.closed });
}
