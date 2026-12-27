"use client";
import * as React from "react";
import Link from "next/link";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, GripVertical, Layers, MoreHorizontal, PenSquare, Pencil, Plus, Trash2 } from "lucide-react";
import type { FloorPlan } from "@/lib/types";
import { api, errorMessage } from "@/lib/api";
import { qk } from "@/lib/query-keys";
import { cn } from "@/lib/utils";
import { usePlans, useProject, useSavePlan } from "@/hooks/queries";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Field } from "@/components/ui/field";
import { Input, InputWithUnit } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { canEdit, may, useAuth } from "@/lib/auth";
import { waitingDrawing } from "@/lib/new-project";
import { useBoqFlow } from "@/components/design/boq-flow";
import { AddPlanDialog } from "./add-plan-dialog";
import { PlanThumbnail } from "./plan-thumbnail";

const SOURCE_LABEL: Record<string, string> = { dxf: "DXF", dwg: "DWG", pdf: "PDF", image: "Image", manual: "Drawn" };

function move<T>(arr: T[], from: number, to: number): T[] {
  const next = [...arr];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

function useReorder(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (ids: string[]) => api.plans.reorder(projectId, ids),
    onMutate: async (ids) => {
      await qc.cancelQueries({ queryKey: qk.projects.plans(projectId) });
      const prev = qc.getQueryData<FloorPlan[]>(qk.projects.plans(projectId));
      if (prev) {
        const byId = new Map(prev.map((p) => [p.id, p]));
        qc.setQueryData(
          qk.projects.plans(projectId),
          ids.map((id) => byId.get(id)).filter((p): p is FloorPlan => !!p),
        );
      }
      return { prev };
    },
    onError: (e, _ids, ctx) => {
      if (ctx?.prev) qc.setQueryData(qk.projects.plans(projectId), ctx.prev);
      toast.error("Couldn't reorder plans", { description: errorMessage(e) });
    },
    onSuccess: (plans) => qc.setQueryData(qk.projects.plans(projectId), plans),
  });
}

