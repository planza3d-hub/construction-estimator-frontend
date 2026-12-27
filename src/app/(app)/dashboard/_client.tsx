"use client";
import * as React from "react";
import Link from "next/link";
import { useQueries } from "@tanstack/react-query";
import { ArrowRight, CalendarClock, FolderKanban, IndianRupee, Plus, Ruler, Shapes } from "lucide-react";
import { api } from "@/lib/api";
import { qk } from "@/lib/query-keys";
import { formatINR, formatINRCompact, formatIndian, toNumber } from "@/lib/format";
import { useAuth, canEdit, may } from "@/lib/auth";
import { useProjects } from "@/hooks/queries";
import { PageContainer } from "@/components/layout/page";
import { StatCard } from "@/components/common/stat-card";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { TableSkeleton } from "@/components/ui/skeleton";
import { Attention } from "@/components/project/attention";
import { ProjectsTable } from "@/components/projects/projects-table";

function greeting(): string {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

const SAMPLE_FOR_RATE = 12;

export default function DashboardPage() {
  const { user } = useAuth();
  const cost = may(user, "see_cost");
  const projects = useProjects();
  const list = React.useMemo(() => projects.data ?? [], [projects.data]);
  // Captured once per mount; used for "this month" bucketing.
  const [now] = React.useState(() => new Date());

  const stats = React.useMemo(() => {
    const thisMonth = list.filter((p) => {
      if (!p.latest_estimate_at) return false;
      const d = new Date(p.latest_estimate_at);
      return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
    }).length;
    const total = list.reduce((s, p) => s + (toNumber(p.latest_total) ?? 0), 0);
    const estimated = list.filter((p) => p.latest_total !== null).length;
    return { thisMonth, total, estimated };
  }, [list, now]);

  // ProjectSummary carries no area, so weighted cost/sqft is computed from the
  // latest_estimate of the most recently estimated projects.
  const recentEstimated = React.useMemo(
    () =>
      [...list]
        .filter((p) => p.latest_estimate_at)
        .sort((a, b) => (b.latest_estimate_at ?? "").localeCompare(a.latest_estimate_at ?? ""))
        .slice(0, SAMPLE_FOR_RATE),
    [list],
  );
  const details = useQueries({
    queries: (cost ? recentEstimated : []).map((p) => ({
      queryKey: qk.projects.detail(p.id),
      queryFn: () => api.projects.get(p.id),
      staleTime: 60_000,
    })),
  });
  const detailsPending = details.some((d) => d.isPending);
  const rate = React.useMemo(() => {
    let amount = 0;
    let sqft = 0;
    for (const d of details) {
      const e = d.data?.latest_estimate;
      const t = toNumber(e?.grand_total);
      if (e && t !== null && e.built_up_area_sqft > 0) {
        amount += t;
        sqft += e.built_up_area_sqft;
      }
    }
    return sqft > 0 ? { value: amount / sqft, sqft } : null;
  }, [details]);

  const recent = React.useMemo(
    () => [...list].sort((a, b) => b.updated_at.localeCompare(a.updated_at)).slice(0, 8),
    [list],
  );

  return (
    <PageContainer>
      <div className="relative overflow-hidden rounded-2xl border bg-card p-6 sm:p-8">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.35] [background-image:linear-gradient(to_right,var(--border)_1px,transparent_1px),linear-gradient(to_bottom,var(--border)_1px,transparent_1px)] [background-size:32px_32px] [mask-image:radial-gradient(ellipse_at_top_right,black,transparent_70%)]"
          aria-hidden
        />
        <div className="relative flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-sm text-muted-foreground">{greeting()}{user?.name ? `, ${user.name.split(" ")[0]}` : ""}</p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">From floor plan to finished home.</h1>
            <p className="mt-1 max-w-xl text-sm text-muted-foreground">
              Bring a drawing or only the plot size. See the home in 3D, know the cost, then follow the site.
            </p>
          </div>
          {canEdit(user) && (
            <div className="flex shrink-0 flex-wrap gap-2">
              <Button asChild size="lg" variant="outline">
                <Link href="/planner">
                  <Shapes /> Make a floor plan
                </Link>
              </Button>
              <Button asChild size="lg">
                <Link href="/projects?new=1">
                  <Plus /> New project
                </Link>
              </Button>
            </div>
          )}
        </div>
      </div>

      {projects.isError ? (
        <Card>
          <ErrorState error={projects.error} onRetry={() => projects.refetch()} />
        </Card>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Projects"
              icon={<FolderKanban />}
              loading={projects.isPending}
              value={formatIndian(list.length)}
              sub={`${stats.estimated} with an estimate`}
            />
            <StatCard
              label="Estimated this month"
              icon={<CalendarClock />}
              loading={projects.isPending}
              value={formatIndian(stats.thisMonth)}
              sub={now.toLocaleString("en-IN", { month: "long", year: "numeric" })}
            />
            {cost && <><StatCard
              label="Total estimated value"
              icon={<IndianRupee />}
              loading={projects.isPending}
              value={<span title={formatINR(stats.total)}>{formatINRCompact(stats.total)}</span>}
              sub="Sum of latest revisions"
            />
            <StatCard
              label="Avg cost per sqft"
              icon={<Ruler />}
              loading={projects.isPending || (recentEstimated.length > 0 && detailsPending)}
              value={rate ? formatINR(rate.value) : "—"}
              sub={rate ? `Weighted over ${formatIndian(rate.sqft, 0)} sqft` : "No estimates yet"}
            /></>}
          </div>

          <Attention />

          <Card className="overflow-hidden">
            <CardHeader className="flex-row items-center justify-between">
              <div className="space-y-1">
                <CardTitle>Recent projects</CardTitle>
                <CardDescription>Most recently updated</CardDescription>
              </div>
              <Button asChild variant="ghost" size="sm">
                <Link href="/projects">
                  View all <ArrowRight />
                </Link>
              </Button>
            </CardHeader>
            {projects.isPending ? (
              <TableSkeleton rows={5} cols={5} />
            ) : recent.length === 0 ? (
              <EmptyState
                icon={<FolderKanban />}
                title="Your workspace is empty"
                description="Start with a drawing, a plot size or an empty sheet."
                action={
                  canEdit(user) && (
                    <Button asChild>
                      <Link href="/projects?new=1">
                        <Plus /> Start the first project
                      </Link>
                    </Button>
                  )
                }
              />
            ) : (
              <div className="border-t">
                <ProjectsTable projects={recent} compact />
              </div>
            )}
          </Card>
        </>
      )}
    </PageContainer>
  );
}
