// What an engineer changes by hand. Every change makes new settings; the
// server designs the whole building with them.
import { columnName, find } from "./read";
import type { Beam, Design, GivenColumn, GivenSize, P, Pick, Settings, Slab } from "./types";

const CLOSE = 0.3; // m, the reach the server uses too
const mid = (a: P, b: P): P => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const alongX = (b: Beam) => Math.abs(b.b[0] - b.a[0]) > Math.abs(b.b[1] - b.a[1]);

/** Columns as they stand now, whoever placed them. */
export const columnsOf = (s: Settings, d: Design): GivenColumn[] => (s.columns.length ? s.columns : d.columns.map((c) => ({ x: c.at[0], y: c.at[1] })));

// ---------------------------------------------------------------- beams

/** All beams of the line this one belongs to: they share one size. */
const lineOf = (d: Design, b: Beam) => d.beams.filter((q) => q.floor === b.floor && q.line === b.line);
/** The same line on other floors. */
export function sameBeams(d: Design, b: Beam): Beam[] {
  const [x, y] = mid(b.a, b.b);
  const on = (q: Beam) => {
    if (alongX(q) !== alongX(b)) return false;
    const [along, off] = alongX(b) ? [x, Math.abs(q.a[1] - y)] : [y, Math.abs(q.a[0] - x)];
    const [lo, hi] = alongX(b) ? [Math.min(q.a[0], q.b[0]), Math.max(q.a[0], q.b[0])] : [Math.min(q.a[1], q.b[1]), Math.max(q.a[1], q.b[1])];
    return off < CLOSE && along > lo - 0.01 && along < hi + 0.01;
  };
  return d.floors.flatMap((f) => (f.index === b.floor ? [b] : (d.beams.find((q) => q.floor === f.index && on(q)) ?? [])));
}
function onBeam(d: Design, b: Beam, g: GivenSize): boolean {
  if (g.floor !== b.floor || g.along_x == null || g.along_x !== alongX(b)) return false;
  return lineOf(d, b).some((q) => {
    const [along, off] = g.along_x ? [g.x, Math.abs(q.a[1] - g.y)] : [g.y, Math.abs(q.a[0] - g.x)];
    const [lo, hi] = g.along_x ? [Math.min(q.a[0], q.b[0]), Math.max(q.a[0], q.b[0])] : [Math.min(q.a[1], q.b[1]), Math.max(q.a[1], q.b[1])];
    return off < CLOSE && along > lo - CLOSE && along < hi + CLOSE;
  });
}
export const beamGiven = (s: Settings, d: Design, b: Beam) => s.sizes.find((g) => onBeam(d, b, g)) ?? null;
/** `size` null: the app sizes it again. */
export function setBeam(s: Settings, d: Design, beams: Beam[], size: { width: number; depth: number } | null): Settings {
  const rest = s.sizes.filter((g) => !beams.some((b) => onBeam(d, b, g)));
  return { ...s, sizes: size ? [...rest, ...beams.map((b) => ({ floor: b.floor, x: mid(b.a, b.b)[0], y: mid(b.a, b.b)[1], along_x: alongX(b), ...size }))] : rest };
}

// ---------------------------------------------------------------- slabs

export function inside(p: P, poly: P[]): boolean {
  let on = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [a, b] = [poly[i], poly[j]];
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) on = !on;
  }
  return on;
}
/** A place well inside the slab, also when it has a corner cut out. */
export function spot(poly: P[]): P {
  const c: P = [poly.reduce((a, p) => a + p[0], 0) / poly.length, poly.reduce((a, p) => a + p[1], 0) / poly.length];
  if (inside(c, poly)) return c;
  for (let i = 0; i < poly.length; i++) {
    const t = [poly[i], poly[(i + 1) % poly.length], poly[(i + 2) % poly.length]];
    const q: P = [(t[0][0] + t[1][0] + t[2][0]) / 3, (t[0][1] + t[1][1] + t[2][1]) / 3];
    if (inside(q, poly)) return q;
  }
  return c;
}
export const slabGiven = (s: Settings, b: Slab) => s.sizes.find((g) => g.along_x == null && g.floor === b.floor && inside([g.x, g.y], b.polygon)) ?? null;
export function sameSlabs(d: Design, s: Slab): Slab[] {
  const p = spot(s.polygon);
  return d.floors.flatMap((f) => (f.index === s.floor ? [s] : (d.slabs.find((q) => q.floor === f.index && q.design && inside(p, q.polygon)) ?? [])));
}
export function setSlab(s: Settings, slabs: Slab[], depth: number | null): Settings {
  const rest = s.sizes.filter((g) => g.along_x != null || !slabs.some((b) => g.floor === b.floor && inside([g.x, g.y], b.polygon)));
  return { ...s, sizes: depth === null ? rest : [...rest, ...slabs.map((b) => ({ floor: b.floor, x: spot(b.polygon)[0], y: spot(b.polygon)[1], depth }))] };
}

