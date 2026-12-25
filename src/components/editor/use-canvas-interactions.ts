"use client";
// Pointer handling for the plan canvas: tools, snapping, drags and panning.
import * as React from "react";
import type { Annotation, Column, FloorPlan, Opening, OpeningKind, PlacedObject, Point, Wall } from "@/lib/types";
import {
  clampOpeningPosition,
  dist,
  hitTest,
  nearestWall,
  nextTag,
  projectOnSegment,
  roundMm,
  roundPoint,
  samePoint,
  sub,
  wallLength,
  type ElementRef,
  type SnapResult,
} from "@/lib/geometry";
import { uid } from "@/lib/utils";
import { catalogItem, clampSize, type CatalogItem } from "@/lib/design/catalog";
import { hitObject, toLocal } from "@/lib/design/render2d";
import { smartSnap } from "@/lib/design/smart-snap";
import { refsInRect, translateGroup } from "@/lib/design/selection";
import type { EditorAction, Recipe } from "./editor-reducer";
import { recipes } from "./editor-reducer";
import { hitAnnotation, objectHandles } from "./design-layers";
import { DEFAULT_OPENING_WIDTH, OPENING_TAG_PREFIX, type Gesture, type ToolId, type WallDefaults } from "./tools";
import { toScreen, toWorld, zoomAt, type View } from "./use-viewport";

const PICK_PX = 6;
const SNAP_PX = 10;
const HANDLE_PX = 8;
const OBJECT_GRID = 0.05;

export interface InteractionOptions {
  plan: FloorPlan;
  dispatch: React.Dispatch<EditorAction>;
  view: View;
  setView: React.Dispatch<React.SetStateAction<View>>;
  tool: ToolId;
  selection: ElementRef | null;
  setSelection: (s: ElementRef | null) => void;
  wallDefaults: WallDefaults;
  windowKind: OpeningKind;
  spaceDown: boolean;
  shiftDown: boolean;
  onCalibrate: (a: Point, b: Point) => void;
  onRoomEdit: (roomId: string) => void;
  /** Library item armed for placing (tool "place"). */
  placeItem?: CatalogItem | null;
  placeRotation?: number;
  onPlaced?: (id: string) => void;
  onTextPlaced?: (id: string) => void;
  /** Multi-selection (two or more elements). */
  group: ElementRef[];
  /** Select several elements at once (one ⇒ plain selection, none ⇒ clear). */
  selectMany: (refs: ElementRef[]) => void;
  /** Frame a world box (zoom window). */
  zoomTo?: (bbox: { minX: number; maxX: number; minY: number; maxY: number }) => void;
  /** Fit the whole plan (double-click with the hand tool or the middle button). */
  fit?: () => void;
}

const sameRef = (a: ElementRef, b: ElementRef) => a.kind === b.kind && a.id === b.id;

/** Four walls around the rectangle a–b (centre-lines). */
export function rectWalls(a: Point, b: Point, wd: WallDefaults): Wall[] {
  const c = [a, { x: b.x, y: a.y }, b, { x: a.x, y: b.y }].map(roundPoint);
  return c.map((p, i) => ({ id: uid("w"), start: p, end: c[(i + 1) % 4], thickness: wd.thickness, kind: wd.kind, height: null }));
}

export interface OpeningPreview {
  wall: Wall;
  opening: Opening;
}

const snapObj = (v: number) => Math.round(v / OBJECT_GRID) * OBJECT_GRID;
const snapObjPoint = (p: Point): Point => ({ x: roundMm(snapObj(p.x)), y: roundMm(snapObj(p.y)) });

/** Make a placed object from a catalogue item. */
export function newObject(item: CatalogItem, at: Point, rotation = 0): PlacedObject {
  return {
    id: uid("ob"),
    item: item.id,
    x: at.x,
    y: at.y,
    rotation,
    width: item.w,
    depth: item.d,
    height: item.h,
    elevation: item.elev ?? null,
    color: item.color ?? null,
  };
}

