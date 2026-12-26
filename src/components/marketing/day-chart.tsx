"use client";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatCompactNumber } from "@/lib/format";

const day = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

// 1.5 K, not 2 K: the lines of an axis must be exact
const tick = (v: number) => (v >= 1e3 && v < 1e5 ? `${Number((v / 1e3).toFixed(1))} K` : formatCompactNumber(v));

/** One measure per day, one colour. Two measures are two charts, never two axes. */
export function DayChart({ data, title, total, format, height = 150 }: {
  data: { day: string; value: number }[];
  title: string;
  total: string;
  format: (v: number) => string;
  height?: number;
}) {
  return (
    <figure className="min-w-0">
      <figcaption className="mb-2 flex items-baseline justify-between gap-3">
        <span className="text-[13px] font-medium">{title}</span>
        <span className="text-xs text-muted-foreground">{total}</span>
      </figcaption>
      <div style={{ height }} className="w-full" role="img" aria-label={`${title}: ${total}`}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 4, right: 0, bottom: 0, left: 0 }} barCategoryGap={2}>
            <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
            <XAxis dataKey="day" tickFormatter={day} minTickGap={36} tickLine={false} axisLine={{ stroke: "var(--chart-axis)" }} tick={{ fill: "var(--chart-ink-2)", fontSize: 11 }} />
            <YAxis width={38} allowDecimals={false} tickCount={4} tickFormatter={tick} tickLine={false} axisLine={false} tick={{ fill: "var(--chart-ink-2)", fontSize: 11 }} />
            <Tooltip
              cursor={{ fill: "var(--muted)", opacity: 0.6 }}
              content={({ active, payload }) => {
                const d = payload?.[0]?.payload as { day: string; value: number } | undefined;
                return active && d ? (
                  <div className="rounded-lg border bg-popover px-3 py-2 text-xs shadow-lg">
                    <p className="text-muted-foreground">{day(d.day)}</p>
                    <p className="tabular font-medium">{format(d.value)}</p>
                  </div>
                ) : null;
              }}
            />
            <Bar dataKey="value" fill="var(--series-1)" maxBarSize={24} radius={[4, 4, 0, 0]} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}
