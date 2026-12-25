"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, GitCompareArrows, Minus, Search, TrendingDown, TrendingUp } from "lucide-react";
import { api } from "@/lib/api";
import { qk } from "@/lib/query-keys";
import { formatINR, formatINRCompact, formatQty, formatDateTime, toNumber, unitLabel } from "@/lib/format";
import type { CompareMaterial, EstimateSummary } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useEstimates } from "@/hooks/queries";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { Skeleton, TableSkeleton } from "@/components/ui/skeleton";
import { SortableTH, Table, TableContainer, TBody, TD, TH, THead, TR, useSort } from "@/components/ui/table";

function Delta({ a, b, money, unit }: { a: number | null; b: number | null; money?: boolean; unit?: string }) {
  if (a === null && b === null) return <span className="text-muted-foreground">—</span>;
  const d = (b ?? 0) - (a ?? 0);
  if (Math.abs(d) < 1e-9) return <span className="text-muted-foreground">No change</span>;
  const pct = a ? (d / Math.abs(a)) * 100 : null;
  const up = d > 0;
  return (
    <span
      className={cn(
        "inline-flex items-center justify-end gap-1 font-medium",
        up ? "text-danger-soft-foreground" : "text-success-soft-foreground",
      )}
    >
      {up ? <TrendingUp className="size-3.5" aria-label="increase" /> : <TrendingDown className="size-3.5" aria-label="decrease" />}
      {up ? "+" : "−"}
      {money ? formatINR(Math.abs(d)) : `${formatQty(Math.abs(d), unit)} ${unitLabel(unit)}`}
      {pct !== null && <span className="font-normal opacity-80">({Math.abs(pct).toFixed(1)}%)</span>}
    </span>
  );
}

function SummaryCard({ s, side }: { s: EstimateSummary; side: "A" | "B" }) {
  return (
    <Card className="p-4">
      <p className="text-xs font-medium text-muted-foreground">
        {side === "A" ? "Base" : "Compared"} · R{s.revision}
        {s.label ? ` · ${s.label}` : ""}
      </p>
      <p className="mt-1 text-2xl font-semibold tracking-tight">{formatINRCompact(s.grand_total)}</p>
      <p className="text-xs text-muted-foreground">
        {formatINR(s.cost_per_sqft)}/sqft · {formatDateTime(s.created_at)}
      </p>
    </Card>
  );
}

type SortKey = "name" | "delta" | "amount_b";

