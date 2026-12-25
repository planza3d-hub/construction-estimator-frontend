"use client";
import * as React from "react";
import { RotateCcw } from "lucide-react";
import { formatDate, formatINR, toNumber, perUnitLabel } from "@/lib/format";
import type { RateRow } from "@/lib/types";
import { cn, humanize } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { inputClass } from "@/components/ui/input";
import { SortableTH, Table, TableContainer, TBody, TD, TH, THead, TR, useSort } from "@/components/ui/table";

export interface RateEdit {
  rate: string;
  effective_from: string;
}

type SortKey = "name" | "category" | "rate" | "effective_from";

function scopeOf(r: RateRow): { label: string; variant: "primary" | "info" | "neutral" } {
  if (r.city) return { label: r.city, variant: "primary" };
  if (r.state_code) return { label: r.state_code, variant: "info" };
  return { label: "National", variant: "neutral" };
}

export function RatesGrid({
  rows,
  edits,
  onEdit,
  onReset,
  readOnly,
}: {
  rows: RateRow[];
  edits: Record<string, RateEdit>;
  onEdit: (row: RateRow, patch: Partial<RateEdit>) => void;
  onReset: (row: RateRow) => void;
  readOnly?: boolean;
}) {
  const { sort, onSort } = useSort<SortKey>({ key: "category", dir: "asc" });
  const sorted = React.useMemo(() => {
    if (!sort) return rows;
    const d = sort.dir === "asc" ? 1 : -1;
    const v = (r: RateRow): string | number =>
      sort.key === "rate" ? toNumber(r.rate) ?? 0 : sort.key === "name" ? r.name.toLowerCase() : sort.key === "category" ? `${r.category} ${r.name}`.toLowerCase() : r.effective_from;
    return [...rows].sort((a, b) => (v(a) < v(b) ? -d : v(a) > v(b) ? d : 0));
  }, [rows, sort]);

  return (
    <TableContainer className="max-h-[calc(100vh-320px)] min-h-64">
      <Table className="min-w-[960px]">
        <THead>
          <tr>
            <SortableTH label="Material" sortKey="name" sort={sort} onSort={onSort} />
            <SortableTH label="Category" sortKey="category" sort={sort} onSort={onSort} />
            <TH>Scope</TH>
            <TH>Source</TH>
            <SortableTH label="Rate (₹)" sortKey="rate" sort={sort} onSort={onSort} numeric />
            <TH>Unit</TH>
            <TH numeric>GST</TH>
            <SortableTH label="Effective from" sortKey="effective_from" sort={sort} onSort={onSort} />
            <TH className="w-10" aria-label="Actions" />
          </tr>
        </THead>
        <TBody>
          {sorted.map((r) => {
            const e = edits[r.id];
            const scope = scopeOf(r);
            const rateVal = e?.rate ?? r.rate;
            const invalid = e ? !(Number(e.rate) > 0) : false;
            return (
              <TR key={r.id} className={cn(e && "bg-primary-soft/40 hover:bg-primary-soft/50")}>
                <TD>
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{r.name}</span>
                    {r.sample && (
                      <Badge variant="warning" title="Placeholder seed rate – replace with your own">
                        Sample
                      </Badge>
                    )}
                  </div>
                  <p className="font-mono text-[11px] text-muted-foreground">{r.code}</p>
                </TD>
                <TD className="text-muted-foreground">{humanize(r.category)}</TD>
                <TD>
                  <Badge variant={scope.variant}>{scope.label}</Badge>
                </TD>
                <TD className="text-xs text-muted-foreground">{humanize(r.source)}</TD>
                <TD numeric className="py-1.5">
                  {readOnly ? (
                    formatINR(r.rate, { paise: true })
                  ) : (
                    <input
                      inputMode="decimal"
                      aria-label={`Rate for ${r.name}`}
                      aria-invalid={invalid || undefined}
                      value={rateVal}
                      onChange={(ev) => onEdit(r, { rate: ev.target.value.replace(/[^\d.]/g, "") })}
                      className={cn(inputClass, "tabular h-8 w-32 text-right", "ml-auto")}
                    />
                  )}
                </TD>
                <TD className="text-muted-foreground">/{perUnitLabel(r.unit)}</TD>
                <TD numeric className="text-muted-foreground">
                  {r.gst_pct}%
                </TD>
                <TD className="py-1.5">
                  {readOnly ? (
                    formatDate(r.effective_from)
                  ) : (
                    <input
                      type="date"
                      aria-label={`Effective date for ${r.name}`}
                      value={(e?.effective_from ?? r.effective_from).slice(0, 10)}
                      onChange={(ev) => onEdit(r, { effective_from: ev.target.value })}
                      className={cn(inputClass, "h-8 w-40")}
                    />
                  )}
                </TD>
                <TD>
                  {e && (
                    <button
                      type="button"
                      onClick={() => onReset(r)}
                      aria-label={`Revert ${r.name}`}
                      title="Revert"
                      className="flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <RotateCcw className="size-3.5" />
                    </button>
                  )}
                </TD>
              </TR>
            );
          })}
        </TBody>
      </Table>
    </TableContainer>
  );
}
