"use client";
import * as React from "react";
import { formatINR, formatINRCompact, toNumber } from "@/lib/format";
import type { EstimateTotals } from "@/lib/types";
import { cn } from "@/lib/utils";
import { labourTotal } from "./labour";

/**
 * Tall segmented bar: grand total split into material / labour / GST /
 * transport / contingency. Categorical slots 1–4 (validated light + dark) plus
 * a violet for labour. Legend lists every part with its amount, which doubles
 * as the table view.
 */
type PartKey = "material_cost" | "labour" | "gst" | "transport" | "contingency";
const PARTS: { key: PartKey; label: string; color: string; ink: string }[] = [
  { key: "material_cost", label: "Materials", color: "var(--series-1)", ink: "#fff" },
  { key: "labour", label: "Labour", color: "var(--series-5, #a855f7)", ink: "#fff" },
  { key: "gst", label: "GST", color: "var(--series-2)", ink: "#fff" },
  { key: "transport", label: "Transport", color: "var(--series-3)", ink: "#fff" },
  { key: "contingency", label: "Contingency", color: "var(--series-4)", ink: "#0b0b0b" },
];

export function CostComposition({ summary }: { summary: EstimateTotals }) {
  const parts = PARTS.map((p) => ({
    ...p,
    value: Math.max(0, p.key === "labour" ? labourTotal(summary) : (toNumber(summary[p.key]) ?? 0)),
  })).filter((p) => p.key !== "labour" || summary.include_labour || p.value > 0);
  const total = parts.reduce((s, p) => s + p.value, 0);
  const [active, setActive] = React.useState<string | null>(null);

  return (
    <div className="space-y-4">
      <div
        className="flex h-7 w-full gap-[2px] overflow-hidden rounded-[4px]"
        role="img"
        aria-label={`Cost composition: ${parts.map((p) => `${p.label} ${formatINR(p.value)}`).join(", ")}`}
      >
        {total > 0 ? (
          parts
            .filter((p) => p.value > 0)
            .map((p) => {
              const share = (p.value / total) * 100;
              return (
                <div
                  key={p.key}
                  tabIndex={0}
                  onMouseEnter={() => setActive(p.key)}
                  onMouseLeave={() => setActive(null)}
                  onFocus={() => setActive(p.key)}
                  onBlur={() => setActive(null)}
                  title={`${p.label}: ${formatINR(p.value)} (${share.toFixed(1)}%)`}
                  aria-label={`${p.label}: ${formatINR(p.value)}, ${share.toFixed(1)} percent`}
                  className={cn(
                    "flex min-w-0 items-center rounded-[4px] px-2 text-[11px] font-semibold transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    active && active !== p.key && "opacity-50",
                  )}
                  style={{ width: `${share}%`, background: p.color, color: p.ink }}
                >
                  {share >= 9 && <span className="truncate">{share.toFixed(0)}%</span>}
                </div>
              );
            })
        ) : (
          <div className="h-full w-full rounded-[4px] bg-muted" />
        )}
      </div>
      <ul className="grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-3">
        {parts.map((p) => (
          <li
            key={p.key}
            className={cn("flex items-start gap-2 transition-opacity", active && active !== p.key && "opacity-50")}
          >
            <span className="mt-1 size-2.5 shrink-0 rounded-[3px]" style={{ background: p.color }} aria-hidden />
            <span className="min-w-0">
              <span className="block text-xs text-muted-foreground">{p.label}</span>
              <span className="block text-sm font-medium tabular" title={formatINR(p.value)}>
                {formatINRCompact(p.value)}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
