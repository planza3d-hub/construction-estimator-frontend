"use client";
// Editable framing plan for the structural review: the engineer adds, drags,
// resizes, rotates and deletes columns (pillars) directly on the plan, or
// changes the count with +/−. Footings, beams and the BOQ follow the edit
// (the structural model is recomputed from the edited columns).
import * as React from "react";
import { Copy, Minus, MousePointer2, Plus, RotateCw, Sparkles, Trash2, Undo2 } from "lucide-react";
import type { BeamSpan, Column, FloorFrame, FloorPlan, Footing, Point, Wall } from "@/lib/types";
import { cn, uid } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/tooltip";
import { NumberInput } from "@/components/wizard/number-input";

export type ColumnTool = "select" | "add";

/** Closest column spacing the editor allows (centre to centre). */
export const MIN_COLUMN_GAP = 0.6;

// ---------------------------------------------------------------- geometry helpers

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const isHorizontal = (w: Wall) => Math.abs(w.end.x - w.start.x) >= Math.abs(w.end.y - w.start.y);

/** Snap a point to a wall end / junction, else onto the nearest wall centre line. */
export function snapToWalls(plan: FloorPlan, p: Point): { point: Point; horizontal: boolean | null } {
  const walls = plan.walls;
  let best: { d: number; point: Point; horizontal: boolean } | null = null;
  for (const w of walls) {
    for (const e of [w.start, w.end]) {
      const d = dist(e, p);
      if (d < 0.4 && (!best || d < best.d - 0.2)) best = { d: d - 0.2, point: e, horizontal: isHorizontal(w) };
    }
  }
  if (best) return { point: round(best.point), horizontal: best.horizontal };
  for (const w of walls) {
    const dx = w.end.x - w.start.x;
    const dy = w.end.y - w.start.y;
    const len2 = dx * dx + dy * dy;
    if (len2 < 1e-6) continue;
    const t = Math.max(0, Math.min(1, ((p.x - w.start.x) * dx + (p.y - w.start.y) * dy) / len2));
    const q = { x: w.start.x + t * dx, y: w.start.y + t * dy };
    const d = dist(q, p);
    if (d < 0.6 && (!best || d < best.d)) best = { d, point: q, horizontal: isHorizontal(w) };
  }
  return best ? { point: round(best.point), horizontal: best.horizontal } : { point: round(p), horizontal: null };
}

function round(p: Point): Point {
  return { x: Math.round(p.x * 200) / 200, y: Math.round(p.y * 200) / 200 };
}

/** A column sitting on a wall end (corner, T or wall end) – the frame needs it. */
function atWallEnd(plan: FloorPlan, c: Point) {
  return plan.walls.some((w) => w.kind !== "partition" && (dist(w.start, c) < 0.2 || dist(w.end, c) < 0.2));
}

/** One more column: midpoint of the longest beam span that has room for it. */
export function columnToAdd(beams: BeamSpan[], cols: Column[]): { point: Point; horizontal: boolean } | null {
  const spans = [...beams].sort((a, b) => b.length - a.length);
  for (const b of spans) {
    const mid = { x: (b.a.x + b.b.x) / 2, y: (b.a.y + b.b.y) / 2 };
    if (b.length < 2 * MIN_COLUMN_GAP) break;
    if (cols.every((c) => dist(c.center, mid) >= MIN_COLUMN_GAP)) return { point: round(mid), horizontal: Math.abs(b.b.x - b.a.x) >= Math.abs(b.b.y - b.a.y) };
  }
  return null;
}

/** One fewer column: the most redundant one that is not on a wall end. */
export function columnToRemove(plan: FloorPlan, cols: Column[]): string | null {
  const free = cols.filter((c) => !atWallEnd(plan, c.center));
  if (free.length === 0) return null;
  let best: { id: string; d: number } | null = null;
  for (const c of free) {
    const d = Math.min(...cols.filter((o) => o.id !== c.id).map((o) => dist(o.center, c.center)), Infinity);
    if (!best || d < best.d) best = { id: c.id, d };
  }
  return best?.id ?? null;
}

/** New column on the given wall direction, long side along the wall. */
export function newColumn(point: Point, horizontal: boolean | null, w: number, d: number): Column {
  const long = Math.max(w, d);
  const short = Math.min(w, d);
  const h = horizontal ?? true;
  return { id: uid("c"), center: point, width: h ? long : short, depth: h ? short : long };
}

// ---------------------------------------------------------------- the plan

