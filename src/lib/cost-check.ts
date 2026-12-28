// How far a cost can be trusted: which prices are still the software's own
// samples, and how close the figures are to a house that is really finished.
import { toNumber } from "@/lib/format";
import type { Estimate, MaterialLine } from "@/lib/types";
import { labourTotal } from "@/components/estimate/labour";

export interface PriceLine {
  code: string;
  name: string;
  labour: boolean;
  quantity: number;
  unit: string;
  rate: number;
  /** What it adds to the cost, GST included. */
  cost: number;
  sample: boolean;
}

/** Everything that was priced, the dearest first. */
export function priceLines(e: Estimate): PriceLine[] {
  const material = e.materials.map((m) => ({
    code: m.code, name: m.name, labour: false, quantity: m.purchase_quantity, unit: m.rate_unit ?? m.purchase_unit,
    rate: toNumber(m.rate) ?? 0, cost: toNumber(m.total) ?? toNumber(m.amount) ?? 0, sample: !!m.rate_is_sample,
  }));
  const labour = (e.labour ?? []).map((l) => ({
    code: l.code, name: l.name, labour: true, quantity: l.days, unit: l.rate_unit ?? "day",
    rate: toNumber(l.rate) ?? 0, cost: toNumber(l.amount) ?? 0, sample: l.rate_is_sample,
  }));
  return [...material, ...labour].filter((l) => l.rate > 0 && l.cost > 0).sort((a, b) => b.cost - a.cost);
}

/** The few sample prices that make up most of the cost, and how much of it is already on own prices (0–1). */
export function pricesToAsk(lines: PriceLine[], most = 12, enough = 0.8): { ask: PriceLine[]; own: number; after: number } {
  const all = lines.reduce((s, l) => s + l.cost, 0);
  if (all <= 0) return { ask: [], own: 1, after: 1 };
  const own = lines.filter((l) => !l.sample).reduce((s, l) => s + l.cost, 0) / all;
  const ask: PriceLine[] = [];
  let after = own;
  for (const l of lines) {
    if (ask.length >= most || after >= enough) break;
    if (!l.sample) continue;
    ask.push(l);
    after += l.cost / all;
  }
  return { ask, own, after };
}

// ---------------------------------------------------------------- against a finished house

const CFT = 35.3147;
/** One of `unit` in the unit people count this group in; null = cannot be added up. */
const IN: Record<"bag" | "kg" | "cft" | "nos" | "sqft" | "l", Record<string, number>> = {
  bag: { bag: 1, kg: 1 / 50, tonne: 20 },
  kg: { kg: 1, tonne: 1000 },
  cft: { cft: 1, m3: CFT, brass: 100 },
  nos: { nos: 1, thousand: 1000 },
  sqft: { sqft: 1, m2: 10.7639 },
  l: { l: 1 },
};

export interface Group {
  key: string;
  name: string;
  unit: string;
  hint?: string;
  /** Our figure; null = not in this estimate. */
  ours: number | null;
  /** What to look at when it is far off. */
  look: string;
}

export function groups(e: Estimate): Group[] {
  const sum = (test: RegExp, unit: keyof typeof IN): number | null => {
    const parts = e.materials.filter((m: MaterialLine) => test.test(m.code)).flatMap((m) => {
      const by = IN[unit][m.purchase_unit];
      return by ? [m.purchase_quantity * by] : [];
    });
    return parts.length ? parts.reduce((a, b) => a + b, 0) : null;
  };
  const s = e.summary;
  const n = (v: Parameters<typeof toNumber>[0]) => toNumber(v) ?? 0;
  const all: Group[] = [
    { key: "cement", name: "Cement", unit: "bags", hint: "bags bought for the site, without ready-mix concrete", ours: sum(/^cement_/, "bag"), look: "Check the concrete grade, the plaster thickness, and whether ready-mix concrete was used." },
    { key: "steel", name: "Steel bars", unit: "kg", ours: sum(/^steel_/, "kg"), look: "Check the structure: number of columns, slab thickness and footings. The engineer's drawing decides this one." },
    { key: "sand", name: "Sand", unit: "cft", hint: "1 brass = 100 cft, 1 m³ = 35.3 cft", ours: sum(/^sand_/, "cft"), look: "Check the plaster thickness and how much was lost on site." },
    { key: "aggregate", name: "Stone chips (jelly)", unit: "cft", ours: sum(/^agg_/, "cft"), look: "Check the slab and footing sizes, and whether ready-mix concrete was used." },
    { key: "bricks", name: "Bricks", unit: "nos", ours: sum(/^brick_/, "nos"), look: "Check the wall thickness, the floor height and the compound wall." },
    { key: "blocks", name: "AAC blocks", unit: "cft", hint: "1 m³ = 35.3 cft", ours: sum(/^aac_block$/, "cft"), look: "Check the wall thickness and the floor height." },
    { key: "tiles", name: "Tiles", unit: "sq ft", hint: "floor and wall tiles together", ours: sum(/^tile_(?!adhesive|grout)/, "sqft"), look: "Check the wall tile height in the bathrooms and the kitchen." },
    { key: "paint", name: "Paint", unit: "litres", hint: "without primer and putty", ours: sum(/^paint_/, "l"), look: "Check the number of coats." },
    { key: "materials", name: "All materials", unit: "₹", hint: "bills with GST and transport", ours: n(s.material_cost) + n(s.gst) + n(s.transport), look: "Enter your own prices first. Then compare the quantities above." },
    { key: "labour", name: "Labour", unit: "₹", ours: s.include_labour ? labourTotal(s) : null, look: "Enter your own day rates. A lump-sum contract also holds the contractor's profit." },
    { key: "total", name: "Whole cost", unit: "₹", hint: "without the reserve for surprises", ours: n(s.grand_total) - n(s.contingency), look: "Look at the lines above first: they show where the difference comes from." },
  ];
  return all.filter((g) => g.ours !== null && g.ours > 0);
}

export type Verdict = "close" | "fair" | "far";
/** Ours against the real figure: −0.08 = we said 8% too little. */
export const offBy = (ours: number, real: number): number => ours / real - 1;
export const verdict = (off: number): Verdict => (Math.abs(off) <= 0.07 ? "close" : Math.abs(off) <= 0.15 ? "fair" : "far");
