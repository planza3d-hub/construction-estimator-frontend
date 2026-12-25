"use client";
import { BookMarked, FunctionSquare, HardHat, IndianRupee } from "lucide-react";
import { formatINR, formatIndian, formatQty, formatQtyUnit, perUnitLabel, toNumber, unitLabel } from "@/lib/format";
import type { BoqItem, MaterialLine } from "@/lib/types";
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { ConfidenceChip } from "@/components/common/status-badge";
import { materialPart } from "./labour";

export function DerivationSheet({
  item,
  materials,
  onOpenChange,
}: {
  item: BoqItem | null;
  materials: Map<string, MaterialLine>;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Sheet open={!!item} onOpenChange={onOpenChange}>
      <SheetContent className="sm:max-w-2xl">
        {item && (
          <>
            <SheetHeader>
              <div className="flex flex-wrap items-center gap-2">
                <ConfidenceChip value={item.confidence} />
                {item.floor && <Badge variant="outline">{item.floor}</Badge>}
              </div>
              <SheetTitle className="leading-snug">{item.description}</SheetTitle>
              <SheetDescription className="tabular text-foreground">
                <span className="text-2xl font-semibold tracking-tight">{formatQty(item.quantity, item.unit)}</span>{" "}
                <span className="text-muted-foreground">{unitLabel(item.unit)}</span>
              </SheetDescription>
            </SheetHeader>
            <SheetBody className="space-y-6">
              {item.amount !== undefined && (
                <section className="space-y-2">
                  <h3 className="flex items-center gap-2 text-sm font-semibold">
                    <IndianRupee className="size-4 text-primary" /> Cost (excl. GST)
                  </h3>
                  <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {[
                      ["Material", formatINR(materialPart(item))],
                      ["Labour", formatINR(item.labour_cost ?? 0)],
                      ["Amount", formatINR(item.amount)],
                      ["Rate", `${formatINR(item.unit_rate)}/${perUnitLabel(item.unit)}`],
                    ].map(([k, v]) => (
                      <div key={k} className="rounded-lg border px-3 py-2">
                        <dt className="text-[11px] text-muted-foreground">{k}</dt>
                        <dd className="tabular text-[13px] font-medium">{v}</dd>
                      </div>
                    ))}
                  </dl>
                  {item.labour_note && <p className="text-xs text-muted-foreground">{item.labour_note}.</p>}
                </section>
              )}
              {item.labour && item.labour.length > 0 && (
                <section className="space-y-2">
                  <h3 className="flex items-center gap-2 text-sm font-semibold">
                    <HardHat className="size-4 text-primary" /> Labour
                  </h3>
                  <div className="overflow-hidden rounded-lg border">
                    <Table>
                      <THead>
                        <tr>
                          <TH>Trade</TH>
                          <TH numeric>Man-days</TH>
                          <TH numeric>Rate / day</TH>
                          <TH numeric>Amount</TH>
                        </tr>
                      </THead>
                      <TBody>
                        {item.labour.map((l) => (
                          <TR key={l.code}>
                            <TD>{l.name}</TD>
                            <TD numeric>{formatIndian(l.days, 2)}</TD>
                            <TD numeric>{l.rate === null ? "No rate" : formatINR(l.rate)}</TD>
                            <TD numeric>{formatINR(l.amount)}</TD>
                          </TR>
                        ))}
                      </TBody>
                    </Table>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Man-days = labour norm per {unitLabel(item.unit)} × {formatQtyUnit(item.quantity, item.unit)} (norms book › labour).
                  </p>
                </section>
              )}
              {item.derivation ? (
                <>
                  <section className="space-y-2">
                    <h3 className="flex items-center gap-2 text-sm font-semibold">
                      <FunctionSquare className="size-4 text-primary" /> Formula
                    </h3>
                    <pre className="overflow-x-auto whitespace-pre-wrap rounded-lg border bg-muted/50 p-3 font-mono text-[13px] leading-relaxed">
                      {item.derivation.formula}
                    </pre>
                  </section>
                  {item.derivation.inputs.length > 0 && (
                    <section className="space-y-2">
                      <h3 className="text-sm font-semibold">Inputs</h3>
                      <div className="overflow-hidden rounded-lg border">
                        <Table>
                          <THead>
                            <tr>
                              <TH>Name</TH>
                              <TH numeric>Value</TH>
                              <TH>Unit</TH>
                            </tr>
                          </THead>
                          <TBody>
                            {item.derivation.inputs.map((inp, i) => (
                              <TR key={`${inp.name}-${i}`}>
                                <TD>{inp.name}</TD>
                                <TD numeric>
                                  {typeof inp.value === "number" ? formatQty(inp.value, inp.unit) : inp.value}
                                </TD>
                                <TD className="text-muted-foreground">{unitLabel(inp.unit) || "—"}</TD>
                              </TR>
                            ))}
                          </TBody>
                        </Table>
                      </div>
                    </section>
                  )}
                  {item.derivation.references.length > 0 && (
                    <section className="space-y-2">
                      <h3 className="flex items-center gap-2 text-sm font-semibold">
                        <BookMarked className="size-4 text-primary" /> References
                      </h3>
                      <div className="flex flex-wrap gap-1.5">
                        {item.derivation.references.map((r) => (
                          <Badge key={r} variant="outline" className="text-xs">
                            {r}
                          </Badge>
                        ))}
                      </div>
                    </section>
                  )}
                </>
              ) : (
                <p className="text-sm text-muted-foreground">No derivation recorded for this item.</p>
              )}
              {item.materials.length > 0 && (
                <section className="space-y-2">
                  <h3 className="text-sm font-semibold">Materials consumed</h3>
                  <ul className="divide-y rounded-lg border">
                    {item.materials.map((m) => (
                      <li key={m.code} className="flex items-center justify-between gap-4 px-3 py-2 text-[13px]">
                        <span className="min-w-0">
                          <span className="block truncate">{materials.get(m.code)?.name ?? m.code}</span>
                          <span className="font-mono text-[11px] text-muted-foreground">{m.code}</span>
                        </span>
                        <span className="shrink-0 text-right">
                          <span className="tabular block font-medium">{formatQtyUnit(m.quantity, m.unit)}</span>
                          {toNumber(m.amount) !== null && (
                            <span className="tabular block text-[11px] text-muted-foreground">{formatINR(m.amount)}</span>
                          )}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </SheetBody>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
