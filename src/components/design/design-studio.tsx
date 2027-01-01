"use client";
// The Design studio for one project: floor tabs + the plan editor in studio
// mode (library, autosave, export, whole-building 3D, one-click BOQ).
import * as React from "react";
import { useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Calculator, ChevronDown, Columns3, Copy, Layers, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import type { FloorPlan } from "@/lib/types";
import { api, errorMessage } from "@/lib/api";
import { emptyPlan } from "@/lib/geometry";
import { qk } from "@/lib/query-keys";
import { uid } from "@/lib/utils";
import { catalogItem } from "@/lib/design/catalog";
import { usePlans, useProject } from "@/hooks/queries";
import { PlanEditor } from "@/components/editor/plan-editor";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/ui/states";
import { Building3D } from "./building-3d";
import { ExportMenu } from "./export-menu";
import { canEdit, useAuth } from "@/lib/auth";
import { useBoqFlow } from "./boq-flow";
import { StructureReviewDialog, structureReviewed, useStructure } from "./structure-review";

const FLOOR_NAMES = ["Ground Floor", "First Floor", "Second Floor", "Third Floor", "Fourth Floor", "Fifth Floor", "Sixth Floor", "Seventh Floor", "Eighth Floor", "Ninth Floor", "Tenth Floor"];

function nextFloorName(plans: FloorPlan[]): string {
  const used = new Set(plans.map((p) => p.name.toLowerCase()));
  // the floors below may stand for several storeys each
  const storeys = plans.reduce((n, p) => n + Math.max(1, p.levels), 0);
  return FLOOR_NAMES.slice(storeys).find((n) => !used.has(n.toLowerCase())) ?? `Floor ${storeys}`;
}

/** Copy the structure of a floor (walls, openings, columns, rooms, stairs and lift) for the floor above. */
function copyStructure(src: FloorPlan, name: string): FloorPlan {
  const wallIds = new Map(src.walls.map((w) => [w.id, uid("w")]));
  return {
    ...emptyPlan(name, 1),
    walls: src.walls.map((w) => ({ ...w, id: wallIds.get(w.id)! })),
    openings: src.openings.filter((o) => wallIds.has(o.wall_id)).map((o) => ({ ...o, id: uid("o"), wall_id: wallIds.get(o.wall_id)! })),
    columns: src.columns.map((c) => ({ ...c, id: uid("c") })),
    rooms: src.rooms.map((r) => ({ ...r, id: uid("r") })),
    staircases: src.staircases,
    north: src.north,
    objects: (src.objects ?? []).filter((o) => catalogItem(o.item)?.category === "services" && /stair|lift/.test(o.item)).map((o) => ({ ...o, id: uid("ob") })),
  };
}

export function DesignStudio({ projectId }: { projectId: string }) {
  const plans = usePlans(projectId);
  const project = useProject(projectId);
  const qc = useQueryClient();
  const [activeId, setActiveId] = React.useState<string | null>(null);
  const [live, setLive] = React.useState<FloorPlan | null>(null);
  const creating = React.useRef(false);

  const list = React.useMemo(() => plans.data ?? [], [plans.data]);
  // ?concept=<room> opens that room in 3D with the concept panel
  const params = useSearchParams();
  const startWalking = params.get("view") === "walk" || params.get("view") === "3d";
  const concept = params.get("concept");
  // …&floor=<plan>: room ids repeat from floor to floor
  const onFloor = params.get("floor");
  // …&trend=<design>&colours=<combination> puts a design of the trends page on it
  const trend = params.get("trend");
  const photo = params.get("photo");
  const colours = params.get("colours");
  // ?front=1 opens the street side with the front elevation panel, ?front=<look> starts from that look
  const front = params.get("front");
  const check = useSearchParams().get("check") === "structure";
  const active = list.find((p) => p.id === activeId) ?? (concept ? (list.find((p) => p.id === onFloor) ?? list.find((p) => p.rooms.some((r) => r.id === concept))) : undefined) ?? list[0];

  // A brand-new design starts with an empty ground floor.
  React.useEffect(() => {
    if (!plans.isSuccess || list.length > 0 || creating.current) return;
    creating.current = true;
    api.plans
      .create(projectId, emptyPlan("Ground Floor", 1))
      .then((p) => {
        qc.setQueryData<FloorPlan[]>(qk.projects.plans(projectId), [p]);
        setActiveId(p.id);
      })
      .catch((e) => toast.error("Couldn't start the design", { description: errorMessage(e) }))
      .finally(() => {
        creating.current = false;
      });
  }, [plans.isSuccess, list.length, projectId, qc]);

  /** Every floor with the one being edited replaced by its live copy. */
  const merged = React.useMemo(() => list.map((p) => (live && p.id === live.id ? live : p)), [list, live]);

  const flush = React.useCallback(async () => {
    if (!live) return;
    const server = list.find((p) => p.id === live.id);
    if (server && JSON.stringify(server) !== JSON.stringify(live)) {
      const saved = await api.plans.update(projectId, live);
      qc.setQueryData<FloorPlan[]>(qk.projects.plans(projectId), (l) => l?.map((p) => (p.id === saved.id ? saved : p)));
    }
  }, [live, list, projectId, qc]);

  const editable = canEdit(useAuth().user);
  const boq = useBoqFlow(projectId, project.data, merged, flush);

  // The structure starts from recommended sizes, so 3D and cost never wait for it.
  // The engineer checks it with the button above, or from the project (?check=structure).
  const [struct, setStruct] = React.useState<{ open: boolean; mode: "review" | "boq" | "3d" }>({ open: check, mode: "review" });
  const [editorVersion, setEditorVersion] = React.useState(0);
  const structure = useStructure(project.data?.intake, merged);
  const reviewed = structureReviewed(project.data);
  const openStructure = async (mode: "review" | "boq" | "3d") => {
    await flush().catch(() => undefined);
    setStruct({ open: true, mode });
  };
  const calculate = () => {
    if (merged.every((p) => p.walls.length === 0)) {
      toast.info("Draw the walls first", { description: "The cost is measured from walls, doors, windows and rooms." });
      return;
    }
    boq.start();
  };
  /** Changes one floor: the open one in the editor (undo works), another on the server. */
  const editPlan = async (id: string, change: (p: FloorPlan) => FloorPlan, commit: (recipe: (p: FloorPlan) => FloorPlan) => void) => {
    if (id === active?.id) {
      commit(change);
      return;
    }
    const plan = list.find((p) => p.id === id);
    if (!plan) return;
    const saved = await api.plans.update(projectId, change(plan));
    qc.setQueryData<FloorPlan[]>(qk.projects.plans(projectId), (l) => l?.map((p) => (p.id === saved.id ? saved : p)));
  };

  /** The whole building lies the same way: the other floors follow the open one. */
  const setNorth = async (north: number | null) => {
    try {
      for (const p of list) {
        if (p.id === active?.id || (p.north ?? null) === north) continue;
        const saved = await api.plans.update(projectId, { ...p, north });
        qc.setQueryData<FloorPlan[]>(qk.projects.plans(projectId), (l) => l?.map((x) => (x.id === saved.id ? saved : x)));
      }
    } catch (e) {
      toast.error("Couldn't set the facing on the other floors", { description: errorMessage(e) });
    }
  };

  const addFloor = async (mode: "blank" | "copy") => {
    try {
      await flush();
      const name = nextFloorName(list);
      const base = mode === "copy" && active ? copyStructure(live?.id === active.id ? live : active, name) : { ...emptyPlan(name, 1), north: (live ?? active)?.north };
      const created = await api.plans.create(projectId, base);
      qc.setQueryData<FloorPlan[]>(qk.projects.plans(projectId), (l) => [...(l ?? []), created]);
      setLive(null);
      setRenameReq(undefined);
      setActiveId(created.id);
      toast.success(`${name} added`, { description: mode === "copy" ? "Walls, doors, windows and stairs copied from the floor below." : undefined });
    } catch (e) {
      toast.error("Couldn't add a floor", { description: errorMessage(e) });
    }
  };

  const switchTo = async (id: string) => {
    if (id === active?.id) return;
    setLive(null);
    setRenameReq(undefined);
    setActiveId(id);
  };

  const [renameReq, setRenameReq] = React.useState<{ name: string; token: number } | undefined>();
  const renameSeq = React.useRef(0);
  const [renaming, setRenaming] = React.useState<FloorPlan | null>(null);
  const [deleting, setDeleting] = React.useState<FloorPlan | null>(null);
  const rename = (name: string) => {
    setRenaming(null);
    if (!name || name === renaming?.name) return;
    renameSeq.current += 1;
    setRenameReq({ name, token: renameSeq.current });
  };

  const askRemove = (p: FloorPlan) => {
    if (list.length <= 1) toast.info("A design needs at least one floor");
    else setDeleting(p);
  };
  const remove = async (p: FloorPlan) => {
    setDeleting(null);
    try {
      await api.plans.remove(projectId, p.id);
      qc.setQueryData<FloorPlan[]>(qk.projects.plans(projectId), (l) => l?.filter((x) => x.id !== p.id));
      setLive(null);
      setRenameReq(undefined);
      setActiveId(list.find((x) => x.id !== p.id)?.id ?? null);
    } catch (e) {
      toast.error("Couldn't delete the floor", { description: errorMessage(e) });
    }
  };

  if (plans.isError) return <ErrorState error={plans.error} onRetry={() => plans.refetch()} title="Couldn't load the design" className="flex-1" />;
  if (plans.isPending || !active) {
    return (
      <div className="flex h-[calc(100dvh-3.5rem)] flex-col" aria-busy>
        <div className="flex h-12 items-center gap-3 border-b px-3">
          <Skeleton className="h-6 w-20" />
          <Skeleton className="h-6 w-64" />
          <Skeleton className="ml-auto h-8 w-56" />
        </div>
        <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
          <Loader2 className="mr-2 size-4 animate-spin" /> Opening the design studio…
        </div>
      </div>
    );
  }

  const projectName = project.data?.name ?? "Design";

  const header = (
    <div className="flex min-w-0 flex-1 items-center gap-1.5">
      <div className="flex min-w-40 items-center gap-0.5 overflow-x-auto rounded-lg bg-muted p-0.5 [scrollbar-width:none]" role="tablist" aria-label="Floors">
        {merged.map((p) => {
          const on = p.id === active.id;
          return on ? (
            <DropdownMenu key={p.id}>
              <DropdownMenuTrigger asChild>
                <button role="tab" aria-selected className="flex h-7 shrink-0 items-center gap-1 rounded-md bg-brand px-2.5 text-xs font-semibold text-brand-foreground">
                  <Layers className="size-3.5 text-primary" />
                  {p.name}
                  {p.levels > 1 && <span className="text-muted-foreground">×{p.levels}</span>}
                  <ChevronDown className="size-3 opacity-60" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start">
                <DropdownMenuLabel>{p.name}</DropdownMenuLabel>
                <DropdownMenuItem onSelect={() => setRenaming(p)}>
                  <Pencil /> Rename
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => askRemove(p)} className="text-danger">
                  <Trash2 /> Delete floor
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <button key={p.id} role="tab" aria-selected={false} onClick={() => switchTo(p.id)} className="h-7 shrink-0 rounded-md px-2.5 text-xs font-medium text-muted-foreground transition hover:text-foreground">
              {p.name}
            </button>
          );
        })}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="flex h-7 shrink-0 items-center gap-1 rounded-md px-2 text-xs font-medium text-primary transition hover:bg-card" aria-label="Add floor">
              <Plus className="size-3.5" /> <span className="hidden sm:inline">Floor</span>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-64">
            <DropdownMenuItem onSelect={() => addFloor("copy")}>
              <Copy /> Copy walls from {active.name}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => addFloor("blank")}>
              <Plus /> Blank floor
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <p className="px-2 py-1.5 text-[11px] text-muted-foreground">Floors stack in this order, bottom to top.</p>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );

  return (
    <>
      <PlanEditor
        key={`${active.id}:${editorVersion}`}
        projectId={projectId}
        initialPlan={active}
        studio={{
          start3d: !!concept || !!front || startWalking,
          backHref: `/projects/${projectId}`,
          backLabel: projectName,
          header,
          onPlanChange: setLive,
          onNorth: setNorth,
          rename: renameReq,
          onSavedAsNew: (p) => {
            setLive(null);
            setRenameReq(undefined);
            setActiveId(p.id);
          },
          render3d: (_plan, commit) => (
            <Building3D startWalking={startWalking} plans={merged} intake={project.data?.intake} title={projectName} structure={structure.data} onReviewStructure={editable ? () => openStructure("review") : undefined} projectId={projectId} concept={concept} conceptFloor={onFloor} trend={trend} colours={colours} like={photo} startFront={front} onPlanEdit={(id, change) => editPlan(id, change, commit)} />
          ),
          actions: (plan) => (
            <>
              {editable && <Button size="sm" variant={reviewed ? "outline" : "soft"} onClick={() => openStructure("review")} title="Structural design: columns, beams, footings">
                <Columns3 /> <span className="sr-only min-[1500px]:not-sr-only">Structure</span>
                {!reviewed && <span className="size-1.5 rounded-full bg-warning" aria-label="Not reviewed yet" />}
              </Button>}
              <ExportMenu plan={plan} allPlans={merged} project={projectName} client={project.data?.client_name} />
              {editable && <Button size="sm" onClick={calculate} loading={boq.busy}>
                {!boq.busy && <Calculator />} <span className="hidden sm:inline">Calculate the cost</span>
              </Button>}
            </>
          ),
        }}
      />
      {boq.dialog}
      {renaming && <RenameFloor name={renaming.name} onClose={() => setRenaming(null)} onRename={rename} />}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete “${deleting?.name ?? ""}”?`}
        description="Its walls, rooms and room designs are deleted with it. This can't be undone."
        confirmLabel="Delete floor"
        destructive
        onConfirm={() => deleting && remove(deleting)}
      />
      <StructureReviewDialog
        open={struct.open}
        onOpenChange={(o) => setStruct((s) => ({ ...s, open: o }))}
        mode={struct.mode}
        projectId={projectId}
        project={project.data}
        plans={merged}
        onPlansChanged={() => {
          setLive(null);
          setEditorVersion((v) => v + 1);
        }}
        onConfirmed={(intake) => {
          if (struct.mode === "boq") return boq.run(intake);
          toast.success("Structure confirmed", { description: "The 3D model and the BOQ now use these columns, beams and footings." });
        }}
      />
    </>
  );
}

function RenameFloor({ name, onClose, onRename }: { name: string; onClose: () => void; onRename: (name: string) => void }) {
  const [value, setValue] = React.useState(name);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-sm" hideClose aria-describedby={undefined}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onRename(value.trim());
          }}
        >
          <DialogHeader>
            <DialogTitle>Rename floor</DialogTitle>
          </DialogHeader>
          <Input className="my-4" aria-label="Floor name" value={value} maxLength={80} autoFocus onFocus={(e) => e.currentTarget.select()} onChange={(e) => setValue(e.currentTarget.value)} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={!value.trim()}>
              Rename
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
