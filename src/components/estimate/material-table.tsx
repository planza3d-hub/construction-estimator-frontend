"use client";
import * as React from "react";
import { ChevronRight, PackageSearch, Search } from "lucide-react";
import { formatINR, formatQty, toNumber, unitLabel, perUnitLabel } from "@/lib/format";
import type { MaterialLine } from "@/lib/types";
import { cn, humanize } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { SortableTH, Table, TableContainer, TBody, TD, TH, THead, TR, useSort } from "@/components/ui/table";
import { EmptyState } from "@/components/ui/states";
import { Badge } from "@/components/ui/badge";
import { ConfidenceChip } from "@/components/common/status-badge";
import { workHeadOrder, workHeadTitle } from "./work-heads";

type SortKey = "name" | "category" | "quantity" | "amount" | "total";

const sortValue = (m: MaterialLine, k: SortKey): string | number => {
  switch (k) {
    case "name":
      return m.name.toLowerCase();
    case "category":
      return m.category.toLowerCase();
    case "quantity":
      return m.quantity;
    case "amount":
      return toNumber(m.amount) ?? -1;
    case "total":
      return toNumber(m.total) ?? -1;
  }
};

export function MaterialTable({ materials, missing }: { materials: MaterialLine[]; missing: Set<string> }) {
  const [query, setQuery] = React.useState("");
  const [category, setCategory] = React.useState<string | null>(null);
  const [expanded, setExpanded] = React.useState<Set<string>>(() => new Set());
  const { sort, onSort } = useSort<SortKey>({ key: "total", dir: "desc" });

  const categories = React.useMemo(
    () => [...new Set(materials.map((m) => m.category))].sort().map((c) => ({ value: c, label: humanize(c) })),
    [materials],
  );

  const rows = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = materials.filter(
      (m) =>
        (!category || m.category === category) &&
        (!q || m.name.toLowerCase().includes(q) || m.code.toLowerCase().includes(q)),
    );
    if (sort) {
      const dir = sort.dir === "asc" ? 1 : -1;
      list.sort((a, b) => {
        const va = sortValue(a, sort.key);
        const vb = sortValue(b, sort.key);
        return va < vb ? -dir : va > vb ? dir : 0;
      });
    }
    return list;
  }, [materials, query, category, sort]);

  const totals = React.useMemo(
    () =>
      rows.reduce(
        (acc, m) => ({
          amount: acc.amount + (toNumber(m.amount) ?? 0),
          gst: acc.gst + (toNumber(m.gst) ?? 0),
          total: acc.total + (toNumber(m.total) ?? 0),
        }),
        { amount: 0, gst: 0, total: 0 },
      ),
    [rows],
  );

  const toggle = (code: string) =>
    setExpanded((s) => {
      const n = new Set(s);
      if (n.has(code)) n.delete(code);
      else n.add(code);
      return n;
    });

  return (
    <div className="flex flex-col">
      <div className="flex flex-col gap-2 border-b p-3 sm:flex-row sm:items-center">
        <div className="relative flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search materials…"
            className="pl-9"
            aria-label="Search materials"
          />
        </div>
        <Select
          className="sm:w-48"
          aria-label="Filter by category"
          value={category}
          onChange={setCategory}
          options={categories}
          allowNone
          noneLabel="All categories"
        />
        <p className="text-xs text-muted-foreground sm:ml-auto">
          {rows.length} of {materials.length} materials
        </p>
      </div>
      {rows.length === 0 ? (
        <EmptyState
          compact
          icon={<PackageSearch />}
          title="No materials match"
          description="Try a different search or category."
        />
      ) : (
        <TableContainer className="max-h-[640px]">
          <Table className="min-w-[1080px]">
            <THead>
              <tr>
                <TH className="w-8" aria-label="Expand" />
                <SortableTH label="Material" sortKey="name" sort={sort} onSort={onSort} />
                <SortableTH label="Category" sortKey="category" sort={sort} onSort={onSort} />
                <SortableTH label="Quantity" sortKey="quantity" sort={sort} onSort={onSort} numeric />
                <TH numeric>Purchase</TH>
                <TH numeric>Rate</TH>
                <SortableTH label="Amount" sortKey="amount" sort={sort} onSort={onSort} numeric />
                <TH numeric>GST</TH>
                <SortableTH label="Total" sortKey="total" sort={sort} onSort={onSort} numeric />
                <TH>Confidence</TH>
              </tr>
            </THead>
            <TBody>
              {rows.map((m) => {
                const open = expanded.has(m.code);
                const noRate = missing.has(m.code) || m.rate === null;
                return (
                  <React.Fragment key={m.code}>
                    <TR className={cn("cursor-pointer", open && "bg-accent/30")} onClick={() => toggle(m.code)}>
                      <TD className="pr-0">
                        <button
                          type="button"
                          aria-expanded={open}
                          aria-label={`${open ? "Collapse" : "Expand"} ${m.name} breakdown`}
                          onClick={(e) => {
                            e.stopPropagation();
                            toggle(m.code);
                          }}
                          className="flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <ChevronRight className={cn("size-4 transition-transform", open && "rotate-90")} />
                        </button>
                      </TD>
                      <TD>
                        <p className="font-medium">{m.name}</p>
                        <p className="font-mono text-[11px] text-muted-foreground">{m.code}</p>
                      </TD>
                      <TD className="text-muted-foreground">{humanize(m.category)}</TD>
                      <TD numeric className="font-medium">
                        {formatQty(m.quantity, m.unit)}{" "}
                        <span className="font-normal text-muted-foreground">{unitLabel(m.unit)}</span>
                      </TD>
                      <TD numeric>
                        {formatQty(m.purchase_quantity, m.purchase_unit)}{" "}
                        <span className="text-muted-foreground">{unitLabel(m.purchase_unit)}</span>
                      </TD>
                      <TD numeric title={m.rate_source ?? undefined}>
                        {noRate ? (
                          <Badge variant="warning">No rate</Badge>
                        ) : (
                          <>
                            {formatINR(m.rate, { paise: true })}
                            <span className="text-muted-foreground">/{perUnitLabel(m.rate_unit ?? m.purchase_unit)}</span>
                          </>
                        )}
                      </TD>
                      <TD numeric>{formatINR(m.amount)}</TD>
                      <TD numeric>
                        <span className="block">{formatINR(m.gst)}</span>
                        <span className="block text-[11px] text-muted-foreground">{m.gst_pct}%</span>
                      </TD>
                      <TD numeric className="font-semibold">
                        {formatINR(m.total)}
                      </TD>
                      <TD>
                        <ConfidenceChip value={m.confidence} />
                      </TD>
                    </TR>
                    {open && (
                      <tr>
                        <td colSpan={10} className="border-b bg-muted/30 px-4 py-3">
                          <MaterialBreakdown material={m} />
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </TBody>
            <tfoot>
              <tr className="[&_td]:sticky [&_td]:bottom-0 [&_td]:border-t [&_td]:bg-card [&_td]:py-3 [&_td]:font-semibold">
                <td />
                <td className="px-3" colSpan={5}>
                  Total ({rows.length} materials)
                </td>
                <td className="tabular px-3 text-right">{formatINR(totals.amount)}</td>
                <td className="tabular px-3 text-right">{formatINR(totals.gst)}</td>
                <td className="tabular px-3 text-right">{formatINR(totals.total)}</td>
                <td />
              </tr>
            </tfoot>
          </Table>
        </TableContainer>
      )}
    </div>
  );
}

function MaterialBreakdown({ material }: { material: MaterialLine }) {
  const parts = [...material.breakdown].sort((a, b) => workHeadOrder(a.key) - workHeadOrder(b.key));
  const max = Math.max(...parts.map((p) => p.quantity), 0);
  if (parts.length === 0) return <p className="text-xs text-muted-foreground">No work-head breakdown available.</p>;
  return (
    <div className="max-w-2xl space-y-2">
      <p className="text-xs font-medium text-muted-foreground">Quantity by work head</p>
      <ul className="space-y-1.5">
        {parts.map((p) => (
          <li key={p.key} className="grid grid-cols-[140px_1fr_120px] items-center gap-3 text-[13px]">
            <span className="truncate">{workHeadTitle(p.key)}</span>
            <span className="h-2 overflow-hidden rounded-full bg-[color-mix(in_oklch,var(--series-1)_15%,transparent)]">
              <span
                className="block h-full rounded-full bg-[var(--series-1)]"
                style={{ width: `${max > 0 ? (p.quantity / max) * 100 : 0}%` }}
              />
            </span>
            <span className="tabular text-right">
              {formatQty(p.quantity, material.unit)} <span className="text-muted-foreground">{unitLabel(material.unit)}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
