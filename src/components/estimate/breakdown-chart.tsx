"use client";
import * as React from "react";
import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BarChart3, Table2 } from "lucide-react";
import { formatCompactNumber, formatINR, formatINRCompact, formatPct } from "@/lib/format";
import { Segmented } from "@/components/ui/segmented";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";

export interface BreakdownDatum {
  key: string;
  label: string;
  value: number;
  sub?: string;
}

const BAR = 18; // px, ≤ 24 per mark spec
const ROW = 34;

function TooltipCard({
  active,
  payload,
  total,
}: {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: BreakdownDatum }>;
  total: number;
}) {
  const d = payload?.[0]?.payload;
  if (!active || !d) return null;
  return (
    <div className="rounded-lg border bg-popover px-3 py-2 text-xs shadow-lg">
      <p className="font-medium text-foreground">{d.label}</p>
      <p className="mt-0.5 tabular text-foreground">{formatINR(d.value)}</p>
      <p className="tabular text-muted-foreground">
        {formatPct(total > 0 ? (d.value / total) * 100 : 0)} of total{d.sub ? ` · ${d.sub}` : ""}
      </p>
    </div>
  );
}

/**
 * Single-series horizontal bar chart (one hue, no legend) with value labels
 * at the bar tips, hover tooltip and a table-view toggle.
 */
export function BreakdownChart({ data, valueLabel = "Amount" }: { data: BreakdownDatum[]; valueLabel?: string }) {
  const [view, setView] = React.useState<"chart" | "table">("chart");
  const total = data.reduce((s, d) => s + d.value, 0);
  const height = Math.max(120, data.length * ROW + 28);

  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <Segmented
          size="xs"
          aria-label="View"
          value={view}
          onChange={setView}
          options={[
            { value: "chart", label: "Chart", icon: <BarChart3 /> },
            { value: "table", label: "Table", icon: <Table2 /> },
          ]}
        />
      </div>
      {data.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">No data for this revision.</p>
      ) : view === "chart" ? (
        <div style={{ height }} className="w-full text-[11px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} layout="vertical" margin={{ top: 0, right: 64, bottom: 0, left: 0 }} barCategoryGap={0}>
              <CartesianGrid horizontal={false} stroke="var(--chart-grid)" strokeWidth={1} />
              <XAxis
                type="number"
                tickFormatter={(v: number) => formatCompactNumber(v)}
                tick={{ fill: "var(--chart-ink-2)", fontSize: 11 }}
                axisLine={{ stroke: "var(--chart-axis)" }}
                tickLine={false}
                className="tabular"
              />
              <YAxis
                type="category"
                dataKey="label"
                width={128}
                tick={{ fill: "var(--chart-ink-2)", fontSize: 12 }}
                axisLine={{ stroke: "var(--chart-axis)" }}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: "var(--muted)", opacity: 0.6 }}
                content={(props) => (
                  <TooltipCard
                    active={props.active}
                    payload={props.payload as ReadonlyArray<{ payload?: BreakdownDatum }> | undefined}
                    total={total}
                  />
                )}
              />
              <Bar
                dataKey="value"
                name={valueLabel}
                fill="var(--series-1)"
                barSize={BAR}
                radius={[0, 4, 4, 0]}
                isAnimationActive={false}
              >
                <LabelList
                  dataKey="value"
                  position="right"
                  formatter={(v: unknown) => formatINRCompact(typeof v === "number" ? v : Number(v))}
                  style={{ fill: "var(--chart-ink)", fontSize: 11, fontVariantNumeric: "tabular-nums" }}
                />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border">
          <Table>
            <THead>
              <tr>
                <TH>Head</TH>
                <TH numeric>{valueLabel}</TH>
                <TH numeric>Share</TH>
              </tr>
            </THead>
            <TBody>
              {data.map((d) => (
                <TR key={d.key}>
                  <TD>
                    {d.label}
                    {d.sub && <span className="ml-2 text-xs text-muted-foreground">{d.sub}</span>}
                  </TD>
                  <TD numeric>{formatINR(d.value)}</TD>
                  <TD numeric className="text-muted-foreground">
                    {formatPct(total > 0 ? (d.value / total) * 100 : 0)}
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </div>
      )}
    </div>
  );
}
