"use client";
import * as React from "react";
import { Boxes, ClipboardCheck, ClipboardList, HardHat, PieChart } from "lucide-react";
import { toNumber, formatArea, formatDateTime, formatINRCompact } from "@/lib/format";
import type { Estimate } from "@/lib/types";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EstimateKpis } from "./estimate-kpis";
import { CostComposition } from "./cost-composition";
import { BreakdownChart, type BreakdownDatum } from "./breakdown-chart";
import { MaterialTable } from "./material-table";
import { LabourTable } from "./labour-table";
import { BoqAccordion } from "./boq-accordion";
import { EstimateIssues } from "./estimate-issues";
import { YourPrices } from "./your-prices";
import { FinishedCheck } from "./finished-check";
import { workHeadOrder, workHeadTitle } from "./work-heads";

/** `latest`: older figures are history, their prices are not asked for. */
export function EstimateView({ estimate, latest, recalculate }: { estimate: Estimate; latest: boolean; recalculate?: () => void }) {
  const [breakdownBy, setBreakdownBy] = React.useState<"head" | "floor">("head");
  const missing = React.useMemo(() => new Set(estimate.missing_rates.map((m) => m.code)), [estimate.missing_rates]);

  const byHead: BreakdownDatum[] = React.useMemo(
    () =>
      [...estimate.by_work_head]
        .sort((a, b) => workHeadOrder(a.work_head) - workHeadOrder(b.work_head))
        .map((w) => {
          const labour = toNumber(w.labour_cost) ?? 0;
          return {
            key: w.work_head,
            label: workHeadTitle(w.work_head, w.title),
            value: toNumber(w.amount) ?? 0,
            sub: labour > 0 ? `labour ${formatINRCompact(labour)}` : undefined,
          };
        }),
    [estimate.by_work_head],
  );
  const byFloor: BreakdownDatum[] = React.useMemo(
    () =>
      estimate.by_floor.map((f) => ({
        // The bucket without a plan holds building-wide items (foundation, terrace, services).
        key: f.plan_id ?? "building-wide",
        label: f.levels > 1 ? `${f.name} ×${f.levels}` : f.name,
        value: toNumber(f.amount) ?? 0,
        sub: f.plan_id ? formatArea(f.built_up_area_m2) : "Building-wide items",
      })),
    [estimate.by_floor],
  );

  return (
    <div className="space-y-6">
      <EstimateKpis estimate={estimate} />
      {latest && <YourPrices key={estimate.id} estimate={estimate} recalculate={recalculate} />}
      <EstimateIssues estimate={estimate} />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-5">
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>Cost composition</CardTitle>
            <CardDescription>Where the grand total comes from</CardDescription>
          </CardHeader>
          <CardContent>
            <CostComposition summary={estimate.summary} />
            <dl className="mt-6 grid grid-cols-2 gap-3 border-t pt-4 text-xs">
              <div>
                <dt className="text-muted-foreground">Site</dt>
                <dd className="mt-0.5 font-medium">
                  {estimate.site.city}, {estimate.site.state_name}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Seismic zone · wind</dt>
                <dd className="mt-0.5 font-medium">
                  Zone {estimate.site.seismic_zone} · {estimate.site.wind_speed} m/s
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Norms version</dt>
                <dd className="mt-0.5 font-mono font-medium">{estimate.norms_version}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Rates version</dt>
                <dd className="mt-0.5 font-mono font-medium">{estimate.rates_version}</dd>
              </div>
              <div className="col-span-2">
                <dt className="text-muted-foreground">Generated</dt>
                <dd className="mt-0.5 font-medium">{formatDateTime(estimate.created_at)}</dd>
              </div>
            </dl>
          </CardContent>
        </Card>
        <Card className="xl:col-span-3">
          <CardHeader className="flex-row items-start justify-between gap-4">
            <div className="space-y-1">
              <CardTitle>Cost breakdown</CardTitle>
              <CardDescription>
                {breakdownBy === "head" ? "Material + labour by work head" : "Material + labour by floor plan (all storeys it applies to)"}
              </CardDescription>
            </div>
            <Tabs value={breakdownBy} onValueChange={(v) => setBreakdownBy(v as "head" | "floor")}>
              <TabsList className="h-8">
                <TabsTrigger value="head" className="h-7 px-2.5 text-xs">
                  Work head
                </TabsTrigger>
                <TabsTrigger value="floor" className="h-7 px-2.5 text-xs">
                  Floor
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </CardHeader>
          <CardContent>
            <BreakdownChart data={breakdownBy === "head" ? byHead : byFloor} />
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="boq" className="space-y-4">
        <TabsList>
          <TabsTrigger value="boq">
            <ClipboardList /> Bill of quantities
          </TabsTrigger>
          <TabsTrigger value="materials">
            <Boxes /> Material summary
          </TabsTrigger>
          <TabsTrigger value="labour">
            <HardHat /> Labour
          </TabsTrigger>
          <TabsTrigger value="basis">
            <PieChart /> Basis
          </TabsTrigger>
          <TabsTrigger value="check">
            <ClipboardCheck /> Check with a finished house
          </TabsTrigger>
        </TabsList>
        <TabsContent value="materials">
          <Card className="overflow-hidden">
            <MaterialTable materials={estimate.materials} missing={missing} />
          </Card>
        </TabsContent>
        <TabsContent value="labour">
          <Card className="overflow-hidden">
            <LabourTable labour={estimate.labour ?? []} summary={estimate.summary} />
          </Card>
        </TabsContent>
        <TabsContent value="boq">
          <Card className="overflow-hidden">
            <BoqAccordion boq={estimate.boq} byWorkHead={estimate.by_work_head} materials={estimate.materials} />
          </Card>
        </TabsContent>
        <TabsContent value="check">
          <Card className="overflow-hidden">
            <FinishedCheck estimate={estimate} />
          </Card>
        </TabsContent>
        <TabsContent value="basis">
          <Card className="p-5">
            <BasisList basis={estimate.basis} />
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function BasisList({ basis }: { basis: Estimate["basis"] }) {
  const entries = Object.entries(basis ?? {});
  if (entries.length === 0) return <p className="text-sm text-muted-foreground">No basis recorded.</p>;
  return (
    <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
      {entries.map(([k, v]) => (
        <div key={k} className="min-w-0 border-b pb-2">
          <dt className="text-xs text-muted-foreground">{k.replace(/_/g, " ")}</dt>
          <dd className="mt-0.5 break-words text-sm font-medium">
            {v === null ? "—" : typeof v === "object" ? <code className="text-xs">{JSON.stringify(v)}</code> : String(v)}
          </dd>
        </div>
      ))}
    </dl>
  );
}