export interface FramingEdit {
  /** Columns being edited (null = the model's own columns are shown). */
  columns: Column[] | null;
  selected: string | null;
  tool: ColumnTool;
  defaultSize: { width: number; depth: number };
  onSelect: (id: string | null) => void;
  onAdd: (c: Column) => void;
  /** Before a drag: remember the state for undo. */
  onDragStart: (id: string) => void;
  onMove: (id: string, p: Point) => void;
}

export function EditableFramingPlan({
  plan,
  frame,
  footings,
  edit,
  className,
}: {
  plan: FloorPlan | undefined;
  frame: FloorFrame | undefined;
  footings: Footing[];
  edit?: FramingEdit;
  className?: string;
}) {
  const svg = React.useRef<SVGSVGElement>(null);
  const [drag, setDrag] = React.useState<string | null>(null);
  const [hover, setHover] = React.useState<{ point: Point; horizontal: boolean | null } | null>(null);

  const cols: (Column & { auto?: boolean })[] = edit?.columns?.length ? edit.columns : (frame?.columns ?? []);
  const colById = new Map(cols.map((c) => [c.id, c]));

  // the view box: walls + footings, stable while dragging
  const pts = [
    ...(plan?.walls.flatMap((w) => [w.start, w.end]) ?? []),
    ...footings.flatMap((f) => [
      { x: f.center.x - f.length / 2, y: f.center.y - f.breadth / 2 },
      { x: f.center.x + f.length / 2, y: f.center.y + f.breadth / 2 },
    ]),
  ];
  if (!plan || pts.length === 0) {
    return <div className={cn("flex items-center justify-center rounded-xl border bg-muted/30 text-xs text-muted-foreground", className)}>Draw walls to see the framing plan</div>;
  }
  const pad = 1.2;
  const x0 = Math.min(...pts.map((p) => p.x)) - pad;
  const x1 = Math.max(...pts.map((p) => p.x)) + pad;
  const y0 = Math.min(...pts.map((p) => p.y)) - pad;
  const y1 = Math.max(...pts.map((p) => p.y)) + pad;
  const w = x1 - x0;
  const h = y1 - y0;
  const Y = (y: number) => y0 + y1 - y; // plan y up → svg y down, inside [y0, y1]
  const fs = Math.max(w, h) / 55;

  const toPlan = (e: React.PointerEvent): Point | null => {
    const el = svg.current;
    const m = el?.getScreenCTM();
    if (!el || !m) return null;
    const q = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    return { x: q.x, y: y0 + y1 - q.y };
  };

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!edit || e.button !== 0) return;
    const p = toPlan(e);
    if (!p) return;
    if (edit.tool === "add") {
      const s = snapToWalls(plan, p);
      edit.onAdd(newColumn(s.point, s.horizontal, edit.defaultSize.width, edit.defaultSize.depth));
    } else edit.onSelect(null);
  };
  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!edit) return;
    const p = toPlan(e);
    if (!p) return;
    if (drag) edit.onMove(drag, snapToWalls(plan, p).point);
    else if (edit.tool === "add") setHover(snapToWalls(plan, p));
  };
  const endDrag = () => setDrag(null);

  const ghost =
    edit?.tool === "add" && hover ? newColumn(hover.point, hover.horizontal, edit.defaultSize.width, edit.defaultSize.depth) : null;
  const ghostClash = ghost ? cols.some((c) => dist(c.center, ghost.center) < MIN_COLUMN_GAP) : false;

  return (
    <svg
      ref={svg}
      viewBox={`${x0} ${y0} ${w} ${h}`}
      className={cn("w-full touch-none select-none rounded-xl border bg-card", edit?.tool === "add" ? "cursor-crosshair" : "cursor-default", className)}
      role="img"
      aria-label={`Framing plan of ${plan.name}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onPointerLeave={() => setHover(null)}
    >
      {/* light 1 m grid */}
      <defs>
        <pattern id="fp-grid" width={1} height={1} patternUnits="userSpaceOnUse" x={Math.floor(x0)} y={Math.floor(y0)}>
          <path d="M 1 0 L 0 0 0 1" fill="none" stroke="currentColor" strokeWidth={fs * 0.03} className="text-border" />
        </pattern>
      </defs>
      <rect x={x0} y={y0} width={w} height={h} fill="url(#fp-grid)" opacity={0.6} />
      {/* walls */}
      {plan.walls.map((wl) => (
        <line key={wl.id} x1={wl.start.x} y1={Y(wl.start.y)} x2={wl.end.x} y2={Y(wl.end.y)} stroke={wl.kind === "partition" ? "#cbd5e1" : "#94a3b8"} strokeWidth={wl.thickness} strokeLinecap="square" opacity={0.55} />
      ))}
      {/* footings follow their column while it is dragged */}
      {footings.map((f) => {
        const c = colById.get(f.column_id);
        if (edit?.columns?.length && !c) return null;
        const cx = c?.center.x ?? f.center.x;
        const cy = c?.center.y ?? f.center.y;
        return (
          <g key={f.column_id} pointerEvents="none">
            <rect x={cx - f.length / 2} y={Y(cy) - f.breadth / 2} width={f.length} height={f.breadth} fill="#f59e0b" fillOpacity={0.12} stroke="#d97706" strokeWidth={fs * 0.12} strokeDasharray={`${fs * 0.5} ${fs * 0.3}`} />
            <text x={cx + f.length / 2 - fs * 0.2} y={Y(cy) + f.breadth / 2 - fs * 0.25} fontSize={fs * 0.9} textAnchor="end" fill="#b45309" fontWeight={600}>
              {f.mark}
            </text>
          </g>
        );
      })}
      {/* beams */}
      {frame?.beams.map((b, i) => (
        <line key={i} x1={b.a.x} y1={Y(b.a.y)} x2={b.b.x} y2={Y(b.b.y)} stroke="#6366f1" strokeWidth={fs * 0.18} opacity={0.7} pointerEvents="none" />
      ))}
      {/* columns */}
      {cols.map((c) => {
        const sel = edit?.selected === c.id;
        const auto = "auto" in c && c.auto && !edit?.columns?.length;
        return (
          <g key={c.id}>
            {sel && (
              <rect
                x={c.center.x - c.width / 2 - fs * 0.35}
                y={Y(c.center.y) - c.depth / 2 - fs * 0.35}
                width={c.width + fs * 0.7}
                height={c.depth + fs * 0.7}
                fill="none"
                stroke="#f97316"
                strokeWidth={fs * 0.14}
                rx={fs * 0.15}
                pointerEvents="none"
              />
            )}
            <rect
              x={c.center.x - c.width / 2}
              y={Y(c.center.y) - c.depth / 2}
              width={c.width}
              height={c.depth}
              fill={sel ? "#ea580c" : auto ? "#4f46e5" : "#0f172a"}
              stroke="#fff"
              strokeWidth={fs * 0.08}
              className={edit ? "cursor-move" : undefined}
              onPointerDown={
                edit
                  ? (e) => {
                      if (e.button !== 0 || edit.tool === "add") return;
                      e.stopPropagation();
                      edit.onSelect(c.id);
                      edit.onDragStart(c.id);
                      svg.current?.setPointerCapture(e.pointerId);
                      setDrag(c.id);
                    }
                  : undefined
              }
            >
              <title>{`${auto ? "Auto" : "Column"} ${Math.round(c.width * 1000)}×${Math.round(c.depth * 1000)} mm${edit ? " – drag to move" : ""}`}</title>
            </rect>
            {/* a generous invisible hit area – columns are tiny at plan scale */}
            {edit && edit.tool === "select" && (
              <rect
                x={c.center.x - Math.max(c.width, fs * 1.4) / 2}
                y={Y(c.center.y) - Math.max(c.depth, fs * 1.4) / 2}
                width={Math.max(c.width, fs * 1.4)}
                height={Math.max(c.depth, fs * 1.4)}
                fill="transparent"
                className="cursor-move"
                onPointerDown={(e) => {
                  if (e.button !== 0) return;
                  e.stopPropagation();
                  edit.onSelect(c.id);
                  edit.onDragStart(c.id);
                  svg.current?.setPointerCapture(e.pointerId);
                  setDrag(c.id);
                }}
              />
            )}
          </g>
        );
      })}
      {/* add-tool preview */}
      {ghost && (
        <rect
          x={ghost.center.x - ghost.width / 2}
          y={Y(ghost.center.y) - ghost.depth / 2}
          width={ghost.width}
          height={ghost.depth}
          fill={ghostClash ? "#ef4444" : "#ea580c"}
          opacity={0.55}
          pointerEvents="none"
        />
      )}
    </svg>
  );
}

// ---------------------------------------------------------------- toolbar + inspector

export function ColumnToolbar({
  tool,
  setTool,
  count,
  onPlus,
  onMinus,
  canUndo,
  onUndo,
  edited,
  onReset,
}: {
  tool: ColumnTool;
  setTool: (t: ColumnTool) => void;
  count: number;
  onPlus: () => void;
  onMinus: () => void;
  canUndo: boolean;
  onUndo: () => void;
  edited: boolean;
  onReset: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex rounded-lg bg-muted p-0.5" role="radiogroup" aria-label="Column tool">
        <ToolButton active={tool === "select"} onClick={() => setTool("select")} label="Select & move (V)">
          <MousePointer2 /> Move
        </ToolButton>
        <ToolButton active={tool === "add"} onClick={() => setTool("add")} label="Click on the plan to add a column (C)">
          <Plus /> Add column
        </ToolButton>
      </div>
      <div className="flex items-center rounded-lg border bg-card" aria-label="Number of columns">
        <Tooltip content="Remove one column (the most redundant, never a corner)">
          <Button variant="ghost" size="icon-xs" onClick={onMinus} aria-label="One column fewer">
            <Minus />
          </Button>
        </Tooltip>
        <span className="tabular min-w-[4.5rem] text-center text-xs font-semibold">
          {count} <span className="font-normal text-muted-foreground">columns</span>
        </span>
        <Tooltip content="Add one column in the longest beam span">
          <Button variant="ghost" size="icon-xs" onClick={onPlus} aria-label="One column more">
            <Plus />
          </Button>
        </Tooltip>
      </div>
      <div className="ml-auto flex items-center gap-1">
        <Tooltip content="Undo (Ctrl+Z)">
          <Button variant="ghost" size="icon-xs" onClick={onUndo} disabled={!canUndo} aria-label="Undo column edit">
            <Undo2 />
          </Button>
        </Tooltip>
        {edited && (
          <Tooltip content="Discard the edits on this floor and use the automatic layout">
            <Button variant="ghost" size="xs" onClick={onReset}>
              <Sparkles /> Auto layout
            </Button>
          </Tooltip>
        )}
      </div>
    </div>
  );
}

function ToolButton({ active, onClick, label, children }: { active: boolean; onClick: () => void; label: string; children: React.ReactNode }) {
  return (
    <Tooltip content={label}>
      <button
        role="radio"
        aria-checked={active}
        onClick={onClick}
        className={cn(
          "flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition [&_svg]:size-3.5",
          active ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
        )}
      >
        {children}
      </button>
    </Tooltip>
  );
}

export function ColumnInspector({
  column,
  onChange,
  onRotate,
  onDelete,
  onApplyAll,
}: {
  column: Column;
  onChange: (patch: Partial<Column>) => void;
  onRotate: () => void;
  onDelete: () => void;
  onApplyAll: () => void;
}) {
  const ok = (v: number | null): v is number => v !== null && Number.isFinite(v);
  return (
    <div className="space-y-2 rounded-xl border border-orange-300/60 bg-orange-50/60 p-3 dark:border-orange-500/30 dark:bg-orange-500/5">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold">Selected column</p>
        <div className="flex gap-1">
          <Tooltip content="Rotate 90°">
            <Button variant="ghost" size="icon-xs" onClick={onRotate} aria-label="Rotate column">
              <RotateCw />
            </Button>
          </Tooltip>
          <Tooltip content="Delete (Del)">
            <Button variant="ghost" size="icon-xs" onClick={onDelete} aria-label="Delete column" className="text-danger hover:text-danger">
              <Trash2 />
            </Button>
          </Tooltip>
        </div>
      </div>
      <div className="grid grid-cols-4 gap-2">
        <Small label="Width" hint="150–1500">
          <NumberInput aria-label="Column width" value={column.width} scale={1000} unit="mm" integer onChange={(v) => ok(v) && v >= 0.15 && v <= 1.5 && onChange({ width: v })} />
        </Small>
        <Small label="Depth" hint="150–1500">
          <NumberInput aria-label="Column depth" value={column.depth} scale={1000} unit="mm" integer onChange={(v) => ok(v) && v >= 0.15 && v <= 1.5 && onChange({ depth: v })} />
        </Small>
        <Small label="X">
          <NumberInput aria-label="Column X" value={column.center.x} unit="m" onChange={(v) => ok(v) && onChange({ center: { ...column.center, x: v } })} />
        </Small>
        <Small label="Y">
          <NumberInput aria-label="Column Y" value={column.center.y} unit="m" onChange={(v) => ok(v) && onChange({ center: { ...column.center, y: v } })} />
        </Small>
      </div>
      <Button variant="outline" size="xs" onClick={onApplyAll} className="bg-card">
        <Copy /> Use this size for every column on this floor
      </Button>
    </div>
  );
}

function Small({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
        {label}
        {hint && <span className="ml-1 font-normal normal-case tracking-normal opacity-70">{hint}</span>}
      </span>
      {children}
    </label>
  );
}