/** Recipe moving one or more wall endpoints to `to`, clamping openings on those walls. */
function moveEndpoints(ends: { wallId: string; end: "start" | "end" }[], to: Point): Recipe {
  return (p) => {
    const touched = new Set(ends.map((e) => e.wallId));
    const walls = p.walls.map((w) => {
      let next = w;
      for (const e of ends) if (e.wallId === w.id) next = { ...next, [e.end]: to };
      return next;
    });
    const byId = new Map(walls.map((w) => [w.id, w]));
    const openings = p.openings.map((o) => {
      if (!touched.has(o.wall_id)) return o;
      const w = byId.get(o.wall_id);
      if (!w) return o;
      const pos = roundMm(clampOpeningPosition(o.position, o.width, wallLength(w)));
      return pos === o.position ? o : { ...o, position: pos };
    });
    return { ...p, walls, openings };
  };
}

/** Topmost element under p: annotations → openings → columns → objects → walls → rooms. */
export function pick(plan: FloorPlan, view: View, p: Point, s: Point, tol: number, rooms = true): ElementRef | null {
  const an = hitAnnotation(plan.annotations ?? [], view, s);
  if (an) return { kind: "annotation", id: an.id };
  const h = hitTest(plan, p, { tolerance: tol, rooms: false });
  if (h && (h.kind === "opening" || h.kind === "column")) return h;
  const o = hitObject(plan.objects ?? [], p, tol * 0.5);
  if (o) return { kind: "object", id: o.id };
  if (h) return h;
  return rooms ? hitTest({ ...plan, walls: [], openings: [], columns: [] }, p, { tolerance: tol }) : null;
}

