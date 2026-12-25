"use client";
import * as React from "react";
import { HardHat } from "lucide-react";
import { formatINR, formatIndian, toNumber } from "@/lib/format";
import type { EstimateTotals, LabourLine } from "@/lib/types";
import { Table, TableContainer, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { EmptyState } from "@/components/ui/states";
import { Badge } from "@/components/ui/badge";
import { workHeadOrder, workHeadTitle } from "./work-heads";

/**
 * Labour by trade: total man-days (for site planning), day rate and amount,
 * with the man-days split by work head.
 */
export function LabourTable({ labour, summary }: { labour: LabourLine[]; summary: EstimateTotals }) {
  const totalDays = labour.reduce((s, l) => s + l.days, 0);
  const totalAmount = labour.reduce((s, l) => s + (toNumber(l.amount) ?? 0), 0);
  const overhead = toNumber(summary.labour_overhead) ?? 0;

  if (!summary.include_labour) {
    return (
      <EmptyState
        compact
        icon={<HardHat />}
        title="Labour excluded"
        description="This revision was estimated material-only. Turn on “Include labour” in the cost step and re-estimate."
      />
    );
  }
  if (labour.length === 0) {
    return <EmptyState compact icon={<HardHat />} title="No labour lines" description="No BOQ item in this revision carries labour." />;
  }

  return (
    <div className="flex flex-col">
      <p className="border-b px-4 py-3 text-xs text-muted-foreground">
        Man-days = labour norms (norms book › labour, CPWD Analysis of Rates style) × BOQ quantities. Formwork, excavation,
        anti-termite, electrical points and installed services are works rates that already include their labour.
      </p>
      <TableContainer className="max-h-[640px]">
        <Table className="min-w-[860px]">
          <THead>
            <tr>
              <TH>Trade</TH>
              <TH numeric>Man-days</TH>
              <TH numeric>Rate / day</TH>
              <TH numeric>Amount</TH>
              <TH>Where (man-days by work head)</TH>
            </tr>
          </THead>
          <TBody>
            {labour.map((l) => (
              <TR key={l.code}>
                <TD>
                  <p className="font-medium">{l.name}</p>
                  <p className="font-mono text-[11px] text-muted-foreground">{l.code}</p>
                </TD>
                <TD numeric className="font-medium">
                  {formatIndian(l.days, 1)}
                </TD>
                <TD numeric title={l.rate_source ?? undefined}>
                  {l.rate === null ? (
                    <Badge variant="warning">No rate</Badge>
                  ) : (
                    <>
                      {formatINR(l.rate)}
                      {l.rate_is_sample && <span className="ml-1 text-[11px] text-muted-foreground">sample</span>}
                    </>
                  )}
                </TD>
                <TD numeric className="font-semibold">
                  {formatINR(l.amount)}
                </TD>
                <TD className="text-xs text-muted-foreground">
                  {[...l.breakdown]
                    .sort((a, b) => workHeadOrder(a.key) - workHeadOrder(b.key))
                    .map((b) => `${workHeadTitle(b.key)} ${formatIndian(b.quantity, 1)}`)
                    .join(" · ")}
                </TD>
              </TR>
            ))}
          </TBody>
          <tfoot>
            <tr className="[&_td]:border-t [&_td]:bg-card [&_td]:py-3 [&_td]:font-semibold">
              <td className="px-3">Total ({labour.length} trades)</td>
              <td className="tabular px-3 text-right">{formatIndian(totalDays, 0)}</td>
              <td />
              <td className="tabular px-3 text-right">{formatINR(totalAmount)}</td>
              <td />
            </tr>
            {overhead > 0 && (
              <tr className="[&_td]:py-2 [&_td]:text-muted-foreground">
                <td className="px-3">Contractor overhead & profit ({summary.labour_overhead_pct}%)</td>
                <td />
                <td />
                <td className="tabular px-3 text-right">{formatINR(overhead)}</td>
                <td />
              </tr>
            )}
          </tfoot>
        </Table>
      </TableContainer>
    </div>
  );
}
