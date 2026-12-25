// Number / money / unit formatting for the Indian market.

export const SQFT_PER_M2 = 10.7639;

export function toNumber(v: string | number | null | undefined): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

const inGrouping = (fractionDigits: number) =>
  new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  });

const formatters = new Map<number, Intl.NumberFormat>();
function fmt(digits: number): Intl.NumberFormat {
  let f = formatters.get(digits);
  if (!f) {
    f = inGrouping(digits);
    formatters.set(digits, f);
  }
  return f;
}

/** Indian digit grouping: 1234567.5 → "12,34,567.50" (with `digits`). */
export function formatIndian(value: number, digits = 0): string {
  return fmt(digits).format(value);
}

/** ₹12,34,567 – full amount, rupees only by default. */
export function formatINR(
  value: string | number | null | undefined,
  opts: { paise?: boolean; fallback?: string } = {},
): string {
  const n = toNumber(value);
  if (n === null) return opts.fallback ?? "—";
  const sign = n < 0 ? "−" : "";
  return `${sign}₹${formatIndian(Math.abs(n), opts.paise ? 2 : 0)}`;
}

/**
 * Compact Indian notation: ₹1.23 Cr, ₹45.6 L, ₹12.5 K, ₹950.
 * Significant digits are kept at ~3 for a calm, scannable display.
 */
export function formatINRCompact(
  value: string | number | null | undefined,
  fallback = "—",
): string {
  const n = toNumber(value);
  if (n === null) return fallback;
  const sign = n < 0 ? "−" : "";
  const a = Math.abs(n);
  const sig = (x: number) => {
    const digits = x >= 100 ? 0 : x >= 10 ? 1 : 2;
    return Number(x.toFixed(digits)).toString();
  };
  if (a >= 1e7) return `${sign}₹${sig(a / 1e7)} Cr`;
  if (a >= 1e5) return `${sign}₹${sig(a / 1e5)} L`;
  if (a >= 1e3) return `${sign}₹${sig(a / 1e3)} K`;
  return `${sign}₹${Math.round(a)}`;
}

/** Axis-friendly compact money without the rupee sign ("1.2 Cr"). */
export function formatCompactNumber(n: number): string {
  const a = Math.abs(n);
  const s = n < 0 ? "−" : "";
  if (a >= 1e7) return `${s}${Number((a / 1e7).toFixed(1))} Cr`;
  if (a >= 1e5) return `${s}${Number((a / 1e5).toFixed(1))} L`;
  if (a >= 1e3) return `${s}${Number((a / 1e3).toFixed(0))} K`;
  return `${s}${Math.round(a)}`;
}

const UNIT_LABELS: Record<string, string> = {
  m: "m",
  rm: "Rm",
  m2: "m²",
  sqm: "m²",
  m3: "m³",
  cum: "m³",
  sqft: "sqft",
  cft: "cft",
  bag: "Bags",
  bags: "Bags",
  mt: "MT",
  t: "MT",
  tonne: "MT",
  kg: "kg",
  nos: "Nos",
  no: "Nos",
  each: "Nos",
  brass: "Brass",
  l: "L",
  litre: "L",
  ltr: "L",
  set: "Set",
  ls: "LS",
  job: "Job",
  day: "days",
};

export function unitLabel(unit: string | null | undefined): string {
  if (!unit) return "";
  return UNIT_LABELS[unit.toLowerCase()] ?? unit;
}

const PER_UNIT_LABELS: Record<string, string> = { bag: "bag", bags: "bag", nos: "no.", no: "no.", each: "no.", thousand: "1000 nos", set: "set", day: "day" };

/** Unit after a rate, e.g. "₹400/bag", "₹9,000/1000 nos". */
export function perUnitLabel(unit: string | null | undefined): string {
  if (!unit) return "";
  return PER_UNIT_LABELS[unit.toLowerCase()] ?? unitLabel(unit);
}

/** Sensible precision per unit: counts integral, volumes 2dp, weights 3dp. */
export function quantityDigits(unit: string | null | undefined, value: number): number {
  const u = (unit ?? "").toLowerCase();
  if (["nos", "no", "each", "bag", "bags", "set"].includes(u)) return 0;
  if (["mt", "t", "tonne", "brass"].includes(u)) return Math.abs(value) < 100 ? 3 : 2;
  if (Math.abs(value) >= 10000) return 0;
  return 2;
}

export function formatQty(value: number | null | undefined, unit?: string | null): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return formatIndian(value, quantityDigits(unit, value));
}

export function formatQtyUnit(value: number | null | undefined, unit?: string | null): string {
  const q = formatQty(value, unit);
  return unit ? `${q} ${unitLabel(unit)}` : q;
}

export function m2ToSqft(m2: number): number {
  return m2 * SQFT_PER_M2;
}
export function sqftToM2(sqft: number): number {
  return sqft / SQFT_PER_M2;
}

/** "123.45 m² · 1,328.8 sqft" */
export function formatArea(m2: number | null | undefined, opts: { sqft?: boolean } = {}): string {
  if (m2 === null || m2 === undefined || !Number.isFinite(m2)) return "—";
  const base = `${formatIndian(m2, m2 >= 1000 ? 0 : 2)} m²`;
  if (opts.sqft === false) return base;
  return `${base} · ${formatIndian(m2ToSqft(m2), 0)} sqft`;
}

export function formatLength(m: number | null | undefined, digits = 2): string {
  if (m === null || m === undefined || !Number.isFinite(m)) return "—";
  return `${formatIndian(m, digits)} m`;
}

export function formatPct(v: number | null | undefined, digits = 1): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return "—";
  return `${v.toFixed(digits)}%`;
}

const dateFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" });
const dateTimeFmt = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
});

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "—" : dateFmt.format(d);
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "—" : dateTimeFmt.format(d);
}

/** "3 hours ago", "2 days ago" … falls back to the date beyond 30 days. */
export function formatRelative(iso: string | null | undefined, now: number = Date.now()): string {
  if (!iso) return "—";
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return "—";
  const s = Math.round((now - t) / 1000);
  if (s < 45) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} hr${h === 1 ? "" : "s"} ago`;
  const d = Math.round(h / 24);
  if (d <= 30) return `${d} day${d === 1 ? "" : "s"} ago`;
  return formatDate(iso);
}
