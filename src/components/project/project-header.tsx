"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Archive,
  ChevronDown,
  ChevronRight,
  FileSpreadsheet,
  MapPin,
  MoreHorizontal,
  Pencil,
  Sparkles,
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
import { useGenerateEstimate, useOptionLabel, useUpdateProject } from "@/hooks/queries";
import { safeFilename, useExportEstimate } from "@/hooks/use-export";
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
import { useEstimateProblem } from "@/hooks/use-estimate-problem";
import { RenameProjectDialog } from "./rename-dialog";

export function ProjectHeader({ project }: { project: Project }) {
  const router = useRouter();
  const path = usePathname();
  const onEstimate = path.includes("/estimate");
  // estimate buttons are of no use on the pages of the site
  const onSite = /\/(progress|payments|changes|contractors|quality|customer)$/.test(path);
  const qc = useQueryClient();
  const { user } = useAuth();
  const editable = canEdit(user);
  const cost = may(user, "see_cost");
  const label = useOptionLabel();
  const update = useUpdateProject(project.id);
  const generate = useGenerateEstimate(project.id);
  const showProblem = useEstimateProblem(project.id);
  const { exportXlsx, exporting } = useExportEstimate();
  const [renaming, setRenaming] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);
  const [deletePending, setDeletePending] = React.useState(false);

  const loc = project.intake?.location;
  const subtype = project.intake?.property.subtype;
  const latest = project.latest_estimate;

  const onGenerate = () => {
    const id = toast.loading("Generating estimate…", { description: "Computing quantities, materials and costs" });
    generate.mutate(undefined, {
      onSuccess: (est) => {
        toast.success(`Revision ${est.revision} ready`, { id, description: "Opening the estimate" });
        router.push(`/projects/${project.id}/estimate?rev=${est.id}`);
      },
      onError: (e) => showProblem(e, id),
    });
  };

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
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="truncate text-2xl font-semibold tracking-tight">{project.name}</h1>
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
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {/* the estimate page has these for the revision on screen */}
          {!(onEstimate && latest) && (
            <>
              {cost && !onSite && <><Button
                variant="outline"
                disabled={!latest}
                loading={exporting}
                onClick={() => latest && exportXlsx(latest.id, `${safeFilename(project.name)}-R${latest.revision}`)}
                title={latest ? `Export revision ${latest.revision}` : "Generate an estimate first"}
              >
                <FileSpreadsheet /> Export Excel
              </Button>
              <Button
                variant="outline"
                disabled={!latest}
                onClick={() => latest && window.open(`/report/${project.id}/${latest.id}?print=1`, "_blank", "noopener")}
                title={latest ? `PDF report for revision ${latest.revision}` : "Generate an estimate first"}
              >
                <FileDown /> PDF report
              </Button></>}
              <Button variant="outline" asChild>
                <Link href={`/design/${project.id}`}>
                  <PencilRuler /> Design studio
                </Link>
              </Button>
              {editable && !onSite && (
                <Button onClick={onGenerate} loading={generate.isPending}>
                  {!generate.isPending && <Sparkles />} Generate estimate
                </Button>
              )}
            </>
          )}
          {editable && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="More actions">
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
