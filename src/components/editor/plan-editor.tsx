"use client";
import * as React from "react";
import Link from "next/link";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Activity, ArrowLeft, Box as BoxIcon, Library, PanelRight, PanelRightClose, PenLine, SlidersHorizontal, Redo2, Ruler, Save, ScanSearch, Undo2 } from "lucide-react";
import type { AnalyzeResponse, FloorPlan, Issue, OpeningKind, Point } from "@/lib/types";
import { qk } from "@/lib/query-keys";
import { catalogItem, type CatalogItem } from "@/lib/design/catalog";
import { useLengthUnit, type LengthUnit } from "@/lib/design/units";
import { allRefs, copyGroup, groupBBox, getClipboard, makeClip, mirrorGroup, pasteClip, removeGroup, rotateGroup, translateGroup } from "@/lib/design/selection";
import { uid } from "@/lib/utils";
import { DRAG_MIME, LibraryPanel } from "@/components/design/library-panel";
import { api, errorMessage } from "@/lib/api";
import { planDrafts } from "@/lib/plan-drafts";
import { formatDateTime } from "@/lib/format";
import { Callout } from "@/components/ui/callout";
import { add, bboxOf, dist, planBBox, roundMm, roundPoint, scale, sub, unionBBox, type ElementRef } from "@/lib/geometry";
import { cn } from "@/lib/utils";
import { usePlans, useProject, useSavePlan } from "@/hooks/queries";
import { Plan3DView } from "@/components/plan3d/plan-3d-view";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { canEdit, useAuth } from "@/lib/auth";
import { Tooltip } from "@/components/ui/tooltip";
import { Kbd } from "@/components/ui/kbd";
import { itemsKey, nameByFurniture, wallsKey, withFoundRooms } from "./auto-rooms";
import { AnalysisPanel } from "./analysis-panel";
import { GroupPanel } from "./group-panel";
import { FacingControl, SideNames } from "./facing";
import { PanelRail } from "./panel-rail";
import { CalibrateDialog } from "./calibrate-dialog";
import { editorReducer, initEditor, recipes, type Recipe } from "./editor-reducer";
import { ToolPalette, ZoomControls } from "./editor-toolbar";
import { issueTarget } from "./issue-target";
import { PlanCanvas } from "./plan-canvas";
import { PropertiesPanel } from "./properties-panel";
import { SaveProblemBar, saveProblem, type SaveProblem } from "./save-problem";
import { StatusBar } from "./status-bar";
import type { ToolId, WallDefaults } from "./tools";
import { newObject, useCanvasInteractions } from "./use-canvas-interactions";
import { useEditorShortcuts } from "./use-editor-shortcuts";
import { useUnderlayImage } from "./use-underlay-image";
import { BASE_SCALE, toWorld, useViewport } from "./use-viewport";

/** Same drawing, whatever its version or the order of its fields. */
function sameContent(a: FloorPlan, b: FloorPlan): boolean {
  const text = (p: FloorPlan) =>
    JSON.stringify({ ...p, version: null }, (_, v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([x], [y]) => (x < y ? -1 : 1))) : v));
  return text(a) === text(b);
}

function elementExists(plan: FloorPlan, ref: ElementRef | null): boolean {
  if (!ref) return false;
  const lists: Record<ElementRef["kind"], { id: string }[]> = {
    wall: plan.walls,
    opening: plan.openings,
    room: plan.rooms,
    column: plan.columns,
    object: plan.objects ?? [],
    annotation: plan.annotations ?? [],
  };
  return lists[ref.kind].some((e) => e.id === ref.id);
}

