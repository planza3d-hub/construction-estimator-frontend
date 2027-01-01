"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Archive,
  Calculator,
  ChevronDown,
  ChevronRight,
  FileSpreadsheet,
  MapPin,
  MoreHorizontal,
  Pencil,
  Trash2,
  FileDown,
  PencilRuler,
  UserRound,
} from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { api, errorMessage } from "@/lib/api";
import { canEdit, may, useAuth } from "@/lib/auth";
import { qk } from "@/lib/query-keys";
import { formatRelative } from "@/lib/format";
import { PROJECT_STATUSES, type Project, type ProjectStatus } from "@/lib/types";
import { useOptionLabel, usePlans, useUpdateProject } from "@/hooks/queries";
import { safeFilename, useExportEstimate } from "@/hooks/use-export";
import { useBoqFlow } from "@/components/design/boq-flow";
import { isOutdated } from "@/lib/estimate-status";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { StatusBadge, statusLabel } from "@/components/common/status-badge";
import { RenameProjectDialog } from "./rename-dialog";

export function ProjectHeader({ project }: { project: Project }) {
  const router = useRouter();
  const path = usePathname();
  const onEstimate = path.includes("/estimate");
  // the overview says the next step itself
  const onOverview = path === `/projects/${project.id}`;
  const plans = usePlans(project.id);
  const boq = useBoqFlow(project.id, project, plans.data ?? []);
  // estimate buttons are of no use on the pages of the site
  const onSite = /\/(progress|payments|changes|contractors|quality|customer|documents|structure)$/.test(path);
  const qc = useQueryClient();
  const { user } = useAuth();
  const editable = canEdit(user);
  const cost = may(user, "see_cost");
  const label = useOptionLabel();
  const update = useUpdateProject(project.id);
  const { exportXlsx, exporting } = useExportEstimate();
  const [renaming, setRenaming] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);
  const [deletePending, setDeletePending] = React.useState(false);

  const loc = project.intake?.location;
  const subtype = project.intake?.property.subtype;
  const latest = project.latest_estimate;
  const drawn = (plans.data ?? []).some((p) => p.walls.length > 0);

  const setStatus = (status: ProjectStatus) =>
    update.mutate(
      { status },
      {
        onSuccess: () => toast.success(`Marked as ${statusLabel(status).toLowerCase()}`),
        onError: (e) => toast.error("Couldn't update status", { description: errorMessage(e) }),
      },
    );

  const onDelete = async () => {
    setDeletePending(true);
    try {
      await api.projects.remove(project.id);
      qc.removeQueries({ queryKey: qk.projects.detail(project.id) });
      await qc.invalidateQueries({ queryKey: qk.projects.list() });
      toast.success("Project deleted");
      router.push("/projects");
    } catch (e) {
      toast.error("Couldn't delete project", { description: errorMessage(e) });
      setDeletePending(false);
    }
  };

  return (
    <div className="space-y-4">
      <nav aria-label="Breadcrumb" className="flex items-center gap-1 text-xs text-muted-foreground">
        <Link href="/projects" className="rounded hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          Projects
        </Link>
        <ChevronRight className="size-3" />
        <span className="truncate text-foreground">{project.name}</span>
      </nav>
      <div className="relative flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2.5 pr-11 lg:pr-0">
            <h1 className="min-w-0 break-words lg:truncate text-[1.75rem] font-extrabold tracking-[-0.035em] sm:text-3xl">{project.name}</h1>
            {editable ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className="inline-flex items-center gap-0.5 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    aria-label={`Status: ${statusLabel(project.status)}. Change status`}
                  >
                    <StatusBadge status={project.status} />
                    <ChevronDown className="size-3 text-muted-foreground" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start">
                  <DropdownMenuLabel>Set status</DropdownMenuLabel>
                  {PROJECT_STATUSES.map((s) => (
                    <DropdownMenuItem key={s} onSelect={() => setStatus(s)} disabled={s === project.status}>
                      <StatusBadge status={s} />
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <StatusBadge status={project.status} />
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-muted-foreground">
            {project.client_name && (
              <span className="inline-flex items-center gap-1.5">
                <UserRound className="size-3.5" /> {project.client_name}
              </span>
            )}
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="size-3.5" />
              {loc?.city ? `${loc.city}${loc.state_code ? `, ${loc.state_code}` : ""}` : "Location not set"}
            </span>
            {subtype && <span>{label("property_subtype", subtype)}</span>}
            <span>Updated {formatRelative(project.updated_at)}</span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
          {/* the estimate page has these for the revision on screen */}
          {!(onEstimate && latest) && (
            <>
              {cost && latest && !onSite && <><Button
                variant="outline"
                loading={exporting}
                onClick={() => exportXlsx(latest.id, `${safeFilename(project.name)}-R${latest.revision}`)}
                title={`Export revision ${latest.revision}`}
              >
                <FileSpreadsheet /> Export Excel
              </Button>
              <Button
                variant="outline"
                onClick={() => window.open(`/report/${project.id}/${latest.id}?print=1`, "_blank", "noopener")}
                title={`PDF report for revision ${latest.revision}`}
              >
                <FileDown /> PDF report
              </Button></>}
              <Button variant="outline" asChild>
                <Link href={`/design/${project.id}`}>
                  <PencilRuler /> Design studio
                </Link>
              </Button>
              {editable && cost && !onSite && !onOverview && drawn && (!latest || isOutdated(project, latest)) && (
                <Button onClick={boq.start} loading={boq.busy}>
                  {!boq.busy && <Calculator />} {latest ? "Calculate again" : "Calculate the cost"}
                </Button>
              )}
            </>
          )}
          {editable && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="More actions" className="absolute right-0 top-0 lg:static">
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => setRenaming(true)}>
                  <Pencil /> Rename / client
                </DropdownMenuItem>
                {project.status !== "archived" && (
                  <DropdownMenuItem onSelect={() => setStatus("archived")}>
                    <Archive /> Archive
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem destructive onSelect={() => setDeleting(true)}>
                  <Trash2 /> Delete project
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>
      {boq.dialog}
      <RenameProjectDialog project={project} open={renaming} onOpenChange={setRenaming} />
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={`Delete “${project.name}”?`}
        description="This permanently removes the project, its plans and all estimate revisions."
        confirmLabel="Delete project"
        destructive
        loading={deletePending}
        onConfirm={onDelete}
      />
    </div>
  );
}

export function ProjectHeaderSkeleton() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-3 w-32" />
      <div className="flex items-start justify-between">
        <div className="space-y-2">
          <Skeleton className="h-8 w-72" />
          <Skeleton className="h-4 w-96 max-w-full" />
        </div>
        <div className="hidden gap-2 sm:flex">
          <Skeleton className="h-9 w-32" />
          <Skeleton className="h-9 w-40" />
        </div>
      </div>
    </div>
  );
}
