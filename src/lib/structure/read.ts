// Small helpers to read a design: names, numbers, use of strength.
import type { Bars, Beam, Check, Column, Design, Mesh, P, Pick, Remark } from "./types";

export const barText = (b: Bars | null | undefined) => (b && b.n ? `${b.n}-${b.dia}Ø` : "–");
export const meshText = (m: Mesh | null | undefined) => (m ? `${m.dia}Ø @ ${m.spacing}` : "–");
export const num = (v: number, d = 0) => v.toLocaleString("en-IN", { minimumFractionDigits: d, maximumFractionDigits: d });
export const passes = (c: Check) => c.ratio <= 1.005;
export const LD: Record<number, number> = { 20: 1.92, 25: 2.24, 30: 2.4, 35: 2.72, 40: 3.04 };
/** Development length in tension, mm (IS 456 cl. 26.2.1). */
export function ld(fck: number, fy: number, dia: number) {
  const g = [40, 35, 30, 25, 20].find((k) => fck >= k) ?? 20;
  return (0.87 * fy * dia) / (4 * LD[g]);
}

/** How much of the strength a member uses, in five steps and "too much". */
export const STEPS = [
  { below: 0.5, name: "Under 50 %" },
  { below: 0.7, name: "50 – 70 %" },
  { below: 0.85, name: "70 – 85 %" },
  { below: 0.95, name: "85 – 95 %" },
  { below: 1.0051, name: "95 – 100 %" },
] as const;
/** One hue from quiet to strong, for the dark ground of the model. */
export const HEAT = ["#1b4a86", "#2467bd", "#3f91ea", "#86bbf5", "#d3e6fc"] as const;
export const FAIL = "#ee5f5f";
export function heat(used: number, ok: boolean) {
  const i = STEPS.findIndex((s) => used < s.below);
  return !ok || i < 0 ? FAIL : HEAT[i];
}

export interface Found {
  pick: Pick;
  title: string;
  size: string;
  where: string;
  used: number;
  ok: boolean;
  checks: Check[];
}

export const columnFloors = (d: Design, floor: number) => (floor === 0 ? "Footing to plinth" : `${d.floors[floor - 1].name} to ${d.floors[floor].name.toLowerCase()}`);

export function find(d: Design, p: Pick): Found | null {
  const floor = (k: number) => d.floors[k]?.name ?? "";
  const all = (c: Check[]) => [...c].sort((a, b) => Number(!!a.detail) - Number(!!b.detail) || b.ratio - a.ratio);
  switch (p.kind) {
    case "column": {
      const c = d.columns.find((x) => x.id === p.id);
      if (!c) return null;
      const s = c.storeys.find((x) => x.floor === p.floor) ?? c.storeys.find((x) => x.used === c.used) ?? c.storeys[0];
      if (!s) return null;
      const joint = d.joints.find((j) => j.column === c.id && j.floor === s.floor);
      return { pick: { ...p, floor: s.floor }, title: `Column ${c.name}`, size: `${c.bx} × ${c.by} mm`, where: `Type ${c.mark} · ${columnFloors(d, s.floor).toLowerCase()}`, used: Math.max(s.used, joint?.used ?? 0), ok: c.ok && (joint?.checks.every(passes) ?? true), checks: all([...s.design.checks, ...(joint?.checks ?? [])]) };
    }
    case "beam": {
      const b = d.beams.find((x) => x.id === p.id);
      return b ? { pick: p, title: `Beam ${b.mark}`, size: `${b.width} × ${b.depth} mm`, where: `${floor(b.floor)} · ${b.length.toFixed(2)} m`, used: b.used, ok: b.ok, checks: all(b.design.checks) } : null;
    }
    case "slab": {
      const s = d.slabs.find((x) => x.id === p.id);
      return s?.design ? { pick: p, title: `Slab ${s.mark}`, size: `${s.design.thickness} mm thick`, where: `${floor(s.floor)} · ${s.rooms.join(", ") || "Roof"}`, used: s.used, ok: s.ok, checks: all(s.design.checks) } : null;
    }
    case "ledge": {
      const s = d.ledges.find((x) => x.id === p.id);
      return s ? { pick: p, title: `Projection ${s.mark}`, size: `${s.design.thickness} mm thick`, where: `${floor(s.floor)} · reaches out ${s.design.reach.toFixed(2)} m`, used: s.used, ok: s.ok, checks: all(s.design.checks) } : null;
    }
    case "footing": {
      const f = d.footings.find((x) => x.id === p.id);
      return f ? { pick: p, title: f.kind === "raft" ? `Raft ${f.mark}` : `Footing ${f.mark}`, size: `${f.design.lx.toFixed(2)} × ${f.design.ly.toFixed(2)} m, ${f.design.depth} mm`, where: `Under column${f.columns.length > 1 ? "s" : ""} ${f.columns.map((c) => columnName(d, c)).join(", ")}`, used: f.used, ok: f.ok, checks: all(f.design.checks) } : null;
    }
    case "stair": {
      const s = d.stairs.find((x) => `st${x.storey}` === p.id);
      return s ? { pick: p, title: `Stairs ST${s.storey}`, size: `${s.waist} mm waist`, where: `${d.floors[s.storey - 1].name} to ${d.floors[s.storey].name.toLowerCase()}`, used: Math.max(...s.checks.filter((c) => !c.detail).map((c) => c.ratio)), ok: s.checks.filter((c) => !c.detail).every(passes), checks: all(s.checks) } : null;
    }
  }
}