export function PlansList({ projectId }: { projectId: string }) {
  const plansQ = usePlans(projectId);
  const projectQ = useProject(projectId);
  const reorder = useReorder(projectId);
  const qc = useQueryClient();
  const { user } = useAuth();
  const editable = canEdit(user);
  // a drawing chosen in the start window
  const [given] = React.useState(() => waitingDrawing(projectId));
  const [addOpen, setAddOpen] = React.useState(!!given);
  const boq = useBoqFlow(projectId, projectQ.data, plansQ.data ?? []);
  const [editing, setEditing] = React.useState<FloorPlan | null>(null);
  const [deleting, setDeleting] = React.useState<FloorPlan | null>(null);
  const [dragId, setDragId] = React.useState<string | null>(null);
  const [overIndex, setOverIndex] = React.useState<number | null>(null);

  const remove = useMutation({
    mutationFn: (id: string) => api.plans.remove(projectId, id),
    onSuccess: (_v, id) => {
      qc.setQueryData<FloorPlan[]>(qk.projects.plans(projectId), (l) => l?.filter((p) => p.id !== id));
      toast.success("Plan deleted");
      setDeleting(null);
    },
    onError: (e) => toast.error("Couldn't delete plan", { description: errorMessage(e) }),
  });

  if (plansQ.isPending) {
    return (
      <div className="space-y-3" aria-busy>
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-24 w-full rounded-xl" />
        ))}
      </div>
    );
  }
  if (plansQ.isError) {
    return (
      <Card>
        <ErrorState error={plansQ.error} onRetry={() => plansQ.refetch()} title="Couldn't load plans" />
      </Card>
    );
  }

  const plans = plansQ.data;
  const totalLevels = plans.reduce((s, p) => s + p.levels, 0);
  const b = projectQ.data?.intake?.building;
  const expected = b ? b.floors_above_ground + b.basements : null;
  const defaultName = plans.length === 0 ? "Ground floor" : plans.length === 1 ? "Typical floor" : `Floor plan ${plans.length + 1}`;

  const doMove = (from: number, to: number) => {
    if (to < 0 || to >= plans.length || from === to) return;
    reorder.mutate(move(plans, from, to).map((p) => p.id));
  };

  const header = (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h2 className="text-base font-semibold tracking-tight">Floor plans</h2>
        <p className="text-[13px] text-muted-foreground">
          From the lowest floor up. One plan can stand for several equal floors.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {editable && (
          <Button variant="outline" onClick={() => setAddOpen(true)}>
            <Plus /> Add plan
          </Button>
        )}
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      {header}

      {plans.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Layers />}
            title="No floor plans yet"
            description="Bring a CAD or PDF drawing, draw over a picture, or start on an empty sheet. Everything is measured from these plans."
            action={
              <Button onClick={() => setAddOpen(true)}>
                <Plus /> Add first plan
              </Button>
            }
          />
        </Card>
      ) : (
        <>
          {expected !== null && expected !== totalLevels && (
            <Callout tone="info" title={`Plans cover ${totalLevels} storey${totalLevels === 1 ? "" : "s"}`}>
              Requirements specify {b!.floors_above_ground} floor{b!.floors_above_ground === 1 ? "" : "s"} above ground
              {b!.basements ? ` and ${b!.basements} basement${b!.basements === 1 ? "" : "s"}` : ""}. Adjust “applies to” on a plan if a
              storey is missing.
            </Callout>
          )}
          <ol className="space-y-2" aria-label="Floor plans, lowest first">
            {plans.map((plan, i) => (
              <li
                key={plan.id}
                draggable
                onDragStart={(e) => {
                  setDragId(plan.id);
                  e.dataTransfer.effectAllowed = "move";
                  e.dataTransfer.setData("text/plain", plan.id);
                }}
                onDragOver={(e) => {
                  if (!dragId) return;
                  e.preventDefault();
                  if (overIndex !== i) setOverIndex(i);
                }}
                onDragEnd={() => {
                  setDragId(null);
                  setOverIndex(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const from = plans.findIndex((p) => p.id === dragId);
                  setDragId(null);
                  setOverIndex(null);
                  if (from >= 0) doMove(from, i);
                }}
                className={cn(
                  "group relative transition",
                  dragId === plan.id && "opacity-40",
                  overIndex === i && dragId !== plan.id && "before:absolute before:inset-x-0 before:-top-1 before:h-0.5 before:rounded-full before:bg-primary",
                )}
              >
                <Card className="flex items-center gap-3 p-3 pr-4 transition hover:border-ring/40 hover:shadow-md">
                  <button
                    type="button"
                    className="flex h-16 w-6 shrink-0 cursor-grab items-center justify-center rounded text-muted-foreground/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing"
                    aria-label={`Reorder ${plan.name}. Use Alt + arrow keys to move.`}
                    onKeyDown={(e) => {
                      if (e.altKey && e.key === "ArrowUp") {
                        e.preventDefault();
                        doMove(i, i - 1);
                      } else if (e.altKey && e.key === "ArrowDown") {
                        e.preventDefault();
                        doMove(i, i + 1);
                      }
                    }}
                  >
                    <GripVertical className="size-4" />
                  </button>
                  <span className="tabular flex size-7 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold text-muted-foreground" title="Position from bottom">
                    {i + 1}
                  </span>
                  <Link href={`/projects/${projectId}/plans/${plan.id}`} className="shrink-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" tabIndex={-1} aria-label={`Open ${plan.name}`}>
                    <PlanThumbnail plan={plan} className="h-16 w-24" />
                  </Link>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/projects/${projectId}/plans/${plan.id}`}
                        className="truncate text-sm font-semibold hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        {plan.name}
                      </Link>
                      <Badge variant="primary">
                        applies to {plan.levels} {plan.levels === 1 ? "storey" : "storeys"}
                      </Badge>
                      {plan.source && <Badge variant="outline">{SOURCE_LABEL[plan.source.kind] ?? plan.source.kind}</Badge>}
                      {plan.underlay && <Badge variant="neutral">Underlay</Badge>}
                    </div>
                    <p className="mt-1 truncate text-xs text-muted-foreground">
                      {plan.walls.length} walls · {plan.openings.length} openings · {plan.rooms.length} rooms · {plan.columns.length} columns
                      {plan.source?.file_name ? ` · ${plan.source.file_name}` : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Button asChild variant="outline" size="sm" className="hidden sm:inline-flex">
                      <Link href={`/projects/${projectId}/plans/${plan.id}`}>
                        <PenSquare /> Open editor
                      </Link>
                    </Button>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${plan.name}`}>
                          <MoreHorizontal />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem asChild>
                          <Link href={`/projects/${projectId}/plans/${plan.id}`}>
                            <PenSquare /> Open editor
                          </Link>
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => setEditing(plan)}>
                          <Pencil /> Rename / storeys
                        </DropdownMenuItem>
                        <DropdownMenuItem disabled={i === plans.length - 1} onSelect={() => doMove(i, i + 1)}>
                          <ArrowUp /> Move up a level
                        </DropdownMenuItem>
                        <DropdownMenuItem disabled={i === 0} onSelect={() => doMove(i, i - 1)}>
                          <ArrowDown /> Move down a level
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem destructive onSelect={() => setDeleting(plan)}>
                          <Trash2 /> Delete
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </Card>
              </li>
            ))}
          </ol>
          <p className="text-xs text-muted-foreground">
            Total: <span className="tabular font-medium text-foreground">{totalLevels}</span> storey{totalLevels === 1 ? "" : "s"} from {plans.length} plan
            {plans.length === 1 ? "" : "s"}.
          </p>
        </>
      )}

      <AddPlanDialog projectId={projectId} open={addOpen} onOpenChange={setAddOpen} defaultName={defaultName} given={given} onCost={may(user, "see_cost") ? boq.start : undefined} />
      {boq.dialog}
      <EditPlanDialog projectId={projectId} plan={editing} onClose={() => setEditing(null)} />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete “${deleting?.name ?? ""}”?`}
        description="The plan and its geometry will be removed. Existing estimate revisions are not affected."
        confirmLabel="Delete plan"
        destructive
        loading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting.id)}
      />
    </div>
  );
}

function EditPlanDialog({ projectId, plan, onClose }: { projectId: string; plan: FloorPlan | null; onClose: () => void }) {
  return (
    <Dialog open={!!plan} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        {plan && <EditPlanForm key={plan.id} projectId={projectId} plan={plan} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function EditPlanForm({ projectId, plan, onClose }: { projectId: string; plan: FloorPlan; onClose: () => void }) {
  const save = useSavePlan(projectId);
  const [name, setName] = React.useState(plan.name);
  const [levels, setLevels] = React.useState(String(plan.levels));
  const lv = Math.round(Number(levels));
  const valid = name.trim().length > 0 && Number.isFinite(lv) && lv >= 1;
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid) return;
        save.mutate(
          { plan: { ...plan, name: name.trim(), levels: lv } },
          {
            onSuccess: () => {
              toast.success("Plan updated");
              onClose();
            },
            onError: (err) => toast.error("Couldn't update plan", { description: errorMessage(err) }),
          },
        );
      }}
    >
      <DialogHeader>
        <DialogTitle>Edit plan</DialogTitle>
        <DialogDescription>Rename the plan or change how many identical storeys it represents.</DialogDescription>
      </DialogHeader>
      <Field label="Name" htmlFor="edit-plan-name">
        <Input id="edit-plan-name" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
      </Field>
      <Field label="Applies to" htmlFor="edit-plan-levels" error={Number.isFinite(lv) && lv >= 1 ? null : "At least 1 storey"}>
        <InputWithUnit id="edit-plan-levels" unit="storeys" type="number" min={1} step={1} value={levels} onChange={(e) => setLevels(e.target.value)} />
      </Field>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" loading={save.isPending} disabled={!valid}>
          Save
        </Button>
      </DialogFooter>
    </form>
  );
}
