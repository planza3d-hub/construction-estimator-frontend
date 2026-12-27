"use client";
import * as React from "react";
import Link from "next/link";
import { useQueries } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import { api } from "@/lib/api";
import { qk } from "@/lib/query-keys";
import { formatINR, formatINRCompact, formatIndian, toNumber } from "@/lib/format";
import { useAuth, may } from "@/lib/auth";
import { stepOf, type Step } from "@/lib/stages";
import type { ProjectSummary } from "@/lib/types";
import { useSites } from "@/lib/works/hooks";
import { useOptionLabel, useProjects } from "@/hooks/queries";
import { PageContainer } from "@/components/layout/page";
import { Card } from "@/components/ui/card";
import { ErrorState } from "@/components/ui/states";
import { Attention, useWaiting } from "@/components/project/attention";
import { ProjectCard } from "@/components/projects/project-card";
import { Figure, Pipeline } from "@/components/dashboard/figures";
import { LeadsNow, SitesNow } from "@/components/dashboard/now";
import { Scene } from "@/components/dashboard/scene";
import { Tools } from "@/components/dashboard/tools";

const SAMPLE_FOR_RATE = 12;
const whole = (n: number) => formatIndian(Math.round(n));

export default function DashboardPage() {
  const { user } = useAuth();
  const cost = may(user, "see_cost");
  const projects = useProjects({ live: true });
  const sites = useSites({ live: true });
  const waiting = useWaiting();
  const label = useOptionLabel();
  // Captured once per mount; used for "this month" bucketing.
  const [now] = React.useState(() => new Date());

  const list = React.useMemo(() => [...(projects.data ?? [])].sort((a, b) => b.updated_at.localeCompare(a.updated_at)), [projects.data]);
  const bySite = React.useMemo(() => new Map((sites.data ?? []).map((s) => [s.project_id, s])), [sites.data]);
  const groups = React.useMemo(() => {
    const g: Record<Step, ProjectSummary[]> = { drawing: [], priced: [], agreed: [], site: [], done: [] };
    for (const p of list) {
      const s = stepOf(p, bySite);
      if (s) g[s].push(p);
    }
    return g;
  }, [list, bySite]);
  const active = React.useMemo(() => Object.values(groups).flat(), [groups]);
  const total = active.reduce((s, p) => s + (toNumber(p.latest_total) ?? 0), 0);
  const month = list.filter((p) => {
    const d = p.latest_estimate_at ? new Date(p.latest_estimate_at) : null;
    return d && d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
  }).length;

  // the list carries no area: the rate comes from the latest estimates themselves
  const priced = React.useMemo(
    () => list.filter((p) => p.latest_estimate_at).sort((a, b) => (b.latest_estimate_at ?? "").localeCompare(a.latest_estimate_at ?? "")).slice(0, SAMPLE_FOR_RATE),
    [list],
  );
  const details = useQueries({
    queries: (cost ? priced : []).map((p) => ({ queryKey: qk.projects.detail(p.id), queryFn: () => api.projects.get(p.id), staleTime: 60_000 })),
  });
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

  const loading = projects.isPending;
  // a new company begins with what it can do, not with zeros
  const first = !loading && !list.length;
  const tools = <Tools marketing={may(user, "marketing")} />;
  const running = (sites.data ?? []).filter((s) => s.progress < 100);
  const built = running.length ? Math.round(running.reduce((n, s) => n + s.progress, 0) / running.length) : 0;

  if (projects.isError)
    return (
      <PageContainer>
        <Card><ErrorState error={projects.error} onRetry={() => projects.refetch()} /></Card>
      </PageContainer>
    );

  return (
    <PageContainer>
      <Scene
        loading={loading || waiting === null}
        waiting={waiting?.length ?? 0}
        list={list.slice(0, 8).map((p) => ({ project: p, step: stepOf(p, bySite), progress: bySite.get(p.id)?.progress ?? null }))}
      />

      {first && tools}

      {!first && (
        <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
          {cost ? (
            <Figure dark label="Value of your projects" loading={loading} value={total} format={(n) => formatINRCompact(n)} sub={`${formatIndian(active.filter((p) => p.latest_total).length)} with a cost`} href="/projects" />
          ) : (
            <Figure dark label="Ready to start" loading={loading} value={groups.agreed.length} format={whole} sub="Agreed with the customer" href="/projects?step=agreed" />
          )}
          <Figure label="Projects" loading={loading} value={active.length} format={whole} sub={`${formatIndian(month)} priced in ${now.toLocaleString("en-IN", { month: "long" })}`} href="/projects" />
          {cost && <Figure label="Average cost per sq ft" loading={loading || details.some((d) => d.isPending)} value={sqft > 0 ? amount / sqft : null} format={(n) => formatINR(Math.round(n))} sub={sqft > 0 ? `Over ${formatIndian(sqft)} sq ft` : "Calculate a first cost"} href="/rates" />}
          <Figure label="On site" loading={sites.isPending} value={running.length} format={whole} sub={running.length ? `${built}% built on average` : "No site is running"} href="/sites" />
        </div>
      )}

      <div className={first ? undefined : "grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_19rem] 2xl:grid-cols-[minmax(0,1fr)_22rem]"}>
        {!first && <Pipeline groups={groups} cost={cost} />}
        {(!first || !!waiting?.length) && <Attention items={waiting} />}
      </div>

      {list.length > 0 && (
        <section aria-labelledby="recent">
          <header className="mb-3 flex items-center justify-between gap-3">
            <h2 id="recent" className="text-lg font-semibold tracking-tight">Carry on where you were</h2>
            <Link href="/projects" className="inline-flex items-center gap-1 rounded text-[13px] font-medium underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">All projects <ArrowRight className="size-3.5" /></Link>
          </header>
          <div className="-mx-4 flex snap-x scroll-px-4 gap-4 overflow-x-auto px-4 pb-2 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:p-0 xl:grid-cols-4">
            {list.slice(0, 4).map((p) => (
              <div key={p.id} className="grid w-[82%] shrink-0 snap-start sm:w-auto"><ProjectCard project={p} typeLabel={label("property_subtype", p.subtype)} /></div>
            ))}
          </div>
        </section>
      )}

      <div className={first ? undefined : "grid grid-cols-1 gap-6 xl:grid-cols-2"}>
        {!first && <SitesNow sites={sites.data ?? []} />}
        {may(user, "see_marketing") && <LeadsNow />}
      </div>

      {!first && tools}
    </PageContainer>
  );
}
