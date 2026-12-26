"use client";
// Lines of work with quantity and rate, picked from the BOQ or typed.
import * as React from "react";
import { Plus, Trash2 } from "lucide-react";
import { formatINR, unitLabel } from "@/lib/format";
import { useBoqItems } from "@/lib/works/hooks";
import { UNITS, num, paise, read } from "@/lib/works/words";
import type { N } from "@/lib/works/types";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { Input, InputWithUnit } from "@/components/ui/input";

export interface Row {
  key: string;
  id?: string;
  what: string;
  unit: string;
  qty: string;
  rate: string;
}
export const emptyRow = (): Row => ({ key: crypto.randomUUID(), what: "", unit: "m²", qty: "", rate: "" });
export const toRow = (l: { id?: string; what: string; unit: string; qty: N; rate?: N | null }): Row => ({ key: l.id ?? crypto.randomUUID(), id: l.id, what: l.what, unit: l.unit, qty: String(num(l.qty)), rate: String(num(l.rate)) });
export const fromRows = (rows: Row[]) => rows.map((r) => ({ id: r.id, what: r.what, unit: r.unit, qty: read(r.qty), rate: read(r.rate) }));
export const complete = (rows: Row[]) => rows.length > 0 && rows.every((r) => r.what.trim() && r.unit.trim() && read(r.qty) && read(r.rate) >= 0);
export const sumOf = (rows: Row[]) => rows.reduce((n, r) => n + paise((read(r.qty) || 0) * (read(r.rate) || 0)), 0);

const units = UNITS.map((u) => ({ value: u, label: u }));

export function Lines({ project, rows, onChange, less }: { project: string; rows: Row[]; onChange: (r: Row[]) => void; /** Quantities below zero are allowed. */ less?: boolean }) {
  const boq = useBoqItems(project, true);
  const set = (i: number, p: Partial<Row>) => onChange(rows.map((r, k) => (k === i ? { ...r, ...p } : r)));
  return (
    <div className="space-y-2">
      <div className="hidden grid-cols-[1fr_6.5rem_6rem_7.5rem_7rem_1.75rem] gap-2 text-xs text-muted-foreground md:grid" aria-hidden>
        <span>Work</span><span>Unit</span><span>Quantity</span><span>Rate</span><span className="text-right">Amount</span><span />
      </div>
      {rows.map((r, i) => (
        <div key={r.key} className="grid grid-cols-3 items-center gap-2 max-md:rounded-lg max-md:border max-md:p-2 md:grid-cols-[1fr_6.5rem_6rem_7.5rem_7rem_1.75rem]">
          <div className="max-md:col-span-3">
            <Combobox
              value={r.what}
              items={boq}
              allowCustom
              placeholder="Choose or type the work"
              searchPlaceholder="Search the BOQ or type your own"
              emptyText="Type what is done"
              onChange={(what) => {
                const b = boq.find((x) => x.value === what);
                set(i, b ? { what, unit: unitLabel(b.unit), rate: r.rate || String(b.rate || "") } : { what });
              }}
            />
          </div>
          <Combobox value={r.unit} items={units} allowCustom placeholder="Unit" onChange={(unit) => set(i, { unit })} />
          <Input aria-label="Quantity" placeholder="Quantity" inputMode={less ? "text" : "decimal"} value={r.qty} onChange={(e) => set(i, { qty: e.target.value })} className="tabular" />
          <InputWithUnit aria-label="Rate" placeholder="Rate" prefix="₹" unit="" inputMode="decimal" value={r.rate} onChange={(e) => set(i, { rate: e.target.value })} className="[&_input]:pr-2" />
          <span className="tabular text-right text-sm max-md:col-span-2">{formatINR(paise((read(r.qty) || 0) * (read(r.rate) || 0)), { paise: true })}</span>
          <Button type="button" size="icon-xs" variant="ghost" aria-label={`Remove ${r.what || "line"}`} disabled={rows.length === 1} onClick={() => onChange(rows.filter((_, k) => k !== i))} className="max-md:justify-self-end"><Trash2 /></Button>
        </div>
      ))}
      <Button type="button" size="sm" variant="outline" onClick={() => onChange([...rows, emptyRow()])}><Plus /> Add a line</Button>
    </div>
  );
}
