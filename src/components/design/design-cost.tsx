"use client";
// What a design does to the BOQ total.
import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import type { FloorPlan, ProjectIntake } from "@/lib/types";
import { api, errorMessage } from "@/lib/api";
import { formatINR } from "@/lib/format";

/** BOQ total with and without the design, priced by the same service as the BOQ. */
export function CostChange({ plans, before, intake }: { plans: FloorPlan[]; before: FloorPlan[]; intake?: ProjectIntake | null }) {
  const ready = !!intake?.location?.city && !!intake.property?.subtype;
  const key = (p: FloorPlan[]) => JSON.stringify(p.map((x) => [x.id, x.designs, x.objects, x.front, x.openings]));
  const [settled, setSettled] = React.useState({ plans, before });
  React.useEffect(() => {
    const t = setTimeout(() => setSettled({ plans, before }), 900);
    return () => clearTimeout(t);
  }, [plans, before]);
  const total = async (p: FloorPlan[]) => Number((await api.estimates.preview(intake!, p)).summary.grand_total);
  const a = useQuery({ queryKey: ["design-cost", key(settled.before)], queryFn: () => total(settled.before), enabled: ready, staleTime: 60_000, retry: false });
  const b = useQuery({ queryKey: ["design-cost", key(settled.plans)], queryFn: () => total(settled.plans), enabled: ready, staleTime: 60_000, retry: false });
  if (!ready) return <p className="text-muted-foreground">The cost shows here once the project has a city and building type.</p>;
  if (a.isError || b.isError) return <p className="text-muted-foreground">Cost not available: {errorMessage(a.error ?? b.error)}</p>;
  if (a.data === undefined || b.data === undefined || settled.plans !== plans) return <p className="flex items-center gap-1.5 text-muted-foreground"><Loader2 className="size-3 animate-spin" /> Working out the cost…</p>;
  const d = b.data - a.data;
  const front = plans[0]?.front !== before[0]?.front;
  const storeys = plans.filter((p, i) => p !== before[i]).reduce((n, p) => n + Math.max(1, p.levels || 1), 0);
  return (
    <div>
      <p className="flex justify-between font-medium">
        <span>BOQ total{storeys > 1 && !front && <span className="font-normal text-muted-foreground"> · all {storeys} storeys with this plan</span>}</span>
        <span className="tabular">{d >= 0 ? "+" : "−"} {formatINR(Math.abs(d))}</span>
      </p>
      <p className="text-[11px] text-muted-foreground">{front ? "Stone, wood, louvres, railings and lights of the front use sample rates until you enter yours." : "Cabinets, panelling, lights and furniture use sample rates until you enter yours."}</p>
    </div>
  );
}
