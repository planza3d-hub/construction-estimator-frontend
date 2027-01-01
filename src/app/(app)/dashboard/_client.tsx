"use client";
import * as React from "react";
import Link from "next/link";
import { ArrowRight, Layers, Projects, Ruler, Sites } from "@/components/brand/icons";
import { formatINR, formatINRCompact, formatIndian } from "@/lib/format";
import { useAuth, may } from "@/lib/auth";
import { portfolio, stepOf } from "@/lib/stages";
import { useSites } from "@/lib/works/hooks";
import { useOptionLabel, useProjects } from "@/hooks/queries";
import { Card } from "@/components/ui/card";
import { ErrorState } from "@/components/ui/states";
import { Skeleton } from "@/components/ui/skeleton";
import { Attention } from "@/components/project/attention";
import { ProjectCard } from "@/components/projects/project-card";
import { Figure, Pipeline } from "@/components/dashboard/figures";
import { LeadsNow, SitesNow } from "@/components/dashboard/now";
import { Scene } from "@/components/dashboard/scene";
import { Tools } from "@/components/dashboard/tools";
import s from "@/components/dashboard/dashboard.module.css";

const whole = (n: number) => formatIndian(Math.round(n));

export default function DashboardPage() {
  const { user } = useAuth();
  const cost = may(user, "see_cost");
  const projects = useProjects({ live: true });
  const sites = useSites({ live: true });
  const label = useOptionLabel();
  const { current, groups, bySite, runningSites, total, valued, rate, area, matched } = React.useMemo(
    () => portfolio(projects.data ?? [], sites.data ?? [], cost),
    [projects.data, sites.data, cost],
  );
  const recent = current.slice(0, 8).map(project => ({
    project, step: sites.data ? stepOf(project, bySite) : null, progress: bySite.get(project.id)?.progress ?? null,
  }));
  const loading = projects.isPending;
  const first = !loading && !current.length;

  return (
    <div className={s.page}>
      {projects.isError && <Card><ErrorState error={projects.error} onRetry={() => projects.refetch()} /></Card>}
      {(!projects.isError || projects.data) && <>
        <Scene list={recent} loading={loading} />
        {!first && (
          <section aria-label="Portfolio totals, excluding archived projects" className={s.metrics} data-cost={cost}>
            {cost ? (
              <Figure icon={Layers} label="Project value" loading={loading} value={total} format={formatINRCompact}
                sub={valued ? `${formatINR(total)} across ${valued} latest estimates` : "No estimates yet"} href="/projects?scope=valued" />
            ) : (
              <Figure icon={Layers} label="Ready to start" loading={loading || sites.isPending} value={sites.data ? groups.agreed.length : null}
                format={whole} sub="Agreed with the customer" href="/projects?step=agreed" />
            )}
            <Figure icon={Projects} label="Projects" loading={loading} value={current.length} format={whole}
              sub="Excludes archived projects" href="/projects?scope=current" />
            {cost && <Figure icon={Ruler} label="Cost per sq ft" loading={loading} value={rate}
              format={n => formatINR(Math.round(n))} sub={area ? `Based on ${matched} estimates covering ${formatIndian(area)} sq ft` : "No estimates with built-up area"} href="/projects?scope=measured" />}
            <Figure icon={Sites} label="On site" loading={loading || sites.isPending} value={sites.data ? groups.site.length : null}
              format={whole} sub="Projects with work in progress" href="/projects?step=site" />
          </section>
        )}
        <div className={s.row}>
          {loading || sites.isPending ? <Skeleton className="min-h-52" /> :
            sites.isError && !sites.data ? <Card><ErrorState error={sites.error} onRetry={() => sites.refetch()} /></Card> :
            <Pipeline groups={groups} cost={cost} />}
          <Attention />
        </div>
        {!!current.length && (
          <section aria-labelledby="recent" className={s.recent}>
            <header className="mb-3 flex items-center justify-between gap-3">
              <h2 id="recent">Recent projects</h2>
              <Link href="/projects" className="inline-flex items-center gap-1 rounded text-sm font-medium underline-offset-4 hover:underline">All projects <ArrowRight className="size-4" /></Link>
            </header>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {current.slice(0, 4).map(p => <ProjectCard key={p.id} project={p} typeLabel={label("property_subtype", p.subtype)} />)}
            </div>
          </section>
        )}
        {!loading && <div className="grid grid-cols-1 gap-4 xl:grid-cols-[repeat(auto-fit,minmax(min(420px,100%),1fr))]">
          {!first && sites.data && <SitesNow sites={runningSites} />}
          {may(user, "see_marketing") && <LeadsNow />}
        </div>}
      </>}
      {!loading && <Tools marketing={may(user, "marketing")} projects={may(user, "projects")} />}
    </div>
  );
}
