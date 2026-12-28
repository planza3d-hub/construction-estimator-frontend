"use client";
import * as React from "react";
import Link from "next/link";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check, Copy, IndianRupee } from "lucide-react";
import { api, errorMessage } from "@/lib/api";
import { may, useAuth } from "@/lib/auth";
import { priceLines, pricesToAsk } from "@/lib/cost-check";
import { formatINRCompact, formatIndian, formatQtyUnit, perUnitLabel, unitLabel } from "@/lib/format";
import { qk } from "@/lib/query-keys";
import type { Estimate } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { InputWithUnit } from "@/components/ui/input";

const pct = (x: number) => `${Math.round(x * 100)}%`;

/** The few prices that decide most of this cost, to be replaced by the company's own. */
export function YourPrices({ estimate, recalculate }: { estimate: Estimate; recalculate?: () => void }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const lines = React.useMemo(() => priceLines(estimate), [estimate]);
  const { ask, own, after } = React.useMemo(() => pricesToAsk(lines), [lines]);
  const [open, setOpen] = React.useState(false);
  const [typed, setTyped] = React.useState<Record<string, string>>({});
  const value = (code: string) => Number((typed[code] ?? "").replace(/,/g, ""));
  const given = ask.filter((l) => (typed[l.code] ?? "").trim() !== "");
  const wrong = given.filter((l) => !(value(l.code) > 0));
  const change = given.reduce((s, l) => s + (value(l.code) > 0 ? l.cost * (value(l.code) / l.rate - 1) : 0), 0);
  // ten times more or less is nearly always a wrong unit
  const odd = (code: string, rate: number) => value(code) > 0 && (value(code) > rate * 5 || value(code) < rate / 5);

  const save = useMutation({
    mutationFn: () => {
      const day = new Date().toLocaleDateString("en-CA");
      const from = estimate.rate_date && estimate.rate_date < day ? estimate.rate_date : day;
      return api.rates.upsert(
        given.map((l) => ({ code: l.code, state_code: estimate.site.state_code, city: estimate.site.city, unit: l.unit, rate: value(l.code).toFixed(2), effective_from: from, source: "company_rates" as const })),
      );
    },
    onSuccess: () => {
      toast.success(`${given.length} of your prices saved for ${estimate.site.city}`);
      setTyped({});
      setOpen(false);
      void qc.invalidateQueries({ queryKey: qk.rates.all });
      recalculate?.();
    },
    onError: (e) => toast.error("Couldn't save the prices", { description: errorMessage(e) }),
  });

  if (!ask.length) return null;
  const editable = may(user, "rates");
  const copy = async () => {
    const list = ask.filter((l) => !l.labour);
    const text = `Please send your best price, delivered to ${estimate.site.city}, without GST:\n${list.map((l, i) => `${i + 1}. ${l.name}: ${formatQtyUnit(l.quantity, l.unit)}. Price per ${perUnitLabel(l.unit)}: `).join("\n")}`;
    try {
      await navigator.clipboard.writeText(text);
      toast.success("List copied. Paste it in a message to your supplier.");
    } catch {
      toast.error("The browser did not allow copying");
    }
  };

  return (
    <Card className="overflow-hidden" role="region" aria-label="Your prices">
      <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-warning-soft text-warning-soft-foreground">
          <IndianRupee className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold">
            {own < 0.005 ? "This cost uses sample prices" : `${pct(own)} of this cost uses your own prices`}
          </h3>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Enter {ask.length === 1 ? "one price" : `these ${ask.length} prices`} and {pct(after)} of the cost is on your own rates.
          </p>
          <div className="mt-2.5 h-2 max-w-md overflow-hidden rounded-full bg-muted" role="img" aria-label={`${pct(own)} own prices now, ${pct(after)} after`}>
            <div className="relative h-full rounded-full bg-success/30 transition-[width] duration-500" style={{ width: pct(after) }}>
              <div className="absolute inset-y-0 left-0 rounded-full bg-success" style={{ width: `${(own / after) * 100}%` }} />
            </div>
          </div>
        </div>
        {editable ? (
          <Button variant={open ? "outline" : "default"} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
            {open ? "Close" : "Enter my prices"}
          </Button>
        ) : (
          <p className="max-w-48 text-xs text-muted-foreground">An admin, estimator or purchase user can enter them.</p>
        )}
      </div>

      {open && editable && (
        <form
          className="border-t"
          onSubmit={(e) => {
            e.preventDefault();
            if (given.length && !wrong.length) save.mutate();
          }}
        >
          <ul className="grid gap-px bg-border sm:grid-cols-2">
            {ask.map((l) => (
              <li key={l.code} className="flex flex-wrap items-center gap-x-3 gap-y-2 bg-card px-5 py-3">
                <div className="min-w-0 flex-1 basis-40">
                  <label htmlFor={`price-${l.code}`} className="block text-sm font-medium">{l.name}</label>
                  <p className="tabular text-xs text-muted-foreground">
                    {l.labour ? `${formatIndian(l.quantity)} days` : formatQtyUnit(l.quantity, l.unit)} · {formatINRCompact(l.cost)}
                  </p>
                  {odd(l.code, l.rate) && <p className="text-xs text-warning-soft-foreground">Is this per {perUnitLabel(l.unit)}? The sample is ₹{formatIndian(l.rate)}.</p>}
                </div>
                <div className="flex items-center gap-1.5">
                  <InputWithUnit
                    id={`price-${l.code}`}
                    className="w-40"
                    inputMode="decimal"
                    prefix="₹"
                    unit={`/${perUnitLabel(l.unit) || unitLabel(l.unit)}`}
                    placeholder={formatIndian(l.rate, l.rate % 1 ? 2 : 0)}
                    value={typed[l.code] ?? ""}
                    aria-invalid={wrong.includes(l) || undefined}
                    onChange={(e) => setTyped((t) => ({ ...t, [l.code]: e.target.value }))}
                  />
                  <Button type="button" size="icon-sm" variant="ghost" title="The sample price is right" aria-label={`The sample price of ${l.name} is right`} onClick={() => setTyped((t) => ({ ...t, [l.code]: String(l.rate) }))}>
                    <Check />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center gap-3 border-t px-5 py-3">
            <p className="min-w-0 flex-1 basis-60 text-xs text-muted-foreground">
              Without GST. Used for every project in {estimate.site.city}.{" "}
              <Link href="/rates" className="text-primary hover:underline">All prices</Link>
            </p>
            {given.length > 0 && !wrong.length && Math.abs(change) >= 500 && (
              <p className="tabular text-sm font-medium" aria-live="polite">
                about {formatINRCompact(Math.abs(change))} {change > 0 ? "more" : "less"}
              </p>
            )}
            <Button type="button" variant="outline" onClick={copy}>
              <Copy /> Copy list for a supplier
            </Button>
            <Button type="submit" disabled={!given.length || wrong.length > 0} loading={save.isPending}>
              {recalculate ? "Save and calculate again" : "Save"}
            </Button>
          </div>
        </form>
      )}
    </Card>
  );
}
