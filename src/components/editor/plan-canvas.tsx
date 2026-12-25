"use client";
import * as React from "react";
import type { FloorPlan, Point, Underlay } from "@/lib/types";
import { add, dist, perp, scale, sub, normalize, type ElementRef } from "@/lib/geometry";
import { cn } from "@/lib/utils";
import {
  ColumnsWorld,
  GridLayer,
  OpeningSymbol,
  OpeningsWorld,
  RoomLabels,
  RoomsWorld,
  UnderlayLayer,
  WallHighlight,
  WallsWorld,
} from "./layers";
import type { OpeningPreview } from "./use-canvas-interactions";
import type { CatalogItem } from "@/lib/design/catalog";
import { AnnotationsLayer, DimensionSvg, ObjectGhost, ObjectHandles, ObjectsWorld } from "./design-layers";
import type { ToolId, WallDefaults } from "./tools";
import { toScreen, type View } from "./use-viewport";
import type { SnapResult } from "@/lib/geometry";
import type { LengthUnit } from "@/lib/design/units";
import { DraftInfo, GroupHighlight, MarqueeBox, ObjectDims, RectPreview, SnapGuides, WallLengths } from "./smart-overlays";

export interface CanvasProps {
  plan: FloorPlan;
  view: View;
  size: { width: number; height: number };
  tool: ToolId;
  selection: ElementRef | null;
  hover: ElementRef | null;
  cursor: Point | null;
  snap: SnapResult | null;
  draft: Point[];
  calib: Point[];
  wallDefaults: WallDefaults;
  openingPreview: OpeningPreview | null;
  underlay: { data: Underlay; url: string; natural: { width: number; height: number } } | null;
  panning: boolean;
  spaceDown: boolean;
  handlers: React.SVGProps<SVGSVGElement>;
  dimStart?: Point | null;
  placeItem?: CatalogItem | null;
  placeRotation?: number;
  group?: ElementRef[];
  marquee?: { a: Point; b: Point } | null;
  rectStart?: Point | null;
  /** Length being typed while drawing. */
  typed?: string;
  unit?: LengthUnit;
  showLengths?: boolean;
}

function cursorFor(tool: ToolId, panning: boolean, space: boolean): string {
  if (panning) return "cursor-grabbing";
  if (space) return "cursor-grab";
  if (tool === "pan") return "cursor-grab";
  if (tool === "zoom") return "cursor-zoom-in";
  if (tool === "select") return "cursor-default";
  if (tool === "room") return "cursor-pointer";
  if (tool === "text") return "cursor-text";
  if (tool === "place") return "cursor-copy";
  return "cursor-crosshair";
}

export function PlanCanvas(props: CanvasProps) {
  const { plan, view, size, selection, hover } = props;
  const sel = (k: ElementRef["kind"]) => (selection?.kind === k ? selection.id : undefined);
  const hov = (k: ElementRef["kind"]) => (hover?.kind === k ? hover.id : undefined);
  const matrix = `matrix(${view.scale} 0 0 ${-view.scale} ${view.tx} ${view.ty})`;
  const selectedWall = selection?.kind === "wall" ? plan.walls.find((w) => w.id === selection.id) : undefined;
  const hoverWall = hover?.kind === "wall" && hover.id !== selection?.id ? plan.walls.find((w) => w.id === hover.id) : undefined;
  const objects = plan.objects ?? [];
  const selectedObject = selection?.kind === "object" ? objects.find((o) => o.id === selection.id) : undefined;

  return (
    <svg
      width={size.width}
      height={size.height}
      className={cn("absolute inset-0 touch-none select-none", cursorFor(props.tool, props.panning, props.spaceDown))}
      role="application"
      aria-label={`Plan canvas for ${plan.name}`}
      {...props.handlers}
    >
      <rect width={size.width} height={size.height} fill="var(--plan-bg)" />
      <GridLayer view={view} width={size.width} height={size.height} />
      {props.underlay && (
        <UnderlayLayer view={view} underlay={props.underlay.data} url={props.underlay.url} natural={props.underlay.natural} />
      )}

      <g transform={matrix}>
        <RoomsWorld rooms={plan.rooms} selectedId={sel("room")} hoverId={hov("room")} />
        {objects.length > 0 && <ObjectsWorld objects={objects} selectedId={sel("object")} hoverId={hov("object")} />}
        <WallsWorld walls={plan.walls} openings={plan.openings} />
        {hoverWall && <WallHighlight wall={hoverWall} tone="hover" />}
        {selectedWall && <WallHighlight wall={selectedWall} tone="selected" />}
        <ColumnsWorld columns={plan.columns} selectedId={sel("column")} hoverId={hov("column")} />
        <OpeningsWorld plan={plan} selectedId={sel("opening")} hoverId={hov("opening")} />
        {props.openingPreview && (
          <g opacity={0.8}>
            <OpeningSymbol wall={props.openingPreview.wall} opening={props.openingPreview.opening} highlight="hover" />
          </g>
        )}
        {props.tool === "place" && props.placeItem && props.cursor && <ObjectGhost item={props.placeItem} at={props.cursor} rotation={props.placeRotation ?? 0} />}
        <DraftWall draft={props.draft} cursor={props.tool === "wall" ? props.cursor : null} thickness={props.wallDefaults.thickness} />
      </g>

      <RoomLabels rooms={plan.rooms} view={view} />
      {props.showLengths && <WallLengths walls={plan.walls} view={view} unit={props.unit ?? "m"} />}
      {props.group && props.group.length > 1 && <GroupHighlight plan={plan} view={view} refs={props.group} />}
      {(plan.annotations?.length ?? 0) > 0 && <AnnotationsLayer annotations={plan.annotations ?? []} view={view} selectedId={sel("annotation")} hoverId={hov("annotation")} />}
      {props.tool === "dimension" && props.dimStart && props.cursor && <DimensionSvg view={view} a={props.dimStart} b={props.cursor} color="var(--primary)" />}
      {selectedObject && <ObjectHandles view={view} obj={selectedObject} />}
      {selectedObject && <ObjectDims view={view} obj={selectedObject} unit={props.unit ?? "m"} />}
      {selectedWall && <WallHandles view={view} a={selectedWall.start} b={selectedWall.end} />}
      {props.tool === "wall" && <DraftLabel view={view} draft={props.draft} cursor={props.cursor} />}
      {props.tool === "wall" && props.draft.length > 0 && props.cursor && (
        <DraftInfo view={view} from={props.draft[props.draft.length - 1]} to={props.cursor} typed={props.typed ?? ""} unit={props.unit ?? "m"} />
      )}
      {props.tool === "rect" && props.rectStart && props.cursor && (
        <RectPreview view={view} a={props.rectStart} b={props.cursor} thickness={props.wallDefaults.thickness} typed={props.typed ?? ""} unit={props.unit ?? "m"} />
      )}
      {props.tool === "rect" && !props.rectStart && props.cursor && <DimCross view={view} p={props.cursor} />}
      {props.tool === "dimension" && !props.dimStart && props.cursor && <DimCross view={view} p={props.cursor} />}
      <SnapGuides view={view} snap={props.snap} cursor={props.cursor} />
      {props.marquee && <MarqueeBox a={props.marquee.a} b={props.marquee.b} />}
      {props.tool === "calibrate" && <CalibrateOverlay view={view} points={props.calib} cursor={props.cursor} />}
    </svg>
  );
}