/** Every member, for lists and the report. */
export function members(d: Design): Found[] {
  const picks: Pick[] = [
    ...d.footings.map((f) => ({ kind: "footing" as const, id: f.id })),
    ...d.columns.flatMap((c) => c.storeys.map((s) => ({ kind: "column" as const, id: c.id, floor: s.floor }))),
    ...d.beams.map((b) => ({ kind: "beam" as const, id: b.id })),
    ...d.slabs.filter((s) => s.design).map((s) => ({ kind: "slab" as const, id: s.id })),
    ...d.ledges.map((l) => ({ kind: "ledge" as const, id: l.id })),
    ...d.stairs.map((s) => ({ kind: "stair" as const, id: `st${s.storey}` })),
  ];
  return picks.map((p) => find(d, p)).filter((f): f is Found => !!f);
}

/** The member a remark is about. */
export function pickOf(d: Design, r: Remark): Pick | null {
  const id = r.about;
  if (!id) return null;
  if (d.columns.some((c) => c.id === id)) return { kind: "column", id };
  if (d.beams.some((c) => c.id === id)) return { kind: "beam", id };
  if (d.slabs.some((c) => c.id === id)) return { kind: "slab", id };
  if (d.ledges.some((c) => c.id === id)) return { kind: "ledge", id };
  if (d.footings.some((c) => c.id === id)) return { kind: "footing", id };
  return null;
}

/** Grid lines through the columns: numbers along X, letters along Y. */
export function gridOf(columns: Column[]): { xs: { at: number; name: string }[]; ys: { at: number; name: string }[] } {
  const lines = (v: number[]) => {
    const out: number[] = [];
    for (const x of [...v].sort((a, b) => a - b)) if (!out.length || x - out[out.length - 1] > 0.2) out.push(x);
    return out;
  };
  const letter = (i: number): string => (i < 26 ? String.fromCharCode(65 + i) : letter(Math.floor(i / 26) - 1) + letter(i % 26));
  return { xs: lines(columns.map((c) => c.at[0])).map((at, i) => ({ at, name: String(i + 1) })), ys: lines(columns.map((c) => c.at[1])).map((at, i) => ({ at, name: letter(i) })) };
}
export function gridName(g: ReturnType<typeof gridOf>, at: P): string {
  const near = (l: { at: number; name: string }[], v: number) => l.reduce((a, b) => (Math.abs(b.at - v) < Math.abs(a.at - v) ? b : a)).name;
  return `${near(g.ys, at[1])}${near(g.xs, at[0])}`;
}

/** Beams of one line on one floor, in order: bars run through all of them. */
export function runs(d: Design): Beam[][] {
  const m = new Map<string, Beam[]>();
  for (const b of d.beams) {
    const k = `${b.floor}-${b.line}`;
    m.set(k, [...(m.get(k) ?? []), b]);
  }
  return [...m.values()].map((v) => v.sort((a, b) => a.span - b.span));
}

/** Top bars over a support reach this far from its face, in whole 50 mm. */
export const cut = (clear: number) => Math.ceil(0.3 * clear * 20 - 1e-6) / 20;
export const columnName = (d: Design, id: string) => d.columns.find((c) => c.id === id)?.name ?? id;
export const totalSteel = (d: Design) => d.steel.reduce((s, t) => s + t.weight, 0);
export const totalConcrete = (d: Design) => d.volumes.reduce((s, t) => s + t.concrete, 0);
export const builtArea = (d: Design) => d.slabs.filter((s) => s.usage !== "open").reduce((s, t) => s + t.area, 0) + d.ledges.reduce((s, l) => s + l.design.reach * l.design.length, 0);
export const levelText = (v: number) => (Math.abs(v) < 0.0005 ? "±0.00" : `${v > 0 ? "+" : "−"}${Math.abs(v).toFixed(2)}`);