export function CompareView({ projectId }: { projectId: string }) {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const list = useEstimates(projectId);
  const a = params.get("a");
  const b = params.get("b");
  const [query, setQuery] = React.useState("");
  const [changedOnly, setChangedOnly] = React.useState(true);
  const { sort, onSort } = useSort<SortKey>({ key: "delta", dir: "desc" });

  const cmp = useQuery({
    queryKey: qk.compare(a ?? "", b ?? ""),
    queryFn: () => api.estimates.compare(a!, b!),
    enabled: !!a && !!b && a !== b,
    staleTime: Infinity,
  });

  const setParam = (key: "a" | "b", v: string | null) => {
    const next = new URLSearchParams(params.toString());
    if (v) next.set(key, v);
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
  };

  const options = (list.data ?? []).map((s) => ({
    value: s.id,
    label: `R${s.revision}${s.label ? ` · ${s.label}` : ""} — ${formatINRCompact(s.grand_total)}`,
  }));

  const rows = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    const delta = (m: CompareMaterial) => (toNumber(m.amount_b) ?? 0) - (toNumber(m.amount_a) ?? 0);
    const changed = (m: CompareMaterial) =>
      Math.abs(delta(m)) > 0.005 || Math.abs((m.qty_b ?? 0) - (m.qty_a ?? 0)) > 1e-9;
    const list = (cmp.data?.materials ?? []).filter(
      (m) => (!changedOnly || changed(m)) && (!q || m.name.toLowerCase().includes(q) || m.code.toLowerCase().includes(q)),
    );
    if (sort) {
      const dir = sort.dir === "asc" ? 1 : -1;
      list.sort((x, y) => {
        const vx = sort.key === "name" ? x.name : sort.key === "delta" ? Math.abs(delta(x)) : toNumber(x.amount_b) ?? 0;
        const vy = sort.key === "name" ? y.name : sort.key === "delta" ? Math.abs(delta(y)) : toNumber(y.amount_b) ?? 0;
        return vx < vy ? -dir : vx > vy ? dir : 0;
      });
    }
    return list;
  }, [cmp.data, query, changedOnly, sort]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <Button asChild variant="ghost" size="sm" className="self-start">
          <Link href={`/projects/${projectId}/estimate`}>
            <ArrowLeft /> Back to estimate
          </Link>
        </Button>
        <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center lg:justify-end">
          <Select aria-label="Base revision" className="sm:w-72" value={a} onChange={(v) => setParam("a", v)} options={options} placeholder="Base revision" />
          <ArrowRight className="hidden size-4 shrink-0 text-muted-foreground sm:block" />
          <Select aria-label="Compared revision" className="sm:w-72" value={b} onChange={(v) => setParam("b", v)} options={options} placeholder="Compare with" />
        </div>
      </div>

      {list.isError ? (
        <ErrorState error={list.error} onRetry={() => list.refetch()} />
      ) : !a || !b || a === b ? (
        <Card>
          <EmptyState
            icon={<GitCompareArrows />}
            title="Pick two different revisions"
            description="Choose a base revision and another to compare quantities and amounts material by material."
          />
        </Card>
      ) : cmp.isPending ? (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-24 rounded-xl" />
            ))}
          </div>
          <Card>
            <TableSkeleton rows={8} cols={6} />
          </Card>
        </div>
      ) : cmp.isError ? (
        <ErrorState error={cmp.error} onRetry={() => cmp.refetch()} />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <SummaryCard s={cmp.data.a} side="A" />
            <SummaryCard s={cmp.data.b} side="B" />
            <Card className="p-4">
              <p className="text-xs font-medium text-muted-foreground">Difference</p>
              <p className="mt-1 text-2xl font-semibold tracking-tight">
                <Delta a={toNumber(cmp.data.a.grand_total)} b={toNumber(cmp.data.b.grand_total)} money />
              </p>
              <p className="text-xs text-muted-foreground">
                Cost/sqft: <Delta a={toNumber(cmp.data.a.cost_per_sqft)} b={toNumber(cmp.data.b.cost_per_sqft)} money />
              </p>
            </Card>
          </div>
          <Card className="overflow-hidden">
            <div className="flex flex-col gap-3 border-b p-3 sm:flex-row sm:items-center">
              <div className="relative sm:w-72">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search materials & labour…" className="pl-9" aria-label="Search materials and labour trades" />
              </div>
              <div className="flex items-center gap-2">
                <Switch id="changed-only" checked={changedOnly} onCheckedChange={setChangedOnly} />
                <Label htmlFor="changed-only">Changed only</Label>
              </div>
              <p className="text-xs text-muted-foreground sm:ml-auto">{rows.length} materials & labour trades</p>
            </div>
            {rows.length === 0 ? (
              <EmptyState compact icon={<Minus />} title="No differences" description="Nothing changed between these revisions for the current filter." />
            ) : (
              <TableContainer className="max-h-[640px]">
                <Table className="min-w-[960px]">
                  <THead>
                    <tr>
                      <SortableTH label="Material / trade" sortKey="name" sort={sort} onSort={onSort} />
                      <TH numeric>Qty A</TH>
                      <TH numeric>Qty B</TH>
                      <TH numeric>Qty Δ</TH>
                      <TH numeric>Amount A</TH>
                      <SortableTH label="Amount B" sortKey="amount_b" sort={sort} onSort={onSort} numeric />
                      <SortableTH label="Amount Δ" sortKey="delta" sort={sort} onSort={onSort} numeric />
                    </tr>
                  </THead>
                  <TBody>
                    {rows.map((m) => {
                      const added = m.qty_a === null;
                      const removed = m.qty_b === null;
                      return (
                        <TR key={m.code} className={cn(added && "bg-success-soft/40", removed && "bg-danger-soft/40")}>
                          <TD>
                            <p className="font-medium">
                              {m.name}
                              {added && <span className="ml-2 text-[11px] font-medium text-success-soft-foreground">New</span>}
                              {removed && <span className="ml-2 text-[11px] font-medium text-danger-soft-foreground">Removed</span>}
                            </p>
                            <p className="font-mono text-[11px] text-muted-foreground">{m.code}</p>
                          </TD>
                          <TD numeric>{m.qty_a === null ? "—" : `${formatQty(m.qty_a, m.unit)} ${unitLabel(m.unit)}`}</TD>
                          <TD numeric>{m.qty_b === null ? "—" : `${formatQty(m.qty_b, m.unit)} ${unitLabel(m.unit)}`}</TD>
                          <TD numeric><Delta a={m.qty_a} b={m.qty_b} unit={m.unit} /></TD>
                          <TD numeric>{formatINR(m.amount_a)}</TD>
                          <TD numeric>{formatINR(m.amount_b)}</TD>
                          <TD numeric><Delta a={toNumber(m.amount_a)} b={toNumber(m.amount_b)} money /></TD>
                        </TR>
                      );
                    })}
                  </TBody>
                </Table>
              </TableContainer>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