function DraftWall({ draft, cursor, thickness }: { draft: Point[]; cursor: Point | null; thickness: number }) {
  if (draft.length === 0 || !cursor) return null;
  const a = draft[draft.length - 1];
  if (dist(a, cursor) < 1e-6) return null;
  const n = scale(perp(normalize(sub(cursor, a))), thickness / 2);
  const poly = [add(a, n), add(cursor, n), sub(cursor, n), sub(a, n)];
  return (
    <g>
      <polygon
        points={poly.map((p) => `${p.x},${p.y}`).join(" ")}
        fill="color-mix(in oklch, var(--primary) 35%, transparent)"
        stroke="var(--primary)"
        strokeWidth={1}
        vectorEffect="non-scaling-stroke"
      />
    </g>
  );
}

function DraftLabel({ view, draft, cursor }: { view: View; draft: Point[]; cursor: Point | null }) {
  if (!cursor) return null;
  const c = toScreen(view, cursor);
  const cross = (
    <g stroke="var(--primary)" strokeWidth={1}>
      <line x1={c.x - 6} x2={c.x + 6} y1={c.y} y2={c.y} />
      <line x1={c.x} x2={c.x} y1={c.y - 6} y2={c.y + 6} />
    </g>
  );
  if (draft.length === 0) return cross;
  return (
    <g className="pointer-events-none">
      {draft.map((p, i) => {
        const s = toScreen(view, p);
        return <circle key={i} cx={s.x} cy={s.y} r={3} fill="var(--primary)" />;
      })}
      {cross}
    </g>
  );
}

function WallHandles({ view, a, b }: { view: View; a: Point; b: Point }) {
  return (
    <g>
      {[a, b].map((p, i) => {
        const s = toScreen(view, p);
        return <rect key={i} x={s.x - 5} y={s.y - 5} width={10} height={10} rx={2} fill="var(--card)" stroke="var(--primary)" strokeWidth={2} className="cursor-move" />;
      })}
    </g>
  );
}

function CalibrateOverlay({ view, points, cursor }: { view: View; points: Point[]; cursor: Point | null }) {
  const all = cursor && points.length === 1 ? [...points, cursor] : points;
  const s = all.map((p) => toScreen(view, p));
  return (
    <g className="pointer-events-none" stroke="var(--warning)" fill="var(--warning)">
      {s.length === 2 && <line x1={s[0].x} y1={s[0].y} x2={s[1].x} y2={s[1].y} strokeWidth={2} strokeDasharray="6 4" />}
      {s.map((p, i) => (
        <circle key={i} cx={p.x} cy={p.y} r={4} />
      ))}
    </g>
  );
}

function DimCross({ view, p }: { view: View; p: Point }) {
  const c = toScreen(view, p);
  return (
    <g stroke="var(--primary)" strokeWidth={1} className="pointer-events-none">
      <line x1={c.x - 6} x2={c.x + 6} y1={c.y} y2={c.y} />
      <line x1={c.x} x2={c.x} y1={c.y - 6} y2={c.y + 6} />
    </g>
  );
}
