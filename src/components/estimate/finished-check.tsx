"use client";
import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api, errorMessage } from "@/lib/api";
import { canEdit, useAuth } from "@/lib/auth";
import { groups, offBy, priceLines, pricesToAsk, verdict, type Verdict } from "@/lib/cost-check";
import { formatIndian } from "@/lib/format";
import { qk } from "@/lib/query-keys";
import type { Estimate } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { InputWithUnit } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/ui/states";

const SAYS: Record<Verdict, { text: string; cls: string }> = {
  close: { text: "Close", cls: "bg-success-soft text-success-soft-foreground" },
  fair: { text: "A little off", cls: "bg-warning-soft text-warning-soft-foreground" },
  far: { text: "Far off", cls: "bg-danger-soft text-danger-soft-foreground" },
};
const amount = (v: number, unit: string) => (unit === "₹" ? `₹${formatIndian(v)}` : `${formatIndian(v)} ${unit}`);
const words = (off: number) => (Math.abs(off) < 0.005 ? "the same" : `${Math.round(Math.abs(off) * 100) || "under 1"}% ${off > 0 ? "more" : "less"} than real`);

/** Real figures of the finished house beside ours. */
export function FinishedCheck({ estimate }: { estimate: Estimate }) {
  const { user } = useAuth();
  const id = estimate.project_id;
  const kept = useQuery({ queryKey: qk.finished(id), queryFn: () => api.estimates.finished(id) });
  if (kept.isPending) return <div className="space-y-3 p-5">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-12" />)}</div>;
  if (kept.isError) return <ErrorState error={kept.error} onRetry={() => kept.refetch()} />;
  return <Sheet key={id} estimate={estimate} kept={kept.data} editable={canEdit(user)} />;
}

function Sheet({ estimate, kept, editable }: { estimate: Estimate; kept: Record<string, number>; editable: boolean }) {
  const qc = useQueryClient();
  const list = React.useMemo(() => groups(estimate), [estimate]);
  const own = React.useMemo(() => pricesToAsk(priceLines(estimate)).own, [estimate]);
  const asText = (d: Record<string, number>) => Object.fromEntries(Object.entries(d).map(([k, v]) => [k, String(v)]));
  const [typed, setTyped] = React.useState<Record<string, string>>(() => asText(kept));
  const num = (k: string) => Number((typed[k] ?? "").replace(/,/g, ""));
  const filled = Object.keys(typed).filter((k) => typed[k].trim() !== "");
  const wrong = filled.filter((k) => !(num(k) > 0));
  const changed = JSON.stringify(Object.entries(asText(kept)).sort()) !== JSON.stringify(filled.map((k) => [k, String(num(k))]).sort());

  const save = useMutation({
    mutationFn: () => api.estimates.keepFinished(estimate.project_id, Object.fromEntries(filled.map((k) => [k, num(k)]))),
    onSuccess: (d) => {
      qc.setQueryData(qk.finished(estimate.project_id), d);
      setTyped(asText(d));
      toast.success("Real figures saved");
    },
    onError: (e) => toast.error("Couldn't save the figures", { description: errorMessage(e) }),
  });

  const seen = list.flatMap((g) => (num(g.key) > 0 ? [{ g, off: offBy(g.ours!, num(g.key)) }] : []));
  const far = seen.filter((s) => verdict(s.off) === "far");
  const money = seen.some((s) => s.g.unit === "₹");

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!wrong.length) save.mutate();
      }}
    >
      <div className="space-y-3 border-b p-5">
        <div>
          <h3 className="font-semibold">Is this house already built?</h3>
          <p className="mt-0.5 max-w-2xl text-sm text-muted-foreground">
            Type what was really used and paid. You see at once how close the software is. Fill only what you know.
          </p>
        </div>
        {seen.length > 0 && (
          <Callout tone={far.length ? "warning" : "success"} title={far.length ? `${seen.length - far.length} of ${seen.length} figures are within 15% of the real house` : seen.length === 1 ? "This figure is within 15% of the real house" : `All ${seen.length} figures are within 15% of the real house`}>
            {far.length > 0 && `Look at: ${far.map((s) => s.g.name.toLowerCase()).join(", ")}.`}
          </Callout>
        )}
        {money && own < 0.8 && (
          <Callout tone="info" title="The money figures still rest on sample prices">
            Enter your own prices first, then compare the rupee lines. The quantities can be compared now.
          </Callout>
        )}
      </div>
      <ul className="divide-y">
        {list.map((g) => {
          const real = num(g.key);
          const off = real > 0 ? offBy(g.ours!, real) : null;
          const v = off === null ? null : verdict(off);
          return (
            <li key={g.key} className="grid items-center gap-x-6 gap-y-2 px-5 py-3 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_11rem_minmax(0,1.3fr)]">
              <div>
                <label htmlFor={`real-${g.key}`} className="text-sm font-medium">{g.name}</label>
                {g.hint && <p className="text-xs text-muted-foreground">{g.hint}</p>}
              </div>
              <p className="tabular text-sm"><span className="text-muted-foreground">We say </span>{amount(Math.round(g.ours!), g.unit)}</p>
              <InputWithUnit
                id={`real-${g.key}`}
                inputMode="decimal"
                placeholder="Real figure"
                prefix={g.unit === "₹" ? "₹" : undefined}
                unit={g.unit === "₹" ? "" : g.unit}
                disabled={!editable}
                value={typed[g.key] ?? ""}
                aria-invalid={wrong.includes(g.key) || undefined}
                onChange={(e) => setTyped((t) => ({ ...t, [g.key]: e.target.value }))}
              />
              <div className="min-h-6 text-sm" aria-live="polite">
                {off !== null && v && (
                  <>
                    <span className={cn("mr-2 rounded-full px-2 py-0.5 text-xs font-medium", SAYS[v].cls)}>{SAYS[v].text}</span>
                    <span className="text-muted-foreground">{words(off)}</span>
                    {v === "far" && <p className="mt-1 text-xs text-muted-foreground">{g.look}</p>}
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {editable && (
        <div className="flex justify-end gap-3 border-t px-5 py-3">
          <Button type="submit" disabled={!changed || wrong.length > 0} loading={save.isPending}>Save the real figures</Button>
        </div>
      )}
    </form>
  );
}
