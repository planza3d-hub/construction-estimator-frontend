import { formatIndian } from "@/lib/format";

/** A number as people write it: "₹1,20,000.50/-", "12.5 %". Null when there is none. */
export function read(text: string): number | null {
  const m = text.replace(/[,\s₹]/g, "").match(/[-−]?\d+(\.\d+)?|[-−]?\.\d+/);
  if (!m) return null;
  const n = Number(m[0].replace("−", "-"));
  return Number.isFinite(n) ? n : null;
}
export const paise = (n: number) => Math.round((n + Math.sign(n) * 1e-7) * 100) / 100;
export const money = (n: number) => `${n < 0 ? "−" : ""}${formatIndian(Math.abs(paise(n)), 2)}`;

const ONES = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ");
const TENS = ". . twenty thirty forty fifty sixty seventy eighty ninety".split(" ");
function under100(n: number): string {
  return n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? `-${ONES[n % 10]}` : "");
}
function whole(n: number): string {
  const parts: string[] = [];
  for (const [size, name] of [[1e7, "crore"], [1e5, "lakh"], [1e3, "thousand"], [100, "hundred"]] as const) {
    if (n >= size) {
      const q = Math.floor(n / size);
      parts.push(`${q >= 100 ? whole(q) : under100(q)} ${name}`);
      n %= size;
    }
  }
  if (n || !parts.length) parts.push((parts.length ? "and " : "") + under100(n));
  return parts.join(" ");
}
/** 1234.5 → "Rupees One thousand two hundred and thirty-four and fifty paise only" */
export function rupees(n: number): string {
  const p = Math.round(Math.abs(n) * 100);
  const words = whole(Math.floor(p / 100)) + (p % 100 ? ` and ${under100(p % 100)} paise` : "");
  return `Rupees ${n < 0 ? "minus " : ""}${words} only`;
}
