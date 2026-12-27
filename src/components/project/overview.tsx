"use client";
import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Calculator, ClipboardList, PencilRuler, ShieldCheck } from "lucide-react";
import { api } from "@/lib/api";
import { formatArea, formatINR, formatINRCompact, formatIndian, formatRelative } from "@/lib/format";
import { fieldLabel, stepForField } from "@/lib/intake";
import type { FloorPlan, Project } from "@/lib/types";
import { polygonArea } from "@/lib/geometry";
import { canEdit, may, useAuth } from "@/lib/auth";
import { useOptionLabel, usePlans } from "@/hooks/queries";
import { HomeModel } from "@/components/common/home-model";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { IssueCounts, IssueList } from "@/components/common/issue-list";
import { useRouter } from "next/navigation";

function Fact({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 truncate text-sm font-medium">{value ?? "—"}</dd>
    </div>
  );
}

function yesNo(v: boolean | null | undefined): string {
  return v === null || v === undefined ? "—" : v ? "Yes" : "No";
}

export function ProjectOverview({ project }: { project: Project }) {
  const router = useRouter();
  const plans = usePlans(project.id);
  const label = useOptionLabel();
  const intake = project.intake;
  const base = `/projects/${project.id}`;

  const validation = useQuery({
    queryKey: ["projects", "detail", project.id, "validate", project.updated_at, plans.dataUpdatedAt],
    queryFn: () => api.reference.validate(intake!, plans.data),
    enabled: !!intake && plans.isSuccess,
    staleTime: 60_000,
  });

  const { user } = useAuth();
  const cost = may(user, "see_cost");
  const editable = canEdit(user);
  const latest = project.latest_estimate;
  const services = intake
    ? Object.entries(intake.services)
        .filter(([, on]) => on)
        .map(([k]) => k.replace(/_/g, " "))
    : [];

  return (
    <div className="grid gap-6 xl:grid-cols-3">
      <div className="space-y-6 xl:col-span-2">
        <Card>
          <CardHeader className="flex-row items-start justify-between gap-4">
            <div className="space-y-1">
              <CardTitle className="flex items-center gap-2">
                <ClipboardList className="size-4 text-primary" /> Requirements
              </CardTitle>
              <CardDescription>Used for the cost. Change what differs.</CardDescription>
            </div>
            <Button asChild variant="outline" size="sm">
              <Link href={`${base}/requirements`}>{!editable ? "View" : intake ? "Edit" : "Start"}</Link>
            </Button>
          </CardHeader>
          <CardContent>
            {!intake ? (
              <EmptyState
                compact
                icon={<ClipboardList />}
                title="Requirements not captured yet"
                description="Eight short steps: location, property type, building, structure, materials, finishes, services and cost settings."
                action={
                  <Button asChild size="sm">
                    <Link href={`${base}/requirements`}>
                      Start the wizard <ArrowRight />
                    </Link>
                  </Button>
                }
              />
            ) : (
              <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3 lg:grid-cols-4">
                <Fact label="Location" value={[intake.location.city, intake.location.state_code].filter(Boolean).join(", ") || "—"} />
                <Fact label="Property" value={label("property_subtype", intake.property.subtype)} />
                <Fact
                  label="Floors"
                  value={`${intake.building.floors_above_ground} above ground${intake.building.basements ? ` · ${intake.building.basements} basement` : ""}${intake.building.stilt_parking ? " · stilt" : ""}`}
                />
                <Fact label="Typical floor height" value={`${intake.building.typical_floor_height} m`} />
                <Fact label="Structure" value={label("structural_system", intake.structure.system)} />
                <Fact label="Foundation" value={label("foundation_type", intake.structure.foundation)} />
                <Fact label="Soil" value={label("soil_type", intake.structure.soil)} />
                <Fact label="Concrete" value={label("concrete_supply", intake.materials.concrete_supply)} />
                <Fact label="Cement" value={label("cement_type", intake.materials.cement_type)} />
                <Fact label="Steel" value={label("steel_grade", intake.materials.steel_grade)} />
                <Fact label="External walls" value={label("masonry_unit", intake.materials.external_masonry.unit)} />
                <Fact label="Finish package" value={label("finish_package", intake.finishes.package)} />
                <Fact label="Lifts" value={formatIndian(intake.building.lifts)} />
                <Fact label="Rate source" value={label("rate_source", intake.cost.rate_source)} />
                <Fact label="GST included" value={yesNo(intake.cost.include_gst)} />
                <Fact label="Services" value={services.length ? services.join(", ") : "None"} />
              </dl>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-start justify-between gap-4">
            <div className="space-y-1">
              <CardTitle className="flex items-center gap-2">
                <PencilRuler className="size-4 text-primary" /> Floor plans
              </CardTitle>
              <CardDescription>Ordered bottom to top</CardDescription>
            </div>
            <Button asChild variant="outline" size="sm">
              <Link href={`${base}/plans`}>{editable ? "Manage" : "View"}</Link>
            </Button>
          </CardHeader>
          <CardContent>
            {plans.isPending ? (
              <div className="space-y-2">
                {[0, 1].map((i) => (
                  <Skeleton key={i} className="h-14 w-full" />
                ))}
              </div>
            ) : plans.isError ? (
              <ErrorState compact error={plans.error} onRetry={() => plans.refetch()} />
            ) : plans.data.length === 0 ? (
              <EmptyState
                compact
                icon={<PencilRuler />}
                title="No plans yet"
                description="Import a DXF, trace over an image, or draw from scratch."
                action={
                  <Button asChild size="sm">
                    <Link href={`${base}/plans`}>Add a plan</Link>
                  </Button>
                }
              />
            ) : (
              <ul className="divide-y rounded-lg border">
                {plans.data.map((p) => (
                  <PlanRow key={p.id} plan={p} href={`${base}/plans/${p.id}`} />
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="space-y-6">
        {!!plans.data?.some((p) => p.walls.length > 0) && (
          <Link href={`/design/${project.id}`} className="group block overflow-hidden rounded-2xl border bg-card transition hover:shadow-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <span className="model-stage relative block h-56"><HomeModel plans={plans.data} label={`Model of ${project.name}`} className="absolute inset-x-6 bottom-4 top-10" /></span>
            <span className="flex items-center justify-between px-5 py-3 text-sm font-semibold">Walk through it in 3D <ArrowRight className="size-4 transition group-hover:translate-x-1" /></span>
          </Link>
        )}
        {cost && <Card className="overflow-hidden">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Calculator className="size-4 text-primary" /> Latest estimate
            </CardTitle>
          </CardHeader>
          <CardContent>
            {latest ? (
              <div className="space-y-4">
                <div>
                  <p className="text-3xl font-semibold tracking-tight" title={formatINR(latest.grand_total)}>
                    {formatINRCompact(latest.grand_total)}
                  </p>
                  <p className="text-xs text-muted-foreground">{formatINR(latest.grand_total)}</p>
                </div>
                <dl className="grid grid-cols-2 gap-4">
                  <Fact label="Cost / sqft" value={formatINR(latest.cost_per_sqft)} />
                  <Fact label="Built-up area" value={`${formatIndian(latest.built_up_area_sqft, 0)} sqft`} />
                  <Fact label="Revision" value={`R${latest.revision}${latest.label ? ` · ${latest.label}` : ""}`} />
                  <Fact label="Generated" value={formatRelative(latest.created_at)} />
                </dl>
                <Button asChild variant="soft" className="w-full">
                  <Link href={`${base}/estimate?rev=${latest.id}`}>
                    Open estimate <ArrowRight />
                  </Link>
                </Button>
              </div>
            ) : (
              <EmptyState
                compact
                icon={<Calculator />}
                title="No estimate yet"
                description="It is measured from the plan and priced with your rates."
              />
            )}
          </CardContent>
        </Card>}

        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="size-4 text-primary" /> Checks
            </CardTitle>
            {validation.data && <IssueCounts issues={validation.data} />}
          </CardHeader>
          <CardContent>
            {!intake ? (
              <p className="text-[13px] text-muted-foreground">Checks run once requirements are saved.</p>
            ) : validation.isPending ? (
              <div className="space-y-2">
                {[0, 1, 2].map((i) => (
                  <Skeleton key={i} className="h-8 w-full" />
                ))}
              </div>
            ) : validation.isError ? (
              <ErrorState compact error={validation.error} onRetry={() => validation.refetch()} />
            ) : (
              <div className="-mx-2 max-h-80 overflow-y-auto">
                <IssueList
                  issues={validation.data}
                  empty="All checks passed. Ready to estimate."
                  fieldLabel={fieldLabel}
                  onSelect={(issue) => {
                    const step = stepForField(issue.field);
                    router.push(issue.code.startsWith("plans.") ? `${base}/plans` : `${base}/requirements${step >= 0 ? `?step=${step + 1}` : ""}`);
                  }}
                />
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function PlanRow({ plan, href }: { plan: FloorPlan; href: string }) {
  const area = plan.rooms.reduce((s, r) => s + polygonArea(r.polygon), 0);
  return (
    <li>
      <Link
        href={href}
        className="flex items-center gap-4 px-4 py-3 transition hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{plan.name}</span>
          <span className="block text-xs text-muted-foreground">
            {plan.walls.length} walls · {plan.openings.length} openings · {plan.rooms.length} rooms
            {area > 0 && ` · ${formatArea(area)}`}
          </span>
        </span>
        <Badge variant="primary">×{plan.levels} storey{plan.levels === 1 ? "" : "s"}</Badge>
        <ArrowRight className="size-4 text-muted-foreground" />
      </Link>
    </li>
  );
}
