"use client";
import * as React from "react";
import { ChevronRight } from "lucide-react";
import { formatINR, formatINRCompact, formatQty, toNumber, unitLabel } from "@/lib/format";
import type { BoqItem, BoqSection, MaterialLine, WorkHeadCost } from "@/lib/types";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { ConfidenceChip } from "@/components/common/status-badge";
import { DerivationSheet } from "./derivation-sheet";
import { workHeadOrder, workHeadTitle } from "./work-heads";

export function BoqAccordion({
  boq,
  byWorkHead,
  materials,
}: {
  boq: BoqSection[];
  byWorkHead: WorkHeadCost[];
  materials: MaterialLine[];
}) {
  const [selected, setSelected] = React.useState<BoqItem | null>(null);
  const matMap = React.useMemo(() => new Map(materials.map((m) => [m.code, m])), [materials]);
  const amounts = React.useMemo(() => new Map(byWorkHead.map((w) => [w.work_head, w.amount])), [byWorkHead]);
  const sections = React.useMemo(
    () => [...boq].sort((a, b) => workHeadOrder(a.work_head) - workHeadOrder(b.work_head)),
    [boq],
  );

  if (sections.length === 0) return <p className="p-6 text-sm text-muted-foreground">No BOQ items in this revision.</p>;

  return (
    <>
      <Accordion type="multiple" defaultValue={sections.slice(0, 1).map((s) => s.work_head)}>
        {sections.map((s, idx) => (
          <AccordionItem key={s.work_head} value={s.work_head}>
            <AccordionTrigger>
              <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-muted text-[11px] font-semibold text-muted-foreground tabular">
                {idx + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate">{workHeadTitle(s.work_head, s.title)}</span>
                <span className="block text-xs font-normal text-muted-foreground">
                  {s.items.length} item{s.items.length === 1 ? "" : "s"}
                  {(toNumber(s.labour_cost) ?? 0) > 0 && ` · labour ${formatINRCompact(s.labour_cost)}`}
                </span>
              </span>
              {amounts.get(s.work_head) && (
                <span className="tabular text-sm font-medium">{formatINRCompact(amounts.get(s.work_head))}</span>
              )}
            </AccordionTrigger>
            <AccordionContent className="px-2 pb-3">
              <ul className="divide-y rounded-lg border bg-card">
                {s.items.map((it) => (
                  <li key={it.id}>
                    <button
                      type="button"
                      onClick={() => setSelected(it)}
                      className="group grid w-full grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 px-3 py-2.5 text-left transition hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:grid-cols-[1fr_140px_130px_120px_100px_16px]"
                    >
                      <span className="min-w-0 text-[13px] leading-5">{it.description}</span>
                      <span className="hidden truncate text-xs text-muted-foreground sm:block">{it.floor ?? "—"}</span>
                      <span className="tabular text-right text-[13px] font-medium">
                        {formatQty(it.quantity, it.unit)} <span className="font-normal text-muted-foreground">{unitLabel(it.unit)}</span>
                      </span>
                      <span className="hidden text-right sm:block">
                        {it.amount !== undefined ? (
                          <>
                            <span className="tabular block text-[13px] font-medium" title={`Material + labour: ${formatINR(it.amount)}`}>
                              {formatINR(it.amount)}
                            </span>
                            <span className="tabular block text-[11px] text-muted-foreground">
                              {(toNumber(it.labour_cost) ?? 0) > 0
                                ? `incl. labour ${formatINRCompact(it.labour_cost)}`
                                : it.labour_note
                                  ? "labour in rate"
                                  : "material only"}
                            </span>
                          </>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </span>
                      <span className="hidden sm:block">
                        <ConfidenceChip value={it.confidence} />
                      </span>
                      <ChevronRight className="hidden size-4 text-muted-foreground opacity-0 transition group-hover:opacity-100 sm:block" />
                    </button>
                  </li>
                ))}
              </ul>
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
      <DerivationSheet item={selected} materials={matMap} onOpenChange={(o) => !o && setSelected(null)} />
    </>
  );
}