/** "3.5", "3.5m", "350cm", "10'6\"", "10'6" → metres (plain numbers use the display unit). */
export function parseLength(raw: string, unit: LengthUnit): number | null {
  const t = raw.trim().toLowerCase();
  if (!t) return null;
  const ft = t.match(/^(\d+(?:\.\d+)?)'(?:\s*(\d+(?:\.\d+)?)"?)?$/);
  if (ft) return (Number(ft[1]) * 12 + Number(ft[2] ?? 0)) * 0.0254;
  const inch = t.match(/^(\d+(?:\.\d+)?)"$/);
  if (inch) return Number(inch[1]) * 0.0254;
  const m = t.match(/^(\d+(?:\.\d+)?)(mm|cm|m)?$/);
  if (!m) return null;
  const v = Number(m[1]);
  const k = m[2] === "mm" ? 0.001 : m[2] === "cm" ? 0.01 : m[2] === "m" ? 1 : unit === "ft" ? 0.3048 : 1;
  return v * k > 0 ? v * k : null;
}

/** Extra wiring when the editor runs inside the Design studio. */
export interface StudioOptions {
  backHref: string;
  backLabel: string;
  /** Shown after the title (floor switcher). */
  header?: React.ReactNode;
  /** Extra top-bar actions for the current plan (export menu). */
  actions?: (plan: FloorPlan) => React.ReactNode;
  /** Replaces the single-floor 3D view (whole building). */
  /** Opens in 3D at once. */
  start3d?: boolean;
  render3d?: (plan: FloorPlan, commit: (recipe: Recipe) => void) => React.ReactNode;
  /** Called with the live (possibly unsaved) plan after every change. */
  onPlanChange?: (plan: FloorPlan) => void;
  /** Rename the plan (a new token applies `name`). */
  rename?: { name: string; token: number };
  /** The open plan was saved as a new floor: show that one. */
  onSavedAsNew?: (plan: FloorPlan) => void;
  /** North was set on this floor: the other floors lie the same way. */
  onNorth?: (north: number | null) => void;
}

export function PlanEditor({ projectId, initialPlan, studio }: { projectId: string; initialPlan: FloorPlan; studio?: StudioOptions }) {
  const editable = canEdit(useAuth().user);
  const [doc, change] = React.useReducer(editorReducer, initialPlan, initEditor);
  // who may only look can move around everywhere, but nothing on the plan changes
  const dispatch = React.useCallback(
    (a: Parameters<typeof change>[0]) => {
      if (editable || a.type === "load" || a.type === "saved") return change(a);
      if (a.type === "commit") toast.info("You can look at this plan, not change it", { id: "look-only", description: "An administrator can change your role." });
    },
    [editable],
  );
  const plan = doc.plan;
  const dirty = doc.plan !== doc.saved;

  const [tool, setToolState] = React.useState<ToolId>("select");
  const [rawSelection, setRawSelection] = React.useState<ElementRef | null>(null);
  const [rawGroup, setGroup] = React.useState<ElementRef[]>([]);
  const group = React.useMemo(() => rawGroup.filter((r) => elementExists(plan, r)), [rawGroup, plan]);
  const selection = group.length > 1 ? null : elementExists(plan, rawSelection) ? rawSelection : (group[0] ?? null);
  const setSelection = React.useCallback((s: ElementRef | null) => {
    setRawSelection(s);
    setGroup([]);
  }, []);
  const selectMany = React.useCallback((refs: ElementRef[]) => {
    if (refs.length > 1) {
      setRawSelection(null);
      setGroup(refs);
    } else {
      setRawSelection(refs[0] ?? null);
      setGroup([]);
    }
  }, []);
  const [typed, setTyped] = React.useState("");
  const [showLengths, setShowLengths] = React.useState(true);
  const [wallDefaults, setWallDefaults] = React.useState<WallDefaults>({ kind: "external", thickness: 0.23 });
  const [windowKind, setWindowKind] = React.useState<OpeningKind>("window");
  const [spaceDown, setSpaceDown] = React.useState(false);
  const [shiftDown, setShiftDown] = React.useState(false);
  const [roomFocus, setRoomFocus] = React.useState(0);
  const [panelTab, setPanelTab] = React.useState<"properties" | "analysis">("properties");
  const [panelOpen, setPanelOpen] = React.useState(false);
  const [sized, setSized] = React.useState(false);
  const [calibratePair, setCalibratePair] = React.useState<[Point, Point] | null>(null);
  const [opacityOverride, setOpacityOverride] = React.useState<number | null>(null);
  const [analysis, setAnalysis] = React.useState<{ result: AnalyzeResponse; plan: FloorPlan } | null>(null);
  // Opens in 3D when the plan already has walls (e.g. right after an import).
  const [mode, setMode] = React.useState<"2d" | "3d">(() => ((studio ? studio.start3d : true) && initialPlan.walls.length > 0 ? "3d" : "2d"));
  const [placeItem, setPlaceItem] = React.useState<CatalogItem | null>(null);
  const [placeRotation, setPlaceRotation] = React.useState(0);
  const [libraryOpen, setLibraryOpen] = React.useState(editable);
  /** Desktop: the right-hand inspector folded down to a slim rail. */
  const [inspectorOpen, setInspectorOpen] = React.useState(!studio?.start3d);
  const [unit, setUnit] = useLengthUnit();
  const qc = useQueryClient();
  const project = useProject(projectId);

  const containerRef = React.useRef<HTMLDivElement>(null);
  const underlayImg = useUnderlayImage(plan.underlay?.file_id);

  const save = useSavePlan(projectId);
  const router = useRouter();
  const [problem, setProblem] = React.useState<SaveProblem | null>(null);
  // Work left over from a save that failed last time.
  const [draft, setDraft] = React.useState(() => {
    const d = planDrafts.get(initialPlan.id);
    return d && JSON.stringify({ ...d.plan, version: null }) !== JSON.stringify({ ...initialPlan, version: null }) ? d : null;
  });
  const analyze = useMutation({ mutationFn: (p: FloorPlan) => api.geometry.analyze(p) });
  const detect = useMutation({ mutationFn: (p: FloorPlan) => api.geometry.detectRooms(p) });

  const commit = React.useCallback((recipe: Recipe) => dispatch({ type: "commit", recipe }), [dispatch]);
  const setNorth = (north: number | null) => {
    commit((p) => ({ ...p, north }));
    studio?.onNorth?.(north);
  };

  // ------------------------------------------------------------ viewport

  const underlayBBox = React.useMemo(() => {
    const u = plan.underlay;
    const n = underlayImg.image?.natural;
    if (!u || !n) return null;
    const w = n.width * u.metres_per_pixel;
    const h = n.height * u.metres_per_pixel;
    return bboxOf([u.origin, { x: u.origin.x + w, y: u.origin.y - h }]);
  }, [plan.underlay, underlayImg.image]);

  const getBounds = React.useCallback(() => unionBBox(planBBox(plan), underlayBBox), [plan, underlayBBox]);
  const { view, setView, size, fit, zoomTo, zoomBy } = useViewport(containerRef, getBounds);
  const zoomPct = Math.round((view.scale / BASE_SCALE) * 100);

  // ------------------------------------------------------------ interactions

  const interactions = useCanvasInteractions({
    plan,
    dispatch,
    view,
    setView,
    tool,
    selection,
    setSelection,
    wallDefaults,
    windowKind,
    spaceDown,
    shiftDown,
    onCalibrate: (a, b) => setCalibratePair([a, b]),
    onRoomEdit: () => {
      setPanelTab("properties");
      setPanelOpen(true);
      setRoomFocus((n) => n + 1);
    },
    placeItem,
    placeRotation,
    onPlaced: () => {
      // Shift keeps placing copies; otherwise go back to selecting.
      if (!shiftDown) {
        setPlaceItem(null);
        setToolState("select");
      }
      setPanelTab("properties");
    },
    group,
    selectMany,
    zoomTo,
    fit,
    onTextPlaced: () => {
      setToolState("select");
      setPanelTab("properties");
      setPanelOpen(true);
      setRoomFocus((n) => n + 1);
    },
  });

  /** Everything selected right now (the group, or the single selection). */
  const selectionRefs = group.length ? group : selection ? [selection] : [];
  const zoomSelection = () => {
    const bb = selectionRefs.length ? groupBBox(plan, selectionRefs) : null;
    if (bb) zoomTo(bb, 64);
    else fit();
  };

  const setTool = (t: ToolId) => {
    if (t === "calibrate" && !plan.underlay) {
      toast.info("Calibrate needs an underlay image", { description: "Upload a scanned plan from the Plans tab to trace over it." });
      return;
    }
    interactions.cancel();
    setTyped("");
    if (t !== "place") setPlaceItem(null);
    setToolState(t);
  };

  // ------------------------------------------------------------ multi-selection

  const selected = (): ElementRef[] => (group.length > 1 ? group : selection ? [selection] : []);

  const groupOps = {
    rotate: (cw: boolean) => commit((p) => rotateGroup(p, group, cw)),
    mirror: (axis: "x" | "y") => commit((p) => mirrorGroup(p, group, axis)),
    duplicate: () => {
      const res = pasteClip(plan, makeClip(plan, selected()), { x: 0.5, y: -0.5 });
      commit(() => res.plan);
      selectMany(res.refs);
    },
    copy: () => {
      const refs = selected();
      if (!refs.length) return;
      const n = copyGroup(plan, refs);
      toast.success(`Copied ${n} element${n === 1 ? "" : "s"}`, { description: "Ctrl+V pastes here or on any other floor (same position)." });
    },
    cut: () => {
      const refs = selected();
      if (!refs.length) return;
      copyGroup(plan, refs);
      commit((p) => removeGroup(p, refs));
      selectMany([]);
    },
    remove: () => {
      commit((p) => removeGroup(p, group));
      selectMany([]);
    },
    clear: () => selectMany([]),
  };

  const paste = () => {
    const clip = getClipboard();
    if (!clip) {
      toast.info("Nothing copied yet", { description: "Select elements and press Ctrl+C first." });
      return;
    }
    // Same floor: offset so the copy is visible. Another floor: same position (walls line up).
    const d = clip.sourcePlanId === plan.id ? { x: 0.5, y: -0.5 } : { x: 0, y: 0 };
    const res = pasteClip(plan, clip, d);
    commit(() => res.plan);
    setToolState("select");
    selectMany(res.refs);
    toast.success(`Pasted ${res.refs.length} element${res.refs.length === 1 ? "" : "s"}`, { description: "Drag to place · R rotates." });
  };

  const selectAll = () => {
    interactions.cancel();
    setToolState("select");
    selectMany(allRefs(plan));
  };

  // ------------------------------------------------------------ typed lengths

  const typeKey = (key: string): boolean => {
    const drawingWall = tool === "wall" && interactions.draft.length > 0;
    const drawingRect = tool === "rect" && !!interactions.rectStart;
    if (!drawingWall && !drawingRect) return false;
    if (key === "Backspace") {
      if (!typed) return false;
      setTyped((t) => t.slice(0, -1));
      return true;
    }
    if (key === "Enter") {
      if (!typed) return false;
      if (drawingWall) {
        const L = parseLength(typed, unit);
        const last = interactions.draft[interactions.draft.length - 1];
        const c = interactions.cursor;
        if (!L) {
          toast.error(`"${typed}" isn't a length`, { description: "Try 3.5, 350cm or 11'6\"." });
        } else {
          const v = c && dist(c, last) > 1e-6 ? sub(c, last) : { x: 1, y: 0 };
          const k = L / Math.hypot(v.x, v.y);
          interactions.placeWallPoint(roundPoint(add(last, scale(v, k))));
        }
      } else {
        const parts = typed.split(/[,x×*]/).map((x) => parseLength(x, unit));
        const a = interactions.rectStart!;
        const c = interactions.cursor ?? { x: a.x + 1, y: a.y + 1 };
        const [W, H] = [parts[0], parts[1] ?? parts[0]];
        if (!W || !H) {
          toast.error(`"${typed}" isn't a size`, { description: "Type width,length — e.g. 3.6,4.2" });
        } else {
          const sx = c.x >= a.x ? 1 : -1;
          const sy = c.y >= a.y ? 1 : -1;
          interactions.placeRect(a, roundPoint({ x: a.x + sx * W, y: a.y + sy * H }));
        }
      }
      setTyped("");
      return true;
    }
    if (/^[0-9.'",xcm]$/.test(key) && !(key === "x" && drawingWall)) {
      if (!typed && !/[0-9.]/.test(key)) return false;
      setTyped((t) => (t + key).slice(0, 16));
      return true;
    }
    return false;
  };

  const pickItem = (item: CatalogItem | null) => {
    interactions.cancel();
    setPlaceItem(item);
    setPlaceRotation(0);
    setToolState(item ? "place" : "select");
    if (item) setSelection(null);
  };

  const dropItem = (e: React.DragEvent<HTMLDivElement>) => {
    const id = e.dataTransfer.getData(DRAG_MIME);
    const item = id ? catalogItem(id) : undefined;
    if (!item || mode !== "2d") return;
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    const p = toWorld(view, { x: e.clientX - rect.left, y: e.clientY - rect.top });
    const ob = newObject(item, { x: Math.round(p.x / 0.05) * 0.05, y: Math.round(p.y / 0.05) * 0.05 });
    commit(recipes.addObject(ob));
    setSelection({ kind: "object", id: ob.id });
    setPlaceItem(null);
    setToolState("select");
    setPanelTab("properties");
  };

  const duplicate = () => {
    if (group.length > 1) return groupOps.duplicate();
    if (selection?.kind === "object") {
      const o = plan.objects?.find((x) => x.id === selection.id);
      if (!o) return;
      const copy = { ...o, id: uid("ob"), x: roundMm(o.x + 0.5), y: roundMm(o.y - 0.5) };
      commit(recipes.addObject(copy));
      setSelection({ kind: "object", id: copy.id });
    } else if (selection?.kind === "annotation") {
      const a = plan.annotations?.find((x) => x.id === selection.id);
      if (!a) return;
      const move = (p: Point) => ({ x: roundMm(p.x + 0.5), y: roundMm(p.y - 0.5) });
      const copy = { ...a, id: uid("an"), a: move(a.a), b: a.b ? move(a.b) : a.b };
      commit(recipes.addAnnotation(copy));
      setSelection({ kind: "annotation", id: copy.id });
    }
  };

  const rotateSelected = (): boolean => {
    if (group.length > 1) {
      groupOps.rotate(false);
      return true;
    }
    if (tool === "place" && placeItem) {
      setPlaceRotation((r) => (r + 90) % 360);
      return true;
    }
    if (selection?.kind === "object") {
      const o = plan.objects?.find((x) => x.id === selection.id);
      if (o) commit(recipes.patchObject(o.id, { rotation: (o.rotation + 90) % 360 }));
      return true;
    }
    return false;
  };

  const nudge = (dx: number, dy: number): boolean => {
    if (group.length > 1) {
      commit((p) => translateGroup(p, group, { x: dx, y: dy }));
      return true;
    }
    if (selection?.kind === "object") {
      const o = plan.objects?.find((x) => x.id === selection.id);
      if (o) commit(recipes.patchObject(o.id, { x: roundMm(o.x + dx), y: roundMm(o.y + dy) }));
      return true;
    }
    if (selection?.kind === "annotation") {
      const a = plan.annotations?.find((x) => x.id === selection.id);
      const mv = (p: Point) => ({ x: roundMm(p.x + dx), y: roundMm(p.y + dy) });
      if (a) commit(recipes.patchAnnotation(a.id, { a: mv(a.a), b: a.b ? mv(a.b) : a.b }));
      return true;
    }
    if (selection?.kind === "column") {
      commit((p) => ({ ...p, columns: p.columns.map((c) => (c.id === selection.id ? { ...c, center: { x: roundMm(c.center.x + dx), y: roundMm(c.center.y + dy) } } : c)) }));
      return true;
    }
    return false;
  };

  const remove = () => {
    if (group.length > 1) return groupOps.remove();
    if (!selection) return;
    commit(recipes.removeElement(selection.kind, selection.id));
    setSelection(null);
  };

  // ------------------------------------------------------------ server actions

  const doSave = (quiet = false, overwrite = false) => {
    if (!dirty || save.isPending) return;
    const sent = plan;
    save.mutate({ plan: sent, overwrite }, {
      onSuccess: (returned) => {
        dispatch({ type: "saved", sent, returned });
        setProblem(null);
        planDrafts.clear(sent.id);
        if (!quiet) toast.success("Plan saved");
      },
      onError: (e) => {
        planDrafts.put(sent);
        setProblem(saveProblem(e));
      },
    });
  };

  const [leaving, setLeaving] = React.useState(false);
  const backTo = studio?.backHref ?? `/projects/${projectId}/plans`;
  const [resolving, setResolving] = React.useState(false);
  const resolveWith = async (work: () => Promise<void>) => {
    setResolving(true);
    try {
      await work();
    } catch (e) {
      toast.error("That didn't work", { description: errorMessage(e) });
    } finally {
      setResolving(false);
    }
  };
  /** Keep this drawing as a floor of its own; the other version stays as it is. */
  const saveAsNew = () =>
    resolveWith(async () => {
      const name = problem?.kind === "changed" ? `${plan.name} (my version)` : plan.name;
      const created = await api.plans.create(projectId, { ...plan, name });
      latest.current = { plan, dirty: false }; // nothing left to save under the old id
      planDrafts.clear(plan.id);
      dispatch({ type: "saved", sent: plan, returned: plan });
      setProblem(null);
      const list = await api.plans.list(projectId);
      qc.setQueryData(qk.projects.plans(projectId), list);
      toast.success(`Saved as “${name}”`);
      if (studio) studio.onSavedAsNew?.(created);
      else router.replace(`/projects/${projectId}/plans/${created.id}`);
    });
  const loadTheirs = () =>
    resolveWith(async () => {
      const list = await api.plans.list(projectId);
      const theirs = list.find((p) => p.id === plan.id);
      if (!theirs) return setProblem({ kind: "missing" });
      dispatch({ type: "load", plan: theirs });
      planDrafts.clear(plan.id);
      setProblem(null);
      qc.setQueryData(qk.projects.plans(projectId), list);
    });

  // The floor was changed in another tab or by a colleague: show that version. With
  // unsaved work here nothing happens; saving then asks which one to keep.
  const onServer = usePlans(projectId, { watch: true }).data?.find((p) => p.id === plan.id);
  const known = doc.saved.version;
  React.useEffect(() => {
    if (!onServer?.version || !known || onServer.version <= known || dirty || save.isPending) return;
    if (sameContent(onServer, plan)) return;
    dispatch({ type: "load", plan: onServer });
    toast.info("Updated to the latest version", { description: `“${onServer.name}” was changed in another window.` });
  }, [onServer, known, dirty, save.isPending, plan, dispatch]);

  const doAnalyze = () => {
    const sent = plan;
    setPanelTab("analysis");
    setPanelOpen(true);
    analyze.mutate(sent, {
      onSuccess: (result) => setAnalysis({ result, plan: sent }),
      onError: (e) => toast.error("Analysis failed", { description: errorMessage(e) }),
    });
  };

  const doDetect = () => {
    if (plan.walls.length === 0) {
      toast.info("Draw some walls first", { description: "Room detection finds closed areas bounded by walls." });
      return;
    }
    detect.mutate(plan, {
      onSuccess: ({ rooms }) => {
        commit((p) => ({ ...p, rooms }));
        if (selection?.kind === "room") setSelection(null);
        toast.success(rooms.length ? `Detected ${rooms.length} room${rooms.length === 1 ? "" : "s"}` : "No closed rooms found", {
          description: rooms.length ? "Names, types and room designs were kept. Undo with Ctrl+Z." : "Check that walls meet at their ends.",
        });
      },
      onError: (e) => toast.error("Room detection failed", { description: errorMessage(e) }),
    });
  };

  const selectIssue = (issue: Issue) => {
    const target = issueTarget(issue, plan);
    if (target) {
      setSelection(target);
      setToolState("select");
    } else {
      toast.info("This issue isn't tied to a single element");
    }
  };

  const applyCalibration = (real: number) => {
    if (!calibratePair || !plan.underlay) return;
    const [a, b] = calibratePair;
    const k = real / dist(a, b);
    commit((p) => {
      if (!p.underlay) return p;
      // Scale about the first picked point so it stays put.
      const origin = roundPoint(add(a, scale(sub(p.underlay.origin, a), k)));
      return { ...p, underlay: { ...p.underlay, metres_per_pixel: p.underlay.metres_per_pixel * k, origin } };
    });
    setCalibratePair(null);
    setSized(true);
    setToolState("select");
    toast.success("Underlay scale updated", { description: `${roundMm(plan.underlay.metres_per_pixel * k * 1000)} mm per pixel` });
  };

  // ------------------------------------------------------------ keyboard + unload guard

  useEditorShortcuts({
    setTool,
    undo: () => dispatch({ type: "undo" }),
    redo: () => dispatch({ type: "redo" }),
    remove,
    escape: () => {
      if (typed) setTyped("");
      else if (group.length) selectMany([]);
      else if (tool === "place") {
        setPlaceItem(null);
        setToolState("select");
      } else if (interactions.draft.length || interactions.calib.length || interactions.dimStart || interactions.rectStart) interactions.cancel();
      else if (selection) setSelection(null);
      else setToolState("select");
    },
    fit,
    fitSelection: () => zoomSelection(),
    toggleLibrary: studio ? () => setLibraryOpen((v) => !v) : undefined,
    toggleInspector: () => setInspectorOpen((v) => !v),
    save: () => doSave(),
    rotate: rotateSelected,
    duplicate,
    nudge,
    selectAll,
    copy: groupOps.copy,
    cut: groupOps.cut,
    paste,
    toggleLengths: () => setShowLengths((v) => !v),
    typeKey,
    paused: mode === "3d",
    zoomIn: () => zoomBy(1.25),
    zoomOut: () => zoomBy(0.8),
    setSpace: setSpaceDown,
    setShift: setShiftDown,
  });

  // ------------------------------------------------------------ rooms follow the walls

  const walls = React.useMemo(() => wallsKey(plan), [plan]);
  const items = React.useMemo(() => itemsKey(plan), [plan]);
  // an older drawing without rooms gets them when it is opened in the studio
  const [roomsFor, setRoomsFor] = React.useState(() => (studio && initialPlan.rooms.length === 0 ? "" : wallsKey(initialPlan)));
  const current = React.useRef({ plan, walls });
  React.useEffect(() => {
    current.current = { plan, walls };
  }, [plan, walls]);
  React.useEffect(() => {
    if (walls === roomsFor || !walls) return;
    let gone = false;
    let t = 0;
    const run = () => {
      if (interactions.busy()) {
        t = window.setTimeout(run, 300);
        return;
      }
      api.geometry.detectRooms(current.current.plan).then(
        ({ rooms }) => {
          // drawn on in the meantime: the next run has the newer walls
          if (gone || current.current.walls !== walls) return;
          dispatch({ type: "derive", recipe: (p) => nameByFurniture(withFoundRooms(rooms)(p)) });
          setRoomsFor(walls);
        },
        () => undefined, // the "Detect rooms" button says what is wrong
      );
    };
    t = window.setTimeout(run, mode === "3d" ? 0 : 500);
    return () => {
      gone = true;
      window.clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [walls, roomsFor, mode]);
  const [itemsSeen, setItemsSeen] = React.useState(items);
  React.useEffect(() => {
    if (items === itemsSeen) return;
    const t = window.setTimeout(() => {
      if (interactions.busy()) return;
      setItemsSeen(items);
      dispatch({ type: "derive", recipe: nameByFurniture });
    }, 500);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, itemsSeen, plan]);

  // ------------------------------------------------------------ studio: autosave + live plan

  const autosave = !!studio;
  React.useEffect(() => {
    if (!autosave || !dirty || save.isPending) return;
    if (problem && problem.kind !== "retry") return; // needs an answer first
    const t = window.setTimeout(() => {
      if (interactions.busy()) return;
      doSave(true);
    }, problem ? 8000 : 1200);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autosave, plan, dirty, save.isPending, problem]);

  const renameToken = studio?.rename?.token;
  const renameName = studio?.rename?.name;
  React.useEffect(() => {
    if (renameToken && renameName) commit(recipes.patchPlan({ name: renameName }));
  }, [renameToken, renameName, commit]);

  const onPlanChange = studio?.onPlanChange;
  React.useEffect(() => {
    onPlanChange?.(plan);
  }, [plan, onPlanChange]);

  // Flush unsaved work when the editor closes (e.g. switching floors).
  const latest = React.useRef({ plan, dirty });
  React.useLayoutEffect(() => {
    latest.current = { plan, dirty };
  });
  React.useEffect(
    () => () => {
      if (!autosave || !latest.current.dirty) return;
      const p = latest.current.plan;
      void api.plans
        .update(projectId, p)
        .then(() => qc.invalidateQueries({ queryKey: qk.projects.plans(projectId) }))
        .catch((e) => {
          if (api.plans.wasDeleted(p.id)) return;
          planDrafts.put(p);
          toast.error("Couldn't save the last changes", { description: `${errorMessage(e)} They are kept in this browser: open the floor again to get them back.` });
        });
    },
    [autosave, projectId, qc],
  );

  React.useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  // ------------------------------------------------------------ render

  const underlay =
    plan.underlay && underlayImg.image
      ? {
          data: { ...plan.underlay, opacity: opacityOverride ?? plan.underlay.opacity },
          url: underlayImg.image.url,
          natural: underlayImg.image.natural,
        }
      : null;
  // The studio's bar also holds the floor tabs: buttons show icons only until there is room.
  const barLabel = studio ? "sr-only min-[1800px]:not-sr-only" : "sr-only md:not-sr-only";
  const isEmpty = plan.walls.length === 0 && plan.rooms.length === 0 && !plan.underlay;

  return (
    <div className="flex h-[calc(100dvh-3.5rem)] flex-col">
      {/* Top bar */}
      <div className="flex min-h-12 shrink-0 flex-wrap items-center gap-x-2 gap-y-1.5 border-b bg-card px-2 py-1.5 sm:px-3 lg:h-12 lg:flex-nowrap lg:py-0">
        <Button asChild variant="ghost" size="sm">
          <Link
            href={backTo}
            onClick={(e) => {
              if (autosave || !dirty) return;
              e.preventDefault();
              setLeaving(true);
            }}
          >
            <ArrowLeft /> <span className="sr-only sm:not-sr-only sm:max-w-24 min-[1400px]:max-w-44 sm:overflow-hidden sm:text-ellipsis sm:whitespace-nowrap" title={studio ? `Back to ${studio.backLabel}` : undefined}>{studio?.backLabel ?? "Plans"}</span>
          </Link>
        </Button>
        <div className="h-5 w-px bg-border" />
        {studio ? (
          <Button
            variant={libraryOpen ? "soft" : "ghost"}
            size="sm"
            className="hidden lg:inline-flex"
            aria-pressed={libraryOpen}
            onClick={() => setLibraryOpen((o) => !o)}
            title="Show or hide the library"
          >
            <Library /> <span className={barLabel}>Library</span>
          </Button>
        ) : null}
        {studio && <h1 className="sr-only">{plan.name}</h1>}
        {studio?.header ?? (
          <div className="flex min-w-0 items-center gap-2">
            <h1 className="truncate text-sm font-semibold">{plan.name}</h1>
            <Badge variant="neutral" className="hidden sm:inline-flex">
              ×{plan.levels} {plan.levels === 1 ? "storey" : "storeys"}
            </Badge>
            {dirty && <span className="size-2 shrink-0 rounded-full bg-warning" title="Unsaved changes" aria-label="Unsaved changes" />}
          </div>
        )}
        <div className="ml-2 flex rounded-lg bg-muted p-0.5" role="radiogroup" aria-label="View">
          {(
            [
              ["2d", "2D", <PenLine key="2" />],
              ["3d", "3D", <BoxIcon key="3" />],
            ] as const
          ).map(([v, label, icon]) => (
            <button
              key={v}
              role="radio"
              aria-checked={mode === v}
              onClick={() => {
                setMode(v);
                // on smaller screens the building gets the width of the drawing panel
                if (studio && v !== mode && window.innerWidth < 1536) setInspectorOpen(v === "2d");
              }}
              className={cn(
                "flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition [&_svg]:size-3.5",
                mode === v ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {icon} {label}
            </button>
          ))}
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-1 lg:flex-nowrap">
          {studio && (
            <div className="mr-1 hidden rounded-lg bg-muted p-0.5 min-[1400px]:flex" role="radiogroup" aria-label="Units">
              {(["m", "ft"] as const).map((u) => (
                <button
                  key={u}
                  role="radio"
                  aria-checked={unit === u}
                  aria-label={u === "m" ? "Metres" : "Feet"}
                  onClick={() => setUnit(u)}
                  className={cn("h-7 rounded-md px-2 text-xs font-medium transition", unit === u ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}
                >
                  <span className="min-[1800px]:hidden">{u}</span>
                  <span className="hidden min-[1800px]:inline">{u === "m" ? "Metres" : "Feet"}</span>
                </button>
              ))}
            </div>
          )}
          <Tooltip content="Show wall lengths" shortcut="L">
            <Button variant={showLengths ? "soft" : "ghost"} size="icon-sm" aria-label="Show wall lengths" aria-pressed={showLengths} onClick={() => setShowLengths((v) => !v)}>
              <Ruler />
            </Button>
          </Tooltip>
          <Tooltip content="Undo" shortcut="Ctrl Z">
            <Button variant="ghost" size="icon-sm" aria-label="Undo" disabled={doc.past.length === 0} onClick={() => dispatch({ type: "undo" })}>
              <Undo2 />
            </Button>
          </Tooltip>
          <Tooltip content="Redo" shortcut="Ctrl Y">
            <Button variant="ghost" size="icon-sm" aria-label="Redo" disabled={doc.future.length === 0} onClick={() => dispatch({ type: "redo" })}>
              <Redo2 />
            </Button>
          </Tooltip>
          <div className="mx-1 hidden h-5 w-px bg-border sm:block" />
          <Tooltip content="Find closed rooms from walls (replaces current rooms)">
            <Button variant="outline" size="sm" onClick={doDetect} loading={detect.isPending}>
              {!detect.isPending && <ScanSearch />} <span className={barLabel}>Detect rooms</span>
            </Button>
          </Tooltip>
          <Button variant="outline" size="sm" onClick={doAnalyze} loading={analyze.isPending} title="Check areas, wall lengths and problems">
            {!analyze.isPending && <Activity />} <span className={barLabel}>Analyze</span>
          </Button>
          {studio?.actions?.(plan)}
          {!editable && <Badge variant="neutral">View only</Badge>}
          {editable && <Tooltip content={autosave ? "Changes save automatically" : "Save plan"} shortcut="Ctrl S">
            <Button size="sm" variant={autosave ? "outline" : "default"} onClick={() => doSave()} disabled={!dirty} loading={save.isPending}>
              {!save.isPending && <Save />} <span className={studio ? "sr-only min-[1500px]:not-sr-only" : undefined}>{save.isPending ? "Saving" : dirty ? "Save" : "Saved"}</span>
            </Button>
          </Tooltip>}
          <Button variant="ghost" size="icon-sm" className="lg:hidden" aria-label="Toggle side panel" aria-pressed={panelOpen} onClick={() => setPanelOpen((o) => !o)}>
            <PanelRight />
          </Button>
        </div>
      </div>

      {problem && (
        <SaveProblemBar
          problem={problem}
          busy={resolving || save.isPending}
          onRetry={() => doSave()}
          onSaveAsNew={saveAsNew}
          onKeepMine={() => doSave(false, true)}
          onLoadTheirs={loadTheirs}
        />
      )}
      {draft && !problem && (
        <Callout
          tone="info"
          title="Unsaved work found"
          className="m-2 shrink-0"
          action={
            <div className="flex gap-2">
              <Button
                size="sm"
                onClick={() => {
                  commit((p) => ({ ...draft.plan, id: p.id, version: p.version }));
                  setDraft(null);
                }}
              >
                Bring it back
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  planDrafts.clear(plan.id);
                  setDraft(null);
                }}
              >
                Discard
              </Button>
            </div>
          }
        >
          Changes from {formatDateTime(new Date(draft.at).toISOString())} never reached the server. Bringing them back replaces what is shown now; you can undo it.
        </Callout>
      )}

      {/* Body */}
      <div className="relative flex min-h-0 flex-1">
        {studio && libraryOpen && mode === "2d" && (
          <aside className="hidden w-72 shrink-0 border-r bg-card lg:block" aria-label="Library">
            <LibraryPanel armed={tool === "place" ? (placeItem?.id ?? null) : null} onPick={pickItem} onCollapse={() => setLibraryOpen(false)} />
          </aside>
        )}
        {studio && !libraryOpen && mode === "2d" && <PanelRail side="left" label="Library" shortcut="[" onExpand={() => setLibraryOpen(true)} />}
        <div
          ref={containerRef}
          className="relative min-w-0 flex-1 overflow-hidden"
          onDragOver={(e) => {
            if (e.dataTransfer.types.includes(DRAG_MIME)) {
              e.preventDefault();
              e.dataTransfer.dropEffect = "copy";
            }
          }}
          onDrop={dropItem}
        >
          {mode === "3d" && (
            <div data-covers-plan className="absolute inset-0 z-30 bg-background">
              {studio?.render3d ? studio.render3d(plan, commit) : <Plan3DView plan={plan} intake={project.data?.intake} />}
            </div>
          )}
          {size.width > 0 && (
            <PlanCanvas
              plan={plan}
              view={view}
              size={size}
              tool={tool}
              selection={selection}
              hover={interactions.hover}
              cursor={interactions.cursor}
              snap={interactions.snap}
              draft={interactions.draft}
              calib={interactions.calib}
              wallDefaults={wallDefaults}
              openingPreview={interactions.openingPreview}
              underlay={underlay}
              panning={interactions.panning}
              spaceDown={spaceDown}
              handlers={interactions.handlers}
              dimStart={interactions.dimStart}
              placeItem={placeItem}
              placeRotation={placeRotation}
              group={group}
              marquee={interactions.marquee}
              rectStart={interactions.rectStart}
              typed={typed}
              unit={unit}
              showLengths={showLengths}
            />
          )}
          {size.width > 0 && mode === "2d" && <SideNames plan={plan} view={view} width={size.width} height={size.height} />}
          {mode === "2d" && <FacingControl north={plan.north} onChange={setNorth} className="absolute right-3 top-3 z-10" />}
          <ToolPalette tool={tool} setTool={setTool} hasUnderlay={!!plan.underlay} />
          <ZoomControls zoomPct={zoomPct} onIn={() => zoomBy(1.25)} onOut={() => zoomBy(0.8)} onFit={fit} onSelection={selectionRefs.length ? zoomSelection : undefined} panActive={tool === "pan"} onPan={() => setTool(tool === "pan" ? "select" : "pan")} />
          {isEmpty && tool === "select" && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
              <div className="pointer-events-auto max-w-xs rounded-2xl border bg-card/95 p-5 text-center shadow-lg backdrop-blur">
                <div className="mx-auto mb-3 flex size-10 items-center justify-center rounded-xl bg-primary-soft text-primary-soft-foreground">
                  <PenLine className="size-5" />
                </div>
                <p className="text-sm font-semibold">Start drawing the plan</p>
                <p className="mt-1 text-[13px] text-muted-foreground">
                  Press <Kbd>W</Kbd> and click to lay out walls along their centre-lines. Add doors with <Kbd>D</Kbd> and windows with <Kbd>N</Kbd>.
                </p>
                <Button size="sm" className="mt-4" onClick={() => setTool("wall")}>
                  Draw walls
                </Button>
              </div>
            </div>
          )}
          {plan.underlay && plan.walls.length === 0 && tool === "select" && mode === "2d" && (
            <div className="absolute inset-x-0 top-14 z-10 mx-auto w-fit max-w-[calc(100%-2rem)] rounded-xl border bg-card/95 px-4 py-3 shadow-lg backdrop-blur">
              <p className="text-sm font-semibold">Two steps to draw over the picture</p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                <Button size="sm" variant={sized ? "outline" : "default"} onClick={() => setTool("calibrate")}>
                  <Ruler /> 1. Set the size
                </Button>
                <Button size="sm" variant={sized ? "default" : "outline"} onClick={() => setTool("wall")}>
                  <PenLine /> 2. Draw the walls
                </Button>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">{sized ? "The size is set. Click along the walls." : "Click both ends of a wall whose length you know, then type the length."}</p>
            </div>
          )}
          {plan.underlay && underlayImg.error != null && (
            <div className="absolute left-16 top-3 z-10 rounded-lg border border-danger/30 bg-danger-soft px-3 py-1.5 text-xs text-danger-soft-foreground">
              Underlay image failed to load: {errorMessage(underlayImg.error)}
            </div>
          )}
        </div>

        {!inspectorOpen && !panelOpen && (
          <PanelRail
            side="right"
            label="Properties"
            shortcut="]"
            onExpand={() => setInspectorOpen(true)}
            items={[
              { icon: SlidersHorizontal, label: "Properties", onClick: () => (setPanelTab("properties"), setInspectorOpen(true)) },
              { icon: Activity, label: "Analysis", onClick: () => (setPanelTab("analysis"), setInspectorOpen(true)), badge: analysis?.result.issues.length },
            ]}
          />
        )}
        <aside
          className={cn(
            "w-80 shrink-0 flex-col border-l bg-card",
            panelOpen ? "absolute inset-y-0 right-0 z-20 flex shadow-2xl lg:static lg:shadow-none" : inspectorOpen ? "hidden lg:flex" : "hidden",
          )}
          aria-label="Inspector"
        >
          <Tabs value={panelTab} onValueChange={(v) => setPanelTab(v as "properties" | "analysis")} className="flex min-h-0 flex-1 flex-col">
            <div className="flex items-center gap-1 border-b p-2">
              <TabsList className="grid flex-1 grid-cols-2">
                <TabsTrigger value="properties">Properties</TabsTrigger>
                <TabsTrigger value="analysis">
                  Analysis
                  {analysis && analysis.result.issues.length > 0 && (
                    <span className="tabular rounded-full bg-warning-soft px-1.5 text-[10px] text-warning-soft-foreground">{analysis.result.issues.length}</span>
                  )}
                </TabsTrigger>
              </TabsList>
              <Tooltip content="Collapse this panel" shortcut="]">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Collapse the properties panel"
                  onClick={() => (panelOpen ? setPanelOpen(false) : setInspectorOpen(false))}
                >
                  <PanelRightClose />
                </Button>
              </Tooltip>
            </div>
            <TabsContent value="properties" className="min-h-0 flex-1 overflow-y-auto">
              {group.length > 1 ? (
                <GroupPanel plan={plan} refs={group} unit={unit} actions={groupOps} />
              ) : (
              <PropertiesPanel
                plan={plan}
                selection={selection}
                tool={tool}
                commit={commit}
                setNorth={setNorth}
                remove={remove}
                wallDefaults={wallDefaults}
                setWallDefaults={setWallDefaults}
                windowKind={windowKind}
                setWindowKind={setWindowKind}
                roomFocusToken={roomFocus}
                onOpacityPreview={setOpacityOverride}
                onOpacityCommit={(v) => {
                  setOpacityOverride(null);
                  commit((p) => (p.underlay ? { ...p, underlay: { ...p.underlay, opacity: v } } : p));
                }}
                onDuplicate={duplicate}
              />
              )}
            </TabsContent>
            <TabsContent value="analysis" className="min-h-0 flex-1 overflow-y-auto">
              <AnalysisPanel
                result={analysis?.result ?? null}
                loading={analyze.isPending}
                error={analyze.error}
                stale={!!analysis && analysis.plan !== plan}
                onAnalyze={doAnalyze}
                onSelectIssue={selectIssue}
              />
            </TabsContent>
          </Tabs>
        </aside>
      </div>

      <StatusBar plan={plan} cursor={interactions.cursor} zoomPct={zoomPct} dirty={dirty} tool={tool} saving={save.isPending} autosave={autosave} in3d={mode === "3d"} />
      <ConfirmDialog
        open={leaving}
        onOpenChange={setLeaving}
        title="Leave without saving?"
        description="Your latest changes to this plan are not saved yet."
        confirmLabel="Leave"
        destructive
        onConfirm={() => router.push(backTo)}
      />
      <CalibrateDialog pair={calibratePair} onClose={() => setCalibratePair(null)} onApply={applyCalibration} />
    </div>
  );
}
