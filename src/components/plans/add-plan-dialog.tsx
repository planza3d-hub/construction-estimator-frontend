"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Calculator, FileImage, FileUp, PencilRuler, RotateCw } from "lucide-react";
import type { FloorPlan, ImportedFloor, ImportPlanResponse, ImportUnit } from "@/lib/types";
import { IMPORT_UNITS, PDF_SCALES } from "@/lib/types";
import { api, errorMessage } from "@/lib/api";
import { emptyPlan } from "@/lib/geometry";
import { qk } from "@/lib/query-keys";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Dropzone } from "@/components/ui/dropzone";
import { Field } from "@/components/ui/field";
import { Input, InputWithUnit } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DrawingsFound, ImportReportView } from "./import-report";
import { Plan3DView } from "@/components/plan3d/plan-3d-view";
import { useProject } from "@/hooks/queries";
import { clearDrawing } from "@/lib/new-project";
import { isPicture } from "@/components/projects/start-dialog";

type Mode = "dxf" | "image" | "blank";

const UNIT_OPTIONS = IMPORT_UNITS.map((u: ImportUnit) => ({
  value: u,
  label: { mm: "Millimetres (mm)", cm: "Centimetres (cm)", m: "Metres (m)", in: "Inches (in)", ft: "Feet (ft)" }[u],
}));
const SCALE_OPTIONS = PDF_SCALES.map((n) => ({ value: String(n), label: `1:${n}` }));

const isPdfName = (f: File | null) => !!f && f.name.toLowerCase().endsWith(".pdf");
const isDwgName = (f: File | null) => !!f && f.name.toLowerCase().endsWith(".dwg");

