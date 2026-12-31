import { Check, X } from "lucide-react";
import { members, num, totalConcrete, totalSteel } from "@/lib/structure/read";
import type { Design } from "@/lib/structure/types";
import { cn } from "@/lib/utils";

/** Two designs side by side. */
export function Compare({ before, after, names, className }: { before: Design; after: Design; names: [string, string]; className?: string }) {
  const read = (d: Design) => {
    const all = members(d);
    const stops = all.filter((m) => !m.ok).length;
    return { stops, use: Math.max(...all.map((m) => m.used)), columns: d.columns.length, concrete: totalConcrete(d), steel: totalSteel(d), ok: d.ok };
  };
  const [a, b] = [read(before), read(after)];
  const change = (x: number, y: number) => {
    const p = ((y - x) / x) * 100;
    return Math.abs(p) < 0.5 ? "same" : `${p > 0 ? "+" : "−"}${Math.abs(p).toFixed(0)} %`;
  };
  const pass = (r: typeof a) => <span className={cn("inline-flex items-center gap-1", r.ok ? "" : "text-danger")}>{r.ok ? <Check className="size-3.5 text-success" /> : <X className="size-3.5" />}{r.ok ? "Yes" : r.stops ? `${r.stops} fail` : "No"}</span>;
  const rows: [string, React.ReactNode, React.ReactNode, string][] = [
    ["All checks pass", pass(a), pass(b), ""],
    ["Columns", a.columns, b.columns, a.columns === b.columns ? "same" : `${b.columns > a.columns ? "+" : "−"}${Math.abs(b.columns - a.columns)}`],
    ["Concrete", `${a.concrete.toFixed(1)} m³`, `${b.concrete.toFixed(1)} m³`, change(a.concrete, b.concrete)],
    ["Steel", `${num(a.steel)} kg`, `${num(b.steel)} kg`, change(a.steel, b.steel)],
    ["Most used member", `${Math.round(a.use * 100)} %`, `${Math.round(b.use * 100)} %`, ""],
  ];
  return (
    <table className={cn("w-full text-[13px] tabular-nums", className)}>
      <thead><tr className="border-b text-xs text-muted-foreground"><th /><th className="py-1.5 text-right font-medium">{names[0]}</th><th className="text-right font-medium">{names[1]}</th><th className="w-16 text-right font-medium">Change</th></tr></thead>
      <tbody className="divide-y">{rows.map(([w, x, y, c]) => <tr key={w}><td className="py-1.5 text-muted-foreground">{w}</td><td className="text-right">{x}</td><td className="text-right font-medium">{y}</td><td className="text-right text-muted-foreground">{c}</td></tr>)}</tbody>
    </table>
  );
}
