"use client";
// Structural design review – the engineer's questions before the 3D model and
// the BOQ. Every answer starts at the recommended value for the building type
// and site, so the engineer only changes what differs. The preview on the right
// is the exact frame the BOQ will price: columns (drawn or laid out
// automatically), beams, and footings sized per column.
import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertTriangle, CheckCircle2, Columns3, HardHat, Info, MapPin, MousePointerClick } from "lucide-react";
import type { Column, FloorPlan, IntakeStructure, Point, Project, ProjectIntake } from "@/lib/types";
import { ColumnInspector, ColumnToolbar, EditableFramingPlan, MIN_COLUMN_GAP, columnToAdd, columnToRemove, newColumn, type ColumnTool } from "./framing-editor";
import { api, errorMessage } from "@/lib/api";
import { normalizeIntake } from "@/lib/intake";
import { qk } from "@/lib/query-keys";
import { cn, uid } from "@/lib/utils";
import { floorsAboveGround } from "./boq-flow";
import { useIntakeOptions, useLocations } from "@/hooks/queries";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { NumberInput } from "@/components/wizard/number-input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export function hasSite(i: ProjectIntake | null | undefined): i is ProjectIntake {
  return !!i?.location?.state_code && !!i.location.city && !!i.property?.subtype;
}

/** The engineer has confirmed the structural inputs for this project. */
export function structureReviewed(p: Project | undefined): boolean {
  return hasSite(p?.intake) && !!p?.intake?.structure?.reviewed_by;
}

/** Live structural model for an intake + plans (debounced, cached). */
export function useStructure(intake: ProjectIntake | null | undefined, plans: FloorPlan[], enabled = true) {
  const key = React.useMemo(
    () => JSON.stringify([intake?.location, intake?.property, intake?.building, intake?.structure, intake?.materials?.grades, plans.map((p) => [p.id, p.levels, p.walls, p.openings, p.columns, p.rooms.map((r) => r.polygon)])]),
    [intake, plans],
  );
  const [debounced, setDebounced] = React.useState(key);
  React.useEffect(() => {
    const t = setTimeout(() => setDebounced(key), 350);
    return () => clearTimeout(t);
  }, [key]);
  const ok = enabled && hasSite(intake) && plans.some((p) => p.walls.length > 0);
  return useQuery({
    queryKey: ["structure", debounced],
    queryFn: () => api.structure.preview(intake!, plans),
    enabled: ok && debounced === key,
    placeholderData: (prev) => prev,
    staleTime: 60_000,
    retry: false,
  });
}

const fmt = (v: number, d = 2) => v.toLocaleString("en-IN", { minimumFractionDigits: d, maximumFractionDigits: d });

// ---------------------------------------------------------------- dialog

type Mode = "review" | "boq" | "3d";

function Num({ label, value, onChange, unit, scale, hint, nullable, placeholder }: { label: string; value: number | null | undefined; onChange: (v: number | null) => void; unit: string; scale?: number; hint?: string; nullable?: boolean; placeholder?: string }) {
  const id = React.useId();
  return (
    <Field label={label} htmlFor={id} hint={hint}>
      <NumberInput id={id} value={value ?? null} onChange={onChange} unit={unit} scale={scale} nullable={nullable} placeholder={placeholder} />
    </Field>
  );
}

function Group({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h3 className="flex items-center gap-2 text-[13px] font-semibold text-foreground [&_svg]:size-4 [&_svg]:text-primary">
        {icon} {title}
      </h3>
      {children}
    </section>
  );
}