export function AddPlanDialog({
  projectId,
  open,
  onOpenChange,
  defaultName,
  given,
  onCost,
}: {
  projectId: string;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  defaultName: string;
  /** A drawing chosen in the start window: it is read at once. */
  given?: File | null;
  /** Calculates the cost from what was read. */
  onCost?: () => void;
}) {
  const router = useRouter();
  const qc = useQueryClient();
  const [mode, setMode] = React.useState<Mode>(given && isPicture(given) ? "image" : "dxf");
  const [name, setName] = React.useState(defaultName);
  const [levels, setLevels] = React.useState("1");
  const [unit, setUnit] = React.useState<ImportUnit | null>(null);
  const [dxfFile, setDxfFile] = React.useState<File | null>(null);
  // Take the suggested name each time the dialog opens – not while it is open:
  // the plans an import creates change the suggestion, and the result must stay on screen.
  const [wasOpen, setWasOpen] = React.useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setName(defaultName);
  }
  const [scale, setScale] = React.useState<string | null>(null);
  const [imported, setImported] = React.useState<ImportPlanResponse | null>(null);
  const [floorIdx, setFloorIdx] = React.useState(0);
  const floors: ImportedFloor[] = imported ? (imported.plans?.length ? imported.plans : [imported]) : [];
  const shown = floors[Math.min(floorIdx, Math.max(0, floors.length - 1))];

  const project = useProject(projectId);
  const caps = useQuery({ queryKey: qk.capabilities, queryFn: api.capabilities, staleTime: 5 * 60_000 });
  const dwgEnabled = caps.data?.plan_import_formats.includes("dwg") ?? false;

  const levelsNum = Math.max(1, Math.round(Number(levels) || 1));
  const nameOk = name.trim().length > 0;

  const reset = () => {
    setMode("dxf");
    setName(defaultName);
    setLevels("1");
    setUnit(null);
    setScale(null);
    setDxfFile(null);
    setImported(null);
    setFloorIdx(0);
  };

  const addToCache = (plan: FloorPlan, replaceId?: string) => {
    qc.setQueryData<FloorPlan[]>(qk.projects.plans(projectId), (list) => {
      const rest = (list ?? []).filter((p) => p.id !== replaceId && p.id !== plan.id);
      return [...rest, plan];
    });
    qc.invalidateQueries({ queryKey: qk.projects.plans(projectId) });
  };

  const importDxf = useMutation({
    mutationFn: async (args: { file: File; unit: ImportUnit | null; scale: string | null; part?: number; replaceIds?: string[] }) => {
      // Re-import replaces the plans imported before from this file.
      for (const id of args.replaceIds ?? []) await api.plans.remove(projectId, id);
      return api.plans.importDxf(projectId, {
        file: args.file,
        name: name.trim(),
        levels: levelsNum,
        unit: isPdfName(args.file) ? null : args.unit,
        scale: isPdfName(args.file) && args.scale ? Number(args.scale) : null,
        part: args.part ?? null,
      });
    },
    onSuccess: (res, args) => {
      const created = res.plans?.length ? res.plans : [res];
      qc.setQueryData<FloorPlan[]>(qk.projects.plans(projectId), (list) => {
        const gone = new Set([...(args.replaceIds ?? []), ...created.map((f) => f.plan.id)]);
        return [...(list ?? []).filter((p) => !gone.has(p.id)), ...created.map((f) => f.plan)];
      });
      qc.invalidateQueries({ queryKey: qk.projects.plans(projectId) });
      if (res.report.scanned) {
        // A scanned PDF: straight to the editor to calibrate and trace.
        toast.warning("Scanned drawing placed for tracing", { description: "Set the scale from a known dimension (K), then trace the walls." });
        onOpenChange(false);
        reset();
        router.push(`/projects/${projectId}/plans/${res.plan.id}`);
        return;
      }
      setImported(res);
      setFloorIdx(0);
      if (!unit && res.report.detected_unit && (IMPORT_UNITS as string[]).includes(res.report.detected_unit)) {
        setUnit(res.report.detected_unit as ImportUnit);
      }
    },
    onError: (e) => toast.error("Import failed", { description: errorMessage(e) }),
  });
  const reimport = (over: { part?: number } = {}) =>
    dxfFile && importDxf.mutate({ file: dxfFile, unit, scale, part: over.part, replaceIds: floors.map((f) => f.plan.id) });

  const underlay = useMutation({
    mutationFn: (file: File) => api.plans.uploadUnderlay(projectId, { file, name: name.trim(), levels: levelsNum }),
    onSuccess: (plan) => {
      addToCache(plan);
            onOpenChange(false);
      reset();
      router.push(`/projects/${projectId}/plans/${plan.id}`);
    },
    onError: (e) => toast.error("Upload failed", { description: errorMessage(e) }),
  });

  const blank = useMutation({
    mutationFn: () => api.plans.create(projectId, emptyPlan(name.trim(), levelsNum)),
    onSuccess: (plan) => {
      addToCache(plan);
      onOpenChange(false);
      reset();
      router.push(`/projects/${projectId}/plans/${plan.id}`);
    },
    onError: (e) => toast.error("Couldn't create plan", { description: errorMessage(e) }),
  });

  const begun = React.useRef(false);
  const readGiven = React.useEffectEvent((file: File) => {
    if (isPicture(file)) return underlay.mutate(file);
    setDxfFile(file);
    importDxf.mutate({ file, unit: null, scale: null });
  });
  React.useEffect(() => {
    if (!given || begun.current) return;
    begun.current = true;
    clearDrawing();
    readGiven(given);
  }, [given]);

  const busy = importDxf.isPending || underlay.isPending || blank.isPending;

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (busy) return;
        onOpenChange(o);
        if (!o) reset();
      }}
    >
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{imported ? `${floors.length === 1 ? "The plan is" : `${floors.length} floors are`} in the project` : importDxf.isPending ? "Reading the drawing…" : "Add floor plan"}</DialogTitle>
          <DialogDescription>{imported ? "Look if the size and the rooms are right. Everything can be changed in the studio." : "CAD and PDF drawings are read for you. A picture is laid under the sheet to draw over."}</DialogDescription>
        </DialogHeader>

        {!imported && <div className="grid gap-4 sm:grid-cols-[1fr_160px]">
          <Field label="Plan name" htmlFor="plan-name-new" error={nameOk ? null : "Name is required"}>
            <Input id="plan-name-new" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Typical floor" disabled={!!imported} />
          </Field>
          <Field label="Applies to" htmlFor="plan-levels-new" hint="Identical storeys">
            <InputWithUnit
              id="plan-levels-new"
              unit="storeys"
              type="number"
              min={1}
              step={1}
              value={levels}
              onChange={(e) => setLevels(e.target.value)}
              disabled={!!imported}
            />
          </Field>
        </div>}

        <Tabs value={mode} onValueChange={(v) => setMode(v as Mode)}>
          <TabsList className={imported ? "hidden" : "grid w-full grid-cols-3"}>
            <TabsTrigger value="dxf" disabled={busy}>
              <FileUp /> {dwgEnabled ? "Import CAD" : "Import DXF"}
            </TabsTrigger>
            <TabsTrigger value="image" disabled={busy || !!imported}>
              <FileImage /> Trace image
            </TabsTrigger>
            <TabsTrigger value="blank" disabled={busy || !!imported}>
              <PencilRuler /> Blank
            </TabsTrigger>
          </TabsList>

          <TabsContent value="dxf" className={imported ? "space-y-4" : "mt-4 space-y-4"}>
            {!imported ? (
              <>
                <Dropzone
                  accept={dwgEnabled ? ".dwg,.dxf,.pdf,application/pdf" : ".dxf,.pdf,application/pdf"}
                  disabled={!nameOk || importDxf.isPending}
                  title={
                    importDxf.isPending
                      ? isDwgName(dxfFile)
                        ? "Converting DWG and reading every drawing…"
                        : isPdfName(dxfFile)
                          ? "Reading the PDF drawing…"
                          : "Reading the drawing…"
                      : dwgEnabled
                        ? "Drop a .dwg, .dxf or .pdf drawing or click to browse"
                        : "Drop a .dxf or .pdf drawing or click to browse"
                  }
                  description={
                    (dwgEnabled ? "AutoCAD DWG, DXF and PDF drawings" : "DXF and PDF drawings (DWG is not enabled on this server)") +
                    " are read automatically: walls by their shape, doors, windows, room names and the scale. Every floor in the file becomes its own plan; copies, elevations and title blocks are skipped."
                  }
                  onFile={(file) => {
                    setDxfFile(file);
                    importDxf.mutate({ file, unit, scale });
                  }}
                />
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Drawing unit (DWG / DXF)" htmlFor="dxf-unit" hint="Auto-detected from the drawing.">
                    <Select id="dxf-unit" value={unit} allowNone noneLabel="Auto-detect" options={UNIT_OPTIONS} onChange={(v) => setUnit(v as ImportUnit | null)} />
                  </Field>
                  <Field label="Scale (PDF)" htmlFor="pdf-scale" hint="Read from dimensions or the scale note.">
                    <Select id="pdf-scale" value={scale} allowNone noneLabel="Auto-detect" options={SCALE_OPTIONS} onChange={(v) => setScale(v)} />
                  </Field>
                </div>
              </>
            ) : (
              <>
                {floors.length > 1 && (
                  <div role="tablist" aria-label="Imported floors" className="flex flex-wrap gap-1.5">
                    {floors.map((f, i) => (
                      <button
                        key={f.plan.id}
                        role="tab"
                        aria-selected={i === floorIdx}
                        onClick={() => setFloorIdx(i)}
                        className={
                          "rounded-full border px-3 py-1 text-[12px] font-medium transition-colors " +
                          (i === floorIdx ? "border-primary bg-primary text-primary-foreground" : "bg-background text-muted-foreground hover:bg-accent")
                        }
                      >
                        {f.plan.name}
                        <span className="ml-1.5 opacity-70">{f.report.rooms} rooms</span>
                      </button>
                    ))}
                  </div>
                )}
                {shown && (
                  <div className="h-72 overflow-hidden rounded-xl border bg-muted/30">
                    <Plan3DView key={shown.plan.id} compact plan={shown.plan} intake={project.data?.intake} />
                  </div>
                )}
                {imported.report.drawings && (
                  <DrawingsFound drawings={imported.report.drawings} busy={importDxf.isPending} onChoose={(part) => reimport({ part })} />
                )}
                {shown && <ImportReportView report={shown.report} hideDrawings />}
                <Callout
                  tone="info"
                  title="Wrong size?"
                  action={
                    <div className="flex items-center gap-2">
                      {isPdfName(dxfFile) ? (
                        <Select aria-label="Drawing scale" className="w-36" value={scale} allowNone noneLabel="Auto-detect" options={SCALE_OPTIONS} onChange={(v) => setScale(v)} />
                      ) : (
                        <Select
                          aria-label="Unit override"
                          className="w-44"
                          value={unit}
                          allowNone
                          noneLabel="Auto-detect"
                          options={UNIT_OPTIONS}
                          onChange={(v) => setUnit(v as ImportUnit | null)}
                        />
                      )}
                      <Button variant="outline" size="sm" loading={importDxf.isPending} disabled={!dxfFile} onClick={() => reimport()}>
                        {!importDxf.isPending && <RotateCw />} Re-import
                      </Button>
                    </div>
                  }
                >
                  {isPdfName(dxfFile)
                    ? "If a known room measures wrong, pick the drawing's scale (1:N) and re-import."
                    : "If dimensions look 10× or 1000× off, pick the correct drawing unit and re-import."}
                </Callout>
              </>
            )}
          </TabsContent>

          <TabsContent value="image" className="mt-4 space-y-3">
            <Dropzone
              accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
              disabled={!nameOk || underlay.isPending}
              icon={<FileImage />}
              title={underlay.isPending ? "Uploading…" : "Drop a scanned plan (PNG, JPG or WebP)"}
              description="It opens in the editor as a faded underlay. Calibrate the scale from a known dimension, then trace walls over it. Scanned PDF? Drop it on Import CAD – it is placed for tracing automatically."
              onFile={(file) => underlay.mutate(file)}
            />
          </TabsContent>

          <TabsContent value="blank" className="mt-4">
            <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed px-6 py-8 text-center">
              <PencilRuler className="size-6 text-primary" />
              <p className="max-w-sm text-[13px] text-muted-foreground">
                Start with an empty canvas and draw walls, openings and columns with the plan editor.
              </p>
              <Button onClick={() => blank.mutate()} loading={blank.isPending} disabled={!nameOk}>
                Create blank plan
              </Button>
            </div>
          </TabsContent>
        </Tabs>

        {imported && (
          <DialogFooter className="sticky -bottom-6 z-10 -mx-6 -mb-6 border-t bg-popover px-6 py-4">
            <Button
              variant="outline"
              onClick={() => {
                onOpenChange(false);
                reset();
              }}
            >
              Close
            </Button>
            {onCost && (
              <Button
                variant="outline"
                onClick={() => {
                  onOpenChange(false);
                  reset();
                  onCost();
                }}
              >
                <Calculator /> Calculate the cost
              </Button>
            )}
            <Button
              onClick={() => {
                onOpenChange(false);
                reset();
                router.push(`/design/${projectId}`);
              }}
            >
              <PencilRuler /> Open in the studio
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
