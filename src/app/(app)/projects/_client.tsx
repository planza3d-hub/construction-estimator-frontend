"use client";
import * as React from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { FolderPlus, LayoutGrid, List, Plus, Search, SearchX, X } from "lucide-react";
import type { ProjectStatus, ProjectSummary } from "@/lib/types";
import { PROJECT_STATUSES } from "@/lib/types";
import { toNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useOptionLabel, useProjects } from "@/hooks/queries";
import { canEdit, may, useAuth } from "@/lib/auth";
import { inScope, isStep, projectScope, SCOPES, stepOf, STEPS } from "@/lib/stages";
import { useSites } from "@/lib/works/hooks";
import { PageContainer } from "@/components/layout/page";
import { PageHeader } from "@/components/common/page-header";
import { statusLabel } from "@/components/common/status-badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Segmented } from "@/components/ui/segmented";
import { useSort } from "@/components/ui/table";
import { TableSkeleton, Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { StartDialog } from "@/components/projects/start-dialog";
import { ProjectsTable, type ProjectSortKey } from "@/components/projects/projects-table";
import { ProjectCard } from "@/components/projects/project-card";

const VIEW_KEY = "ce.projects.look";

function sortVal(p: ProjectSummary, k: ProjectSortKey): string | number {
  switch (k) {
    case "name":
      return p.name.toLowerCase();
    case "city":
      return (p.city ?? "").toLowerCase();
    case "floors":
      return p.floors ?? -1;
    case "latest_total":
      return toNumber(p.latest_total) ?? -1;
    case "updated_at":
      return new Date(p.updated_at).getTime();
  }
}

export default function ProjectsPage() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const { user } = useAuth();
  const projects = useProjects();
  const label = useOptionLabel();
  const [query, setQuery] = React.useState("");
  const [status, setStatus] = React.useState<ProjectStatus | "all">("all");
  const [city, setCity] = React.useState<string | null>(null);
  const [viewState, setView] = React.useState<"table" | "grid" | null>(null);
  const storedView = React.useSyncExternalStore(
    () => () => {},
    () => (window.localStorage.getItem(VIEW_KEY) === "table" ? "table" : "grid"),
    () => "grid" as const,
  );
  const view = viewState ?? storedView;
  const { sort, onSort } = useSort<ProjectSortKey>({ key: "updated_at", dir: "desc" });
  // chosen on the dashboard
  const wanted = params.get("step");
  const step = isStep(wanted) ? wanted : null;
  const scope = step ? null : projectScope(params.get("scope"), may(user, "see_cost"));
  const sites = useSites();
  const [shown, setShown] = React.useState(12);
  const createOpen = params.get("new") === "1";
  const setCreateOpen = (o: boolean) => router.replace(o ? `${pathname}?new=1` : pathname, { scroll: false });

  const all = React.useMemo(() => projects.data ?? [], [projects.data]);
  const cities = React.useMemo(
    () =>
      [...new Set(all.map((p) => p.city).filter((c): c is string => !!c))]
        .sort()
        .map((c) => ({ value: c, label: c })),
    [all],
  );
  const scoped = React.useMemo(() => {
    if (scope) return all.filter(p => inScope(p, scope));
    if (!step) return all;
    const bySite = new Map((sites.data ?? []).map((s) => [s.project_id, s]));
    return all.filter(p => stepOf(p, bySite) === step);
  }, [all, scope, step, sites.data]);
  const counts = React.useMemo(() => {
    const m: Record<string, number> = { all: scoped.length };
    for (const p of scoped) m[p.status] = (m[p.status] ?? 0) + 1;
    return m;
  }, [scoped]);

  const rows = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = scoped.filter(
      (p) =>
        (status === "all" || p.status === status) &&
        (!city || p.city === city) &&
        (!q ||
          p.name.toLowerCase().includes(q) ||
          (p.client_name ?? "").toLowerCase().includes(q) ||
          (p.city ?? "").toLowerCase().includes(q)),
    );
    if (sort) {
      const d = sort.dir === "asc" ? 1 : -1;
      list.sort((a, b) => {
        const va = sortVal(a, sort.key);
        const vb = sortVal(b, sort.key);
        return va < vb ? -d : va > vb ? d : 0;
      });
    }
    return list;
  }, [scoped, query, status, city, sort]);

  const filtered = query || status !== "all" || city || step || scope;

  return (
    <PageContainer>
      <PageHeader
        title="Projects"
        description="Find a project by name, client or city."
        actions={
          canEdit(user) && (
            <Button onClick={() => setCreateOpen(true)}>
              <Plus /> New project
            </Button>
          )
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full sm:min-w-56 sm:flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, client or city…"
            className="pl-9"
            aria-label="Search projects"
          />
        </div>
        <div className="order-last flex w-full flex-wrap gap-1.5 2xl:order-none 2xl:w-auto" role="group" aria-label="Filter by status">
          {(["all", ...PROJECT_STATUSES] as const).map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={status === s}
              onClick={() => setStatus(s)}
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                status === s
                  ? "border-transparent bg-brand text-brand-foreground"
                  : "bg-card text-muted-foreground hover:text-foreground",
              )}
            >
              {s === "all" ? "All" : statusLabel(s)}
              <span className="tabular opacity-70">{counts[s] ?? 0}</span>
            </button>
          ))}
        </div>
        <div className="flex max-w-full items-center gap-2 lg:ml-auto">
          <Select
            className="w-44"
            aria-label="Filter by city"
            value={city}
            onChange={setCity}
            options={cities}
            allowNone
            noneLabel="All cities"
          />
          <Segmented
            aria-label="View"
            value={view}
            onChange={(v) => {
              setView(v);
              window.localStorage.setItem(VIEW_KEY, v);
            }}
            options={[
              { value: "table", label: <span className="sr-only">Table</span>, icon: <List /> },
              { value: "grid", label: <span className="sr-only">Cards</span>, icon: <LayoutGrid /> },
            ]}
          />
        </div>
      </div>

      {(step || scope) && (
        <p className="-mt-2">
          <button type="button" onClick={() => router.replace(pathname, { scroll: false })} className="inline-flex h-8 items-center gap-1.5 rounded-full bg-foreground pl-3 pr-2 text-xs font-medium text-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
            {scope ? SCOPES[scope] : STEPS.find((s) => s.step === step)?.label} <X className="size-3.5" aria-label="Clear dashboard filter" />
          </button>
        </p>
      )}

      {projects.isPending || (step && sites.isPending) ? (
        view === "table" ? (
          <Card>
            <TableSkeleton rows={6} cols={6} />
          </Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-72 rounded-2xl" />
            ))}
          </div>
        )
      ) : projects.isError ? (
        <Card>
          <ErrorState error={projects.error} onRetry={() => projects.refetch()} />
        </Card>
      ) : step && sites.isError ? (
        <Card><ErrorState error={sites.error} onRetry={() => sites.refetch()} /></Card>
      ) : all.length === 0 ? (
        <Card>
          <EmptyState
            icon={<FolderPlus />}
            title="No projects yet"
            description="Start with a drawing, a plot size or an empty sheet. The 3D home, the materials and the cost follow from it."
            action={
              canEdit(user) && (
                <Button onClick={() => setCreateOpen(true)}>
                  <Plus /> Start a project
                </Button>
              )
            }
          />
        </Card>
      ) : rows.length === 0 ? (
        <Card>
          <EmptyState
            icon={<SearchX />}
            title="No projects match"
            description="Try a different search term or clear the filters."
            action={
              filtered && (
                <Button
                  variant="outline"
                  onClick={() => {
                    setQuery("");
                    setStatus("all");
                    setCity(null);
                    if (step || scope) router.replace(pathname, { scroll: false });
                  }}
                >
                  Clear filters
                </Button>
              )
            }
          />
        </Card>
      ) : view === "table" ? (
        <Card className="overflow-hidden">
          <ProjectsTable projects={rows} sort={sort} onSort={onSort} />
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {rows.slice(0, shown).map((p) => (
            <ProjectCard key={p.id} project={p} typeLabel={label("property_subtype", p.subtype)} />
          ))}
          {rows.length > shown && (
            <div className="text-center sm:col-span-full">
              <Button variant="outline" onClick={() => setShown(shown + 12)}>Show more ({rows.length - shown})</Button>
            </div>
          )}
        </div>
      )}

      <StartDialog key={params.get("lead")} leadId={params.get("lead")} open={createOpen} onOpenChange={setCreateOpen} />
    </PageContainer>
  );
}