// ---------------------------------------------------------------- columns

const nearest = (list: { x: number; y: number }[], at: P) => list.reduce((a, c, i) => (a < 0 || Math.hypot(c.x - at[0], c.y - at[1]) < Math.hypot(list[a].x - at[0], list[a].y - at[1]) ? i : a), -1);
/** Which of the given columns stands here. */
export function columnAt(columns: GivenColumn[], at: P): number | null {
  const i = nearest(columns, at);
  return i >= 0 && Math.hypot(columns[i].x - at[0], columns[i].y - at[1]) < CLOSE ? i : null;
}
export function columnGiven(s: Settings, at: P): GivenColumn | null {
  const i = columnAt(s.columns, at);
  return i !== null && s.columns[i].bx != null && s.columns[i].by != null ? s.columns[i] : null;
}
/** Sides in mm; null: the app sizes it again. */
export function setColumn(s: Settings, d: Design, at: P, size: { bx: number; by: number } | null): Settings {
  const all = columnsOf(s, d);
  const i = columnAt(all, at);
  const next = all.map((c, k) => (k === i ? (size ? { x: c.x, y: c.y, bx: size.bx / 1000, by: size.by / 1000 } : { x: c.x, y: c.y }) : c));
  return { ...s, columns: next };
}

// ---------------------------------------------------------------- what is different

/** Fixed sizes, in words, with the settings that let one of them go. */
export function fixed(s: Settings, d: Design): { key: string; name: string; size: string; pick: Pick | null; without: Settings }[] {
  const out: ReturnType<typeof fixed> = [];
  s.columns.forEach((c, i) => {
    if (c.bx == null && c.by == null) return;
    const it = d.columns.find((q) => Math.hypot(q.at[0] - c.x, q.at[1] - c.y) < CLOSE);
    out.push({ key: `c${i}`, name: it ? `Column ${it.name}` : "A column", size: `${c.bx ? Math.round(c.bx * 1000) : "auto"} × ${c.by ? Math.round(c.by * 1000) : "auto"} mm`, pick: it ? { kind: "column", id: it.id } : null, without: { ...s, columns: s.columns.map((q, k) => (k === i ? { x: q.x, y: q.y } : q)) } });
  });
  s.sizes.forEach((g, i) => {
    const without = { ...s, sizes: s.sizes.filter((_, k) => k !== i) };
    const floor = d.floors[g.floor]?.name ?? "a floor that is gone";
    if (g.along_x == null) {
      const it = d.slabs.find((q) => q.floor === g.floor && q.design && inside([g.x, g.y], q.polygon));
      out.push({ key: `s${i}`, name: `${it ? `Slab ${it.mark}` : "A slab that is gone"}, ${floor.toLowerCase()}`, size: `${g.depth} mm`, pick: it ? { kind: "slab", id: it.id } : null, without });
    } else {
      const it = d.beams.find((q) => onBeam(d, q, g));
      out.push({ key: `s${i}`, name: `${it ? `Beam ${it.mark}` : "A beam that is gone"}, ${floor.toLowerCase()}`, size: `${g.width ?? d.basis.items.find((x) => x.key === "beam_width")?.value ?? ""} × ${g.depth} mm`, pick: it ? { kind: "beam", id: it.id } : null, without });
    }
  });
  return out;
}

const plain = (s: Settings) => JSON.stringify({ ...s, confirmed: [] });
/** The same building comes out of both. */
export const sameSettings = (a: Settings, b: Settings) => plain(a) === plain(b);