export function StructureReviewDialog({
  open,
  onOpenChange,
  mode,
  projectId,
  project,
  plans,
  onConfirmed,
  onPlansChanged,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  mode: Mode;
  projectId: string;
  project: Project | undefined;
  plans: FloorPlan[];
  /** Called with the saved intake once the engineer confirms. */
  onConfirmed?: (intake: ProjectIntake) => void | Promise<void>;
  /** Plans were rewritten on the server (columns placed). */
  onPlansChanged?: () => void;
}) {
  const qc = useQueryClient();
  const options = useIntakeOptions();
  const locations = useLocations();
  const [draft, setDraft] = React.useState<ProjectIntake | null>(null);
  const [engineer, setEngineer] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [placing, setPlacing] = React.useState(false);
  const [floorId, setFloorId] = React.useState<string>("");
  // site questions (only when the project has none yet)
  const [state, setState] = React.useState<string | null>(null);
  const [city, setCity] = React.useState<string | null>(null);
  const [subtype, setSubtype] = React.useState<string | null>(null);
  const [loadingDefaults, setLoadingDefaults] = React.useState(false);
  // column edits per floor (plan id → columns; [] = back to the automatic layout)
  const [edits, setEdits] = React.useState<Record<string, Column[]>>({});
  const [history, setHistory] = React.useState<Record<string, Column[]>[]>([]);
  const [selected, setSelected] = React.useState<string | null>(null);
  const [tool, setTool] = React.useState<ColumnTool>("select");

  // (re)start from the project's saved intake whenever the dialog opens
  const [seen, setSeen] = React.useState(false);
  if (open && !seen) {
    setSeen(true);
    const base = project?.intake && hasSite(project.intake) ? normalizeIntake(project.intake) : null;
    setDraft(base);
    // what is known already is not asked again
    setState(project?.intake?.location?.state_code || null);
    setCity(project?.intake?.location?.city || null);
    setSubtype(project?.intake?.property?.subtype || null);
    setEngineer(base?.structure.reviewed_by ?? "");
    setFloorId(plans[0]?.id ?? "");
    setEdits({});
    setHistory([]);
    setSelected(null);
    setTool("select");
  }
  if (!open && seen) setSeen(false);

  const needSite = !draft;
  const states = locations.data?.states ?? [];
  const cities = states.find((s) => s.code === state)?.cities ?? [];
  const subtypes = options.data?.property_subtype ?? [];
  const categories = options.data?.property_category ?? [];

  const loadDefaults = async () => {
    if (!state || !city || !subtype) return;
    setLoadingDefaults(true);
    try {
      const known = project?.intake?.property?.subtype === subtype && project.intake.structure?.system ? project.intake : null;
      const d = normalizeIntake(known ?? (await api.reference.defaults(subtype)));
      const s = subtypes.find((x) => x.value === subtype);
      const c = cities.find((x) => x.name === city);
      d.location = { ...d.location, state_code: state, city, district: c?.district ?? d.location.district };
      d.property = { ...d.property, subtype, category: s?.category ?? d.property.category };
      d.building = { ...d.building, floors_above_ground: floorsAboveGround(plans, d.building.basements) };
      setDraft(d);
    } catch (e) {
      toast.error("Couldn't load recommended values", { description: errorMessage(e) });
    } finally {
      setLoadingDefaults(false);
    }
  };

  const effPlans = React.useMemo(() => plans.map((p) => (p.id in edits ? { ...p, columns: edits[p.id] } : p)), [plans, edits]);
  const model = useStructure(draft, effPlans, open);
  const m = model.data;
  const set = <K extends keyof IntakeStructure>(k: K, v: IntakeStructure[K]) => setDraft((d) => (d ? { ...d, structure: { ...d.structure, [k]: v } } : d));
  const setGrade = (k: "footing" | "column" | "beam" | "slab", v: string | null) =>
    setDraft((d) => (d ? { ...d, materials: { ...d.materials, grades: { ...d.materials.grades, [k]: v } } } : d));
  const opt = (k: Parameters<typeof optionsOf>[1]) => optionsOf(options.data, k);
  const s = draft?.structure;
  const frame = s?.system ? !/load_bearing|loadbearing/.test(s.system) : true;
  const isolated = !!s?.foundation && /isolated|combined/.test(s.foundation);
  const autoFloors = m?.floors.filter((f) => f.auto && f.columns.length > 0) ?? [];
  const activeFloor = floorId || plans[0]?.id || "";
  const plan = plans.find((p) => p.id === activeFloor);
  const activeFrame = m?.floors.find((f) => f.plan_id === activeFloor);
  const lowestFloor = m?.floors[0]?.plan_id === activeFloor;
  const editedCols = edits[activeFloor]?.length ? edits[activeFloor] : null;
  const shownCols: Column[] = editedCols ?? activeFrame?.columns ?? [];
  const selectedCol = shownCols.find((c) => c.id === selected) ?? null;
  const defaultSize = { width: s?.column_width ?? 0.23, depth: s?.column_depth ?? 0.45 };
  const longSpans = activeFrame?.beams.filter((b) => b.length > (s?.max_column_span ?? 4.5) + 0.05).length ?? 0;

  /** Start (or continue) editing the active floor from what is shown now. */
  const baseFor = (e: Record<string, Column[]>) =>
    e[activeFloor]?.length ? e[activeFloor] : (activeFrame?.columns ?? []).map((c) => ({ id: c.id, center: c.center, width: c.width, depth: c.depth }));
  const remember = () => setHistory((h) => [...h.slice(-49), edits]);
  const change = (fn: (cols: Column[]) => Column[]) => setEdits((e) => ({ ...e, [activeFloor]: fn(baseFor(e)) }));
  const edit = (fn: (cols: Column[]) => Column[]) => {
    remember();
    change(fn);
  };
  const addColumn = (c: Column) => {
    if (shownCols.some((o) => Math.hypot(o.center.x - c.center.x, o.center.y - c.center.y) < MIN_COLUMN_GAP)) {
      toast.info("Too close to another column", { description: `Keep columns at least ${MIN_COLUMN_GAP * 1000} mm apart, centre to centre.` });
      return;
    }
    edit((cols) => [...cols, c]);
    setSelected(c.id);
  };
  const removeColumn = (id: string) => {
    edit((cols) => cols.filter((c) => c.id !== id));
    setSelected(null);
  };
  const plusOne = () => {
    const at = columnToAdd(activeFrame?.beams ?? [], shownCols);
    if (!at) return toast.info("No beam span long enough for another column");
    addColumn(newColumn(at.point, at.horizontal, defaultSize.width, defaultSize.depth));
  };
  const minusOne = () => {
    if (!plan) return;
    const id = columnToRemove(plan, shownCols);
    if (!id) return toast.info("Only corner and wall-end columns are left", { description: "Select one and press Delete if you really want it gone." });
    removeColumn(id);
  };
  const resetFloor = () => {
    remember();
    setEdits((e) => ({ ...e, [activeFloor]: [] }));
    setSelected(null);
  };
  const undo = () => {
    setHistory((h) => {
      if (!h.length) return h;
      setEdits(h[h.length - 1]);
      return h.slice(0, -1);
    });
    setSelected(null);
  };
  const patchSelected = (patch: Partial<Column>) => selected && edit((cols) => cols.map((c) => (c.id === selected ? { ...c, ...patch } : c)));
  const editedFloors = Object.keys(edits);

  // keyboard: Del removes, Ctrl+Z undoes, V / C switch tools, Esc deselects
  const keys = React.useRef<(e: KeyboardEvent) => void>(() => {});
  React.useEffect(() => {
    keys.current = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable || t.getAttribute("role") === "combobox")) return;
      if ((e.key === "Delete" || e.key === "Backspace") && selected) {
        e.preventDefault();
        removeColumn(selected);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        undo();
      } else if (e.key.toLowerCase() === "v") setTool("select");
      else if (e.key.toLowerCase() === "c") setTool("add");
    };
  });
  React.useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => keys.current(e);
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open]);

  const placeColumns = async () => {
    if (!m) return;
    setPlacing(true);
    try {
      for (const f of autoFloors) {
        const p = effPlans.find((x) => x.id === f.plan_id);
        if (!p) continue;
        const next: FloorPlan = { ...p, columns: f.columns.map((c) => ({ id: uid("c"), center: c.center, width: c.width, depth: c.depth })) };
        const saved = await api.plans.update(projectId, next);
        qc.setQueryData<FloorPlan[]>(qk.projects.plans(projectId), (l) => l?.map((x) => (x.id === saved.id ? saved : x)));
      }
      onPlansChanged?.();
      toast.success("Columns placed on the plan", { description: "Move, resize or delete any column in 2D – the BOQ and 3D follow." });
    } catch (e) {
      toast.error("Couldn't place the columns", { description: errorMessage(e) });
    } finally {
      setPlacing(false);
    }
  };

  const confirm = async () => {
    if (!draft) return;
    setSaving(true);
    try {
      for (const id of editedFloors) {
        const p = plans.find((x) => x.id === id);
        if (!p) continue;
        const saved = await api.plans.update(projectId, { ...p, columns: edits[id] });
        qc.setQueryData<FloorPlan[]>(qk.projects.plans(projectId), (l) => l?.map((x) => (x.id === saved.id ? saved : x)));
      }
      if (editedFloors.length) onPlansChanged?.();
      const next: ProjectIntake = { ...draft, structure: { ...draft.structure, reviewed_by: engineer.trim() || "Site engineer" } };
      const res = await api.projects.saveIntake(projectId, next);
      qc.setQueryData(qk.projects.detail(projectId), res.project);
      onOpenChange(false);
      await onConfirmed?.(res.project.intake ?? next);
    } catch (e) {
      toast.error("Couldn't save the structural design", { description: errorMessage(e) });
    } finally {
      setSaving(false);
    }
  };

  const title = mode === "boq" ? "Structure check before the BOQ" : mode === "3d" ? "Structure check before the 3D model" : "Structural design";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-6xl gap-5 p-0 sm:p-0" aria-describedby="struct-desc">
        <DialogHeader className="border-b px-6 pb-4 pt-5">
          <DialogTitle className="flex items-center gap-2 text-lg">
            <HardHat className="size-5 text-primary" /> {title}
          </DialogTitle>
          <DialogDescription id="struct-desc">
            For the structural engineer. Every value starts at the recommended figure for this building and site – change only what your design differs on. The
            framing on the right is exactly what the 3D model shows and the BOQ prices.
          </DialogDescription>
        </DialogHeader>

        {needSite ? (
          <div className="grid gap-4 px-6">
            <p className="flex items-center gap-2 text-sm font-medium">
              <MapPin className="size-4 text-primary" /> Where is it being built? (sets seismic zone, exposure, SBC defaults and local rates)
            </p>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="State" htmlFor="st-state">
                <Combobox id="st-state" value={state} onChange={(v) => (setState(v), setCity(null))} items={states.map((x) => ({ value: x.code, label: x.name }))} placeholder="Select state" searchPlaceholder="Search states…" />
              </Field>
              <Field label="City / town" htmlFor="st-city">
                <Combobox id="st-city" value={city} onChange={setCity} items={cities.map((c) => ({ value: c.name, label: c.name, hint: c.district }))} placeholder={state ? "Select city" : "Pick a state first"} searchPlaceholder="Search cities…" allowCustom disabled={!state} />
              </Field>
              <Field label="Building type" htmlFor="st-type">
                <Combobox id="st-type" value={subtype} onChange={setSubtype} items={subtypes.map((x) => ({ value: x.value, label: x.label, group: categories.find((c) => c.value === x.category)?.label }))} placeholder="Select type" searchPlaceholder="Villa, apartment…" />
              </Field>
            </div>
            <div className="pb-6">
              <Button onClick={loadDefaults} disabled={!state || !city || !subtype} loading={loadingDefaults}>
                Continue to the structure
              </Button>
            </div>
          </div>
        ) : (
          <div className="grid min-h-0 gap-6 px-6 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
            {/* ---------------- questions */}
            <div className="space-y-6">
              <Group icon={<Columns3 />} title="Frame & foundation">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Structural system" htmlFor="st-sys">
                    <Select id="st-sys" value={s?.system} onChange={(v) => set("system", v)} options={opt("structural_system")} />
                  </Field>
                  <Field label="Foundation type" htmlFor="st-fnd">
                    <Select id="st-fnd" value={s?.foundation} onChange={(v) => set("foundation", v)} options={opt("foundation_type")} />
                  </Field>
                  <Field label="Soil type" htmlFor="st-soil">
                    <Select id="st-soil" value={s?.soil} onChange={(v) => set("soil", v)} options={opt("soil_type")} />
                  </Field>
                  <Num label="Foundation depth" value={s?.foundation_depth} onChange={(v) => set("foundation_depth", v ?? 1.5)} unit="m" hint="Below ground level" />
                </div>
                <div className="flex items-center justify-between gap-3 rounded-xl border bg-muted/30 px-3 py-2.5">
                  <div className="text-[13px]">
                    <p className="font-medium">Soil investigation report available</p>
                    <p className="text-xs text-muted-foreground">Use the tested safe bearing capacity instead of the soil-type default.</p>
                  </div>
                  <Switch checked={!!s?.soil_report_available} onCheckedChange={(v) => set("soil_report_available", v)} aria-label="Soil report available" />
                </div>
                {s?.soil_report_available && (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Num label="Safe bearing capacity (SBC)" value={s.safe_bearing_capacity} onChange={(v) => set("safe_bearing_capacity", v)} unit="kN/m²" nullable placeholder="From soil report" />
                  </div>
                )}
                {frame && (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Num label="Max. column spacing" value={s?.max_column_span ?? 4.5} onChange={(v) => set("max_column_span", v ?? 4.5)} unit="m" hint="Centre to centre along a beam; used where columns aren't drawn" />
                  </div>
                )}
              </Group>

              <Group icon={<Columns3 />} title="Member sizes">
                <div className="grid gap-3 sm:grid-cols-3">
                  <Num label="Column width" value={s?.column_width} onChange={(v) => set("column_width", v ?? 0.23)} unit="mm" scale={1000} />
                  <Num label="Column depth" value={s?.column_depth} onChange={(v) => set("column_depth", v ?? 0.45)} unit="mm" scale={1000} />
                  <Num label="Slab thickness" value={s?.slab_thickness} onChange={(v) => set("slab_thickness", v ?? 0.125)} unit="mm" scale={1000} />
                  <Num label="Beam width" value={s?.beam_width} onChange={(v) => set("beam_width", v)} unit="mm" scale={1000} nullable placeholder="= wall" />
                  <Num label="Beam depth (overall)" value={s?.beam_depth} onChange={(v) => set("beam_depth", v ?? 0.45)} unit="mm" scale={1000} />
                  <Num label="Plinth beam depth" value={s?.plinth_beam_depth} onChange={(v) => set("plinth_beam_depth", v ?? 0.35)} unit="mm" scale={1000} />
                </div>
              </Group>

              <Group icon={<Columns3 />} title="Concrete & steel">
                <div className="grid gap-3 sm:grid-cols-5">
                  {(["footing", "column", "beam", "slab"] as const).map((k) => (
                    <Field key={k} label={k[0].toUpperCase() + k.slice(1)} htmlFor={`st-g-${k}`}>
                      <Select id={`st-g-${k}`} value={draft?.materials.grades[k]} onChange={(v) => setGrade(k, v)} options={opt("concrete_grade")} />
                    </Field>
                  ))}
                  <Field label="Steel" htmlFor="st-steel">
                    <Select id="st-steel" value={draft?.materials.steel_grade} onChange={(v) => setDraft((d) => (d ? { ...d, materials: { ...d.materials, steel_grade: v } } : d))} options={opt("steel_grade")} />
                  </Field>
                </div>
                {m && (
                  <p className="text-xs text-muted-foreground">
                    Site: seismic zone <b>{roman(m.seismic_zone)}</b>, exposure <b>{m.exposure.replace("_", " ")}</b> → nominal cover <b>{m.nominal_cover_mm} mm</b>. Grades below the IS 456 Table 5
                    minimum are raised automatically (used: footing {m.grades.footing}, column {m.grades.column}, beam {m.grades.beam}, slab {m.grades.slab}).
                  </p>
                )}
              </Group>

              <Group icon={<HardHat />} title="Engineer's review">
                <Field label="Reviewed by" htmlFor="st-eng" hint="Name and registration no. – printed on the BOQ">
                  <Input id="st-eng" value={engineer} onChange={(e) => setEngineer(e.currentTarget.value)} placeholder="e.g. Er. R. Kumar, BBMP/SE/1234" />
                </Field>
              </Group>
            </div>

            {/* ---------------- live framing */}
            <div className="space-y-4 lg:sticky lg:top-0 lg:self-start">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 gap-1 overflow-x-auto rounded-lg bg-muted p-0.5">
                  {plans.map((p) => (
                    <button key={p.id} onClick={() => setFloorId(p.id)} className={cn("h-7 shrink-0 rounded-md px-2.5 text-xs font-medium transition", activeFloor === p.id ? "bg-card shadow-sm" : "text-muted-foreground hover:text-foreground")}>
                      {p.name}
                    </button>
                  ))}
                </div>
                {model.isFetching && <span className="text-[11px] text-muted-foreground">Updating…</span>}
              </div>
              {frame && plan && (
                <ColumnToolbar
                  tool={tool}
                  setTool={setTool}
                  count={shownCols.length}
                  onPlus={plusOne}
                  onMinus={minusOne}
                  canUndo={history.length > 0}
                  onUndo={undo}
                  edited={!!editedCols || (plan.columns.length > 0 && edits[activeFloor]?.length !== 0)}
                  onReset={resetFloor}
                />
              )}
              <EditableFramingPlan
                plan={plan}
                frame={activeFrame}
                footings={lowestFloor ? (m?.footings ?? []) : []}
                className="aspect-[4/3]"
                edit={
                  frame && plan
                    ? {
                        columns: editedCols,
                        selected,
                        tool,
                        defaultSize,
                        onSelect: setSelected,
                        onAdd: addColumn,
                        onDragStart: () => {
                          remember();
                          change((c) => c);
                        },
                        onMove: (id: string, p: Point) => change((cols) => cols.map((c) => (c.id === id ? { ...c, center: p } : c))),
                      }
                    : undefined
                }
              />
              {selectedCol && (
                <ColumnInspector
                  column={selectedCol}
                  onChange={patchSelected}
                  onRotate={() => patchSelected({ width: selectedCol.depth, depth: selectedCol.width })}
                  onDelete={() => removeColumn(selectedCol.id)}
                  onApplyAll={() => edit((cols) => cols.map((c) => {
                    const h = c.width >= c.depth;
                    const long = Math.max(selectedCol.width, selectedCol.depth);
                    const short = Math.min(selectedCol.width, selectedCol.depth);
                    return { ...c, width: h ? long : short, depth: h ? short : long };
                  }))}
                />
              )}
              {frame && plan && !selectedCol && (
                <p className="text-[11px] text-muted-foreground">
                  {tool === "add" ? "Click on a wall to add a column – it snaps to wall ends and centre lines." : "Drag a column to move it (snaps to walls) · click to resize or delete · C adds · Del deletes · Ctrl+Z undoes."}
                </p>
              )}
              {m?.issues
                .filter((i) => i.severity === "warning")
                .map((i) => (
                  <p key={i.code + i.message} className="flex items-start gap-2 rounded-lg bg-warning-soft px-3 py-2 text-xs text-warning-soft-foreground">
                    <AlertTriangle className="mt-0.5 size-3.5 shrink-0" /> {i.message}
                  </p>
                ))}
              {longSpans > 0 && !m?.issues.some((i) => i.code === "structure.columns_missing") && (
                <p className="flex items-start gap-2 rounded-lg bg-warning-soft px-3 py-2 text-xs text-warning-soft-foreground">
                  <AlertTriangle className="mt-0.5 size-3.5 shrink-0" /> {longSpans} beam span{longSpans > 1 ? "s are" : " is"} longer than {fmt(s?.max_column_span ?? 4.5, 1)} m – add a column or deepen the beam.
                </p>
              )}
              <div className="flex flex-wrap gap-3 text-[11px] text-muted-foreground">
                <Legend swatch="bg-slate-900" label="Column" />
                <Legend swatch="bg-indigo-600" label="Auto-placed column" />
                <Legend swatch="bg-orange-600" label="Selected" />
                <Legend swatch="h-0.5 bg-indigo-500" label="Beam" />
                <Legend swatch="border border-dashed border-amber-600 bg-amber-500/10" label="Footing" />
              </div>

              {model.isError && (
                <p className="flex items-start gap-2 rounded-lg bg-danger-soft px-3 py-2 text-xs text-danger-soft-foreground">
                  <AlertTriangle className="mt-0.5 size-3.5 shrink-0" /> {errorMessage(model.error)}
                </p>
              )}

              {m && (
                <>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <Stat label="Columns" value={String(m.floors.find((f) => f.plan_id === activeFloor)?.columns.length ?? 0)} sub="this floor" />
                    <Stat label="Footings" value={String(m.footings.length)} sub={`${m.footing_types.length} types`} />
                    <Stat label="Beams" value={`${fmt(m.floors.find((f) => f.plan_id === activeFloor)?.beams.reduce((t, b) => t + b.length, 0) ?? 0, 1)} m`} sub="this floor" />
                    <Stat label="SBC used" value={`${Math.round(m.sbc_kn_m2)}`} sub="kN/m²" />
                  </div>

                  {isolated && m.footing_types.length > 0 && (
                    <div className="overflow-hidden rounded-xl border">
                      <table className="w-full text-xs">
                        <thead className="bg-muted/60 text-muted-foreground">
                          <tr>
                            <th className="px-3 py-1.5 text-left font-medium">Footing</th>
                            <th className="px-3 py-1.5 text-right font-medium">L × B × D (m)</th>
                            <th className="px-3 py-1.5 text-right font-medium">Nos</th>
                            <th className="px-3 py-1.5 text-right font-medium">Max load</th>
                          </tr>
                        </thead>
                        <tbody className="tabular">
                          {m.footing_types.map((t) => (
                            <tr key={t.mark} className="border-t">
                              <td className="px-3 py-1.5 font-semibold text-amber-700 dark:text-amber-400">{t.mark}</td>
                              <td className="px-3 py-1.5 text-right">
                                {fmt(t.length)} × {fmt(t.breadth)} × {fmt(t.depth)}
                              </td>
                              <td className="px-3 py-1.5 text-right">{t.count}</td>
                              <td className="px-3 py-1.5 text-right">{Math.round(t.max_load_kn)} kN</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {editedFloors.length > 0 ? (
                    <p className="flex items-center gap-2 rounded-xl border border-orange-300/60 bg-orange-50/60 px-3 py-2.5 text-xs dark:border-orange-500/30 dark:bg-orange-500/5">
                      <Info className="size-4 shrink-0 text-orange-600" /> Column edits on {editedFloors.map((id) => plans.find((p) => p.id === id)?.name ?? "a floor").join(", ")} are saved to the plan when you confirm – the 3D and BOQ use them.
                    </p>
                  ) : autoFloors.length > 0 ? (
                    <div className="flex items-start gap-3 rounded-xl border border-primary/25 bg-primary-soft/60 px-3 py-2.5 text-xs text-primary-soft-foreground">
                      <Info className="mt-0.5 size-4 shrink-0" />
                      <div className="flex-1">
                        Columns aren&apos;t drawn on {autoFloors.map((f) => f.name).join(", ")}, so they were placed at wall corners and junctions, at most {fmt(m.max_column_span, 1)} m
                        apart and clear of doors and windows. Put them on the plan to fine-tune them in 2D.
                      </div>
                      <Button size="sm" variant="outline" onClick={placeColumns} loading={placing} className="shrink-0 bg-card">
                        {!placing && <MousePointerClick />} Place on plan
                      </Button>
                    </div>
                  ) : (
                    <p className="flex items-center gap-2 text-xs text-muted-foreground">
                      <CheckCircle2 className="size-4 text-success" /> Using the columns drawn on the plan.
                    </p>
                  )}
                  <p className="text-[11px] leading-relaxed text-muted-foreground">
                    Footings: load per column = its tributary floor area × {m.load_kn_m2_per_storey} kN/m² × storeys; area = 1.1 × load ÷ SBC, rounded up to 150 mm (IS 456 cl. 34, IS 1904).
                    Indicative sizing for quantities – the engineer&apos;s design governs construction.
                  </p>
                </>
              )}
            </div>
          </div>
        )}

        <DialogFooter className="border-t bg-muted/30 px-6 py-4">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {mode === "3d" ? "Skip for now" : "Cancel"}
          </Button>
          <Button onClick={confirm} disabled={!draft || saving} loading={saving}>
            {!saving && <CheckCircle2 />} {mode === "boq" ? "Confirm & calculate BOQ" : mode === "3d" ? "Confirm & show 3D" : "Confirm structure"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function optionsOf(o: ReturnType<typeof useIntakeOptions>["data"], k: "structural_system" | "foundation_type" | "soil_type" | "concrete_grade" | "steel_grade") {
  return o?.[k] ?? [];
}

function roman(n: number) {
  return ["", "I", "II", "III", "IV", "V"][n] ?? String(n);
}

function Stat({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="rounded-xl border bg-card px-3 py-2">
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <p className="tabular text-base font-semibold leading-tight">{value}</p>
      <p className="text-[10px] text-muted-foreground">{sub}</p>
    </div>
  );
}

function Legend({ swatch, label }: { swatch: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={cn("inline-block h-2.5 w-3.5 rounded-sm", swatch)} /> {label}
    </span>
  );
}