export function useCanvasInteractions(o: InteractionOptions) {
  const { plan, dispatch, view, setView, tool, selection, setSelection } = o;
  const [cursor, setCursor] = React.useState<Point | null>(null);
  const [snap, setSnap] = React.useState<SnapResult | null>(null);
  const [draft, setDraft] = React.useState<Point[]>([]);
  const [calib, setCalib] = React.useState<Point[]>([]);
  const [dimStart, setDimStart] = React.useState<Point | null>(null);
  const [hover, setHover] = React.useState<ElementRef | null>(null);
  const [marquee, setMarquee] = React.useState<{ a: Point; b: Point } | null>(null);
  const [rectStart, setRectStart] = React.useState<Point | null>(null);
  const altRef = React.useRef(false);
  const [panning, setPanning] = React.useState(false);
  const gesture = React.useRef<Gesture & { moved?: boolean }>({ kind: "none" });
  /** A right-drag that panned must not also act as a right-click. */
  const rightPanned = React.useRef(false);
  const lastMiddle = React.useRef(0);

  const tol = PICK_PX / view.scale;
  const snapRadius = SNAP_PX / view.scale;
  const objects = plan.objects ?? [];

  const local = (e: React.PointerEvent | React.MouseEvent): Point => {
    const rect = (e.currentTarget as Element).getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const snapFor = React.useCallback(
    (p: Point, excludeWallIds: Set<string> = new Set(), anchorOverride?: Point | null): SnapResult => {
      const anchor =
        anchorOverride !== undefined
          ? anchorOverride
          : tool === "dimension"
            ? dimStart
            : tool === "rect"
              ? null
              : draft.length > 0
                ? draft[draft.length - 1]
                : null;
      const extra = [...draft];
      for (const a of plan.annotations ?? []) if (a.kind === "dimension" && a.b) extra.push(a.a, a.b);
      for (const c of plan.columns) extra.push(c.center);
      if (rectStart) extra.push(rectStart);
      return smartSnap(p, {
        walls: plan.walls.filter((w) => !excludeWallIds.has(w.id)),
        points: extra,
        radius: snapRadius,
        anchor,
        ortho: o.shiftDown,
        free: altRef.current,
      });
    },
    [plan.walls, plan.annotations, plan.columns, draft, snapRadius, o.shiftDown, tool, dimStart, rectStart],
  );

  /** Add a wall from the last draft point to `pt` (click, or a typed length). */
  const placeWallPoint = React.useCallback(
    (pt: Point) => {
      if (draft.length === 0) {
        setDraft([pt]);
        return;
      }
      const last = draft[draft.length - 1];
      if (dist(last, pt) < 0.01) return;
      const wall: Wall = { id: uid("w"), start: last, end: pt, thickness: o.wallDefaults.thickness, kind: o.wallDefaults.kind, height: null };
      dispatch({ type: "commit", recipe: (pl) => ({ ...pl, walls: [...pl.walls, wall] }) });
      // Closing the loop on the first vertex ends the chain.
      if (draft.length >= 2 && samePoint(pt, draft[0])) setDraft([]);
      else setDraft([...draft, pt]);
    },
    [draft, dispatch, o.wallDefaults.thickness, o.wallDefaults.kind],
  );

  /** Finish a rectangle room from rectStart to `b`. */
  const placeRect = React.useCallback(
    (a: Point, b: Point) => {
      if (Math.abs(a.x - b.x) < 0.1 || Math.abs(a.y - b.y) < 0.1) return;
      const walls = rectWalls(a, b, o.wallDefaults);
      dispatch({ type: "commit", recipe: (pl) => ({ ...pl, walls: [...pl.walls, ...walls] }) });
      setRectStart(null);
      o.selectMany(walls.map((w) => ({ kind: "wall" as const, id: w.id })));
    },
    [dispatch, o],
  );

  const cancel = React.useCallback(() => {
    setDraft([]);
    setCalib([]);
    setDimStart(null);
    setRectStart(null);
    setMarquee(null);
  }, []);

  const finishWall = React.useCallback(() => setDraft([]), []);

  // ------------------------------------------------------------ opening preview

  const openingPreview: OpeningPreview | null = React.useMemo(() => {
    if (!cursor || (tool !== "door" && tool !== "window")) return null;
    const hit = nearestWall(plan.walls, cursor, tol * 2);
    if (!hit) return null;
    const kind: OpeningKind = tool === "door" ? "door" : o.windowKind;
    const width = Math.min(DEFAULT_OPENING_WIDTH[kind], Math.max(wallLength(hit.wall) - 0.05, 0.3));
    const position = roundMm(clampOpeningPosition(hit.proj.along, width, wallLength(hit.wall)));
    return {
      wall: hit.wall,
      opening: { id: "preview", wall_id: hit.wall.id, kind, tag: null, position, width, height: null, sill: null },
    };
  }, [cursor, tool, plan.walls, tol, o.windowKind]);

  // ------------------------------------------------------------ pointer handlers

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    const s = local(e);
    const p = toWorld(view, s);
    altRef.current = e.altKey;
    const capture = () => e.currentTarget.setPointerCapture(e.pointerId);
    const startPan = () => {
      gesture.current = { kind: "pan", startX: e.clientX, startY: e.clientY, tx: view.tx, ty: view.ty, button: e.button, moved: false };
      setPanning(true);
      capture();
    };
    // Middle button: drag pans, double-click fits the plan (as in AutoCAD).
    if (e.button === 1) {
      e.preventDefault();
      const now = performance.now();
      if (now - lastMiddle.current < 350) {
        lastMiddle.current = 0;
        o.fit?.();
        return;
      }
      lastMiddle.current = now;
      startPan();
      return;
    }
    // Right-drag pans; a right-click without moving still works as before (finish wall…).
    if (e.button === 2) {
      rightPanned.current = false;
      startPan();
      return;
    }
    if (e.button === 0 && (o.spaceDown || tool === "pan")) {
      e.preventDefault();
      startPan();
      return;
    }
    if (e.button !== 0) return;
    if (tool === "zoom") {
      gesture.current = { kind: "zoom-box", start: s, out: e.altKey, moved: false };
      capture();
      return;
    }

    switch (tool) {
      case "select": {
        // Handles of the selected element take priority.
        if (selection?.kind === "wall") {
          const w = plan.walls.find((x) => x.id === selection.id);
          if (w) {
            for (const end of ["start", "end"] as const) {
              const hs = toScreen(view, w[end]);
              if (Math.hypot(hs.x - s.x, hs.y - s.y) <= HANDLE_PX) {
                const pt = w[end];
                const joined = plan.walls.flatMap((x) =>
                  x.id === w.id
                    ? []
                    : (["start", "end"] as const).filter((k) => samePoint(x[k], pt)).map((k) => ({ wallId: x.id, end: k })),
                );
                gesture.current = { kind: "drag-endpoint", wallId: w.id, end, joined, moved: false };
                capture();
                return;
              }
            }
          }
        }
        if (selection?.kind === "object") {
          const ob = objects.find((x) => x.id === selection.id);
          if (ob) {
            const h = objectHandles(view, ob);
            if (Math.hypot(h.rotate.x - s.x, h.rotate.y - s.y) <= HANDLE_PX + 2) {
              gesture.current = { kind: "rotate-object", objectId: ob.id, moved: false };
              capture();
              return;
            }
            const corner = h.corners.find((c) => Math.hypot(c.p.x - s.x, c.p.y - s.y) <= HANDLE_PX);
            if (corner) {
              gesture.current = { kind: "resize-object", objectId: ob.id, sx: corner.sx, sy: corner.sy, moved: false };
              capture();
              return;
            }
          }
        }
        const hit = pick(plan, view, p, s, tol);
        // Shift+click adds to / removes from the selection.
        if (e.shiftKey && hit) {
          const cur = o.group.length ? o.group : selection ? [selection] : [];
          o.selectMany(cur.some((x) => sameRef(x, hit)) ? cur.filter((x) => !sameRef(x, hit)) : [...cur, hit]);
          return;
        }
        // Dragging any member of a multi-selection moves the whole group.
        if (hit && o.group.length > 1 && o.group.some((x) => sameRef(x, hit))) {
          gesture.current = { kind: "drag-group", start: p, base: plan, refs: o.group, moved: false };
          capture();
          return;
        }
        if (!hit) {
          gesture.current = { kind: "marquee", start: s, additive: e.shiftKey, moved: false };
          setMarquee({ a: s, b: s });
          capture();
          return;
        }
        setSelection(hit);
        if (hit?.kind === "opening") {
          gesture.current = { kind: "drag-opening", openingId: hit.id, moved: false };
          capture();
        } else if (hit?.kind === "column") {
          const c = plan.columns.find((x) => x.id === hit.id);
          if (c) {
            gesture.current = { kind: "drag-column", columnId: c.id, offset: sub(p, c.center), moved: false };
            capture();
          }
        } else if (hit?.kind === "object") {
          const ob = objects.find((x) => x.id === hit.id);
          if (ob) {
            gesture.current = { kind: "drag-object", objectId: ob.id, offset: { x: p.x - ob.x, y: p.y - ob.y }, moved: false };
            capture();
          }
        } else if (hit?.kind === "annotation") {
          const an = (plan.annotations ?? []).find((x) => x.id === hit.id);
          if (an) {
            gesture.current = { kind: "drag-annotation", annotationId: an.id, start: p, a: an.a, b: an.b ?? null, moved: false };
            capture();
          }
        }
        return;
      }
      case "wall": {
        placeWallPoint(snapFor(p).point);
        return;
      }
      case "rect": {
        const pt = snapFor(p).point;
        if (!rectStart) setRectStart(pt);
        else placeRect(rectStart, pt);
        return;
      }
      case "door":
      case "window": {
        if (!openingPreview) return;
        const kind = openingPreview.opening.kind;
        const opening: Opening = {
          ...openingPreview.opening,
          id: uid("o"),
          tag: nextTag(plan.openings, OPENING_TAG_PREFIX[kind]),
        };
        dispatch({ type: "commit", recipe: (pl) => ({ ...pl, openings: [...pl.openings, opening] }) });
        setSelection({ kind: "opening", id: opening.id });
        return;
      }
      case "column": {
        const pt = snapFor(p).point;
        const col: Column = { id: uid("c"), center: pt, width: 0.23, depth: 0.45 };
        dispatch({ type: "commit", recipe: (pl) => ({ ...pl, columns: [...pl.columns, col] }) });
        setSelection({ kind: "column", id: col.id });
        return;
      }
      case "room": {
        const hit = hitTest({ ...plan, walls: [], openings: [], columns: [] }, p, { tolerance: tol });
        if (hit?.kind === "room") {
          setSelection(hit);
          o.onRoomEdit(hit.id);
        }
        return;
      }
      case "place": {
        const item = o.placeItem;
        if (!item) return;
        const ob = newObject(item, snapObjPoint(p), o.placeRotation ?? 0);
        dispatch({ type: "commit", recipe: recipes.addObject(ob) });
        setSelection({ kind: "object", id: ob.id });
        o.onPlaced?.(ob.id);
        return;
      }
      case "dimension": {
        const pt = snapFor(p).point;
        if (!dimStart) {
          setDimStart(pt);
          return;
        }
        if (dist(dimStart, pt) < 0.02) return;
        const an: Annotation = { id: uid("an"), kind: "dimension", a: dimStart, b: pt, offset: 0 };
        dispatch({ type: "commit", recipe: recipes.addAnnotation(an) });
        setDimStart(null);
        return;
      }
      case "text": {
        const an: Annotation = { id: uid("an"), kind: "text", a: roundPoint(p), text: "Note", size: 0.3 };
        dispatch({ type: "commit", recipe: recipes.addAnnotation(an) });
        setSelection({ kind: "annotation", id: an.id });
        o.onTextPlaced?.(an.id);
        return;
      }
      case "calibrate": {
        const next = [...calib, roundPoint(p)];
        if (next.length >= 2) {
          setCalib([]);
          o.onCalibrate(next[0], next[1]);
        } else {
          setCalib(next);
        }
        return;
      }
    }
  };

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const s = local(e);
    const p = toWorld(view, s);
    const g = gesture.current;

    if (g.kind === "pan") {
      const dx = e.clientX - g.startX;
      const dy = e.clientY - g.startY;
      if (!g.moved && Math.hypot(dx, dy) > 3) {
        g.moved = true;
        if (g.button === 2) rightPanned.current = true;
      }
      setView((v) => ({ ...v, tx: g.tx + dx, ty: g.ty + dy }));
      return;
    }
    if (g.kind === "zoom-box") {
      if (!g.moved && Math.hypot(s.x - g.start.x, s.y - g.start.y) > 4) g.moved = true;
      if (g.moved) setMarquee({ a: g.start, b: s });
      return;
    }
    const beginDrag = () => {
      if (!g.moved) {
        dispatch({ type: "checkpoint" });
        g.moved = true;
      }
    };
    altRef.current = e.altKey;
    if (g.kind === "marquee") {
      if (!g.moved && Math.hypot(s.x - g.start.x, s.y - g.start.y) > 3) g.moved = true;
      setMarquee({ a: g.start, b: s });
      return;
    }
    if (g.kind === "drag-group") {
      const raw = sub(p, g.start);
      const d = e.altKey ? roundPoint(raw) : { x: roundMm(snapObj(raw.x)), y: roundMm(snapObj(raw.y)) };
      beginDrag();
      dispatch({ type: "preview", recipe: () => translateGroup(g.base, g.refs, d) });
      setCursor(p);
      return;
    }
    if (g.kind === "drag-endpoint") {
      const exclude = new Set([g.wallId, ...g.joined.map((j) => j.wallId)]);
      const w = plan.walls.find((x) => x.id === g.wallId);
      const r = snapFor(p, exclude, w ? w[g.end === "start" ? "end" : "start"] : null);
      setCursor(r.point);
      setSnap(r);
      beginDrag();
      dispatch({ type: "preview", recipe: moveEndpoints([{ wallId: g.wallId, end: g.end }, ...g.joined], r.point) });
      return;
    }
    if (g.kind === "drag-opening") {
      beginDrag();
      dispatch({
        type: "preview",
        recipe: (pl) => {
          const op = pl.openings.find((x) => x.id === g.openingId);
          const w = op && pl.walls.find((x) => x.id === op.wall_id);
          if (!op || !w) return pl;
          const along = projectOnSegment(p, w.start, w.end).along;
          const position = roundMm(clampOpeningPosition(Math.round(along / 0.05) * 0.05, op.width, wallLength(w)));
          if (position === op.position) return pl;
          return { ...pl, openings: pl.openings.map((x) => (x.id === op.id ? { ...x, position } : x)) };
        },
      });
      setCursor(p);
      return;
    }
    if (g.kind === "drag-column") {
      const r = snapFor(sub(p, g.offset));
      beginDrag();
      dispatch({
        type: "preview",
        recipe: (pl) => ({
          ...pl,
          columns: pl.columns.map((c) => (c.id === g.columnId ? { ...c, center: r.point } : c)),
        }),
      });
      setCursor(p);
      return;
    }
    if (g.kind === "drag-object") {
      const at = e.altKey ? roundPoint(sub(p, g.offset)) : snapObjPoint(sub(p, g.offset));
      beginDrag();
      dispatch({ type: "preview", recipe: recipes.patchObject(g.objectId, at) });
      setCursor(p);
      return;
    }
    if (g.kind === "rotate-object") {
      const ob = objects.find((x) => x.id === g.objectId);
      if (ob) {
        // knob sits on local +Y: angle of (p − centre) minus 90°
        let deg = (Math.atan2(p.y - ob.y, p.x - ob.x) * 180) / Math.PI - 90;
        if (!o.shiftDown) deg = Math.round(deg / 15) * 15;
        deg = ((Math.round(deg * 10) / 10) % 360 + 360) % 360;
        beginDrag();
        dispatch({ type: "preview", recipe: recipes.patchObject(ob.id, { rotation: deg }) });
      }
      setCursor(p);
      return;
    }
    if (g.kind === "resize-object") {
      const ob = objects.find((x) => x.id === g.objectId);
      if (ob) {
        const it = catalogItem(ob.item);
        const stretch = it?.stretch;
        const l = toLocal(ob, p);
        const opp = { x: (-g.sx * ob.width) / 2, y: (-g.sy * ob.depth) / 2 };
        let width = roundMm(Math.max(0.1, snapObj(Math.abs(l.x - opp.x))));
        let depth = stretch ? ob.depth : roundMm(Math.max(0.1, snapObj(Math.abs(l.y - opp.y))));
        let height = ob.height ?? it?.h;
        // Shift: keep proportions (height follows too)
        if (o.shiftDown && !stretch) {
          const k = Math.max(width / ob.width, depth / ob.depth);
          width = roundMm(ob.width * k);
          depth = roundMm(ob.depth * k);
          if (height != null) height = roundMm(height * k);
        }
        if (it) {
          const c = clampSize(it, width, depth, height ?? undefined);
          width = c.w;
          depth = c.d;
          height = c.h ?? height;
        }
        // new centre in local coords, then back to world
        const cx = opp.x + (g.sx * width) / 2;
        const cy = stretch ? 0 : opp.y + (g.sy * depth) / 2;
        const a = (ob.rotation * Math.PI) / 180;
        const x = roundMm(ob.x + cx * Math.cos(a) - cy * Math.sin(a));
        const y = roundMm(ob.y + cx * Math.sin(a) + cy * Math.cos(a));
        beginDrag();
        dispatch({ type: "preview", recipe: recipes.patchObject(ob.id, { width, depth, x, y, ...(height != null ? { height } : {}) }) });
      }
      setCursor(p);
      return;
    }
    if (g.kind === "drag-annotation") {
      const d = { x: snapObj(p.x - g.start.x), y: snapObj(p.y - g.start.y) };
      beginDrag();
      dispatch({
        type: "preview",
        recipe: recipes.patchAnnotation(g.annotationId, {
          a: roundPoint({ x: g.a.x + d.x, y: g.a.y + d.y }),
          b: g.b ? roundPoint({ x: g.b.x + d.x, y: g.b.y + d.y }) : g.b,
        }),
      });
      setCursor(p);
      return;
    }

    if (tool === "wall" || tool === "rect" || tool === "column" || tool === "dimension") {
      const r = snapFor(p);
      setCursor(r.point);
      setSnap(r);
    } else if (tool === "place") {
      setCursor(snapObjPoint(p));
      setSnap(null);
    } else {
      setCursor(p);
      setSnap(null);
    }
    if (tool === "select" || tool === "room") {
      const h = tool === "room" ? hitTest({ ...plan, walls: [], openings: [], columns: [] }, p, { tolerance: tol }) : pick(plan, view, p, s, tol);
      setHover((prev) => (prev?.id === h?.id && prev?.kind === h?.kind ? prev : h));
    } else if (hover) {
      setHover(null);
    }
  };

  const endGesture = (e: React.PointerEvent<SVGSVGElement>) => {
    const g = gesture.current;
    if (g.kind === "zoom-box") {
      const s = local(e);
      setMarquee(null);
      if (g.moved && Math.abs(s.x - g.start.x) > 8 && Math.abs(s.y - g.start.y) > 8) {
        const a = toWorld(view, g.start);
        const b = toWorld(view, s);
        o.zoomTo?.({ minX: Math.min(a.x, b.x), maxX: Math.max(a.x, b.x), minY: Math.min(a.y, b.y), maxY: Math.max(a.y, b.y) });
      } else {
        // click: zoom in 2× about the point (Alt: out)
        setView((v) => zoomAt(v, g.out || e.altKey ? 0.5 : 2, s));
      }
    }
    if (g.kind === "marquee") {
      const s = local(e);
      setMarquee(null);
      if (!g.moved) {
        if (!g.additive) o.selectMany([]);
      } else {
        const a = toWorld(view, g.start);
        const b = toWorld(view, s);
        const rect = { minX: Math.min(a.x, b.x), maxX: Math.max(a.x, b.x), minY: Math.min(a.y, b.y), maxY: Math.max(a.y, b.y) };
        // Left → right: fully inside. Right → left: touching.
        const found = refsInRect(plan, rect, s.x >= g.start.x ? "window" : "crossing");
        const base = g.additive ? (o.group.length ? o.group : selection ? [selection] : []) : [];
        const merged = [...base, ...found.filter((f) => !base.some((x) => sameRef(x, f)))];
        o.selectMany(merged);
      }
    }
    if (g.kind === "drag-endpoint" || g.kind === "drag-group") setSnap(null);
    if (gesture.current.kind !== "none") {
      gesture.current = { kind: "none" };
      setPanning(false);
      if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const onPointerLeave = () => {
    if (gesture.current.kind === "none") {
      setCursor(null);
      setHover(null);
    }
  };

  const onDoubleClick = () => {
    if (tool === "wall") finishWall();
    if (tool === "pan") o.fit?.();
  };

  const onContextMenu = (e: React.MouseEvent) => {
    // the browser menu is never useful on the drawing; a right-drag that panned is not a click
    e.preventDefault();
    if (rightPanned.current) {
      rightPanned.current = false;
      return;
    }
    if (tool === "wall" && draft.length > 0) {
      e.preventDefault();
      finishWall();
    } else if (tool === "dimension" && dimStart) {
      e.preventDefault();
      setDimStart(null);
    }
  };

  return {
    cursor,
    snap,
    draft,
    calib,
    dimStart,
    rectStart,
    marquee,
    placeWallPoint,
    placeRect,
    hover,
    panning,
    openingPreview,
    cancel,
    /** True while a pointer gesture (drag, resize…) is in progress. */
    busy: () => gesture.current.kind !== "none",
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: endGesture,
      onPointerCancel: endGesture,
      onPointerLeave,
      onDoubleClick,
      onContextMenu,
    },
  };
}