/** The changes in words, short enough for the note of a revision. */
export function changes(from: Settings, to: Settings, d: Design): string[] {
  const out: string[] = [];
  const many = (n: number, one: string, more: string) => (n === 1 ? one : `${n} ${more}`);
  if (from.columns.length && !to.columns.length) out.push("Columns placed by the app");
  else if (JSON.stringify(from.columns) !== JSON.stringify(to.columns)) {
    const [a, b] = [columnsOf(from, d), columnsOf(to, d)];
    const gone = a.filter((c) => !b.some((q) => q.x === c.x && q.y === c.y)).length;
    const come = b.filter((c) => !a.some((q) => q.x === c.x && q.y === c.y)).length;
    const moved = Math.min(gone, come);
    if (moved) out.push(many(moved, "One column moved", "columns moved"));
    if (come > moved) out.push(many(come - moved, "One column added", "columns added"));
    if (gone > moved) out.push(many(gone - moved, "One column taken away", "columns taken away"));
    const sized = b.filter((c) => {
      const o = a.find((q) => q.x === c.x && q.y === c.y);
      return (o?.bx ?? null) !== (c.bx ?? null) || (o?.by ?? null) !== (c.by ?? null);
    });
    if (sized.length === 1) {
      const c = d.columns.find((q) => q.at[0] === sized[0].x && q.at[1] === sized[0].y);
      out.push(`Column ${c ? columnName(d, c.id) : ""} ${sized[0].bx ? `${Math.round(sized[0].bx * 1000)} × ${Math.round((sized[0].by ?? 0) * 1000)} mm` : "sized by the app"}`.replace("  ", " "));
    } else if (sized.length) out.push(`${sized.length} column sizes changed`);
  }
  const key = (g: GivenSize) => JSON.stringify(g);
  for (const [beam, one, more] of [[true, "beam size", "beam sizes"], [false, "slab thickness", "slab thicknesses"]] as const) {
    const [a, b] = [from.sizes, to.sizes].map((l) => l.filter((g) => (g.along_x != null) === beam).map(key));
    const set = b.filter((k) => !a.includes(k)).length;
    const back = a.length - (b.length - set);
    if (set) out.push(`${set} ${set === 1 ? one : more} set by hand`);
    if (back > 0 && b.length < a.length) out.push(`${a.length - b.length} ${a.length - b.length === 1 ? one : more} left to the app again`);
  }
  const rest = (s: Settings) => Object.fromEntries(Object.entries(s).filter(([k]) => !["columns", "sizes", "confirmed"].includes(k)));
  const [a, b] = [rest(from), rest(to)] as Record<string, unknown>[];
  const names = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => JSON.stringify(a[k] ?? null) !== JSON.stringify(b[k] ?? null)).map((k) => (k === "live" ? "Live loads" : k === "raft" ? "Kind of foundation" : (d.basis.items.find((i) => i.key === k)?.label ?? k)));
  if (names.length) out.push(`${names.join(", ")} changed`);
  return out;
}

/** The picked member in another design: ids move when columns do, places hardly. */
export function follow(from: Design, to: Design, p: Pick | null): Pick | null {
  if (!p || from === to) return p;
  const near = <T,>(list: T[], place: (t: T) => P, at: P): T | undefined => {
    const best = list.reduce<T | undefined>((a, t) => (!a || Math.hypot(place(t)[0] - at[0], place(t)[1] - at[1]) < Math.hypot(place(a)[0] - at[0], place(a)[1] - at[1]) ? t : a), undefined);
    return best && Math.hypot(place(best)[0] - at[0], place(best)[1] - at[1]) < 1 ? best : undefined;
  };
  let id: string | undefined;
  if (p.kind === "column") {
    const c = from.columns.find((q) => q.id === p.id);
    id = c && near(to.columns, (q) => q.at, c.at)?.id;
  } else if (p.kind === "beam") {
    const b = from.beams.find((q) => q.id === p.id);
    id = b && near(to.beams.filter((q) => q.floor === b.floor && alongX(q) === alongX(b)), (q) => mid(q.a, q.b), mid(b.a, b.b))?.id;
  } else if (p.kind === "slab") {
    const b = from.slabs.find((q) => q.id === p.id);
    id = b && near(to.slabs.filter((q) => q.floor === b.floor && q.design), (q) => spot(q.polygon), spot(b.polygon))?.id;
  } else return find(to, p) ? p : null;
  return id ? { ...p, id } : null;
}
